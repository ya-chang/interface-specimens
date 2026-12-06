// 苹果智能跑马灯 · 边缘光 片元着色器（WebGL1 / GLSL ES 1.0）
// 作者：画心人（simot0etf）
// uniforms:
//   uRes   画布像素尺寸          uRect  屏幕中心 xy + 半宽高 zw     uRad  屏幕圆角
//   uPal[6] 首尾相接的 6 个颜色
//   uA = (t 时间秒, speed 流动速度, rev 波前已走的像素, s0 起点的周长坐标)
//   uB = (flash 闪光, lvl 声音 0..1, sat 1=彩色 0=白, noise 呼吸起伏)
//   uC = (mode 0边框/1底部, debug 0/1距离/2周长坐标, ring 水波纹, alpha 整体透明)
//   uW / uSig = 四层（细线 + 3 层光晕）的权重 / 半径；uD = (inset 内缩, white)
// 输出是预乘 alpha，画布叠在页面上用 premultipliedAlpha: true
precision highp float;
#define PI 3.14159265
uniform vec2 uRes; uniform vec4 uRect; uniform float uRad; uniform vec3 uPal[6];
uniform vec4 uA; /* t, speed, rev, s0 */ uniform vec4 uB; /* flash, lvl, sat, noise */ uniform vec4 uC; /* mode, debug, ring, alpha */
uniform vec4 uW; uniform vec4 uSig; uniform vec2 uD; /* inset, white */ varying vec2 vUv;
float sdRB(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return min(max(q.x,q.y),0.) + length(max(q,0.)) - r; }
/* arc-length coordinate of the nearest boundary point, clockwise from top centre */
float perim(vec2 q, vec2 b, float r, out float L){
  vec2 c = b - r; float qa = PI*.5*r; L = 4.*c.x + 4.*c.y + 4.*qa;
  vec2 k = clamp(q, -c, c); vec2 d = q - k;
  if(length(d) < 1e-3){ vec2 m = c - abs(q); if(m.x < m.y) d = vec2(sign(q.x), 0.); else d = vec2(0., sign(q.y)); k = q; if(m.x < m.y) k.x = sign(q.x)*c.x; else k.y = sign(q.y)*c.y; }
  float a = atan(d.y, d.x);
  bool L_ = k.x <= -c.x + .01, R_ = k.x >= c.x - .01, T_ = k.y <= -c.y + .01, B_ = k.y >= c.y - .01;
  if(T_ && R_ && d.x > 0. && d.y < 0.) return c.x + r*(a + PI*.5);
  if(B_ && R_ && d.x > 0. && d.y > 0.) return c.x + qa + 2.*c.y + r*a;
  if(B_ && L_ && d.x < 0. && d.y > 0.) return 3.*c.x + 2.*qa + 2.*c.y + r*(a - PI*.5);
  if(T_ && L_ && d.x < 0. && d.y < 0.) return 3.*c.x + 3.*qa + 4.*c.y + r*(a + PI);
  if(abs(d.y) >= abs(d.x)){ if(d.y < 0.) return k.x < 0. ? L + k.x : k.x; return c.x + 2.*qa + 2.*c.y + (c.x - k.x); }
  if(d.x > 0.) return c.x + qa + (k.y + c.y);
  return 3.*c.x + 3.*qa + 2.*c.y + (c.y - k.y);
}
vec3 pal(float u){ u = fract(u)*6.; vec3 c = uPal[0];
  for(int i=0;i<6;i++){ float fi = float(i); if(u >= fi && u < fi+1.){ int j = i+1; vec3 a = uPal[i]; vec3 b = uPal[0];
    for(int k=0;k<6;k++){ if(k==j) b = uPal[k]; } float t = smoothstep(0.,1.,u-fi); c = mix(a,b,t); } }
  return c; }
void main(){
  vec2 p = vUv*uRes; vec2 q = p - uRect.xy; vec2 b = uRect.zw;
  float d = sdRB(q, b, uRad); float e = -d - uD.x; /* distance inside, from the (inset) path */
  float L; float s = perim(q, b, uRad, L);
  float u = s / L;
  float t = uA.x;
  float n = .5*sin(2.*PI*(3.*u) + 1.7*t) + .35*sin(2.*PI*(5.*u) - 1.1*t + 1.3) + .25*sin(2.*PI*(8.*u) + 2.3*t + 4.);
  float lv = uB.y; float nz = 1. + uB.w*.45*n;
  float grow = (1. + .9*lv) * (1. + uB.w*.25*n);
  float core = exp(-pow(max(e, 0.)/(uSig.x*grow), 2.)) * step(-1.5, e);
  float h1 = exp(-pow(max(e,0.)/(uSig.y*grow), 2.)), h2 = exp(-pow(max(e,0.)/(uSig.z*grow), 2.)), h3 = exp(-pow(max(e,0.)/(uSig.w*grow), 1.4));
  float I = (uW.x*core + uW.y*h1 + uW.z*h2 + uW.w*h3) * nz * (1. + .6*lv);
  if(uC.x > .5){ /* bottom mode */ float y = b.y - q.y; float ax = abs(q.x)/b.x; I = (1.15*exp(-pow(y/(uSig.z*2.2*grow),1.2)) + .6*exp(-pow(y/(uSig.y*grow),2.))) * (1. - .35*ax*ax) * nz; }
  /* wavefront from s0 */
  float ds = abs(s - uA.w); ds = min(ds, L - ds);
  float R = uA.z; float mask = 1. - smoothstep(R - 90., R, ds);
  float front = exp(-pow((R - ds)/70., 2.)) * step(ds, R + 30.) * step(R, L*.5 + 140.);
  vec3 col = mix(vec3(1.), pal(u - t*uA.y), uB.z);
  vec3 C = col * I * mask + vec3(1.,.98,.95) * uB.x * front * (core*1.4 + h1*.9 + h2*.35);
  float A = clamp(I*mask + uB.x*front*(core + h1*.6), 0., 1.);
  /* ripple ring from the button point */
  if(uC.z > .001){ vec2 cc = b - uRad; vec2 o = vec2(b.x, uA.w - cc.x - uRad*PI*.5 - cc.y); o = clamp(o, -b, b); float rr = length(q - o); float ringR = R*1.1; float rg = exp(-pow((rr - ringR)/26., 2.)) * uC.z * (1. - smoothstep(0., 1.4*max(b.x,b.y), ringR)); C += vec3(1.,.96,.92)*rg*.55; A = clamp(A + rg*.45, 0., 1.); }
  if(uC.y > .5 && uC.y < 1.5){ float band = .5 + .5*cos(ds/38.); float near = exp(-pow(max(e,0.)/10.,2.)) * step(-1.5,e); float g = mix(.25, 1., 1. - clamp(ds/(L*.5),0.,1.)); C = vec3(g)*near*(.55+.45*band); A = near; }
  if(uC.y > 1.5){ float near = exp(-pow(max(e,0.)/10.,2.)) * step(-1.5,e); C = pal(u)*near; A = near; }
  C = mix(C, vec3(A), uD.y);
  float inside = 1. - smoothstep(-1., 1., d);
  A *= inside * uC.w; C *= inside * uC.w;
  gl_FragColor = vec4(min(C, vec3(A)), A);
}