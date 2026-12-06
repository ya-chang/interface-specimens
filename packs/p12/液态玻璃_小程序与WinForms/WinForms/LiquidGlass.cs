// WinForms 液态玻璃按钮 —— 画心人
// 思路：自绘控件。重绘时把按钮下面那块背景截下来，按位移图逐像素搬一遍（折射），
// 红绿蓝错开一点（彩边），边缘加一圈高光，外面画阴影，最后写字。
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;
using System.Windows.Forms;

static class Program
{
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();

    [STAThread]
    static void Main(string[] args)
    {
        SetProcessDPIAware();
        Application.EnableVisualStyles();
        var f = new MainForm();
        if (args.Length >= 2 && args[0] == "--shot") f.ShotDir = args[1];
        Application.Run(f);
    }
}

class MainForm : Form
{
    public Bitmap Bg;           // 窗口背景（玻璃要折射的就是它）
    public string ShotDir;      // 自动截图模式
    Bitmap photo;
    bool plain;
    GlassButton toggle;
    readonly List<GlassButton> glasses = new List<GlassButton>();

    public MainForm()
    {
        Text = "WinForms 液态玻璃 · 画心人";
        ClientSize = new Size(1000, 640);
        FormBorderStyle = FormBorderStyle.FixedSingle;
        MaximizeBox = false;
        StartPosition = FormStartPosition.CenterScreen;
        DoubleBuffered = true;

        string dir = AppDomain.CurrentDomain.BaseDirectory;
        photo = new Bitmap(Path.Combine(dir, "bg.jpg"));
        BuildBg();

        var card = Add(new GlassButton(this, "液态玻璃", "WinForms · 自绘控件 · 逐像素折射", 40, 40, 440, 150, 34, 28, 26));
        card.Draggable = true;
        card.Hint = "按住拖动";

        string[] names = { "取消", "导入", "导出", "恢复" };
        for (int i = 0; i < names.Length; i++)
            Add(new GlassButton(this, names[i], null, 40 + i * 150, 540, 130, 52, 26, 16, 14));

        toggle = Add(new GlassButton(this, "纯色背景", null, 820, 40, 140, 52, 26, 16, 14));
        toggle.Clicked += delegate
        {
            plain = !plain;
            toggle.Title = plain ? "照片背景" : "纯色背景";
            BuildBg();
        };
    }

    GlassButton Add(GlassButton g) { glasses.Add(g); Controls.Add(g); return g; }

    // 照片铺满，或者换成粉丝截图那种浅灰纯色底
    void BuildBg()
    {
        if (Bg != null) Bg.Dispose();
        Bg = new Bitmap(ClientSize.Width, ClientSize.Height, PixelFormat.Format32bppArgb);
        using (var g = Graphics.FromImage(Bg))
        {
            if (plain)
            {
                g.Clear(Color.FromArgb(236, 236, 239));
            }
            else
            {
                g.InterpolationMode = InterpolationMode.HighQualityBicubic;
                float s = Math.Max((float)Bg.Width / photo.Width, (float)Bg.Height / photo.Height);
                float w = photo.Width * s, h = photo.Height * s;
                g.DrawImage(photo, (Bg.Width - w) / 2, (Bg.Height - h) * 0.4f, w, h);
            }
        }
        Invalidate();
        foreach (var c in glasses) c.Invalidate();
    }

    protected override void OnPaint(PaintEventArgs e)
    {
        e.Graphics.DrawImageUnscaled(Bg, 0, 0);
    }

    protected override void OnShown(EventArgs e)
    {
        base.OnShown(e);
        if (ShotDir == null) return;
        // 自动截图：照片底一张，按下状态一张，纯色底一张
        Shot("wf_photo.png");
        glasses[1].SetScale(1.08f);
        Shot("wf_press.png");
        glasses[1].SetScale(1f);
        plain = true; BuildBg();
        Shot("wf_plain.png");
        Close();
    }

    void Shot(string name)
    {
        Refresh();
        using (var b = new Bitmap(ClientSize.Width, ClientSize.Height))
        {
            DrawToBitmap(b, new Rectangle(Point.Empty, ClientSize));
            b.Save(Path.Combine(ShotDir, name), ImageFormat.Png);
        }
    }
}

class GlassButton : Control
{
    const int Pad = 18;                 // 四周留白，用来画阴影
    readonly MainForm host;
    public string Title, Sub, Hint;
    public bool Draggable;
    public event EventHandler Clicked;
    readonly float radius, bezel, strength;

    float scale = 1, vel = 0, target = 1;
    readonly Timer timer = new Timer { Interval = 15 };
    bool down, moved;
    Point grab;

    // 位移图缓存：尺寸不变就不重算
    float[] mapDx, mapDy, mapSd, mapNx, mapNy;
    int mapW, mapH; float mapScale = -1;

    public GlassButton(MainForm host, string title, string sub, int x, int y, int w, int h, float r, float bezel, float k)
    {
        this.host = host; Title = title; Sub = sub;
        radius = r; this.bezel = bezel; strength = k;
        SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint |
                 ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw, true);
        Bounds = new Rectangle(x - Pad, y - Pad, w + Pad * 2, h + Pad * 2);
        Cursor = Cursors.Hand;
        timer.Tick += delegate { Spring(); };
    }

    public void SetScale(float s) { scale = target = s; vel = 0; Invalidate(); Update(); }

    // 弹簧：按下放大、松手回弹
    void Spring()
    {
        vel = (vel + (target - scale) * 0.2f) * 0.7f;
        scale += vel;
        if (Math.Abs(target - scale) < 0.0005f && Math.Abs(vel) < 0.0005f) { scale = target; timer.Stop(); }
        Invalidate();
    }

    void Go(float t) { target = t; timer.Start(); }

    protected override void OnMouseEnter(EventArgs e) { if (!down) Go(1.03f); }
    protected override void OnMouseLeave(EventArgs e) { if (!down) Go(1f); }
    protected override void OnMouseDown(MouseEventArgs e) { down = true; moved = false; grab = e.Location; Go(Draggable ? 1.04f : 1.1f); }
    protected override void OnMouseMove(MouseEventArgs e)
    {
        if (!down) return;
        int dx = e.X - grab.X, dy = e.Y - grab.Y;
        if (Math.Abs(dx) + Math.Abs(dy) > 3) moved = true;
        if (Draggable && moved) { Location = new Point(Left + dx, Top + dy); host.Update(); }
    }
    protected override void OnMouseUp(MouseEventArgs e)
    {
        down = false;
        Go(ClientRectangle.Contains(e.Location) ? 1.03f : 1f);
        if (!moved && Clicked != null) Clicked(this, EventArgs.Empty);
    }

    // 圆角矩形距离场：里面是负数，越靠边越接近 0
    static float SdRoundRect(float px, float py, float hw, float hh, float r)
    {
        float qx = Math.Abs(px) - hw + r, qy = Math.Abs(py) - hh + r;
        float ox = Math.Max(qx, 0), oy = Math.Max(qy, 0);
        return (float)Math.Sqrt(ox * ox + oy * oy) + Math.Min(Math.Max(qx, qy), 0) - r;
    }

    static float Smooth(float a, float b, float x)
    {
        float t = Math.Max(0, Math.Min(1, (x - a) / (b - a)));
        return t * t * (3 - 2 * t);
    }

    // 位移图：每个像素离边缘多远、往哪边偏、偏多少
    void BuildMap(int W, int H)
    {
        if (mapW == W && mapH == H && mapScale == scale) return;
        mapW = W; mapH = H; mapScale = scale;
        int n = W * H;
        mapDx = new float[n]; mapDy = new float[n]; mapSd = new float[n]; mapNx = new float[n]; mapNy = new float[n];
        float hw = (W - Pad * 2) * 0.5f * scale, hh = (H - Pad * 2) * 0.5f * scale;
        float r = Math.Min(radius * scale, Math.Min(hw, hh));
        float cx = W * 0.5f, cy = H * 0.5f;
        for (int y = 0; y < H; y++)
            for (int x = 0; x < W; x++)
            {
                int i = y * W + x;
                float px = x + 0.5f - cx, py = y + 0.5f - cy;
                float sd = SdRoundRect(px, py, hw, hh, r);
                mapSd[i] = sd;
                if (sd >= 0.5f) continue;
                float nx = SdRoundRect(px + 0.5f, py, hw, hh, r) - SdRoundRect(px - 0.5f, py, hw, hh, r);
                float ny = SdRoundRect(px, py + 0.5f, hw, hh, r) - SdRoundRect(px, py - 0.5f, hw, hh, r);
                float len = (float)Math.Sqrt(nx * nx + ny * ny) + 1e-6f;
                nx /= len; ny /= len;
                float t = Math.Max(0, Math.Min(1, -sd / bezel));
                float bend = (1 - t) * (1 - t) * strength;   // 离边越近，弯得越厉害
                mapDx[i] = -nx * bend; mapDy[i] = -ny * bend;
                mapNx[i] = nx; mapNy[i] = ny;
            }
    }

    // 双线性取色（BGRA 字节）
    static float Sample(byte[] p, int stride, int w, int h, float x, float y, int c)
    {
        if (x < 0) x = 0; if (y < 0) y = 0;
        if (x > w - 1.001f) x = w - 1.001f; if (y > h - 1.001f) y = h - 1.001f;
        int x0 = (int)x, y0 = (int)y; float fx = x - x0, fy = y - y0;
        int i = y0 * stride + x0 * 4 + c;
        return (p[i] * (1 - fx) + p[i + 4] * fx) * (1 - fy) + (p[i + stride] * (1 - fx) + p[i + stride + 4] * fx) * fy;
    }

    protected override void OnPaint(PaintEventArgs e)
    {
        int W = Width, H = Height;
        if (W <= 0 || H <= 0) return;

        // ① 把按钮下面那一块背景截下来
        using (var under = new Bitmap(W, H, PixelFormat.Format32bppArgb))
        {
            using (var g = Graphics.FromImage(under))
                g.DrawImage(host.Bg, new Rectangle(0, 0, W, H), new Rectangle(Left, Top, W, H), GraphicsUnit.Pixel);

            BuildMap(W, H);
            var rect = new Rectangle(0, 0, W, H);
            var bd = under.LockBits(rect, ImageLockMode.ReadWrite, PixelFormat.Format32bppArgb);
            int stride = bd.Stride;
            var src = new byte[stride * H];
            Marshal.Copy(bd.Scan0, src, 0, src.Length);
            var dst = (byte[])src.Clone();

            float hw = (W - Pad * 2) * 0.5f * scale, hh = (H - Pad * 2) * 0.5f * scale;
            float r = Math.Min(radius * scale, Math.Min(hw, hh));
            float cx = W * 0.5f, cy = H * 0.5f;

            for (int y = 0; y < H; y++)
                for (int x = 0; x < W; x++)
                {
                    int i = y * W + x, o = y * stride + x * 4;
                    float sd = mapSd[i];
                    // 阴影：只画在玻璃外面
                    float sds = SdRoundRect(x + 0.5f - cx, y + 0.5f - cy - 7, hw, hh, r);
                    float sh = 0.18f * (1 - Smooth(-6, 22, sds));
                    float b0 = src[o] * (1 - sh), g0 = src[o + 1] * (1 - sh), r0 = src[o + 2] * (1 - sh);
                    if (sd < 0.5f)
                    {
                        // ② 折射 + ③ 彩边：按位移图取色，红绿蓝偏移量错开一点
                        float dx = mapDx[i], dy = mapDy[i];
                        float rr = Sample(src, stride, W, H, x + dx * 1.06f, y + dy * 1.06f, 2);
                        float gg = Sample(src, stride, W, H, x + dx, y + dy, 1);
                        float bb = Sample(src, stride, W, H, x + dx * 0.94f, y + dy * 0.94f, 0);
                        rr = rr * 1.03f + 5; gg = gg * 1.03f + 5; bb = bb * 1.03f + 5;
                        // ④ 高光：左上亮，右下一点反光
                        float rim = 1 - Smooth(0, 1.5f, -sd);
                        float nx = mapNx[i], ny = mapNy[i];
                        float lt = Math.Max(0, nx * -0.447f + ny * -0.894f);
                        float rb = Math.Max(0, nx * 0.447f + ny * 0.894f);
                        float m = rim * (0.25f + 0.65f * lt + 0.3f * rb);
                        rr += (255 - rr) * m; gg += (255 - gg) * m; bb += (255 - bb) * m;
                        float a = Math.Max(0, Math.Min(1, 0.5f - sd));   // 边缘抗锯齿
                        r0 += (rr - r0) * a; g0 += (gg - g0) * a; b0 += (bb - b0) * a;
                    }
                    dst[o] = (byte)Math.Min(255, b0); dst[o + 1] = (byte)Math.Min(255, g0); dst[o + 2] = (byte)Math.Min(255, r0);
                    dst[o + 3] = 255;
                }
            Marshal.Copy(dst, 0, bd.Scan0, dst.Length);
            under.UnlockBits(bd);

            // ⑤ 写字：深色字 + 白色描边，在任何背景上都看得清
            using (var g = Graphics.FromImage(under))
            {
                g.SmoothingMode = SmoothingMode.AntiAlias;
                g.TextRenderingHint = System.Drawing.Text.TextRenderingHint.AntiAlias;
                float left = cx - hw + 26 * scale;
                if (Sub == null)
                {
                    DrawText(g, Title, 17 * scale, FontStyle.Bold, cx, cy, true);
                }
                else
                {
                    DrawText(g, Title, 32 * scale, FontStyle.Bold, left, cy - 30 * scale, false);
                    DrawText(g, Sub, 14 * scale, FontStyle.Regular, left, cy + 10 * scale, false);
                    if (Hint != null) DrawText(g, Hint, 13 * scale, FontStyle.Regular, left, cy + 38 * scale, false);
                }
            }
            e.Graphics.DrawImageUnscaled(under, 0, 0);
        }
    }

    static void DrawText(Graphics g, string s, float size, FontStyle st, float x, float y, bool center)
    {
        using (var path = new GraphicsPath())
        using (var ff = new FontFamily("Microsoft YaHei"))
        {
            var fmt = new StringFormat { LineAlignment = StringAlignment.Center, Alignment = center ? StringAlignment.Center : StringAlignment.Near };
            path.AddString(s, ff, (int)st, size, new PointF(x, y), fmt);
            using (var pen = new Pen(Color.FromArgb(190, 255, 255, 255), 4) { LineJoin = LineJoin.Round })
                g.DrawPath(pen, path);
            using (var br = new SolidBrush(Color.FromArgb(28, 28, 30)))
                g.FillPath(br, path);
        }
    }
}
