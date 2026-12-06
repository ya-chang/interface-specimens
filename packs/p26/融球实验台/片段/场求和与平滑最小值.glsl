// 融球的两种写法（WebGL 片元着色器核心）· 画心人（simot0etf）· 融球实验台
// B[i] = (x, y, r)：第 i 个球的圆心和半径，单位像素

// 写法一：场求和（Metaball）——每个球像一盏灯，光加起来超过门槛就涂色
float sumField(vec2 p) {
  float s = 0.0;
  for (int i = 0; i < N; i++) { vec2 d = p - B[i].xy; s += B[i].z * B[i].z / (dot(d, d) + 1.0); }
  return s;              // 涂色条件：sumField(p) > threshold（常用 1.0）
}

// 写法二：距离场 + 平滑最小值——k 是融合范围，k 越大越早开始融合
float smin(float a, float b, float k) {
  if (k <= 0.01) return min(a, b);
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}
float shape(vec2 p) {
  float d = 1e5;
  for (int i = 0; i < N; i++) d = smin(d, length(p - B[i].xy) - B[i].z, k);
  return d;              // 涂色条件：shape(p) < 0
}
