# 方向 × 手速：一划三种结局（灵动岛手势）

上划关闭 App 的手势动画：窗口跟手缩小、按速度倾斜，松手后按「投影点」决定去哪 —— 快甩进灵动岛、慢推回图标、拉回来取消；灵动岛会鼓一下、展开成播放卡片，App 还能从岛里长出来。

## 文件

| 文件 | 作用 |
|---|---|
| `index.html` | 可以直接玩的手机 + 调参面板，双击用浏览器打开（手机、平板、鼠标都能拖） |
| `gesture.js` | 引擎：跟手、倾斜、投影判定、弹簧、灵动岛。不依赖任何库，也不碰 DOM |
| `AI提示词.md` | 让 AI 帮你改成自己项目的提示词 |

打开 `index.html#demo` 会自动循环演示。

## 原理（四步 + 灵动岛）

1. **跟手**：`s = 1 - 0.7 × 上推距离 / (0.6H)`，窗口宽高乘 `s`；手指横向偏移直接加到窗口位置上。
2. **倾斜**：每帧记手指速度，`rotateY = -vx/1500 × 24°`，`rotateX = vy/1800 × 24°`，外层 `perspective: 900px`。角度交给一个快弹簧，手一停就回正。
3. **投影判定**：`py = y + vy × 0.5 s`（苹果 `project(velocity)` 的思路，减速率 0.998/ms ≈ 0.5 s）。
   - 投影点在屏幕上 20% 且上甩速度 > 900 px/s → 进灵动岛
   - 抬起不到 18% 屏高或往下甩 → 取消，铺满
   - 其余 → 回图标
4. **弹簧接速度**：位置、宽、高、圆角各一个弹簧，初速度 = 松手那一刻窗口的速度（面板里能关掉对比）。
5. **灵动岛**：黑色圆角矩形，宽 / 高 / 圆角都是弹簧。窗口靠近时淡出 + 岛的宽度加一点速度（鼓一下）；展开卡片就是把同一个黑块弹到 370×178 再淡入内容。

## 用到自己的项目

```js
const g = new GestureIsland.Gesture(390, 844, 50, {x: 119, y: 284, w: 62, h: 62});
el.onpointerdown = e => g.down(x, y);
el.onpointermove = e => g.move(x, y, dt);
el.onpointerup   = () => g.up();          // 返回 {dest: 'island' | 'icon' | 'full', px, py, ...}
requestAnimationFrame(function loop(t) { g.step(dt); draw(g.visual()); requestAnimationFrame(loop); });
```

`visual()` 给出窗口 `x / y / w / h / r / rx / ry / alpha`、内容和图标的不透明度、背景模糊，以及灵动岛的 `x / y / w / h / r / mode / card`。

## 许可

MIT。可自由用于学习和商业项目，转载或二次分发请注明出处。

作者：画心人（simot0etf）· YeMotion
