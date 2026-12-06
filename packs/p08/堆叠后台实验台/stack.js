/* StackSwitcher — 堆叠后台（多任务卡片）引擎（画心人 · YeMotion）
   不依赖任何库，也不碰 DOM：只算数，渲染交给页面（见 index.html）。
   七条规则：
   1) 一个数字：整个后台只由滚动进度 p 控制。第 i 张卡片的差值 d = i - p，d 决定它的一切。
   2) 位置：d < 0（中心右边）间距大，几乎完整露出；d > 0 往左每层间距乘 q，越堆越密（一条收紧曲线）。
   3) 层级：往左每退一层缩小 scaleStep、压暗 dimStep；深色模式改成压灰（盖半透明灰），否则黑叠黑糊成一片。
   4) 图标和名字：名字只给中间那张；远处图标用模糊区分（透明度区分会叠出半透明重影）。
   5) 手感：左半屏 1px 手指 = sensL 份进度，右半屏 = sensR 份（iOS 左 2 右 1）。
   6) 松手：投影 = p + 速度 × 投影时间，四舍五入选卡，再用弹簧（初速度 = 手速）吸过去，带超出回弹。
   7) 随时打断 + 上滑删除：界面只有 p 和速度两个状态，按下就接管；被删卡片飞走，后面的卡片错开补位。 */
(function (root) {
  'use strict';
  var TAU = Math.PI * 2;
  var clamp = function (x, a, b) { return Math.max(a, Math.min(b, x)); };
  var mix = function (a, b, t) { return a + (b - a) * t; };

  /** duration(秒) + bounce(-1..1) → 刚度 k、阻尼 c（质量 = 1），和 SwiftUI .spring(duration:bounce:) 同一种换算 */
  function springParams(duration, bounce) {
    var d = Math.max(0.05, duration), k = Math.pow(TAU / d, 2);
    var c = bounce >= 0 ? (2 * TAU * (1 - bounce)) / d : (2 * TAU) / (d * (1 + bounce));
    return {k: k, c: c};
  }
  function Spring(x) { this.x = x; this.v = 0; this.to = x; this.k = 160; this.c = 25; this.free = false; }
  Spring.prototype.set = function (to, duration, bounce) { var p = springParams(duration, bounce); this.to = to; this.k = p.k; this.c = p.c; this.free = false; return this; };
  Spring.prototype.snap = function (x) { this.x = x; this.to = x; this.v = 0; };
  Spring.prototype.step = function (dt) {
    if (this.free) return;
    var n = Math.max(1, Math.ceil(dt / (1 / 240))), h = dt / n;
    for (var i = 0; i < n; i++) { var a = -this.k * (this.x - this.to) - this.c * this.v; this.v += a * h; this.x += this.v * h; }
  };

  var DEFAULTS = {
    mode: 'stack',      // 'stack' 堆叠 | 'flat' 横排平铺
    spacing: 0.36,      // 中心处的间距（卡片宽度的倍数）
    q: 0.6,             // 往左每一层间距乘 q（越小堆得越密）
    right: 1.06,        // 中心右边的间距（卡片宽度的倍数）
    flatGap: 0.1,       // 横排模式卡片之间的空隙（卡片宽度的倍数）
    scaleStep: 0.035,   // 每退一层缩小多少
    dimStep: 0.1,       // 每退一层压暗多少
    maxDim: 0.42,
    dark: false,        // 深色模式
    darkFix: 'grey',    // 深色模式下：'grey' 压灰 | 'dim' 继续压暗（会糊）
    greyStep: 0.07,
    fade: 0.06,         // 每退一层变透明多少（iOS 的做法之一）
    fadeFrom: 3.4,      // 退到第几层开始整体淡出
    icon: 'blur',       // 远处图标：'blur' 模糊 | 'alpha' 透明度 | 'none'
    blurStep: 3.2,      // 每退一层模糊多少 px
    labelFade: 1.6,     // 名字淡出速度
    sensL: 2, sensR: 1, // 左半屏 / 右半屏 滑动灵敏度（一个半屏宽 = 多少张卡）
    projection: 0.22,   // 松手投影时间（秒）
    duration: 0.5,      // 弹簧时长（秒）
    bounce: 0.2,        // 弹簧弹性（超出回弹）
    stagger: 0.045,     // 删除后补位，每张错开多少秒
    swipeUp: 0.2,       // 上滑超过卡片高度的多少就删除
  };

  /** 差值 d → 位置积分（单位：卡片宽度）。d>0 往左按 q 收紧，d<0 往右逐渐放大到 right，在 0 处斜率连续 */
  function posG(d, o) {
    var s0 = o.spacing, lq = -Math.log(o.q);
    if (d >= 0) return s0 * (1 - Math.pow(o.q, d)) / lq;
    var sr = o.right, k = 3;
    return sr * d - (sr - s0) * (Math.exp(k * d) - 1) / k;
  }

  /** 一张卡片的样子。view = {W, H, cw, ch, cx, cy}；返回中心坐标、缩放、压暗/压灰、透明度、层级、名字/图标 */
  function layout(d, o, view) {
    o = o || DEFAULTS;
    var cw = view.cw, back = Math.max(0, d);
    var x, s;
    if (o.mode === 'flat') { x = view.cx - d * cw * (1 + o.flatGap); s = 1; }
    else { x = view.cx - posG(d, o) * cw; s = 1 - o.scaleStep * Math.min(back, 6); }
    var flat = o.mode === 'flat';
    var shade = flat ? 0 : Math.min(o.maxDim, back * (o.dark && o.darkFix === 'grey' ? o.greyStep : o.dimStep));
    var tint = o.dark && o.darkFix === 'grey' ? 'grey' : 'black';
    var alpha = flat ? 1 : clamp(1 - o.fade * Math.max(0, back - 1), 0, 1) * clamp(1 - (back - o.fadeFrom), 0, 1);
    var label = clamp(1 - Math.abs(d) * o.labelFade, 0, 1);
    var iconBlur = 0, iconAlpha = 1;
    if (!flat && o.icon === 'blur') iconBlur = Math.max(0, back - 0.4) * o.blurStep;
    if (!flat && o.icon === 'alpha') iconAlpha = clamp(1 - back * 0.32, 0, 1);
    return {x: x, y: view.cy, s: s, shade: shade, tint: tint, alpha: alpha, z: Math.round(1000 - d * 10), label: label, iconBlur: iconBlur, iconAlpha: iconAlpha * clamp(1 - (back - o.fadeFrom), 0, 1), d: d};
  }

  /** 手指从 x0 移到 x1，进度变化多少（左半屏 sensL、右半屏 sensR，单位：张/半屏宽）。往右拖 = 进度增加（翻出左边的旧卡） */
  function gainDelta(x0, x1, W, o) {
    var m = W / 2, half = W / 2;
    var seg = function (a, b, g) { return (b - a) * g; };
    var lo = Math.min(x0, x1), hi = Math.max(x0, x1), sum = 0;
    if (lo < m) sum += seg(lo, Math.min(hi, m), o.sensL);
    if (hi > m) sum += seg(Math.max(lo, m), hi, o.sensR);
    return (x1 >= x0 ? 1 : -1) * sum / half;
  }

  /** 一个后台：n 张卡片 + 一个进度弹簧。所有输入都是“接管当前值”，不等动画 */
  function Switcher(n, view, opts) {
    this.view = view; this.o = Object.assign({}, DEFAULTS, opts || {});
    this.p = new Spring(0); this.cards = [];
    for (var i = 0; i < n; i++) this.cards.push({id: i, e: new Spring(i), y: new Spring(0), gone: false, wait: 0, removed: false});
    this.drag = null; this.vel = 0; this.vy = 0; this.time = 0; this.taps = []; this.log = [];
  }
  Switcher.prototype.setOpts = function (o) { Object.assign(this.o, o); };
  Switcher.prototype.live = function () { return this.cards.filter(function (c) { return !c.gone; }); };
  Switcher.prototype.list = function () {
    var self = this, out = [];
    this.cards.forEach(function (c) {
      if (c.removed) return;
      var L = layout(c.e.x - self.p.x, self.o, self.view); L.id = c.id; L.y += c.y.x; L.gone = c.gone; out.push(L);
    });
    return out.sort(function (a, b) { return a.z - b.z; });
  };
  Switcher.prototype.hit = function (x, y) {
    var v = this.view, ls = this.list();
    for (var i = ls.length - 1; i >= 0; i--) { var L = ls[i]; if (L.gone) continue; var w = v.cw * L.s / 2, h = v.ch * L.s / 2; if (Math.abs(x - L.x) < w && Math.abs(y - L.y) < h) return L.id; }
    return -1;
  };
  Switcher.prototype.down = function (x, y) {
    // 打断：不管弹簧走到哪，都从当前值接手
    this.p.to = this.p.x; this.p.free = true; this.vel = this.p.v;
    this.drag = {x0: x, y0: y, x: x, y: y, mode: null, card: this.hit(x, y), t0: this.time, moved: 0};
  };
  Switcher.prototype.move = function (x, y, dt) {
    var g = this.drag; if (!g) return;
    dt = dt || 1 / 60;
    g.moved = Math.max(g.moved, Math.hypot(x - g.x0, y - g.y0));
    if (!g.mode && g.moved > 10) g.mode = Math.abs(y - g.y0) > Math.abs(x - g.x0) * 1.2 && g.card >= 0 ? 'v' : 'h';
    if (g.mode === 'h') {
      var dp = gainDelta(g.x, x, this.view.W, this.o), n = this.live().length - 1;
      var P = this.p.x + dp;
      if (P < 0 || P > n) { var over = P < 0 ? P : P - n; P = (P < 0 ? 0 : n) + over * 0.35; dp = P - this.p.x; }
      this.p.x = P; this.vel = mix(this.vel, dp / dt, 0.35); this.p.v = this.vel;
    } else if (g.mode === 'v') {
      var c = this.cards[g.card], dy = y - g.y0;
      var ny = dy < 0 ? dy : dy * 0.25;
      this.vy = mix(this.vy, (ny - c.y.x) / dt, 0.35); c.y.x = ny; c.y.to = ny; c.y.free = true;
    }
    g.x = x; g.y = y;
  };
  Switcher.prototype.up = function () {
    var g = this.drag; if (!g) return; this.drag = null;
    var o = this.o, n = this.live().length - 1;
    if (g.mode === 'v') {
      var c = this.cards[g.card];
      c.y.free = false; c.y.v = this.vy;
      if (c.y.x < -this.view.ch * o.swipeUp || this.vy < -900) this.remove(g.card);
      else c.y.set(0, 0.4, 0.15);
      this.p.free = false; return;
    }
    if (!g.mode) { this.p.free = false; this.p.set(this.p.to, o.duration, 0); if (g.card >= 0) this.taps.push({id: g.card, t: this.time}); return; }
    var v = this.vel, target = clamp(Math.round(this.p.x + v * o.projection), 0, n);
    this.p.free = false; this.p.v = v; this.p.set(target, o.duration, o.bounce);
    this.log.push({t: this.time, v: v, target: target});
  };
  Switcher.prototype.remove = function (id) {
    var c = this.cards[id], o = this.o; if (c.gone) return;
    c.gone = true; c.y.set(-this.view.H * 1.2, 0.45, 0);
    var rank = 0, live = this.live().sort(function (a, b) { return a.e.to - b.e.to; });
    var self = this;
    live.forEach(function (k, j) {
      if (k.e.to !== j) { k.wait = (rank++) * o.stagger; k.e.to = j; k.e.set(j, 0.45, 0.18); }
    });
    var n = live.length - 1;
    if (this.p.to > n) this.p.set(Math.max(0, n), o.duration, o.bounce);
    this.lastRemoved = {id: id, t: this.time};
  };
  Switcher.prototype.step = function (dt) {
    this.time += dt;
    if (!this.p.free) {
      var n = this.live().length - 1;
      if (this.p.to > n) this.p.to = Math.max(0, n);
      this.p.step(dt);
    }
    var view = this.view;
    this.cards.forEach(function (c) {
      if (c.removed) return;
      if (c.wait > 0) c.wait -= dt; else c.e.step(dt);
      c.y.step(dt);
      if (c.gone && c.y.x < -view.H * 1.05) c.removed = true;
    });
  };

  /** 按脚本重放：events = [{t, type:'down'|'move'|'up', x, y}]，从 0 秒跑到 tEnd，返回后台对象（视频里逐帧调用） */
  function simulate(n, view, opts, events, tEnd, fps, setup) {
    var s = new Switcher(n, view, opts); if (setup) setup(s);
    var dt = 1 / (fps || 60), k = 0, ev = (events || []).slice().sort(function (a, b) { return a.t - b.t; });
    for (var t = 0; t < tEnd - 1e-9; t += dt) {
      while (k < ev.length && ev[k].t <= t + 1e-9) {
        var e = ev[k++];
        if (e.type === 'down') s.down(e.x, e.y); else if (e.type === 'move') s.move(e.x, e.y, dt); else if (e.type === 'up') s.up(); else if (e.type === 'opts') s.setOpts(e.o);
      }
      s.step(Math.min(dt, tEnd - t));
    }
    return s;
  }
  /** 生成一段拖动：t0..t1 从 (x0,y0) 到 (x1,y1)，ease 可选，按 hz 采样（含 down / up） */
  function drag(t0, t1, x0, y0, x1, y1, ease, hz, noUp) {
    var out = [{t: t0, type: 'down', x: x0, y: y0}], n = Math.max(2, Math.round((t1 - t0) * (hz || 60)));
    for (var i = 1; i <= n; i++) {
      var u = i / n, e = ease ? ease(u) : u;
      out.push({t: t0 + (t1 - t0) * u, type: 'move', x: mix(x0, x1, e), y: mix(y0, y1, e)});
    }
    if (!noUp) out.push({t: t1 + 1e-4, type: 'up'});
    return out;
  }

  root.StackSwitcher = {DEFAULTS: DEFAULTS, layout: layout, posG: posG, gainDelta: gainDelta, Spring: Spring, springParams: springParams, Switcher: Switcher, simulate: simulate, drag: drag};
})(typeof window !== 'undefined' ? window : globalThis);
