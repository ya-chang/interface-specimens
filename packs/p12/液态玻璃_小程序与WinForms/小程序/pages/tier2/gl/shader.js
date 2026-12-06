// 第二档：液态玻璃着色器。背景和文字都画进画布，每块玻璃逐像素算折射。

const VS = `
attribute vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }
`

const FS = `
precision highp float;
uniform sampler2D uTex;   // 背景长图
uniform sampler2D uLab;   // 文字贴图（每块玻璃一格）
uniform vec2 uRes;        // 画布尺寸（物理像素）
uniform vec2 uImg;        // 背景图尺寸
uniform float uScroll;    // 背景滚动距离
uniform float uDpr;
uniform float uCount;     // 玻璃块数
uniform vec4 uRect[12];    // x y w h
uniform vec4 uPar[12];     // 圆角 缩放 厚度 折射强度
uniform vec4 uLabR[12];    // 这块玻璃的文字在贴图里的位置

// 圆角矩形的距离场：里面是负数，越靠边越接近 0
float sdRoundRect(vec2 p, vec2 hs, float r) {
  vec2 q = abs(p) - hs + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

// 取背景：长图按宽度铺满，跟着 uScroll 上下滚
vec3 bg(vec2 px) {
  float s = uImg.x / (uRes.x / uDpr);
  vec2 uv = vec2(px.x, px.y + uScroll) * s / uImg;
  return texture2D(uTex, clamp(uv, 0.0, 1.0)).rgb;
}

void main() {
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uDpr;
  float shadow = 0.0, inside = 0.0, d = 0.0, bezel = 1.0, strength = 0.0;
  vec2 n = vec2(0.0), local = vec2(0.0);
  vec4 lab = vec4(0.0);
  // 玻璃叠玻璃时，记住下面那一块（比如导航栏），它的文字要透过上面的玻璃看到
  float under = 0.0;
  vec2 uc = vec2(0.0), uhs = vec2(1.0);
  vec4 ulab = vec4(0.0);
  vec2 cc = vec2(0.0), chs = vec2(1.0);

  for (int i = 0; i < 12; i++) {
    if (float(i) >= uCount) break;
    vec4 R = uRect[i];
    vec4 P = uPar[i];
    vec2 hs = R.zw * 0.5 * P.y;
    vec2 c = R.xy + R.zw * 0.5;
    float r = min(P.x * P.y, min(hs.x, hs.y));

    float ds = sdRoundRect(px - c - vec2(0.0, 8.0), hs, r);
    shadow = max(shadow, 0.16 * (1.0 - smoothstep(-6.0, 22.0, ds)));

    float di = sdRoundRect(px - c, hs, r);
    if (di < 0.5) {
      if (inside > 0.0 && di < 0.0) { under = 1.0; uc = cc; uhs = chs; ulab = lab; }
      cc = c; chs = hs;
      inside = 1.0; d = di; bezel = P.z; strength = P.w;
      local = (px - c) / (hs * 2.0) + 0.5;
      lab = uLabR[i];
      vec2 e = vec2(0.5, 0.0);
      n = normalize(vec2(
        sdRoundRect(px - c + e.xy, hs, r) - sdRoundRect(px - c - e.xy, hs, r),
        sdRoundRect(px - c + e.yx, hs, r) - sdRoundRect(px - c - e.yx, hs, r)) + 1e-6);
    }
  }

  vec3 col = bg(px) * (1.0 - shadow);

  if (inside > 0.0) {
    // ① 折射：离边越近，弯得越厉害
    float t = clamp(-d / bezel, 0.0, 1.0);
    vec2 off = -n * pow(1.0 - t, 2.0) * strength;

    // ② 彩边：红绿蓝偏移量错开一点
    vec3 g;
    g.r = bg(px + off * 1.06).r;
    g.g = bg(px + off).g;
    g.b = bg(px + off * 0.94).b;
    g = g * 1.03 + 0.02;

    // ③ 高光：左上亮，右下有一点反光
    float rim = 1.0 - smoothstep(0.0, 1.5, -d);
    float lt = clamp(dot(n, normalize(vec2(-0.5, -1.0))), 0.0, 1.0);
    float rb = clamp(dot(n, normalize(vec2(0.5, 1.0))), 0.0, 1.0);
    g = mix(g, vec3(1.0), rim * (0.25 + 0.65 * lt + 0.3 * rb));

    // ④ 文字：先画下面那块玻璃的文字（同样被折射弯过），再画这块自己的
    if (under > 0.0) {
      vec2 q = cc + (px - cc) * 0.8 + off * 1.2;   // 以玻璃泡中心往里收：字被放大、边上被弯
      vec2 ul = (q - uc) / (uhs * 2.0) + 0.5;
      vec4 ut = texture2D(uLab, ulab.xy + clamp(ul, 0.0, 1.0) * ulab.zw);
      g = mix(g, ut.rgb, ut.a);
    }
    vec4 tx = texture2D(uLab, lab.xy + local * lab.zw);
    g = mix(g, tx.rgb, tx.a);

    col = mix(col, g, clamp(0.5 - d, 0.0, 1.0));
  }
  gl_FragColor = vec4(col, 1.0);
}
`

module.exports = { VS, FS }
