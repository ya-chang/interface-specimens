// hang.tsx 用到的小工具（从视频工程里摘出来的）—— 画心人（simot0etf）
export const ACC = '#F2B544', INK = '#F4F1EA';
export const SERIF = "'Noto Serif SC', 'Songti SC', SimSun, serif";
export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const ease = (x: number, a: number, b: number) => { const t = clamp01((x - a) / (b - a)); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
export const rnd = (i: number) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
export const springAt = (f: number, s: number, k = 170, c = 16) => {
  if (f < s) return 0;
  const t = (f - s) / 30, w0 = Math.sqrt(k), z = c / (2 * w0);
  if (z < 1) { const wd = w0 * Math.sqrt(1 - z * z); return 1 - Math.exp(-z * w0 * t) * (Math.cos(wd * t) + ((z * w0) / wd) * Math.sin(wd * t)); }
  return 1 - Math.exp(-w0 * t) * (1 + w0 * t);
};
