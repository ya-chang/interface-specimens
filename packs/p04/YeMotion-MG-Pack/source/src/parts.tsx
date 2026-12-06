import React from 'react';
import {Img, staticFile} from 'remotion';
import {ACC, BG2, DARK, GRAY, INK, LINE, MONO, NUM, PAPER, UI, UIB, DISP, clamp01, ease, easeOut, glass, lin, mix, pop, rnd} from './kit';

export const abs = (x: number, y: number, extra: React.CSSProperties = {}): React.CSSProperties => ({position: 'absolute', left: x, top: y, ...extra});
import {CONFIG} from './config';
export const AVATAR = CONFIG.avatar;

/* 3D stage: children laid out in a 1920x1080 plane, camera via rotate/translate */
export const Stage: React.FC<{rx?: number; ry?: number; rz?: number; z?: number; x?: number; y?: number; s?: number; persp?: number; children?: React.ReactNode; style?: React.CSSProperties}> = ({rx = 0, ry = 0, rz = 0, z = 0, x = 0, y = 0, s = 1, persp = 1800, children, style}) => (
  <div style={{position: 'absolute', inset: 0, perspective: persp, perspectiveOrigin: '50% 50%', overflow: 'hidden', ...style}}>
    <div style={{position: 'absolute', inset: 0, transformStyle: 'preserve-3d', transform: `translate3d(${x}px,${y}px,${z}px) rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(${rz}deg) scale(${s})`}}>{children}</div>
  </div>
);

/* horizontal light streak (white glow, no colour gradient) */
export const Streak: React.FC<{y: number; o: number; w?: number; x?: number}> = ({y, o, w = 2200, x = 960}) =>
  o <= 0 ? null : (
    <div style={abs(x - w / 2, y - 2, {width: w, height: 4, opacity: o, borderRadius: 4, background: 'rgba(255,255,255,0.95)', boxShadow: '0 0 18px 6px rgba(255,255,255,0.85), 0 0 80px 26px rgba(255,255,255,0.5), 0 0 220px 60px rgba(255,255,255,0.25)'})}>
      <div style={{position: 'absolute', left: w / 2 - 70, top: -60, width: 140, height: 124, borderRadius: '50%', background: 'rgba(255,255,255,0.55)', filter: 'blur(26px)'}} />
    </div>
  );

export const Flash: React.FC<{f: number; at: number; d?: number; color?: string}> = ({f, at, d = 7, color = '#FFFFFF'}) => {
  const o = f < at ? clamp01((f - at + 2) / 2) : 1 - clamp01((f - at) / d);
  return o > 0 ? <div style={{position: 'absolute', inset: 0, background: color, opacity: o}} /> : null;
};

/* soft floor + vignette for the light studio */
export const Studio: React.FC<{dark?: boolean}> = ({dark}) => (
  <div style={{position: 'absolute', inset: 0, background: dark ? DARK : '#E9EAEE'}}>
    <div style={{position: 'absolute', left: 260, top: -200, width: 1400, height: 900, borderRadius: '50%', background: dark ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.75)', filter: 'blur(120px)'}} />
  </div>
);

/* ---------- keyboard ---------- */
const ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
export const Keyboard: React.FC<{f: number; pressed?: string; w?: number}> = ({pressed = '', w = 1180}) => {
  const k = w / 10.6;
  return (
    <div style={{position: 'relative', width: w, height: k * 4.25}}>
      {ROWS.map((r, ri) => r.split('').map((c, ci) => {
        const down = pressed.toUpperCase() === c;
        return (
          <div key={c} style={abs(ci * k + ri * k * 0.45 + 6, ri * k + 6, {width: k - 12, height: k - 12, borderRadius: k * 0.2, background: down ? '#DDE2FF' : PAPER, boxShadow: down ? `inset 0 3px 8px rgba(30,40,90,0.25)` : `0 ${k * 0.08}px 0 #C9CCD6, 0 ${k * 0.16}px ${k * 0.25}px rgba(20,24,40,0.18), inset 0 1px 0 #fff`, transform: `translateY(${down ? k * 0.06 : 0}px)`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: UI, fontSize: k * 0.34, color: down ? ACC : INK})}>{c.toLowerCase()}</div>
        );
      }))}
      <div style={abs(k * 2.5 + 6, 3 * k + 6, {width: k * 5.5 - 12, height: k - 12, borderRadius: k * 0.2, background: PAPER, boxShadow: `0 ${k * 0.08}px 0 #C9CCD6, 0 ${k * 0.16}px ${k * 0.25}px rgba(20,24,40,0.18)`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: UI, fontSize: k * 0.24, color: GRAY})}>space</div>
    </div>
  );
};
export const typed = (text: string, f: number, t0: number, per = 2.4) => text.slice(0, Math.max(0, Math.min(text.length, Math.floor((f - t0) / per) + 1)));
export const SearchBar: React.FC<{text: string; f: number; w?: number; ph?: string}> = ({text, f, w = 760, ph = 'Search'}) => (
  <div style={{width: w, height: 84, borderRadius: 42, ...glass(0.82, 18), display: 'flex', alignItems: 'center', padding: '0 34px', gap: 18}}>
    <div style={{width: 26, height: 26, borderRadius: '50%', border: `4px solid ${GRAY}`, flex: 'none'}} />
    <div style={{fontFamily: UIB, fontWeight: 600, fontSize: 40, color: text ? INK : '#A3A7B0', letterSpacing: 0.5}}>
      {text || ph}
      <span style={{display: 'inline-block', width: 3, height: 40, marginLeft: 4, verticalAlign: -6, background: ACC, opacity: Math.floor(f / 8) % 2 ? 1 : 0.15}} />
    </div>
  </div>
);

/* ---------- glass cube ---------- */
export const Cube: React.FC<{x: number; y: number; s: number; f: number; i: number}> = ({x, y, s, f, i}) => {
  const r = f * (0.9 + rnd(i) * 1.2) + rnd(i + 9) * 360;
  const faces: [string, string][] = [
    [`translateZ(${s / 2}px)`, 'rgba(255,255,255,0.92)'], [`rotateY(180deg) translateZ(${s / 2}px)`, 'rgba(220,224,235,0.9)'],
    [`rotateY(90deg) translateZ(${s / 2}px)`, 'rgba(236,238,245,0.92)'], [`rotateY(-90deg) translateZ(${s / 2}px)`, 'rgba(205,210,225,0.92)'],
    [`rotateX(90deg) translateZ(${s / 2}px)`, 'rgba(250,250,255,0.95)'], [`rotateX(-90deg) translateZ(${s / 2}px)`, i % 3 === 0 ? ACC : 'rgba(190,196,214,0.92)'],
  ];
  return (
    <div style={abs(x, y + Math.sin(f / 18 + i) * 10, {width: s, height: s, transformStyle: 'preserve-3d', transform: `rotateX(${r * 0.7}deg) rotateY(${r}deg)`})}>
      {faces.map(([t, c], k) => <div key={k} style={{position: 'absolute', inset: 0, background: c, transform: t, borderRadius: s * 0.12, border: '1px solid rgba(255,255,255,0.9)'}} />)}
    </div>
  );
};

/* ---------- avatar ---------- */
export const Avatar: React.FC<{size: number; ring?: boolean}> = ({size, ring = true}) => (
  <div style={{width: size, height: size, borderRadius: '50%', overflow: 'hidden', background: '#fff', boxShadow: ring ? `0 0 0 ${size * 0.04}px #fff, 0 ${size * 0.08}px ${size * 0.2}px rgba(20,24,40,0.25)` : undefined}}>
    <Img src={staticFile(AVATAR)} style={{width: '100%', height: '100%', objectFit: 'cover'}} />
  </div>
);
export const AvatarCard: React.FC<{w?: number; label?: string; f: number}> = ({w = 520, label = CONFIG.name}) => (
  <div style={{width: w, height: w * 0.86, borderRadius: w * 0.12, background: PAPER, boxShadow: '0 50px 90px rgba(20,24,40,0.22), inset 0 2px 0 #fff, inset 0 -6px 18px rgba(20,24,40,0.06)', position: 'relative'}}>
    <div style={abs(w / 2 - w * 0.17, w * 0.2)}><Avatar size={w * 0.34} /></div>
    <div style={abs(0, w * 0.62, {width: w, textAlign: 'center', fontFamily: DISP, fontWeight: 800, fontSize: w * 0.12, color: '#E3E5EA', letterSpacing: 1, textShadow: '0 2px 0 #fff, 0 -1px 0 rgba(20,24,40,0.12)'})}>{label}</div>
  </div>
);
export const Dial: React.FC<{f: number; x: number; y: number; h?: number; dark?: boolean}> = ({f, x, y, h = 620, dark = true}) => {
  const off = (f * 3) % 40;
  const c = dark ? 'rgba(255,255,255,0.55)' : 'rgba(18,19,24,0.4)';
  return (
    <div style={abs(x, y, {width: 160, height: h, overflow: 'hidden'})}>
      {Array.from({length: 22}, (_, i) => {
        const yy = i * 40 - off; const big = (i + Math.floor(f * 3 / 40)) % 5 === 0;
        return <div key={i} style={abs(big ? 0 : 30, yy, {width: big ? 70 : 40, height: 3, background: c})} />;
      })}
      {['15x', '3x', '1x', '0.5x'].map((t, i) => <div key={t} style={abs(86, 60 + i * 150 - (f * 1.2) % 150, {fontFamily: NUM, fontSize: 30, color: i === 2 ? ACC : c})}>{t}</div>)}
    </div>
  );
};

/* ---------- phone ---------- */
export const Phone: React.FC<{w?: number; children?: React.ReactNode; dark?: boolean}> = ({w = 420, children, dark}) => (
  <div style={{width: w, height: w * 2.05, borderRadius: w * 0.16, background: dark ? '#17181D' : '#F2F3F6', boxShadow: '0 60px 120px rgba(20,24,40,0.3), inset 0 0 0 8px #D9DCE3, inset 0 0 0 10px #fff', position: 'relative', overflow: 'hidden'}}>
    <div style={abs(w / 2 - w * 0.17, w * 0.05, {width: w * 0.34, height: w * 0.09, borderRadius: w * 0.05, background: '#08090B'})} />
    {children}
  </div>
);
export const Notif: React.FC<{w: number; title: string; sub: string; o?: number; y?: number}> = ({w, title, sub, o = 1, y = 0}) => (
  <div style={{width: w, padding: '18px 22px', borderRadius: 26, ...glass(0.86, 16), display: 'flex', gap: 16, alignItems: 'center', opacity: o, transform: `translateY(${y}px)`}}>
    <Avatar size={58} ring={false} />
    <div>
      <div style={{fontFamily: UIB, fontWeight: 700, fontSize: 24, color: INK}}>{title}</div>
      <div style={{fontFamily: UI, fontSize: 20, color: GRAY, marginTop: 2}}>{sub}</div>
    </div>
  </div>
);
export const Dock: React.FC<{w: number; f: number; dark?: boolean}> = ({w, f, dark = true}) => (
  <div style={{width: w, height: 86, borderRadius: 26, ...glass(dark ? 0.7 : 0.75, 18, dark), display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 22}}>
    {Array.from({length: 9}, (_, i) => <div key={i} style={{width: 46, height: 46, borderRadius: 13, background: i === 0 ? ACC : dark ? 'rgba(255,255,255,0.18)' : 'rgba(18,19,24,0.1)', transform: `translateY(${-Math.max(0, Math.sin((f - i * 3) / 6)) * 4}px)`}} />)}
  </div>
);

/* ---------- typography slam ---------- */
export const Slam: React.FC<{f: number; t0: number; text: string; size?: number; color?: string; x?: number; y?: number}> = ({f, t0, text, size = 300, color = INK, x = 960, y = 540}) => {
  if (f < t0 - 1) return null;
  const p = pop(f, t0, 380, 20), sh = f - t0 < 8 ? (rnd(f) - 0.5) * 14 * (1 - (f - t0) / 8) : 0;
  return <div style={abs(x, y, {transform: `translate(-50%,-50%) translate(${sh}px,${sh * 0.6}px) scale(${mix(1.9, 1, p)})`, opacity: clamp01((f - t0 + 1) / 2), fontFamily: DISP, fontWeight: 900, fontSize: size, color, letterSpacing: -size * 0.03, lineHeight: 1, whiteSpace: 'nowrap', fontStyle: 'italic'})}>{text}</div>;
};

/* grid + bezier curve (animation curve editor) */
export const CurveGrid: React.FC<{f: number; t0: number; w?: number; h?: number; dark?: boolean; d?: string}> = ({f, t0, w = 1100, h = 520, dark = false, d}) => {
  const p = ease(f, t0, t0 + 22);
  const c = dark ? 'rgba(255,255,255,0.12)' : 'rgba(18,19,24,0.08)';
  const path = d ?? `M 0 ${h} C ${w * 0.42} ${h} ${w * 0.18} 0 ${w} 0`;
  return (
    <div style={{position: 'relative', width: w, height: h}}>
      {Array.from({length: 12}, (_, i) => <div key={'v' + i} style={abs((i * w) / 11, 0, {width: 1.5, height: h, background: c})} />)}
      {Array.from({length: 6}, (_, i) => <div key={'h' + i} style={abs(0, (i * h) / 5, {width: w, height: 1.5, background: c})} />)}
      <svg width={w} height={h} style={{position: 'absolute', left: 0, top: 0, overflow: 'visible'}}>
        <path d={path} fill="none" stroke={ACC} strokeWidth={6} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} />
        <line x1={0} y1={h} x2={w * 0.42} y2={h} stroke={dark ? '#fff' : INK} strokeWidth={2} opacity={0.4 * p} />
        <line x1={w} y1={0} x2={w * 0.18} y2={0} stroke={dark ? '#fff' : INK} strokeWidth={2} opacity={0.4 * p} />
        <circle cx={w * 0.42} cy={h} r={10} fill={PAPER} stroke={INK} strokeWidth={3} opacity={p} />
        <circle cx={w * 0.18} cy={0} r={10} fill={PAPER} stroke={INK} strokeWidth={3} opacity={p} />
      </svg>
    </div>
  );
};

/* ---------- posters / widgets ---------- */
export const Poster: React.FC<{w: number; v: number; title?: string}> = ({w, v, title = CONFIG.name}) => {
  const h = w * 1.42;
  return (
    <div style={{width: w, height: h, borderRadius: w * 0.04, background: PAPER, overflow: 'hidden', position: 'relative', boxShadow: '0 40px 80px rgba(20,24,40,0.22)'}}>
      {Array.from({length: 12}, (_, i) => {
        const cx = i % 3, cy = Math.floor(i / 3), s = w / 3;
        const kind = (i + v) % 4;
        return <div key={i} style={abs(cx * s, cy * s * 0.86, {width: s, height: s * 0.86, background: kind === 0 ? ACC : kind === 2 ? INK : 'transparent', borderRadius: kind === 1 ? '50% 50% 0 0' : kind === 3 ? '0 0 50% 50%' : 0, border: kind === 1 || kind === 3 ? `${s * 0.12}px solid ${kind === 1 ? ACC : INK}` : undefined, boxSizing: 'border-box'})} />;
      })}
      <div style={abs(w * 0.07, h - w * 0.28, {fontFamily: DISP, fontWeight: 900, fontSize: w * 0.15, color: INK, fontStyle: 'italic', letterSpacing: -1})}>{title}</div>
      <div style={abs(w * 0.07, h - w * 0.1, {fontFamily: MONO, fontSize: w * 0.045, color: GRAY})}>{CONFIG.author + ' · 0' + (v + 1)}</div>
    </div>
  );
};
export const Widgets: React.FC<{f: number; dark?: boolean}> = ({f, dark = true}) => {
  const card = (w: number, h: number): React.CSSProperties => ({width: w, height: h, borderRadius: 34, ...glass(dark ? 0.78 : 0.8, 18, dark), position: 'relative', overflow: 'hidden'});
  const tc = dark ? '#fff' : INK;
  return (
    <div style={{position: 'relative', width: 1120, height: 560}}>
      <div style={abs(0, 0, card(560, 250))}>
        <div style={abs(32, 26, {fontFamily: NUM, fontWeight: 300, fontSize: 92, color: tc})}>15°</div>
        <div style={abs(32, 150, {fontFamily: UI, fontSize: 24, color: dark ? 'rgba(255,255,255,0.6)' : GRAY})}>Shanghai · Clear</div>
        {Array.from({length: 8}, (_, i) => {
          const hh = 40 + 90 * (0.5 + 0.5 * Math.sin(i * 1.3 + f / 10));
          return <div key={i} style={abs(250 + i * 36, 210 - hh, {width: 20, height: hh, borderRadius: 10, background: i === 5 ? ACC : dark ? 'rgba(255,255,255,0.85)' : INK})} />;
        })}
      </div>
      <div style={abs(590, 0, {...card(250, 250), display: 'flex', alignItems: 'center', justifyContent: 'center'})}><Avatar size={150} /></div>
      <div style={abs(870, 0, card(250, 250))}>
        <div style={abs(30, 30, {width: 190, height: 190, borderRadius: '50%', border: `14px solid ${dark ? 'rgba(255,255,255,0.15)' : 'rgba(18,19,24,0.1)'}`})} />
        <div style={abs(30, 30, {width: 190, height: 190, borderRadius: '50%', border: '14px solid transparent', borderTopColor: ACC, borderRightColor: ACC, transform: `rotate(${f * 2}deg)`})} />
      </div>
      <div style={abs(0, 280, card(840, 140))}>
        {[0, 1, 2].map((i) => (
          <div key={i} style={abs(36, 30 + i * 32, {width: 600, height: 12, borderRadius: 6, background: dark ? 'rgba(255,255,255,0.15)' : 'rgba(18,19,24,0.1)'})}>
            <div style={{width: `${30 + 60 * (0.5 + 0.5 * Math.sin(f / 14 + i * 2))}%`, height: '100%', borderRadius: 6, background: i === 1 ? ACC : tc}} />
          </div>
        ))}
      </div>
      <div style={abs(0, 440, {...card(840, 120), display: 'flex', alignItems: 'center', gap: 20, paddingLeft: 24})}>
        <Avatar size={76} ring={false} />
        <div>
          <div style={{fontFamily: UIB, fontWeight: 700, fontSize: 28, color: tc}}>{CONFIG.name}</div>
          <div style={{fontFamily: UI, fontSize: 22, color: dark ? 'rgba(255,255,255,0.6)' : GRAY}}>{CONFIG.author} · MG Motion</div>
        </div>
        <div style={{marginLeft: 'auto', marginRight: 30, display: 'flex', gap: 20}}>
          {[0, 1, 2].map((i) => <div key={i} style={{width: i === 1 ? 40 : 26, height: i === 1 ? 40 : 26, borderRadius: 8, background: i === 1 ? ACC : tc, opacity: i === 1 ? 1 : 0.7}} />)}
        </div>
      </div>
    </div>
  );
};

/* ---------- labels for the breakdown ---------- */
export const Chip: React.FC<{text: string; o?: number; acc?: boolean; size?: number; dark?: boolean}> = ({text, o = 1, acc, size = 26, dark}) => (
  <span style={{display: 'inline-block', padding: `${size * 0.3}px ${size * 0.7}px`, borderRadius: size, background: acc ? ACC : dark ? 'rgba(255,255,255,0.12)' : 'rgba(18,19,24,0.06)', color: acc ? '#fff' : dark ? '#fff' : INK, fontFamily: UIB, fontWeight: 700, fontSize: size, opacity: o, whiteSpace: 'nowrap', border: acc ? 'none' : `1px solid ${dark ? 'rgba(255,255,255,0.2)' : LINE}`}}>{text}</span>
);
export const Code: React.FC<{lines: [string, string?][]; f: number; t0: number; per?: number; w?: number; size?: number}> = ({lines, f, t0, per = 1.1, w = 760, size = 26}) => {
  let n = Math.max(0, (f - t0) / per);
  return (
    <div style={{width: w, padding: '28px 34px', borderRadius: 28, ...glass(0.85, 20, true), fontFamily: MONO, fontSize: size, lineHeight: 1.65, color: '#E8EAF0'}}>
      <div style={{display: 'flex', gap: 10, marginBottom: 16}}>{[0, 1, 2].map((i) => <div key={i} style={{width: 14, height: 14, borderRadius: 7, background: 'rgba(255,255,255,0.25)'}} />)}</div>
      {lines.map(([t, c], i) => {
        const k = Math.min(t.length, Math.max(0, Math.floor(n))); n -= t.length + 4;
        return <div key={i} style={{whiteSpace: 'pre', color: c ?? '#E8EAF0', minHeight: size * 1.65}}>{t.slice(0, k)}</div>;
      })}
    </div>
  );
};
export const Label: React.FC<{text: string; x: number; y: number; o: number; dark?: boolean; size?: number}> = ({text, x, y, o, dark, size = 30}) =>
  o <= 0 ? null : <div style={abs(x, y, {opacity: o, transform: `translateY(${(1 - o) * 14}px)`, fontFamily: UIB, fontWeight: 700, fontSize: size, color: dark ? '#fff' : INK, whiteSpace: 'nowrap'})}>{text}</div>;
export const _unused = {BG2, easeOut, lin};
