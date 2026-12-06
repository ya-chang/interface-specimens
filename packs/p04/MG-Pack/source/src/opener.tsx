import React from 'react';
import {AbsoluteFill} from 'remotion';
import {ACC, DARK, GRAY, INK, MONO, PAPER, UIB, DISP, clamp01, ease, easeOut, keys, lin, mix, pop, win} from './kit';
import {Avatar, AvatarCard, CurveGrid, Cube, Dial, Dock, Flash, Keyboard, Notif, Phone, Poster, SearchBar, Slam, Stage, Streak, Studio, Widgets, abs, typed} from './parts';

import {CONFIG} from './config';
/* beat grid at 30fps: every shot change lands on D + k*B (drop + k beats). Change BPM / drop in config.ts */
const D = CONFIG.drop * 30, B = (60 / CONFIG.bpm) * 30;
export const bt = (k: number) => Math.round(D + k * B);
export const OP = {
  flash1: 13, type: 16, pull: 35, tab: 56, stack: 62, drop: bt(0), push: bt(1), tilt: bt(3), island: bt(4), phone: bt(5), notif: bt(6),
  word: bt(7), fly: bt(8), poster: bt(9), beams: bt(10), desk: bt(11), widgets: bt(12), flash2: bt(13), end: bt(14) + 4, END: 408,
};
const O = OP;
export const YeWord = CONFIG.name;

/* shot 1: keyboard macro + search bar typing */
const ShotKeys: React.FC<{f: number}> = ({f}) => {
  const t = typed(YeWord, f, O.type, 2.4);
  const pressed = f < O.type + YeWord.length * 2.4 ? YeWord[Math.min(YeWord.length - 1, Math.max(0, Math.floor((f - O.type) / 2.4)))] : '';
  const pull = ease(f, O.pull, O.tab + 4);
  const s = mix(2.3, 0.62, pull), rx = mix(52, 38, pull), ry = mix(-14, -22, pull), rz = mix(8, 4, pull);
  return (
    <AbsoluteFill>
      <Studio />
      <Stage rx={rx} ry={ry} rz={rz} s={s} y={mix(140, 60, pull)}>
        <div style={abs(960 - 690, 540 - 330, {width: 1380, height: 720, borderRadius: 60, background: 'rgba(255,255,255,0.4)', border: '2px solid rgba(255,255,255,0.95)', boxShadow: `0 80px 140px rgba(20,24,40,${0.25 * pull})`, transform: 'translateZ(-30px)'})} />
        <div style={abs(960 - 590, 540 - 110)}><Keyboard f={f} pressed={pressed} /></div>
        <div style={abs(960 - 380, 540 - 270, {transform: 'translateZ(40px)'})}><SearchBar text={t} f={f} /></div>
      </Stage>
      {[0, 1, 2, 3].map((i) => <Cube key={i} x={[210, 1560, 1640, 300][i]} y={[760, 220, 760, 180][i]} s={[70, 54, 90, 40][i] * pull} f={f} i={i} />)}
      <Streak y={540 + 30 * Math.sin(f / 20)} o={win(f, O.tab - 4, O.stack + 6, 6)} />
    </AbsoluteFill>
  );
};

/* shot 2: card stack fanning (holds through the 2.2s silence, snaps on drop) */
const ShotStack: React.FC<{f: number}> = ({f}) => {
  const fan = ease(f, O.stack, O.drop - 4);
  return (
    <AbsoluteFill>
      <Studio />
      <Stage rx={18} ry={-34 + 10 * fan} z={mix(-200, 80, fan)}>
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} style={abs(960 - 330, 540 - 210, {width: 660, height: 420, borderRadius: 40, transform: `translateZ(${(i - 2) * 70 * fan}px) translateX(${(i - 2) * 40 * fan}px) rotateY(${(i - 2) * 6 * fan}deg)`,
            background: i === 4 ? ACC : 'rgba(255,255,255,0.78)', border: '2px solid rgba(255,255,255,0.95)', boxShadow: '0 30px 60px rgba(20,24,40,0.16)'})}>
            <div style={abs(44, 40, {fontFamily: DISP, fontWeight: 800, fontSize: 64, color: i === 4 ? '#fff' : '#C9CCD6', fontStyle: 'italic'})}>{CONFIG.stackWords[i]}</div>
            <div style={abs(44, 300, {width: 420, height: 60, borderRadius: 30, background: i === 4 ? 'rgba(255,255,255,0.3)' : 'rgba(18,19,24,0.06)'})} />
          </div>
        ))}
      </Stage>
    </AbsoluteFill>
  );
};

/* shot 3: avatar card + zoom dial; tilt reveals name; avatar zooms into the island; phone pulls out */
const ShotAvatar: React.FC<{f: number}> = ({f}) => {
  const inP = pop(f, O.drop, 260, 20);
  const push = lin(f, O.drop, O.island);
  const tilt = ease(f, O.tilt, O.tilt + 14);
  const z1 = ease(f, O.island - 4, O.island + 12);
  const rx = mix(mix(24, 30, push), 48, tilt) * (1 - z1), ry = mix(-18, -10, push) * (1 - z1), s = mix(0.7, 1.05, push) * mix(1, 5.2, z1) * mix(1.35, 1, inP);
  const isl = lin(f, O.island + 6, O.island + 10);
  return (
    <AbsoluteFill style={{background: '#16171C'}}>
      <div style={{position: 'absolute', inset: 0, background: '#1D1F26'}} />
      <Dial f={f} x={150} y={230} />
      <Stage rx={rx} ry={ry} s={s} y={mix(0, 120, tilt) * (1 - z1)}>
        <div style={abs(960 - 290, 540 - 250)}><AvatarCard w={580} f={f} /></div>
        {[0, 1].map((i) => <div key={i} style={abs(960 - 290 + i * 30, 540 + 280 + i * 60, {width: 580, height: 40, borderRadius: 20, background: 'rgba(255,255,255,0.18)', transform: `translateZ(${-40 - i * 40}px)`})} />)}
      </Stage>
      {isl > 0 && <div style={{position: 'absolute', inset: 0, background: '#E9EAEE', opacity: isl}} />}
    </AbsoluteFill>
  );
};
const ShotPhone: React.FC<{f: number}> = ({f}) => {
  const out = ease(f, O.island + 8, O.phone + 8);
  const pw = 420, s = mix(4.2, 1, out);
  const nt = (k: number) => pop(f, O.notif + k * 5, 240, 20);
  const swing = ease(f, O.notif + 14, O.word);
  return (
    <AbsoluteFill>
      <Studio />
      <Stage rx={mix(0, 8, swing)} ry={mix(0, -28, swing)} s={s} y={mix(380, 0, out)} x={mix(0, -240, swing)}>
        <div style={abs(960 - pw / 2, 540 - pw * 1.025)}>
          <Phone w={pw}>
            <div style={abs(pw / 2 - 60, 260, {opacity: 1 - nt(0)})}><Avatar size={120} /></div>
            {[0, 1, 2].map((k) => <div key={k} style={abs(18, 120 + k * 112, {opacity: nt(k), transform: `translateY(${(1 - nt(k)) * -40}px) scale(${mix(0.9, 1, nt(k))})`})}><Notif w={pw - 36} title={[CONFIG.author, CONFIG.name, 'MG Motion'][k]} sub={['新作品已发布', '1 段动画 · 全代码', `${CONFIG.bpm} BPM`][k]} /></div>)}
          </Phone>
        </div>
        <div style={abs(960 + 300, 540 - 300, {opacity: swing, transform: `translateZ(-120px) translateX(${(1 - swing) * 80}px)`})}>
          <div style={{width: 560, height: 600, borderRadius: 40, background: 'rgba(255,255,255,0.55)', border: '2px solid #fff', boxShadow: '0 40px 80px rgba(20,24,40,0.15)', padding: 30}}>
            {[0, 1, 2, 3].map((i) => <div key={i} style={{height: 90, borderRadius: 22, background: i === 1 ? ACC : 'rgba(18,19,24,0.06)', marginBottom: 22, opacity: lin(f, O.notif + 18 + i * 3, O.notif + 26 + i * 3)}} />)}
          </div>
        </div>
      </Stage>
      <div style={abs(960 - 380, 940, {opacity: swing})}><Dock w={760} f={f} dark={false} /></div>
    </AbsoluteFill>
  );
};

/* shot 4: MOTION slam on the curve grid */
const ShotWord: React.FC<{f: number}> = ({f}) => {
  const z = lin(f, O.word, O.fly);
  return (
    <AbsoluteFill>
      <Studio />
      <Stage rx={14} ry={-12} s={mix(1, 1.12, z)}>
        <div style={abs(960 - 600, 540 - 270)}><CurveGrid f={f} t0={O.word + 2} w={1200} h={540} /></div>
      </Stage>
      <Slam f={f} t0={O.word} text={CONFIG.bigWord} size={280} />
      <div style={abs(960 - 380, 900)}><Dock w={760} f={f} /></div>
    </AbsoluteFill>
  );
};

/* shot 5: glass card flies through, unfolds into a poster, beams */
const ShotPoster: React.FC<{f: number}> = ({f}) => {
  const fly = easeOut(f, O.fly, O.poster);
  const open = ease(f, O.poster, O.poster + 14);
  const beam = win(f, O.beams - 2, O.desk + 2, 4);
  const blur = (1 - lin(f, O.fly, O.fly + 6)) * 16;
  return (
    <AbsoluteFill style={{filter: blur > 0.3 ? `blur(${blur}px)` : undefined}}>
      <Studio />
      {Array.from({length: 40}, (_, i) => <div key={i} style={abs((i * 337) % 1920, (i * 191) % 1080, {width: 3, height: 3, borderRadius: 2, background: '#fff', opacity: 0.8})} />)}
      <Streak y={540} o={beam} w={2400} />
      <Stage rx={mix(50, 8, fly)} ry={mix(-60, -8, fly)} rz={mix(-30, 0, fly)} z={mix(-1400, 0, fly)} x={mix(-500, 0, fly)}>
        <div style={abs(960 - 230, 540 - 330, {transformStyle: 'preserve-3d'})}>
          <Poster w={460} v={0} />
          <div style={abs(0, 0, {width: 460, height: 653, borderRadius: 18, background: 'rgba(255,255,255,0.75)', border: '2px solid #fff', transformOrigin: '0 50%', transform: `rotateY(${-170 * open}deg)`, backfaceVisibility: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: DISP, fontWeight: 800, fontSize: 80, fontStyle: 'italic', color: INK})}>Make</div>
        </div>
      </Stage>
    </AbsoluteFill>
  );
};

/* shot 6: desktop posters -> widgets -> flash -> cluster */
const ShotDesk: React.FC<{f: number}> = ({f}) => {
  const w = f >= O.widgets;
  const tilt = ease(f, O.widgets, O.flash2);
  const settle = ease(f, O.flash2, O.end);
  return (
    <AbsoluteFill>
      <Studio dark={w && f < O.flash2} />
      {!w && (
        <div style={abs(160, 110, {width: 1600, height: 860, borderRadius: 30, background: 'rgba(255,255,255,0.6)', border: '2px solid #fff', boxShadow: '0 40px 90px rgba(20,24,40,0.15)'})}>
          <div style={abs(30, 26, {width: 1540, height: 50, borderRadius: 25, background: 'rgba(18,19,24,0.06)'})} />
          {[0, 1, 2].map((i) => <div key={i} style={abs(170 + i * 440, 120 + (1 - pop(f, O.desk + i * 4, 260, 20)) * 400, {opacity: pop(f, O.desk + i * 4)})}><Poster w={400} v={i + 1} title={CONFIG.posters[i]} /></div>)}
        </div>
      )}
      {w && (
        <Stage rx={f < O.flash2 ? mix(58, 46, tilt) : mix(22, 16, settle)} ry={f < O.flash2 ? mix(-8, -14, tilt) : mix(-24, -18, settle)} s={f < O.flash2 ? 1.4 : mix(0.95, 0.88, settle)} y={f < O.flash2 ? 0 : -30}>
          <div style={abs(960 - 560, 540 - 280)}><Widgets f={f} dark={f < O.flash2} /></div>
          {f >= O.flash2 && <div style={abs(960 - 560, 540 + 300, {width: 1120, height: 560, transform: 'scaleY(-1)', opacity: 0.18, filter: 'blur(4px)'})}><Widgets f={f} dark={false} /></div>}
        </Stage>
      )}
    </AbsoluteFill>
  );
};

const EndCard: React.FC<{f: number}> = ({f}) => {
  const a = lin(f, O.end, O.end + 8);
  return (
    <AbsoluteFill style={{background: DARK, opacity: a, alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 18}}>
      <div style={{fontFamily: DISP, fontWeight: 800, fontSize: 64, color: '#fff', letterSpacing: 1, transform: `translateY(${(1 - easeOut(f, O.end, O.end + 14)) * 20}px)`}}>
        {CONFIG.name}
      </div>
      <div style={{fontFamily: MONO, fontSize: 24, color: 'rgba(255,255,255,0.55)', opacity: lin(f, O.end + 6, O.end + 14)}}>{'made with code · ' + CONFIG.author}</div>
    </AbsoluteFill>
  );
};

export const Opener: React.FC<{f: number}> = ({f}) => {
  if (f >= O.END + 8) return null;
  let shot: React.ReactNode;
  if (f < O.flash1) shot = (
    <AbsoluteFill style={{background: DARK, alignItems: 'center', justifyContent: 'center'}}>
      <div style={{fontFamily: UIB, fontWeight: 700, fontSize: 30, color: 'rgba(255,255,255,0.8)', opacity: lin(f, 2, 8)}}>{CONFIG.name.slice(0, 2)}<span style={{color: ACC}}>_</span></div>
    </AbsoluteFill>
  );
  else if (f < O.stack) shot = <ShotKeys f={f} />;
  else if (f < O.drop) shot = <ShotStack f={f} />;
  else if (f < O.island + 8) shot = <ShotAvatar f={f} />;
  else if (f < O.word) shot = <ShotPhone f={f} />;
  else if (f < O.fly) shot = <ShotWord f={f} />;
  else if (f < O.desk) shot = <ShotPoster f={f} />;
  else shot = <ShotDesk f={f} />;
  const out = 1 - clamp01((f - O.END) / 8);
  return (
    <AbsoluteFill style={{opacity: out}}>
      {shot}
      <EndCard f={f} />
      <Flash f={f} at={O.flash1} d={6} />
      <Flash f={f} at={O.drop} d={8} color={ACC} />
      <Flash f={f} at={O.flash2} d={7} />
      <Flash f={f} at={O.desk} d={5} />
    </AbsoluteFill>
  );
};
export const _o = {GRAY, PAPER, keys};
