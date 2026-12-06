// 液态玻璃胶囊 · 核心（WebGL）。作者：画心人（simot0etf）· MIT
// 思路：形状（SDF）→ 高度图（平顶 + 圆弧倒角）→ 法线 → 折射定律算位移（RGB 三个折射率 = 色散）
//      → 法线算高光 / 菲涅尔 → 桌面上画影子和焦散。一个片元着色器全部算完。
(function (root) {
  'use strict';
  const VS = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
  const FS = `precision highp float;
uniform sampler2D uBg;
uniform vec2 uView;     // 画面尺寸（CSS 像素）
uniform float uDpr;
uniform vec4 uPill;     // 中心 x y，宽，高
uniform vec4 uShape;    // 圆角(0..1)，腰身(0..0.4)，果冻横向缩放，果冻纵向缩放
uniform vec4 uOpt;      // 倒角宽(占半高 0..1)，厚度(px)，折射率，色散
uniform vec4 uLay;      // 折射强度，高光，菲涅尔，边缘暗线
uniform vec4 uFloor;    // 影子，焦散，光的方向(弧度)，光的仰角
uniform vec4 uMisc;     // 放大倍数，模糊(px)，白雾，整体透明度
uniform vec4 uVis;      // 可视化：高度图，法线图，位移贴图，网格线

vec2 HS;  // 当前半宽半高（含果冻）
float sdShape(vec2 p){
  vec2 hs = HS; float r = uShape.x * min(hs.x, hs.y);
  vec2 q = abs(p) - hs + r;
  float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r;
  float u = clamp(p.x / hs.x, -1., 1.);
  return d + uShape.y * hs.y * (1. - u * u) * (1. - u * u);   // 腰身：长边中间往里收
}
vec3 bgTex(vec2 p){ return texture2D(uBg, clamp(p / uView, 0., 1.)).rgb; }
vec3 lightDir(){ return normalize(vec3(cos(uFloor.z), sin(uFloor.z), uFloor.w)); }

// 桌面：背景 + 影子 + 焦散（玻璃折射取色也从这里取，所以透过玻璃能看到焦散）
vec3 floorC(vec2 p){
  vec3 c = bgTex(p);
  vec3 L = lightDir(); vec2 sd = -normalize(L.xy);       // 影子落在背光一侧
  float hy = HS.y;
  float ds = sdShape(p - uPill.xy - sd * hy * .32);
  float under = .2 + .8 * smoothstep(-hy * .35, hy * .05, sdShape(p - uPill.xy));   // 玻璃透光：正下方的影子很淡
  c *= 1. - uFloor.x * .2 * under * (1. - smoothstep(-hy * .55, hy * .85, ds));
  c *= 1. - uFloor.x * .14 * under * (1. - smoothstep(-2., hy * .16, ds + hy * .02));   // 贴地的接触阴影
  if (uFloor.y > .001) {
    vec2 rel = p - uPill.xy - sd * hy * .55;
    float dc = sdShape(rel / .84) * .84;
    float ring = exp(-pow((dc + hy * .1) / (hy * .11), 2.));
    float core = 1. - smoothstep(-hy * .5, 0., dc);
    vec2 v = p - uPill.xy; float side = smoothstep(.05, .85, dot(v / (length(v) + 1e-3), sd));
    float a = atan(rel.y, rel.x);
    vec3 hue = .5 + .5 * cos(6.2832 * (a / 6.2832 * 1.6 + vec3(0., .33, .67)));
    c += uFloor.y * side * (ring * .34 + core * .08) * mix(vec3(1.), hue, .35);
  }
  return c;
}
vec3 floorB(vec2 p, float b){
  if (b < .5) return floorC(p);
  vec3 s = floorC(p) * 2.;
  for (int i = 0; i < 8; i++) { float a = float(i) * .7854; s += floorC(p + vec2(cos(a), sin(a)) * b) + floorC(p + vec2(cos(a + .39), sin(a + .39)) * b * .5); }
  return s / 18.;
}

void main(){
  vec2 p = vec2(gl_FragCoord.x, uView.y * uDpr - gl_FragCoord.y) / uDpr;
  HS = uPill.zw * .5 * uShape.zw;
  vec3 col = floorC(p);
  if (uVis.w > .001) {   // 背景网格（看折射用）
    vec2 g = abs(fract(p / 40.) - .5) * 40.;
    col = mix(col, vec3(.55, .58, .62), uVis.w * .55 * (1. - smoothstep(.4, 1.3, min(g.x, g.y))));
  }
  vec2 rp = p - uPill.xy;
  float d = sdShape(rp);
  if (d < 1. && uMisc.w > .001) {
    vec2 e = vec2(.5, 0.);
    vec2 g = normalize(vec2(sdShape(rp + e.xy) - sdShape(rp - e.xy), sdShape(rp + e.yx) - sdShape(rp - e.yx)) + 1e-6);
    float B = max(2., uOpt.x * min(HS.x, HS.y)), T = uOpt.y;
    float t = max(-d, 0.);
    float x = clamp(1. - t / B, 0., 1.);                  // 0 = 平台，1 = 最外沿
    float hn = sqrt(max(1. - x * x, 0.));                 // 高度：圆弧倒角，中间是平的
    vec3 N = normalize(vec3(g * T * x, B * hn + 1e-4));   // 法线（剖面是椭圆弧）
    // 折射：竖直往下看，光进玻璃按折射定律偏折，走到桌面的距离 = 高度 / cos
    vec3 I = vec3(0., 0., -1.);
    float H = T * hn;
    vec2 q = uPill.xy + rp / uMisc.x;                     // 放大（透镜）
    vec3 Rg = refract(I, N, 1. / uOpt.z);
    vec3 Rr = refract(I, N, 1. / max(1.01, uOpt.z - uOpt.w));
    vec3 Rb = refract(I, N, 1. / (uOpt.z + uOpt.w));
    float k = uLay.x * (H + T * .6);
    vec2 og = Rg.xy / max(-Rg.z, .45) * k, orr = Rr.xy / max(-Rr.z, .45) * k, ob = Rb.xy / max(-Rb.z, .45) * k;
    vec3 gcol = vec3(floorB(q + orr, uMisc.y).r, floorB(q + og, uMisc.y).g, floorB(q + ob, uMisc.y).b);
    gcol = mix(gcol * vec3(.985, .99, .996) + .012, vec3(.96, .965, .97), uMisc.z);
    // 高光：法线越朝着光越亮，取高次方收成细线；对侧一条弱的内反射
    vec3 L = lightDir(); vec3 Hh = normalize(L + vec3(0., 0., 1.));
    vec3 H2 = normalize(vec3(-L.xy, L.z) + vec3(0., 0., 1.));
    float s1 = pow(max(dot(N, Hh), 0.), 70.) * 1.5, s2 = pow(max(dot(N, H2), 0.), 36.) * .5;
    float fr = pow(1. - N.z, 3.);
    gcol = mix(gcol, vec3(.985, .99, 1.), clamp(fr * uLay.z * .55, 0., 1.));
    gcol += uLay.y * (s1 + s2);
    float edge = 1. - smoothstep(.0, 2.2, t);
    gcol = mix(gcol, gcol * .62, uLay.w * edge);
    // 可视化
    float mo = length(vec2(T)) * uLay.x * .9 + 1.;
    gcol = mix(gcol, vec3(hn), uVis.x);
    gcol = mix(gcol, N * .5 + .5, uVis.y);
    gcol = mix(gcol, vec3(clamp(.5 + og / (2. * mo), 0., 1.), .5), uVis.z);
    col = mix(col, gcol, clamp(.5 - d, 0., 1.) * uMisc.w);
  }
  gl_FragColor = vec4(col, 1.);
}`;

  const DEF = {
    cx: 0, cy: 0, w: 520, h: 210,
    corner: 1, waist: 0.12, sx: 1, sy: 1,
    bevel: 0.62, thick: 46, ior: 1.5, disp: 0.045,
    refr: 2.2, spec: 1, fresnel: 1, edge: 0.6,
    shadow: 1, caustic: 1, light: -2.25, elev: 0.75,
    mag: 1, blur: 0, white: 0, alpha: 1,
    vHeight: 0, vNormal: 0, vDisp: 0, vGrid: 0,
  };

  /* ───────── 背景贴图 ───────── */
  function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  /** mode: plain（白色桌面）| text（文字）| grid（网格）| wall（浅色壁纸）；title / lines 可自定义 */
  function makeBg(vw, vh, dpr, o) {
    o = o || {};
    const cv = document.createElement('canvas'); cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr);
    const c = cv.getContext('2d'); c.scale(dpr, dpr);
    const font = o.font || "'PingFang SC','Microsoft YaHei',sans-serif";
    const mode = o.mode || 'plain';
    const g = c.createRadialGradient(vw * .45, vh * .38, 10, vw * .5, vh * .5, Math.max(vw, vh) * .75);
    g.addColorStop(0, o.base0 || '#F7F8FA'); g.addColorStop(1, o.base1 || '#E3E6EB');
    c.fillStyle = g; c.fillRect(0, 0, vw, vh);
    if (mode === 'wall') {
      const blobs = [['#CFE6DC', .18, .3, .42], ['#F1E2C2', .78, .22, .36], ['#DCE1E8', .62, .78, .48], ['#E9D3B9', .12, .86, .3], ['#C9E0E4', .9, .62, .26]];
      c.save(); c.filter = 'blur(' + Math.round(vw * .03) + 'px)';
      for (const [col, x, y, r] of blobs) { c.fillStyle = col; rr(c, vw * x - vw * r * .6, vh * y - vh * r * .5, vw * r * 1.2, vh * r, vh * r * .5); c.fill(); }
      c.restore();
      c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = Math.max(2, vw * .004);
      for (let i = 0; i < 4; i++) { c.beginPath(); for (let x = -20; x <= vw + 20; x += 20) { const y = vh * (.25 + i * .18) + Math.sin(x / vw * 6 + i) * vh * .05; x < 0 ? c.moveTo(x, y) : c.lineTo(x, y); } c.stroke(); }
    }
    if (mode === 'grid') {
      c.strokeStyle = 'rgba(70,76,88,.28)'; c.lineWidth = 1.2;
      const s = o.cell || 36;
      for (let x = (vw / 2) % s; x < vw; x += s) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, vh); c.stroke(); }
      for (let y = (vh / 2) % s; y < vh; y += s) { c.beginPath(); c.moveTo(0, y); c.lineTo(vw, y); c.stroke(); }
    }
    if (mode === 'text') {
      const title = o.title == null ? 'Liquid Glass' : o.title;
      const ts = o.titleSize || Math.round(vh * .2);
      c.fillStyle = o.ink || '#22252B'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = '800 ' + ts + 'px ' + font;
      if (title) c.fillText(title, vw / 2, vh * (o.titleY || .3));
      const lines = o.lines || ['液态玻璃 · 高度图 · 法线 · 折射 · 高光 · 色散', '先有高度，才有法线；有了法线，全都是算出来的', '画心人 · 液态玻璃胶囊 · Liquid Glass Pill'];
      const ls = o.lineSize || Math.round(vh * .052);
      c.font = '600 ' + ls + 'px ' + font; c.fillStyle = o.ink2 || '#4A4F58';
      lines.forEach((t, i) => c.fillText(t, vw / 2, vh * (o.linesY || .58) + i * ls * 1.75));
    }
    if (o.draw) o.draw(c, vw, vh);
    return cv;
  }

  /* ───────── 渲染器 ───────── */
  function PillGL(canvas, opt) {
    opt = opt || {};
    const gl = canvas.getContext('webgl', {preserveDrawingBuffer: true, antialias: false});
    if (!gl) throw new Error('WebGL 不可用');
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
    const pg = gl.createProgram(); gl.attachShader(pg, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pg, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pg); gl.useProgram(pg);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const al = gl.getAttribLocation(pg, 'a'); gl.enableVertexAttribArray(al); gl.vertexAttribPointer(al, 2, gl.FLOAT, false, 0, 0);
    const U = {}; ['uBg', 'uView', 'uDpr', 'uPill', 'uShape', 'uOpt', 'uLay', 'uFloor', 'uMisc', 'uVis'].forEach((n) => (U[n] = gl.getUniformLocation(pg, n)));
    const tex = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(U.uBg, 0);
    let vw = 0, vh = 0, dpr = 1, bgSrc = null;
    this.size = (w, h, d) => {
      if (w === vw && h === vh && d === dpr) return;
      vw = w; vh = h; dpr = d; canvas.width = Math.round(w * d); canvas.height = Math.round(h * d);
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    this.setBg = (cv) => { if (cv === bgSrc) return; bgSrc = cv; gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv); };
    this.render = (o) => {
      const v = Object.assign({}, DEF, o);
      gl.uniform2f(U.uView, vw, vh); gl.uniform1f(U.uDpr, dpr);
      gl.uniform4f(U.uPill, v.cx, v.cy, v.w, v.h);
      gl.uniform4f(U.uShape, v.corner, v.waist, v.sx, v.sy);
      gl.uniform4f(U.uOpt, v.bevel, v.thick, v.ior, v.disp);
      gl.uniform4f(U.uLay, v.refr, v.spec, v.fresnel, v.edge);
      gl.uniform4f(U.uFloor, v.shadow, v.caustic, v.light, v.elev);
      gl.uniform4f(U.uMisc, Math.max(.2, v.mag), v.blur, v.white, v.alpha);
      gl.uniform4f(U.uVis, v.vHeight, v.vNormal, v.vDisp, v.vGrid);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    if (opt.vw) this.size(opt.vw, opt.vh, opt.dpr || 1);
  }

  /* ───────── 果冻：按下横胀纵扁，松手弹簧回弹；拖动时顺着速度拉长 ───────── */
  function Jelly(o) {
    o = o || {};
    this.k = Math.pow(2 * Math.PI / (o.period || .42), 2); this.z = o.damping == null ? .32 : o.damping;
    this.sq = o.squash == null ? .14 : o.squash; this.st = o.stretch == null ? .00045 : o.stretch;
    this.S = {a: 0, va: 0, b: 0, vb: 0};
  }
  Jelly.prototype.step = function (dt, pressed, vx) {
    const S = this.S, c = 2 * this.z * Math.sqrt(this.k), n = Math.max(1, Math.ceil(dt / (1 / 240))), h = dt / n;
    const ta = pressed ? 1 : 0, tb = Math.max(-1, Math.min(1, (vx || 0) * this.st * 60));
    for (let i = 0; i < n; i++) {
      S.va += (this.k * (ta - S.a) - c * S.va) * h; S.a += S.va * h;
      S.vb += (this.k * (tb - S.b) - c * S.vb) * h; S.b += S.vb * h;
    }
    return this.scale();
  };
  Jelly.prototype.scale = function () {
    const S = this.S, q = this.sq;
    return {sx: 1 + q * .85 * S.a + .18 * Math.abs(S.b), sy: 1 - q * S.a - .1 * Math.abs(S.b)};
  };

  root.GlassPill = {PillGL, Jelly, makeBg, DEF};
})(typeof window !== 'undefined' ? window : globalThis);
