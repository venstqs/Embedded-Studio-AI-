import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Box, Check, ChevronRight, Cloud, Crosshair, Eye, Hand, ListTree, Maximize2, Minus, MousePointer2, Play, Plus, Ruler, Shapes, Square, Terminal, Trash2 } from 'lucide-react';
import { Logo } from './ui';
import { XAVIERLABS } from '../brand';
import type { Live, PartType, Project } from '../types';
import { PARTS, pivot, toWorld } from '../parts/catalog';
import { PartArt, PartThumb } from '../parts/PartArt';
import { STARTERS } from '../data/projects';
import { CHALLENGES } from '../data/challenges';
import type { Starter } from '../data/projects';
import type { Saved } from '../App';

/**
 * The Learn page. New visitors get a landing page: one live moment at the top
 * (the Blink sketch running, its code and its LED in step), how it works, the
 * circuits and the tools. Returning people (signed in, or with saved projects)
 * get a dashboard: their last project, their progress and what to do next. The page itself stays black and white, so the only
 * colour on it comes from the electronics.
 */

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'off';

/** A drawing of a whole circuit, made from the same art as the workplane. */
function CircuitPreview({ project, live }: { project: Project; live?: Record<string, Live> }) {
  const { box, pins } = useMemo(() => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const pins = new Map<string, { x: number; y: number }>();
    for (const part of project.parts) {
      const [a, b, c, d] = PARTS[part.type].box;
      for (const [lx, ly] of [[a, b], [c, b], [a, d], [c, d]]) {
        const w = toWorld(part, lx, ly);
        x0 = Math.min(x0, w.x); y0 = Math.min(y0, w.y); x1 = Math.max(x1, w.x); y1 = Math.max(y1, w.y);
      }
      for (const p of PARTS[part.type].pins) pins.set(`${part.id}:${p.id}`, toWorld(part, p.x, p.y));
    }
    return { box: [x0 - 16, y0 - 16, x1 - x0 + 32, y1 - y0 + 32], pins };
  }, [project]);
  return (
    <svg viewBox={box.join(' ')} className="h-full w-full" aria-hidden="true">
      {project.parts.map(part => {
        const [cx, cy] = pivot(part.type);
        return (
          <g key={part.id} filter={part.type === 'breadboard' ? undefined : 'url(#xl-lift)'}>
            <g transform={`translate(${part.x} ${part.y}) rotate(${part.rot} ${cx} ${cy})`}>
              <PartArt part={part} live={live?.[part.id]} running={!!live} />
            </g>
          </g>
        );
      })}
      {project.wires.map(w => {
        const a = pins.get(w.from), b = pins.get(w.to);
        if (!a || !b) return null;
        const sag = Math.min(34, Math.hypot(b.x - a.x, b.y - a.y) * 0.16);
        const d = `M${a.x} ${a.y}Q${(a.x + b.x) / 2} ${(a.y + b.y) / 2 + sag} ${b.x} ${b.y}`;
        return (
          <g key={w.id}>
            <path d={d} stroke="rgb(0 0 0 / 0.4)" strokeWidth={4.6} fill="none" strokeLinecap="round" />
            <path d={d} stroke={w.color} strokeWidth={3.2} fill="none" strokeLinecap="round" />
            <path d={d} stroke="#fff" strokeOpacity={0.4} strokeWidth={0.9} fill="none" strokeLinecap="round" transform="translate(-0.5 -0.9)" />
          </g>
        );
      })}
    </svg>
  );
}

/** The workplane's dot grid. */
const dots = { backgroundImage: 'radial-gradient(circle, var(--grid) 1px, transparent 1.3px)', backgroundSize: '16px 16px' };

/** Code drawn in the editor's colours, one [kind, text] piece at a time. */
type Seg = [kind: '' | 'keyword' | 'function' | 'number' | 'comment' | 'punct' | 'string', text: string];
const INK: Record<Seg[0], React.CSSProperties> = {
  '': {},
  keyword: { color: 'var(--code-keyword)', fontWeight: 600 },
  function: { color: 'var(--code-function)' },
  number: { color: 'var(--code-number)' },
  comment: { color: 'var(--code-comment)', fontStyle: 'italic' },
  punct: { color: 'var(--code-punct)' },
  string: { color: 'var(--code-string)' },
};
const Code = ({ segs }: { segs: Seg[] }) => <>{segs.map(([kind, text], i) => <span key={i} style={INK[kind]}>{text}</span>)}</>;

// ---------- the hero: the real lab, running Blink ----------

/** The Blink starter, line for line, in the editor's colours. */
const BLINK: Seg[][] = [
  [['comment', '// Blink: the "hello world" of electronics.']],
  [['keyword', 'const'], ['', ' '], ['keyword', 'int'], ['', ' LED_PIN = '], ['number', '13'], ['punct', ';']],
  [],
  [['keyword', 'void'], ['', ' '], ['function', 'setup'], ['punct', '() {']],
  [['', '  '], ['function', 'pinMode'], ['punct', '('], ['', 'LED_PIN'], ['punct', ', '], ['', 'OUTPUT'], ['punct', ');']],
  [['', '  Serial.'], ['function', 'begin'], ['punct', '('], ['number', '9600'], ['punct', ');']],
  [['punct', '}']],
  [],
  [['keyword', 'void'], ['', ' '], ['function', 'loop'], ['punct', '() {']],
  [['', '  '], ['function', 'digitalWrite'], ['punct', '('], ['', 'LED_PIN'], ['punct', ', '], ['', 'HIGH'], ['punct', ');'], ['comment', '  // LED on']],
  [['', '  Serial.'], ['function', 'println'], ['punct', '('], ['string', '"on"'], ['punct', ');']],
  [['', '  '], ['function', 'delay'], ['punct', '('], ['number', '1000'], ['punct', ');']],
  [],
  [['', '  '], ['function', 'digitalWrite'], ['punct', '('], ['', 'LED_PIN'], ['punct', ', '], ['', 'LOW'], ['punct', ');'], ['comment', '   // LED off']],
  [['', '  Serial.'], ['function', 'println'], ['punct', '('], ['string', '"off"'], ['punct', ');']],
  [['', '  '], ['function', 'delay'], ['punct', '('], ['number', '1000'], ['punct', ');']],
  [['punct', '}']],
];
/** What runs, line by line (0-based), with the LED and what the serial monitor prints. Quick lines hold a moment so the eye can follow. */
const RUN = [
  { line: 9, on: true, ms: 280 }, { line: 10, on: true, ms: 280, print: 'on' }, { line: 11, on: true, ms: 1000 },
  { line: 13, on: false, ms: 280 }, { line: 14, on: false, ms: 280, print: 'off' }, { line: 15, on: false, ms: 1000 },
];

/** The Build screen as it really looks, drawn at 1120 px wide and scaled to fit, with Blink running in it. */
function ProductShot({ tilt }: { tilt: React.RefObject<HTMLElement | null> }) {
  const project = useMemo(() => {
    const p = STARTERS.find(x => x.id === 'blink')!.build();
    return { ...p, parts: p.parts.map(x => (x.type === 'led' ? { ...x, props: { ...x.props, color: 'green' } } : x)) };
  }, []);
  const calm = still();
  const [step, setStep] = useState(0);
  const [clock, setClock] = useState(0);
  const [log, setLog] = useState<string[]>(['on', 'off', 'on', 'off']);
  useEffect(() => {
    if (calm) return;
    const t = setTimeout(() => {
      const next = (step + 1) % RUN.length;
      setStep(next);
      setClock(c => c + RUN[step].ms);
      const say = RUN[next].print;
      if (say) setLog(l => [...l.slice(-3), say]);
    }, RUN[step].ms);
    return () => clearTimeout(t);
  }, [step, calm]);
  const { line, on } = calm ? RUN[2] : RUN[step];
  const live = useMemo<Record<string, Live>>(() => ({ led: { b: on ? 1 : 0 }, board: { on: true } }), [on]);

  // Drawn at a fixed size, then scaled, so it reads like a screenshot at any width.
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setScale(Math.min(1, e.contentRect.width / 1120)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const rail = [Shapes, ListTree, null, MousePointer2, Hand, Crosshair, Ruler];
  return (
    <div ref={box} className="relative mx-auto w-full max-w-[1120px]" style={{ height: 660 * scale }}>
      <div className="shot-glow" aria-hidden="true" />
      <div className="shot-fade absolute top-0 left-0 origin-top-left" style={{ width: 1120, height: 660, scale: String(scale) }}>
        <figure ref={tilt} className="shot-frame shot-tilt h-full" aria-label="The lab's Build screen running the Blink sketch">
          <div className="flex h-full flex-col overflow-hidden rounded-[15px] bg-app text-left" aria-hidden="true">
            <div className="flex h-12 shrink-0 items-center gap-3 border-b border-line bg-surface px-4">
              <Logo size={20} />
              <span className="seg"><span className="px-2.5 text-[12.5px] text-fg-2">Learn</span><span className="rounded-md bg-[var(--seg-on)] px-2.5 py-0.5 text-[12.5px] font-medium shadow-[inset_0_0_0_1px_var(--line-2)]">Build</span><span className="px-2.5 text-[12.5px] text-fg-2">Parts in 3D</span></span>
              <span className="text-[13.5px] font-semibold">Blink an LED</span>
              <span className="flex-1" />
              <span className="flex h-8 w-[8.5rem] items-center justify-between rounded-md border border-line-2 bg-surface-2 px-3 text-[13px]">
                <span className="flex items-center gap-2"><Square size={10} fill="currentColor" />Stop</span>
                <span className="font-mono text-[12px] text-fg-2 tabular-nums">{(clock / 1000 + 4.2).toFixed(1)} s</span>
              </span>
            </div>
            <div className="flex min-h-0 flex-1">
              <div className="flex w-12 shrink-0 flex-col items-center gap-1 border-r border-line bg-surface py-2">
                {rail.map((I, i) => (I ? <span key={i} className={`grid h-9 w-9 place-items-center rounded-lg ${i === 3 ? 'bg-surface-3 text-fg' : 'text-fg-2'}`}><I size={16} /></span> : <span key={i} className="my-1.5 h-px w-6 bg-line" />))}
              </div>
              <div className="relative min-w-0 flex-1 bg-canvas" style={dots}>
                <div className="absolute inset-x-6 top-6 bottom-16"><CircuitPreview project={project} live={live} /></div>
                <div className="absolute inset-x-3 bottom-3 flex items-end justify-between">
                  <span className="flex items-center gap-1 rounded-xl border border-line-2 bg-surface p-1 text-[12.5px]">
                    <span className="rounded-md bg-[var(--seg-on)] px-2.5 py-1 font-medium shadow-[inset_0_0_0_1px_var(--line-2)]">2D</span><span className="px-2.5 text-fg-2">Schematic</span><span className="px-2.5 text-fg-2">3D</span>
                  </span>
                  <span className="flex items-center gap-1 rounded-xl border border-line-2 bg-surface p-1 text-fg-2">
                    <span className="grid h-7 w-7 place-items-center"><Eye size={14} /></span><span className="grid h-7 w-7 place-items-center"><Minus size={14} /></span>
                    <span className="w-11 text-center font-mono text-[11.5px]">92%</span><span className="grid h-7 w-7 place-items-center"><Plus size={14} /></span><span className="grid h-7 w-7 place-items-center"><Maximize2 size={13} /></span>
                  </span>
                </div>
              </div>
              <div className="flex w-[380px] shrink-0 flex-col border-l border-line bg-[var(--code-bg)]">
                <div className="flex h-10 shrink-0 items-center gap-4 border-b border-line px-4 text-[12.5px]"><span className="font-semibold text-fg">Code</span><span className="text-fg-3">Guide</span><span className="text-fg-3">Tutor</span></div>
                <div className="flex-1 py-2 font-mono text-[12px] leading-[20px] text-[var(--code-fg)]">
                  {BLINK.map((segs, i) => (
                    <div key={i} className={`flex whitespace-pre ${i === line ? 'bg-[color-mix(in_srgb,var(--code-fg)_9%,transparent)] shadow-[inset_2px_0_0_var(--code-fg)]' : ''}`}>
                      <span className="w-10 shrink-0 pr-3 text-right text-[var(--code-gutter)]">{i + 1}</span><Code segs={segs} />
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="flex h-[104px] shrink-0 flex-col border-t border-line bg-surface">
              <div className="flex h-8 shrink-0 items-center gap-2 px-3 text-[12px]">
                <span className="flex items-center gap-1.5 rounded-md bg-surface-2 px-2 py-0.5 font-medium"><Terminal size={12} />Serial monitor</span>
                <span className="text-fg-3">Probes</span><span className="text-fg-3">Problems</span><span className="text-fg-3">Debug</span>
                <span className="flex-1" />
                <span className="flex items-center gap-1.5 font-medium"><span className="h-1.5 w-1.5 rounded-full bg-ok" />Running</span>
              </div>
              <div className="flex-1 border-t border-line px-4 py-1.5 font-mono text-[12px] leading-[17px] text-[var(--code-fg)]">
                {log.map((l, i) => <div key={i}>{l}</div>)}
              </div>
            </div>
          </div>
        </figure>
      </div>
    </div>
  );
}

function Hero({ onStart, onBlank, onSignUp, onDiscover, scroller }: { onStart: () => void; onBlank: () => void; onSignUp?: () => void; onDiscover: () => void; scroller: React.RefObject<HTMLDivElement | null> }) {
  // The screenshot leans back at first and settles flat as you scroll.
  const tilt = useRef<HTMLElement>(null);
  useEffect(() => {
    const sc = scroller.current, el = tilt.current;
    if (!sc || !el) return;
    if (still()) { el.style.setProperty('--tilt', '0deg'); return; }
    const onScroll = () => el.style.setProperty('--tilt', `${Math.max(0, 16 - sc.scrollTop / 22)}deg`);
    onScroll();
    sc.addEventListener('scroll', onScroll, { passive: true });
    return () => sc.removeEventListener('scroll', onScroll);
  }, [scroller]);
  return (
    <section className="relative overflow-hidden">
      <div className="hero-grid" aria-hidden="true" />
      <div className="hero-glow" aria-hidden="true" />
      <div className="relative mx-auto flex max-w-[1200px] flex-col items-center px-5 pt-14 text-center sm:px-10 sm:pt-20 lg:pt-24">
        <button onClick={onDiscover} className="group flex items-center gap-2 rounded-full border border-line-2 bg-surface/60 py-1 pr-2.5 pl-1 text-[13px] text-fg-2 backdrop-blur transition-colors hover:border-fg-3 hover:text-fg">
          <span className="rounded-full bg-inverse px-2 py-0.5 text-[11.5px] font-semibold text-on-inverse">3D</span>
          Every part, explained in 3D
          <ChevronRight size={14} className="transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </button>
        <h1 className="text-shine mt-7 max-w-[15ch] text-[clamp(40px,8vw,76px)] leading-[0.98] font-semibold tracking-[-0.05em] text-balance">Learn electronics by building circuits.</h1>
        <p className="mt-6 max-w-[34rem] text-[16px] leading-[1.6] text-pretty text-fg-2 sm:text-[18px]">
          Wire parts on a breadboard, write the Arduino code and press Start to watch it run. No kit to buy, nothing to install.
        </p>
        <div className="mt-9 flex w-full flex-col justify-center gap-3 sm:w-auto sm:flex-row">
          {onSignUp ? (
            <>
              <button className="btn btn-primary h-12 rounded-full px-6 text-[15px]" onClick={onSignUp}>Sign up free</button>
              <button className="btn h-12 rounded-full px-6 text-[15px]" onClick={onStart}><Play size={14} fill="currentColor" aria-hidden="true" />Try it first</button>
            </>
          ) : (
            <>
              <button className="btn btn-primary h-12 rounded-full px-6 text-[15px]" onClick={onStart}><Play size={14} fill="currentColor" aria-hidden="true" />Build your first circuit</button>
              <button className="btn h-12 rounded-full px-6 text-[15px]" onClick={onBlank}><Plus size={16} aria-hidden="true" />New blank project</button>
            </>
          )}
        </div>
        <div className="mt-14 w-full sm:mt-20"><ProductShot tilt={tilt} /></div>
      </div>
    </section>
  );
}

/** The three things you do, in the order you do them. */
const STEPS_HOW: [string, string, PartType][] = [
  ['Wire it', 'Drag parts onto the breadboard, then click two pins to join them with a wire.', 'breadboard'],
  ['Code it', 'Write the Arduino sketch beside the circuit. It checks your pins as you type.', 'uno'],
  ['Run it', 'Press Start. LEDs light, motors turn and the serial monitor prints, like on a real board.', 'led'],
];
function HowItWorks() {
  return (
    <section aria-labelledby="how">
      <h2 id="how" className="sr-only">How it works</h2>
      <ol className="grid gap-4 md:grid-cols-3">
        {STEPS_HOW.map(([title, text, part], i) => (
          <li key={title} className="spot flex gap-4 rounded-2xl border border-line bg-surface p-6" onPointerMove={spot}>
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-line bg-canvas"><PartThumb part={thumb(part)} size={32} /></span>
            <span>
              <span className="flex items-baseline gap-2"><span className="text-[13px] text-fg-3 tabular-nums">{i + 1}</span><span className="text-[16px] font-semibold tracking-[-0.015em]">{title}</span></span>
              <span className="mt-1 block text-[13.5px] leading-relaxed text-fg-2">{text}</span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** The case for an account, at the end of the landing page. */
function AccountBand({ onSignUp }: { onSignUp: () => void }) {
  return (
    <section aria-labelledby="account" className="spot relative flex flex-col items-start gap-6 overflow-hidden rounded-3xl border border-line bg-surface p-8 md:flex-row md:items-center md:justify-between md:p-12" onPointerMove={spot}>
      <div className="band-glow" aria-hidden="true" />
      <div className="relative max-w-[36rem]">
        <h2 id="account" className="text-[24px] leading-tight font-semibold tracking-[-0.03em] sm:text-[28px]">Keep your projects on every computer.</h2>
        <p className="mt-2 text-[15px] leading-relaxed text-fg-2">Make a free account and everything you build saves to it. Start at school, finish at home.</p>
      </div>
      <button className="btn btn-primary relative h-12 shrink-0 rounded-full px-6 text-[15px]" onClick={onSignUp}>Sign up free</button>
    </section>
  );
}

// ---------- shared pieces ----------

function Heading({ id, title, note }: { id: string; title: string; note?: string }) {
  return (
    <div className="max-w-[40rem]">
      <h2 id={id} className="text-shine text-[28px] leading-[1.1] font-semibold tracking-[-0.035em] sm:text-[36px]">{title}</h2>
      {note && <p className="mt-3 text-[15px] leading-relaxed text-pretty text-fg-2">{note}</p>}
    </div>
  );
}

function ago(t: number): string {
  const s = (Date.now() - t) / 1000;
  if (s < 60) return 'Edited just now';
  if (s < 3600) return `Edited ${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `Edited ${Math.floor(s / 3600)} h ago`;
  const d = Math.floor(s / 86400);
  return d === 1 ? 'Edited yesterday' : d < 30 ? `Edited ${d} days ago` : `Edited ${new Date(t).toLocaleDateString()}`;
}

const thumb = (t: PartType) => ({ id: t, type: t, x: 0, y: 0, rot: 0 as const, props: PARTS[t].defaults });

// ---------- your projects ----------

function Projects({ saved, currentId, onOpen, onDelete, title = 'Your projects' }: { saved: Saved[]; currentId: string; onOpen: (id: string) => void; onDelete: (id: string) => void; title?: string }) {
  return (
    <section aria-labelledby="yours">
      <h2 id="yours" className="text-[22px] leading-tight font-semibold tracking-[-0.025em]">{title}</h2>
      <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {saved.slice(0, 12).map(item => (
          <li key={item.id} className="group relative">
            <button onClick={() => onOpen(item.id)} className="flex w-full flex-col overflow-hidden rounded-xl border border-line bg-surface text-left transition-colors hover:border-line-2">
              <span className="block h-28 w-full border-b border-line bg-canvas p-3" style={dots}><CircuitPreview project={item.project} /></span>
              <span className="block w-full px-3.5 py-3 pr-12">
                <span className="block truncate text-[14px] font-semibold">{item.project.name}</span>
                <span className="mt-0.5 flex items-center gap-1.5 text-[12.5px] text-fg-2">
                  {item.id === currentId && <span className="h-1.5 w-1.5 rounded-full bg-ok" aria-hidden="true" />}
                  {item.id === currentId ? 'Open now' : ago(item.updated)}
                </span>
              </span>
            </button>
            <button onClick={() => onDelete(item.id)} aria-label={`Delete ${item.project.name}`} data-tip="Delete" data-tip-pos="top"
              className="btn btn-ghost btn-sm btn-icon absolute right-2.5 bottom-3.5 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100">
              <Trash2 size={14} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---------- the circuits, as a list you work down ----------

const LEVELS: { level: Starter['level']; blurb: string; minutes: number }[] = [
  { level: 'Start here', blurb: 'No experience needed.', minutes: 5 },
  { level: 'Next steps', blurb: 'Read sensors, fade lights, make sound and look at signals.', minutes: 10 },
  { level: 'Bigger builds', blurb: 'Several parts working together, like a real project.', minutes: 20 },
];
const ORDER = LEVELS.flatMap(l => STARTERS.filter(s => s.level === l.level));
const minutes = (s: Starter) => LEVELS.find(l => l.level === s.level)?.minutes ?? 10;

/** The part that says the most about a circuit, for its small picture in the list. */
const KEY_PART: PartType[] = ['neopixel', 'seg7', 'lcd', 'ultrasonic', 'servo', 'motor', 'ne555', 'multimeter', 'rgb_led', 'buzzer', 'ldr', 'potentiometer', 'capacitor', 'scope', 'battery', 'button', 'led', 'resistor'];
const keyPart = (s: Starter) => KEY_PART.find(t => s.parts.includes(t)) ?? s.parts[0];

function CircuitCard({ s, onOpen }: { s: Starter; onOpen: () => void }) {
  const project = useMemo(() => s.build(), [s]);
  const kinds = [...new Set(s.parts)].filter(t => t !== 'breadboard');
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface">
      <div className="aspect-[2.1/1] border-b border-line bg-canvas px-5 py-4" style={dots}><CircuitPreview project={project} /></div>
      <div className="p-6">
        <p className="text-[13px] text-fg-2">{s.level}, about {minutes(s)} minutes</p>
        <h3 className="mt-1 text-[21px] leading-tight font-semibold tracking-[-0.02em]">{s.title}</h3>
        <p className="mt-2 text-[14px] leading-relaxed text-fg-2">{s.summary}</p>
        <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2" aria-label="Parts">
          {kinds.map(t => <li key={t} className="flex items-center gap-1.5 text-[13px] text-fg-2"><PartThumb part={thumb(t)} size={18} />{PARTS[t].name}</li>)}
        </ul>
        {s.tryIt[0] && (
          <p className="mt-5 border-l-2 border-line-2 pl-3 text-[13.5px] leading-relaxed text-fg-2"><span className="font-semibold text-fg">Then try this: </span>{s.tryIt[0]}</p>
        )}
        <button className="btn btn-primary mt-6 h-11 w-full rounded-[10px] text-[14px]" onClick={onOpen}>Build this circuit</button>
      </div>
    </div>
  );
}

function Circuits({ onOpen, tried = [], title }: { onOpen: (id: string) => void; tried?: string[]; title?: string }) {
  const [pick, setPick] = useState(ORDER[0].id);
  const picked = ORDER.find(s => s.id === pick) ?? ORDER[0];
  return (
    <section aria-labelledby="circuits">
      <Heading id="circuits" title={title ?? `${STARTERS.length} guided circuits`}
        note="Each one opens wired up with its code, so you can press Start right away. They get harder as you go down the list." />
      <div className="mt-10 grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,25rem)] lg:gap-14 xl:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]">
        <div className="space-y-10">
          {LEVELS.map(({ level, blurb }) => (
            <div key={level}>
              <div className="border-b border-line pb-3">
                <h3 className="text-[17px] font-semibold tracking-[-0.015em]">{level}</h3>
                <p className="mt-0.5 text-[13.5px] text-fg-2">{blurb}</p>
              </div>
              <ol className="mt-2">
                {ORDER.filter(s => s.level === level).map(s => (
                  <li key={s.id}>
                    <button onClick={() => onOpen(s.id)} onMouseEnter={() => setPick(s.id)} onFocus={() => setPick(s.id)}
                      className={`grid w-full grid-cols-[2.75rem_minmax(0,1fr)] items-center gap-x-4 rounded-xl px-2 py-2.5 text-left transition-colors hover:bg-surface-2 sm:grid-cols-[1.25rem_2.75rem_minmax(0,1fr)] sm:px-3 ${s.id === pick ? 'lg:bg-surface-2' : ''}`}>
                      <span className="hidden justify-end text-[13px] text-fg-3 tabular-nums sm:flex">{tried.includes(s.id) ? <Check size={15} strokeWidth={2.5} className="text-ok" aria-label="Tried" /> : ORDER.indexOf(s) + 1}</span>
                      <span className="grid h-11 w-11 place-items-center rounded-lg border border-line bg-surface"><PartThumb part={thumb(keyPart(s))} size={28} /></span>
                      <span className="min-w-0">
                        <span className="flex items-baseline justify-between gap-3">
                          <span className="text-[15px] font-semibold tracking-[-0.01em]">{s.title}</span>
                          <span className="shrink-0 text-[12.5px] whitespace-nowrap text-fg-2 tabular-nums">{minutes(s)} min</span>
                        </span>
                        <span className="mt-0.5 block text-[13.5px] leading-snug text-fg-2">{s.summary}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
        <aside className="hidden lg:block" aria-label={`About ${picked.title}`}>
          <div className="sticky top-6"><CircuitCard s={picked} onOpen={() => onOpen(picked.id)} /></div>
        </aside>
      </div>
    </section>
  );
}

// ---------- challenges ----------

function Challenges({ done, onChallenge }: { done: string[]; onChallenge: (id: string) => void }) {
  const passed = CHALLENGES.filter(c => done.includes(c.id)).length;
  return (
    <section aria-labelledby="challenges">
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
        <Heading id="challenges" title="Challenges"
          note="Each one sets a target, like a blink at exactly 2 Hz, and checks your running circuit until you hit it." />
        <div className="flex items-center gap-3 text-[13px] text-fg-2">
          <span className="h-1.5 w-28 overflow-hidden rounded-full bg-surface-3" aria-hidden="true">
            <span className="block h-full rounded-full bg-ok" style={{ width: `${(passed / CHALLENGES.length) * 100}%` }} />
          </span>
          <span className="tabular-nums">{passed} of {CHALLENGES.length} passed</span>
        </div>
      </div>
      <ol className="mt-8 grid gap-x-10 md:grid-cols-2">
        {CHALLENGES.map((c, i) => {
          const ok = done.includes(c.id);
          return (
            <li key={c.id} className={`border-b border-line ${i === 0 ? 'border-t' : ''} ${i === 1 ? 'md:border-t' : ''}`}>
              <button onClick={() => onChallenge(c.id)} className="group flex w-full items-center gap-4 py-4 text-left">
                <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${ok ? 'bg-ok text-on-inverse' : 'border-[1.5px] border-line-2'}`}>
                  {ok && <Check size={14} strokeWidth={3} aria-hidden="true" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold tracking-[-0.01em] decoration-line-2 underline-offset-4 group-hover:underline">{c.title}</span>
                  <span className="mt-0.5 block text-[13.5px] leading-snug text-fg-2">{c.goal}</span>
                </span>
                <span className="sr-only">{ok ? 'Passed.' : 'Not passed yet.'}</span>
                <span className="shrink-0 text-[13px] font-medium text-fg-2 transition-colors group-hover:text-fg">{ok ? 'Try again' : 'Start'}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

// ---------- the tools, drawn small ----------

function ScopeArt() {
  const d = Array.from({ length: 8 }, (_, i) => `H${i * 100 + 60}V26H${i * 100 + 100}V74`).join('');
  return (
    <div className="relative h-full overflow-hidden rounded-lg bg-[#06100a] shadow-[inset_0_1px_8px_rgb(0_0_0/0.6)]">
      <div className="scope-grid absolute inset-0" />
      <svg className="tool-run absolute inset-y-0 left-0 h-full w-[200%]" viewBox="0 0 800 100" preserveAspectRatio="none" aria-hidden="true">
        <path d={`M0 74${d}`} fill="none" stroke="#3dff8b" strokeOpacity={0.18} strokeWidth={8} vectorEffect="non-scaling-stroke" />
        <path d={`M0 74${d}`} fill="none" stroke="#8dffbf" strokeWidth={2} vectorEffect="non-scaling-stroke" />
      </svg>
      <span className="absolute right-2.5 bottom-2 font-mono text-[10.5px] text-[#8dffbf]/80">490 Hz</span>
    </div>
  );
}

const SEG: Record<string, string> = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', ' ': '' };
const SEG_RECT: Record<string, [number, number, number, number]> = { a: [3, 0, 10, 3], b: [13, 3, 3, 11], c: [13, 16, 3, 11], d: [3, 27, 10, 3], e: [0, 16, 3, 11], f: [0, 3, 3, 11], g: [3, 13.5, 10, 3] };
/** Digits drawn the way an LCD draws them, segment by segment. */
function SevenSeg({ text }: { text: string }) {
  const chars: { ch: string; dot: boolean }[] = [];
  for (const ch of text) { if (ch === '.' && chars.length) chars[chars.length - 1].dot = true; else chars.push({ ch, dot: false }); }
  return (
    <svg viewBox={`0 0 ${chars.length * 22} 32`} className="h-[34px] w-auto" aria-hidden="true">
      <g transform="skewX(-7) translate(4 1)">
        {chars.map(({ ch, dot }, i) => (
          <g key={i} transform={`translate(${i * 22} 0)`}>
            {Object.entries(SEG_RECT).map(([s, [x, y, w, h]]) => <rect key={s} x={x} y={y} width={w} height={h} rx={1} fill="#1b2416" opacity={SEG[ch]?.includes(s) ? 0.92 : 0.07} />)}
            {dot && <rect x={17.5} y={27} width={3} height={3} rx={1} fill="#1b2416" opacity={0.92} />}
          </g>
        ))}
      </g>
    </svg>
  );
}

function MeterArt() {
  return (
    <div className="grid h-full place-items-center">
      <div className="flex items-center gap-4 rounded-2xl bg-[#1d1e22] p-3.5 pr-4 shadow-[0_14px_30px_-18px_rgb(0_0_0/0.7)]">
        <div className="lcd flex h-[74px] w-[150px] items-end gap-1.5 rounded-lg px-3 pb-3"><SevenSeg text=" 4.98" /><span className="mb-0.5 font-mono text-[13px] font-semibold text-[#1b2416]">V</span></div>
        <svg viewBox="0 0 80 80" className="h-[70px] w-[70px]" aria-hidden="true">
          <circle cx={40} cy={40} r={34} fill="#2a2b30" stroke="#3a3b41" />
          {[['V', -50], ['mA', 0], ['Ω', 50]].map(([l, a]) => {
            const rad = ((Number(a) - 90) * Math.PI) / 180;
            return <text key={l as string} x={40 + Math.cos(rad) * 26} y={40 + Math.sin(rad) * 26 + 3} textAnchor="middle" fontSize={8.5} fill="#a3a7b0" fontFamily="var(--font-mono)">{l}</text>;
          })}
          <g transform="rotate(-50 40 40)">
            <circle cx={40} cy={40} r={16} fill="#4a4d55" />
            <rect x={38.6} y={23} width={2.8} height={11} rx={1.4} fill="#f4f4f5" />
          </g>
        </svg>
      </div>
    </div>
  );
}

function LogicArt() {
  const lanes: [string, string, number][] = [['D2', '#e7c25a', 1], ['D3', '#5fd0e6', 2], ['D4', '#d08ae6', 4]];
  return (
    <div className="relative h-full overflow-hidden rounded-lg bg-[#0d0d10] shadow-[inset_0_1px_8px_rgb(0_0_0/0.6)]">
      {lanes.map(([name, color, k], i) => {
        const y0 = 12 + i * 46, per = 200 / k;
        let d = `M0 ${y0 + 28}`;
        for (let x = 0; x < 1600; x += per) d += `H${x + per / 2}V${y0 + 8}H${x + per}V${y0 + 28}`;
        return (
          <div key={name}>
            <span className="absolute left-2.5 font-mono text-[10px] font-semibold" style={{ top: y0 + 11, color }}>{name}</span>
            <svg className="tool-lane absolute top-0 left-9 h-[160px] w-[1600px]" viewBox="0 0 1600 160" aria-hidden="true">
              <path d={d} fill="none" stroke={color} strokeWidth={2} />
            </svg>
          </div>
        );
      })}
    </div>
  );
}

const DEBUG: Seg[][] = [
  [['keyword', 'int'], ['', ' count = '], ['number', '0'], ['punct', ';']],
  [['keyword', 'void'], ['', ' '], ['function', 'loop'], ['punct', '() {']],
  [['', '  '], ['function', 'digitalWrite'], ['punct', '('], ['number', '13'], ['punct', ', '], ['', 'HIGH'], ['punct', ');']],
  [['', '  count++;']],
  [['', '  '], ['function', 'delay'], ['punct', '('], ['number', '500'], ['punct', ');']],
  [['punct', '}']],
];
function DebugArt() {
  return (
    <div className="relative h-full overflow-hidden rounded-lg border border-line bg-[var(--code-bg)] pt-1.5 font-mono text-[11px] leading-[16px] text-[var(--code-fg)]">
      {DEBUG.map((segs, i) => (
        <div key={i} className={`flex items-center whitespace-pre ${i === 2 ? 'bg-[color-mix(in_srgb,var(--warn)_16%,transparent)] shadow-[inset_2px_0_0_var(--warn)]' : ''}`}>
          <span className="flex w-9 shrink-0 items-center justify-end gap-1 pr-2.5 text-[var(--code-gutter)]">
            {i === 2 && <span className="h-1.5 w-1.5 rounded-full bg-bad" aria-hidden="true" />}{i + 1}
          </span>
          <Code segs={segs} />
          {i === 0 && <span className="ml-3 rounded px-1.5 text-[var(--code-comment)] italic" style={{ background: 'color-mix(in srgb, var(--code-fg) 8%, transparent)' }}>count = 7</span>}
        </div>
      ))}
      <div className="absolute inset-x-0 bottom-0 border-t border-line bg-[var(--code-bg)] px-2.5 py-1.5 font-sans text-[11.5px] text-fg-2">Paused at line 3</div>
    </div>
  );
}

function SchematicArt() {
  return (
    <svg viewBox="0 0 240 120" className="h-full w-full" aria-hidden="true">
      <g fill="none" stroke="var(--fg)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <path d="M40 30V18M30 18H50" />
        <path d="M40 30H70L76 22L88 38L100 22L112 38L124 22L130 30H160" />
        <path d="M160 30V52" /><path d="M150 70H170" /><path d="M160 70V96" />
        <path d="M146 96H174M151 101H169M156 106H164" />
      </g>
      <circle cx={160} cy={60} r={15} fill="#ef2b2d" opacity={0.3} filter="url(#xl-glow-sm)" />
      <path d="M150 52H170L160 70Z" fill="#ef2b2d" stroke="var(--fg)" strokeWidth={2} strokeLinejoin="round" />
      <path d="M175 50L185 42M179 58L189 50" stroke="#ef2b2d" strokeWidth={1.6} strokeLinecap="round" />
      <text x={40} y={11} textAnchor="middle" fontSize={9} fill="var(--fg)" fontFamily="var(--font-mono)" fontWeight={600}>+5V</text>
      <text x={100} y={53} textAnchor="middle" fontSize={8.5} fill="var(--fg-2)" fontFamily="var(--font-mono)">R1 220 Ω</text>
      <text x={182} y={76} fontSize={8.5} fill="var(--fg-2)" fontFamily="var(--font-mono)">LED1</text>
      <rect x={128} y={8} width={42} height={15} rx={7.5} fill="var(--surface)" stroke="var(--line-2)" />
      <text x={149} y={18.5} textAnchor="middle" fontSize={8.5} fill="var(--fg)" fontFamily="var(--font-mono)">2.95 V</text>
    </svg>
  );
}

function ThreeDArt() {
  const project = useMemo(() => STARTERS.find(s => s.id === 'ne555')?.build() ?? STARTERS[0].build(), []);
  // ne555: the circuit with the most going on, so the 3D picture has something to show.
  return (
    <div className="iso-wrap grid h-full place-items-center overflow-hidden">
      <div className="iso aspect-[4/3] w-[min(64%,420px)] rounded-lg border border-line-2 bg-surface p-2" style={dots}><CircuitPreview project={project} /></div>
    </div>
  );
}

/** Lights the tile's edge where the cursor is. */
const spot = (e: React.PointerEvent<HTMLElement>) => {
  const r = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty('--x', `${e.clientX - r.left}px`);
  e.currentTarget.style.setProperty('--y', `${e.clientY - r.top}px`);
};

function Tile({ title, text, className = '', children }: { title: string; text: string; className?: string; children: ReactNode }) {
  return (
    <li className={`spot tool flex flex-col overflow-hidden rounded-2xl border border-line bg-surface ${className}`} onPointerMove={spot}>
      <div className="p-6 pb-0">
        <h3 className="text-[16px] font-semibold tracking-[-0.015em]">{title}</h3>
        <p className="mt-1 max-w-[30rem] text-[13.5px] leading-relaxed text-fg-2">{text}</p>
      </div>
      <div className="min-h-0 flex-1 p-4 pt-5">{children}</div>
    </li>
  );
}

function Bento({ onDiscover }: { onDiscover: () => void }) {
  return (
    <section aria-labelledby="tools">
      <div className="mx-auto max-w-[44rem] text-center">
        <h2 id="tools" className="text-shine text-[clamp(30px,5vw,48px)] leading-[1.05] font-semibold tracking-[-0.04em] text-balance">Every tool from a real bench, built in.</h2>
        <p className="mt-4 text-[16px] leading-relaxed text-pretty text-fg-2">They all read the same running simulation, so what they show is what your circuit is doing.</p>
      </div>
      <ul className="mt-12 grid auto-rows-[minmax(250px,auto)] gap-4 md:grid-cols-2 lg:grid-cols-6">
        <Tile title="See it built in 3D" text="The same circuit at true scale, every part modelled. Orbit around it while it runs." className="md:col-span-2 lg:col-span-4 lg:row-span-2">
          <div className="h-full min-h-[260px] rounded-xl border border-line bg-canvas" style={dots}><ThreeDArt /></div>
        </Tile>
        <Tile title="Oscilloscope" text="Probe any pin and watch its signal over time." className="lg:col-span-2"><div className="h-[150px]"><ScopeArt /></div></Tile>
        <Tile title="Multimeter" text="Volts, milliamps and ohms, anywhere in the circuit." className="lg:col-span-2"><div className="h-[150px] rounded-xl border border-line bg-canvas" style={dots}><MeterArt /></div></Tile>
        <Tile title="Debugger" text="Pause on a line and watch every variable change." className="lg:col-span-2"><div className="h-[150px]"><DebugArt /></div></Tile>
        <Tile title="Schematic" text="Drawn for you from the breadboard, with voltages on every wire." className="lg:col-span-2"><div className="h-[150px] rounded-xl border border-line bg-canvas p-2" style={dots}><SchematicArt /></div></Tile>
        <Tile title="Logic analyzer" text="Every digital pin on its own lane, with cursors to time the edges." className="lg:col-span-2"><div className="h-[150px]"><LogicArt /></div></Tile>
      </ul>
      <div className="mt-8 flex flex-col items-center gap-4 text-center">
        <p className="max-w-[46rem] text-[14px] leading-relaxed text-fg-2">Also in the lab: a serial monitor and plotter, a code and wiring check, calculators, custom chips, PCB export, timeline replay, share links, classroom lessons and fault hunting.</p>
        <button className="btn h-10 rounded-full px-5" onClick={onDiscover}><Box size={14} aria-hidden="true" />See every part in 3D</button>
      </div>
    </section>
  );
}

// ---------- the dashboard, for people coming back ----------

function Bar({ value, total }: { value: number; total: number }) {
  return (
    <span className="block h-1.5 overflow-hidden rounded-full bg-surface-3" aria-hidden="true">
      <span className="block h-full rounded-full bg-fg" style={{ width: `${total ? (value / total) * 100 : 0}%` }} />
    </span>
  );
}

function Dashboard({ saved, currentId, tried, done, account, accounts, onOpenSaved, onDelete, onOpen, onBlank, onSignUp }: {
  saved: Saved[]; currentId: string; tried: string[]; done: string[]; account: Account | null; accounts: boolean;
  onOpenSaved: (id: string) => void; onDelete: (id: string) => void; onOpen: (id: string) => void; onBlank: () => void; onSignUp: () => void;
}) {
  const last = saved[0];
  const next = ORDER.find(s => !tried.includes(s.id)) ?? ORDER[0];
  const triedCount = ORDER.filter(s => tried.includes(s.id)).length;
  const passed = CHALLENGES.filter(c => done.includes(c.id)).length;
  const first = account?.name?.split(' ')[0];
  return (
    <section aria-labelledby="welcome" className="mx-auto max-w-[1200px] px-5 pt-10 sm:px-10 sm:pt-14">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 id="welcome" className="text-[32px] leading-[1.05] font-semibold tracking-[-0.04em] sm:text-[40px]">{first ? `Welcome back, ${first}` : 'Welcome back'}</h1>
          <p className="mt-2 flex items-center gap-1.5 text-[14px] text-fg-2">
            {account ? <><Cloud size={14} aria-hidden="true" />Your projects save to {account.email}.</> : 'Your projects save in this browser.'}
          </p>
        </div>
        <button className="btn h-10 rounded-[10px] px-4 text-[14px]" onClick={onBlank}><Plus size={15} aria-hidden="true" />New blank project</button>
      </div>

      {!account && accounts && (
        <div className="mt-6 flex flex-col items-start gap-3 rounded-xl border border-line bg-surface px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[13.5px] text-fg-2">These projects are only on this computer. Sign up free to open them anywhere.</p>
          <button className="btn btn-primary h-9 shrink-0 px-4" onClick={onSignUp}>Sign up free</button>
        </div>
      )}

      <div className="mt-8 grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        {last ? (
          <button onClick={() => onOpenSaved(last.id)} className="group flex flex-col overflow-hidden rounded-2xl border border-line bg-surface text-left transition-colors hover:border-line-2 sm:flex-row">
            <span className="block aspect-[2/1] border-b border-line bg-canvas p-4 sm:aspect-auto sm:w-[58%] sm:border-r sm:border-b-0" style={dots}><CircuitPreview project={last.project} /></span>
            <span className="flex flex-1 flex-col p-5">
              <span className="text-[13px] text-fg-2">{last.id === currentId ? 'Open now' : ago(last.updated)}</span>
              <span className="mt-1 text-[20px] leading-tight font-semibold tracking-[-0.02em]">{last.project.name}</span>
              <span className="mt-1 text-[13.5px] text-fg-2">{last.project.parts.length} parts, {last.project.wires.length} wires</span>
              <span className="flex-1" />
              <span className="btn btn-primary mt-5 h-10 w-full rounded-[10px] text-[14px] sm:w-auto sm:self-start sm:px-5">Continue</span>
            </span>
          </button>
        ) : (
          <button onClick={() => onOpen('blink')} className="flex flex-col justify-between rounded-2xl border border-line bg-surface p-6 text-left transition-colors hover:border-line-2">
            <span className="text-[20px] font-semibold tracking-[-0.02em]">Build your first circuit</span>
            <span className="mt-1 text-[14px] text-fg-2">Blink an LED. It takes about five minutes.</span>
            <span className="btn btn-primary mt-6 h-10 self-start rounded-[10px] px-5 text-[14px]">Start</span>
          </button>
        )}
        <div className="rounded-2xl border border-line bg-surface p-6">
          <h2 className="text-[15px] font-semibold">Your progress</h2>
          <dl className="mt-4 space-y-4 text-[13.5px]">
            <div>
              <div className="flex justify-between"><dt className="text-fg-2">Circuits tried</dt><dd className="font-medium tabular-nums">{triedCount} of {ORDER.length}</dd></div>
              <div className="mt-2"><Bar value={triedCount} total={ORDER.length} /></div>
            </div>
            <div>
              <div className="flex justify-between"><dt className="text-fg-2">Challenges passed</dt><dd className="font-medium tabular-nums">{passed} of {CHALLENGES.length}</dd></div>
              <div className="mt-2"><Bar value={passed} total={CHALLENGES.length} /></div>
            </div>
          </dl>
          <div className="mt-5 flex items-center gap-3 border-t border-line pt-4">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-line bg-canvas"><PartThumb part={thumb(keyPart(next))} size={26} /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-[12.5px] text-fg-2">Next up</span>
              <span className="block truncate text-[14px] font-semibold">{next.title}</span>
            </span>
            <button className="btn shrink-0" onClick={() => onOpen(next.id)}>Start it</button>
          </div>
        </div>
      </div>

      {saved.length > 1 && <div className="mt-16"><Projects saved={saved.slice(1)} currentId={currentId} onOpen={onOpenSaved} onDelete={onDelete} title="More of your projects" /></div>}
    </section>
  );
}

// ---------- footer ----------

const LINKS: [string, string][] = [
  ['XavierLabs', XAVIERLABS.site], ['XavierLabs AI', XAVIERLABS.lab], ['About the maker', XAVIERLABS.about],
  ['GitHub', XAVIERLABS.github], ['Source code', XAVIERLABS.repo], ['Say hello', XAVIERLABS.contact],
];

function Footer() {
  return (
    <footer className="mt-28 border-t border-line">
      <div className="mx-auto grid max-w-[1200px] gap-8 px-5 py-10 sm:px-10 md:grid-cols-[1fr_auto] md:items-start">
        <div>
          <a href={XAVIERLABS.site} target="_blank" rel="noreferrer" className="flex w-fit items-center gap-2"><Logo size={18} /><span className="text-[15px] font-semibold tracking-tight">XavierLabs</span></a>
          <p className="mt-3 max-w-[24rem] text-[13.5px] leading-relaxed text-fg-2">A free electronics lab for students, teachers and makers.</p>
        </div>
        <ul className="grid grid-cols-2 gap-x-12 gap-y-2.5 text-[13.5px] sm:grid-cols-3">
          {LINKS.map(([label, href]) => <li key={label}><a className="text-fg-2 transition-colors hover:text-fg" href={href} target="_blank" rel="noreferrer">{label}</a></li>)}
        </ul>
      </div>
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-3 px-5 pb-10 text-[12.5px] text-fg-2 sm:px-10">
        <span>© {new Date().getFullYear()} XavierLabs. Made by Adrian Xavier Moral.</span>
        <span className="flex items-center gap-1.5">Press <span className="kbd">Ctrl</span><span className="kbd">K</span> to search</span>
      </div>
    </footer>
  );
}

// ---------- the page ----------

interface Account { email: string; name: string | null }

interface Props {
  saved: Saved[];
  currentId: string;
  challengesDone: string[];
  tried: string[];
  /** The signed-in person, or null. */
  account: Account | null;
  /** Whether sign-up is available at all. */
  accounts: boolean;
  onSignUp: () => void;
  onChallenge: (id: string) => void;
  onOpenSaved: (id: string) => void;
  onDelete: (id: string) => void;
  onOpen: (id: string) => void;
  onBlank: () => void;
  onDiscover: () => void;
}

export default function Home({ saved, currentId, challengesDone, tried, account, accounts, onSignUp, onChallenge, onOpenSaved, onDelete, onOpen, onBlank, onDiscover }: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  // Signed in: the dashboard. Signed out: the landing page, with any projects saved in this browser under the hero.
  const returning = !!account;
  return (
    <div ref={scroller} className="scroll h-full overflow-auto">
      {returning ? (
        <>
          <Dashboard saved={saved} currentId={currentId} tried={tried} done={challengesDone} account={account} accounts={accounts}
            onOpenSaved={onOpenSaved} onDelete={onDelete} onOpen={onOpen} onBlank={onBlank} onSignUp={onSignUp} />
          <div className="mx-auto mt-24 max-w-[1200px] space-y-24 px-5 sm:px-10 lg:space-y-32">
            <Circuits onOpen={onOpen} tried={tried} title="All circuits" />
            <Challenges done={challengesDone} onChallenge={onChallenge} />
          </div>
        </>
      ) : (
        <>
          <Hero onStart={() => onOpen('blink')} onBlank={onBlank} onSignUp={accounts ? onSignUp : undefined} onDiscover={onDiscover} scroller={scroller} />
          <div className="mx-auto mt-24 max-w-[1200px] space-y-24 px-5 sm:px-10 lg:mt-32 lg:space-y-36">
            {saved.length > 0 && <Projects saved={saved} currentId={currentId} onOpen={onOpenSaved} onDelete={onDelete} />}
            <HowItWorks />
            <Circuits onOpen={onOpen} tried={tried} />
            <Challenges done={challengesDone} onChallenge={onChallenge} />
            <Bento onDiscover={onDiscover} />
            {accounts && <AccountBand onSignUp={onSignUp} />}
          </div>
        </>
      )}
      <Footer />
    </div>
  );
}
