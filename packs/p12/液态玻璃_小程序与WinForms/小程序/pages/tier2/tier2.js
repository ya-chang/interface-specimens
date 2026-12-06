const { VS, FS } = require('./gl/shader.js')

// 每块玻璃：位置尺寸 + 圆角 r、厚度 bezel、折射强度 k、按下放大 press
function layout(W, H, top, bottomInset) {
  const els = []
  const add = (kind, x, y, w, h, r, bezel, k, press, label) =>
    els.push({ kind, x, y, w, h, r, bezel, k, press, label, s: 1, v: 0, ts: 1 })

  add('tab', 16, H - bottomInset - 84, W - 32, 68, 34, 22, 22, 1, '')
  // 导航栏里的玻璃泡：标出选中项，点哪项弹到哪项，按住能拖
  const iw = (W - 32) / 4
  add('tabsel', 16 + 5, H - bottomInset - 84 + 6, iw - 10, 56, 28, 14, 16, 1.18, '')
  add('seg', W / 2 - 110, top, 220, 40, 20, 14, 12, 1, '')
  const gap = 10, pw = (W - 40 - gap * 3) / 4, py = H * 0.55
  ;['取消', '导入', '导出', '恢复'].forEach((t, i) =>
    add('pill', 20 + i * (pw + gap), py, pw, 50, 25, 16, 14, 1.08, t))
  add('fab', W - 20 - 68, py + 86, 68, 68, 34, 24, 24, 1.08, '+')
  add('card', 20, top + 72, W - 40, 150, 30, 26, 26, 1.03, '')
  return els
}

// 玻璃上的文字：先写进一块 2D 画布，每块玻璃占一格
function drawLabel(ctx, e, ox, oy, k, tabIdx) {
  const text = (t, x, y, size, weight, align) => {
    ctx.font = `${weight} ${size * k}px sans-serif`
    ctx.textAlign = align || 'center'
    ctx.strokeText(t, ox + x * k, oy + y * k)
    ctx.fillText(t, ox + x * k, oy + y * k)
  }
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#1c1c1e'
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'
  ctx.lineWidth = 3 * k
  ctx.lineJoin = 'round'
  ctx.shadowColor = 'rgba(255,255,255,0.9)'
  ctx.shadowBlur = 8 * k
  const { w, h } = e
  if (e.kind === 'card') {
    text('液态玻璃', 22, h / 2 - 26, 26, 'bold', 'left')
    text('WebGL 着色器 · 边缘折射 · 彩边 · 高光', 22, h / 2 + 8, 12, 'normal', 'left')
    text('按住拖动', 22, h / 2 + 34, 11, 'normal', 'left')
  } else if (e.kind === 'seg') {
    text('液态 WebGL', w / 4, h / 2, 13, 'bold')
    text('磨砂 CSS', (w * 3) / 4, h / 2, 13, 'normal')
  } else if (e.kind === 'tab') {
    ;['首页', '发现', '消息', '我的'].forEach((t, i) =>
      text(t, (w / 4) * (i + 0.5), h / 2, 13, i === tabIdx ? 'bold' : 'normal'))
  } else if (e.kind === 'tabsel') {
    // 玻璃泡自己不写字，字来自下面的导航栏
  } else if (e.kind === 'fab') {
    text('+', w / 2, h / 2, 30, 'normal')
  } else {
    text(e.label, w / 2, h / 2, 15, 'bold')
  }
}

Page({
  onLoad() {
    const info = wx.getWindowInfo()
    const mb = wx.getMenuButtonBoundingClientRect()
    this.W = info.windowWidth
    this.H = info.windowHeight
    this.dpr = info.pixelRatio
    const bottomInset = info.safeArea ? info.screenHeight - info.safeArea.bottom : 0
    this.els = layout(this.W, this.H, mb.bottom + 12, bottomInset)
    this.scroll = 0
    this.vel = 0
    this.tabIdx = 0
    this.tab = this.els[0]
    this.sel = this.els[1]
  },

  onReady() {
    wx.createSelectorQuery().select('#gl').node().exec(res => this.initGL(res[0].node))
  },

  onUnload() {
    if (this.canvas && this.raf) this.canvas.cancelAnimationFrame(this.raf)
    this.dead = true
  },

  initGL(canvas) {
    this.canvas = canvas
    canvas.width = this.W * this.dpr
    canvas.height = this.H * this.dpr
    const gl = (this.gl = canvas.getContext('webgl'))

    const sh = (type, src) => {
      const s = gl.createShader(type)
      gl.shaderSource(s, src)
      gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s))
      return s
    }
    const prog = gl.createProgram()
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS))
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS))
    gl.linkProgram(prog)
    gl.useProgram(prog)

    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(prog, 'p')
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)

    this.u = {}
    ;['uTex', 'uLab', 'uRes', 'uImg', 'uScroll', 'uDpr', 'uCount', 'uRect[0]', 'uPar[0]', 'uLabR[0]'].forEach(
      n => (this.u[n] = gl.getUniformLocation(prog, n)))
    gl.viewport(0, 0, canvas.width, canvas.height)

    this.buildLabels()

    const img = canvas.createImage()
    img.onload = () => {
      gl.activeTexture(gl.TEXTURE0)
      this.texture(img)
      this.imgSize = [img.width, img.height]
      this.maxScroll = Math.max(0, img.height * this.W / img.width - this.H)
      this.dirty = true
      this.loop()
    }
    img.src = '/images/feed.jpg'
  },

  texture(src, w, h) {
    const gl = this.gl, tex = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    if (w) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, src)
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src)
  },

  // 文字贴图：所有玻璃的文字竖着排在一张 2D 画布里，再传给 WebGL
  buildLabels() {
    const k = this.dpr, els = this.els
    const AW = Math.ceil(Math.max(...els.map(e => e.w)) * k)
    let AH = 0
    els.forEach(e => { e.ly = AH; AH += Math.ceil(e.h * k) + 4 })
    const oc = wx.createOffscreenCanvas({ type: '2d', width: AW, height: AH })
    const ctx = oc.getContext('2d')
    ctx.clearRect(0, 0, AW, AH)
    els.forEach(e => {
      drawLabel(ctx, e, 0, e.ly, k, this.tabIdx)
      e.lab = [0, e.ly / AH, (e.w * k) / AW, (e.h * k) / AH]
    })
    const data = ctx.getImageData(0, 0, AW, AH).data
    this.gl.activeTexture(this.gl.TEXTURE1)
    this.texture(new Uint8Array(data.buffer), AW, AH)
  },

  draw() {
    const gl = this.gl, u = this.u, els = this.els
    const rect = new Float32Array(48), par = new Float32Array(48), lab = new Float32Array(48)
    els.forEach((e, i) => {
      rect.set([e.x, e.y, e.w, e.h], i * 4)
      par.set([e.r, e.s, e.bezel, e.k], i * 4)
      lab.set(e.lab, i * 4)
    })
    gl.uniform1i(u.uTex, 0)
    gl.uniform1i(u.uLab, 1)
    gl.uniform2f(u.uRes, this.canvas.width, this.canvas.height)
    gl.uniform2f(u.uImg, this.imgSize[0], this.imgSize[1])
    gl.uniform1f(u.uScroll, this.scroll)
    gl.uniform1f(u.uDpr, this.dpr)
    gl.uniform1f(u.uCount, els.length)
    gl.uniform4fv(u['uRect[0]'], rect)
    gl.uniform4fv(u['uPar[0]'], par)
    gl.uniform4fv(u['uLabR[0]'], lab)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  },

  // 每帧：弹簧（按下放大、松手回弹）+ 背景惯性滚动
  loop() {
    if (this.dead) return
    this.els.forEach(e => {
      if (Math.abs(e.ts - e.s) > 1e-4 || Math.abs(e.v) > 1e-4) {
        e.v = (e.v + (e.ts - e.s) * 0.2) * 0.68
        e.s += e.v
        this.dirty = true
      }
      // 位置弹簧：玻璃泡滑到目标位置，带一点回弹
      if (e.tx != null && (Math.abs(e.tx - e.x) > 0.05 || Math.abs(e.vx) > 0.05)) {
        e.vx = ((e.vx || 0) + (e.tx - e.x) * 0.16) * 0.72
        e.x += e.vx
        this.dirty = true
      }
    })
    if (!this.touch && Math.abs(this.vel) > 0.05) {
      this.vel *= 0.95
      this.setScroll(this.scroll + this.vel)
    }
    if (this.dirty) { this.draw(); this.dirty = false }
    this.raf = this.canvas.requestAnimationFrame(() => this.loop())
  },

  // 玻璃泡跟着手指走（限制在导航栏里）
  moveSel(x) {
    const t = this.tab, s = this.sel
    s.tx = Math.max(t.x + 5, Math.min(t.x + t.w - 5 - s.w, x - s.w / 2))
    if (s.vx == null) s.vx = 0
  },

  // 选中某一项：玻璃泡弹过去，文字加粗
  setTab(i) {
    const t = this.tab, s = this.sel
    s.tx = t.x + (t.w / 4) * i + 5
    if (i !== this.tabIdx) {
      this.tabIdx = i
      this.buildLabels()
    }
    this.dirty = true
  },

  setScroll(v) {
    this.scroll = Math.min(this.maxScroll || 0, Math.max(0, v))
    this.dirty = true
  },

  // 触摸都落在画布上：自己判断点中了哪块玻璃
  hit(x, y) {
    for (let i = this.els.length - 1; i >= 0; i--) {
      const e = this.els[i]
      if (x >= e.x && x <= e.x + e.w && y >= e.y && y <= e.y + e.h) return i
    }
    return -1
  },

  onStart(ev) {
    const t = ev.touches[0], x = t.x == null ? t.clientX : t.x, y = t.y == null ? t.clientY : t.y
    const i = this.hit(x, y)
    this.touch = { i, sx: x, sy: y, last: y, s: this.scroll, moved: false }
    this.vel = 0
    if (i >= 0 && (this.els[i].kind === 'tab' || this.els[i].kind === 'tabsel')) {
      this.touch.tab = true
      this.sel.ts = this.sel.press
      this.moveSel(x)
      return
    }
    if (i >= 0) {
      const e = this.els[i]
      this.touch.ox = e.x
      this.touch.oy = e.y
      e.ts = e.press
    }
  },

  onMove(ev) {
    const d = this.touch
    if (!d) return
    const t = ev.touches[0], x = t.x == null ? t.clientX : t.x, y = t.y == null ? t.clientY : t.y
    const dx = x - d.sx, dy = y - d.sy
    if (Math.abs(dx) + Math.abs(dy) > 4) d.moved = true
    if (d.tab) { this.moveSel(x); d.lx = x; return }
    if (d.i < 0) {
      this.vel = d.last - y
      d.last = y
      this.setScroll(d.s - dy)
      return
    }
    const e = this.els[d.i]
    if (e.kind === 'tab' || e.kind === 'seg') return
    e.x = d.ox + dx
    e.y = d.oy + dy
    this.dirty = true
  },

  onEnd() {
    const d = this.touch
    if (!d) return
    if (d.tab) {
      const iw = this.tab.w / 4, x = d.lx == null ? d.sx : d.lx
      this.setTab(Math.max(0, Math.min(3, Math.floor((x - this.tab.x) / iw))))
      this.sel.ts = 1
      this.touch = null
      return
    }
    if (d.i >= 0) {
      const e = this.els[d.i]
      e.ts = 1
      if (!d.moved && e.kind === 'seg' && d.sx > e.x + e.w / 2) wx.redirectTo({ url: '/pages/tier1/tier1' })
    }
    this.touch = null
  }
})
