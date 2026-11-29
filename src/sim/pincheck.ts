import type { Part, Project } from '../types';
import { BOARDS, PARTS, designators, isBoard, ref } from '../parts/catalog';
import { buildNets } from './nets';
import type { Issue } from './check';

/**
 * The sketch and the wiring, checked against each other without running
 * anything: code that drives a pin with nothing on it, a part wired to a pin
 * the code never uses, analogWrite on a pin without PWM, a button input left
 * floating. Pins are read straight from the source, including names such as
 * `const int LED = 13;` or `#define BUTTON 2`.
 */
export interface CodeIssue extends Issue {
  /** The sketch line the problem is on, when there is one. */
  line?: number;
}

type How = 'mode' | 'write' | 'pwm' | 'read' | 'aread' | 'tone' | 'servo' | 'pulse' | 'dht';
interface Use { pin: number; line: number; how: How; mode?: string }

const UNO_PWM = new Set([3, 5, 6, 9, 10, 11]);
const INSTRUMENTS = new Set(['multimeter', 'scope']);

/** Blank out comments and text in quotes, keeping every newline so line numbers stay put. */
function bare(code: string) {
  return code.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, m => m.replace(/[^\n]/g, ' '));
}

const CALLS: [RegExp, How][] = [
  [/\bpinMode\s*\(\s*([^,()]+?)\s*,\s*(\w+)\s*\)/g, 'mode'],
  [/\bdigitalWrite\s*\(\s*([^,()]+?)\s*,/g, 'write'],
  [/\banalogWrite\s*\(\s*([^,()]+?)\s*,/g, 'pwm'],
  [/\bdigitalRead\s*\(\s*([^,()]+?)\s*\)/g, 'read'],
  [/\banalogRead\s*\(\s*([^,()]+?)\s*\)/g, 'aread'],
  [/\b(?:tone|noTone)\s*\(\s*([^,()]+?)\s*[,)]/g, 'tone'],
  [/\bpulseIn\s*\(\s*([^,()]+?)\s*,/g, 'pulse'],
  [/\b\w+\s*\.\s*attach\s*\(\s*([^,()]+?)\s*[,)]/g, 'servo'],
  [/\bDHT\s+\w+\s*\(\s*([^,()]+?)\s*,/g, 'dht'],
  [/\bAdafruit_NeoPixel\s+\w+\s*\(\s*[^,()]+?\s*,\s*([^,()]+?)\s*[,)]/g, 'servo'],
];

export function checkPins(project: Project): CodeIssue[] {
  const board = project.parts.find(p => isBoard(p.type));
  if (!board) return [];
  const uno = board.type === 'uno';
  const info = BOARDS[board.type as 'uno' | 'esp32'];
  const src = bare(project.code);
  const lineAt = (i: number) => src.slice(0, i).split('\n').length;

  // Names that stand for a pin: #define LED 13, const int LED = 13, or int led = 9 that is never changed.
  const alias = new Map<string, number>();
  const pinOf = (e: string): number | null => {
    e = e.trim();
    if (/^\d+$/.test(e)) return +e;
    const a = /^A(\d)$/.exec(e);
    if (a) return uno ? 14 + +a[1] : null;
    if (e === 'LED_BUILTIN') return info.led;
    return alias.get(e) ?? null;
  };
  for (const m of src.matchAll(/#define\s+([A-Za-z_]\w*)\s+(\w+)/g)) { const v = pinOf(m[2]); if (v !== null) alias.set(m[1], v); }
  for (const m of src.matchAll(/\b(?:(?:const|static|volatile)\s+)*(?:unsigned\s+)?(?:int|byte|uint8_t|short|long|char|int8_t|uint16_t|int16_t|uint32_t)\s+([A-Za-z_]\w*)\s*=\s*(\w+)\s*;/g)) {
    const v = pinOf(m[2]);
    if (v === null) continue;
    const writes = src.match(new RegExp(`\\b${m[1]}\\s*(?:[-+*/%&|^]?=(?!=)|\\+\\+|--)|(?:\\+\\+|--)\\s*${m[1]}\\b`, 'g'))?.length ?? 0;
    if (writes <= 1) alias.set(m[1], v); // the declaration itself is the one write
  }

  // Every call that touches a pin. A pin the code works out at run time (an array, a loop) can't be read here.
  const uses: Use[] = [];
  let unknown = false;
  for (const [re, how] of CALLS) for (const m of src.matchAll(re)) {
    const pin = pinOf(m[1]);
    if (pin === null) { unknown = true; continue; }
    uses.push({ pin, line: lineAt(m.index ?? 0), how, mode: how === 'mode' ? m[2] : undefined });
  }

  const nets = buildNets(project.parts, project.wires);
  const refs = designators(project.parts);
  const byRef = new Map<string, Part>();
  for (const p of project.parts) for (const pin of PARTS[p.type].pins) byRef.set(ref(p.id, pin.id), p);
  /** The parts that share a net with a board pin, leaving out the board and the breadboard. */
  const onPin = (n: number): Part[] => {
    const id = info.pinId(n);
    if (!id) return [];
    const out = new Map<string, Part>();
    for (const r of nets.group(ref(board.id, id))) { const p = byRef.get(r); if (p && p.id !== board.id && p.type !== 'breadboard') out.set(p.id, p); }
    return [...out.values()];
  };
  const names = (ps: Part[]) => ps.map(p => refs.get(p.id) ?? PARTS[p.type].name).join(', ');

  const issues: CodeIssue[] = [];
  const serial = /\bSerial\s*\.\s*begin\s*\(/.test(src);
  for (const n of [...new Set(uses.map(u => u.pin))].sort((a, b) => a - b)) {
    const mine = uses.filter(u => u.pin === n);
    const first = (...hows: How[]) => mine.find(u => hows.includes(u.how));
    const id = info.pinId(n);
    if (!id) {
      issues.push({ level: 'error', title: `No pin ${n}`, text: `Line ${mine[0].line} uses pin ${n}, but the ${PARTS[board.type].name} has no pin ${n}.`, parts: [], line: mine[0].line });
      continue;
    }
    const parts = onPin(n), ids = parts.map(p => p.id);
    const drive = first('write', 'pwm', 'tone', 'servo'), read = first('read', 'aread', 'pulse', 'dht');
    if (drive && !parts.length && n !== info.led) {
      issues.push({ level: 'warn', title: `Nothing on ${id}`, text: `Line ${drive.line} drives pin ${n}, but nothing is wired to ${id}.`, parts: [], line: drive.line });
    }
    if (read && !parts.length) {
      issues.push({ level: 'warn', title: `Nothing on ${id}`, text: `Line ${read.line} reads ${id}, but nothing is wired to it, so the reading means nothing.`, parts: [], line: read.line });
    }
    const pwm = first('pwm');
    if (pwm && uno && !UNO_PWM.has(n)) {
      issues.push({ level: 'error', title: `No PWM on ${id}`, text: `Line ${pwm.line}: analogWrite only works on pins 3, 5, 6, 9, 10 and 11 of an Uno. On ${id} it can only switch fully on or off.`, parts: ids, line: pwm.line });
    }
    const ar = first('aread');
    if (ar && uno && n < 14) {
      issues.push({ level: 'error', title: `${id} is not analog`, text: `Line ${ar.line}: analogRead needs one of A0 to A5. ${id} is a digital pin.`, parts: ids, line: ar.line });
    }
    const modes = mine.filter(u => u.how === 'mode');
    const w = first('write');
    if (w && !modes.some(u => u.mode === 'OUTPUT') && !first('pwm', 'tone', 'servo')) {
      issues.push({ level: 'warn', title: `${id} is not an output`, text: `Line ${w.line} writes ${id}, but there is no pinMode(${n}, OUTPUT). A real board only switches its weak pull-up, so an LED barely glows.`, parts: ids, line: w.line });
    }
    const input = modes.find(u => u.mode === 'INPUT');
    if (input && parts.length && parts.every(p => p.type === 'button')) {
      issues.push({ level: 'warn', title: `${id} floats`, text: `Line ${input.line}: with only ${names(parts)} on ${id}, the pin floats while the button is up and reads at random. Use INPUT_PULLUP, or add a 10 kΩ resistor to ground.`, parts: ids, line: input.line });
    }
    if (serial && uno && (n === 0 || n === 1)) {
      issues.push({ level: 'warn', title: `${id} carries Serial`, text: `Line ${mine[0].line} uses pin ${n} while Serial is on. Pins 0 and 1 carry the serial data, so both get garbled.`, parts: ids, line: mine[0].line });
    }
  }

  // Parts wired to a pin the sketch never touches. Skipped when some pin is only known at run time.
  if (!unknown) {
    const used = new Set(uses.map(u => u.pin));
    if (/\bLiquidCrystal_I2C\b/.test(src)) for (const p of [info.sda, info.scl]) { const n = info.pinNumber(p); if (n !== null) used.add(n); }
    for (const pin of PARTS[board.type].pins) {
      if (pin.kind !== 'digital' && pin.kind !== 'analog') continue;
      const n = info.pinNumber(pin.id);
      if (n === null || used.has(n) || (serial && (n === 0 || n === 1))) continue;
      const parts = onPin(n).filter(p => !INSTRUMENTS.has(p.type));
      if (!parts.length) continue;
      issues.push({ level: 'info', title: `${pin.id} unused`, text: `${names(parts)} ${parts.length > 1 ? 'are' : 'is'} wired to ${pin.id}, but the sketch never uses pin ${n}.`, parts: parts.map(p => p.id) });
    }
  }
  return issues;
}
