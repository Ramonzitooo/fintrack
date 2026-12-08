#!/usr/bin/env python3
"""Gera os icones PNG do PWA FinTrack a partir de public/icon.svg.

Uso:
    pip install cairosvg
    python scripts/generate-icons.py

Saidas em public/icons/:
    icon-192.png          - proposito "any" (atalhos, omnibox, splash)
    icon-512.png          - proposito "any" em alta resolucao
    icon-maskable-192.png - proposito "maskable" (zona de segura de 80%)
    icon-maskable-512.png - proposito "maskable" em alta resolucao
    apple-touch-icon.png  - icone iOS/tela de inicio (180x180, sem transparencia)
"""
import os

import cairosvg

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ICON_DIR = os.path.join(BASE, 'public', 'icons')
os.makedirs(ICON_DIR, exist_ok=True)

with open(os.path.join(BASE, 'public', 'icon.svg'), encoding='utf8') as fh:
    src = fh.read()

# Indentidade visual: fundo verde institucional + escudo com checkmark.
GREEN_BG = '<rect width="512" height="512" fill="#006D44" />'
if GREEN_BG not in src:
    raise SystemExit('public/icon.svg nao contem o fundo esperado; revise o script.')

# Icone "any": SVG original (fundo cheio + escudo centralizado).
any_svg = src

# Icone "maskable": o fundo continua full-bleed, mas o escudo e reduzido para
# caber na zona de seguranca circular de 80% exigida pelo Android/adaptive icons.
maskable_svg = src.replace(
    GREEN_BG,
    GREEN_BG
    + '<g transform="translate(256,256) scale(0.78) translate(-256,-256)">',
).replace('</svg>', '</g></svg>')

OUTPUTS = [
    ('icon-192.png', any_svg, 192),
    ('icon-512.png', any_svg, 512),
    ('icon-maskable-192.png', maskable_svg, 192),
    ('icon-maskable-512.png', maskable_svg, 512),
    ('apple-touch-icon.png', any_svg, 180),
]

for name, svg, size in OUTPUTS:
    target = os.path.join(ICON_DIR, name)
    cairosvg.svg2png(
        bytestring=svg.encode('utf8'),
        write_to=target,
        output_width=size,
        output_height=size,
    )
    print(f'gerado: public/icons/{name} ({size}x{size})')

print('Concluido: 5 icones PNG gerados em public/icons/.')
