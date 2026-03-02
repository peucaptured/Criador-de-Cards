const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3001;

// ─── Paths ────────────────────────────────────────────────────────────────────
const ROOT_DIR      = path.join(__dirname, '..');
const DATA_DIR      = path.join(ROOT_DIR, 'data');
const IMAGES_DIR    = path.join(DATA_DIR, 'images');
const COMPENDIUM    = path.join(DATA_DIR, 'compendium.json');
const CLIENT_DIR    = path.join(ROOT_DIR, 'client');

// ─── Bootstrap ────────────────────────────────────────────────────────────────
fs.mkdirSync(IMAGES_DIR, { recursive: true });

if (!fs.existsSync(COMPENDIUM)) {
  fs.writeFileSync(COMPENDIUM, JSON.stringify({ version: '1.0', cards: [] }, null, 2), 'utf8');
  console.log('[boot] Created empty compendium.json');
}

// ─── Middleware ────────────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Static: client assets and images
app.use(express.static(CLIENT_DIR));
app.use('/images',      express.static(IMAGES_DIR));
app.use('/data/images', express.static(IMAGES_DIR)); // matches schema path

// ─── Helpers ──────────────────────────────────────────────────────────────────
function readCompendium() {
  const raw = fs.readFileSync(COMPENDIUM, 'utf8');
  return JSON.parse(raw);
}

function writeCompendium(data) {
  const tmp = COMPENDIUM + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, COMPENDIUM);
}

function sanitizeId(str) {
  return String(str)
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_]/g, '')
    .substring(0, 60) || ('card_' + Date.now());
}

function saveImageFromBase64(id, base64Data) {
  // Strip data URI prefix if present
  const b64 = base64Data.replace(/^data:image\/\w+;base64,/, '');
  const buf = Buffer.from(b64, 'base64');
  const imgPath = path.join(IMAGES_DIR, `${id}.png`);
  fs.writeFileSync(imgPath, buf);
  return `data/images/${id}.png`;
}

// ─── Routes ───────────────────────────────────────────────────────────────────

// GET /api/compendium  → full JSON
app.get('/api/compendium', (req, res) => {
  try {
    res.json(readCompendium());
  } catch (e) {
    res.status(500).json({ error: 'Falha ao ler compendium', detail: e.message });
  }
});

// GET /api/cards/:id
app.get('/api/cards/:id', (req, res) => {
  try {
    const c = readCompendium();
    const card = c.cards.find(x => x.id === req.params.id);
    if (!card) return res.status(404).json({ error: 'Carta não encontrada' });
    res.json(card);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// POST /api/cards  → create (or upsert by id)
app.post('/api/cards', (req, res) => {
  try {
    const { card, imageData } = req.body;
    if (!card) return res.status(400).json({ error: 'Dados da carta obrigatórios' });

    const c = readCompendium();

    // Determine ID
    let id = card.id ? sanitizeId(card.id) : sanitizeId(card.name);
    if (!id) id = 'card_' + Date.now();
    card.id = id;

    // Save image if provided
    if (imageData) {
      card.image = saveImageFromBase64(id, imageData);
    } else if (!card.image) {
      card.image = '';
    }

    // Upsert
    const idx = c.cards.findIndex(x => x.id === id);
    if (idx >= 0) {
      c.cards[idx] = { ...c.cards[idx], ...card };
      writeCompendium(c);
      return res.json({ success: true, card: c.cards[idx], updated: true });
    }

    c.cards.push(card);
    writeCompendium(c);
    res.status(201).json({ success: true, card, created: true });
  } catch (e) {
    console.error('[POST /api/cards]', e);
    res.status(500).json({ error: e.message });
  }
});

// PUT /api/cards/:id  → update
app.put('/api/cards/:id', (req, res) => {
  try {
    const { id } = req.params;
    const { card, imageData } = req.body;
    const c = readCompendium();
    const idx = c.cards.findIndex(x => x.id === id);
    if (idx < 0) return res.status(404).json({ error: 'Carta não encontrada' });

    if (imageData) {
      card.image = saveImageFromBase64(id, imageData);
    }

    card.id = id;
    c.cards[idx] = { ...c.cards[idx], ...card };
    writeCompendium(c);
    res.json({ success: true, card: c.cards[idx] });
  } catch (e) {
    console.error('[PUT /api/cards/:id]', e);
    res.status(500).json({ error: e.message });
  }
});

// DELETE /api/cards/:id
app.delete('/api/cards/:id', (req, res) => {
  try {
    const { id } = req.params;
    const c = readCompendium();
    const idx = c.cards.findIndex(x => x.id === id);
    if (idx < 0) return res.status(404).json({ error: 'Carta não encontrada' });

    // Remove image file if exists
    const imgPath = path.join(IMAGES_DIR, `${id}.png`);
    if (fs.existsSync(imgPath)) fs.unlinkSync(imgPath);

    c.cards.splice(idx, 1);
    writeCompendium(c);
    res.json({ success: true });
  } catch (e) {
    console.error('[DELETE /api/cards/:id]', e);
    res.status(500).json({ error: e.message });
  }
});

// POST /api/compendium/import  → replace all cards
app.post('/api/compendium/import', (req, res) => {
  try {
    const { data } = req.body;
    if (!data || !Array.isArray(data.cards)) {
      return res.status(400).json({ error: 'Formato inválido' });
    }
    writeCompendium({ version: data.version || '1.0', cards: data.cards });
    res.json({ success: true, count: data.cards.length });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Fallback → serve index.html
app.get('*', (_req, res) => {
  res.sendFile(path.join(CLIENT_DIR, 'index.html'));
});

// ─── Start ────────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n🎴  TCG Card Builder  →  http://localhost:${PORT}`);
  console.log(`    Data dir : ${DATA_DIR}`);
  console.log(`    Client   : ${CLIENT_DIR}\n`);
});
