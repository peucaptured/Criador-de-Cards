/* ═══════════════════════════════════════════════════════════════
   CardRenderer – Canvas 2D  (pure HTML5 Canvas, no Konva)
   Layer pipeline: background → frame → art(clipped) → overlays
   Native canvas: 750 × 1050 px   CSS transform = preview zoom
   Export: same pipeline at pixelRatio 2× for crisp PNG
   ═══════════════════════════════════════════════════════════════ */

'use strict';

const CARD_W = 750;
const CARD_H = 1050;
const ASSET_BASE = '/assets';

/* ─── Sprite-sheet coordinates ──────────────────────────────────────────────
   Custos.png (2816×1536):           metal | comida | madeira
   icones Hp Mov e Def.png (2816×1536): hp  | mov   | def          */
const SPRITES = {
  costs: {
    metal:   { sx: 0,    sy: 0, sw: 751,  sh: 1536 },
    comida:  { sx: 751,  sy: 0, sw: 938,  sh: 1536 },
    madeira: { sx: 1689, sy: 0, sw: 1127, sh: 1536 },
  },
  stats: {
    hp:  { sx: 0,    sy: 0, sw: 751,  sh: 1536 },
    mov: { sx: 751,  sy: 0, sw: 938,  sh: 1536 },
    def: { sx: 1689, sy: 0, sw: 1127, sh: 1536 },
  },
};

/* ─── Colour themes ─────────────────────────────────────────────────────── */
const THEMES = {
  creature: {
    cardBg:'#150e04',     accent:'#D4922A',    nameText:'#FFE4B0',
    effectText:'#D4C088', nameBg:'#2e1a00ee',
    contentBg:'#1e1206',  // panel behind attacks/text
    attackBg:'#2e1a08',   attackBorder:'#C07830',
    effectBg:'#221508',   effectBorder:'#7A4E18',
    footerBg:'#1a1004',   footerBorder:'#D09030',
    labelDim:'rgba(255,200,100,0.6)', catBg:'#7a4008cc', catText:'#FFD080',
  },
  equipment: {
    cardBg:'#080e1c',     accent:'#6090C0',    nameText:'#C0D8FF',
    effectText:'#C0D4F0', nameBg:'#0a1a30ee',
    contentBg:'#0e1828',
    attackBg:'#162030',   attackBorder:'#6090B8',
    effectBg:'#0c1622',   effectBorder:'#4A6890',
    footerBg:'#0a1220',   footerBorder:'#6090C0',
    labelDim:'rgba(140,190,255,0.6)', catBg:'#1a3860cc', catText:'#90C8FF',
  },
  ritual: {
    cardBg:'#0c0418',     accent:'#9840E0',    nameText:'#E0C0FF',
    effectText:'#D8B8FF', nameBg:'#180630ee',
    contentBg:'#150528',
    attackBg:'#200840',   attackBorder:'#8040B8',
    effectBg:'#160430',   effectBorder:'#6030A0',
    footerBg:'#100320',   footerBorder:'#9840D0',
    labelDim:'rgba(180,120,255,0.6)', catBg:'#4a1060cc', catText:'#D090FF',
  },
  leader: {
    cardBg:'#100c02',     accent:'#E0C000',    nameText:'#FFF080',
    effectText:'#E8D880', nameBg:'#1e1600ee',
    contentBg:'#181200',
    attackBg:'#201800',   attackBorder:'#B09000',
    effectBg:'#181200',   effectBorder:'#806800',
    footerBg:'#100c00',   footerBorder:'#C8A000',
    labelDim:'rgba(230,200,80,0.6)', catBg:'#604800cc', catText:'#FFE040',
  },
};

/* ─── Faction colours ────────────────────────────────────────────────────── */
const FACTION_COLORS = {
  vardo:'#cc2222', misterios:'#8822dd', markath:'#1a8822',
  darytos:'#1144cc', animaria:'#994422', neutral:'#666677',
};

/* ─── Category labels ────────────────────────────────────────────────────── */
const CAT_LABELS = { creature:'CRIATURA', equipment:'EQUIPAMENTO', ritual:'RITUAL', leader:'LÍDER' };
const CAT_SHORT  = { creature:'CRIA', equipment:'EQUI', ritual:'RITU', leader:'LÍDE' };

/* ─── Layout zones (750 × 1050 card-space) ──────────────────────────────── */
/*
  Nameplate:  top strip with name + cost badge
  Art window: large area below nameplate (frame drawn first, art on top)
  Content:    attacks + text box
  Footer:     HP / DEF / MOV – INSIDE card (y + h = 1050)
*/
const L = {
  nameplate:  { x: 14, y: 10, w: 722, h: 76 },
  catPill:    { x: 14, y: 10, w: 68,  h: 76 },

  // Cost badge floats top-right, overlapping nameplate/art
  costCircle: { x: 634, y: 8,  w: 104, h: 104 },
  resources:  { x: 640, y: 118, w: 92, iconH: 56, gap: 5 },

  // Art windows – drawn ON TOP of frame (full width inside border)
  art: {
    creature:  { x: 14, y: 88,  w: 722, h: 382 },
    equipment: { x: 14, y: 88,  w: 722, h: 370 },
    ritual:    { x: 14, y: 88,  w: 722, h: 290 },
    leader:    { x: 14, y: 88,  w: 722, h: 290 },
  },

  // Divider line between art and content
  dividerY: { creature: 470, equipment: 458, ritual: 378, leader: 378 },

  // Stats footer: ABOVE the frame's bottom ornament (which occupies ~y=910–1050)
  footer:    { y: 840, h: 96 },   // ends at y=936, safely above the bottom ornament
  statSlots: [
    { cx: 122, key: 'hp',      iconKey: 'hp',  label: 'HP',  glow: '#ff6666', bg: 'rgba(120,0,0,0.92)'   },
    { cx: 375, key: 'defense', iconKey: 'def', label: 'DEF', glow: '#6699ff', bg: 'rgba(0,30,100,0.92)'  },
    { cx: 628, key: 'mov',     iconKey: 'mov', label: 'MOV', glow: '#66dd66', bg: 'rgba(0,80,20,0.92)'   },
  ],
};

/* ══════════════════════════════════════════════════════════════════════════
   UTILITY FUNCTIONS
   ══════════════════════════════════════════════════════════════════════════ */

function loadImage(src) {
  return new Promise(resolve => {
    if (!src) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload  = () => resolve(img);
    img.onerror = () => { console.warn('[renderer] failed:', src); resolve(null); };
    img.src = src;
  });
}

/** Rounded-rect path (no fill/stroke; caller does that) */
function roundRect(ctx, x, y, w, h, r) {
  if (typeof r === 'number') r = [r, r, r, r];
  const [tl, tr, br, bl] = r.map(v => Math.min(v, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + tl, y);
  ctx.lineTo(x + w - tr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + tr);
  ctx.lineTo(x + w, y + h - br);
  ctx.quadraticCurveTo(x + w, y + h, x + w - br, y + h);
  ctx.lineTo(x + bl, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - bl);
  ctx.lineTo(x, y + tl);
  ctx.quadraticCurveTo(x, y, x + tl, y);
  ctx.closePath();
}

/** Cover-fit + clip: fills zone, preserves aspect, clips overflow.
 *  offsetX/Y pan the art, zoom > 1 scales beyond cover. */
function drawCoverClipped(ctx, img, x, y, w, h, offsetX = 0, offsetY = 0, zoom = 1) {
  if (!img) return;
  const iw = img.naturalWidth  || img.width  || w;
  const ih = img.naturalHeight || img.height || h;
  const s  = Math.max(w / iw, h / ih) * Math.max(1, zoom);
  const dw = iw * s;
  const dh = ih * s;
  const dx = x + (w - dw) / 2 + offsetX;
  const dy = y + (h - dh) / 2 + offsetY;

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.drawImage(img, dx, dy, dw, dh);
  ctx.restore();
}

/** Contain-fit inside rect preserving aspect ratio */
function drawContain(ctx, img, x, y, w, h, alpha = 1) {
  if (!img) return;
  const iw = img.naturalWidth  || img.width  || w;
  const ih = img.naturalHeight || img.height || h;
  const s  = Math.min(w / iw, h / ih);
  const dw = iw * s, dh = ih * s;
  const dx = x + (w - dw) / 2;
  const dy = y + (h - dh) / 2;
  ctx.save();
  if (alpha < 1) ctx.globalAlpha = alpha;
  ctx.drawImage(img, dx, dy, dw, dh);
  ctx.restore();
}

/** Draw a sprite-sheet slice, contain-fit into target area */
function drawSprite(ctx, sheet, sp, dx, dy, dw, dh, alpha = 1) {
  if (!sheet || !sp) return;
  const s   = Math.min(dw / sp.sw, dh / sp.sh);
  const fw  = sp.sw * s, fh = sp.sh * s;
  const ox  = dx + (dw - fw) / 2;
  const oy  = dy + (dh - fh) / 2;
  ctx.save();
  if (alpha < 1) ctx.globalAlpha = alpha;
  ctx.drawImage(sheet, sp.sx, sp.sy, sp.sw, sp.sh, ox, oy, fw, fh);
  ctx.restore();
}

/** Auto-shrink font until text fits maxWidth */
function fitFontSize(ctx, text, maxWidth, fontFn, maxSize, minSize = 12) {
  let size = maxSize;
  ctx.font = fontFn(size);
  while (size > minSize && ctx.measureText(text).width > maxWidth) {
    size -= 0.5;
    ctx.font = fontFn(size);
  }
  return size;
}

/** Word-wrap → array of lines */
function wrapText(ctx, text, maxWidth) {
  if (!text) return [];
  const words = text.replace(/\n/g, ' \n ').split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    if (word === '\n') { lines.push(line); line = ''; continue; }
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line); line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** Draw left-aligned wrapped text; returns Y after last line */
function drawWrappedText(ctx, text, x, y, maxW, lineH, maxY) {
  for (const line of wrapText(ctx, text, maxW)) {
    if (y + lineH > maxY) break;
    ctx.fillText(line, x, y);
    y += lineH;
  }
  return y;
}

/* ══════════════════════════════════════════════════════════════════════════
   CardRenderer CLASS
   ══════════════════════════════════════════════════════════════════════════ */

class CardRenderer {
  constructor(scalerId, initialScale = 0.55) {
    const scaler = document.getElementById(scalerId)
                || document.getElementById('canvas-scaler');
    this._scaler = scaler;

    this.canvas = document.getElementById('card-canvas');
    if (!this.canvas) {
      this.canvas = document.createElement('canvas');
      this.canvas.id = 'card-canvas';
      scaler.appendChild(this.canvas);
    }
    this.canvas.width  = CARD_W;
    this.canvas.height = CARD_H;
    this.ctx = this.canvas.getContext('2d');

    this.artImageEl  = null;
    this.currentCard = null;
    this._assets     = {};
    this._assetsReady = this._loadAssets();

    this._applyScale(initialScale);
  }

  /* ── Assets ─────────────────────────────────────────────────────────── */
  async _loadAssets() {
    const B = ASSET_BASE;
    const pairs = [
      ['frames.creature',  `${B}/frames/creature.png`],
      ['frames.equipment', `${B}/frames/equipment.png`],
      ['frames.ritual',    `${B}/frames/ritual.png`],
      ['frames.leader',    `${B}/frames/leader.png`],
      ['ui.nameplate',     `${B}/ui/nameplate.png`],
      ['ui.costCircle',    `${B}/ui/cost_circle.png`],
      ['ui.textbox',       `${B}/ui/textbox.png`],
      ['seals.rapido',     `${B}/seals/rapido.png`],
      ['seals.lento',      `${B}/seals/lento.png`],
      ['seals.lider',      `${B}/seals/lider.png`],
      ['sheets.costs',     `${B}/source/custos.png`],
      ['sheets.stats',     `${B}/source/icons_stats.png`],
    ];
    const imgs = await Promise.all(pairs.map(([, src]) => loadImage(src)));
    pairs.forEach(([key], i) => {
      const [ns, name] = key.split('.');
      if (!this._assets[ns]) this._assets[ns] = {};
      this._assets[ns][name] = imgs[i];
    });
    await document.fonts.ready;
  }

  /* ── CSS-transform zoom (canvas stays 750×1050 native pixels) ──────── */
  _applyScale(scale) {
    this._scale = scale;
    const sw = Math.round(CARD_W * scale);
    const sh = Math.round(CARD_H * scale);
    this.canvas.style.transform       = `scale(${scale})`;
    this.canvas.style.transformOrigin = 'top left';
    this.canvas.style.display         = 'block';
    // Collapse excess layout space so container matches visual size
    this.canvas.style.marginRight  = (sw - CARD_W) + 'px';
    this.canvas.style.marginBottom = (sh - CARD_H) + 'px';
    if (this._scaler) {
      this._scaler.style.width  = sw + 'px';
      this._scaler.style.height = sh + 'px';
    }
  }

  setDisplayWidth(w) { this._applyScale(w / CARD_W); }

  /* ── Art image ──────────────────────────────────────────────────────── */
  async setArtImage(src) {
    this.artImageEl = await loadImage(src);
    if (this.currentCard) this.render(this.currentCard);
  }

  clearArt() {
    this.artImageEl = null;
    if (this.currentCard) this.render(this.currentCard);
  }

  /* ── Render (preview) ───────────────────────────────────────────────── */
  async render(card) {
    this.currentCard = card;
    await this._assetsReady;
    renderCardToCanvas(card, this.ctx, this._assets, {
      artImage:   this.artImageEl,
      artOffsetX: card?.artOffsetX ?? 0,
      artOffsetY: card?.artOffsetY ?? 0,
      artZoom:    card?.artZoom    ?? 1,
    });
  }

  /* ── Export PNG (same pipeline at 2× pixel density) ────────────────── */
  exportDataURL(pixelRatio = 2) {
    const oc  = document.createElement('canvas');
    oc.width  = CARD_W * pixelRatio;
    oc.height = CARD_H * pixelRatio;
    const octx = oc.getContext('2d');
    octx.scale(pixelRatio, pixelRatio);
    renderCardToCanvas(this.currentCard, octx, this._assets, {
      artImage:   this.artImageEl,
      artOffsetX: this.currentCard?.artOffsetX ?? 0,
      artOffsetY: this.currentCard?.artOffsetY ?? 0,
      artZoom:    this.currentCard?.artZoom    ?? 1,
    });
    return oc.toDataURL('image/png');
  }
}

/* ══════════════════════════════════════════════════════════════════════════
   MAIN RENDER PIPELINE
   Layer order (bottom → top):
     1. Solid card background
     2. Frame PNG  (ornamental border + interior texture)
     3. Art image  (cover-fit, clipped to art window — ON TOP of frame)
     4. Art gradient fade (bottom edge of art zone → content area)
     5. Nameplate overlay
     6. Cost badge + resource icons (float over art/nameplate)
     7. Type-specific content (attacks, text, seals)
     8. Stats footer
     9. Card-ID watermark
   ══════════════════════════════════════════════════════════════════════════ */

function renderCardToCanvas(card, ctx, assets, opts = {}) {
  if (!card) { ctx.clearRect(0, 0, CARD_W, CARD_H); return; }

  const cat   = card.category || 'creature';
  const theme = THEMES[cat] || THEMES.creature;
  const { artImage, artOffsetX = 0, artOffsetY = 0, artZoom = 1 } = opts;
  const artZone = L.art[cat] || L.art.creature;

  ctx.clearRect(0, 0, CARD_W, CARD_H);

  /* 1 ── CARD BACKGROUND ───────────────────────────────────────────────── */
  ctx.save();
  roundRect(ctx, 0, 0, CARD_W, CARD_H, [20, 20, 20, 20]);
  ctx.fillStyle = theme.cardBg;
  ctx.fill();
  ctx.restore();

  /* 2 ── FRAME (decorative border + interior texture) ─────────────────── */
  const frameImg = assets.frames?.[cat];
  if (frameImg) {
    ctx.drawImage(frameImg, 0, 0, CARD_W, CARD_H);
  } else {
    // Fallback: gradient border
    ctx.save();
    roundRect(ctx, 0, 0, CARD_W, CARD_H, [20, 20, 20, 20]);
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth   = 10;
    ctx.stroke();
    ctx.restore();
  }

  /* 3 ── ART (on top of frame, clipped to art window) ─────────────────── */
  if (artImage) {
    drawCoverClipped(ctx, artImage,
      artZone.x, artZone.y, artZone.w, artZone.h,
      artOffsetX, artOffsetY, artZoom);
  } else {
    // Art placeholder with subtle texture
    ctx.save();
    ctx.beginPath();
    ctx.rect(artZone.x, artZone.y, artZone.w, artZone.h);
    ctx.clip();
    const ph = ctx.createLinearGradient(artZone.x, artZone.y, artZone.x, artZone.y + artZone.h);
    ph.addColorStop(0, 'rgba(40,30,20,0.5)');
    ph.addColorStop(1, 'rgba(10,8,5,0.8)');
    ctx.fillStyle = ph;
    ctx.fillRect(artZone.x, artZone.y, artZone.w, artZone.h);
    ctx.font = '600 22px Arial';
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('[ Sem arte ]', artZone.x + artZone.w / 2, artZone.y + artZone.h / 2);
    ctx.restore();
  }

  /* 4 ── ART GRADIENT FADE + CONTENT PANEL ────────────────────────────── */
  // Gradient at bottom of art zone for smooth transition
  {
    const fadeH = Math.min(110, artZone.h * 0.28);
    const gy    = artZone.y + artZone.h - fadeH;
    const grad  = ctx.createLinearGradient(0, gy, 0, artZone.y + artZone.h);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, theme.cardBg + 'FF');
    ctx.fillStyle = grad;
    ctx.fillRect(artZone.x, gy, artZone.w, fadeH + 2);
  }
  // Solid content panel (art bottom → stats footer): makes attacks/text legible
  {
    const panelY = artZone.y + artZone.h;
    const panelH = L.footer.y - panelY + 2;
    ctx.save();
    // Dark tinted panel over the stone frame texture
    ctx.fillStyle = (theme.contentBg || theme.cardBg) + 'F8';
    ctx.fillRect(14, panelY, CARD_W - 28, panelH);
    // Subtle top border
    ctx.strokeStyle = (theme.accent || '#888') + '66';
    ctx.lineWidth   = 1.5;
    ctx.beginPath();
    ctx.moveTo(14, panelY);
    ctx.lineTo(CARD_W - 14, panelY);
    ctx.stroke();
    ctx.restore();
  }

  /* 5 ── NAMEPLATE ─────────────────────────────────────────────────────── */
  _drawNamePlate(ctx, card, assets, theme);

  /* 6 ── COST BADGE + RESOURCE ICONS ──────────────────────────────────── */
  _drawCostArea(ctx, card, assets, theme);

  /* 7 ── TYPE-SPECIFIC CONTENT ─────────────────────────────────────────── */
  switch (cat) {
    case 'creature':  _drawCreatureContent(ctx, card, assets, theme);  break;
    case 'equipment': _drawEquipmentContent(ctx, card, assets, theme); break;
    case 'ritual':    _drawRitualContent(ctx, card, assets, theme);    break;
    case 'leader':    _drawLeaderContent(ctx, card, assets, theme);    break;
  }

  /* 8 ── STATS FOOTER (creature + leader) ─────────────────────────────── */
  if (cat === 'creature' || cat === 'leader') {
    _drawStatsFooter(ctx, card, assets, theme);
  }

  /* 9 ── WATERMARK ────────────────────────────────────────────────────── */
  ctx.save();
  ctx.font         = '10px monospace';
  ctx.fillStyle    = 'rgba(255,255,255,0.12)';
  ctx.textAlign    = 'right';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(`#${card.id || '???'}`, CARD_W - 12, CARD_H - 8);
  ctx.restore();
}

/* ── Nameplate ───────────────────────────────────────────────────────────── */
function _drawNamePlate(ctx, card, assets, theme) {
  const { x, y, w, h } = L.nameplate;
  ctx.save();

  // Background – semi-transparent dark band
  const npImg = assets.ui?.nameplate;
  if (npImg) {
    ctx.drawImage(npImg, x, y, w, h);
  } else {
    roundRect(ctx, x, y, w, h, [10, 10, 4, 4]);
    ctx.fillStyle = theme.nameBg || 'rgba(0,0,0,0.82)';
    ctx.fill();
    ctx.strokeStyle = (theme.accent || '#888') + '66';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // Category pill (left strip)
  const cp = L.catPill;
  roundRect(ctx, cp.x, cp.y, cp.w, cp.h, [10, 0, 0, 4]);
  ctx.fillStyle = theme.catBg || 'rgba(80,40,0,0.8)';
  ctx.fill();

  // Category short label
  ctx.font = `bold 12px "Roboto Condensed", Arial, sans-serif`;
  ctx.fillStyle    = theme.catText || '#FFD080';
  ctx.textAlign    = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(CAT_SHORT[card.category] || '???', cp.x + cp.w / 2, cp.y + cp.h / 2 - 10);

  // Faction badge (lower strip of category pill)
  const fac      = card.faction || 'neutral';
  const facColor = FACTION_COLORS[fac] || '#666';
  const facLabel = fac.substring(0, 4).toUpperCase();
  ctx.fillStyle = facColor + 'cc';
  roundRect(ctx, cp.x + 4, cp.y + cp.h - 24, cp.w - 8, 18, 4);
  ctx.fill();
  ctx.font         = `bold 9px Arial`;
  ctx.fillStyle    = '#fff';
  ctx.textAlign    = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(facLabel, cp.x + cp.w / 2, cp.y + cp.h - 15);

  // Card name – auto-fit, centered in nameplate
  const nameX  = x + cp.w + 8;
  const nameW  = w - cp.w - 14;
  const name   = card.name || 'Sem Nome';
  const nameFn = sz => `700 ${sz}px "Cinzel", "Times New Roman", serif`;
  ctx.shadowColor   = 'rgba(0,0,0,0.9)';
  ctx.shadowBlur    = 6;
  ctx.shadowOffsetX = 1;
  ctx.shadowOffsetY = 1;
  fitFontSize(ctx, name, nameW, nameFn, 28, 14);
  ctx.fillStyle    = theme.nameText || '#fff';
  ctx.textAlign    = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name, nameX + nameW / 2, y + h / 2);
  ctx.shadowColor = 'transparent';

  ctx.restore();
}

/* ── Cost badge + resource icons ─────────────────────────────────────────── */
function _drawCostArea(ctx, card, assets, theme) {
  if (!card.cost) return;
  ctx.save();

  const cc = L.costCircle;

  // Cost circle (only if cost.number > 0)
  const costNum = card.cost.number ?? 0;
  if (costNum > 0) {
    const circleImg = assets.ui?.costCircle;
    if (circleImg) {
      drawContain(ctx, circleImg, cc.x, cc.y, cc.w, cc.h);
    } else {
      ctx.beginPath();
      ctx.arc(cc.x + cc.w / 2, cc.y + cc.h / 2, cc.w / 2, 0, Math.PI * 2);
      const g = ctx.createRadialGradient(
        cc.x + cc.w / 2, cc.y + cc.h / 2, 0,
        cc.x + cc.w / 2, cc.y + cc.h / 2, cc.w / 2);
      g.addColorStop(0, '#FFE060');
      g.addColorStop(0.7, '#C8A000');
      g.addColorStop(1, '#806600');
      ctx.fillStyle = g;
      ctx.fill();
    }
    // Number
    const numStr = String(costNum);
    const fs     = numStr.length > 1 ? 28 : 36;
    ctx.font         = `900 ${fs}px Arial`;
    ctx.fillStyle    = '#1a0e00';
    ctx.textAlign    = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor  = 'rgba(255,200,0,0.4)';
    ctx.shadowBlur   = 4;
    ctx.fillText(numStr, cc.x + cc.w / 2, cc.y + cc.h / 2 + 2);
    ctx.shadowColor = 'transparent';
  }

  // Resource icons (stacked below cost circle)
  const res   = L.resources;
  const sheet = assets.sheets?.costs;
  let iy = res.y;
  const resources = card.cost?.resources || {};
  const RCOL = { metal:'#909090', comida:'#3a8a3a', madeira:'#7a4218' };

  Object.entries(resources).forEach(([type, count]) => {
    if (!count || count <= 0) return;
    const sp = SPRITES.costs[type];

    // Icon background pill
    ctx.save();
    roundRect(ctx, res.x, iy, res.w, res.iconH, 8);
    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.fill();
    ctx.strokeStyle = (RCOL[type] || '#888') + '88';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    // Icon
    if (sp && sheet) {
      drawSprite(ctx, sheet, sp, res.x + 2, iy + 2, res.iconH - 4, res.iconH - 4, 0.95);
    } else {
      ctx.beginPath();
      ctx.arc(res.x + res.iconH / 2, iy + res.iconH / 2, res.iconH / 2 - 4, 0, Math.PI * 2);
      ctx.fillStyle = RCOL[type] || '#666';
      ctx.fill();
    }

    // Count badge (right side of icon row)
    ctx.save();
    roundRect(ctx, res.x + res.iconH, iy + 8, res.w - res.iconH, res.iconH - 16, 5);
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fill();
    ctx.font         = `bold 18px Arial`;
    ctx.fillStyle    = '#fff';
    ctx.textAlign    = 'center';
    ctx.textBaseline = 'middle';
    const cx = res.x + res.iconH + (res.w - res.iconH) / 2;
    ctx.fillText(String(count), cx, iy + res.iconH / 2);
    ctx.restore();

    iy += res.iconH + res.gap;
  });

  ctx.restore();
}

/* ── Stats footer (HP / DEF / MOV) ──────────────────────────────────────── */
function _drawStatsFooter(ctx, card, assets, theme) {
  const fy = L.footer.y, fh = L.footer.h;
  ctx.save();

  // Footer band
  roundRect(ctx, 14, fy, CARD_W - 28, fh, [8, 8, 8, 8]);
  ctx.fillStyle = theme.footerBg || 'rgba(0,0,0,0.94)';
  ctx.fill();
  ctx.strokeStyle = (theme.footerBorder || '#888') + '88';
  ctx.lineWidth = 1.5;
  ctx.stroke();


  const sheet = assets.sheets?.stats;

  L.statSlots.forEach(slot => {
    const bw = 110, bh = 90;
    const bx  = slot.cx - bw / 2;
    const by  = fy + (fh - bh) / 2;
    const sp  = SPRITES.stats[slot.iconKey];
    const val = card.stats?.[slot.key] != null ? card.stats[slot.key] : '—';

    // Badge background with glow
    ctx.save();
    roundRect(ctx, bx, by, bw, bh, 12);
    ctx.fillStyle   = slot.bg;
    ctx.fill();
    ctx.strokeStyle = slot.glow + '77';
    ctx.lineWidth   = 2;
    ctx.stroke();

    // Glow effect (outer shadow)
    ctx.shadowColor   = slot.glow;
    ctx.shadowBlur    = 8;
    ctx.lineWidth     = 1;
    ctx.stroke();
    ctx.shadowBlur    = 0;

    // Stat icon (upper portion of badge)
    const iconSize = 32;
    if (sp && sheet) {
      drawSprite(ctx, sheet, sp, bx + (bw - iconSize) / 2, by + 6, iconSize, iconSize, 0.9);
    } else {
      ctx.font         = `bold 11px Arial`;
      ctx.fillStyle    = slot.glow;
      ctx.textAlign    = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(slot.label, bx + bw / 2, by + 18);
    }

    // Stat value (large number)
    ctx.font         = `900 30px "Roboto Condensed", Arial`;
    ctx.fillStyle    = '#fff';
    ctx.shadowColor  = 'rgba(0,0,0,0.9)';
    ctx.shadowBlur   = 4;
    ctx.textAlign    = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(val), bx + bw / 2, by + bh - 24);
    ctx.shadowBlur = 0;
    ctx.restore();
  });

  ctx.restore();
}

/* ── Attacks block ───────────────────────────────────────────────────────── */
function _drawAttacks(ctx, attacks, startY, theme, maxY) {
  if (!attacks || attacks.length === 0) return startY;

  const rowH  = 80;
  const gap   = 6;
  const x     = 18;
  const w     = CARD_W - 36;
  const limit = Math.floor((maxY - startY + gap) / (rowH + gap));
  const rows  = attacks.slice(0, Math.max(1, limit));

  rows.forEach((atk, i) => {
    const ry = startY + i * (rowH + gap);

    ctx.save();
    // Row bg
    roundRect(ctx, x, ry, w, rowH, 8);
    ctx.fillStyle   = theme.attackBg;
    ctx.fill();
    ctx.strokeStyle = theme.attackBorder;
    ctx.lineWidth   = 1;
    ctx.stroke();

    // Accent left bar
    roundRect(ctx, x, ry, 5, rowH, [8, 0, 0, 8]);
    ctx.fillStyle = theme.accent;
    ctx.fill();
    ctx.restore();

    // Attack name
    ctx.save();
    ctx.font         = `700 15px "Cinzel", serif`;
    ctx.fillStyle    = '#FFE4B5';
    ctx.textAlign    = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.shadowColor  = 'rgba(0,0,0,0.7)';
    ctx.shadowBlur   = 3;
    ctx.fillText(atk.name || 'Ataque', x + 12, ry + 22);
    ctx.restore();

    // Stats columns: HIT | DMG | RNG
    const cols = [
      { label:'HIT', val: String(atk.hit ?? 0),      cx: x + 200, color:'#FFD700' },
      { label:'DMG', val: String(atk.damage || '–'),  cx: x + 310, color:'#FF8080' },
      { label:'RNG', val: String(atk.range ?? 1),     cx: x + 410, color:'#80FF90' },
    ];
    ctx.save();
    ctx.textAlign = 'center';
    cols.forEach(col => {
      ctx.font         = `600 10px Arial`;
      ctx.fillStyle    = theme.labelDim;
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(col.label, col.cx, ry + 14);
      ctx.font         = `900 22px Arial`;
      ctx.fillStyle    = col.color;
      ctx.textBaseline = 'alphabetic';
      ctx.shadowColor  = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur   = 3;
      ctx.fillText(col.val, col.cx, ry + 42);
      ctx.shadowBlur = 0;
    });
    ctx.restore();

    // Optional attack text (right side)
    if (atk.text) {
      ctx.save();
      ctx.font         = `400 12px "Crimson Text", Georgia, serif`;
      ctx.fillStyle    = 'rgba(255,255,255,0.5)';
      ctx.textAlign    = 'left';
      ctx.textBaseline = 'alphabetic';
      const lines = wrapText(ctx, atk.text, 170);
      lines.slice(0, 3).forEach((ln, li) => ctx.fillText(ln, x + 470, ry + 18 + li * 15));
      ctx.restore();
    }

    // Vertical dividers
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth   = 1;
    [x + 165, x + 265, x + 360, x + 458].forEach(sx => {
      ctx.beginPath();
      ctx.moveTo(sx, ry + 6);
      ctx.lineTo(sx, ry + rowH - 6);
      ctx.stroke();
    });
    ctx.restore();

    // Optional: keyword text below attack name
    if (atk.text) {
      // already rendered above
    }
  });

  return startY + rows.length * (rowH + gap);
}

/* ── Effect text box ──────────────────────────────────────────────────────── */
function _drawEffectBox(ctx, text, assets, theme, x, y, w, h) {
  if (h < 20) return;
  ctx.save();

  const boxImg = assets.ui?.textbox;
  if (boxImg) {
    ctx.drawImage(boxImg, x, y, w, h);
  } else {
    roundRect(ctx, x, y, w, h, 8);
    ctx.fillStyle   = theme.effectBg || '#221508';
    ctx.fill();
    ctx.strokeStyle = theme.effectBorder || '#7A4E18';
    ctx.lineWidth   = 1.5;
    ctx.stroke();
  }

  if (text) {
    ctx.font      = `400 17px "Crimson Text", Georgia, serif`;
    ctx.fillStyle = theme.effectText || '#ddd';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.shadowColor  = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur   = 2;
    drawWrappedText(ctx, text, x + 14, y + 24, w - 28, 23, y + h - 6);
    ctx.shadowBlur = 0;
  } else {
    ctx.font      = `italic 15px "Crimson Text", Georgia, serif`;
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('— sem texto de efeito —', x + w / 2, y + h / 2);
  }

  ctx.restore();
}

/* ── Tags row ─────────────────────────────────────────────────────────────── */
function _drawTags(ctx, tags, x, y, maxW, theme) {
  if (!tags || tags.length === 0) return y;
  ctx.save();
  ctx.font = `600 12px "Roboto Condensed", Arial`;
  let cx = x;
  const rowH = 24;
  const usedTags = [];
  // Only show tags that fit
  for (const tag of tags) {
    const tw = Math.min(ctx.measureText(tag).width + 20, 180);
    if (cx + tw > x + maxW) break;
    usedTags.push({ tag, tw });
    cx += tw + 6;
  }
  cx = x;
  usedTags.forEach(({ tag, tw }) => {
    roundRect(ctx, cx, y, tw, rowH, 12);
    ctx.fillStyle   = 'rgba(0,0,0,0.6)';
    ctx.fill();
    ctx.strokeStyle = theme.accent + '88';
    ctx.lineWidth   = 1;
    ctx.stroke();
    ctx.fillStyle    = theme.nameText || '#ddd';
    ctx.textAlign    = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tag, cx + tw / 2, y + rowH / 2);
    cx += tw + 6;
  });
  ctx.restore();
  return y + rowH + 8;
}

/* ── Sub-box (leader passive / action) ───────────────────────────────────── */
function _drawSubBox(ctx, title, text, assets, theme, x, y, w, h) {
  ctx.save();
  roundRect(ctx, x, y, w, h, 8);
  ctx.fillStyle   = theme.effectBg;
  ctx.fill();
  ctx.strokeStyle = theme.effectBorder;
  ctx.lineWidth   = 1;
  ctx.stroke();

  // Title band
  roundRect(ctx, x, y, w, 22, [8, 8, 0, 0]);
  ctx.fillStyle = (theme.accent || '#888') + '33';
  ctx.fill();
  ctx.font         = `700 11px "Roboto Condensed", Arial`;
  ctx.fillStyle    = theme.accent || '#aaa';
  ctx.textAlign    = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, x + 10, y + 11);

  if (text) {
    ctx.font         = `400 15px "Crimson Text", Georgia, serif`;
    ctx.fillStyle    = theme.effectText || '#ddd';
    ctx.textBaseline = 'alphabetic';
    drawWrappedText(ctx, text, x + 10, y + 36, w - 20, 19, y + h - 4);
  }
  ctx.restore();
}

/* ── Section label ───────────────────────────────────────────────────────── */
function _sectionLabel(ctx, text, x, y, w, theme) {
  ctx.save();
  ctx.font         = `600 10px "Roboto Condensed", Arial`;
  ctx.fillStyle    = theme.labelDim;
  ctx.textAlign    = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, x + 4, y + 10);
  ctx.strokeStyle = (theme.accent || '#888') + '33';
  ctx.lineWidth   = 1;
  ctx.beginPath();
  ctx.moveTo(x, y + 14);
  ctx.lineTo(x + w, y + 14);
  ctx.stroke();
  ctx.restore();
  return y + 18;
}

/* ══════════════════════════════════════════════════════════════════════════
   CARD TYPE RENDERERS
   ══════════════════════════════════════════════════════════════════════════ */

/* ── CREATURE ────────────────────────────────────────────────────────────── */
function _drawCreatureContent(ctx, card, assets, theme) {
  const artBot  = L.art.creature.y + L.art.creature.h;
  const contentX = 18;
  const contentW = CARD_W - 36;
  const footerY  = L.footer.y;

  // Content area starts below art
  let y = artBot + 6;

  // Thin type bar
  ctx.save();
  ctx.fillStyle   = 'rgba(0,0,0,0.55)';
  ctx.fillRect(contentX, y, contentW, 22);
  ctx.strokeStyle = (theme.accent || '#888') + '44';
  ctx.lineWidth   = 1;
  ctx.strokeRect(contentX, y, contentW, 22);
  ctx.font         = `600 11px "Roboto Condensed", Arial`;
  ctx.fillStyle    = theme.catText || '#ddd';
  ctx.textAlign    = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${CAT_LABELS[card.category] || ''} · ${(card.faction || 'neutro').toUpperCase()}`, contentX + 10, y + 11);
  const tags = card.tags || [];
  if (tags.length > 0) {
    ctx.textAlign = 'right';
    ctx.fillStyle = theme.labelDim;
    ctx.fillText(tags.slice(0, 3).join(' · '), contentX + contentW - 10, y + 11);
  }
  ctx.restore();

  y += 28;

  // Attacks
  const atkMaxY = footerY - 10;
  const hasAttacks = (card.attacks || []).length > 0;
  if (hasAttacks) {
    y = _sectionLabel(ctx, 'ATAQUES', contentX, y, contentW, theme);
    y = _drawAttacks(ctx, card.attacks, y, theme, atkMaxY - 100);
    y += 6;
  }

  // Effect text box (fills remaining space above footer)
  const effectH = footerY - y - 8;
  if (effectH > 30) {
    _drawEffectBox(ctx, card.text, assets, theme, contentX, y, contentW, effectH);
  }
}

/* ── EQUIPMENT ───────────────────────────────────────────────────────────── */
function _drawEquipmentContent(ctx, card, assets, theme) {
  const artBot   = L.art.equipment.y + L.art.equipment.h;
  const contentX = 18;
  const contentW = CARD_W - 36;
  const eq       = card.equipment || {};

  let y = artBot + 6;

  // Type bar
  ctx.save();
  ctx.fillStyle   = 'rgba(0,0,0,0.55)';
  ctx.fillRect(contentX, y, contentW, 22);
  ctx.font         = `600 11px "Roboto Condensed", Arial`;
  ctx.fillStyle    = theme.catText || '#ddd';
  ctx.textAlign    = 'left';
  ctx.textBaseline = 'middle';
  const eqFlags = [
    eq.is_legendary ? 'LENDÁRIO' : null,
    eq.is_city      ? 'CIDADE'   : null,
    eq.is_castle    ? 'CASTELO'  : null,
  ].filter(Boolean);
  ctx.fillText(`EQUIPAMENTO${eqFlags.length ? ' · ' + eqFlags.join(' · ') : ''}`, contentX + 10, y + 11);
  ctx.restore();
  y += 30;

  // Tags
  const tags = card.tags || [];
  if (tags.length > 0) {
    y = _drawTags(ctx, tags, contentX, y, contentW, theme);
  }

  // Build rounds badge
  if (eq.build_rounds > 0) {
    ctx.save();
    roundRect(ctx, contentX, y, 220, 28, 6);
    ctx.fillStyle   = 'rgba(0,0,0,0.65)';
    ctx.fill();
    ctx.strokeStyle = theme.accent + '88';
    ctx.lineWidth   = 1;
    ctx.stroke();
    ctx.font         = `600 13px Arial`;
    ctx.fillStyle    = theme.nameText;
    ctx.textAlign    = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`⏱ ${eq.build_rounds} rodada(s) p/ construir`, contentX + 110, y + 14);
    ctx.restore();
    y += 36;
  }

  // Large effect box – cap at frame's bottom ornament area (~y=910)
  const effectH = Math.min(CARD_H - 18 - y, 910 - y);
  _drawEffectBox(ctx, card.text, assets, theme, contentX, y, contentW, effectH);
}

/* ── RITUAL ──────────────────────────────────────────────────────────────── */
function _drawRitualContent(ctx, card, assets, theme) {
  const ritual   = card.ritual || {};
  const artBot   = L.art.ritual.y + L.art.ritual.h;
  const contentX = 18;
  const contentW = CARD_W - 36;
  let y = artBot + 8;

  const isRapido = (ritual.speed || 'rapido') === 'rapido';
  const sealImg  = assets.seals?.[isRapido ? 'rapido' : 'lento'];
  const sealH    = 76;

  // Speed seal
  ctx.save();
  roundRect(ctx, contentX, y, contentW, sealH, 10);
  ctx.fillStyle   = isRapido ? 'rgba(70,0,140,0.80)' : 'rgba(20,0,40,0.85)';
  ctx.fill();
  ctx.strokeStyle = isRapido ? '#cc44ff' : '#8800aa';
  ctx.lineWidth   = 2;
  ctx.stroke();
  ctx.restore();

  if (sealImg) drawContain(ctx, sealImg, contentX + 6, y + 6, sealH - 12, sealH - 12, 0.9);

  ctx.save();
  ctx.font         = `700 20px "Cinzel", serif`;
  ctx.fillStyle    = isRapido ? '#ee99ff' : '#cc77cc';
  ctx.textAlign    = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor  = 'rgba(0,0,0,0.8)';
  ctx.shadowBlur   = 5;
  ctx.fillText(isRapido ? 'RITUAL RÁPIDO' : 'RITUAL LENTO',
               contentX + contentW / 2 + 10, y + sealH / 2);
  ctx.restore();

  y += sealH + 10;

  const reactionH = ritual.is_reaction ? 44 : 0;
  const maxBottom = 910; // above frame bottom ornament
  const effectH   = Math.min(maxBottom - y - reactionH - (reactionH > 0 ? 8 : 0), CARD_H - 18 - y - reactionH);
  _drawEffectBox(ctx, card.text, assets, theme, contentX, y, contentW, effectH);
  y += effectH + 8;

  // Reaction badge
  if (ritual.is_reaction) {
    ctx.save();
    roundRect(ctx, contentX, y, 210, 36, 8);
    ctx.fillStyle   = 'rgba(120,0,0,0.7)';
    ctx.fill();
    ctx.strokeStyle = '#ff3333';
    ctx.lineWidth   = 2;
    ctx.stroke();
    ctx.font         = `700 16px "Cinzel", serif`;
    ctx.fillStyle    = '#ffaaaa';
    ctx.textAlign    = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('⚡ REAÇÃO', contentX + 105, y + 18);
    ctx.restore();
  }
}

/* ── LEADER ──────────────────────────────────────────────────────────────── */
function _drawLeaderContent(ctx, card, assets, theme) {
  const leader   = card.leader || {};
  const contentX = 18;
  const contentW = CARD_W - 36;
  const footerY  = L.footer.y;

  // Art ends at L.art.leader.y + h = 88+290 = 378
  let y = L.art.leader.y + L.art.leader.h + 6;

  // Role badge row
  const isGeneral = (leader.role || 'general') === 'general';
  const roleLabel = isGeneral ? 'GENERAL' : 'NOBRE';
  const roleColor = isGeneral ? '#ff8866' : '#88ccff';
  const sealImg   = assets.seals?.lider;

  ctx.save();
  roundRect(ctx, contentX, y, 210, 46, 10);
  ctx.fillStyle   = isGeneral ? 'rgba(80,10,0,0.7)' : 'rgba(0,40,90,0.7)';
  ctx.fill();
  ctx.strokeStyle = isGeneral ? '#ff3300' : '#0099ff';
  ctx.lineWidth   = 2;
  ctx.stroke();
  if (sealImg) drawContain(ctx, sealImg, contentX + 4, y + 3, 40, 40, 0.9);
  ctx.font         = `700 18px "Cinzel", serif`;
  ctx.fillStyle    = roleColor;
  ctx.textAlign    = 'left';
  ctx.textBaseline = 'middle';
  ctx.shadowColor  = 'rgba(0,0,0,0.7)';
  ctx.shadowBlur   = 3;
  ctx.fillText(roleLabel, contentX + 50, y + 23);
  ctx.restore();

  // Inline stats (HP / DEF / MOV) beside role badge
  _drawInlineStats(ctx, card.stats, contentX + 220, y, theme, assets);

  y += 54;

  // Sub-boxes: passive + action
  const subH = 100;
  _drawSubBox(ctx, 'HABILIDADE PASSIVA', leader.passive, assets, theme, contentX, y, contentW, subH);
  y += subH + 8;
  _drawSubBox(ctx, 'AÇÃO', leader.action, assets, theme, contentX, y, contentW, subH);
  y += subH + 8;

  // Attacks (if any)
  const hasAttacks = (card.attacks || []).length > 0;
  if (hasAttacks) {
    y = _sectionLabel(ctx, 'ATAQUES', contentX, y, contentW, theme);
    y = _drawAttacks(ctx, card.attacks, y, theme, footerY - 80);
    y += 6;
  }

  // Effect text
  const effectH = footerY - y - 8;
  if (effectH > 30) {
    _drawEffectBox(ctx, card.text, assets, theme, contentX, y, contentW, effectH);
  }
}

/* ── Inline stats (used in leader header) ────────────────────────────────── */
function _drawInlineStats(ctx, stats, x, y, theme, assets) {
  const sheet = assets.sheets?.stats;
  const defs = [
    { key:'hp',      iconKey:'hp',  glow:'#ff6666', bg:'rgba(140,0,0,0.45)'   },
    { key:'defense', iconKey:'def', glow:'#6699ff', bg:'rgba(0,40,140,0.45)'  },
    { key:'mov',     iconKey:'mov', glow:'#66dd66', bg:'rgba(0,90,20,0.45)'   },
  ];
  let cx = x;
  defs.forEach(d => {
    const sp  = SPRITES.stats[d.iconKey];
    const val = stats?.[d.key] != null ? stats[d.key] : '—';
    ctx.save();
    roundRect(ctx, cx, y, 94, 46, 8);
    ctx.fillStyle   = d.bg;
    ctx.fill();
    ctx.strokeStyle = d.glow + '77';
    ctx.lineWidth   = 1.5;
    ctx.stroke();
    if (sp && sheet) drawSprite(ctx, sheet, sp, cx + 4, y + 4, 26, 26, 0.9);
    ctx.font         = `900 20px Arial`;
    ctx.fillStyle    = '#fff';
    ctx.textAlign    = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor  = 'rgba(0,0,0,0.7)';
    ctx.shadowBlur   = 3;
    ctx.fillText(String(val), cx + 60, y + 28);
    ctx.restore();
    cx += 100;
  });
}

/* ─── Font warmup ────────────────────────────────────────────────────────── */
function _warmFonts() {
  const d = document.createElement('canvas').getContext('2d');
  ['700 32px "Cinzel"', '400 18px "Crimson Text"', '700 16px "Roboto Condensed"']
    .forEach(f => { d.font = f; d.fillText(' ', 0, 0); });
}
if (document.fonts?.ready) document.fonts.ready.then(_warmFonts);
else window.addEventListener('load', _warmFonts);

window.CardRenderer = CardRenderer;
