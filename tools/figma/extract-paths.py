"""Generic SVG → [[d, fill], ...] (document order). Works for flat Figma exports (paths with fill, no transforms).
Usage: python3 -I tools/figma/extract-paths.py <in.svg> <out.json>
"""
import json, sys, xml.etree.ElementTree as ET

NS = '{http://www.w3.org/2000/svg}'
root = ET.parse(sys.argv[1]).getroot()
vb = [float(v) for v in root.get('viewBox', '0 0 0 0').split()]
paths = []
for p in root.iter(NS + 'path'):
    if p.get('transform'):
        raise SystemExit(f'path has transform, flatten it in Figma first: {p.get("d")[:40]}')
    fill = p.get('fill')
    if fill and fill != 'none' and p.get('d'):
        paths.append([p.get('d'), fill])
json.dump({'viewBox': vb, 'paths': paths}, open(sys.argv[2], 'w'), ensure_ascii=False)
print('paths', len(paths), 'viewBox', vb)
