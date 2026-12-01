"""生成 PWA 图标与头像占位图（纯 Pillow，无外部资源）。

用法：python tools/gen-icons.py
产物：assets/icons/icon-192.png、icon-512.png、icon-maskable-512.png、
      apple-touch-icon.png、assets/avatar.png

换品牌：改 MARK / INITIALS / FOOTER 三个常量后重跑。
换真人头像：直接用同尺寸方图覆盖 assets/avatar.png。
"""

import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INK = (14, 13, 11, 255)
INK_SOFT = (26, 23, 19, 255)
ORANGE = (255, 90, 31, 255)
WHITE = (247, 243, 236, 255)
SS = 4  # 超采样倍数，缩小后边缘更干净

MARK = 'P'            # 品牌字标：'P' 或 'D'
INITIALS = 'PR'       # 头像上的字母
FOOTER = 'PLASROOT'   # 头像下的小字


def mark_p(draw, cx, cy, height, color):
    """几何化 P：竖笔 + 上半圆环（Pillow 的 arc 宽度向内生长，外缘与竖笔齐平）。"""
    u = height / 100.0
    left = cx - 18 * u          # 图形宽 36u，视觉居中
    top = cy - 42 * u
    draw.rectangle([left, top, left + 12 * u, top + 84 * u], fill=color)
    r = 24 * u
    stroke = 12 * u
    box = [left + 12 * u - r, top + 24 * u - r, left + 12 * u + r, top + 24 * u + r]
    draw.arc(box, start=-90, end=90, fill=color, width=int(stroke))


def mark_d(draw, cx, cy, height, color):
    """几何化 D：竖笔 + 右半圆环。"""
    u = height / 100.0
    left = cx - 27 * u
    top = cy - 42 * u
    draw.rectangle([left, top, left + 12 * u, top + 84 * u], fill=color)
    r = 42 * u
    stroke = 20 * u
    box = [left + 12 * u - r, cy - r, left + 12 * u + r, cy + r]
    draw.arc(box, start=-90, end=90, fill=color, width=int(stroke))


def make_icon(size, mark_ratio, path):
    canvas = Image.new('RGBA', (size * SS, size * SS), INK)
    draw = ImageDraw.Draw(canvas)
    side = size * SS
    painter = mark_p if MARK == 'P' else mark_d
    painter(draw, side / 2, side / 2, side * mark_ratio, ORANGE)
    canvas.resize((size, size), Image.LANCZOS).save(path, optimize=True)
    print('icon ->', path)


def tracked_text(draw, xy, text, font, fill, tracking=0, anchor='mm'):
    """带字距的居中文字（Pillow 没有 letter-spacing）。"""
    widths = [draw.textlength(ch, font=font) for ch in text]
    total = sum(widths) + tracking * (len(text) - 1)
    x, y = xy
    if anchor == 'mm':
        x -= total / 2
    for ch, w in zip(text, widths):
        draw.text((x, y), ch, font=font, fill=fill, anchor='lm')
        x += w + tracking


def make_avatar(path, size=512):
    canvas = Image.new('RGBA', (size * SS, size * SS), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)
    side = size * SS
    pad = 3 * SS
    draw.ellipse([pad, pad, side - pad, side - pad], fill=INK_SOFT, outline=ORANGE, width=int(2.5 * SS))

    font_path = os.path.join(ROOT, 'assets', 'fonts', 'barlow-condensed-700.woff2')
    tmp_ttf = os.path.join(os.path.dirname(os.path.abspath(__file__)), '_avatar-font.ttf')
    try:
        from fontTools.ttLib import TTFont
        f = TTFont(font_path)
        f.flavor = None
        f.save(tmp_ttf)
        font = ImageFont.truetype(tmp_ttf, int(side * 0.40))
        small = ImageFont.truetype(tmp_ttf, int(side * 0.058))
    except Exception:
        font = ImageFont.load_default()
        small = font

    tracked_text(draw, (side / 2, side * 0.47), INITIALS, font, WHITE, tracking=side * 0.008)
    line_w = side * 0.15
    draw.line([side / 2 - line_w, side * 0.655, side / 2 + line_w, side * 0.655],
              fill=(255, 90, 31, 160), width=int(1.6 * SS))
    tracked_text(draw, (side / 2, side * 0.73), FOOTER, small, (255, 90, 31, 255), tracking=side * 0.014)

    canvas.resize((size, size), Image.LANCZOS).save(path, optimize=True)
    if os.path.exists(tmp_ttf):
        os.remove(tmp_ttf)
    print('avatar ->', path)


def main():
    icons = os.path.join(ROOT, 'assets', 'icons')
    os.makedirs(icons, exist_ok=True)
    make_icon(512, 0.62, os.path.join(icons, 'icon-512.png'))
    make_icon(192, 0.62, os.path.join(icons, 'icon-192.png'))
    make_icon(512, 0.44, os.path.join(icons, 'icon-maskable-512.png'))
    make_icon(180, 0.62, os.path.join(icons, 'apple-touch-icon.png'))
    make_avatar(os.path.join(ROOT, 'assets', 'avatar.png'))


if __name__ == '__main__':
    main()
