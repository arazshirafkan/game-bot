// Short sounds made here (no files): a move is due, a message, won, lost. They follow the switch in the settings;
// the browser lets them play only after the first tap.
const KEY = 'sounds';
let on = true;
try { on = localStorage.getItem(KEY) !== '0'; } catch { /* storage blocked */ }
export const soundsOn = () => on;
export function setSounds(v: boolean) {
  on = v;
  try { localStorage.setItem(KEY, v ? '1' : '0'); } catch { /* only for now */ }
}

let ctx: AudioContext | null = null;
/* notes: [frequency, start, length] in seconds */
const TUNES: Record<string, [number, number, number][]> = {
  turn: [[660, 0, 0.09], [880, 0.1, 0.14]],
  note: [[740, 0, 0.08]],
  win: [[523, 0, 0.12], [659, 0.12, 0.12], [784, 0.24, 0.12], [1047, 0.36, 0.3]],
  lose: [[392, 0, 0.16], [330, 0.17, 0.26]],
  react: [[880, 0, 0.05], [1175, 0.06, 0.08]],
};
export function play(name: string) {
  if (!on || document.visibilityState !== 'visible') return;
  try {
    ctx = ctx || new AudioContext();
    if (ctx.state === 'suspended') { ctx.resume().catch(() => { /* before the first tap */ }); if ((ctx.state as string) !== 'running') return; }
    for (const [f, at, len] of TUNES[name]) {
      const t = ctx.currentTime + at;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.11, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + len + 0.02);
    }
  } catch { /* no sound on this device */ }
}
window.addEventListener('pointerdown', () => { if (on) { try { ctx = ctx || new AudioContext(); ctx.resume().catch(() => { /* not now */ }); } catch { /* no sound */ } } }, { once: true });

/* ---------- how it looks: larger text, less movement (this device) ---------- */

const VIEW = 'view-prefs';
export type ViewPrefs = { big: boolean; calm: boolean };
export function viewPrefs(): ViewPrefs {
  try { const p = JSON.parse(localStorage.getItem(VIEW) || '{}'); return { big: p.big === true, calm: p.calm === true }; } catch { return { big: false, calm: false }; }
}
export function setView(p: ViewPrefs) {
  document.documentElement.toggleAttribute('data-big', p.big);
  document.documentElement.toggleAttribute('data-calm', p.calm);
}
export function saveView(p: ViewPrefs) {
  setView(p);
  try { localStorage.setItem(VIEW, JSON.stringify(p)); } catch { /* only for now */ }
}
