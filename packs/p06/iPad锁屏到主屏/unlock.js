/*
 * IPadUnlock — 锁屏 → 主屏 → 控制中心 动画引擎（无依赖）
 * 画心人（simot0etf） · MIT
 *
 * 核心思路：一个手势只产生一个进度值 p（0..1），所有层都从 p 里各取所需。
 *   - 跟手：p = 手指上推距离 / 屏幕高度
 *   - 松手：推过阈值 或 甩得够快 → 去 1，否则回 0；用弹簧接着手指离开时的速度走
 *   - 锁屏层：整层 y = -p·H；大时钟 y = -p·H·parallax（比手指慢 → 视差）
 *   - 图标：起点 = 格子位置沿“离屏幕中心的方向”再往外推一段 + 放大；按距离给延迟
 *   - 控制中心：同一套，q = 下拉距离 / 面板高度；背景按 q 模糊压暗；控件按行错开弹出
 */
(function (root) {
  'use strict';
  var DEFAULTS = {
    parallax: 0.6,     // 大时钟跟手系数（<1 走得比手指慢）
    spread: 0.35,      // 图标起点往外推的距离（相对屏幕对角线的一半）
    scaleFrom: 1.3,    // 图标起始放大倍数
    delay: 0.3,        // 外圈最晚延迟（进度单位）
    threshold: 1 / 3,  // 位置阈值
    flick: 1.0,        // 速度阈值（屏/秒）
    duration: 0.5,     // 弹簧时长（秒）
    bounce: 0.12,      // 弹簧弹性 0..1
    ccStagger: 0.07,   // 控制中心每一行的错开（进度单位）
    ccBounce: 0.32,    // 控件弹出的回弹
    blur: 24,          // 背景最大模糊 px
    dim: 0.32          // 背景最大压暗
  };
  function assign(a, b) { var o = {}, k; for (k in a) o[k] = a[k]; if (b) for (k in b) if (b[k] !== undefined) o[k] = b[k]; return o; }
  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function mix(a, b, t) { return a + (b - a) * t; }
  function easeOut(t) { t = clamp01(t); return 1 - Math.pow(1 - t, 3); }
  /** 带回弹的 0..1（back-out），b = 回弹量 */
  function backOut(t, b) { t = clamp01(t); var s = 1.70158 * b * 2.2; t -= 1; return t * t * ((s + 1) * t + s) + 1; }
  /** 时长 + 弹性 → 刚度 k、阻尼 c（与 SwiftUI 的 spring(duration:bounce:) 同一套换算） */
  function springKC(d, b) { var w = 2 * Math.PI / d; return { k: w * w, c: 4 * Math.PI * (1 - b) / d }; }

  /** 一维弹簧：三行代码 —— 算拉力，更新速度，更新位置 */
  function Spring(x) { this.x = x || 0; this.v = 0; this.target = this.x; }
  Spring.prototype.step = function (dt, o) {
    var kc = springKC(o.duration, o.bounce);
    var a = -kc.k * (this.x - this.target) - kc.c * this.v;
    this.v += a * dt; this.x += this.v * dt;
  };

  /** 松手决策：位置 或 速度（v 为进度/秒，正 = 朝打开方向） */
  function decide(p, v, o) {
    if (v > o.flick) return 1;
    if (v < -o.flick) return 0;
    return p > o.threshold ? 1 : 0;
  }
  /** 拖拽时超出 0..1 的部分加阻尼（橡皮筋） */
  function rubber(x) { if (x > 1) return 1 + (x - 1) * 0.25; if (x < 0) return x * 0.25; return x; }

  /**
   * 一个通道（解锁 或 控制中心）：
   *   down() 手指按下；move(p) 手指位置换算成的进度；up() 松手；to(t) 直接设目标（例如锁屏键）
   *   step(dt) 每帧调用
   */
  function Channel(o) { this.o = o; this.s = new Spring(0); this.finger = null; this.held = false; this.fv = 0; this.lastF = 0; }
  Channel.prototype.down = function () { this.held = true; this.fv = 0; this.finger = this.s.x; this.lastF = this.s.x; };
  Channel.prototype.move = function (p) { this.finger = p; };
  Channel.prototype.up = function () {
    if (!this.held) return;
    this.held = false; this.s.v = this.fv; this.s.target = decide(this.s.x, this.fv, this.o);
  };
  Channel.prototype.to = function (t) { this.held = false; this.s.target = t; };
  Channel.prototype.step = function (dt) {
    if (this.held) {
      var x = rubber(this.finger), v = (x - this.lastF) / dt;
      this.fv = mix(this.fv, v, 0.5); this.lastF = x; this.s.x = x; this.s.v = this.fv;
    } else this.s.step(dt, this.o);
  };
  Object.defineProperty(Channel.prototype, 'p', { get: function () { return this.s.x; } });

  /* ---------- 由进度算各层 ---------- */
  /** 锁屏层：整层上移；大时钟慢一点（视差）；整层淡出 */
  function lockLayer(p, H, o) {
    return { y: -p * H, clockY: -p * H * o.parallax - (-p * H), opacity: clamp01(1 - p * 1.25), hint: clamp01(1 - p * 4) };
  }
  /** 主屏图标：ic = {x,y,w,h}（格子位置），cx,cy 屏幕中心，R = 半对角线 */
  function iconPose(ic, p, cx, cy, R, o) {
    var mx = ic.x + ic.w / 2, my = ic.y + ic.h / 2;
    var dx = mx - cx, dy = my - cy, d = Math.sqrt(dx * dx + dy * dy) || 1;
    var n = Math.min(1, d / R);                       // 0 = 中心，1 = 最外圈
    var dl = o.delay * n;                              // 外圈晚一拍
    var t = clamp01((p - dl) / Math.max(0.05, 1 - dl));
    var e = easeOut(t);
    var push = o.spread * R * (0.35 + 0.65 * n);       // 沿方向往外推
    return { dx: (dx / d) * push * (1 - e), dy: (dy / d) * push * (1 - e), scale: mix(o.scaleFrom, 1, e), opacity: clamp01(t * 1.6), n: n, delay: dl, t: t };
  }
  function dockPose(p, h) { var e = easeOut(clamp01((p - 0.15) / 0.85)); return { dy: (1 - e) * h * 1.6, opacity: clamp01(p * 2) }; }
  /** 控制中心：q 进度；背景模糊/压暗；第 row 行的控件弹出量 */
  function ccBackdrop(q, o) { var e = clamp01(q); return { blur: o.blur * e, dim: o.dim * e, scale: 1 - 0.03 * e }; }
  function ccItem(q, row, o) {
    var t0 = row * o.ccStagger, t = clamp01((q - t0) / Math.max(0.1, 1 - t0));
    return { scale: mix(0.55, 1, backOut(t, o.ccBounce)), opacity: clamp01(t * 2.2), t: t };
  }

  /** 确定性回放（视频 / 自动演示用）：keys = [[时间秒, 通道'u'|'c', 动作'down'|'move'|'up'|'to'|'set', 值]] */
  function replay(keys, t, opts, hz) {
    var o = assign(DEFAULTS, opts), dt = 1 / (hz || 120);
    var ch = { u: new Channel(o), c: new Channel(o) };
    var ks = keys.slice().sort(function (a, b) { return a[0] - b[0]; });
    // move 之间手指线性插值
    var i = 0, now = 0, mv = { u: null, c: null };
    function fingerAt(c, time) {
      var m = mv[c]; if (!m) return null;
      if (time >= m.t1) return m.p1;
      return mix(m.p0, m.p1, (time - m.t0) / (m.t1 - m.t0));
    }
    while (now < t - 1e-9) {
      while (i < ks.length && ks[i][0] <= now + 1e-9) {
        var k = ks[i], c = ch[k[1]];
        if (k[2] === 'down') { c.down(); mv[k[1]] = null; }
        else if (k[2] === 'move') { var cur = fingerAt(k[1], now); mv[k[1]] = { t0: now, p0: cur == null ? c.p : cur, t1: k[3][1], p1: k[3][0] }; }
        else if (k[2] === 'up') { c.up(); mv[k[1]] = null; }
        else if (k[2] === 'to') c.to(k[3]);
        else if (k[2] === 'set') { c.held = false; c.s.x = c.s.target = k[3]; c.s.v = 0; }
        i++;
      }
      var h = Math.min(dt, t - now);
      ['u', 'c'].forEach(function (n) { var f = fingerAt(n, now + h); if (f != null && ch[n].held) ch[n].move(f); ch[n].step(h); });
      now += h;
    }
    return { p: ch.u.p, q: ch.c.p, vp: ch.u.s.v, vq: ch.c.s.v, heldU: ch.u.held, heldC: ch.c.held, fingerU: ch.u.finger, fingerC: ch.c.finger, opts: o };
  }

  root.IPadUnlock = { DEFAULTS: DEFAULTS, Spring: Spring, Channel: Channel, springKC: springKC, decide: decide, rubber: rubber,
    lockLayer: lockLayer, iconPose: iconPose, dockPose: dockPose, ccBackdrop: ccBackdrop, ccItem: ccItem, replay: replay,
    clamp01: clamp01, mix: mix, easeOut: easeOut, backOut: backOut, assign: assign };
})(typeof window !== 'undefined' ? window : globalThis);
