/* ═══════════════════════════════════════════════════════════════
   App  –  main controller, wires everything together
   ═══════════════════════════════════════════════════════════════ */

(async () => {
  /* ── Toast helper ───────────────────────────────────────────── */
  function toast(msg, type = 'ok') {
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 3500);
  }

  /* ── Canvas / Renderer ──────────────────────────────────────── */
  const CARD_NATIVE_W = 750; // card canvas native width (never changes)
  const zoomSlider    = document.getElementById('zoom-slider');
  const zoomValue     = document.getElementById('zoom-value');
  const wrapper       = document.getElementById('canvas-wrapper');

  function getDisplayWidth() {
    const pct  = parseInt(zoomSlider.value) / 100;
    const maxW = Math.max(200, wrapper.clientWidth - 40);
    return Math.round(Math.min(maxW, CARD_NATIVE_W * pct));
  }

  // CardRenderer(scalerId, initialScale) – scale = displayWidth / nativeWidth
  const renderer = new CardRenderer('canvas-scaler', getDisplayWidth() / CARD_NATIVE_W);

  zoomSlider.addEventListener('input', () => {
    const pct = zoomSlider.value;
    zoomValue.textContent = `${pct}%`;
    renderer.setDisplayWidth(getDisplayWidth());
  });
  window.addEventListener('resize', () => renderer.setDisplayWidth(getDisplayWidth()));

  /* ── Editor init ────────────────────────────────────────────── */
  Editor.init(renderer, {
    onSaved:  card => {
      CardList.addOrUpdate(card);
      CardList.setActive(card.id);
      toast(`💾 Carta "${card.name}" salva com sucesso!`);
    },
    onCancel: () => {
      CardList.setActive(null);
      renderer.render(null);
    },
  });

  /* ── Card list init ─────────────────────────────────────────── */
  CardList.init({
    onEdit: id => {
      const card = _findCard(id);
      if (!card) return;
      Editor.load(card);
      CardList.setActive(id);
    },
    onDelete: async id => {
      try {
        await Api.deleteCard(id);
        CardList.remove(id);
        Editor.reset();
        CardList.setActive(null);
        toast('🗑 Carta deletada.');
      } catch (err) {
        toast('Erro ao deletar: ' + err.message, 'err');
      }
    },
    onDuplicate: id => {
      const card = _findCard(id);
      if (!card) return;
      const dup = JSON.parse(JSON.stringify(card));
      dup.id   = '';  // will be re-generated
      dup.name = card.name + ' (cópia)';
      Editor.load(dup);
      Editor.setEditingId('');  // force create new
      CardList.setActive(null);
    },
  });

  /* ── Helper: find card in list ──────────────────────────────── */
  let _allCards = [];
  function _findCard(id) {
    return _allCards.find(c => c.id === id) || null;
  }

  /* ── Load compendium on start ───────────────────────────────── */
  async function loadCompendium() {
    try {
      const data = await Api.getCompendium();
      _allCards = data.cards || [];
      CardList.setCards(_allCards);
    } catch (err) {
      toast('Não foi possível conectar ao servidor. Inicie: npm start', 'err');
    }
  }

  // Override CardList.addOrUpdate to keep _allCards in sync
  const _origAddOrUpdate = CardList.addOrUpdate.bind(CardList);
  CardList.addOrUpdate = card => {
    const idx = _allCards.findIndex(c => c.id === card.id);
    if (idx >= 0) _allCards[idx] = card;
    else _allCards.push(card);
    _origAddOrUpdate(card);
  };

  const _origRemove = CardList.remove.bind(CardList);
  CardList.remove = id => {
    _allCards = _allCards.filter(c => c.id !== id);
    _origRemove(id);
  };

  await loadCompendium();

  /* ── Top-bar buttons ────────────────────────────────────────── */
  document.getElementById('btn-new-card').addEventListener('click', () => {
    Editor.reset();
    CardList.setActive(null);
  });

  // Export compendium.json
  document.getElementById('btn-export-compendium').addEventListener('click', async () => {
    try {
      const data = await Api.getCompendium();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const a    = document.createElement('a');
      a.href     = URL.createObjectURL(blob);
      a.download = 'compendium.json';
      a.click();
    } catch (err) {
      toast('Erro ao exportar: ' + err.message, 'err');
    }
  });

  // Import compendium.json
  document.getElementById('file-import-compendium').addEventListener('change', async e => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      await Api.importCompendium(data);
      await loadCompendium();
      toast(`⬆ Compendium importado (${data.cards?.length || 0} cartas).`);
    } catch (err) {
      toast('Erro ao importar: ' + err.message, 'err');
    } finally {
      e.target.value = '';
    }
  });

  /* ── Initial render (blank creature) ───────────────────────── */
  renderer.render({ category: 'creature', name: '', cost: { number: 0, resources: {} }, stats: {} });

})();
