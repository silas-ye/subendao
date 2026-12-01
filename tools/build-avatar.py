"""把浅色背景的品牌图做成深色圆形头像（去背 + 居中 + 细橘色描边）。

用法：python tools/build-avatar.py <源图> <输出 png>
产物建议直接覆盖 assets/avatar.png（512×512）。
"""

import sys

from PIL import Image, ImageDraw, ImageOps

SIZE = 512
INK = (26, 23, 19)
ORANGE = (255, 90, 31)


def main():
    src, dst = sys.argv[1], sys.argv[2]

    img = ImageOps.exif_transpose(Image.open(src)).convert('RGB')

    # 白底抠图：亮度越低越不透明（浅色渐变背景亮度 230+，会完全透明）
    lum = img.convert('L')
    alpha = lum.point(lambda v: max(0, min(255, int((200 - v) / 22 * 255))))
    # 阈值下限：把 JPEG 压缩留下的极淡伪影彻底清掉，避免圆形里出现方块光晕
    alpha = alpha.point(lambda v: 0 if v < 60 else v)
    img.putalpha(alpha)

    # 去掉四周透明留白
    box = alpha.point(lambda v: 255 if v > 18 else 0).getbbox()
    if box:
        img = img.crop(box)

    # 占画布宽度的 58%，保证圆形遮罩不会切到字标两端
    target_w = int(SIZE * 0.70)
    ratio = target_w / float(img.width)
    img = img.resize((target_w, max(1, int(img.height * ratio))), Image.LANCZOS)

    canvas = Image.new('RGBA', (SIZE, SIZE), INK + (255,))
    ring = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
    ImageDraw.Draw(ring).ellipse([9, 9, SIZE - 10, SIZE - 10], outline=ORANGE + (110,), width=2)
    canvas = Image.alpha_composite(canvas, ring)
    canvas.alpha_composite(img, ((SIZE - img.width) // 2, (SIZE - img.height) // 2))

    canvas.save(dst, 'PNG', optimize=True)
    print('written', dst, canvas.size)


if __name__ == '__main__':
    main()
