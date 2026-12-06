# iPad 锁屏到主屏 · 一个手势，一个进度值（网页复刻）

往上推，锁屏那一层被推走，大时钟比手指慢一点（视差）；主屏图标从外圈放大的位置一圈一圈收拢回格子，Dock 从底下升上来；推一半松手会弹回去，轻轻一甩直接解锁。解锁后从右上角往下拉出控制中心：背景模糊压暗，控件按行错开弹出。
这是按画面复刻的网页版，不是苹果官方代码，参数是对着录屏调出来的。

## 文件

| 文件 | 作用 |
|---|---|
| `index.html` | 直接双击打开：一台可以推、可以拉的 iPad + 调参面板 + 进度条 |
| `unlock.js` | 引擎：弹簧、松手决策、由进度算各层（锁屏层 / 时钟 / 图标 / Dock / 控制中心）。不依赖任何库，不碰 DOM |
| `AI提示词.md` | 想让 AI 帮你改成别的样子时，直接复制给它 |

## 怎么玩

- 在屏幕上按住往上推；推过 1/3 或者甩得够快就解锁，否则弹回去。
- 解锁后在右上角按住往下拉 → 控制中心；往上推或点空白处收起。「锁屏」按钮回到锁屏。
- 「慢放 0.25×」看清图标收拢；「图标轨迹」显示每个图标的起点和路线；「自动演示」自己推、自己拉（地址后面加 `#demo` 打开就自动播）。

## 参数

| 参数 | 默认 | 说明 |
|---|---|---|
| parallax 视差系数 | 0.6 | 大时钟跟手的比例，< 1 就比手指慢 |
| spread 散开距离 | 0.35 | 图标起点沿“离中心方向”往外推多远（相对半对角线） |
| scaleFrom 起始放大 | 1.3 | 图标起点的放大倍数 |
| delay 错开延迟 | 0.3 | 最外圈比中心晚多少进度 |
| duration 弹簧时长 | 0.5 s | `k = (2π / 时长)²` |
| bounce 弹簧弹性 | 0.12 | `c = 4π·(1 − 弹性) / 时长` |
| threshold 位置阈值 | 1/3 | 推过这个进度松手就解锁 |
| flick 速度阈值 | 1.0 屏/秒 | 甩得比这快就解锁（反方向甩就弹回） |
| ccStagger 控件错开 | 0.07 | 控制中心每一行晚多少进度 |
| blur 背景模糊 | 24 px | 控制中心全开时背景的模糊 |

## 用到自己的项目

```js
const o = IPadUnlock.assign(IPadUnlock.DEFAULTS, {parallax: 0.6});
const unlock = new IPadUnlock.Channel(o);
// 手指：
unlock.down(); unlock.move(上推距离 / 屏幕高度); unlock.up();   // 松手自动决定去 0 还是 1
// 每帧：
unlock.step(dt); const p = unlock.p;
const L = IPadUnlock.lockLayer(p, H, o);              // L.y, L.clockY, L.opacity
const P = IPadUnlock.iconPose(icon, p, cx, cy, R, o); // P.dx, P.dy, P.scale, P.opacity
```
把这些数交给 transform / opacity / filter，渲染方式完全由你决定（DOM、Canvas、React 都行）。

## 许可

MIT。作者：画心人（simot0etf）· YeMotion。可以商用、可以改，保留这行署名就行。
