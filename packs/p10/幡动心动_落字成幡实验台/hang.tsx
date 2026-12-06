import React from 'react';
import {ACC, INK, SERIF, clamp01, ease, mix, rnd, springAt} from './kit';

/** 落字成幡 engine: chars fall as a curtain → a sweep (拂尘 / 簪) knocks them away → they fly back onto strings under a bar → strings sway in the wind.
 * Columns are read right-to-left: column 0 is the rightmost. */
export type Lay = {cx: number; top: number; colGap: number; rowGap: number; size: number};
export type HangT = {fall: number; cut: number; cutDur: number; regroup: number; wind0: number; wind1: number; breeze?: number};
export type HangCfg = {
  src: string[]; dst: string[]; srcLay: Lay; dstLay: Lay; t: HangT;
  mode?: 'dust' | 'pin'; pinY?: number; windA?: number; dust?: number; seed?: number;
  srcColor?: string; accRow?: number; silk?: boolean; streaks?: boolean;
  /** glyph override for a dst cell (e.g. 敦煌本 swap) */
  swap?: (c: number, k: number, f: number) => string | null;
  /** highlight 0..1 per dst cell */
  hl?: (c: number, k: number, f: number) => number;
  /** fade out the whole thing */
  o?: number;
  /** per-cell fall start override */
  fallAt?: (c: number, k: number) => number;
  /** post-process each glyph */
  mod?: (g: Glyph, f: number) => Glyph;
  /** soft glow on all chars 0..1 */
  bloom?: number;
};
export type Glyph = {c: number; k: number; x: number; y: number; rot: number; size: number; ch: string; a: number; color: string; glow: number; u: number};

const FPS = 30, NEVER = 1e9;
const colX = (L: Lay, n: number, c: number) => L.cx + ((n - 1) / 2 - c) * L.colGap;
export const fallStart = (cfg: HangCfg, c: number, k: number) => (cfg.fallAt ? cfg.fallAt(c, k) : cfg.t.fall + c * 7 + k * 2.5);
export const hitTime = (cfg: HangCfg, x: number) => cfg.t.cut + cfg.t.cutDur * clamp01((x + 250) / 2420);
export const regroupStart = (cfg: HangCfg, c: number, k: number) => cfg.t.regroup + c * 6 + k * 2.5;
const FLY = 28;

/** wind envelope 0..1 (breeze after hanging; full wind wind0..wind1; damped to 0 after wind1) */
export const windW = (cfg: HangCfg, f: number) => {
  const t = cfg.t, b = t.breeze ?? 0.12;
  if (f < t.regroup) return 0;
  const hang = clamp01((f - t.regroup - 40) / 30) * b;
  const up = (x: number) => Math.max(hang, f < t.wind0 ? 0 : ease(x, t.wind0, t.wind0 + 30));
  if (f < t.wind1) return up(f);
  return up(t.wind1) * Math.exp(-(f - t.wind1) / 16);
};
/** angle of segment j in column c */
const segA = (cfg: HangCfg, c: number, j: number, f: number) => {
  const W = windW(cfg, f), A = cfg.windA ?? 0.2;
  const ph = rnd(c * 3.7 + (cfg.seed ?? 0)) * Math.PI * 2;
  return W * A * ((1 + 0.12 * j) * Math.sin((2 * Math.PI * 0.42 * f) / FPS + ph - 0.45 * j) + 0.45);
};
/** chain points: [anchor, char0..charN-1, bead] */
export const chain = (cfg: HangCfg, c: number, f: number): [number, number][] => {
  const L = cfg.dstLay, n = cfg.dst.length, rows = cfg.dst[c].length;
  const pts: [number, number][] = [[colX(L, n, c), L.top]];
  for (let j = 0; j <= rows; j++) {
    const len = j === 0 ? L.rowGap * 0.95 : j === rows ? L.rowGap * 0.82 : L.rowGap;
    const a = segA(cfg, c, j, f), [px, py] = pts[pts.length - 1];
    pts.push([px + Math.sin(a) * len, py + Math.cos(a) * len]);
  }
  return pts;
};
const srcPos = (cfg: HangCfg, c: number, k: number, f: number): [number, number] => {
  const L = cfg.srcLay, i = c * 17 + k;
  return [colX(L, cfg.src.length, c) + 7 * Math.sin(f * 0.03 + i), L.top + k * L.rowGap + 5 * Math.sin(f * 0.021 + i * 1.7)];
};
const pinYAt = (cfg: HangCfg, x: number) => (cfg.pinY ?? 500) + ((x - 960) / 2420) * 420;
/** settled-or-flying position before regroup */
const scatterPos = (cfg: HangCfg, c: number, k: number, f: number): {x: number; y: number; rot: number; a: number} => {
  const s = fallStart(cfg, c, k), sp = springAt(f, s, 95, 9);
  const [sx, sy] = srcPos(cfg, c, k, f);
  const y0 = sy - (1 - sp) * (720 + 30 * k);
  const a0 = clamp01((f - s) / 6);
  const h = hitTime(cfg, sx);
  if (f < h) return {x: sx, y: y0, rot: 0, a: a0};
  const i = c * 31 + k * 7 + (cfg.seed ?? 0), dt = (f - h) / FPS;
  const [hx, hy] = srcPos(cfg, c, k, h);
  const F = cfg.mode === 'pin' ? 1 / (1 + ((hy - pinYAt(cfg, hx)) / 150) ** 2) : 0.6 + 0.4 * rnd(i);
  const vx = (cfg.mode === 'pin' ? 250 + 650 * F : 420 + 1300 * F) * (0.7 + 0.6 * rnd(i + 1)), vy = (rnd(i + 2) - 0.62) * 620 * F;
  const kd = 1.5, g = cfg.mode === 'pin' ? 420 : 150;
  const e = (1 - Math.exp(-kd * dt)) / kd;
  return {x: hx + vx * e, y: hy + vy * e + 0.5 * g * dt * dt * 0.6, rot: (rnd(i + 3) - 0.5) * 260 * F * e, a: a0};
};

export const glyphs = (cfg: HangCfg, f: number): Glyph[] => {
  const out: Glyph[] = [];
  const srcC = cfg.srcColor ?? 'rgba(244,241,234,0.72)', acc = cfg.accRow ?? -1;
  cfg.src.forEach((col, c) => [...col].forEach((ch0, k) => {
    if (f < fallStart(cfg, c, k)) return;
    const sc = scatterPos(cfg, c, k, f), r = regroupStart(cfg, c, k);
    const u = ease(f, r, r + FLY);
    let x = sc.x, y = sc.y, rot = sc.rot, a = sc.a;
    let ch = ch0, size = cfg.srcLay.size, color = srcC, glow = 0;
    const dCh = cfg.dst[c]?.[k];
    if (u > 0 && dCh) {
      const p = chain(cfg, c, f)[k + 1];
      x = mix(sc.x, p[0], u); y = mix(sc.y, p[1], u) - 110 * Math.sin(Math.PI * u); rot = mix(sc.rot, 0, u); a = mix(sc.a, 1, u);
      size = mix(cfg.srcLay.size, cfg.dstLay.size, u) * (1 - 0.3 * Math.sin(Math.PI * u));
      if (u > 0.5) { ch = cfg.swap?.(c, k, f) ?? dCh; color = k === acc ? ACC : INK; glow = k === acc ? clamp01((u - 0.8) * 5) : 0; }
      if (u >= 1) { const [cx, cy] = chain(cfg, c, f)[k + 1]; const [px, py] = chain(cfg, c, f)[k]; rot = (Math.atan2(cx - px, cy - py) * -180) / Math.PI * 0.6; }
    } else if (cfg.t.regroup >= NEVER && f > cfg.t.cut + cfg.t.cutDur + 90) {
      a *= 1 - clamp01((f - cfg.t.cut - cfg.t.cutDur - 90) / 20);
    }
    const hl = u >= 1 && cfg.hl ? cfg.hl(c, k, f) : 0;
    if (hl > 0) { color = ACC; glow = Math.max(glow, hl); size *= 1 + 0.12 * hl; }
    const g0: Glyph = {c, k, x, y, rot, size, ch, a, color, glow, u};
    out.push(cfg.mod ? cfg.mod(g0, f) : g0);
  }));
  return out;
};

const Dust: React.FC<{cfg: HangCfg; f: number}> = ({cfg, f}) => {
  const n = cfg.dust ?? 0;
  if (!n || f < cfg.t.fall - 20) return null;
  const end = cfg.t.cut + cfg.t.cutDur + 60;
  if (f > end) return null;
  return (
    <svg width={1920} height={1080} style={{position: 'absolute', inset: 0}}>
      {Array.from({length: n}, (_, i) => {
        const x0 = rnd(i * 2.1 + 9) * 1920, sp = 25 + 55 * rnd(i * 3.3), t = (f - cfg.t.fall + 40) / FPS;
        let x = x0 + 18 * Math.sin(t * 0.8 + i), y = ((rnd(i * 5.9) * 1150 + sp * t) % 1150) - 40;
        const h = hitTime(cfg, x0);
        let a = (0.12 + 0.4 * rnd(i * 7.1)) * clamp01((f - cfg.t.fall + 20) / 30);
        if (f > h) { const dt = (f - h) / FPS, e = (1 - Math.exp(-1.2 * dt)) / 1.2; x += (900 + 900 * rnd(i)) * e; y += (rnd(i + 4) - 0.6) * 300 * e; a *= 1 - clamp01(dt / 1.4); }
        return a > 0.01 ? <circle key={i} cx={x} cy={y} r={0.8 + 2.4 * rnd(i * 1.3)} fill="#F4F1EA" opacity={a} /> : null;
      })}
    </svg>
  );
};

/** 拂尘 (whisk): a handle + fan of soft strands sweeping left→right; 簪 (pin): a thin rod with an accent tip */
const Sweep: React.FC<{cfg: HangCfg; f: number}> = ({cfg, f}) => {
  const t = cfg.t, u = (f - t.cut) / t.cutDur;
  if (u < -0.05 || u > 1.08) return null;
  const x = mix(-250, 2170, u);
  if (cfg.mode === 'pin') {
    const y = pinYAt(cfg, x), ang = Math.atan2(420, 2420), L = 380;
    const bx = x - Math.cos(ang) * L, by = y - Math.sin(ang) * L;
    return (
      <svg width={1920} height={1080} style={{position: 'absolute', inset: 0}}>
        <line x1={bx - 260} y1={by - 45} x2={x} y2={y} stroke="rgba(242,181,68,0.18)" strokeWidth={22} strokeLinecap="round" />
        <line x1={bx} y1={by} x2={x} y2={y} stroke="#E9E4D8" strokeWidth={7} strokeLinecap="round" />
        <circle cx={bx + 30} cy={by + 5} r={18} fill={ACC} />
        <circle cx={bx + 30} cy={by + 5} r={34} fill="rgba(242,181,68,0.25)" />
      </svg>
    );
  }
  const top = cfg.srcLay.top - 120, bot = cfg.srcLay.top + cfg.srcLay.rowGap * 5 + 80;
  return (
    <svg width={1920} height={1080} style={{position: 'absolute', inset: 0}}>
      {Array.from({length: 46}, (_, j) => {
        const v = j / 45, yb = mix(top + 90, bot, v), xb = x - 170 - 90 * Math.sin(Math.PI * v) - 30 * rnd(j);
        return <path key={j} d={`M ${x + 40} ${top + 40} Q ${x - 40} ${mix(top, bot, v * 0.6)} ${xb} ${yb}`} stroke="#F4F1EA" strokeWidth={1.4} fill="none" opacity={0.18 + 0.3 * rnd(j * 2)} />;
      })}
      <line x1={x + 40} y1={top + 40} x2={x + 150} y2={top - 140} stroke="#C9B48A" strokeWidth={9} strokeLinecap="round" />
      <circle cx={x + 40} cy={top + 40} r={10} fill={ACC} />
    </svg>
  );
};

const Streaks: React.FC<{cfg: HangCfg; f: number}> = ({cfg, f}) => {
  const W = windW(cfg, f) - (cfg.t.breeze ?? 0.12);
  if (!cfg.streaks || W <= 0.02) return null;
  return (
    <svg width={1920} height={1080} style={{position: 'absolute', inset: 0}}>
      {Array.from({length: 18}, (_, i) => {
        const len = 160 + 260 * rnd(i * 4.4), x = ((f * (26 + 18 * rnd(i)) + rnd(i * 2.2) * 2400) % 2600) - 340, y = 120 + rnd(i * 6.1) * 820;
        return <line key={i} x1={x} y1={y} x2={x + len} y2={y - 8} stroke="#F4F1EA" strokeWidth={1.5} strokeLinecap="round" opacity={0.1 * W} />;
      })}
    </svg>
  );
};

export const Hang: React.FC<{cfg: HangCfg; f: number; children?: React.ReactNode}> = ({cfg, f, children}) => {
  const L = cfg.dstLay, n = cfg.dst.length, t = cfg.t;
  const G = glyphs(cfg, f);
  const barK = ease(f, t.regroup - 16, t.regroup + 8);
  const xs = cfg.dst.map((_, c) => colX(L, n, c));
  const half = (Math.abs(xs[0] - xs[n - 1]) / 2 + L.colGap * 0.55) * barK;
  const colDone = (c: number) => clamp01((f - regroupStart(cfg, c, 0)) / 14);
  const beadK = (c: number) => ease(f, regroupStart(cfg, c, cfg.dst[c].length - 1) + FLY - 4, regroupStart(cfg, c, cfg.dst[c].length - 1) + FLY + 6);
  return (
    <div style={{position: 'absolute', inset: 0, opacity: cfg.o ?? 1}}>
      <Dust cfg={cfg} f={f} />
      <Streaks cfg={cfg} f={f} />
      {barK > 0 && (
        <svg width={1920} height={1080} style={{position: 'absolute', inset: 0}}>
          {cfg.dst.map((_, c) => {
            const k = colDone(c);
            if (k <= 0) return null;
            const pts = chain(cfg, c, f);
            const silk = cfg.silk ? (() => {
              const w = L.colGap * 0.34, L2: string[] = [], R2: string[] = [];
              pts.slice(0, -1).forEach(([x, y], j) => { const a = segA(cfg, c, Math.max(0, j - 1), f); const dx = Math.cos(a) * w, dy = -Math.sin(a) * w; L2.push(`${x - dx},${y - dy}`); R2.unshift(`${x + dx},${y + dy}`); });
              return <polygon points={[...L2, ...R2].join(' ')} fill="rgba(244,241,234,0.045)" stroke="rgba(244,241,234,0.09)" strokeWidth={1} opacity={k} />;
            })() : null;
            return (
              <g key={c}>
                {silk}
                <polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke="rgba(244,241,234,0.42)" strokeWidth={1.4} opacity={k} />
                <circle cx={pts[0][0]} cy={pts[0][1]} r={5} fill={ACC} opacity={k} />
                {beadK(c) > 0 && (
                  <>
                    <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r={22} fill="rgba(242,181,68,0.18)" opacity={beadK(c)} />
                    <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r={9.5} fill={ACC} opacity={beadK(c)} />
                  </>
                )}
              </g>
            );
          })}
          <rect x={L.cx - half} y={L.top - 16} width={half * 2} height={13} rx={3} fill="#E9E4D8" />
          <rect x={L.cx - half} y={L.top - 4} width={half * 2} height={3} fill={ACC} />
          {barK > 0.9 && <>
            <line x1={L.cx - half * 0.82} y1={L.top - 40} x2={L.cx + half * 0.82} y2={L.top - 40} stroke={ACC} strokeWidth={2} opacity={0.8} />
            <circle cx={L.cx - half * 0.82} cy={L.top - 40} r={6} fill="#E9E4D8" /><circle cx={L.cx + half * 0.82} cy={L.top - 40} r={6} fill="#E9E4D8" />
          </>}
        </svg>
      )}
      {G.map((g) => (g.a <= 0.01 ? null : (
        <div key={`${g.c}-${g.k}`} style={{position: 'absolute', left: g.x, top: g.y, transform: `translate(-50%,-50%) rotate(${g.rot}deg)`, fontFamily: SERIF, fontWeight: 600, fontSize: g.size, lineHeight: 1, color: g.color, opacity: g.a,
          textShadow: g.glow > 0 ? `0 0 ${18 * g.glow}px rgba(242,181,68,${0.7 * g.glow})` : (cfg.bloom ?? 0) > 0 ? `0 0 ${16 * cfg.bloom!}px rgba(244,241,234,${0.55 * cfg.bloom!})` : '0 2px 10px rgba(0,0,0,0.6)', whiteSpace: 'nowrap'}}>{g.ch}</div>
      )))}
      <Sweep cfg={cfg} f={f} />
      {children}
    </div>
  );
};

/** grain + vignette + glow toggles */
export const Post: React.FC<{f: number; grain?: number; vig?: number}> = ({f, grain = 1, vig = 1}) => (
  <>
    {vig > 0 && <div style={{position: 'absolute', inset: 0, opacity: vig, background: 'radial-gradient(ellipse 75% 70% at 50% 45%, rgba(0,0,0,0) 55%, rgba(0,0,0,0.72) 100%)'}} />}
    {grain > 0 && (
      <svg width={1920} height={1080} style={{position: 'absolute', inset: 0, opacity: 0.16 * grain, mixBlendMode: 'screen'}}>
        <filter id={`gr${f % 6}`}><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves={2} seed={f % 6} /><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 1.1 -0.35" /></filter>
        <rect width={1920} height={1080} filter={`url(#gr${f % 6})`} />
      </svg>
    )}
  </>
);
export {NEVER};
