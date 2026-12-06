const C = ['#ff9f0a', '#30d158', '#1c1c1e', '#ffd60a', '#8e8e93', '#64d2ff']
const T = [
  ['导入', '把文件导进来'], ['导出', '另存一份'], ['恢复', '回到上一个版本'], ['取消', '放弃这次修改'],
  ['扶梯', '伦敦盖特威克机场'], ['折射', '边缘把背景弯过来'], ['高光', '边上一圈细亮线'], ['磨砂', '只虚化，不折射'],
  ['卡片', '玻璃盖在内容上'], ['按钮', '按下会回弹'], ['导航', '底部一条胶囊'], ['列表', '往下滚动试试'],
  ['图片', '玻璃跟着内容变'], ['文字', '透过玻璃能看到'], ['颜色', '饱和度提一点'], ['阴影', '让玻璃浮起来']
]

Page({
  data: { top: 60, rows: [], tabs: ['首页', '发现', '消息', '我的'], tab: 0, pressed: false },

  onLoad() {
    const mb = wx.getMenuButtonBoundingClientRect()
    this.setData({
      top: mb.bottom + 12,
      rows: T.map((r, i) => ({ k: r[0][0], t: r[0], s: r[1], c: C[i % C.length] }))
    })
  },

  // 按下：胶囊滑到这一项并放大；松手：缩回
  tabDown(e) {
    this.setData({ tab: e.currentTarget.dataset.i, pressed: true })
  },
  tabUp() {
    this.setData({ pressed: false })
  },

  toWebGL() {
    wx.redirectTo({ url: '/pages/tier2/tier2' })
  }
})
