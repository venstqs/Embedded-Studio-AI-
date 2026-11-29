import { useState } from 'react';
import type { ReactNode } from 'react';
import type { Part } from '../types';
import { E12, LED_COLORS, formatFarads, formatOhms, parseSI } from '../parts/catalog';
import { Dialog } from './ui';

/**
 * The sums every circuit needs, next to the circuit: the resistor for an LED,
 * a voltage divider, a 555 timer's blink rate, Ohm's law. Each answer is
 * rounded to a part you can buy, and can be put straight onto the selected part.
 */

type Tab = 'led' | 'divider' | 'timer' | 'ohm';

/** The smallest standard (E12) value at or above x. */
function e12Up(x: number) {
  if (!(x > 0) || !Number.isFinite(x)) return NaN;
  const dec = 10 ** Math.floor(Math.log10(x));
  for (const m of [...E12, 10]) if (m * dec >= x * 0.999) return +(m * dec).toPrecision(3);
  return NaN;
}
/** The standard (E12) value closest to x. */
function e12Near(x: number) {
  if (!(x > 0) || !Number.isFinite(x)) return NaN;
  const dec = 10 ** Math.floor(Math.log10(x));
  let best = NaN, bd = Infinity;
  for (const m of [...E12, 10]) { const v = m * dec, d = Math.abs(Math.log(v / x)); if (d < bd) { bd = d; best = v; } }
  return +best.toPrecision(3);
}
const fmtV = (v: number) => (Number.isFinite(v) ? `${+v.toFixed(2)} V` : '–');
const fmtA = (a: number) => (!Number.isFinite(a) ? '–' : Math.abs(a) >= 1 ? `${+a.toFixed(2)} A` : `${+(a * 1000).toFixed(1)} mA`);
const fmtW = (w: number) => (!Number.isFinite(w) ? '–' : w >= 1 ? `${+w.toFixed(2)} W` : `${+(w * 1000).toFixed(0)} mW`);
const fmtT = (s: number) => (!Number.isFinite(s) ? '–' : s >= 1 ? `${+s.toFixed(2)} s` : `${+(s * 1000).toFixed(1)} ms`);
const fmtHz = (f: number) => (!Number.isFinite(f) ? '–' : f >= 1000 ? `${+(f / 1000).toFixed(2)} kHz` : `${+f.toFixed(f >= 10 ? 1 : 2)} Hz`);
const ohms = (o: number) => (Number.isFinite(o) ? formatOhms(+o.toPrecision(3)) : '–');

function Field({ label, value, onChange, unit, hint, id }: { label: string; value: string; onChange: (v: string) => void; unit: string; hint?: string; id: string }) {
  return (
    <label htmlFor={id} className="grid gap-1">
      <span className="text-[12px] font-medium text-fg-2">{label}</span>
      <span className="relative">
        <input id={id} className="input h-8 w-full pr-10 font-mono text-[13px]" value={value} onChange={e => onChange(e.target.value)} spellCheck={false} autoComplete="off" />
        <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center font-mono text-[11px] text-fg-3">{unit}</span>
      </span>
      {hint && <span className="text-[11px] text-fg-3">{hint}</span>}
    </label>
  );
}
function Row({ k, v, strong }: { k: string; v: ReactNode; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-line py-1.5 last:border-0">
      <span className="text-[12px] text-fg-2">{k}</span>
      <span className={`font-mono tabular-nums ${strong ? 'text-[15px] font-semibold text-fg' : 'text-[13px] text-fg'}`}>{v}</span>
    </div>
  );
}

export default function Calculator({ onClose, part, refName, vcc, running, onApply }: {
  onClose: () => void;
  /** The one selected part, if any: answers can be put on it. */
  part: Part | null;
  refName: string | null;
  /** The board's logic voltage, as the default supply. */
  vcc: number;
  running: boolean;
  onApply: (props: Record<string, number>) => void;
}) {
  const [tab, setTab] = useState<Tab>(part?.type === 'capacitor' ? 'timer' : 'led');
  // LED resistor
  const [vs, setVs] = useState(String(vcc));
  const [color, setColor] = useState(part?.type === 'led' ? String(part.props.color ?? 'red') : 'red');
  const [vf, setVf] = useState(String(LED_COLORS[color]?.vf ?? 2));
  const [ma, setMa] = useState('15');
  // divider
  const [vin, setVin] = useState(String(vcc));
  const [r1, setR1] = useState('10k');
  const [r2, setR2] = useState('10k');
  const [vt, setVt] = useState('3.3');
  // 555
  const [ta, setTa] = useState('10k');
  const [tb, setTb] = useState('10k');
  const [tc, setTc] = useState('100u');
  const [tf, setTf] = useState('2');
  // Ohm's law
  const [solve, setSolve] = useState<'V' | 'I' | 'R'>('R');
  const [ov, setOv] = useState('5');
  const [oi, setOi] = useState('20');
  const [or, setOr] = useState('250');

  const num = (s: string) => { const v = parseSI(s); return v === null ? NaN : v; };
  const isRes = part?.type === 'resistor', isCap = part?.type === 'capacitor';
  const apply = (label: string, props: Record<string, number>, ok: boolean) => (
    <button className="btn btn-primary btn-sm" disabled={!ok || running} onClick={() => onApply(props)} data-tip={running ? 'Stop the simulation to change parts' : undefined}>{label}</button>
  );

  let body: ReactNode;
  if (tab === 'led') {
    const V = num(vs), F = num(vf), I = num(ma) / 1000;
    const R = (V - F) / I, std = e12Up(R), real = (V - F) / std;
    body = (
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid content-start gap-3">
          <Field id="calc-vs" label="Supply" value={vs} onChange={setVs} unit="V" hint={`${vcc} V from the board's pins`} />
          <label htmlFor="calc-color" className="grid gap-1">
            <span className="text-[12px] font-medium text-fg-2">LED colour</span>
            <select id="calc-color" className="input h-8" value={color} onChange={e => { setColor(e.target.value); setVf(String(LED_COLORS[e.target.value]?.vf ?? 2)); }}>
              {Object.entries(LED_COLORS).map(([k, c]) => <option key={k} value={k}>{k[0].toUpperCase() + k.slice(1)} · {c.vf} V</option>)}
            </select>
          </label>
          <Field id="calc-vf" label="LED forward voltage" value={vf} onChange={setVf} unit="V" />
          <Field id="calc-ma" label="Current" value={ma} onChange={setMa} unit="mA" hint="10 to 20 mA is bright and safe for most LEDs" />
        </div>
        <div className="grid content-start gap-3">
          <div className="rounded-lg border border-line bg-surface-2 px-3 py-1">
            <Row k="Exact resistor" v={R > 0 ? ohms(R) : '–'} />
            <Row k="Standard value" v={R > 0 ? ohms(std) : '–'} strong />
            <Row k="LED current with it" v={R > 0 ? fmtA(real) : '–'} />
            <Row k="Heat in the resistor" v={R > 0 ? fmtW(real * real * std) : '–'} />
          </div>
          {V <= F && <p className="text-[12px] text-warn">The supply is lower than the LED needs, so it won't light.</p>}
          {R > 0 && real * real * std > 0.25 && <p className="text-[12px] text-warn">That's more than a ¼ W resistor can take. Use a ½ W one.</p>}
          <p className="font-mono text-[11px] text-fg-3">R = (supply − LED) ÷ current</p>
          {isRes && apply(`Set ${refName} to ${ohms(std)}`, { ohms: std }, R > 0)}
        </div>
      </div>
    );
  } else if (tab === 'divider') {
    const Vi = num(vin), A = num(r1), B = num(r2), T = num(vt);
    const out = (Vi * B) / (A + B), I = Vi / (A + B);
    const need = (A * T) / (Vi - T), needStd = e12Near(need);
    body = (
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid content-start gap-3">
          <Field id="calc-vin" label="Voltage in" value={vin} onChange={setVin} unit="V" />
          <Field id="calc-r1" label="R1, top" value={r1} onChange={setR1} unit="Ω" hint="Accepts 4.7k, 10k, 1M" />
          <Field id="calc-r2" label="R2, bottom" value={r2} onChange={setR2} unit="Ω" />
          <Field id="calc-vt" label="Or aim for" value={vt} onChange={setVt} unit="V" hint="Works out R2 for this output" />
        </div>
        <div className="grid content-start gap-3">
          <div className="rounded-lg border border-line bg-surface-2 px-3 py-1">
            <Row k="Voltage out" v={fmtV(out)} strong />
            <Row k="Current through both" v={fmtA(I)} />
            <Row k={`R2 for ${Number.isFinite(T) ? T : '–'} V`} v={need > 0 ? `${ohms(need)} → ${ohms(needStd)}` : '–'} />
            <Row k="…which gives" v={need > 0 ? fmtV((Vi * needStd) / (A + needStd)) : '–'} />
          </div>
          <p className="font-mono text-[11px] text-fg-3">out = in × R2 ÷ (R1 + R2)</p>
          {isRes && apply(`Set ${refName} to ${ohms(needStd)}`, { ohms: needStd }, need > 0)}
        </div>
      </div>
    );
  } else if (tab === 'timer') {
    const A = num(ta), B = num(tb), C = num(tc) * 1e6, f = num(tf);
    const Cf = C / 1e6, hi = 0.693 * (A + B) * Cf, lo = 0.693 * B * Cf, freq = 1.44 / ((A + 2 * B) * Cf);
    const needUf = (1.44 / ((A + 2 * B) * f)) * 1e6, stdUf = e12Near(needUf);
    body = (
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid content-start gap-3">
          <Field id="calc-ta" label="R1, VCC to discharge" value={ta} onChange={setTa} unit="Ω" />
          <Field id="calc-tb" label="R2, discharge to threshold" value={tb} onChange={setTb} unit="Ω" />
          <Field id="calc-tc" label="C, timing capacitor" value={tc} onChange={setTc} unit="F" hint="100u is 100 µF, 47n is 47 nF" />
          <Field id="calc-tf" label="Or aim for" value={tf} onChange={setTf} unit="Hz" hint="Works out C for this blink rate" />
        </div>
        <div className="grid content-start gap-3">
          <div className="rounded-lg border border-line bg-surface-2 px-3 py-1">
            <Row k="Blinks" v={fmtHz(freq)} strong />
            <Row k="On for" v={fmtT(hi)} />
            <Row k="Off for" v={fmtT(lo)} />
            <Row k="Duty cycle" v={Number.isFinite(hi / (hi + lo)) ? `${Math.round((hi / (hi + lo)) * 100)}%` : '–'} />
            <Row k={`C for ${Number.isFinite(f) ? f : '–'} Hz`} v={needUf > 0 ? `${formatFarads(needUf)} → ${formatFarads(stdUf)}` : '–'} />
          </div>
          <p className="font-mono text-[11px] text-fg-3">f = 1.44 ÷ ((R1 + 2·R2) × C)</p>
          {isCap && apply(`Set ${refName} to ${formatFarads(stdUf)}`, { uf: stdUf }, needUf > 0)}
          {isRes && <p className="text-[11.5px] text-fg-3">Select the capacitor to set its value from here.</p>}
        </div>
      </div>
    );
  } else {
    const V = num(ov), I = num(oi) / 1000, R = num(or);
    const res = solve === 'V' ? I * R : solve === 'I' ? V / R : V / I;
    const P = solve === 'V' ? res * I : solve === 'I' ? V * res : V * I;
    const fields: [typeof solve, string, string, (v: string) => void, string][] = [['V', 'Voltage', ov, setOv, 'V'], ['I', 'Current', oi, setOi, 'mA'], ['R', 'Resistance', or, setOr, 'Ω']];
    body = (
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid content-start gap-3">
          <div className="seg" role="radiogroup" aria-label="Work out">
            {fields.map(([k, name]) => <button key={k} role="radio" aria-checked={solve === k} onClick={() => setSolve(k)}>{name}</button>)}
          </div>
          {fields.filter(([k]) => k !== solve).map(([k, name, v, set, unit]) => <Field key={k} id={`calc-o${k}`} label={name} value={v} onChange={set} unit={unit} />)}
        </div>
        <div className="grid content-start gap-3">
          <div className="rounded-lg border border-line bg-surface-2 px-3 py-1">
            <Row k={fields.find(([k]) => k === solve)![1]} v={solve === 'V' ? fmtV(res) : solve === 'I' ? fmtA(res) : ohms(res)} strong />
            <Row k="Power" v={fmtW(P)} />
            {solve === 'R' && <Row k="Nearest standard" v={ohms(e12Near(res))} />}
          </div>
          <p className="font-mono text-[11px] text-fg-3">V = I × R  ·  P = V × I</p>
          {isRes && solve === 'R' && apply(`Set ${refName} to ${ohms(e12Near(res))}`, { ohms: e12Near(res) }, res > 0 && Number.isFinite(res))}
        </div>
      </div>
    );
  }

  return (
    <Dialog title="Calculators" onClose={onClose} width={620}>
      <div className="grid gap-4 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="seg" role="radiogroup" aria-label="Calculator">
            {([['led', 'LED resistor'], ['divider', 'Voltage divider'], ['timer', '555 timer'], ['ohm', "Ohm's law"]] as const).map(([k, label]) => (
              <button key={k} role="radio" aria-checked={tab === k} onClick={() => setTab(k)}>{label}</button>
            ))}
          </div>
          {part && refName && <span className="ml-auto text-[11.5px] text-fg-3">Selected: <span className="font-mono text-fg-2">{refName}</span></span>}
        </div>
        {body}
      </div>
    </Dialog>
  );
}
