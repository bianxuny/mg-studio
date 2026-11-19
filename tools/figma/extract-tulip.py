"""Tulip SVG (12×19.1) → src/epic/tulip.json: [[d, fill], ...] in original layer order.
Layer groups (by index): 0-1 stem · 2-3 left leaf · 4-5 right leaf · 6-11 back petals · 12 bowl · 13-15 inner · 16-21 front petals
Usage: python3 -I scripts/extract-tulip.py figma-source/tulip.svg src/epic/tulip.json"""
import json, sys, xml.etree.ElementTree as ET
NS = '{http://www.w3.org/2000/svg}'
paths = [[p.get('d'), p.get('fill')] for p in ET.parse(sys.argv[1]).getroot().iter(NS + 'path')]
assert len(paths) == 22 and paths[12][1] == '#002D9C', [p[1] for p in paths]
json.dump(paths, open(sys.argv[2], 'w'))
print('tulip layers', len(paths))
