import type React from 'react';

export const W = 1920, H = 1080;

/* fonts: system fonts only (install Inter / Noto Sans SC for the exact look) */
const EMO = "'Segoe UI Emoji', 'Apple Color Emoji', 'Noto Color Emoji'";
export const SERIF = "'Noto Serif SC', 'Source Han Serif SC', SimSun, serif";
export const ZH = `'PingFang SC', 'Microsoft YaHei', 'Noto Sans SC', ${EMO}, sans-serif`;
export const UI = `Inter, 'PingFang SC', 'Microsoft YaHei', ${EMO}, sans-serif`;
export const UIB = UI;
export const DISP = `Inter, 'Noto Sans SC', 'PingFang SC', 'Microsoft YaHei', sans-serif`;
export const NUM = UI;
export const MONO = `'Cascadia Mono', Consolas, Menlo, monospace`;

/* palette: frosted light studio, ink, one accent (no gradients) */
import {CONFIG} from './config';
export const BG = '#E7E8EC', BG2 = '#F4F5F7', PAPER = '#FBFBFC', INK = '#121318', GRAY = '#6A6E78', LINE = '#D5D7DD', DARK = '#0E0F13';
export const ACC = CONFIG.accent;

/* motion */
export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const lin = (x: number, a: number, b: number) => (b === a ? (x >= a ? 1 : 0) : clamp01((x - a) / (b - a)));
export const ease = (x: number, a: number, b: number) => { const t = lin(x, a, b); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
export const easeOut = (x: number, a: number, b: number) => 1 - Math.pow(1 - lin(x, a, b), 3);
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** eased 0..1 ramp starting at frame s, lasting d frames */
export const ramp = (f: number, s: number, d = 16) => ease(f, s, s + d);
export const springAt = (f: number, s: number, k = 170, c = 16) => {
  if (f < s) return 0;
  const t = (f - s) / 30, w0 = Math.sqrt(k), z = c / (2 * w0);
  if (z < 1) { const wd = w0 * Math.sqrt(1 - z * z); return 1 - Math.exp(-z * w0 * t) * (Math.cos(wd * t) + ((z * w0) / wd) * Math.sin(wd * t)); }
  return 1 - Math.exp(-w0 * t) * (1 + w0 * t);
};
export const pop = (f: number, s: number, k = 190, c = 17) => clamp01(springAt(f, s, k, c));
export const win = (f: number, a: number, b: number, d = 8) => clamp01((f - a) / d) * (1 - clamp01((f - (b - d)) / d));
export const keys = (x: number, k: [number, number][], e = ease) => {
  if (x <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) if (x <= k[i][0]) return mix(k[i - 1][1], k[i][1], e(x, k[i - 1][0], k[i][0]));
  return k[k.length - 1][1];
};
export const rnd = (i: number) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const hx = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
export const mixC = (a: string, b: string, t: number) => { const A = hx(a), B = hx(b); return '#' + A.map((v, i) => Math.round(mix(v, B[i], clamp01(t))).toString(16).padStart(2, '0')).join(''); };
export const rgba = (c: string, a: number) => { const [r, g, b] = hx(c); return `rgba(${r},${g},${b},${a})`; };

/** frosted glass panel style */
export const glass = (a = 0.55, blur = 22, dark = false): React.CSSProperties => ({
  background: dark ? `rgba(22,24,30,${a})` : `rgba(255,255,255,${a})`,
  backdropFilter: `blur(${blur}px) saturate(1.3)`, WebkitBackdropFilter: `blur(${blur}px) saturate(1.3)`,
  border: dark ? '1px solid rgba(255,255,255,0.14)' : '1px solid rgba(255,255,255,0.85)',
  boxShadow: dark ? '0 30px 80px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.12)' : '0 30px 70px rgba(30,34,50,0.16), inset 0 1px 0 rgba(255,255,255,0.95)',
});
