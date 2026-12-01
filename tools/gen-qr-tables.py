"""生成 js/qr-tables.js：ISO/IEC 18004 的纠错块结构与定位图案坐标。

用法：python tools/gen-qr-tables.py
说明：数据来自二维码规范（RS 分块表 / alignment pattern 坐标），
      生成一次即可，运行时不依赖任何第三方库。
"""

import json
import os

import qrcode.base as base
import qrcode.util as util

# qrcode 库的纠错等级常量：L=1, M=0, Q=3, H=2
LEVELS = [("L", 1), ("M", 0), ("Q", 3), ("H", 2)]
MAX_VERSION = 40


def block_groups(version, level):
    blocks = base.rs_blocks(version, level)
    groups = []
    for blk in blocks:
        key = (blk.total_count, blk.data_count)
        if groups and groups[-1][0] == key:
            groups[-1][1] += 1
        else:
            groups.append([key, 1])
    ec = blocks[0].total_count - blocks[0].data_count
    flat = [ec]
    for (total, data), count in groups:
        flat += [count, total, data]
    return flat


def main():
    align = [[]]
    for v in range(1, MAX_VERSION + 1):
        align.append(list(util.pattern_position(v)))

    rows = ["null"]
    for v in range(1, MAX_VERSION + 1):
        per_level = [block_groups(v, lv) for _, lv in LEVELS]
        rows.append(json.dumps(per_level, separators=(",", ":")))

    out = []
    out.append("/* 自动生成：ISO/IEC 18004 二维码纠错块表与定位图案坐标。请勿手工修改。 */")
    out.append("/* 重新生成：python tools/gen-qr-tables.py */")
    out.append("var QR_ALIGN = " + json.dumps(align, separators=(",", ":")) + ";")
    out.append("/* QR_BLOCKS[version][L|M|Q|H] = [ecPerBlock, n1, total1, data1, n2?, total2?, data2?] */")
    out.append("var QR_BLOCKS = [\n  " + ",\n  ".join(rows) + "\n];")

    target = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "js", "qr-tables.js")
    with open(target, "w", encoding="utf-8", newline="\n") as fh:
        fh.write("\n".join(out) + "\n")
    print("written:", target)


if __name__ == "__main__":
    main()
