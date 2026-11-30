import { createClient } from '@supabase/supabase-js';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import type { Project } from './types';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './cloud.config';

/**
 * Accounts and cloud save, on Supabase. Everything here is optional: with no
 * project configured, `cloud` is null and the lab saves to this browser only.
 */

const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || SUPABASE_URL;
const key = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || SUPABASE_ANON_KEY;

export const cloud: SupabaseClient | null = url && key ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }) : null;

/** One saved project, as the lab keeps it. */
export interface CloudItem { id: string; updated: number; project: Project }
/** A row in public.projects. `deleted` keeps a delete from coming back from another device. */
interface Row { id: string; data: Project; updated_at: string; deleted: boolean }

/** Where sign-in links and Google send people back to: this page, without any hash. */
const home = () => `${window.location.origin}${import.meta.env.BASE_URL}`;

export function onSession(fn: (s: Session | null) => void): () => void {
  if (!cloud) return () => {};
  void cloud.auth.getSession().then(({ data }) => fn(data.session));
  const { data } = cloud.auth.onAuthStateChange((_e, s) => fn(s));
  return () => data.subscription.unsubscribe();
}

/** Plain words for the errors people actually hit. */
function say(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login')) return 'That email and password do not match an account.';
  if (m.includes('already registered')) return 'There is already an account with that email. Sign in instead.';
  if (m.includes('email not confirmed')) return 'Confirm your email first. The link is in your inbox.';
  if (m.includes('password should be')) return 'Use a password with at least 6 characters.';
  if (m.includes('provider is not enabled')) return 'Google sign-in is not switched on for this lab yet. Use email instead.';
  if (m.includes('rate limit')) return 'Too many tries. Wait a minute and try again.';
  if (m.includes('fetch')) return 'Could not reach the server. Check your connection.';
  return message;
}

export async function signUp(email: string, password: string): Promise<{ error?: string; confirm?: boolean }> {
  if (!cloud) return { error: 'Accounts are not set up.' };
  const { data, error } = await cloud.auth.signUp({ email, password, options: { emailRedirectTo: home() } });
  if (error) return { error: say(error.message) };
  return { confirm: !data.session };
}

export async function signIn(email: string, password: string): Promise<{ error?: string }> {
  if (!cloud) return { error: 'Accounts are not set up.' };
  const { error } = await cloud.auth.signInWithPassword({ email, password });
  return error ? { error: say(error.message) } : {};
}

export async function signInWithGoogle(): Promise<{ error?: string }> {
  if (!cloud) return { error: 'Accounts are not set up.' };
  const { error } = await cloud.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: home() } });
  return error ? { error: say(error.message) } : {};
}

export async function sendReset(email: string): Promise<{ error?: string }> {
  if (!cloud) return { error: 'Accounts are not set up.' };
  const { error } = await cloud.auth.resetPasswordForEmail(email, { redirectTo: home() });
  return error ? { error: say(error.message) } : {};
}

export async function signOut() {
  await cloud?.auth.signOut();
}

/** Every project in the account, deleted ones included so deletes can travel between devices. */
export async function pull(): Promise<{ items: CloudItem[]; gone: Map<string, number> } | { error: string }> {
  if (!cloud) return { error: 'Accounts are not set up.' };
  const { data, error } = await cloud.from('projects').select('id, data, updated_at, deleted');
  if (error) return { error: say(error.message) };
  const items: CloudItem[] = [], gone = new Map<string, number>();
  for (const r of (data ?? []) as Row[]) {
    const t = Date.parse(r.updated_at);
    if (r.deleted) gone.set(r.id, t);
    else items.push({ id: r.id, updated: t, project: r.data });
  }
  return { items, gone };
}

export async function push(items: CloudItem[]): Promise<{ error?: string }> {
  if (!cloud || !items.length) return {};
  const rows = items.map(i => ({ id: i.id, name: i.project.name, data: i.project, updated_at: new Date(i.updated).toISOString(), deleted: false }));
  const { error } = await cloud.from('projects').upsert(rows, { onConflict: 'user_id,id' });
  return error ? { error: say(error.message) } : {};
}

/** Marks a project deleted rather than removing the row, so other devices drop it too. */
export async function remove(id: string): Promise<{ error?: string }> {
  if (!cloud) return {};
  const { error } = await cloud.from('projects').upsert({ id, name: '', data: {}, updated_at: new Date().toISOString(), deleted: true }, { onConflict: 'user_id,id' });
  return error ? { error: say(error.message) } : {};
}

/**
 * Joins this browser's projects with the account's. The newer copy of each
 * project wins; a project deleted in the account after its last local edit is
 * dropped. `keep` (the project open right now) always keeps the local copy.
 */
export function merge(local: CloudItem[], remote: CloudItem[], gone: Map<string, number>, keep: string): { list: CloudItem[]; upload: CloudItem[] } {
  const byId = new Map<string, CloudItem>();
  const upload: CloudItem[] = [];
  const theirs = new Map(remote.map(r => [r.id, r]));
  for (const l of local) {
    const del = gone.get(l.id);
    if (del !== undefined && del >= l.updated && l.id !== keep) continue;
    const r = theirs.get(l.id);
    if (!r || l.id === keep || l.updated > r.updated) { byId.set(l.id, l); if (!r || l.updated > r.updated) upload.push(l); }
    else byId.set(l.id, r);
  }
  for (const r of remote) if (!byId.has(r.id) && !local.some(l => l.id === r.id)) byId.set(r.id, r);
  return { list: [...byId.values()].sort((a, b) => b.updated - a.updated), upload };
}
