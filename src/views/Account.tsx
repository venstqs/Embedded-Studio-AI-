import { useState } from 'react';
import type { FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import { CloudOff, LoaderCircle, LogOut, RefreshCw } from 'lucide-react';
import { Dialog, Menu } from './ui';
import { cloud, sendReset, signIn, signInWithGoogle, signOut, signUp } from '../cloud';

export type SyncState = 'off' | 'syncing' | 'synced' | 'error';

/** The "G", in Google's colours, for the Google button. */
function GoogleMark() {
  return (
    <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

/** Sign in, create an account, or get a reset link. */
export function AuthDialog({ start = 'signup', onClose }: { start?: 'signin' | 'signup'; onClose: () => void }) {
  const [mode, setMode] = useState<'signin' | 'signup' | 'reset'>(start);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState('');

  if (!cloud) {
    return (
      <Dialog title="Accounts" onClose={onClose}>
        <div className="space-y-3 p-4 text-[13px] leading-relaxed text-fg-2">
          <p>Accounts are not switched on yet. Add your Supabase project's URL and key to <code className="font-mono text-fg">src/cloud.config.ts</code>, and run <code className="font-mono text-fg">supabase/schema.sql</code> once in its SQL editor.</p>
          <p>Until then, projects save to this browser.</p>
        </div>
      </Dialog>
    );
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    if (mode === 'reset') {
      const r = await sendReset(email.trim());
      setBusy(false);
      if (r.error) setError(r.error); else setSent(`We sent a link to ${email.trim()}. Open it to choose a new password.`);
      return;
    }
    const r = mode === 'signup' ? await signUp(email.trim(), password) : await signIn(email.trim(), password);
    setBusy(false);
    if (r.error) { setError(r.error); return; }
    if ('confirm' in r && r.confirm) { setSent(`We sent a link to ${email.trim()}. Open it to finish making your account, then sign in.`); return; }
    onClose();
  };
  const google = async () => { setError(''); const r = await signInWithGoogle(); if (r.error) setError(r.error); };
  const title = mode === 'signup' ? 'Create your account' : mode === 'signin' ? 'Sign in' : 'Reset your password';

  return (
    <Dialog title={title} onClose={onClose} width={400}>
      {sent ? (
        <div className="space-y-4 p-5">
          <p className="text-[13.5px] leading-relaxed text-fg-2">{sent}</p>
          <button className="btn w-full" onClick={() => { setSent(''); setMode('signin'); }}>Back to sign in</button>
        </div>
      ) : (
        <div className="p-5">
          {mode === 'signup' && <p className="mb-4 text-[13px] leading-relaxed text-fg-2">Your projects save to your account, so they open on any computer. It's free.</p>}
          {mode !== 'reset' && (
            <>
              <button className="btn h-10 w-full gap-2.5 text-[13.5px]" onClick={() => void google()}><GoogleMark />Continue with Google</button>
              <div className="my-4 flex items-center gap-3 text-[12px] text-fg-3"><span className="h-px flex-1 bg-line" />or with email<span className="h-px flex-1 bg-line" /></div>
            </>
          )}
          <form className="space-y-3" onSubmit={e => void submit(e)}>
            <label className="block">
              <span className="label">Email</span>
              <input className="input mt-1.5 h-10" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} />
            </label>
            {mode !== 'reset' && (
              <label className="block">
                <span className="flex items-baseline justify-between">
                  <span className="label">Password</span>
                  {mode === 'signin' && <button type="button" className="text-[12px] text-fg-2 hover:text-fg" onClick={() => { setMode('reset'); setError(''); }}>Forgot it?</button>}
                </span>
                <input className="input mt-1.5 h-10" type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} required minLength={6} value={password} onChange={e => setPassword(e.target.value)} />
              </label>
            )}
            {error && <p role="alert" className="text-[12.5px] leading-snug text-bad">{error}</p>}
            <button className="btn btn-primary h-10 w-full text-[13.5px]" disabled={busy}>
              {busy && <LoaderCircle size={14} className="animate-spin" aria-hidden="true" />}
              {mode === 'signup' ? 'Create account' : mode === 'signin' ? 'Sign in' : 'Send reset link'}
            </button>
          </form>
          <p className="mt-4 text-center text-[12.5px] text-fg-2">
            {mode === 'signup' ? 'Already have an account? ' : mode === 'signin' ? 'New here? ' : ''}
            <button className="font-medium text-fg underline decoration-line-2 underline-offset-4 hover:decoration-fg" onClick={() => { setMode(mode === 'signup' ? 'signin' : mode === 'signin' ? 'signup' : 'signin'); setError(''); }}>
              {mode === 'signup' ? 'Sign in' : mode === 'signin' ? 'Create an account' : 'Back to sign in'}
            </button>
          </p>
        </div>
      )}
    </Dialog>
  );
}

const initial = (s: Session) => (s.user.user_metadata?.full_name as string | undefined)?.[0] ?? s.user.email?.[0] ?? '?';

/** The header's account control: "Sign in" when signed out, a round initial and a menu when signed in. */
export function AccountButton({ session, sync, onSignIn, onSync }: { session: Session | null; sync: SyncState; onSignIn: () => void; onSync: () => void }) {
  if (!cloud && !import.meta.env.DEV) return null;
  if (!session) return <button className="btn btn-sm h-8 shrink-0 px-3" onClick={onSignIn}>Sign in</button>;
  const status = sync === 'syncing' ? 'Saving to your account…' : sync === 'error' ? 'Could not reach your account' : 'Projects saved to your account';
  return (
    <Menu label="Your account" buttonClass="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-inverse text-[13px] font-semibold text-on-inverse uppercase"
      trigger={initial(session)}
      header={
        <div className="mb-1 border-b border-line px-2 pt-1.5 pb-2.5">
          <p className="truncate text-[13px] font-semibold">{session.user.email}</p>
          <p className="mt-0.5 flex items-center gap-1.5 text-[12px] text-fg-2">
            {sync === 'syncing' ? <LoaderCircle size={12} className="animate-spin" aria-hidden="true" /> : sync === 'error' ? <CloudOff size={12} className="text-warn" aria-hidden="true" /> : <span className="h-1.5 w-1.5 rounded-full bg-ok" aria-hidden="true" />}
            {status}
          </p>
        </div>
      }
      items={[
        { label: 'Sync now', icon: <RefreshCw size={14} />, run: onSync },
        { label: 'Sign out', icon: <LogOut size={14} />, run: () => void signOut() },
      ]} />
  );
}
