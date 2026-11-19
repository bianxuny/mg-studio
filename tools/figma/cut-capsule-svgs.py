"""Cut crisp vector replacements for the 8 rasterized PNG layers in the Figma Lottie export.

Figma rasterized the capsule "玻璃体" (glass body) and "端部体积光" (end volume light) layers
at 1x (e.g. 19x13 px), which blur when scaled. Each PNG covers the shape's exact frame-space
bounds (origin = shape min, size = ceil(w/h)). This script takes the same elements from the
static Figma SVG export and writes an SVG with the identical viewport, so lottie-web can load
it in place of the PNG.

Usage: python3 -I scripts/cut-capsule-svgs.py <figma-frame.svg> <out-dir>
"""
import math, re, sys, xml.etree.ElementTree as ET
sys.path.insert(0, __import__('os').path.dirname(__file__))
from svgbounds import path_bounds

SVG = 'http://www.w3.org/2000/svg'
XL = 'http://www.w3.org/1999/xlink'
ET.register_namespace('', SVG)
ET.register_namespace('xlink', XL)
SUF = '_19_6828'

# asset id -> (lottie size, ids that identify its elements, outline used for bounds, drop group blend)
PIECES = {
    # 药丸 · 精巧短胶囊（坠落）
    'asset_13': ((20, 15), ['paint0_linear', 'paint1_linear', 'paint2_radial', 'stroke1'], 'stroke0'),   # 左半 · 玻璃体
    'asset_12': ((10, 13), ['paint9_radial'], None),                                                      # 左半 · 端部体积光
    'asset_11': ((20, 15), ['paint10_linear', 'paint11_linear', 'paint12_radial', 'stroke5'], 'stroke4'), # 右半 · 玻璃体
    'asset_10': ((10, 13), ['paint18_radial'], None),                                                     # 右半 · 端部体积光
    # 02 · 亮相胶囊
    'asset_7': ((19, 13), ['paint20_linear', 'paint21_linear', 'paint22_radial', 'stroke9'], 'stroke8'),  # 左半 · 玻璃体
    'asset_6': ((9, 13), ['paint29_radial'], None),                                                       # 左半 · 端部体积光
    'asset_4': ((19, 13), ['paint30_linear', 'paint31_linear', 'paint32_radial', 'stroke13'], 'stroke12'),# 右半 · 玻璃体
    'asset_3': ((9, 13), ['paint38_radial'], None),                                                       # 右半 · 端部体积光
}

def refs(el):
    s = ET.tostring(el, encoding='unicode')
    return set(re.findall(r'url\(#([^)]+)\)', s)) | set(re.findall(r'href="#([^"]+)"', s))

def main(src, out):
    root = ET.parse(src).getroot()
    defs = root.find(f'{{{SVG}}}defs')
    byid = {e.get('id'): e for e in defs.iter() if e.get('id')}
    main_g = root.find(f'{{{SVG}}}g')
    children = list(main_g)
    for asset, ((w, h), keys, outline) in PIECES.items():
        ids = {k + SUF for k in keys}
        picked = [c for c in children if (refs(c) | {c.get('id')}) & ids
                  or any(c2.get('id') in ids for c2 in c.iter())]
        if not picked:
            raise SystemExit(f'{asset}: no elements for {keys}')
        # bounds -> viewport identical to the rasterized PNG
        if outline:
            d = byid[outline + SUF].get('d')
        else:
            d = next(c.get('d') for c in picked if c.get('d'))
        x0, y0, x1, y1 = path_bounds(d)
        assert (math.ceil(x1 - x0 - 1e-3), math.ceil(y1 - y0 - 1e-3)) == (w, h), (asset, x1 - x0, y1 - y0)
        svg = ET.Element(f'{{{SVG}}}svg', {'width': str(w), 'height': str(h),
                                            'viewBox': f'{x0:.4f} {y0:.4f} {w} {h}', 'fill': 'none'})
        for c in picked:
            c = ET.fromstring(ET.tostring(c))
            # Figma 里左半玻璃体是 lighten 混合叠在白底上；lottie-web 的预合成层是隔离的，
            # 混合拿不到白底，描边会变成实心蓝。这里在形状内垫一层白色作为混合底色，
            # 让图片自身就算出与 Figma 一致的结果。
            if c.tag == f'{{{SVG}}}g' and 'mix-blend-mode' in (c.get('style') or ''):
                svg.append(ET.Element(f'{{{SVG}}}use', {f'{{{XL}}}href': f'#{outline}{SUF}', 'fill': 'white'}))
            svg.append(c)
        # collect referenced defs recursively
        need, seen = set(), set()
        for c in picked: need |= refs(c)
        nd = ET.SubElement(svg, f'{{{SVG}}}defs')
        while need:
            i = need.pop()
            if i in seen or i not in byid: continue
            seen.add(i)
            if any(i == c.get('id') for p in picked for c in p.iter()): continue
            nd.append(ET.fromstring(ET.tostring(byid[i])))
            need |= refs(byid[i])
        ET.ElementTree(svg).write(f'{out}/{asset}.svg', encoding='unicode')
        print(asset, f'{w}x{h}', 'elements', len(picked), 'defs', len(nd), f'origin=({x0:.3f},{y0:.3f})')

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
