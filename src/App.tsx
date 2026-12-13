import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, BookOpen, Bug, Calculator, CircleDot, Pause, Trophy, Box, Check, CircleCheck, ClipboardList, Copy, Cpu, Download, Ellipsis, FilePlus, FolderOpen, Gauge, GraduationCap, Keyboard, LoaderCircle, Moon, Palette, PanelRight, Play, Plus, Search, Settings, Share2, Square, Sun, Terminal, X } from 'lucide-react';
import type { Live, Note, PartType, Project } from './types';
import { PARTS, PART_ORDER, designators, isBoard, partValue } from './parts/catalog';
import { ArtDefs } from './parts/PartArt';
import { STARTERS } from './data/projects';
import { Simulator } from './sim/simulator';
import type { DebugInfo } from './sim/simulator';
import type { DebugActions } from './views/Dock';
import { checkPins } from './sim/pincheck';
import { CompileError, compile } from './sim/compiler';
import { EMPTY_LOG, appendSerial } from './sim/serialLog';
import type { SerialLog } from './sim/serialLog';
import { CODE_THEMES, SPEEDS, getSettings, setSettings, useSettings } from './settings';
import SettingsDialog from './views/SettingsDialog';
import { ProbeRecorder } from './sim/probes';
import { SHARE_PREFIX, decodeProject, encodeProject } from './share';
import { applyFaults, randomFault } from './sim/faults';
import { CHALLENGES, LiveMonitor, loadDone, saveDone } from './data/challenges';
import type { Criterion } from './data/challenges';
import type { SettingsSection } from './views/SettingsDialog';
import { setBuzzer, unlockAudio } from './sim/audio';
import type { Update } from './views/Workbench';
import type { DockTab, Problem } from './views/SidePanel';
import Home from './views/Home';
import { CommandPalette, Dialog, GithubMark, Logo, Menu, ShortcutsDialog } from './views/ui';
import type { Session } from '@supabase/supabase-js';
import { cloud, merge, onSession, pull, push, remove as removeFromCloud } from './cloud';
import { AccountButton, AuthDialog } from './views/Account';
import type { SyncState } from './views/Account';
import { XAVIERLABS } from './brand';
import type { Command } from './views/ui';

const Discover = lazy(() => import('./views/Discover'));
// The build view (editor, workplane, dock) is its own download, so the front page opens faster.
const Workbench = lazy(() => import('./views/Workbench'));
const SidePanel = lazy(() => import('./views/SidePanel'));
const SerialPanel = lazy(() => import('./views/Dock').then(m => ({ default: m.SerialPanel })));
const DebugPanel = lazy(() => import('./views/Dock').then(m => ({ default: m.DebugPanel })));

type ViewName = 'home' | 'build' | 'discover';
type Theme = 'dark' | 'light';
const OLD_STORE = 'xavierlabs_project_v2';
const LIST = 'xavierlabs_projects_v1';
const TRIED = 'xavierlabs_tried_v1';
const CURRENT = 'xavierlabs_current_v1';
const PANEL_W = 'xavierlabs_panel_w';
const THEME = 'xavierlabs_theme';

export interface Saved { id: string; updated: number; project: Project }
const projectId = () => `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

const BLANK_CODE = `void setup() {
  // runs once when the board starts

}

void loop() {
  // runs again and again

}
`;

function blankProject(): Project {
  return {
    name: 'Untitled project',
    parts: [
      { id: 'board', type: 'uno', x: 24, y: 48, rot: 0, props: {} },
      { id: 'bb', type: 'breadboard', x: 372, y: 48, rot: 0, props: {} },
    ],
    wires: [],
    code: BLANK_CODE,
  };
}

function isProject(v: unknown): v is Project {
  const p = v as Project;
  return !!p && typeof p.code === 'string' && Array.isArray(p.wires) && Array.isArray(p.parts)
    && p.parts.every(x => x && typeof x.id === 'string' && x.type in PARTS && typeof x.x === 'number' && typeof x.y === 'number' && typeof x.props === 'object')
    && p.wires.every(w => w && typeof w.from === 'string' && typeof w.to === 'string');
}

const tidy = (v: Project): Project => ({ ...v, name: String(v.name ?? 'Untitled project') });

/** Every saved project, newest first. Moves a project saved by the single-slot version into the list. */
function loadList(): Saved[] {
  try {
    const raw = JSON.parse(localStorage.getItem(LIST) ?? 'null');
    if (Array.isArray(raw)) {
      return raw.filter(x => x && typeof x.id === 'string' && isProject(x.project))
        .map(x => ({ id: x.id, updated: Number(x.updated) || 0, project: tidy(x.project) }))
        .sort((a, b) => b.updated - a.updated);
    }
    const old = JSON.parse(localStorage.getItem(OLD_STORE) ?? 'null');
    if (isProject(old)) {
      const list = [{ id: projectId(), updated: Date.now(), project: tidy(old) }];
      localStorage.setItem(LIST, JSON.stringify(list));
      localStorage.setItem(CURRENT, list[0].id);
      return list;
    }
  } catch { /* storage blocked or corrupt: start fresh */ }
  return [];
}
function persistList(list: Saved[]) {
  try { localStorage.setItem(LIST, JSON.stringify(list)); } catch { /* storage full or blocked */ }
}

const readNumber = (k: string, fallback: number) => { try { return Number(localStorage.getItem(k)) || fallback; } catch { return fallback; } };

/** Project plus undo history. `key` lets a run of edits (one drag, one slider) collapse into a single undo step. */
interface Hist { past: Project[]; present: Project; future: Project[]; key: string | null }
const fresh = (p: Project): Hist => ({ past: [], present: p, future: [], key: null });

const INITIAL_LIST = loadList();
const INITIAL = (() => {
  let id: string | null = null;
  try { id = localStorage.getItem(CURRENT); } catch { /* ignore */ }
  return INITIAL_LIST.find(x => x.id === id) ?? null;
})();

export default function App() {
  // The site always opens on Learn. The last project stays loaded, one click away under Build; share links still open straight into Build.
  const [view, setView] = useState<ViewName>('home');
  const [theme, setTheme] = useState<Theme>(() => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark'));
  const [hist, setHist] = useState<Hist>(() => fresh(INITIAL?.project ?? { ...STARTERS[0].build(), starter: 'blink' }));
  const project = hist.present;
  const [saved, setSaved] = useState<Saved[]>(INITIAL_LIST);
  const [currentId, setCurrentId] = useState<string>(() => INITIAL?.id ?? projectId());
  /** The project as it was opened. An untouched starter is not added to "Your projects". */
  const pristine = useRef<Project | null>(INITIAL ? null : hist.present);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>(INITIAL ? 'saved' : 'idle');
  const [toast, setToast] = useState<{ text: string; action?: { label: string; run: () => void } } | null>(null);
  const [fitKey, setFitKey] = useState(0);
  const [discover, setDiscover] = useState<PartType>('led');
  const [panel, setPanel] = useState<DockTab | null>(() => (window.innerWidth >= 1024 ? 'code' : null));
  const [panelW, setPanelW] = useState(() => readNumber(PANEL_W, window.innerWidth < 1280 ? 360 : 420));
  const [palette, setPalette] = useState(false);
  const [shortcuts, setShortcuts] = useState(false);
  const [bom, setBom] = useState(false);
  const [addRequest, setAddRequest] = useState<{ type: PartType; n: number } | null>(null);
  const [tipsDone, setTipsDone] = useState<number[]>([]);
  /** Starter circuits this person has opened, for the progress on the Learn page. */
  const [tried, setTried] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem(TRIED) ?? '[]') as string[]; } catch { return []; } });

  // ---------- Account and cloud save ----------
  const [session, setSession] = useState<Session | null>(null);
  const [sync, setSync] = useState<SyncState>('off');
  const [auth, setAuth] = useState<'signin' | 'signup' | null>(null);
  /** The version of each project the account already has, so only changed ones are sent. */
  const inCloud = useRef(new Map<string, number>());
  const cloudReady = useRef(false);
  const savedRef = useRef(saved);
  savedRef.current = saved;
  const currentRef = useRef(currentId);
  currentRef.current = currentId;
  const uid = session?.user.id ?? null;
  useEffect(() => onSession(setSession), []);
  const syncAll = useCallback(async () => {
    setSync('syncing');
    const r = await pull();
    if ('error' in r) { setSync('error'); return; }
    const { list, upload } = merge(savedRef.current, r.items, r.gone, currentRef.current);
    setSaved(list);
    persistList(list);
    inCloud.current = new Map(r.items.map(x => [x.id, x.updated]));
    const u = await push(upload);
    if (!u.error) for (const x of upload) inCloud.current.set(x.id, x.updated);
    cloudReady.current = true;
    setSync(u.error ? 'error' : 'synced');
  }, []);
  useEffect(() => {
    cloudReady.current = false;
    if (!uid) { inCloud.current.clear(); setSync('off'); return; }
    void syncAll();
  }, [uid, syncAll]);
  // Send each project to the account a moment after it changes.
  useEffect(() => {
    if (!uid || !cloudReady.current) return;
    const changed = saved.filter(x => inCloud.current.get(x.id) !== x.updated);
    if (!changed.length) return;
    const t = setTimeout(() => {
      setSync('syncing');
      void push(changed).then(r => {
        if (!r.error) for (const x of changed) inCloud.current.set(x.id, x.updated);
        setSync(r.error ? 'error' : 'synced');
      });
    }, 1500);
    return () => clearTimeout(t);
  }, [saved, uid]);

  const [running, setRunning] = useState(false);
  const [live, setLive] = useState<Record<string, Live>>({});
  const [flow, setFlow] = useState<Record<string, number>>({});
  const [notes, setNotes] = useState<Note[]>([]);
  const [serial, setSerial] = useState<SerialLog>(EMPTY_LOG);
  const [settingsOpen, setSettingsOpen] = useState<SettingsSection | null>(null);
  const prefs = useSettings();
  const simMs = useRef(0);
  const recorder = useRef(new ProbeRecorder());
  /** Every frame of the last run, for the replay bar. */
  const frames = useRef<{ t: number; live: Record<string, Live>; flow: Record<string, number> }[]>([]);
  const [framesLen, setFramesLen] = useState(0);
  const [replay, setReplay] = useState<{ i: number; playing: boolean } | null>(null);
  const monitor = useRef(new LiveMonitor());
  const [crit, setCrit] = useState<Criterion[]>([]);
  const [done, setDone] = useState<string[]>(loadDone);
  const [lessonDialog, setLessonDialog] = useState(false);
  const [simNow, setSimNow] = useState(0);
  const partsRef = useRef(hist.present.parts);
  partsRef.current = hist.present.parts;
  const probesRef = useRef(hist.present.probes ?? []);
  probesRef.current = hist.present.probes ?? [];
  const [problem, setProblem] = useState<Problem | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [notice, setNotice] = useState('');
  const sim = useRef<Simulator | null>(null);
  // Debugger: breakpoints (sketch line numbers), the line it is paused on, and what it shows.
  const [breakpoints, setBreakpoints] = useState<number[]>([]);
  const [paused, setPaused] = useState<number | null>(null);
  const [debugInfo, setDebugInfo] = useState<DebugInfo | null>(null);
  const [debugOpen, setDebugOpen] = useState(0);
  /** Ask the editor to show a line (the counter makes the same line count again). */
  const [goLine, setGoLine] = useState<{ line: number; n: number } | null>(null);
  const [calcOpen, setCalcOpen] = useState(0);
  /** Set by Step and Continue so the next frame refreshes the debugger even if the line number repeats. */
  const debugDirty = useRef(false);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem(THEME, theme); } catch { /* ignore */ }
  }, [theme]);

  const update: Update = useCallback((fn, opt) => {
    setHist(h => {
      const next = fn(h.present);
      if (next === h.present) return h;
      if (opt?.skip) return { ...h, present: next };
      const k = opt?.key ?? null;
      const merge = k !== null && k === h.key;
      return { past: merge ? h.past : [...h.past.slice(-100), h.present], present: next, future: [], key: k };
    });
  }, []);
  const undo = useCallback(() => setHist(h => (h.past.length ? { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future], key: null } : h)), []);
  const redo = useCallback(() => setHist(h => (h.future.length ? { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1), key: null } : h)), []);

  // Save as you go, into this project's own slot in the list.
  useEffect(() => {
    const untouched = project === pristine.current;
    // Undoing back to the untouched starter must not leave the indicator spinning.
    setSaveState(s => (untouched ? (s === 'saving' ? 'saved' : s) : 'saving'));
    const t = setTimeout(() => {
      setSaved(list => {
        const exists = list.some(x => x.id === currentId);
        if (!exists && project === pristine.current) return list;
        const next = [{ id: currentId, updated: Date.now(), project }, ...list.filter(x => x.id !== currentId)];
        persistList(next);
        return next;
      });
      if (!untouched) setSaveState('saved');
      try { localStorage.setItem(CURRENT, currentId); } catch { /* ignore */ }
    }, 400);
    return () => clearTimeout(t);
  }, [project, currentId]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => { try { localStorage.setItem(PANEL_W, String(panelW)); } catch { /* ignore */ } }, [panelW]);

  const stop = useCallback(() => {
    sim.current = null;
    setFramesLen(frames.current.length);
    setRunning(false);
    setLive({});
    setFlow({});
    setNotes([]);
    setBuzzer(0);
    setPaused(null);
    setDebugInfo(null);
    update(p => (p.parts.some(x => x.props.pressed) ? { ...p, parts: p.parts.map(x => (x.props.pressed ? { ...x, props: { ...x.props, pressed: 0 } } : x)) } : p), { skip: true });
  }, [update]);

  const start = () => {
    unlockAudio();
    setProblem(null);
    setSerial(EMPTY_LOG);
    simMs.current = 0;
    recorder.current.clear();
    setSimNow(0);
    try {
      const run = applyFaults(project.parts, project.wires, project.faults);
      sim.current = new Simulator(run.parts, run.wires, project.code);
      sim.current.setBreakpoints(breakpoints);
      setPaused(null);
      setDebugInfo(null);
      frames.current = [];
      monitor.current.clear();
      setReplay(null);
      setFramesLen(0);
    } catch (e) {
      const line = e instanceof CompileError ? e.line : 1;
      setProblem({ kind: 'build', line, message: (e as Error).message });
      setPanel('code');
      return;
    }
    setSeconds(0);
    setRunning(true);
  };

  // The simulation clock: one step per animation frame.
  useEffect(() => {
    if (!running) return;
    let raf = 0, last = performance.now(), shown = '', lastSecond = -1, tick = 0, lastPause: number | null = null;
    const frame = (now: number) => {
      const s = sim.current;
      if (!s) return;
      // Simulation speed scales simulated time; millis() and delay() stay in step with it.
      const f = s.step(Math.min(50, now - last) * getSettings().sim.speed);
      simMs.current = f.ms;
      if (f.paused !== lastPause || debugDirty.current) {
        // Hit a breakpoint, finished a step, or carried on: show where the sketch is and what it holds.
        if (f.paused !== null && lastPause === null) { setDebugOpen(n => n + 1); setPanel(p => p ?? 'code'); }
        lastPause = f.paused; debugDirty.current = false;
        setPaused(f.paused); setDebugInfo(s.debug());
      } else if (f.paused === null && tick % 8 === 0) setDebugInfo(s.debug());
      last = now;
      // Probes record every frame; the graph redraws a few times a second.
      const pr = probesRef.current;
      tick++;
      if (pr.length) {
        for (const x of pr) recorder.current.push(x.id, f.ms, s.voltageAt(x.ref));
        if (tick % 3 === 0) setSimNow(f.ms);
      }
      // Recorded for replay and for checking challenges.
      frames.current.push({ t: f.ms, live: f.live, flow: f.wires });
      if (frames.current.length > 3600) frames.current.splice(0, 600);
      monitor.current.push(f.ms, f.live, partsRef.current);
      const key = JSON.stringify(f.live) + JSON.stringify(f.wires) + f.notes.length;
      if (key !== shown) { shown = key; setLive(f.live); setNotes(f.notes); setFlow(f.wires); }
      if (f.serial) setSerial(log => appendSerial(log, f.serial, f.ms));
      setBuzzer(f.hz);
      const sec = Math.floor(f.ms / 100) / 10;
      if (sec !== lastSecond) { lastSecond = sec; setSeconds(sec); }
      if (f.error) { setProblem({ kind: 'run', line: 0, message: f.error }); setPanel('code'); stop(); return; }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [running, stop]);

  useEffect(() => { if (view !== 'build') stop(); }, [view, stop]);
  useEffect(() => { sim.current?.setBreakpoints(breakpoints); }, [breakpoints]);
  // Lines that no longer exist lose their breakpoints; another project starts with none.
  const codeLines = project.code.split('\n').length;
  useEffect(() => { setBreakpoints(b => (b.some(l => l > codeLines) ? b.filter(l => l <= codeLines) : b)); }, [codeLines]);
  useEffect(() => { setBreakpoints([]); }, [currentId]);
  const toggleBreakpoint = useCallback((line: number) => setBreakpoints(b => (b.includes(line) ? b.filter(x => x !== line) : [...b, line].sort((x, y) => x - y))), []);
  const showCodeLine = useCallback((line: number) => { setPanel('code'); setGoLine(g => ({ line, n: (g?.n ?? 0) + 1 })); }, []);
  // The sketch and the wiring, checked against each other as either changes.
  const codeIssues = useMemo(() => checkPins(project), [project]);
  const lint = useMemo(() => codeIssues.filter(i => i.line).map(i => ({ line: i.line!, level: i.level, text: `${i.title}: ${i.text}` })), [codeIssues]);
  // Compile errors appear a moment after typing stops, without pressing Verify.
  const hasBoard = project.parts.some(p => isBoard(p.type));
  useEffect(() => {
    if (running || !hasBoard) return;
    const t = setTimeout(() => {
      try { compile(project.code); setProblem(p => (p?.kind === 'build' ? null : p)); }
      catch (e) { setProblem({ kind: 'build', line: e instanceof CompileError ? e.line : 1, message: (e as Error).message }); }
    }, 650);
    return () => clearTimeout(t);
  }, [project.code, running, hasBoard]);
  // While it runs, each global's value sits at the end of the line that declares it.
  const inlineValues = useMemo(() => (running && debugInfo ? debugInfo.vars.filter(v => v.line > 0).map(v => ({ line: v.line, text: `${v.name} = ${v.value}` })) : []), [running, debugInfo]);
  const debugActions: DebugActions = {
    onContinue: () => { sim.current?.resume(); debugDirty.current = true; },
    onStep: () => { sim.current?.stepLine(); debugDirty.current = true; },
    onPause: () => { sim.current?.pause(); debugDirty.current = true; },
  };

  // Pressing a button or moving a slider while running changes the circuit.
  useEffect(() => { if (!running) return; const run = applyFaults(project.parts, project.wires, project.faults); sim.current?.setCircuit(run.parts, run.wires); }, [running, project.parts, project.wires, project.faults]);

  /** Open a project. A new one gets its own slot, so nothing you made is ever overwritten. */
  const open = (p: Project, id = projectId(), isNew = true) => {
    stop();
    setProblem(null);
    setSerial(EMPTY_LOG);
    recorder.current.clear();
    setHist(fresh(p));
    setCurrentId(id);
    pristine.current = isNew ? p : null;
    setSaveState(isNew ? 'idle' : 'saved');
    setTipsDone([]);
    setFitKey(k => k + 1);
    setView('build');
    if (panel === 'guide' && !p.starter) setPanel('code');
  };
  // ---- replay ----
  useEffect(() => {
    if (!replay?.playing) return;
    let raf = 0;
    const t0 = performance.now(), i0 = replay.i, start = frames.current[i0]?.t ?? 0;
    const tick = (now: number) => {
      const target = start + (now - t0) * getSettings().sim.speed;
      let i = i0;
      while (i < frames.current.length - 1 && frames.current[i + 1].t <= target) i++;
      if (i >= frames.current.length - 1) { setReplay({ i: frames.current.length - 1, playing: false }); return; }
      setReplay(r => (r && r.i !== i ? { ...r, i } : r));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  // Restart only when play is pressed, not on every frame it advances.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [replay?.playing]);
  const frame = replay ? frames.current[replay.i] : undefined;
  const totalT = framesLen ? (frames.current[framesLen - 1]?.t ?? 0) / 1000 : 0;
  const timeline = !running && framesLen > 10 ? (
    <div className="flex h-9 shrink-0 items-center gap-2 border-t border-line bg-surface px-2">
      <button className="btn btn-ghost btn-sm btn-icon" aria-label={replay?.playing ? 'Pause replay' : 'Play the last run'} data-tip={replay?.playing ? 'Pause' : 'Replay the last run'}
        onClick={() => setReplay(r => (r?.playing ? { ...r, playing: false } : { i: !r || r.i >= framesLen - 1 ? 0 : r.i, playing: true }))}>
        {replay?.playing ? <Pause size={14} /> : <Play size={14} />}
      </button>
      <span className="shrink-0 text-[12px] font-semibold">Replay</span>
      <input type="range" className="min-w-0 flex-1" min={0} max={framesLen - 1} value={replay?.i ?? framesLen - 1} aria-label="Scrub through the last run"
        onChange={e => setReplay({ i: +e.target.value, playing: false })} />
      <span className="shrink-0 font-mono text-[11px] text-fg-2 tabular-nums">{((frame?.t ?? frames.current[framesLen - 1]?.t ?? 0) / 1000).toFixed(2)} / {totalT.toFixed(2)} s</span>
      {replay
        ? <button className="btn btn-sm shrink-0" onClick={() => setReplay(null)}>Back to editing</button>
        : <button className="btn btn-ghost btn-sm btn-icon shrink-0" onClick={() => { frames.current = []; setFramesLen(0); }} aria-label="Discard the recording" data-tip="Discard recording" data-tip-pos="left"><X size={13} /></button>}
    </div>
  ) : null;
  useEffect(() => { if (running) setReplay(null); }, [running]);

  // ---- challenges ----
  const challenge = CHALLENGES.find(c => c.id === project.challenge);
  const projectRef = useRef(project);
  projectRef.current = project;
  useEffect(() => {
    if (!challenge) { setCrit([]); return; }
    const evaluate = () => {
      const res = challenge.check({ project: projectRef.current, s: monitor.current.samples, running });
      setCrit(prev => {
        // Goals already met stay ticked after you stop, so a finished run still counts.
        const merged = res.map((r, i) => (!running && prev[i]?.ok && prev[i].label === r.label ? { ...r, ok: true, detail: prev[i].detail } : r));
        return JSON.stringify(merged) === JSON.stringify(prev) ? prev : merged;
      });
      if (running && res.length && res.every(r => r.ok)) {
        setDone(d => {
          if (d.includes(challenge.id)) return d;
          const next = [...d, challenge.id];
          saveDone(next);
          setToast({ text: `Challenge complete: ${challenge.title}!` });
          return next;
        });
      }
    };
    evaluate();
    if (!running) return;
    const t = setInterval(evaluate, 300);
    return () => clearInterval(t);
  }, [challenge, running, project]);
  const openChallenge = (id: string) => {
    const c = CHALLENGES.find(x => x.id === id);
    if (!c) return;
    open({ ...c.start(), challenge: c.id });
    setCrit([]);
    setPanel('challenge');
  };
  const nextChallenge = challenge ? CHALLENGES.find(c => !done.includes(c.id) && c.id !== challenge.id) ?? CHALLENGES[(CHALLENGES.indexOf(challenge) + 1) % CHALLENGES.length] : undefined;

  // ---- troubleshooting ----
  const hideFault = () => {
    const f = randomFault(project);
    if (!f) { setToast({ text: 'Add some parts and wires first, so there is something to break.' }); return; }
    stop();
    update(p => ({ ...p, faults: [f] }));
    setToast({ text: 'A fault is hidden somewhere in this circuit. Run it, probe it, and find it.' });
  };

  const openStarter = (id: string) => {
    const st = STARTERS.find(x => x.id === id);
    if (!st) return;
    open({ ...st.build(), starter: st.id });
    setTried(t => { if (t.includes(id)) return t; const n = [...t, id]; try { localStorage.setItem(TRIED, JSON.stringify(n)); } catch { /* ignore */ } return n; });
  };
  const openSaved = (id: string) => {
    if (id === currentId) { setView('build'); return; }
    const found = saved.find(x => x.id === id);
    if (found) open(found.project, found.id, false);
  };
  const removeSaved = (id: string) => {
    const gone = saved.find(x => x.id === id);
    if (!gone) return;
    const next = saved.filter(x => x.id !== id);
    setSaved(next);
    persistList(next);
    if (uid) { inCloud.current.delete(id); void removeFromCloud(id); }
    const wasOpen = id === currentId;
    if (wasOpen) { setCurrentId(projectId()); pristine.current = project; setSaveState('idle'); }
    setToast({
      text: `Deleted “${gone.project.name}”`,
      action: {
        label: 'Undo',
        run: () => {
          setSaved(list => { const back = [...list, gone].sort((a, b) => b.updated - a.updated); persistList(back); return back; });
          if (wasOpen) { setCurrentId(gone.id); pristine.current = null; setSaveState('saved'); }
        },
      },
    });
  };

  const download = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.name.replace(/[^\w-]+/g, '_') || 'project'}.xavierlabs.json`;
    a.click();
    URL.revokeObjectURL(url);
    setToast({ text: `Downloaded ${a.download}` });
  };
  const openFile = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      try {
        const data = JSON.parse(await file.text());
        if (!isProject(data)) throw new Error('not a project');
        open({ ...data, name: String(data.name ?? file.name.replace(/\..*$/, '')) });
        setNotice('');
      } catch {
        setNotice(`${file.name} is not a XavierLabs project file. Files saved from the old version can’t be opened here.`);
      }
    };
    input.click();
  };

  const explore = (t: PartType) => { setDiscover(t); setView('discover'); };

  // Opened from a share link: load that project as a new copy.
  const openRef = useRef(open);
  openRef.current = open;
  useEffect(() => {
    const load = () => {
      if (!location.hash.startsWith(SHARE_PREFIX)) return;
      const token = location.hash.slice(SHARE_PREFIX.length);
      history.replaceState(null, '', location.pathname + location.search);
      decodeProject(token)
        .then(data => {
          if (!isProject(data)) throw new Error('not a project');
          const p = tidy(data);
          openRef.current(p);
          setToast({ text: `Opened “${p.name}” from a share link. It’s your own copy now.` });
        })
        .catch(() => setNotice('That share link is broken or incomplete, so nothing was opened.'));
    };
    load();
    // A link pasted into a tab that is already open only changes the hash.
    window.addEventListener('hashchange', load);
    return () => window.removeEventListener('hashchange', load);
  }, []);
  /** Compile without running, like the Verify button in the Arduino IDE. */
  const verify = () => {
    try {
      compile(project.code);
      setProblem(null);
      const lines = project.code.split('\n').length;
      setToast({ text: `Verified: no errors in ${lines} lines. Ready for the ${board ? PARTS[board.type].name : 'board'}.` });
    } catch (e) {
      setProblem({ kind: 'build', line: e instanceof CompileError ? e.line : 1, message: (e as Error).message });
      setPanel('code');
    }
  };
  /** Copy a link that holds the whole project, compressed after the #. */
  const share = async () => {
    try {
      const url = `${location.origin}${location.pathname}${SHARE_PREFIX}${await encodeProject(project)}`;
      await navigator.clipboard.writeText(url);
      setToast({ text: `Copied a share link to “${project.name}”. Anyone who opens it gets their own copy.` });
    } catch {
      setToast({ text: 'This browser couldn’t make a share link. Try Download instead.' });
    }
  };
  const sendSerial = (text: string) => {
    sim.current?.send(text);
    setSerial(log => appendSerial(log, text, simMs.current, true));
  };
  const toggleTheme = () => setTheme(t => (t === 'dark' ? 'light' : 'dark'));
  const togglePanel = () => setPanel(p => (p ? null : 'code'));

  // Global shortcuts. Ctrl+K and Ctrl+Enter work everywhere, even in the code editor.
  const keys = useRef({ toggle: () => {}, undo, redo, debug: debugActions, paused: false });
  keys.current = { toggle: () => (running ? stop() : start()), undo, redo, debug: debugActions, paused: paused !== null };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = !!(e.target as HTMLElement).closest('input,textarea,select,[contenteditable]');
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette(p => !p); return; }
      if (mod && e.key === ',') { e.preventDefault(); setSettingsOpen(x => (x ? null : 'editor')); return; }
      if (!mod && e.key === '?' && !typing) { e.preventDefault(); setShortcuts(true); return; }
      if (view === 'build' && running && (e.key === 'F8' || e.key === 'F10')) {
        e.preventDefault();
        const k = keys.current;
        if (e.key === 'F8') (k.paused ? k.debug.onContinue : k.debug.onPause)();
        else if (k.paused) k.debug.onStep();
        return;
      }
      if (view !== 'build' || !mod) return;
      if (e.key === 'Enter') { e.preventDefault(); keys.current.toggle(); return; }
      if (typing || running) return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); keys.current.undo(); }
      else if ((k === 'z' && e.shiftKey) || k === 'y') { e.preventDefault(); keys.current.redo(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [view, running]);

  /** Drag the divider between the workplane and the side panel. */
  const startResize = (e: React.PointerEvent) => {
    e.preventDefault();
    const sx = e.clientX, w0 = panelW;
    const max = () => Math.min(760, window.innerWidth - 560);
    const move = (ev: PointerEvent) => setPanelW(Math.round(Math.max(340, Math.min(max(), w0 - (ev.clientX - sx)))));
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); document.body.style.cursor = ''; };
    document.body.style.cursor = 'col-resize';
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const board = project.parts.find(p => isBoard(p.type));
  const starter = project.starter ? STARTERS.find(x => x.id === project.starter) : undefined;
  const speedControl = (
    <Menu label="Simulation speed" up buttonClass={`btn btn-ghost btn-sm h-8 gap-1 px-2 font-mono text-[11.5px] tabular-nums ${prefs.sim.speed !== 1 ? 'text-fg' : 'text-fg-2'}`}
      trigger={<><Gauge size={14} aria-hidden="true" />{prefs.sim.speed}×</>}
      items={SPEEDS.map(v => ({ label: `${v === prefs.sim.speed ? '✓ ' : ''}${v}× ${v < 1 ? 'slow motion' : v === 1 ? 'real time' : 'fast forward'}`, run: () => setSettings('sim', { speed: v }) }))} />
  );
  const tabs: [ViewName, string, string][] = [['home', 'Learn', 'Learn'], ['build', 'Build', 'Build'], ['discover', 'Parts in 3D', 'Parts']];

  /** Built fresh each time the palette opens, so every command acts on the current project. */
  const buildCommands = (): Command[] => {
    const list: Command[] = [];
    if (view === 'build') {
      list.push({ id: 'verify', group: 'Simulation', label: 'Verify the sketch compiles', keywords: 'check compile build', icon: <CircleCheck size={14} />, run: verify });
      list.push({ id: 'run', group: 'Simulation', label: running ? 'Stop the simulation' : 'Start the simulation', hint: 'Ctrl ↵', icon: running ? <Square size={14} /> : <Play size={14} />, run: () => keys.current.toggle() });
      list.push({ id: 'panel', group: 'View', label: panel ? 'Hide the side panel' : 'Show the side panel', icon: <PanelRight size={14} />, run: togglePanel });
      list.push({ id: 'calc', group: 'Tools', label: 'Calculators', keywords: 'led resistor voltage divider 555 timer ohm law', icon: <Calculator size={14} />, run: () => setCalcOpen(n => n + 1) });
      if (breakpoints.length) list.push({ id: 'bp-clear', group: 'Debug', label: `Clear ${breakpoints.length} breakpoint${breakpoints.length === 1 ? '' : 's'}`, icon: <CircleDot size={14} />, run: () => setBreakpoints([]) });
      if (running && paused !== null) list.push({ id: 'bp-go', group: 'Debug', label: 'Continue from the breakpoint', hint: 'F8', icon: <Play size={14} />, run: debugActions.onContinue });
      if (starter) list.push({ id: 'guide', group: 'View', label: 'Open the project guide', icon: <BookOpen size={14} />, run: () => setPanel('guide') });
    }
    list.push(
      { id: 'go-home', group: 'Go to', label: 'Learn', icon: <GraduationCap size={14} />, run: () => setView('home') },
      { id: 'go-build', group: 'Go to', label: 'Build', icon: <Cpu size={14} />, run: () => setView('build') },
      { id: 'go-3d', group: 'Go to', label: 'Parts in 3D', icon: <Box size={14} />, run: () => setView('discover') },
      { id: 'theme', group: 'View', label: theme === 'dark' ? 'Switch to the light theme' : 'Switch to the dark theme', icon: theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />, run: toggleTheme },
      { id: 'new', group: 'Project', label: 'New blank project', icon: <FilePlus size={14} />, run: () => open(blankProject()) },
      { id: 'open', group: 'Project', label: 'Open a project file', icon: <FolderOpen size={14} />, run: openFile },
      { id: 'download', group: 'Project', label: 'Download this project', icon: <Download size={14} />, run: download },
      { id: 'fault', group: 'Classroom', label: 'Hide a fault (troubleshooting game)', keywords: 'broken find debug teacher', icon: <Bug size={14} />, run: hideFault },
      { id: 'lesson', group: 'Classroom', label: 'Create a lesson link', keywords: 'teacher class share locked', icon: <GraduationCap size={14} />, run: () => setLessonDialog(true) },
      ...CHALLENGES.map(c => ({ id: `ch-${c.id}`, group: 'Challenges', label: `${done.includes(c.id) ? '✓ ' : ''}${c.title}`, keywords: `challenge goal ${c.goal}`, icon: <Trophy size={14} />, run: () => openChallenge(c.id) })),
      { id: 'share', group: 'Project', label: 'Copy a share link', keywords: 'url send link', icon: <Share2 size={14} />, run: () => void share() },
      { id: 'bom', group: 'Project', label: 'Parts list (Bill of Materials)', keywords: 'bom export csv components', icon: <ClipboardList size={14} />, run: () => setBom(true) },
      { id: 'keys', group: 'Help', label: 'Keyboard shortcuts', hint: '?', icon: <Keyboard size={14} />, run: () => setShortcuts(true) },
      { id: 'settings', group: 'Settings', label: 'Open settings', hint: 'Ctrl ,', keywords: 'preferences options', icon: <Settings size={14} />, run: () => setSettingsOpen('editor') },
      { id: 'serial-settings', group: 'Settings', label: 'Serial monitor settings', keywords: 'baud line ending timestamps', icon: <Terminal size={14} />, run: () => setSettingsOpen('serial') },
      ...CODE_THEMES.map(t => ({ id: `code-theme-${t.id}`, group: 'Settings', label: `Code theme: ${t.name}`, keywords: 'editor colors syntax', icon: <Palette size={14} />, run: () => setSettings('editor', { theme: t.id }) })),
      ...SPEEDS.map(v => ({ id: `speed-${v}`, group: 'Simulation', label: `Simulation speed ${v}×`, keywords: 'slow motion fast time', icon: <Gauge size={14} />, run: () => setSettings('sim', { speed: v }) })),
      { id: 'xl-site', group: 'XavierLabs', label: 'Visit XavierLabs', keywords: 'portfolio adrian about', icon: <ArrowUpRight size={14} />, run: () => window.open(XAVIERLABS.site, '_blank', 'noopener') },
      { id: 'xl-github', group: 'XavierLabs', label: 'XavierLabs on GitHub', keywords: 'source code repo', icon: <GithubMark size={14} />, run: () => window.open(XAVIERLABS.github, '_blank', 'noopener') },
    );
    for (const s of saved) list.push({ id: `saved-${s.id}`, group: 'Your projects', label: s.project.name, keywords: 'open recent', icon: <Cpu size={14} />, run: () => openSaved(s.id) });
    for (const s of STARTERS) list.push({ id: `starter-${s.id}`, group: 'Starter projects', label: s.title, keywords: `${s.level} ${s.summary}`, icon: <BookOpen size={14} />, run: () => openStarter(s.id) });
    if (view === 'build' && !running) {
      for (const t of PART_ORDER) list.push({ id: `add-${t}`, group: 'Add a part', label: `Add ${PARTS[t].name}`, keywords: PARTS[t].group, icon: <Plus size={14} />, run: () => setAddRequest(r => ({ type: t, n: (r?.n ?? 0) + 1 })) });
    }
    for (const t of PART_ORDER) list.push({ id: `3d-${t}`, group: 'Explore in 3D', label: `${PARTS[t].name} in 3D`, keywords: 'learn explore inside', icon: <Box size={14} />, run: () => explore(t) });
    return list;
  };

  return (
    <div className="flex h-full flex-col bg-app">
      <ArtDefs />
      <header className="relative z-30 flex h-12 shrink-0 items-center gap-2 border-b border-line bg-surface px-2.5 sm:gap-2.5 sm:px-3">
        <button onClick={() => setView('home')} className="flex shrink-0 items-center gap-2 rounded-md px-1 py-1" aria-label="XavierLabs home">
          <Logo size={22} />
          <span className="hidden text-[14px] font-semibold tracking-tight xl:inline">XavierLabs</span>
        </button>

        <nav className="seg shrink-0" aria-label="Sections">
          {tabs.map(([v, label, short]) => (
            <button key={v} onClick={() => setView(v)} aria-current={view === v ? 'page' : undefined}>
              {short === label ? label : <><span className="sm:hidden">{short}</span><span className="hidden sm:inline">{label}</span></>}
            </button>
          ))}
        </nav>

        {view === 'build' && (
          <div className="hidden min-w-0 items-center gap-1.5 md:flex">
            <input value={project.name} onChange={e => update(p => ({ ...p, name: e.target.value }), { key: 'name' })} aria-label="Project name"
              className="h-8 w-[min(16rem,22vw)] min-w-0 rounded-md border border-transparent bg-transparent px-2 text-[13.5px] font-semibold text-fg hover:border-line-2 focus:border-fg-3 focus:outline-none" />
            {saveState !== 'idle' && (
              <span className="flex shrink-0 items-center gap-1 text-[12px] text-fg-3" aria-live="polite">
                {saveState === 'saving' ? <LoaderCircle size={12} className="animate-spin" aria-hidden="true" /> : <Check size={12} aria-hidden="true" />}
                {saveState === 'saving' ? 'Saving' : uid ? 'Saved to your account' : 'Saved'}
              </span>
            )}
          </div>
        )}

        <span className="flex-1" />

        {view === 'build' ? (
          <button className="btn btn-ghost btn-icon hidden sm:inline-flex" onClick={() => setPalette(true)} aria-label="Search" data-tip="Search  Ctrl K"><Search size={15} /></button>
        ) : (
          <>
            <button className="btn btn-ghost hidden h-8 w-56 justify-start gap-2 border-line text-fg-3 hover:text-fg-2 lg:inline-flex" onClick={() => setPalette(true)}>
              <Search size={14} aria-hidden="true" /> Search or jump to
              <span className="ml-auto flex gap-0.5"><span className="kbd">Ctrl</span><span className="kbd">K</span></span>
            </button>
            <button className="btn btn-ghost btn-icon lg:hidden" onClick={() => setPalette(true)} aria-label="Search" data-tip="Search  Ctrl K"><Search size={15} /></button>
            <button className="btn btn-ghost btn-icon hidden sm:inline-flex" onClick={() => setSettingsOpen('editor')} aria-label="Settings" data-tip="Settings  Ctrl ,"><Settings size={15} /></button>
            <button className="btn btn-ghost btn-icon" onClick={toggleTheme} aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} data-tip={theme === 'dark' ? 'Light theme' : 'Dark theme'}>
              {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
            </button>
          </>
        )}

        {view === 'build' && (
          <>
            <Menu label="Project menu" trigger={<Ellipsis size={16} />} items={[
              { label: 'New blank project', icon: <FilePlus size={14} />, run: () => open(blankProject()) },
              { label: 'Open a project file', icon: <FolderOpen size={14} />, run: openFile },
              { label: 'Download this project', icon: <Download size={14} />, run: download },
              { label: 'Copy a share link', icon: <Share2 size={14} />, run: () => void share() },
              { label: 'Parts list (BOM)', icon: <ClipboardList size={14} />, run: () => setBom(true) },
              { label: 'Verify the sketch', icon: <CircleCheck size={14} />, run: verify },
              'divider',
              { label: project.faults?.length ? 'Remove the hidden fault' : 'Hide a fault (troubleshooting game)', icon: <Bug size={14} />, run: () => (project.faults?.length ? update(p => ({ ...p, faults: undefined })) : hideFault()) },
              { label: 'Create a lesson link…', icon: <GraduationCap size={14} />, run: () => setLessonDialog(true) },
              'divider',
              { label: theme === 'dark' ? 'Light theme' : 'Dark theme', icon: theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />, run: toggleTheme },
              { label: 'Settings', icon: <Settings size={14} />, hint: 'Ctrl ,', run: () => setSettingsOpen('editor') },
              { label: 'Keyboard shortcuts', icon: <Keyboard size={14} />, hint: '?', run: () => setShortcuts(true) },
            ]} />
            <button className="btn btn-ghost btn-sm hidden h-8 gap-1.5 lg:inline-flex" onClick={() => void share()} data-tip="Copy a link to this circuit"><Share2 size={14} /> Share</button>
            <button className="btn btn-ghost btn-icon hidden lg:inline-flex" onClick={togglePanel} aria-pressed={!!panel} aria-label="Toggle code panel" data-tip="Code panel" data-tip-pos="left"><PanelRight size={15} /></button>
          </>
        )}

        <AccountButton session={session} sync={sync} onSignIn={() => setAuth('signin')} onSync={() => void syncAll()} />

        {view === 'build' && (running ? (
          <button className="btn h-8 justify-between gap-2 sm:w-[8.5rem]" onClick={stop} aria-label="Stop the simulation" data-tip="Ctrl Enter" data-tip-pos="left">
            <span className="flex items-center gap-2"><Square size={11} fill="currentColor" aria-hidden="true" /><span className="hidden sm:inline">Stop</span></span>
            <span className="font-mono text-[12px] text-fg-2 tabular-nums">{seconds.toFixed(1)} s</span>
          </button>
        ) : (
          <button className="btn btn-primary h-8 sm:w-[8.5rem]" onClick={start} aria-label="Start simulation" data-tip="Ctrl Enter" data-tip-pos="left">
            <Play size={13} fill="currentColor" aria-hidden="true" /><span className="hidden sm:inline">Start</span>
          </button>
        ))}
      </header>

      {notice && (
        <div role="alert" className="flex shrink-0 items-center gap-3 border-b border-line bg-surface-2 px-4 py-2 text-[12.5px]">
          <span className="flex-1 text-fg">{notice}</span>
          <button className="btn btn-ghost btn-sm btn-icon" onClick={() => setNotice('')} aria-label="Dismiss"><X size={14} /></button>
        </div>
      )}

      <main className="min-h-0 flex-1">
        {view === 'build' && (
          <div className="flex h-full min-h-0 flex-col lg:flex-row">
            <div className="min-h-0 min-w-0 flex-1">
              <Suspense fallback={<p className="grid h-full place-items-center text-fg-3">Opening the lab…</p>}>
              <Workbench dark={theme === 'dark'} project={project} update={update} running={running || !!replay} seconds={frame ? frame.t / 1000 : seconds}
                live={frame ? frame.live : live} flow={frame ? frame.flow : flow} notes={notes} timeline={timeline} replaying={!!replay} replayT={frame?.t ?? 0}
                voltageAt={r => sim.current?.voltageAt(r) ?? 0} fitKey={fitKey}
                canUndo={hist.past.length > 0} canRedo={hist.future.length > 0} onUndo={undo} onRedo={redo}
                onLearn={explore} onToast={text => setToast({ text })} onShortcuts={() => setShortcuts(true)}
                addRequest={addRequest}
                guide={starter && panel !== 'guide' ? { done: tipsDone.length, total: starter.tryIt.length } : null}
                onOpenGuide={() => setPanel('guide')}
                serialTab={<SerialPanel code={project.code} running={running} serial={serial} onClear={() => setSerial(EMPTY_LOG)} onSend={sendSerial} onToast={text => setToast({ text })} />}
                serialCount={serial.lines.length} speedControl={speedControl}
                recorder={recorder.current} simNow={simNow} onClearProbes={() => { recorder.current.clear(); setSimNow(t => t + 1e-9); }}
                debugCount={breakpoints.length} debugOpen={debugOpen} pausedLine={paused}
                codeIssues={codeIssues} onCodeLine={showCodeLine} calcOpen={calcOpen}
                debugTab={<DebugPanel running={running} info={debugInfo} breakpoints={breakpoints} actions={debugActions}
                  onClearBreakpoints={() => setBreakpoints([])} onShowLine={showCodeLine} />} />
              </Suspense>
            </div>
            {panel && (
              <>
                <div role="separator" aria-orientation="vertical" aria-label="Resize side panel" tabIndex={0}
                  aria-valuenow={panelW} aria-valuemin={340} aria-valuemax={760}
                  onPointerDown={startResize}
                  onKeyDown={e => { if (e.key === 'ArrowLeft') setPanelW(w => Math.min(760, w + 24)); if (e.key === 'ArrowRight') setPanelW(w => Math.max(340, w - 24)); }}
                  className="group relative hidden w-px cursor-col-resize bg-line lg:block">
                  <span className="absolute inset-y-0 -left-1 w-2 transition-colors group-hover:bg-fg/15 group-focus-visible:bg-fg/25" />
                </div>
                <div className="h-[46%] shrink-0 border-t border-line lg:h-auto lg:w-[var(--pw)] lg:border-t-0" style={{ '--pw': `${panelW}px` } as React.CSSProperties}>
                  <Suspense fallback={<div className="h-full bg-surface" />}>
                  <SidePanel tab={panel} setTab={setPanel} project={project} setCode={code => { update(p => ({ ...p, code }), { key: 'code' }); setProblem(null); }}
                    running={running} boardName={board ? PARTS[board.type].name : null} problem={problem}
                    onVerify={verify} onSettings={sec => setSettingsOpen((sec as SettingsSection | undefined) ?? 'editor')} onToast={text => setToast({ text })} notes={notes} onClose={() => setPanel(null)}
                    starter={starter} tipsDone={tipsDone} onToggleTip={i => setTipsDone(d => (d.includes(i) ? d.filter(x => x !== i) : [...d, i]))}
                    onExplore={explore}
                    challenge={challenge ? { c: challenge, crit, done: done.includes(challenge.id), next: nextChallenge } : undefined}
                    onNextChallenge={openChallenge} codeLocked={!!project.lesson?.lockCode}
                    breakpoints={breakpoints} onToggleBreakpoint={toggleBreakpoint} pausedLine={paused} debug={running && sim.current?.hasSketch ? debugActions : null}
                    lint={lint} goLine={goLine} inlineValues={inlineValues} />
                  </Suspense>
                </div>
              </>
            )}
          </div>
        )}
        {view === 'discover' && (
          <Suspense fallback={<p className="p-8 text-fg-3">Loading the 3D explorer…</p>}>
            <Discover type={discover} onPick={setDiscover} onOpenStarter={openStarter} dark={theme === 'dark'} />
          </Suspense>
        )}
        {view === 'home' && (
          <Home challengesDone={done} onChallenge={openChallenge} saved={saved} currentId={currentId} onOpenSaved={openSaved} onDelete={removeSaved} onOpen={openStarter}
            onBlank={() => open(blankProject())} onDiscover={() => setView('discover')}
            tried={tried} account={session ? { email: session.user.email ?? '', name: (session.user.user_metadata?.full_name as string | undefined) ?? null } : null}
            accounts={!!cloud || import.meta.env.DEV} onSignUp={() => setAuth('signup')} />
        )}
      </main>

      {auth && <AuthDialog start={auth} onClose={() => setAuth(null)} />}
      {palette && <CommandPalette commands={buildCommands()} onClose={() => setPalette(false)} />}
      {shortcuts && <ShortcutsDialog onClose={() => setShortcuts(false)} />}
      {lessonDialog && <LessonDialog project={project} onClose={() => setLessonDialog(false)} onDone={text => setToast({ text })} />}
      {settingsOpen && <SettingsDialog section={settingsOpen} theme={theme} onTheme={setTheme} onClose={() => setSettingsOpen(null)} />}
      {bom && <BomDialog project={project} onCopy={() => setToast({ text: 'Copied parts list as CSV' })} onClose={() => setBom(false)} />}

      {toast && (
        <div role="status" className="fixed bottom-10 left-1/2 z-[95] flex max-w-[calc(100%-2rem)] -translate-x-1/2 items-center gap-2 rounded-lg bg-inverse py-1.5 pr-1.5 pl-3.5 text-[13px] text-on-inverse shadow-xl">
          <span className="min-w-0 truncate">{toast.text}</span>
          {toast.action && <button className="shrink-0 rounded-md px-2.5 py-1 font-semibold hover:bg-on-inverse/10" onClick={() => { toast.action!.run(); setToast(null); }}>{toast.action.label}</button>}
          <button className="grid h-7 w-7 shrink-0 place-items-center rounded-md hover:bg-on-inverse/10" onClick={() => setToast(null)} aria-label="Dismiss"><X size={14} /></button>
        </div>
      )}
    </div>
  );
}

/** Bill of Materials: every part in the circuit, grouped by component & value, with CSV copy. */
/** Turn the open project into a lesson: instructions, locks and an optional hidden fault, shared as a link. */
function LessonDialog({ project, onClose, onDone }: { project: Project; onClose: () => void; onDone: (text: string) => void }) {
  const [title, setTitle] = useState(project.name);
  const [text, setText] = useState('Read the circuit, then press Start. What happens, and why?');
  const [lockParts, setLockParts] = useState(true);
  const [lockWires, setLockWires] = useState(true);
  const [lockCode, setLockCode] = useState(false);
  const [fault, setFault] = useState(false);
  const [busy, setBusy] = useState(false);
  const create = async () => {
    setBusy(true);
    try {
      const f = fault ? randomFault(project) : null;
      const lesson: Project = { ...project, name: title || project.name, lesson: { title: title || project.name, text, lockParts, lockWires, lockCode }, faults: f ? [f] : project.faults, challenge: undefined };
      const url = `${location.origin}${location.pathname}${SHARE_PREFIX}${await encodeProject(lesson)}`;
      await navigator.clipboard.writeText(url);
      onDone('Copied the lesson link. Students who open it get their own copy, with your locks and instructions.');
      onClose();
    } catch {
      onDone('This browser couldn’t copy the link.');
    } finally { setBusy(false); }
  };
  const box = (label: string, hint: string, on: boolean, set: (v: boolean) => void) => (
    <label className="flex items-start gap-2.5 rounded-lg border border-line px-3 py-2.5 hover:bg-surface-2">
      <input type="checkbox" className="mt-0.5" checked={on} onChange={e => set(e.target.checked)} />
      <span><span className="block text-[13px] font-medium">{label}</span><span className="block text-[12px] text-fg-3">{hint}</span></span>
    </label>
  );
  return (
    <Dialog title="Create a lesson link" onClose={onClose} width={520}>
      <div className="space-y-3 p-4">
        <p className="text-[12.5px] leading-relaxed text-fg-2">Students open the link and get this circuit with your instructions pinned on the bench. Nothing is uploaded: the whole lesson lives inside the link.</p>
        <label className="block"><span className="label">Lesson title</span><input className="input mt-1" value={title} onChange={e => setTitle(e.target.value)} /></label>
        <label className="block"><span className="label">Instructions</span><textarea className="input mt-1 h-24 resize-y py-2" value={text} onChange={e => setText(e.target.value)} /></label>
        <div className="grid gap-2 sm:grid-cols-2">
          {box('Lock the parts', 'They can’t be moved, added or deleted.', lockParts, setLockParts)}
          {box('Lock the wiring', 'Wires can’t be added or removed.', lockWires, setLockWires)}
          {box('Lock the code', 'The sketch is read-only.', lockCode, setLockCode)}
          {box('Hide a fault', 'A troubleshooting task: something is broken.', fault, setFault)}
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={() => void create()} disabled={busy}><GraduationCap size={14} /> Copy lesson link</button>
        </div>
      </div>
    </Dialog>
  );
}

function BomDialog({ project, onCopy, onClose }: { project: Project; onCopy: () => void; onClose: () => void }) {
  const refs = designators(project.parts);
  const groups = new Map<string, { name: string; value: string; refs: string[] }>();
  for (const p of project.parts) {
    const name = PARTS[p.type].name;
    const value = partValue(p);
    const key = `${p.type}|${value}`;
    const entry = groups.get(key) ?? { name, value, refs: [] };
    entry.refs.push(refs.get(p.id) ?? '');
    groups.set(key, entry);
  }
  const rows = [...groups.values()];
  const copyCsv = () => {
    const esc = (s: string) => (/[,"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
    const csv = ['Qty,Designators,Part,Value', ...rows.map(r => [String(r.refs.length), r.refs.join(' '), r.name, r.value].map(esc).join(','))].join('\n');
    navigator.clipboard?.writeText(csv).then(onCopy).catch(() => {});
  };
  return (
    <Dialog title={`Parts list — ${project.name}`} onClose={onClose} width={560}>
      <div className="scroll max-h-[60vh] overflow-auto">
        {!rows.length ? (
          <p className="px-4 py-8 text-center text-[13px] text-fg-3">No parts on the workplane yet.</p>
        ) : (
          <table className="w-full border-collapse text-left text-[12.5px]">
            <thead>
              <tr className="border-b border-line bg-surface-2 text-[11px] font-medium text-fg-3">
                <th className="w-12 px-4 py-2">Qty</th>
                <th className="px-3 py-2">Designators</th>
                <th className="px-3 py-2">Part</th>
                <th className="px-4 py-2 text-right">Value</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className="border-b border-line last:border-b-0">
                  <td className="px-4 py-2 font-mono text-fg-2 tabular-nums">{r.refs.length}</td>
                  <td className="px-3 py-2 font-mono text-[12px] text-fg">{r.refs.join(', ')}</td>
                  <td className="px-3 py-2 text-fg">{r.name}</td>
                  <td className="px-4 py-2 text-right font-mono text-[12px] text-fg-2">{r.value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <div className="flex items-center justify-between border-t border-line bg-surface-2 px-4 py-2.5 text-[12px] text-fg-3">
        <span>{project.parts.length} parts · {project.wires.length} jumper wires</span>
        <button className="btn btn-sm" disabled={!rows.length} onClick={copyCsv}><Copy size={13} aria-hidden="true" /> Copy CSV</button>
      </div>
    </Dialog>
  );
}
