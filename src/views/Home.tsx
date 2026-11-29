import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  Activity, ArrowRight, ArrowUpRight, Box, Cable, CircleAlert, Clock, Code, Info, Layers, MousePointer2, Play, Plus,
  ShieldCheck, Terminal, Trash2, TriangleAlert, Trophy, Zap, Check,
} from 'lucide-react';
import { GithubMark, Logo } from './ui';
import { XAVIERLABS } from '../brand';
import type { Live, PartType, Project } from '../types';
import { PARTS, PART_ORDER, pivot, toWorld } from '../parts/catalog';
import { PartArt, PartThumb } from '../parts/PartArt';
import { STARTERS } from '../data/projects';
import { CHALLENGES } from '../data/challenges';
import type { Starter } from '../data/projects';
import type { Saved } from '../App';

const Bench3D = lazy(() => import('./Bench3D'));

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

const dots = { backgroundImage: 'radial-gradient(circle, var(--grid) 1px, transparent 1.3px)', backgroundSize: '16px 16px' };

/**
 * A faint circuit board behind the hero: copper traces with 45° bends,
 * vias and pads on a millimetre grid. Generated once from a fixed seed and
 * never animated, so it costs nothing after the first paint.
 */
function rng(seed: number) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const TRACES = (() => {
  const r = rng(7), G = 24, W = 1440, H = 760;
  const paths: string[] = [], vias: [number, number][] = [], pads: [number, number][] = [];
  const dirs = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  for (let n = 0; n < 34; n++) {
    let x = Math.round((r() * W) / G) * G, y = Math.round((r() * H) / G) * G;
    // Keep the middle, where the headline sits, mostly clear.
    if (Math.abs(x - W / 2) < 300 && y < 420 && r() < 0.8) x = r() < 0.5 ? x - 360 : x + 360;
    let d = Math.floor(r() * 4);
    let path = `M${x} ${y}`;
    pads.push([x, y]);
    const segs = 2 + Math.floor(r() * 3);
    for (let k = 0; k < segs; k++) {
      const len = (2 + Math.floor(r() * 7)) * G;
      const [dx, dy] = dirs[d];
      x += dx * len; y += dy * len;
      path += `L${x} ${y}`;
      if (k < segs - 1) {
        // A 45° chamfer into the next direction, the way PCB tools route.
        const nd = (d + (r() < 0.5 ? 1 : 3)) % 4;
        const [ex, ey] = dirs[nd];
        x += (dx + ex) * (G / 2); y += (dy + ey) * (G / 2);
        path += `L${x} ${y}`;
        d = nd;
      }
    }
    paths.push(path);
    vias.push([x, y]);
  }
  return { paths, vias, pads };
})();

function CircuitTraces({ className = '' }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={`pointer-events-none absolute inset-0 h-full w-full ${className}`} viewBox="0 0 1440 760" preserveAspectRatio="xMidYMid slice"
      style={{ maskImage: 'radial-gradient(ellipse 70% 65% at 50% 38%, transparent 30%, #000 75%)', WebkitMaskImage: 'radial-gradient(ellipse 70% 65% at 50% 38%, transparent 30%, #000 75%)' }}>
      <defs>
        <pattern id="xl-mm" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M24 0H0V24" fill="none" style={{ stroke: 'var(--line)' }} strokeWidth={0.6} /></pattern>
      </defs>
      <rect width="1440" height="760" fill="url(#xl-mm)" opacity={0.7} />
      <g fill="none" style={{ stroke: 'var(--fg)' }} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" opacity={0.09}>
        {TRACES.paths.map((d, i) => <path key={i} d={d} />)}
      </g>
      <g style={{ fill: 'var(--fg)' }} opacity={0.14}>
        {TRACES.pads.map(([x, y], i) => <rect key={i} x={x - 5} y={y - 5} width={10} height={10} rx={2} />)}
      </g>
      <g style={{ stroke: 'var(--fg)', fill: 'var(--app)' }} strokeWidth={2} opacity={0.16}>
        {TRACES.vias.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={5} />)}
      </g>
    </svg>
  );
}

/** Fades sections up as they scroll into view. */
function Reveal({ children, className = '', delay = 0, as: Tag = 'div' }: { children: ReactNode; className?: string; delay?: number; as?: 'div' | 'section' | 'li' }) {
  const ref = useRef<HTMLElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setShown(true); io.disconnect(); } }, { rootMargin: '0px 0px -8% 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <Tag ref={ref as never} className={`reveal ${shown ? 'in' : ''} ${className}`} style={{ transitionDelay: `${delay}ms` }}>{children}</Tag>;
}

const BLINK_CODE = [
  ['const int LED_PIN = 13;', ''],
  ['', ''],
  ['void setup() {', ''],
  ['  pinMode(LED_PIN, OUTPUT);', ''],
  ['}', ''],
  ['', ''],
  ['void loop() {', ''],
  ['  digitalWrite(LED_PIN, HIGH);', 'on'],
  ['  delay(1000);', ''],
  ['  digitalWrite(LED_PIN, LOW);', 'off'],
  ['  delay(1000);', ''],
  ['}', ''],
];

/** The Blink starter running, shown three ways: built in 3D, drawn in 2D, and as code. */
function Showcase({ dark }: { dark: boolean }) {
  const project = useMemo(() => STARTERS[0].build(), []);
  const [tab, setTab] = useState<'3d' | '2d' | 'code'>('3d');
  // The 3D bench (three.js, models, shadows) waits until the page has painted and the browser is idle.
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
    if (w.requestIdleCallback) { const id = w.requestIdleCallback(() => setIdle(true), { timeout: 1500 }); return () => w.cancelIdleCallback?.(id); }
    const t = setTimeout(() => setIdle(true), 600);
    return () => clearTimeout(t);
  }, []);
  const [on, setOn] = useState(true);
  useEffect(() => {
    if (still()) return;
    const t = setInterval(() => setOn(o => !o), 1000);
    return () => clearInterval(t);
  }, []);
  const live: Record<string, Live> = useMemo(() => ({ led: { b: on ? 1 : 0, ma: on ? 13.6 : 0 }, board: { on: true, b: on ? 1 : 0 } }), [on]);
  const preset = useMemo(() => ({ name: 'iso' as const, n: 0 }), []);
  const noop = () => {};

  return (
    <div className="showcase card relative overflow-hidden shadow-2xl">
      <div className="flex h-11 items-center gap-2 border-b border-line px-3">
        <span className="flex gap-1.5 pl-0.5" aria-hidden="true">{[0, 1, 2].map(i => <span key={i} className="h-2.5 w-2.5 rounded-full bg-surface-3" />)}</span>
        <span className="ml-2 text-[12.5px] font-medium">Blink an LED</span>
        <span className="chip ml-1 hidden sm:inline-flex"><span className="pulse-dot h-1.5 w-1.5 rounded-full bg-ok" aria-hidden="true" />Running</span>
        <span className="flex-1" />
        <div className="seg" role="tablist" aria-label="Showcase view">
          {([['3d', '3D'], ['2d', '2D'], ['code', 'Code']] as const).map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} aria-checked={tab === id} onClick={() => setTab(id)}>{label}</button>
          ))}
        </div>
      </div>
      <div className="relative aspect-[16/10] bg-canvas sm:aspect-[16/8]">
        {tab === '3d' && !idle && <div className="absolute inset-0 p-6" style={dots}><CircuitPreview project={project} live={live} /></div>}
        {tab === '3d' && idle && (
          <Suspense fallback={<div className="absolute inset-0 p-6" style={dots}><CircuitPreview project={project} live={live} /></div>}>
            <Bench3D parts={project.parts} wires={project.wires} live={live} running flow={{}} dark={dark} selected={[]} preset={preset}
              onSelect={noop} onPress={noop} onToggle={noop} autoRotate zoom={1.7} />
          </Suspense>
        )}
        {tab === '2d' && <div className="absolute inset-0 p-6" style={dots}><CircuitPreview project={project} live={live} /></div>}
        {tab === 'code' && (
          <div className="absolute inset-0 overflow-hidden px-5 py-4 font-mono text-[12.5px] leading-[1.7]" style={{ background: 'var(--code-bg)', color: 'var(--code-fg)' }}>
            {BLINK_CODE.map(([line, when], i) => {
              const hot = (when === 'on' && on) || (when === 'off' && !on);
              return (
                <div key={i} className={`-mx-2 flex rounded px-2 transition-colors duration-300 ${hot ? 'bg-surface-3' : ''}`}>
                  <span className="w-7 shrink-0 text-right select-none" style={{ color: 'var(--code-gutter)' }}>{i + 1}</span>
                  <span className="pl-4 whitespace-pre" style={{ color: hot ? 'var(--code-fg)' : line.startsWith('void') || line.startsWith('const') ? 'var(--code-keyword)' : 'var(--code-fg)', opacity: when && !hot ? 0.55 : 1 }}>{line || ' '}</span>
                </div>
              );
            })}
          </div>
        )}
        <div className="pointer-events-none absolute right-3 bottom-3 left-3 flex items-center justify-between gap-2">
          <span className="rounded-md bg-[color-mix(in_srgb,var(--surface)_85%,transparent)] px-2 py-1 font-mono text-[11px] text-fg-2 backdrop-blur">
            {on ? 'D13 HIGH · LED 13.6 mA' : 'D13 LOW · LED off'}
          </span>
          {tab === '3d' && <span className="hidden rounded-md bg-[color-mix(in_srgb,var(--surface)_85%,transparent)] px-2 py-1 text-[11px] text-fg-3 backdrop-blur sm:inline">Drag to orbit</span>}
        </div>
      </div>
    </div>
  );
}

const SPECS: [string, string, string][] = [
  ['Simulation', 'Nodal solver', 'Every voltage and current, 60 times a second'],
  ['Views', 'Breadboard · Schematic · 3D', 'One circuit, always in sync'],
  ['Instruments', 'Scope · Meter · Logic analyzer', 'Probe any pin while it runs'],
  ['Code', 'Arduino C++', 'Uno and ESP32, with a serial monitor'],
  ['Export', 'SPICE · Gerber · SVG', 'From a lesson to a real board'],
];

/** The spec strip under the hero, laid out like the first table of a datasheet. */
function SpecSheet() {
  return (
    <div className="mx-auto max-w-[1240px] px-5 sm:px-10">
      <dl className="grid overflow-hidden rounded-xl border border-line bg-surface sm:grid-cols-2 lg:grid-cols-5">
        {SPECS.map(([k, v, note], i) => (
          <div key={k} className={`px-5 py-4 ${i ? 'border-t border-line sm:border-t-0 lg:border-l' : ''} ${i === 2 ? 'sm:border-t lg:border-t-0' : ''} ${i % 2 ? 'sm:border-l' : ''}`}>
            <dt className="font-mono text-[10.5px] tracking-[0.08em] text-fg-3 uppercase">{k}</dt>
            <dd className="mt-1.5 text-[14px] font-semibold tracking-tight">{v}</dd>
            <dd className="mt-0.5 text-[12px] text-fg-3">{note}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** A small hand-drawn schematic of a battery, resistor and LED loop. */
function MiniSchematic() {
  const S = { stroke: 'var(--fg)', fill: 'none', strokeWidth: 1.6, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
  return (
    <svg viewBox="0 0 240 150" className="h-full w-full" aria-hidden="true">
      <path d="M40 30H95M145 30H200V60M200 92V120H40V87M40 63V30" {...S} />
      <path d="M95 30L99 22L107 38L115 22L123 38L131 22L139 38L145 30" {...S} />
      <path d="M190 60H210M200 60V62L191 76H209L200 62M190 76H210" {...S} />
      <path d="M200 76V92M207 64L215 56M211 70L219 62" {...S} strokeWidth={1.2} />
      <path d="M28 63H52M34 70H46M28 77H52M34 84H46" {...S} />
      <text x={120} y={16} textAnchor="middle" style={{ fontSize: 9, fontFamily: '"Geist Mono", monospace', fill: 'var(--fg-2)' }}>R1 220 Ω</text>
      <text x={218} y={84} style={{ fontSize: 9, fontFamily: '"Geist Mono", monospace', fill: 'var(--fg-2)' }}>LED1</text>
      <text x={6} y={60} style={{ fontSize: 9, fontFamily: '"Geist Mono", monospace', fill: 'var(--fg-2)' }}>9 V</text>
      <circle cx={200} cy={120} r={2.6} style={{ fill: 'var(--fg)' }} />
    </svg>
  );
}

/** A probe graph: one digital pin and one charging capacitor. */
function ProbeGraph() {
  return (
    <div className="mx-5 mb-5 overflow-hidden rounded-lg border border-line p-3" style={{ background: 'var(--code-bg)' }}>
      <svg viewBox="0 0 400 120" className="h-36 w-full" aria-hidden="true">
        {[30, 60, 90].map(y => <line key={y} x1={0} x2={400} y1={y} y2={y} style={{ stroke: 'var(--line)' }} strokeWidth={0.8} />)}
        <path d="M0 100H40V20H100V100H160V20H220V100H280V20H340V100H400" fill="none" stroke="#22d3ee" strokeWidth={2} />
        <path d="M0 100C30 100 40 40 100 34S150 96 160 98S200 40 220 36S270 96 280 98S330 40 340 36S390 94 400 98" fill="none" stroke="#f5c518" strokeWidth={2} />
        <line x1={160} x2={160} y1={0} y2={120} style={{ stroke: 'var(--fg-2)' }} strokeDasharray="4 4" />
        <line x1={280} x2={280} y1={0} y2={120} style={{ stroke: 'var(--fg-2)' }} strokeDasharray="4 4" />
      </svg>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-fg-2">
        <span><span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-[#22d3ee]" />P1 OUT · 0.48 Hz · 67%</span>
        <span><span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-[#f5c518]" />P2 C1 · 3.0–6.0 V</span>
        <span className="text-fg-3">A→B 2.08 s</span>
      </div>
    </div>
  );
}

// ---------- Bento visuals ----------

function ScopeScreen() {
  const wave = Array.from({ length: 14 }, (_, i) => `${i * 40},${i % 2 ? 22 : 62} ${i * 40 + 40},${i % 2 ? 22 : 62}`).join(' ');
  return (
    <div className="mx-5 mb-5 overflow-hidden rounded-lg border border-line-2 bg-[#06100b] p-2">
      <svg viewBox="0 0 280 84" className="h-24 w-full" aria-hidden="true">
        {[1, 2, 3, 4, 5, 6].map(i => <line key={i} x1={i * 40} x2={i * 40} y1={0} y2={84} stroke="#1c3a29" strokeWidth={0.6} />)}
        {[1, 2, 3].map(i => <line key={i} x1={0} x2={280} y1={i * 21} y2={i * 21} stroke="#1c3a29" strokeWidth={0.6} />)}
        <g className="scope-run"><polyline points={wave} fill="none" stroke="#45f29a" strokeWidth={2} strokeLinejoin="round" style={{ filter: 'drop-shadow(0 0 4px #45f29a)' }} /></g>
        <text x={6} y={11} fill="#45f29a" fontSize={8} fontFamily="Geist Mono, monospace">490 Hz · 50% · 5 V/div</text>
      </svg>
    </div>
  );
}

function CurrentLoop() {
  return (
    <div className="mx-5 mb-5 flex items-center gap-4 rounded-lg border border-line bg-canvas px-4 py-3" style={dots}>
      <svg viewBox="0 0 120 60" className="h-16 w-28 shrink-0" aria-hidden="true">
        <rect x={8} y={8} width={104} height={44} rx={8} fill="none" stroke="var(--line-2)" strokeWidth={3} />
        <rect x={8} y={8} width={104} height={44} rx={8} fill="none" stroke="var(--fg)" strokeWidth={2} strokeDasharray="2.6 9.4" strokeLinecap="round" className="xl-flow" />
        <circle cx={60} cy={8} r={6} fill="#ff4040" style={{ filter: 'drop-shadow(0 0 6px #ff4040)' }} />
        <rect x={100} y={22} width={24} height={16} rx={3} fill="var(--surface-3)" stroke="var(--line-2)" />
      </svg>
      <div className="font-mono text-[11.5px] leading-relaxed">
        <p className="text-fg">I = 13.6 mA</p>
        <p className="text-fg-3">V<sub>LED</sub> = 2.01 V</p>
        <p className="text-fg-3">R = 220 Ω</p>
      </div>
    </div>
  );
}

function CheckList() {
  const rows: [ReactNode, string, string][] = [
    [<CircleAlert key="a" size={14} className="text-bad" />, 'Short circuit', '5V joined to GND'],
    [<TriangleAlert key="b" size={14} className="text-warn" />, 'No resistor', 'LED1 will burn out'],
    [<TriangleAlert key="c" size={14} className="text-warn" />, 'In backwards', 'C1 is reversed'],
    [<Info key="d" size={14} className="text-fg-3" />, 'Extra wire', 'Does nothing'],
  ];
  return (
    <ul className="mx-5 mb-5 divide-y divide-line overflow-hidden rounded-lg border border-line bg-canvas">
      {rows.map(([icon, t, s]) => (
        <li key={t} className="flex items-center gap-2.5 px-3 py-2 text-[12px]">{icon}<span className="font-medium">{t}</span><span className="ml-auto text-fg-3">{s}</span></li>
      ))}
    </ul>
  );
}

function CodeSnip() {
  const k = { color: 'var(--code-keyword)', fontWeight: 600 }, f = { color: 'var(--code-function)' }, n = { color: 'var(--code-number)' }, s = { color: 'var(--code-string)' }, c = { color: 'var(--code-comment)' };
  return (
    <pre className="mx-5 mb-5 overflow-hidden rounded-lg border border-line px-3.5 py-3 font-mono text-[11.5px] leading-[1.7]" style={{ background: 'var(--code-bg)', color: 'var(--code-fg)' }}>
      <span style={k}>int</span> raw = <span style={f}>analogRead</span>(A0);{'\n'}
      <span style={k}>int</span> pct = <span style={f}>map</span>(raw, <span style={n}>0</span>, <span style={n}>1023</span>, <span style={n}>0</span>, <span style={n}>100</span>);{'\n'}
      Serial.<span style={f}>print</span>(<span style={s}>"light:"</span>);{'\n'}
      Serial.<span style={f}>println</span>(pct); <span style={c}>// graphed live</span>
    </pre>
  );
}

function Keys() {
  const keys: [string, string][] = [['Box select', 'drag'], ['Copy, paste', 'Ctrl C V'], ['Rotate', 'R'], ['Nudge', '← →'], ['Align', '8 ways'], ['Fit', 'F']];
  return (
    <div className="mx-5 mb-5 grid grid-cols-2 gap-1.5">
      {keys.map(([a, b]) => (
        <span key={a} className="flex items-center justify-between rounded-md border border-line bg-canvas px-2.5 py-1.5 text-[12px]">
          {a}<span className="kbd">{b}</span>
        </span>
      ))}
    </div>
  );
}

function Tile({ icon, title, text, children, className = '', delay = 0 }: { icon: ReactNode; title: string; text: string; children?: ReactNode; className?: string; delay?: number }) {
  return (
    <Reveal delay={delay} className={`bento card flex flex-col overflow-hidden ${className}`}>
      <div className="p-5 pb-4">
        <span className="mb-3 grid h-8 w-8 place-items-center rounded-lg border border-line-2 bg-surface-2 text-fg-2">{icon}</span>
        <h3 className="text-[15px] font-semibold tracking-tight">{title}</h3>
        <p className="mt-1 text-[12.5px] leading-relaxed text-fg-2">{text}</p>
      </div>
      <div className="mt-auto flex min-h-0 flex-1 flex-col justify-end">{children}</div>
    </Reveal>
  );
}

// ---------- Projects ----------

const LEVEL_DOTS: Record<Starter['level'], number> = { 'Start here': 1, 'Next steps': 2, 'Bigger builds': 3 };
const MINUTES: Record<Starter['level'], number> = { 'Start here': 5, 'Next steps': 10, 'Bigger builds': 20 };
const thumb = (t: PartType) => ({ id: t, type: t, x: 0, y: 0, rot: 0 as const, props: PARTS[t].defaults });

function StarterCard({ s, onOpen }: { s: Starter; onOpen: () => void }) {
  const project = useMemo(() => s.build(), [s]);
  const kinds = [...new Set(s.parts)].filter(t => t !== 'breadboard');
  return (
    <li>
      <button onClick={onOpen} className="group card flex h-full w-full flex-col overflow-hidden text-left transition-all hover:-translate-y-0.5 hover:border-line-2 hover:shadow-xl">
        <div className="relative h-40 w-full overflow-hidden border-b border-line bg-canvas p-4" style={dots}>
          <div className="h-full transition-transform duration-500 group-hover:scale-[1.04]"><CircuitPreview project={project} /></div>
          <span className="absolute top-3 left-3 flex items-center gap-1 rounded-md bg-[color-mix(in_srgb,var(--surface)_85%,transparent)] px-1.5 py-1 backdrop-blur" aria-label={`Difficulty ${LEVEL_DOTS[s.level]} of 3`}>
            {[1, 2, 3].map(i => <span key={i} className={`h-1.5 w-3 rounded-full ${i <= LEVEL_DOTS[s.level] ? 'bg-fg' : 'bg-line-2'}`} />)}
          </span>
          <span className="absolute right-3 bottom-3 flex h-8 w-8 translate-y-1 items-center justify-center rounded-full bg-inverse text-on-inverse opacity-0 shadow-lg transition-all group-hover:translate-y-0 group-hover:opacity-100" aria-hidden="true">
            <Play size={13} fill="currentColor" />
          </span>
        </div>
        <div className="flex w-full flex-1 flex-col p-4">
          <h3 className="text-[14px] font-semibold">{s.title}</h3>
          <p className="mt-1 line-clamp-2 flex-1 text-[12.5px] leading-relaxed text-fg-2">{s.summary}</p>
          <div className="mt-4 flex items-center gap-1.5">
            <span className="flex -space-x-1.5">
              {kinds.slice(0, 4).map(t => (
                <span key={t} className="grid h-6 w-6 place-items-center rounded-full border border-line bg-surface-2" data-tip={PARTS[t].name} data-tip-pos="top"><PartThumb part={thumb(t)} size={15} /></span>
              ))}
              {kinds.length > 4 && <span className="grid h-6 w-6 place-items-center rounded-full border border-line bg-surface-2 font-mono text-[9.5px] text-fg-2">+{kinds.length - 4}</span>}
            </span>
            <span className="flex-1" />
            <span className="flex items-center gap-1 text-[11.5px] text-fg-3"><Clock size={11} aria-hidden="true" />{MINUTES[s.level]} min</span>
          </div>
        </div>
      </button>
    </li>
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

function SavedCard({ item, open, onOpen, onDelete }: { item: Saved; open: boolean; onOpen: () => void; onDelete: () => void }) {
  return (
    <li className="group relative">
      <button onClick={onOpen} className="card flex w-full flex-col overflow-hidden text-left transition-all hover:-translate-y-0.5 hover:border-line-2 hover:shadow-xl">
        <span className="block h-32 w-full border-b border-line bg-canvas p-3" style={dots}><CircuitPreview project={item.project} /></span>
        <span className="flex w-full items-center gap-2 px-3.5 py-3 pr-11">
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-semibold">{item.project.name}</span>
            <span className="mt-0.5 flex items-center gap-1.5 text-[12px] text-fg-3">
              {open && <span className="h-1.5 w-1.5 rounded-full bg-ok" aria-hidden="true" />}
              {open ? 'Open now' : ago(item.updated)}
            </span>
          </span>
        </span>
      </button>
      <button onClick={onDelete} aria-label={`Delete ${item.project.name}`} data-tip="Delete" data-tip-pos="top"
        className="btn btn-ghost btn-sm btn-icon absolute right-2.5 bottom-3 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100">
        <Trash2 size={14} />
      </button>
    </li>
  );
}

const LEVELS: [Starter['level'], string][] = [
  ['Start here', 'No experience needed. Each one runs the moment you press Start.'],
  ['Next steps', 'Read sensors, fade lights, make sound, and look at signals.'],
  ['Bigger builds', 'Several parts working together, like a real project.'],
];

interface Props {
  saved: Saved[];
  currentId: string;
  dark: boolean;
  challengesDone: string[];
  onChallenge: (id: string) => void;
  onOpenSaved: (id: string) => void;
  onDelete: (id: string) => void;
  onOpen: (id: string) => void;
  onBlank: () => void;
  onDiscover: () => void;
}

export default function Home({ saved, currentId, dark, challengesDone, onChallenge, onOpenSaved, onDelete, onOpen, onBlank, onDiscover }: Props) {
  const [level, setLevel] = useState<Starter['level'] | 'all'>('all');
  const shownStarters = STARTERS.filter(s => level === 'all' || s.level === level);
  const iso = useMemo(() => STARTERS.find(s => s.id === 'ne555')?.build() ?? STARTERS[0].build(), []);
  const recent = saved[0];
  const partTypes = PART_ORDER.filter(t => t !== 'breadboard');

  return (
    <div className="scroll h-full overflow-auto">
      {/* ---------- Hero ---------- */}
      <section className="relative overflow-hidden">
        <CircuitTraces />
        <div className="relative mx-auto max-w-[1240px] px-5 pt-16 pb-10 text-center sm:px-10 lg:pt-24">
          <div className="hero-in">
            <p className="inline-flex items-center gap-2 rounded-md border border-line-2 bg-surface px-2.5 py-1 font-mono text-[11px] tracking-[0.08em] text-fg-2 uppercase">
              <span className="h-1.5 w-1.5 rounded-full bg-ok" aria-hidden="true" />XavierLabs IDE<span className="hidden sm:inline"> · free · runs in your browser</span>
            </p>
            <h1 className="mx-auto mt-6 max-w-[880px] text-[42px] leading-[1.02] font-semibold tracking-[-0.04em] sm:text-[60px] xl:text-[68px]">
              Build real circuits.<br /><span className="text-fg-2">Watch them run.</span>
            </h1>
            <p className="mx-auto mt-6 max-w-[620px] text-[16px] leading-relaxed text-fg-2">
              A complete electronics bench: breadboard, schematic and 3D views of one live simulation, with Arduino code, test instruments and challenges that check your work.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
              <button className="btn btn-primary btn-lg" onClick={() => onOpen('blink')}>Open the lab <ArrowRight size={16} aria-hidden="true" /></button>
              <button className="btn btn-lg" onClick={() => document.getElementById('challenges')?.scrollIntoView({ behavior: 'smooth' })}><Trophy size={16} aria-hidden="true" /> Try a challenge</button>
            </div>
            {recent && (
              <button onClick={() => onOpenSaved(recent.id)} className="group mx-auto mt-4 flex items-center gap-2 text-[13px] text-fg-2 hover:text-fg">
                <span className="h-1.5 w-1.5 rounded-full bg-ok" aria-hidden="true" />
                Continue <span className="font-medium text-fg">“{recent.project.name}”</span>
                <ArrowRight size={13} className="transition-transform group-hover:translate-x-0.5" />
              </button>
            )}
          </div>
          <div className="hero-in mx-auto mt-12 max-w-[1080px] text-left [animation-delay:120ms]"><Showcase dark={dark} /></div>
        </div>
      </section>

      <SpecSheet />

      <div className="mx-auto max-w-[1240px] px-5 sm:px-10">
        {/* ---------- Jump back in ---------- */}
        {saved.length > 0 && (
          <Reveal as="section" className="pt-16" >
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <p className="eyebrow">Your bench</p>
                <h2 className="mt-1 text-[22px] font-semibold tracking-tight">Jump back in</h2>
              </div>
              <span className="chip mb-1">{saved.length}</span>
              <span className="flex-1" />
              <button className="btn btn-sm" onClick={onBlank}><Plus size={13} aria-hidden="true" /> New blank project</button>
            </div>
            <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {saved.slice(0, 8).map(item => <SavedCard key={item.id} item={item} open={item.id === currentId} onOpen={() => onOpenSaved(item.id)} onDelete={() => onDelete(item.id)} />)}
            </ul>
          </Reveal>
        )}

        {/* ---------- Three views ---------- */}
        <section className="pt-20" aria-labelledby="views">
          <Reveal className="max-w-[700px]">
            <p className="eyebrow">One circuit, three views</p>
            <h2 id="views" className="mt-2 text-[34px] leading-[1.05] font-semibold tracking-[-0.03em] sm:text-[40px]">Draw it once. See it every way.</h2>
            <p className="mt-3 text-[15px] leading-relaxed text-fg-2">The breadboard you wire, the schematic an engineer would draw, and the 3D bench you would build. All three come from the same circuit and update together, even while it runs.</p>
          </Reveal>
          <div className="mt-8 grid gap-3 md:grid-cols-3">
            {([
              ['Breadboard', 'Where you build: drag parts in, run jumper wires pin to pin.', <div key="b" className="h-full p-4" style={dots}><CircuitPreview project={iso} /></div>],
              ['Schematic', 'Generated with standard symbols, so you learn to read real diagrams.', <div key="s" className="grid h-full place-items-center p-6"><MiniSchematic /></div>],
              ['3D bench', 'The same parts at true scale, legs in the holes, LEDs glowing.', <div key="t" className="iso-wrap grid h-full place-items-center p-6"><div className="iso aspect-[4/3] w-[86%] rounded-lg border border-line-2 bg-canvas p-3 shadow-2xl" style={dots}><CircuitPreview project={iso} /></div></div>],
            ] as const).map(([title, text, art], i) => (
              <Reveal key={title} delay={i * 70} className="bento card overflow-hidden">
                <div className="h-56 border-b border-line bg-canvas">{art}</div>
                <div className="p-5">
                  <p className="font-mono text-[10.5px] tracking-[0.08em] text-fg-3 uppercase">View {i + 1}</p>
                  <h3 className="mt-1 text-[15px] font-semibold tracking-tight">{title}</h3>
                  <p className="mt-1 text-[12.5px] leading-relaxed text-fg-2">{text}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </section>

        {/* ---------- Inside the lab ---------- */}
        <section className="pt-20" aria-labelledby="inside">
          <Reveal className="max-w-[700px]">
            <p className="eyebrow">Inside the lab</p>
            <h2 id="inside" className="mt-2 text-[34px] leading-[1.05] font-semibold tracking-[-0.03em] sm:text-[40px]">Everything on a real bench.</h2>
            <p className="mt-3 text-[15px] leading-relaxed text-fg-2">Every tool you would find on an electronics bench, simulated properly and explained as you go.</p>
          </Reveal>
          <div className="mt-10 grid gap-3 md:grid-cols-6">
            <Tile className="md:col-span-4 md:row-span-2" icon={<Activity size={15} />} title="Probe anything, while it runs."
              text="Clip probes onto any pin and every one is graphed against time. Switch to logic mode for frequency, duty cycle and A/B time cursors, then slow the simulation down to catch fast signals.">
              <ProbeGraph />
            </Tile>
            <Tile className="md:col-span-2" delay={60} icon={<Zap size={15} />} title="Real physics, live" text="A circuit solver works out every voltage and current, 60 times a second. Watch the current flow.">
              <CurrentLoop />
            </Tile>
            <Tile className="md:col-span-2" delay={120} icon={<Activity size={15} />} title="Bench instruments" text="Probe signals with an oscilloscope and a multimeter, just like the real thing.">
              <ScopeScreen />
            </Tile>
            <Tile className="md:col-span-2" icon={<Code size={15} />} title="Arduino code that runs" text="Write real sketches, then read them back in the serial monitor and plotter.">
              <CodeSnip />
            </Tile>
            <Tile className="md:col-span-2" delay={60} icon={<ShieldCheck size={15} />} title="Catches mistakes first" text="Circuit check finds shorts, backwards parts and missing resistors before you press Start.">
              <CheckList />
            </Tile>
            <Tile className="md:col-span-2" delay={120} icon={<MousePointer2 size={15} />} title="Edits like a CAD tool" text="Box select, align, copy and paste, a minimap, and export to PNG, SVG or a SPICE netlist.">
              <Keys />
            </Tile>
          </div>
          <Reveal className="card mt-3 flex flex-col gap-5 overflow-hidden p-5 md:flex-row md:items-center">
            <div className="md:w-72">
              <span className="mb-3 grid h-8 w-8 place-items-center rounded-lg border border-line-2 bg-surface-2 text-fg-2"><Box size={15} /></span>
              <h3 className="text-[15px] font-semibold tracking-tight">Every part, opened up</h3>
              <p className="mt-1 text-[12.5px] leading-relaxed text-fg-2">Spin {partTypes.length} parts in 3D and see what is inside each one.</p>
              <button className="btn btn-sm mt-4" onClick={onDiscover}>Open the 3D explorer <ArrowRight size={13} /></button>
            </div>
            <ul className="grid flex-1 grid-cols-4 gap-1.5 sm:grid-cols-6 lg:grid-cols-8">
              {partTypes.slice(0, 16).map(t => (
                <li key={t}>
                  <button onClick={onDiscover} className="tile w-full" data-tip={PARTS[t].name} aria-label={`${PARTS[t].name} in 3D`}>
                    <span className="tile-art pointer-events-none"><PartThumb part={thumb(t)} size={34} /></span>
                  </button>
                </li>
              ))}
            </ul>
          </Reveal>
        </section>

        {/* ---------- How it works ---------- */}
        <section className="pt-20" aria-labelledby="how">
          <Reveal>
            <p className="eyebrow">How it works</p>
            <h2 id="how" className="mt-2 text-[28px] font-semibold tracking-[-0.03em]">From idea to blinking in three steps.</h2>
          </Reveal>
          <ol className="mt-8 grid gap-3 md:grid-cols-3">
            {([
              ['01', 'Pick your parts', 'Drag a board, a breadboard and parts in from the library, or start from a guided project.', <Layers key="a" size={16} />],
              ['02', 'Wire it and write code', 'Click pin to pin to run jumper wires. Write the Arduino sketch beside the circuit.', <Cable key="b" size={16} />],
              ['03', 'Run it and measure', 'Press Start. Read voltages, watch the scope, slow time down, and flip to 3D.', <Play key="c" size={16} />],
            ] as const).map(([n, t, d, icon], i) => (
              <Reveal as="li" key={n} delay={i * 80} className="card relative p-5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[12px] text-fg-3">{n}</span>
                  <span className="text-fg-3">{icon}</span>
                </div>
                <h3 className="mt-6 text-[16px] font-semibold tracking-tight">{t}</h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-fg-2">{d}</p>
              </Reveal>
            ))}
          </ol>
        </section>

        {/* ---------- Challenges ---------- */}
        <section className="pt-20" aria-labelledby="challenges">
          <Reveal className="flex flex-wrap items-end gap-4">
            <div className="min-w-0 flex-1">
              <p className="eyebrow">Challenges</p>
              <h2 id="challenges" className="mt-2 text-[28px] font-semibold tracking-[-0.03em]">Goals the simulator checks for you.</h2>
              <p className="mt-1.5 text-[14px] text-fg-2">Each one sets a target, like a blink at exactly 2 Hz, and watches your running circuit until you hit it.</p>
            </div>
            <div className="flex items-center gap-3">
              <div className="h-1.5 w-32 overflow-hidden rounded-full bg-surface-3"><div className="h-full rounded-full bg-ok" style={{ width: `${(challengesDone.filter(id => CHALLENGES.some(c => c.id === id)).length / CHALLENGES.length) * 100}%` }} /></div>
              <span className="font-mono text-[12px] text-fg-2 tabular-nums">{challengesDone.filter(id => CHALLENGES.some(c => c.id === id)).length}/{CHALLENGES.length} done</span>
            </div>
          </Reveal>
          <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {CHALLENGES.map((c, i) => {
              const ok = challengesDone.includes(c.id);
              return (
                <Reveal as="li" key={c.id} delay={(i % 4) * 50}>
                  <button onClick={() => onChallenge(c.id)} className="group card flex h-full w-full flex-col p-4 text-left transition-all hover:-translate-y-0.5 hover:border-line-2 hover:shadow-xl">
                    <div className="flex items-center justify-between">
                      <span className={`grid h-8 w-8 place-items-center rounded-lg ${ok ? 'bg-inverse text-on-inverse' : 'border border-line-2 bg-surface-2 text-fg-2'}`}>{ok ? <Check size={15} /> : <Trophy size={14} />}</span>
                      <span className="flex gap-0.5" aria-label={`Difficulty ${c.level} of 3`}>{[1, 2, 3].map(k => <span key={k} className={`h-1.5 w-3 rounded-full ${k <= c.level ? 'bg-fg' : 'bg-line-2'}`} />)}</span>
                    </div>
                    <h3 className="mt-4 text-[14px] font-semibold">{c.title}</h3>
                    <p className="mt-1 flex-1 text-[12.5px] leading-relaxed text-fg-2">{c.goal}</p>
                    <span className="mt-3 flex items-center gap-1 text-[12px] font-medium text-fg-3 group-hover:text-fg">{ok ? 'Done. Try it again' : 'Take the challenge'}<ArrowRight size={13} className="transition-transform group-hover:translate-x-0.5" /></span>
                  </button>
                </Reveal>
              );
            })}
          </ul>
        </section>

        {/* ---------- Learning path ---------- */}
        <section className="pt-20" aria-labelledby="path">
          <Reveal className="flex flex-wrap items-end gap-4">
            <div className="min-w-0 flex-1">
              <p className="eyebrow">Learning path</p>
              <h2 id="path" className="mt-2 text-[28px] font-semibold tracking-[-0.03em]">{STARTERS.length} projects, one step at a time.</h2>
              <p className="mt-1.5 text-[14px] text-fg-2">{level === 'all' ? 'From your first blinking LED to motors, displays and instruments.' : LEVELS.find(l => l[0] === level)?.[1]}</p>
            </div>
            <div className="seg" role="tablist" aria-label="Level">
              <button role="tab" aria-selected={level === 'all'} aria-checked={level === 'all'} onClick={() => setLevel('all')}>All <span className="ml-1 font-mono text-[10.5px] text-fg-3">{STARTERS.length}</span></button>
              {LEVELS.map(([l], i) => (
                <button key={l} role="tab" aria-selected={level === l} aria-checked={level === l} onClick={() => setLevel(l)}>
                  <span className="mr-1 font-mono text-[10.5px] text-fg-3">{i + 1}</span>{l}
                </button>
              ))}
            </div>
          </Reveal>
          <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {shownStarters.map(s => <StarterCard key={s.id} s={s} onOpen={() => onOpen(s.id)} />)}
          </ul>
        </section>

        {/* ---------- Closing ---------- */}
        <Reveal as="section" className="relative mt-20 overflow-hidden rounded-2xl border border-line bg-surface">
          <CircuitTraces className="opacity-80" />
          <div className="relative flex flex-col items-start gap-6 px-6 py-12 sm:px-12 md:flex-row md:items-center">
            <div className="min-w-0 flex-1">
              <h2 className="text-[30px] leading-tight font-semibold tracking-[-0.03em] sm:text-[38px]">Your bench is ready.</h2>
              <p className="mt-2 max-w-[460px] text-[15px] text-fg-2">Start from a guided project, or an empty workplane with a board and a breadboard. Bring your own idea.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button className="btn btn-primary btn-lg" onClick={() => onOpen('blink')}>Start building <ArrowRight size={16} /></button>
              <button className="btn btn-lg" onClick={onBlank}><Plus size={16} /> Blank project</button>
            </div>
          </div>
        </Reveal>

        <footer className="mt-16 border-t border-line py-10 text-[12.5px] text-fg-3">
          <div className="grid gap-8 md:grid-cols-[1.4fr_1fr_1fr]">
            <div>
              <a href={XAVIERLABS.site} target="_blank" rel="noreferrer" className="flex w-fit items-center gap-2 text-fg">
                <Logo size={20} /><span className="text-[15px] font-semibold tracking-tight">XavierLabs</span>
              </a>
              <p className="mt-3 max-w-[340px] leading-relaxed">
                A free electronics lab for students, teachers and makers. Simulate circuits, write Arduino code and export real designs, all in the browser.
              </p>
              <p className="mt-3 flex items-center gap-1.5">Press <span className="kbd">Ctrl</span><span className="kbd">K</span> to search anything</p>
            </div>
            <div>
              <p className="eyebrow mb-3">The lab</p>
              <ul className="space-y-2">
                <li><a className="flex items-center gap-2 hover:text-fg" href={XAVIERLABS.site} target="_blank" rel="noreferrer"><Logo size={13} />XavierLabs<span className="text-fg-3">· the lab</span></a></li>
                <li><a className="flex items-center gap-2 hover:text-fg" href={XAVIERLABS.lab} target="_blank" rel="noreferrer"><Terminal size={13} />XavierLabs AI<span className="text-fg-3">· research agents</span></a></li>
                <li><a className="flex items-center gap-2 hover:text-fg" href={XAVIERLABS.about} target="_blank" rel="noreferrer"><ArrowUpRight size={13} />About the maker</a></li>
              </ul>
            </div>
            <div>
              <p className="eyebrow mb-3">Elsewhere</p>
              <ul className="space-y-2">
                <li><a className="flex items-center gap-2 hover:text-fg" href={XAVIERLABS.github} target="_blank" rel="noreferrer"><GithubMark size={13} />GitHub @venstqs</a></li>
                <li><a className="flex items-center gap-2 hover:text-fg" href={XAVIERLABS.repo} target="_blank" rel="noreferrer"><GithubMark size={13} />Source of this IDE</a></li>
                <li><a className="flex items-center gap-2 hover:text-fg" href={XAVIERLABS.contact} target="_blank" rel="noreferrer"><ArrowUpRight size={13} />Say hello</a></li>
              </ul>
            </div>
          </div>
          <p className="mt-10 flex flex-wrap justify-between gap-2 border-t border-line pt-5 font-mono text-[11px]">
            <span>© {new Date().getFullYear()} XavierLabs · Adrian Xavier Moral</span>
            <span>Science · Technology · Electronics</span>
          </p>
        </footer>
      </div>
    </div>
  );
}
