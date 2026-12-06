/* GestureIsland — 跟手 + 倾斜 + 投影判定 + 弹簧接速度 + 灵动岛（画心人 · YeMotion）
   不依赖任何库，也不碰 DOM：只算数，渲染交给页面（见 index.html）。
   一次手势分三段：
   1) 跟手：手指往上推的距离 → 缩放比例；横向偏移 → 窗口位置。窗口一直贴着手指。
   2) 倾斜：每帧记手指速度，横向速度 → 绕竖轴旋转 rotateY，纵向速度 → 绕横轴旋转 rotateX（外层加 perspective）。
   3) 松手：投影 = 当前位置 + 速度 × 投影时间（苹果 project(velocity) 的思路），按投影点决定去哪：
        投影点在屏幕上方且往上够快 → 进灵动岛；投影点抬起不够或往下 → 取消，铺满屏幕；其余 → 回图标。
      目标定了以后，位置 / 宽 / 高 / 圆角各用一个弹簧飞过去，弹簧的初速度 = 松手那一刻窗口的速度。
   灵动岛：一个黑色圆角矩形，宽高圆角都用弹簧。idle 小胶囊 → live 正在播放 → card 播放卡片。 */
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
  function Spring(x) { this.x = x; this.v = 0; this.to = x; this.k = 160; this.c = 25; }
  Spring.prototype.set = function (to, duration, bounce) { var p = springParams(duration, bounce); this.to = to; this.k = p.k; this.c = p.c; return this; };
  Spring.prototype.snap = function (x) { this.x = x; this.to = x; this.v = 0; };
  Spring.prototype.step = function (dt) {
    var n = Math.max(1, Math.ceil(dt / (1 / 240))), h = dt / n;
    for (var i = 0; i < n; i++) { var a = -this.k * (this.x - this.to) - this.c * this.v; this.v += a * h; this.x += this.v * h; }
  };
  Spring.prototype.done = function (eps) { return Math.abs(this.x - this.to) < eps && Math.abs(this.v) < eps * 8; };

  var DEFAULTS = {
    tilt: 1,             // 倾斜强度（0 = 不倾斜）
    maxTilt: 24,         // 最大倾斜角（度）
    projection: 0.5,     // 投影时间（秒）：速度往前推算多远。苹果减速率 0.998/ms ≈ 0.5 s
    islandSpeed: 900,    // 进灵动岛需要的最小上甩速度（px/s）
    island: true,        // 有没有正在播放的内容（没有就不进岛）
    duration: 0.5,       // 弹簧时长（秒）
    bounce: 0.15,        // 弹簧弹性
    minScale: 0.3,       // 推到最高时窗口缩到多小
    handoff: true,       // 松手时把手指速度交给弹簧（false = 从 0 速度起步，对比用）
  };
  var ISL = {idle: [124, 36, 18], live: [196, 36, 18], card: [370, 178, 46]};

  /** W×H 屏幕，corner 屏幕圆角，icon = {x,y,w,h}（App 图标），islandTop 灵动岛顶边 */
  function Gesture(W, H, corner, icon, opts) {
    this.W = W; this.H = H; this.corner = corner; this.icon = icon; this.islandTop = 11;
    this.o = Object.assign({}, DEFAULTS, opts || {});
    this.cx = new Spring(W / 2); this.cy = new Spring(H / 2); this.w = new Spring(W); this.h = new Spring(H); this.r = new Spring(corner);
    this.rx = new Spring(0); this.ry = new Spring(0);
    this.iw = new Spring(ISL.idle[0]); this.ih = new Spring(ISL.idle[1]); this.ir = new Spring(ISL.idle[2]);
    this.state = 'app'; this.target = 'full'; this.islandMode = 'idle'; this.cardT = 0;
    this.finger = null; this.release = null; this.trail = []; this.time = 0;
  }
  Gesture.prototype.setOpts = function (o) { Object.assign(this.o, o); };
  Gesture.prototype.rect = function (name) {
    var I = this.icon, W = this.W;
    if (name === 'full') return {cx: W / 2, cy: this.H / 2, w: W, h: this.H, r: this.corner};
    if (name === 'icon') return {cx: I.x + I.w / 2, cy: I.y + I.h / 2, w: I.w, h: I.h, r: I.w * 0.235};
    var s = ISL[this.islandMode === 'card' ? 'card' : 'idle'];
    return {cx: W / 2, cy: this.islandTop + s[1] / 2, w: s[0], h: s[1], r: s[2]};
  };
  Gesture.prototype._fly = function (name, d) {
    var T = this.rect(name), o = this.o, b = o.bounce; d = d || o.duration;
    this.target = name; this.state = 'fly';
    this.cx.set(T.cx, d, b); this.cy.set(T.cy, d, b); this.w.set(T.w, d * 0.92, b); this.h.set(T.h, d, b); this.r.set(T.r, d, 0);
    this.rx.set(0, d * 1.2, 0.2); this.ry.set(0, d * 1.2, 0.2);
  };

  /* ---------- 手指 ---------- */
  Gesture.prototype.down = function (x, y) {
    if (this.state !== 'app' && !(this.state === 'fly' && this.target === 'full')) return false;
    this.state = 'drag'; this.release = null; this.trail = [[x, y, this.time]];
    // 从当前窗口状态开始跟手（中途抓住也不跳）
    var s = this.w.x / this.W;
    this.finger = {x0: x - (this.cx.x - this.W / 2), y0: y, sy0: y, s0: s, x: x, y: y, vx: 0, vy: 0};
    this.finger.y0 = y + (1 - s) / (1 - this.o.minScale) * this.H * 0.6; // 等效起点，让 s 连续
    return true;
  };
  Gesture.prototype.move = function (x, y, dt) {
    var F = this.finger; if (!F || this.state !== 'drag') return;
    dt = Math.max(1e-3, dt);
    var k = 1 - Math.exp(-dt / 0.035); // 速度做一点平滑（约 35ms）
    F.vx = mix(F.vx, (x - F.x) / dt, k); F.vy = mix(F.vy, (y - F.y) / dt, k);
    F.x = x; F.y = y; this.trail.push([x, y, this.time]); if (this.trail.length > 90) this.trail.shift();
    var o = this.o, W = this.W, H = this.H;
    var lift = F.y0 - y, p = clamp(lift / (H * 0.6), 0, 1);
    var s = lift >= 0 ? 1 - (1 - o.minScale) * p : 1;                     // 往上推 → 缩小
    var down = lift < 0 ? -lift : 0;
    var w = W * s, h = H * s;
    var cx = W / 2 + (x - F.x0) * mix(0.6, 1, p);                          // 横向跟手
    var cy = lift >= 0 ? y - (F.sy0 + (F.y0 - F.sy0) - H / 2) * s : H / 2 + down * 0.25; // 手指一直按在窗口同一位置
    var pairs = [[this.cx, cx], [this.cy, cy], [this.w, w], [this.h, h], [this.r, mix(this.corner, 34, p)]];
    for (var i = 0; i < pairs.length; i++) { var sp = pairs[i][0], nx = pairs[i][1]; sp.v = mix(sp.v, (nx - sp.x) / dt, k); sp.x = nx; sp.to = nx; }
    // 倾斜：速度 → 角度（再交给一个快弹簧去追，手一停就回正）
    var m = o.maxTilt * o.tilt;
    this.rx.set(clamp(F.vy / 1800, -1, 1) * m, 0.22, 0); this.ry.set(clamp(-F.vx / 1500, -1, 1) * m, 0.22, 0);
  };
  Gesture.prototype.up = function () {
    var F = this.finger; if (!F || this.state !== 'drag') return null;
    var o = this.o, H = this.H;
    var px = F.x + F.vx * o.projection, py = F.y + F.vy * o.projection;  // 投影点
    var lift = F.sy0 - py, dest;
    if (o.island && py < H * 0.2 && F.vy < -o.islandSpeed) dest = 'island';
    else if (lift < H * 0.18 || F.vy > 300) dest = 'full';
    else dest = 'icon';
    this.release = {x: F.x, y: F.y, vx: F.vx, vy: F.vy, px: px, py: py, dest: dest, t: this.time};
    this.finger = null;
    if (!o.handoff) [this.cx, this.cy, this.w, this.h, this.r].forEach(function (sp) { sp.v = 0; });
    this._fly(dest);
    return this.release;
  };
  /** 点灵动岛：live → 展开卡片；card → App 从岛里长出来 */
  Gesture.prototype.tapIsland = function () {
    if (this.islandMode === 'live') { this.islandMode = 'card'; return 'card'; }
    if (this.islandMode === 'card' && this.state === 'home') {
      var s = ISL.card; this.cx.snap(this.W / 2); this.cy.snap(this.islandTop + s[1] / 2); this.w.snap(s[0]); this.h.snap(s[1]); this.r.snap(s[2]);
      this.islandMode = 'idle'; this.from = 'island'; this._fly('full', this.o.duration * 1.05); return 'open';
    }
    return null;
  };
  /** 点图标：从图标打开 */
  Gesture.prototype.tapIcon = function () {
    if (this.state !== 'home') return;
    var T = this.rect('icon'); this.cx.snap(T.cx); this.cy.snap(T.cy); this.w.snap(T.w); this.h.snap(T.h); this.r.snap(T.r);
    this.from = 'icon'; this._fly('full');
  };

  Gesture.prototype.step = function (dt) {
    this.time += dt;
    if (this.state === 'fly') {
      this.cx.step(dt); this.cy.step(dt); this.w.step(dt); this.h.step(dt); this.r.step(dt);
      if (this.target === 'island' && this.islandMode !== 'live' && this.h.x < 90) { this.islandMode = 'live'; this.iw.v += 900; this.ih.v += 160; } // 被岛吞进去：鼓一下
      if (this.cx.done(0.6) && this.cy.done(0.6) && this.w.done(0.6) && this.h.done(0.6)) {
        this.state = this.target === 'full' ? 'app' : 'home'; this.from = null;
      }
    }
    this.rx.step(dt); this.ry.step(dt);
    var s = ISL[this.islandMode], d = this.islandMode === 'card' ? 0.5 : 0.42, b = this.islandMode === 'idle' ? 0.1 : 0.28;
    this.iw.set(s[0], d, b); this.ih.set(s[1], d, b); this.ir.set(s[2], d, 0);
    this.iw.step(dt); this.ih.step(dt); this.ir.step(dt);
    this.cardT = clamp(this.cardT + (this.islandMode === 'card' ? dt : -dt) / 0.35, 0, 1);
  };

  /** 要画的东西 */
  Gesture.prototype.visual = function () {
    var W = this.W, H = this.H, I = this.icon;
    var w = Math.max(1, this.w.x), h = Math.max(1, this.h.x);
    var p = clamp((Math.sqrt(w * h) - I.w) / (Math.sqrt(W * H) - I.w), 0, 1);   // 窗口大小 0..1
    var shown = this.state !== 'home';
    var toIsland = this.target === 'island' || this.from === 'island';
    var winA = toIsland ? clamp((h - 40) / 120, 0, 1) : 1;                       // 靠近岛时淡出（被吞）
    var iconA = toIsland ? 0 : 1 - clamp((p - 0.02) / 0.25, 0, 1);              // 回图标时，图标从窗口里浮出来
    var ihh = this.ih.x, iww = this.iw.x;
    return {
      shown: shown, x: this.cx.x - w / 2, y: this.cy.x - h / 2, w: w, h: h, r: Math.min(this.r.x, w / 2, h / 2), p: p,
      rx: this.rx.x, ry: this.ry.x, alpha: winA, contentAlpha: toIsland ? 1 : clamp((p - 0.06) / 0.25, 0, 1), iconAlpha: iconA,
      wallBlur: 16 * p * (shown ? 1 : 0), wallDim: 0.25 * p * (shown ? 1 : 0), wallScale: 1 - 0.06 * p * (shown ? 1 : 0),
      island: {x: W / 2 - iww / 2, y: this.islandTop, w: iww, h: ihh, r: Math.min(this.ir.x, ihh / 2), mode: this.islandMode, live: this.islandMode !== 'idle' ? 1 : 0, card: this.cardT},
      finger: this.finger ? {x: this.finger.x, y: this.finger.y, vx: this.finger.vx, vy: this.finger.vy} : null,
      release: this.release, trail: this.trail, state: this.state, target: this.target,
      speed: Math.hypot(this.cx.v, this.cy.v),
    };
  };

  /* ---------- 视频 / 演示用：按脚本回放手势 ----------
     script: [{t, type:'drag', dur, from:[x,y], to:[x,y], ease:'flick'|'slow'|'cancel'}, {t, type:'tapIsland'}, {t, type:'tapIcon'}, {t, type:'reset'}] */
  function pathAt(e, u) {
    if (e.pts) {                                                   // 多点路径：[[u, x, y], ...]，段内 smoothstep
      var P = e.pts, i = 1;
      while (i < P.length - 1 && u > P[i][0]) i++;
      var A = P[i - 1], B = P[i], s = clamp((u - A[0]) / Math.max(1e-6, B[0] - A[0]), 0, 1);
      var m = B[3] === 'in' ? s * s * s : B[3] === 'lin' ? s : s * s * (3 - 2 * s);
      return [mix(A[1], B[1], m), mix(A[2], B[2], m)];
    }
    var a = e.from, b = e.to, k;
    if (e.ease === 'flick') k = u * u * u;                         // 越来越快 → 松手速度大
    else if (e.ease === 'slow') k = 1 - Math.pow(1 - u, 3);       // 越来越慢 → 松手几乎没速度
    else if (e.ease === 'cancel') k = Math.sin(Math.PI * u) * 1.0; // 推上去再拉回来（往下松手）
    else k = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
    if (e.ease === 'cancel') { var c = e.via || b; return [mix(a[0], c[0], k) + (b[0] - a[0]) * u, mix(a[1], c[1], k) + Math.max(0, u - 0.6) * 60]; }
    var bend = e.bend || 0;
    return [mix(a[0], b[0], k) + bend * Math.sin(Math.PI * k), mix(a[1], b[1], k)];
  }
  function replay(W, H, corner, icon, script, t, opts, fps, start) {
    var g = new Gesture(W, H, corner, icon, opts), dt = 1 / (fps || 60), now = 0, k = 0, cur = null;
    if (start === 'home') { var T = g.rect('icon'); g.cx.snap(T.cx); g.cy.snap(T.cy); g.w.snap(T.w); g.h.snap(T.h); g.r.snap(T.r); g.state = 'home'; g.target = 'icon'; }
    if (start === 'live') { start = 'home'; T = g.rect('island'); g.cx.snap(T.cx); g.cy.snap(T.cy); g.w.snap(T.w); g.h.snap(T.h); g.state = 'home'; g.target = 'island'; g.islandMode = 'live'; g.iw.snap(ISL.live[0]); }
    var ev = script.slice().sort(function (a, b) { return a.t - b.t; });
    while (now <= t + 1e-9) {
      while (k < ev.length && ev[k].t <= now + 1e-9) {
        var e = ev[k++];
        if (e.type === 'drag') { var p0 = pathAt(e, 0); if (g.down(p0[0], p0[1])) cur = e; }
        else if (e.type === 'tapIsland') g.tapIsland();
        else if (e.type === 'tapIcon') g.tapIcon();
        else if (e.type === 'reset') { g = new Gesture(W, H, corner, icon, opts); g.time = now; cur = null; }
      }
      var h = Math.min(dt, t - now); if (h <= 1e-9 && now > 0) break;
      h = Math.max(h, 1e-4);
      if (cur) {
        var u = clamp((now + h - cur.t) / cur.dur, 0, 1), q = pathAt(cur, u);
        g.move(q[0], q[1], h);
        if (u >= 1) { g.up(); cur = null; }
      }
      g.step(h); now += h;
      if (now > t) break;
    }
    return g;
  }

  root.GestureIsland = {Gesture: Gesture, Spring: Spring, springParams: springParams, replay: replay, pathAt: pathAt, DEFAULTS: DEFAULTS, ISLAND: ISL};
})(typeof window !== 'undefined' ? window : globalThis);
