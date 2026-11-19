"""Extract the falling capsule (frame 584:101323, top pill) from the Figma SVG export, unchanged.

Output web/src/epic/pill.json:
  left/right: standalone SVG (glass/highlight layers only, original frame coordinates)
  clipL/clipR: half outlines (for clipping the digits)
  digits: [side, pathD, fill, opacity]  -- the 800 original 0/1 glyphs, animated in code
Usage: python3 -I scripts/extract-pill.py figma-source/frame-584-101323.svg src/epic/pill.json
"""
import json, re, sys, xml.etree.ElementTree as ET

NS = 'http://www.w3.org/2000/svg'
XL = 'http://www.w3.org/1999/xlink'
ET.register_namespace('', NS); ET.register_namespace('xlink', XL)
VIEW = (62.0, 62.5, 41.5, 21.0)   # pill bounds 64.28–100.72 × 65.02–80.98, padded

def refs(el):
    s = ET.tostring(el, encoding='unicode')
    return set(re.findall(r'url\(#([^)]+)\)', s)) | set(re.findall(r'href="#([^"]+)"', s))

def main(src, out):
    root = ET.parse(src).getroot()
    defs = root.find(f'{{{NS}}}defs')
    byid = {e.get('id'): e for e in defs.iter() if e.get('id')}
    ch = list(root.find(f'{{{NS}}}g'))
    isdigit = lambda e: e.tag == f'{{{NS}}}path' and (e.get('fill') or '').startswith('#00')
    # 结构：[1..8] 左半图层, [9..408] 左数字, [409..420] 右半图层, [421..820] 右数字
    groups, cur, mode = [], [], None
    for e in ch[1:]:
        m = 'd' if isdigit(e) else 'l'
        if m != mode and cur: groups.append((mode, cur)); cur = []
        mode = m; cur.append(e)
        if len(groups) == 4: break
    groups = groups[:4]
    assert [g[0] for g in groups] == ['l', 'd', 'l', 'd'] and len(groups[1][1]) == 400 == len(groups[3][1]), [(g[0], len(g[1])) for g in groups]

    def half_svg(elems, outline_id):
        x, y, w, h = VIEW
        svg = ET.Element(f'{{{NS}}}svg', {'width': str(w * 40), 'height': str(h * 40), 'viewBox': f'{x} {y} {w} {h}', 'fill': 'none'})
        # lighten 混合在 Figma 里叠在白底上；独立图片里垫一层白，结果与 Figma 一致
        ET.SubElement(svg, f'{{{NS}}}use', {f'{{{XL}}}href': f'#{outline_id}', 'fill': 'white'})
        for e in elems: svg.append(ET.fromstring(ET.tostring(e)))
        need, seen, nd = set().union(*[refs(e) for e in elems]) | {outline_id}, set(), ET.SubElement(svg, f'{{{NS}}}defs')
        local = {c.get('id') for e in elems for c in e.iter() if c.get('id')}
        while need:
            i = need.pop()
            if i in seen or i in local or i not in byid: continue
            seen.add(i); nd.append(ET.fromstring(ET.tostring(byid[i]))); need |= refs(byid[i])
        return ET.tostring(svg, encoding='unicode')

    data = {
        'view': VIEW, 'center': [82.5, 73.0], 'angle': -8,
        'left': half_svg(groups[0][1], 'stroke0_19_6828'),
        'right': half_svg(groups[2][1], 'stroke4_19_6828'),
        'clipL': byid['stroke0_19_6828'].get('d'), 'clipR': byid['stroke4_19_6828'].get('d'),
        'digits': [[s, e.get('d'), e.get('fill'), float(e.get('opacity', 1))] for s, gi in ((-1, 1), (1, 3)) for e in groups[gi][1]],
    }
    json.dump(data, open(out, 'w'), ensure_ascii=False)
    print('digits', len(data['digits']), 'left', len(data['left']), 'right', len(data['right']))

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
