import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ArrowRight, ArrowUpRight, Box, Check, Clock, Plus, Terminal, Trash2 } from 'lucide-react';
import { GithubMark, Logo } from './ui';
import { XAVIERLABS } from '../brand';
import type { Live, PartType, Project } from '../types';
import { PARTS, pivot, toWorld } from '../parts/catalog';
import { PartArt, PartThumb } from '../parts/PartArt';
import { STARTERS } from '../data/projects';
import { CHALLENGES } from '../data/challenges';
import type { Starter } from '../data/projects';
import type { Saved } from '../App';

/**
 * The Learn page: a bench at night. LEDs in a breadboard spell the headline,
 * the cursor works as a flashlight, an oscilloscope trace runs under the hero,
 * and the features are instruments you would find on a real bench.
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

const dots = { backgroundImage: 'radial-gradient(circle, var(--grid) 1px, transparent 1.3px)', backgroundSize: '16px 16px' };
const darkDots = { backgroundImage: 'radial-gradient(circle, rgb(255 255 255 / 0.07) 1px, transparent 1.3px)', backgroundSize: '16px 16px' };

/** Ticks once every `ms` while the page is in motion; holds still when motion is off. */
function useTick(ms: number) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (still()) return;
    const t = setInterval(() => setN(x => x + 1), ms);
    return () => clearInterval(t);
  }, [ms]);
  return n;
}

// ---------- the headline, in LEDs on a breadboard ----------

/** A five-row pixel font, sized to one half of a breadboard. */
const GLYPH: Record<string, string[]> = {
  W: ['#...#', '#...#', '#.#.#', '#.#.#', '.#.#.'], I: ['#', '#', '#', '#', '#'], R: ['###.', '#..#', '###.', '#.#.', '#..#'], E: ['###', '#..', '##.', '#..', '###'],
  C: ['.##', '#..', '#..', '#..', '.##'], O: ['.##.', '#..#', '#..#', '#..#', '.##.'], D: ['###.', '#..#', '#..#', '#..#', '###.'], U: ['#..#', '#..#', '#..#', '#..#', '.##.'],
  N: ['#..#', '##.#', '#.##', '#..#', '#..#'], T: ['###', '.#.', '.#.', '.#.', '.#.'], '.': ['.', '.', '.', '.', '#'],
};
const COLS = 30;
function layWord(word: string) {
  let col = 0;
  const px: { c: number; r: number }[] = [];
  for (const ch of word) {
    const g = GLYPH[ch];
    g.forEach((row, r) => [...row].forEach((v, c) => { if (v === '#') px.push({ c: col + c, r }); }));
    col += g[0].length + 1;
  }
  const c0 = Math.floor((COLS - (col - 1)) / 2);
  return px.map(p => ({ c: c0 + p.c, r: p.r }));
}
const X = (c: number) => 30 + c * 20;
const RAIL_Y = [34, 54, 346, 366], TOP_Y = [94, 114, 134, 154, 174], BOT_Y = [226, 246, 266, 286, 306];
const WORDS = ['WIRE', 'CODE', 'RUN'];

function LedBoard() {
  const tick = useTick(1900);
  const word = still() ? 'RUN' : WORDS[tick % WORDS.length];
  const top = useMemo(() => layWord(word), [word]);
  const it = useMemo(() => layWord('IT.'), []);
  const period = it[it.length - 1];
  const holes = useMemo(() => {
    const out: [number, number][] = [];
    for (let c = 0; c < COLS; c++) for (const y of [...RAIL_Y, ...TOP_Y, ...BOT_Y]) out.push([X(c), y]);
    return out;
  }, []);
  const lit = (c: number, y: number, key: string, delay: number) => (
    <g key={key} className="led-on" style={{ animationDelay: `${delay}ms` }}>
      <circle cx={X(c)} cy={y} r={30} fill="url(#led-pool)" style={{ mixBlendMode: 'screen' }} />
      <rect x={X(c) - 6} y={y - 6} width={12} height={12} rx={2.5} fill="#fff6e8" />
      <circle cx={X(c)} cy={y} r={9} fill="#fff1d6" opacity={0.55} filter="url(#led-soft)" />
    </g>
  );
  return (
    <svg viewBox="0 0 640 400" className="block h-auto w-full" role="img" aria-label={`${word} it, spelled out by LEDs plugged into a breadboard`}>
      <defs>
        <radialGradient id="led-pool"><stop offset="0" stopColor="#ffe9c9" stopOpacity="0.55" /><stop offset="0.45" stopColor="#ffe2b8" stopOpacity="0.16" /><stop offset="1" stopColor="#ffe2b8" stopOpacity="0" /></radialGradient>
        <radialGradient id="led-pool-red"><stop offset="0" stopColor="#ff4a3a" stopOpacity="0.85" /><stop offset="0.5" stopColor="#ff2a1a" stopOpacity="0.22" /><stop offset="1" stopColor="#ff2a1a" stopOpacity="0" /></radialGradient>
        <linearGradient id="board-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#24252a" /><stop offset="1" stopColor="#1b1c20" /></linearGradient>
        <filter id="led-soft" x="-1" y="-1" width="3" height="3"><feGaussianBlur stdDeviation="3" /></filter>
      </defs>
      <rect x={4} y={4} width={632} height={392} rx={16} fill="url(#board-fill)" stroke="#33343a" />
      <rect x={4} y={192} width={632} height={16} fill="#17181b" />
      {[[24, '#7a2a2a'], [64, '#25406f'], [336, '#7a2a2a'], [376, '#25406f']].map(([y, col]) => <line key={y} x1={22} x2={618} y1={y as number} y2={y as number} stroke={col as string} strokeWidth={1.4} opacity={0.75} />)}
      {holes.map(([x, y]) => <rect key={`${x},${y}`} x={x - 4.5} y={y - 4.5} width={9} height={9} rx={2} fill="#0b0c0e" />)}
      {[1, 5, 10, 15, 20, 25, 30].map(n => <text key={n} x={X(n - 1)} y={80} textAnchor="middle" fontSize={8} fill="#5a5c63" fontFamily="var(--font-mono)">{n}</text>)}
      {'abcde'.split('').map((l, i) => <text key={l} x={13} y={TOP_Y[i] + 3} textAnchor="middle" fontSize={8} fill="#5a5c63" fontFamily="var(--font-mono)">{l}</text>)}
      {'fghij'.split('').map((l, i) => <text key={l} x={13} y={BOT_Y[i] + 3} textAnchor="middle" fontSize={8} fill="#5a5c63" fontFamily="var(--font-mono)">{l}</text>)}
      <g key={word}>{top.map(p => lit(p.c, TOP_Y[p.r], `${p.c}-${p.r}`, (p.c - top[0].c) * 16))}</g>
      {it.slice(0, -1).map(p => lit(p.c, BOT_Y[p.r], `it${p.c}-${p.r}`, 0))}
      <g className="led-blink">
        <circle cx={X(period.c)} cy={BOT_Y[period.r]} r={46} fill="url(#led-pool-red)" style={{ mixBlendMode: 'screen' }} />
        <rect x={X(period.c) - 6} y={BOT_Y[period.r] - 6} width={12} height={12} rx={2.5} fill="#ff6a5c" />
        <circle cx={X(period.c)} cy={BOT_Y[period.r]} r={10} fill="#ff3b2e" opacity={0.7} filter="url(#led-soft)" />
      </g>
    </svg>
  );
}

// ---------- hero ----------

function PowerButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button className="power-btn group" onClick={onClick}>
      <span className="power-track" aria-hidden="true"><span className="power-knob" /></span>
      {label}
      <ArrowRight size={16} aria-hidden="true" className="transition-transform group-hover:translate-x-0.5" />
    </button>
  );
}

/** A small instrument window running the rainbow strip, live. */
function LiveBench({ onOpen }: { onOpen: () => void }) {
  const project = useMemo(() => STARTERS.find(s => s.id === 'rainbow')?.build() ?? STARTERS[0].build(), []);
  const tick = useTick(90);
  const live = useMemo<Record<string, Live>>(() => {
    const t = tick * 0.09;
    return {
      strip: { on: true, pixels: Array.from({ length: 8 }, (_, i) => `hsl(${Math.round((t * 80 + i * 40) % 360)} 100% 60%)`) },
      board: { on: true },
    };
  }, [tick]);
  return (
    <button onClick={onOpen} className="device group relative w-full overflow-hidden text-left" aria-label="Open the rainbow strip project">
      <Screws />
      <div className="flex items-center gap-2 px-5 pt-4 pb-3">
        <span className="panel-label text-[#8b8f98]">Bench</span>
        <span className="live-dot" aria-hidden="true" />
        <span className="font-mono text-[11px] text-[#c8cbd1]">LIVE · Rainbow strip</span>
        <span className="flex-1" />
        <span className="flex items-center gap-1 text-[12px] text-[#8b8f98] transition-colors group-hover:text-white">Open <ArrowRight size={13} aria-hidden="true" /></span>
      </div>
      <div className="mx-4 aspect-[2/1] overflow-hidden rounded-xl border border-[#2a2b30] bg-[#101114] px-3 py-2" style={darkDots}>
        <div className="h-full transition-transform duration-700 group-hover:scale-[1.03]"><CircuitPreview project={project} live={live} /></div>
      </div>
      <div className="grid grid-cols-3 gap-px px-4 pt-3 pb-4 font-mono text-[11px]">
        {[['DATA', 'pin 6'], ['LEDS', '8 × WS2812'], ['BRIGHTNESS', '80 / 255']].map(([k, v]) => (
          <span key={k} className="flex flex-col gap-0.5 rounded-md px-1 py-1"><span className="text-[9.5px] tracking-[0.14em] text-[#6b6f78]">{k}</span><span className="text-[#d6d8dc]">{v}</span></span>
        ))}
      </div>
    </button>
  );
}

function Screws() {
  return (
    <>
      {['top-2.5 left-2.5', 'top-2.5 right-2.5', 'bottom-2.5 left-2.5', 'bottom-2.5 right-2.5'].map(p => <span key={p} className={`screw absolute ${p}`} aria-hidden="true" />)}
    </>
  );
}

function Hero({ onOpen, recent, onContinue }: { onOpen: (id: string) => void; recent?: Saved; onContinue: (id: string) => void }) {
  const ref = useRef<HTMLElement>(null);
  const move = (e: React.PointerEvent) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${e.clientX - r.left}px`);
    el.style.setProperty('--my', `${e.clientY - r.top}px`);
  };
  return (
    <section ref={ref} onPointerMove={move} className="bench-hero relative overflow-hidden text-white">
      <div className="bench-dots" aria-hidden="true" />
      <div className="bench-dots bench-dots-lit" aria-hidden="true" />
      <div className="relative mx-auto grid max-w-[1320px] gap-10 px-5 pt-9 pb-14 sm:px-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:items-center lg:gap-14 lg:pt-14 lg:pb-20">
        <div className="min-w-0">
          <p className="panel-label flex items-center gap-2.5 text-[#c3c6cc]"><Logo size={15} />XavierLabs IDE</p>
          <h1 className="sr-only">Wire it. Code it. Run it.</h1>
          <div className="mt-6 max-w-[660px]"><LedBoard /></div>
          <p className="mt-7 max-w-[560px] text-[18px] leading-[1.6] text-[#c3c6cc] sm:text-[19px]">
            A whole electronics bench in your browser. Build on a breadboard, write Arduino code, then flip the switch and watch it run.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <PowerButton label="Open the lab" onClick={() => onOpen('blink')} />
            <button className="hero-ghost" onClick={() => document.getElementById('test-bench')?.scrollIntoView({ behavior: 'smooth' })}>Take a challenge</button>
          </div>
          {recent && (
            <button onClick={() => onContinue(recent.id)} className="group mt-5 flex items-center gap-2 text-[13px] text-[#9a9ea7] hover:text-white">
              <span className="live-dot" aria-hidden="true" />
              Continue <span className="font-medium text-white">“{recent.project.name}”</span>
              <ArrowRight size={13} className="transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </button>
          )}
        </div>
        <LiveBench onOpen={() => onOpen('rainbow')} />
      </div>
    </section>
  );
}

/** A full-width oscilloscope trace, the D13 blink, as the divider under the hero. */
function ScopeBand() {
  const period = 240, d = Array.from({ length: 10 }, (_, i) => `H${i * period + 120}V22H${i * period + 240}V70`).join('');
  return (
    <div className="scope-band relative h-[92px] overflow-hidden" aria-hidden="true">
      <div className="scope-grid absolute inset-0" />
      <svg className="scope-wave absolute inset-y-0 left-0 h-full w-[200%]" viewBox="0 0 2400 92" preserveAspectRatio="none">
        <path d={`M0 70${d}`} fill="none" stroke="#3dff8b" strokeOpacity={0.18} strokeWidth={9} vectorEffect="non-scaling-stroke" />
        <path d={`M0 70${d}`} fill="none" stroke="#8dffbf" strokeWidth={2} vectorEffect="non-scaling-stroke" />
      </svg>
      <span className="absolute top-2.5 left-5 font-mono text-[10.5px] tracking-[0.06em] text-[#3dff8b]/75 sm:left-10">CH1 · D13 · 2 V/div</span>
      <span className="absolute top-2.5 right-5 font-mono text-[10.5px] tracking-[0.06em] text-[#3dff8b]/75 sm:right-10">1.00 Hz · 50%</span>
    </div>
  );
}

// ---------- shared pieces ----------

/** A section opens like a front-panel divider: its name on the rule, a big line, a short note beside it. */
function Section({ id, label, title, note, aside, children }: { id: string; label: string; title: string; note?: ReactNode; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="pt-20 sm:pt-24" aria-labelledby={id}>
      <div className="flex items-center gap-3">
        <span className="panel-label text-fg-2">{label}</span>
        <span className="h-px flex-1 bg-line" />
        {aside}
      </div>
      <div className="mt-6 grid gap-x-10 gap-y-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.7fr)] lg:items-end">
        <h2 id={id} className="text-[32px] leading-[1.02] font-semibold tracking-[-0.035em] sm:text-[44px]">{title}</h2>
        {note && <p className="max-w-[460px] text-[14.5px] leading-relaxed text-fg-2 lg:justify-self-end">{note}</p>}
      </div>
      <div className="mt-8">{children}</div>
    </section>
  );
}

/** Difficulty as a resistor: the first band reads 1, 2 or 3 in the resistor colour code. */
const BAND = ['#7b4a1e', '#d33a2c', '#f08b1d'];
function Band({ level }: { level: number }) {
  return (
    <svg width={44} height={12} viewBox="0 0 44 12" aria-hidden="true" className="shrink-0">
      <line x1={0} y1={6} x2={44} y2={6} stroke="var(--fg-3)" strokeWidth={1.2} />
      <rect x={9} y={1.5} width={26} height={9} rx={4} fill="#dcc89f" />
      <rect x={13} y={1.5} width={3} height={9} fill={BAND[level - 1]} />
      <rect x={18.5} y={1.5} width={3} height={9} fill="#151515" />
      <rect x={24} y={1.5} width={3} height={9} fill="#7b4a1e" />
      <rect x={29.5} y={1.5} width={2.2} height={9} fill="#c9a227" />
    </svg>
  );
}

const LEVEL: Record<Starter['level'], number> = { 'Start here': 1, 'Next steps': 2, 'Bigger builds': 3 };
const MINUTES: Record<Starter['level'], number> = { 'Start here': 5, 'Next steps': 10, 'Bigger builds': 20 };
const thumb = (t: PartType) => ({ id: t, type: t, x: 0, y: 0, rot: 0 as const, props: PARTS[t].defaults });

function StarterCard({ s, onOpen }: { s: Starter; onOpen: () => void }) {
  const project = useMemo(() => s.build(), [s]);
  const kinds = [...new Set(s.parts)].filter(t => t !== 'breadboard');
  const n = LEVEL[s.level];
  return (
    <li>
      <button onClick={onOpen} className="board-card group flex h-full w-full flex-col overflow-hidden text-left">
        <div className="relative h-44 w-full overflow-hidden border-b border-line bg-canvas p-4" style={dots}>
          <div className="h-full transition-transform duration-500 group-hover:scale-[1.04]"><CircuitPreview project={project} /></div>
        </div>
        <div className="flex w-full flex-1 flex-col p-4">
          <span className="flex items-center gap-2 font-mono text-[10.5px] tracking-[0.08em] text-fg-3 uppercase" aria-label={`Level ${n} of 3, about ${MINUTES[s.level]} minutes`}>
            <Band level={n} />Level {n}<span aria-hidden="true">·</span><Clock size={10} aria-hidden="true" />{MINUTES[s.level]} min
          </span>
          <h3 className="mt-2.5 text-[15px] font-semibold tracking-tight">{s.title}</h3>
          <p className="mt-1 line-clamp-2 flex-1 text-[12.5px] leading-relaxed text-fg-2">{s.summary}</p>
          <span className="mt-4 flex items-center gap-1.5">
            {kinds.slice(0, 5).map(t => (
              <span key={t} className="grid h-6 w-6 place-items-center rounded-md border border-line bg-surface-2" data-tip={PARTS[t].name} data-tip-pos="top"><PartThumb part={thumb(t)} size={15} /></span>
            ))}
            {kinds.length > 5 && <span className="font-mono text-[10.5px] text-fg-3">+{kinds.length - 5}</span>}
            <span className="flex-1" />
            <span className="flex items-center gap-1 text-[12px] font-medium text-fg-3 transition-colors group-hover:text-fg">Build it<ArrowRight size={13} className="transition-transform group-hover:translate-x-0.5" aria-hidden="true" /></span>
          </span>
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
      <button onClick={onOpen} className="board-card flex w-full flex-col overflow-hidden text-left">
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

// ---------- the instruments ----------

function Device({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={`device relative ${className}`}>
      <Screws />
      <span className="panel-label absolute top-3.5 left-5 text-[10px] text-[#7d818a]">{label}</span>
      <div className="px-4 pt-10 pb-4">{children}</div>
    </div>
  );
}

function Scope() {
  const period = 100, d = Array.from({ length: 8 }, (_, i) => `H${i * period + 60}V24H${i * period + 100}V76`).join('');
  return (
    <div className="screen relative h-[150px] overflow-hidden bg-[#050c08]">
      <div className="scope-grid absolute inset-0" />
      <svg className="scope-wave absolute inset-y-0 left-0 h-full w-[200%]" viewBox="0 0 800 100" preserveAspectRatio="none" aria-hidden="true">
        <path d={`M0 76${d}`} fill="none" stroke="#3dff8b" strokeOpacity={0.2} strokeWidth={8} vectorEffect="non-scaling-stroke" />
        <path d={`M0 76${d}`} fill="none" stroke="#8dffbf" strokeWidth={2} vectorEffect="non-scaling-stroke" />
      </svg>
      <span className="absolute top-2 left-2.5 font-mono text-[10px] text-[#3dff8b]/80">CH1 2 V/div</span>
      <span className="absolute right-2.5 bottom-2 font-mono text-[10px] text-[#3dff8b]/80">490 Hz · 62%</span>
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
    <svg viewBox={`0 0 ${chars.length * 22} 32`} className="h-[38px] w-auto" aria-label={text}>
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

function Multimeter() {
  const tick = useTick(1700);
  const modes: [string, string][] = [[' 4.98', 'V'], ['14.6', 'mA'], [' 220', 'Ω']];
  const m = tick % modes.length;
  return (
    <div className="flex h-[150px] items-center gap-4">
      <div className="lcd flex h-[96px] min-w-0 flex-1 flex-col justify-center rounded-lg px-3">
        <span className="font-mono text-[9px] tracking-[0.12em] text-[#1b2416]/60">AUTO · DC</span>
        <span className="flex items-end gap-1.5"><SevenSeg text={modes[m][0]} /><span className="mb-1 font-mono text-[14px] font-semibold text-[#1b2416]">{modes[m][1]}</span></span>
      </div>
      <svg viewBox="0 0 80 80" className="h-[84px] w-[84px] shrink-0" aria-hidden="true">
        <circle cx={40} cy={40} r={34} fill="#232429" stroke="#34353b" />
        {[['V', -50], ['mA', 0], ['Ω', 50]].map(([l, a]) => {
          const rad = ((Number(a) - 90) * Math.PI) / 180;
          return <text key={l as string} x={40 + Math.cos(rad) * 27} y={40 + Math.sin(rad) * 27 + 3} textAnchor="middle" fontSize={8} fill="#9aa0aa" fontFamily="var(--font-mono)">{l}</text>;
        })}
        <g className="dial" style={{ transform: `rotate(${[-50, 0, 50][m]}deg)`, transformOrigin: '40px 40px' }}>
          <circle cx={40} cy={40} r={17} fill="url(#knob)" />
          <rect x={38.6} y={21} width={2.8} height={12} rx={1.4} fill="#f4f4f5" />
        </g>
        <defs><radialGradient id="knob" cx="0.35" cy="0.3"><stop offset="0" stopColor="#5b5e66" /><stop offset="1" stopColor="#25262b" /></radialGradient></defs>
      </svg>
    </div>
  );
}

function Logic() {
  const lanes: [string, string, number][] = [['D2', '#e7c25a', 1], ['D3', '#5fd0e6', 2], ['D4', '#d08ae6', 4]];
  return (
    <div className="screen relative h-[150px] overflow-hidden bg-[#0b0b0d]">
      {lanes.map(([name, color, k], i) => {
        const y0 = 14 + i * 44, per = 200 / k;
        let d = `M0 ${y0 + 26}`;
        for (let x = 0; x < 1600; x += per) d += `H${x + per / 2}V${y0 + 6}H${x + per}V${y0 + 26}`;
        return (
          <div key={name} className="absolute inset-x-0" style={{ top: 0 }}>
            <span className="absolute left-2 font-mono text-[10px] font-semibold" style={{ top: y0 + 9, color }}>{name}</span>
            <svg className="logic-lane absolute left-9 h-[150px] w-[1600px]" viewBox="0 0 1600 150" aria-hidden="true">
              <path d={d} fill="none" stroke={color} strokeWidth={2} />
            </svg>
          </div>
        );
      })}
    </div>
  );
}

function Debugger() {
  const tick = useTick(1200);
  const count = 7 + tick;
  const lines: [string, ReactNode][] = [
    ['1', <><span className="text-[#fafafa]">int</span> count = <span className="text-[#f2c46d]">0</span>;<span className="inline-chip">count = {count}</span></>],
    ['2', ''],
    ['3', <><span className="text-[#fafafa]">void</span> <span className="text-[#d7dcff]">loop</span>() {'{'}</>],
    ['4', <>  <span className="text-[#d7dcff]">digitalWrite</span>(<span className="text-[#f2c46d]">13</span>, HIGH);</>],
    ['5', <>  count++;</>],
    ['6', <>  <span className="text-[#d7dcff]">delay</span>(<span className="text-[#f2c46d]">500</span>);</>],
    ['7', '}'],
  ];
  return (
    <div className="screen relative h-[150px] overflow-hidden bg-[#0b0b0b] pt-1.5 font-mono text-[11px] leading-[16px] text-[#e4e4e7]">
      {lines.map(([n, code]) => (
        <div key={n} className={`relative flex items-center whitespace-pre ${n === '4' ? 'paused-line' : ''}`}>
          <span className="flex w-9 shrink-0 items-center justify-end gap-1 pr-2 text-[#474747]">
            {n === '4' && <span className="h-1.5 w-1.5 rounded-full bg-[#ff4d4d]" aria-hidden="true" />}{n}
          </span>
          <span className="min-w-0">{code}</span>
        </div>
      ))}
      <div className="absolute inset-x-0 bottom-0 flex items-center gap-1.5 border-t border-[#202024] bg-[#0b0b0b] px-2.5 py-1.5 text-[10.5px] text-[#9a9ea7]">
        <span className="h-1.5 w-1.5 rounded-full bg-[#f5a524]" aria-hidden="true" />Paused at line 4 · loop()
      </div>
    </div>
  );
}

function MiniSchematic() {
  return (
    <div className="screen relative grid h-[150px] place-items-center bg-[#0b0b0d]">
      <svg viewBox="0 0 240 120" className="h-full w-full" aria-hidden="true">
        <g fill="none" stroke="#e8e8ea" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <path d="M40 30V18M30 18H50" />
          <path d="M40 30H70L76 22L88 38L100 22L112 38L124 22L130 30H160" />
          <path d="M160 30V52" /><path d="M150 52H170L160 70Z" /><path d="M150 70H170" /><path d="M160 70V96" />
          <path d="M146 96H174M151 101H169M156 106H164" />
        </g>
        <g className="led-blink"><circle cx={160} cy={60} r={16} fill="#ff3b2e" opacity={0.35} filter="url(#led-soft)" /><path d="M150 52H170L160 70Z" fill="#ff5a4a" /></g>
        <path d="M174 50L184 42M178 58L188 50" stroke="#ff7a6a" strokeWidth={1.5} strokeLinecap="round" />
        <text x={40} y={12} textAnchor="middle" fontSize={9} fill="#e8e8ea" fontFamily="var(--font-mono)" fontWeight={600}>+5V</text>
        <text x={100} y={52} textAnchor="middle" fontSize={8.5} fill="#9aa0aa" fontFamily="var(--font-mono)">R1 220</text>
        <text x={182} y={76} fontSize={8.5} fill="#9aa0aa" fontFamily="var(--font-mono)">LED1</text>
        <rect x={128} y={8} width={40} height={14} rx={7} fill="#17181b" stroke="#2c2d32" /><text x={148} y={18} textAnchor="middle" fontSize={8} fill="#e8e8ea" fontFamily="var(--font-mono)">2.95 V</text>
      </svg>
    </div>
  );
}

function ThreeD({ project }: { project: Project }) {
  return (
    <div className="screen iso-wrap relative grid h-[150px] place-items-center overflow-hidden bg-[#0f1013]">
      <div className="iso aspect-[4/3] w-[72%] rounded-lg border border-[#2a2b30] bg-[#15161a] p-2 shadow-2xl" style={darkDots}><CircuitPreview project={project} /></div>
    </div>
  );
}

const ALSO = ['Serial monitor and plotter', 'Code and wiring check', 'Calculators', 'Custom chips', 'PCB export (Gerber)', 'Timeline replay', 'Share links', 'Classroom lessons', 'Fault hunting', 'NeoPixel strips'];

// ---------- the page ----------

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

const LEVELS: [Starter['level'], string][] = [
  ['Start here', 'No experience needed. Each one runs the moment you press Start.'],
  ['Next steps', 'Read sensors, fade lights, make sound and look at signals.'],
  ['Bigger builds', 'Several parts working together, like a real project.'],
];

export default function Home({ saved, currentId, challengesDone, onChallenge, onOpenSaved, onDelete, onOpen, onBlank, onDiscover }: Props) {
  const [level, setLevel] = useState<Starter['level'] | 'all'>('all');
  const shown = STARTERS.filter(s => level === 'all' || s.level === level);
  const blink = useMemo(() => STARTERS.find(s => s.id === 'ne555')?.build() ?? STARTERS[0].build(), []);
  const passed = CHALLENGES.filter(c => challengesDone.includes(c.id)).length;

  return (
    <div className="scroll h-full overflow-auto">
      <Hero onOpen={onOpen} recent={saved[0]} onContinue={onOpenSaved} />
      <ScopeBand />

      <div className="mx-auto max-w-[1320px] px-5 sm:px-10">
        {saved.length > 0 && (
          <Section id="bench" label="Your bench" title="Pick up where you left off."
            aside={<button className="btn btn-sm" onClick={onBlank}><Plus size={13} aria-hidden="true" /> New blank project</button>}>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {saved.slice(0, 8).map(item => <SavedCard key={item.id} item={item} open={item.id === currentId} onOpen={() => onOpenSaved(item.id)} onDelete={() => onDelete(item.id)} />)}
            </ul>
          </Section>
        )}

        <Section id="circuits" label="Pick a circuit" title={`${STARTERS.length} circuits, ready to run.`}
          note={<>Each one opens wired up with its code, and runs the moment you press Start. The level is printed in resistor colours: <span className="whitespace-nowrap">brown 1, red 2, orange 3.</span></>}
          aside={<span className="font-mono text-[11px] text-fg-3">{level === 'all' ? 'All levels' : LEVELS.find(l => l[0] === level)?.[1]}</span>}>
          <div className="no-scrollbar mb-5 flex items-center gap-3 overflow-x-auto">
            <div className="seg shrink-0 whitespace-nowrap" role="radiogroup" aria-label="Level">
              <button role="radio" aria-checked={level === 'all'} onClick={() => setLevel('all')}>All <span className="ml-1 font-mono text-[10.5px] text-fg-3">{STARTERS.length}</span></button>
              {LEVELS.map(([l], i) => (
                <button key={l} role="radio" aria-checked={level === l} onClick={() => setLevel(l)} className="flex items-center gap-1.5">
                  <span className="h-2.5 w-1 rounded-sm" style={{ background: BAND[i] }} aria-hidden="true" />{l}
                </button>
              ))}
            </div>
          </div>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map(s => <StarterCard key={s.id} s={s} onOpen={() => onOpen(s.id)} />)}
          </ul>
        </Section>

        <Section id="instruments" label="The instruments" title="Everything on a real bench, built in."
          note="Probe it, measure it, step through it. Each instrument reads the same live simulation, so what you see is what the circuit is doing.">
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {([
              ['XL-Scope 100', 'Oscilloscope', 'Probe any pin and watch the signal, edge by edge.', <Scope key="s" />],
              ['XL-Meter', 'Multimeter', 'Volts, milliamps and ohms, on a real LCD.', <Multimeter key="m" />],
              ['XL-Logic 8', 'Logic analyzer', 'Every digital pin on its own lane, with cursors to time them.', <Logic key="l" />],
              ['Debugger', 'Breakpoints and stepping', 'Pause on a line, run one step at a time, watch every variable change.', <Debugger key="d" />],
              ['Schematic', 'Live schematic', 'Drawn for you from the breadboard, with voltages on every wire.', <MiniSchematic key="c" />],
              ['3D bench', 'The 3D view', 'The same circuit at true scale. Orbit around it while it runs.', <ThreeD key="t" project={blink} />],
            ] as const).map(([dev, title, text, screen]) => (
              <li key={title} className="flex flex-col gap-3">
                <Device label={dev}>{screen}</Device>
                <div className="px-1">
                  <h3 className="text-[15px] font-semibold tracking-tight">{title}</h3>
                  <p className="mt-0.5 text-[13px] leading-relaxed text-fg-2">{text}</p>
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-8 flex flex-wrap items-center gap-2">
            <span className="panel-label mr-1 text-fg-3">Also on the bench</span>
            {ALSO.map(a => <span key={a} className="chip">{a}</span>)}
            <button className="btn btn-ghost btn-sm" onClick={onDiscover}><Box size={13} aria-hidden="true" /> Every part, explained in 3D <ArrowRight size={13} aria-hidden="true" /></button>
          </div>
        </Section>

        <Section id="test-bench" label="Test bench" title="Challenges that grade themselves."
          note="Each one sets a target, like a blink at exactly 2 Hz, then watches your running circuit until you hit it."
          aside={
            <span className="flex items-center gap-2.5">
              <span className="flex gap-[3px]" aria-hidden="true">
                {Array.from({ length: 10 }, (_, i) => <span key={i} className={`h-3 w-1.5 rounded-[1px] ${i < Math.round((passed / CHALLENGES.length) * 10) ? 'bg-ok shadow-[0_0_6px_var(--ok)]' : 'bg-surface-3'}`} />)}
              </span>
              <span className="font-mono text-[11px] text-fg-2 tabular-nums">{passed} of {CHALLENGES.length} passed</span>
            </span>
          }>
          <ol className="overflow-hidden rounded-2xl border border-line bg-surface">
            {CHALLENGES.map((c, i) => {
              const ok = challengesDone.includes(c.id);
              return (
                <li key={c.id} className={i ? 'border-t border-line' : ''}>
                  <button onClick={() => onChallenge(c.id)} className="group grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 px-4 py-3.5 text-left transition-colors hover:bg-surface-2 sm:grid-cols-[auto_minmax(0,1fr)_auto_auto] sm:px-5">
                    <span className={`status-led ${ok ? 'on' : ''}`} aria-label={ok ? 'Passed' : 'Not passed yet'} />
                    <span className="min-w-0">
                      <span className="block text-[14px] font-semibold">{c.title}</span>
                      <span className="block truncate text-[12.5px] text-fg-2">{c.goal}</span>
                    </span>
                    <span className="hidden sm:block"><Band level={c.level} /></span>
                    <span className="flex items-center gap-1 text-[12.5px] font-medium text-fg-3 transition-colors group-hover:text-fg">{ok ? <><Check size={13} aria-hidden="true" />Run again</> : <>Run the test<ArrowRight size={13} className="transition-transform group-hover:translate-x-0.5" aria-hidden="true" /></>}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </Section>
      </div>

      <section className="power-strip relative mt-24 overflow-hidden text-white" aria-labelledby="ready">
        <div className="bench-dots" aria-hidden="true" />
        <div className="relative mx-auto flex max-w-[1320px] flex-col items-start gap-6 px-5 py-14 sm:px-10 md:flex-row md:items-center">
          <div className="min-w-0 flex-1">
            <h2 id="ready" className="text-[32px] leading-[1.05] font-semibold tracking-[-0.035em] sm:text-[44px]">Flip the switch.</h2>
            <p className="mt-2 max-w-[460px] text-[15px] text-[#b8bbc2]">Start from a guided circuit, or an empty bench with a board and a breadboard and your own idea.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <PowerButton label="Start building" onClick={() => onOpen('blink')} />
            <button className="hero-ghost" onClick={onBlank}><Plus size={15} aria-hidden="true" /> Blank project</button>
          </div>
        </div>
      </section>

      <footer className="pcb-footer relative overflow-hidden text-[12.5px] text-[#8f949c]">
        <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true" preserveAspectRatio="none" viewBox="0 0 1200 320">
          <g fill="none" stroke="#b8862f" strokeOpacity={0.22} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M0 60H180L220 100H420" /><path d="M0 250H90L130 210H360L400 170H520" /><path d="M1200 40H1010L970 80H760" /><path d="M1200 280H1060L1020 240H860L820 200H700" /><path d="M560 320V280L600 240H680" />
          </g>
          <g fill="#b8862f" fillOpacity={0.3}>{[[420, 100], [520, 170], [760, 80], [700, 200], [680, 240]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r={5} />)}</g>
        </svg>
        <div className="relative mx-auto grid max-w-[1320px] gap-10 px-5 pt-14 pb-8 sm:px-10 md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <a href={XAVIERLABS.site} target="_blank" rel="noreferrer" className="flex w-fit items-center gap-2 text-white">
              <Logo size={20} /><span className="text-[15px] font-semibold tracking-tight">XavierLabs</span><span className="rounded border border-[#3a3b41] px-1.5 py-0.5 font-mono text-[10px] text-[#a3a7b0]">IDE</span>
            </a>
            <p className="mt-3 max-w-[340px] leading-relaxed">A free electronics lab for students, teachers and makers. Simulate circuits, write Arduino code and export real designs, all in the browser.</p>
            <p className="mt-3 flex items-center gap-1.5">Press <span className="kbd">Ctrl</span><span className="kbd">K</span> to search anything</p>
          </div>
          <div>
            <p className="panel-label mb-3 text-[#6b6f78]">The lab</p>
            <ul className="space-y-2">
              <li><a className="flex items-center gap-2 hover:text-white" href={XAVIERLABS.site} target="_blank" rel="noreferrer"><Logo size={13} />XavierLabs<span className="text-[#5f636b]">· the lab</span></a></li>
              <li><a className="flex items-center gap-2 hover:text-white" href={XAVIERLABS.lab} target="_blank" rel="noreferrer"><Terminal size={13} />XavierLabs AI<span className="text-[#5f636b]">· research agents</span></a></li>
              <li><a className="flex items-center gap-2 hover:text-white" href={XAVIERLABS.about} target="_blank" rel="noreferrer"><ArrowUpRight size={13} />About the maker</a></li>
            </ul>
          </div>
          <div>
            <p className="panel-label mb-3 text-[#6b6f78]">Elsewhere</p>
            <ul className="space-y-2">
              <li><a className="flex items-center gap-2 hover:text-white" href={XAVIERLABS.github} target="_blank" rel="noreferrer"><GithubMark size={13} />GitHub @venstqs</a></li>
              <li><a className="flex items-center gap-2 hover:text-white" href={XAVIERLABS.repo} target="_blank" rel="noreferrer"><GithubMark size={13} />Source of this IDE</a></li>
              <li><a className="flex items-center gap-2 hover:text-white" href={XAVIERLABS.contact} target="_blank" rel="noreferrer"><ArrowUpRight size={13} />Say hello</a></li>
            </ul>
          </div>
        </div>
        <p className="relative mx-auto flex max-w-[1320px] flex-wrap justify-between gap-2 border-t border-[#24252a] px-5 py-5 font-mono text-[10.5px] tracking-[0.08em] text-[#6b6f78] uppercase sm:px-10">
          <span>© {new Date().getFullYear()} XavierLabs · Adrian Xavier Moral</span>
          <span>XavierLabs IDE · Rev B · Made for the bench</span>
        </p>
      </footer>
    </div>
  );
}
