/* IOSMorph — App 打开 / 关闭的弹簧形变引擎（画心人 · YeMotion）
   不依赖任何库，也不碰 DOM：只算数。渲染交给你自己的页面（见 index.html）。
   核心：
   1) Spring：用「时长 duration + 弹性 bounce」两个数描述一个弹簧（和 SwiftUI .spring(duration:bounce:) 同一种换算）。
   2) 宽、高、中心 x、中心 y 各用一个弹簧；关闭时宽度的弹簧更快 → 中途变成竖长胶囊。
   3) 随时打断：换目标时只改 to，不清速度，弹簧带着当前速度直接掉头。
   4) 倾斜：窗口在飞的时候整块旋转（平面旋转，不是 3D 透视）。图标在屏幕左边就顺时针歪，在右边就逆时针歪；
      角度 = 最大角度 × 离屏幕中心多远 × 现在飞得多快，再交给一个慢一点的弹簧，所以落地时还歪着，随后回正。
   5) 对比用的 Tween：旧的贝塞尔缓动，固定时长，换目标时从 0 速度重新起步（也没有倾斜）。 */
(function (root) {
  'use strict';
  var TAU = Math.PI * 2;
  var clamp = function (x, a, b) { return Math.max(a, Math.min(b, x)); };
  var mix = function (a, b, t) { return a + (b - a) * t; };

  /** duration(秒) + bounce(-1..1) → 刚度 k、阻尼 c（质量 = 1） */
  function springParams(duration, bounce) {
    var d = Math.max(0.05, duration), k = Math.pow(TAU / d, 2);
    var c = bounce >= 0 ? (2 * TAU * (1 - bounce)) / d : (2 * TAU) / (d * (1 + bounce));
    return {k: k, c: c};
  }

  function Spring(x) { this.x = x; this.v = 0; this.to = x; this.k = 160; this.c = 25; }
  Spring.prototype.set = function (to, duration, bounce) { var p = springParams(duration, bounce); this.to = to; this.k = p.k; this.c = p.c; };
  Spring.prototype.step = function (dt) {
    // 半隐式欧拉：先用拉力和阻力更新速度，再用速度更新位置（每帧拆成小步，数值稳定）
    var n = Math.max(1, Math.ceil(dt / (1 / 240))), h = dt / n;
    for (var i = 0; i < n; i++) {
      var a = -this.k * (this.x - this.to) - this.c * this.v;
      this.v += a * h;
      this.x += this.v * h;
    }
  };

  /** 旧式贝塞尔：cubic-bezier(0.25, 0.1, 0.25, 1)，固定时长 */
  function bez(t) {
    var x1 = 0.25, y1 = 0.1, x2 = 0.25, y2 = 1, u = t;
    for (var i = 0; i < 8; i++) {
      var xu = 3 * (1 - u) * (1 - u) * u * x1 + 3 * (1 - u) * u * u * x2 + u * u * u - t;
      var dx = 3 * (1 - u) * (1 - u) * x1 + 6 * (1 - u) * u * (x2 - x1) + 3 * u * u * (1 - x2);
      if (Math.abs(xu) < 1e-5 || dx === 0) break;
      u = clamp(u - xu / dx, 0, 1);
    }
    return 3 * (1 - u) * (1 - u) * u * y1 + 3 * (1 - u) * u * u * y2 + u * u * u;
  }
  function Tween(x) { this.x = x; this.v = 0; this.from = x; this.to = x; this.t = 1; this.d = 0.4; }
  Tween.prototype.set = function (to, duration) { this.from = this.x; this.to = to; this.t = 0; this.d = duration; };
  Tween.prototype.step = function (dt) {
    var x0 = this.x;
    this.t = Math.min(1, this.t + dt / this.d);
    this.x = mix(this.from, this.to, bez(this.t));
    this.v = dt > 0 ? (this.x - x0) / dt : 0;
  };

  var DEFAULTS = {
    mode: 'spring',     // 'spring' | 'bezier'
    duration: 0.5,      // 弹簧时长（秒）
    bounce: 0.12,       // 弹性
    stretch: 0.45,      // 宽高差速：关闭时宽度弹簧快多少（0 = 等比缩放）
    glass: 1,           // 玻璃模糊强度
    tilt: 18,           // 最大倾斜角度（度）；0 = 不倾斜
    wall: 1,            // 背景桌面缩放 / 压暗 / 模糊强度
    bezierDuration: 0.45,
  };

  /** 一部手机：W×H 屏幕，corner 屏幕圆角；icon = {x, y, w, h} 当前要打开的图标 */
  function Morph(W, H, corner, opts) {
    this.W = W; this.H = H; this.corner = corner;
    this.o = Object.assign({}, DEFAULTS, opts || {});
    this.open = false; this.icon = {x: W / 2 - 30, y: H / 2 - 30, w: 60, h: 60};
    this._make();
  }
  Morph.prototype._make = function () {
    var I = this.icon, C = this.o.mode === 'bezier' ? Tween : Spring;
    this.cx = new C(I.x + I.w / 2); this.cy = new C(I.y + I.h / 2); this.w = new C(I.w); this.h = new C(I.h);
    this.rot = new Spring(0);
  };
  Morph.prototype.setOpts = function (o) {
    var m = this.o.mode; Object.assign(this.o, o);
    if (o.mode && o.mode !== m) { var s = this.vars(); this._make(); this._copy(s); }
  };
  Morph.prototype._copy = function (s) { if (!this.rot) this.rot = new Spring(0); this.cx.x = s.cx; this.cy.x = s.cy; this.w.x = s.w; this.h.x = s.h; this.cx.to = s.cx; this.cy.to = s.cy; this.w.to = s.w; this.h.to = s.h; };
  Morph.prototype.vars = function () { return {cx: this.cx.x, cy: this.cy.x, w: this.w.x, h: this.h.x}; };

  /** 打开 / 关闭（中途调用就是打断） */
  Morph.prototype.toggle = function (open, icon) {
    if (icon && !this.open && !open) icon = null;
    if (icon) { this.icon = icon; if (!this.open && this.h.x <= icon.h + 0.5 && Math.abs(this.w.v) < 1e-3) this._copy({cx: icon.x + icon.w / 2, cy: icon.y + icon.h / 2, w: icon.w, h: icon.h}); }
    this.open = open;
    var I = this.icon, o = this.o, d = o.duration, b = o.bounce;
    var T = open ? {cx: this.W / 2, cy: this.H / 2, w: this.W, h: this.H} : {cx: I.x + I.w / 2, cy: I.y + I.h / 2, w: I.w, h: I.h};
    if (o.mode === 'bezier') {
      var bd = o.bezierDuration;
      this.cx.set(T.cx, bd); this.cy.set(T.cy, bd); this.w.set(T.w, bd); this.h.set(T.h, bd);
      return;
    }
    var fast = open ? 1 : 1 - 0.55 * o.stretch;   // 关闭：宽度先收
    var slow = open ? 1 : 1 + 0.25 * o.stretch;   // 关闭：高度后收
    this.cx.set(T.cx, d * fast, b); this.w.set(T.w, d * fast, b);
    this.cy.set(T.cy, d * slow, b); this.h.set(T.h, d * slow, b);
  };
  Morph.prototype.step = function (dt) {
    this.cx.step(dt); this.cy.step(dt); this.w.step(dt); this.h.step(dt);
    // 倾斜：目标角度跟着「偏离中心的方向 × 飞行速度」，角度本身用一个更慢、带点弹性的弹簧去追
    var I = this.icon, side = clamp((this.W / 2 - (I.x + I.w / 2)) / (this.W / 2), -1, 1);
    var speed = clamp(Math.abs(this.h.v) / (this.H * 2.5), 0, 1);
    var target = this.o.mode === 'bezier' ? 0 : this.o.tilt * side * speed;
    this.rot.set(target, this.o.duration * 1.1, 0.25);
    this.rot.step(dt);
  };

  /** 当前要画的东西：窗口矩形 + 圆角 + 玻璃 / 图标 / 背景三层的参数 */
  Morph.prototype.visual = function () {
    var I = this.icon, o = this.o, W = this.W, H = this.H;
    var w = Math.max(1, this.w.x), h = Math.max(1, this.h.x);
    var p = clamp((Math.sqrt(w * h) - I.w) / (Math.sqrt(W * H) - I.w), 0, 1); // 展开程度 0..1
    var iconR = Math.min(w, h) * 0.235;
    var r = Math.min(w / 2, h / 2, mix(iconR, this.corner, p));
    var cA = clamp((p - 0.08) / 0.3, 0, 1);              // App 内容不透明度
    var iA = 1 - clamp((p - 0.02) / 0.3, 0, 1);          // 图标不透明度
    var moving = clamp((Math.abs(this.w.v) + Math.abs(this.h.v)) / (W * 2.2), 0, 1);
    return {
      x: this.cx.x - w / 2, y: this.cy.x - h / 2, w: w, h: h, r: r, p: p, rot: this.rot.x,
      contentAlpha: cA, contentBlur: o.glass * (1 - p) * 16 * (this.open ? 0.4 : 1),
      iconAlpha: iA, iconBlur: o.glass * p * 10,
      glassAlpha: o.glass * clamp(Math.max(1 - p, moving) * 0.9, 0, 0.75), // 半透明磨砂层
      rim: o.glass * clamp(1 - p * 1.15, 0, 1),                          // 边缘高光
      wallScale: 1 - 0.07 * o.wall * p, wallBlur: 14 * o.wall * p, wallDim: 0.28 * o.wall * p,
      aspect: h / w,
    };
  };

  /** 视频里用的确定性回放：keys = [[时间秒, open(0/1), iconIndex], ...]，从 0 积分到 t */
  function replay(W, H, corner, icons, keys, t, opts, fps) {
    var m = new Morph(W, H, corner, opts), dt = 1 / (fps || 60), k = 0, now = 0;
    m.icon = icons[keys.length ? keys[0][2] : 0]; m._make();
    while (now <= t + 1e-9) {
      while (k < keys.length && keys[k][0] <= now + 1e-9) { m.toggle(!!keys[k][1], icons[keys[k][2]]); k++; }
      if (now + dt > t + 1e-9) { m.step(t - now); break; }
      m.step(dt); now += dt;
    }
    return m;
  }

  root.IOSMorph = {Morph: Morph, Spring: Spring, Tween: Tween, springParams: springParams, bez: bez, replay: replay, DEFAULTS: DEFAULTS};
})(typeof window !== 'undefined' ? window : globalThis);
