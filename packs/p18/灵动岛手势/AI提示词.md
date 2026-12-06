# AI 提示词 · 灵动岛手势（方向 × 手速）

把下面这段连同 `gesture.js` 一起发给 AI（Claude、ChatGPT 等），再补一句你的需求。

---

我有一个手势动画引擎 gesture.js（附在后面），它实现了：
1. 上划关闭 App：窗口跟手缩小，手指横向偏移跟着走；
2. 手指速度 → 窗口三维倾斜（rotateX / rotateY + perspective）；
3. 松手时用「投影」判定去向：py = y + vy × projection，投影点在顶部且上甩够快 → 进灵动岛；抬起不够或往下 → 取消；其余 → 回图标；
4. 位置、宽、高、圆角用弹簧飞向目标，初速度 = 松手速度（handoff）；
5. 灵动岛是一个宽高圆角都用弹簧驱动的黑色圆角矩形，有 idle / live / card 三种形态。

请帮我：【在这里写你的需求，例如：
- 改成 React / Vue 组件，props 传入图标位置和 App 页面；
- 加一种结局：往左右甩切换到上一个 / 下一个 App；
- 把灵动岛的 live 形态换成计时器；
- 做成微信小程序版本，用 touchstart / touchmove / touchend】

要求：保留 gesture.js 只算数、不碰 DOM 的结构；判定阈值写成参数；给出完整可运行代码。

---

作者：画心人（simot0etf）
