"""Draws DM Mono's zero without its slash.

The slashed zero is right for code and wrong for a clock set at 150 pixels. The outer shape is DM
Mono's own. The counter keeps the exact stroke width the slashed zero has at its top, bottom and
sides, and takes its curve from the outer shape. Hints are borrowed from the capital O, which has
the same points in the same order.

DM Mono is Copyright 2020 The DM Mono Project Authors, SIL Open Font License 1.1, and so are
the files this writes. Run with: python scripts/fonts/plain_zero.py   (needs fonttools)
"""
from pathlib import Path

from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from fontTools.ttLib.tables._g_l_y_f import GlyphCoordinates

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / 'node_modules/@fontsource/dm-mono/files'
TARGET = ROOT / 'src/assets/fonts'


def curve(start, control, end, steps=16):
    return [tuple((1 - t) ** 2 * start[k] + 2 * t * (1 - t) * control[k] + t**2 * end[k] for k in (0, 1)) for t in (n / steps for n in range(1, steps + 1))]


def between(a, b):
    return ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)


def trace(points, on):
    """Points along a closed TrueType contour, where neighbouring control points meet halfway."""
    full = []
    for i, p in enumerate(points):
        if not on[i] and not on[i - 1]:
            full.append((between(points[i - 1], p), True))
        full.append((p, bool(on[i])))
    first = next(i for i, (_, o) in enumerate(full) if o)
    full = full[first:] + full[: first + 1]
    path, at, i = [full[0][0]], full[0][0], 1
    while i < len(full):
        if full[i][1]:
            path.append(full[i][0])
            at = full[i][0]
            i += 1
        else:
            path += curve(at, full[i][0], full[i + 1][0])
            at = full[i + 1][0]
            i += 2
    return path


def gap(line, other):
    return max(min((x - u) ** 2 + (y - v) ** 2 for u, v in other) for x, y in line)


for weight in (300, 400, 500):
    font = TTFont(SOURCE / f'dm-mono-latin-{weight}-normal.woff2')
    glyf = font['glyf']
    zero, capital = glyf['zero'], glyf['O']
    points, ends, flags = zero.getCoordinates(glyf)
    n = ends[0] + 1
    outer = list(points[:n])
    halves = list(points[n:])  # the two parts of the counter on either side of the slash
    x0, x1 = min(x for x, _ in halves), max(x for x, _ in halves)
    y0, y1 = min(y for _, y in halves), max(y for _, y in halves)
    ox0, ox1 = min(x for x, _ in outer), max(x for x, _ in outer)
    oy0, oy1 = min(y for _, y in outer), max(y for _, y in outer)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    w, h = (x1 - x0) / 2, (y1 - y0) / 2

    # the outer shape's lower right quarter, on a scale from 0 to 1
    ocx, ocy = (ox0 + ox1) / 2, (oy0 + oy1) / 2
    target = [((x - ocx) / (ox1 - ocx), (ocy - y) / (ocy - oy0)) for x, y in trace(outer, [f & 1 for f in flags[:n]]) if x >= ocx and y <= ocy][::2]

    # two curves a quarter, as in the capital O. The first control point is level with the end of the oval and the
    # second in line with its side, so the four quarters join without a corner
    def quarter(i, j):
        a, b = (i / 100, 1), (1, j / 100)
        m = between(a, b)
        return [(0, 1)] + curve((0, 1), a, m) + curve(m, b, (1, 0))

    i, j = min(((i, j) for i in range(20, 90, 2) for j in range(20, 90, 2)), key=lambda p: gap(target, quarter(*p)))
    a, b = w * i / 100, h * j / 100
    at = lambda x, y: (round(x), round(y))
    inner = [at(cx, y0), at(cx + a, y0), at(x1, cy - b), at(x1, cy), at(x1, cy + b), at(cx + a, y1), at(cx, y1), at(cx - a, y1), at(x0, cy + b), at(x0, cy), at(x0, cy - b), at(cx - a, y0)]

    cap_points, cap_ends, cap_flags = capital.getCoordinates(glyf)
    assert len(outer) + len(inner) == len(cap_points), 'the capital O no longer matches the zero'
    zero.coordinates = GlyphCoordinates(outer + inner)
    zero.endPtsOfContours = list(cap_ends)
    zero.flags = type(cap_flags)(cap_flags)
    zero.numberOfContours = 2
    zero.program = capital.program
    zero.recalcBounds(glyf)

    options = Options(hinting=True, layout_features=[], name_IDs=[0, 1, 2, 13, 14], notdef_outline=False)
    options.flavor = 'woff'
    subsetter = Subsetter(options)
    subsetter.populate(unicodes=[0x30])
    subsetter.subset(font)
    font.flavor = 'woff'
    TARGET.mkdir(parents=True, exist_ok=True)
    path = TARGET / f'dm-mono-zero-{weight}.woff'
    font.save(path)
    print(path.name, path.stat().st_size, 'bytes, handles', i, j)
