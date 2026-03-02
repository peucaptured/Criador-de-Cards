#!/usr/bin/env python3
"""
TCG Tático — Asset Processor
Corta sprite sheets, remove fundos e salva assets individuais em client/assets/

Assets identificados:
  Custos.png               → 3 ícones: Metal (esq), Comida (centro), Madeira (dir)
  Icones Atributos.png     → 3 ícones: HP/gota (esq), DEF/escudo (centro), MOV/bota (dir)
  Moldura Cartas.png       → 3 molduras: creature (esq), ritual (centro), leader/equip (dir)
  Selos...png              → 3 selos: Ritual Rápido/raio (esq), Ritual Lento/ampulheta (centro), Líder/coroa (dir)
  Template Nome.png        → Placa do nome (única)
  Template número.png      → Círculo de custo (único)
  Texto Efeito.png         → Caixa de texto/efeito (única)
"""

import os, sys
from collections import deque
import numpy as np
from PIL import Image

ROOT     = os.path.join(os.path.dirname(__file__), '..')
SRC      = ROOT

DIRS = {
    'frames': os.path.join(ROOT, 'client/assets/frames'),
    'icons':  os.path.join(ROOT, 'client/assets/icons'),
    'seals':  os.path.join(ROOT, 'client/assets/seals'),
    'ui':     os.path.join(ROOT, 'client/assets/ui'),
}
for d in DIRS.values():
    os.makedirs(d, exist_ok=True)

# ─────────────────────────────────────────────────────────────────────────────
def load_rgba(name):
    path = os.path.join(SRC, name)
    return Image.open(path).convert('RGBA')

def flood_remove_bg(img, bg_threshold=35):
    """
    Remove o fundo conectado aos cantos (preto ou quase-preto).
    Usa BFS partindo das bordas para encontrar pixels de fundo.
    """
    arr = np.array(img, dtype=np.uint8)
    h, w = arr.shape[:2]

    # Máscara de pixels escuros
    r, g, b = arr[:,:,0], arr[:,:,1], arr[:,:,2]
    dark = (r < bg_threshold) & (g < bg_threshold) & (b < bg_threshold)

    # BFS a partir de todos os pixels das 4 bordas
    visited  = np.zeros((h, w), dtype=bool)
    bg_mask  = np.zeros((h, w), dtype=bool)

    queue = deque()
    def enqueue(x, y):
        if not visited[y, x] and dark[y, x]:
            visited[y, x] = True
            bg_mask[y, x] = True
            queue.append((x, y))

    for x in range(w):
        enqueue(x, 0); enqueue(x, h-1)
    for y in range(h):
        enqueue(0, y); enqueue(w-1, y)

    while queue:
        x, y = queue.popleft()
        for nx, ny in ((x+1,y),(x-1,y),(x,y+1),(x,y-1)):
            if 0 <= nx < w and 0 <= ny < h:
                enqueue(nx, ny)

    arr[bg_mask, 3] = 0
    return Image.fromarray(arr)

def remove_white_bg(img, threshold=230):
    """Remove fundo claro (branco) de imagem RGBA."""
    arr = np.array(img, dtype=np.uint8)
    r, g, b, a = arr[:,:,0], arr[:,:,1], arr[:,:,2], arr[:,:,3]
    light = (r > threshold) & (g > threshold) & (b > threshold)
    arr[light, 3] = 0
    return Image.fromarray(arr)

def auto_crop(img, margin=4):
    """Corta ao bounding box dos pixels não-transparentes."""
    arr = np.array(img)
    alpha = arr[:,:,3]
    rows = np.any(alpha > 5, axis=1)
    cols = np.any(alpha > 5, axis=0)
    if not rows.any():
        return img
    r0, r1 = np.where(rows)[0][[0,-1]]
    c0, c1 = np.where(cols)[0][[0,-1]]
    h, w = img.size[1], img.size[0]
    c0 = max(0, c0 - margin); r0 = max(0, r0 - margin)
    c1 = min(w, c1 + margin); r1 = min(h, r1 + margin)
    return img.crop((c0, r0, c1, r1))

def crop_thirds(img):
    """Divide a imagem em 3 partes iguais horizontalmente."""
    w, h = img.size
    t = w // 3
    return [
        img.crop((0,   0, t,   h)),
        img.crop((t,   0, t*2, h)),
        img.crop((t*2, 0, w,   h)),
    ]

def smart_split_3(img):
    """
    Divide em 3 itens encontrando as 2 colunas de menor 'conteudo' perto
    de 1/3 e 2/3 da largura (valley detection no projection do alpha).
    Muito mais robusto que detectar gaps absolutos.
    """
    arr      = np.array(img)
    col_proj = np.sum(arr[:,:,3].astype(float), axis=0)
    w, h     = img.size
    t        = w // 3
    win      = max(t // 4, 20)   # janela de busca em torno do terco esperado

    splits = []
    for expected in [t, 2 * t]:
        lo  = max(1, expected - win)
        hi  = min(w - 1, expected + win)
        seg = col_proj[lo:hi]
        splits.append(lo + int(np.argmin(seg)))

    s1, s2 = splits
    if s1 >= s2:                 # fallback seguro
        s1, s2 = t, 2 * t

    return [
        img.crop((0,  0, s1, h)),
        img.crop((s1, 0, s2, h)),
        img.crop((s2, 0, w,  h)),
    ]

def save(img, path, size=None, label=''):
    if size:
        img = img.resize(size, Image.LANCZOS)
    img.save(path, 'PNG')
    tag = f' → {label}' if label else ''
    print(f'  ✓ {os.path.relpath(path, ROOT):<45} {str(img.size)}{tag}')

def check_corner_alpha(img, margin=10):
    """Retorna True se o canto superior-esquerdo é transparente."""
    arr = np.array(img)
    return arr[:margin, :margin, 3].mean() < 10

# ─────────────────────────────────────────────────────────────────────────────
print('\n━━━ 1. CUSTOS (Metal / Comida / Madeira) ━━━')
custos = load_rgba('Custos.png')
print(f'  Dimensões originais: {custos.size}')
# Já é RGBA — checar se fundo é transparente ou preto
if check_corner_alpha(custos):
    print('  → fundo já transparente')
else:
    print('  → removendo fundo preto (flood-fill)')
    custos = flood_remove_bg(custos, bg_threshold=35)

# Custos: itens equidistantes — terços fixos são mais seguros que valley-detection
parts = crop_thirds(custos)
for part, name in zip(parts, ['metal', 'comida', 'madeira']):
    p = auto_crop(part)
    save(p, os.path.join(DIRS['icons'], f'{name}.png'), label=name)

# ─────────────────────────────────────────────────────────────────────────────
print('\n..2. ICONES DE ATRIBUTOS (HP / DEF / MOV)')
atribs = load_rgba('Icones Atributos.png')
print(f'  Dimensoes originais: {atribs.size}')

arr_corner = np.array(atribs)[:10, :10]
corner_r   = arr_corner[:,:,0].mean()
corner_a   = arr_corner[:,:,3].mean()
print(f'  Canto: R_medio={corner_r:.0f}, A_medio={corner_a:.0f}')

if corner_a < 10:
    print('  -> fundo ja transparente')
elif corner_r > 200:
    print('  -> removendo fundo branco (flood-fill a partir dos cantos brancos)')
    # Flood-fill com a cor branca
    arr_w = np.array(atribs, dtype=np.uint8)
    hw, ww = arr_w.shape[:2]
    r_ch, g_ch, b_ch = arr_w[:,:,0], arr_w[:,:,1], arr_w[:,:,2]
    white = (r_ch > 230) & (g_ch > 230) & (b_ch > 230)
    visited_w = np.zeros((hw, ww), dtype=bool)
    bg_mask_w = np.zeros((hw, ww), dtype=bool)
    queue_w = deque()
    def enqueue_w(x, y):
        if not visited_w[y,x] and white[y,x]:
            visited_w[y,x] = bg_mask_w[y,x] = True
            queue_w.append((x,y))
    for xi in range(0,ww,5):
        enqueue_w(xi,0); enqueue_w(xi,hw-1)
    for yi in range(0,hw,5):
        enqueue_w(0,yi); enqueue_w(ww-1,yi)
    while queue_w:
        x,y = queue_w.popleft()
        for nx,ny in ((x+1,y),(x-1,y),(x,y+1),(x,y-1)):
            if 0<=nx<ww and 0<=ny<hw: enqueue_w(nx,ny)
    arr_w[bg_mask_w, 3] = 0
    atribs = Image.fromarray(arr_w)
else:
    print('  -> removendo fundo preto (flood-fill)')
    atribs = flood_remove_bg(atribs, bg_threshold=35)

# Usar smart_split (detecta gap entre ícones) em vez de terços fixos
parts = smart_split_3(atribs)
for part, name in zip(parts, ['hp', 'def', 'mov']):
    p = auto_crop(part)
    save(p, os.path.join(DIRS['icons'], f'{name}.png'), label=name)

# ─────────────────────────────────────────────────────────────────────────────
print('\n..3. MOLDURAS DE CARTA (fundo como parte do design - sem remover)')
# As molduras SAO o fundo da carta — nao remover o fundo preto.
# Apenas cortar e escalar para 750x1050.
frames_img = load_rgba('Moldura Cartas.png')
print(f'  Dimensoes originais: {frames_img.size}')
# Remover apenas o preto PURO dos cantos externos (threshold muito baixo)
frames_img = flood_remove_bg(frames_img, bg_threshold=8)

frame_parts = crop_thirds(frames_img)
assignments = [
    ('creature',  frame_parts[0], 'Moldura Criatura  (caveiras + diamante)'),
    ('ritual',    frame_parts[1], 'Moldura Ritual    (gema vermelha)'),
    ('leader',    frame_parts[2], 'Moldura Lider     (ornamento circular + velas)'),
]
for fname, part, desc in assignments:
    p = auto_crop(part, margin=0)
    save(p, os.path.join(DIRS['frames'], f'{fname}.png'), size=(750, 1050), label=desc)

# Equipment reutiliza a moldura de Lider
import shutil
shutil.copy(
    os.path.join(DIRS['frames'], 'leader.png'),
    os.path.join(DIRS['frames'], 'equipment.png'),
)
print(f'  + frames/equipment.png (copia de leader)')

# ─────────────────────────────────────────────────────────────────────────────
print('\n━━━ 4. SELOS (Ritual Rápido / Ritual Lento / Líder) ━━━')
selos = load_rgba('Selos para Líderes, Ritual rapido e ritual lento.png')
print(f'  Dimensões originais: {selos.size}')
if check_corner_alpha(selos):
    print('  → fundo já transparente')
else:
    print('  → removendo fundo preto (flood-fill)')
    selos = flood_remove_bg(selos, bg_threshold=30)

seal_parts = smart_split_3(selos)
seal_info = [
    ('rapido', 'Raio metálico  → Ritual Rápido'),
    ('lento',  'Ampulheta      → Ritual Lento'),
    ('lider',  'Coroa dourada  → Líder'),
]
for part, (name, desc) in zip(seal_parts, seal_info):
    p = auto_crop(part)
    save(p, os.path.join(DIRS['seals'], f'{name}.png'), label=desc)

# ─────────────────────────────────────────────────────────────────────────────
print('\n━━━ 5. TEMPLATE NOME (placa do nome) ━━━')
nome = load_rgba('Template Nome.png')
print(f'  Dimensões originais: {nome.size}')
nome = flood_remove_bg(nome, bg_threshold=30)
nome = auto_crop(nome)
save(nome, os.path.join(DIRS['ui'], 'nameplate.png'), label='Placa do nome')

# ─────────────────────────────────────────────────────────────────────────────
print('\n━━━ 6. TEMPLATE NÚMERO (círculo de custo) ━━━')
numero = load_rgba('Template número.png')
print(f'  Dimensões originais: {numero.size}')
numero = flood_remove_bg(numero, bg_threshold=30)
numero = auto_crop(numero)
save(numero, os.path.join(DIRS['ui'], 'cost_circle.png'), label='Círculo de custo')

# ─────────────────────────────────────────────────────────────────────────────
print('\n━━━ 7. TEXTO EFEITO (caixa de texto) ━━━')
efeito = load_rgba('Texto Efeito.png')
print(f'  Dimensões originais: {efeito.size}')
efeito = flood_remove_bg(efeito, bg_threshold=30)
efeito = auto_crop(efeito)
save(efeito, os.path.join(DIRS['ui'], 'textbox.png'), label='Caixa de efeito')

print('\n✅ Todos os assets processados com sucesso!\n')
