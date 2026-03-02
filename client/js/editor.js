/* ═══════════════════════════════════════════════════════════════
   Editor  –  manages the card form and live preview
   ═══════════════════════════════════════════════════════════════ */

const Editor = (() => {
  /* ── Private state ──────────────────────────────────────────── */
  let _renderer   = null;
  let _editingId  = null;   // null = new card
  let _artDataUrl = null;   // current uploaded art data-url
  let _debounce   = null;
  let _onSaved    = null;   // callback(card) after save
  let _onCancel   = null;

  /* ── DOM shortcuts ──────────────────────────────────────────── */
  const $ = id => document.getElementById(id);

  const SECTIONS = {
    creature:  ['section-stats', 'section-attacks'],
    equipment: ['section-equipment'],
    ritual:    ['section-ritual'],
    leader:    ['section-stats', 'section-attacks', 'section-leader'],
  };

  /* ── Initialise ─────────────────────────────────────────────── */
  function init(renderer, { onSaved, onCancel } = {}) {
    _renderer = renderer;
    _onSaved  = onSaved;
    _onCancel = onCancel;

    // Category change → show/hide sections
    $('f-category').addEventListener('change', () => {
      _applySections();
      _triggerPreview();
    });

    // Live preview on any input change
    $('editor-panel').addEventListener('input', () => _triggerPreview());
    $('editor-panel').addEventListener('change', () => _triggerPreview());

    // Art crop sliders
    const _syncCropVal = () => {
      const ox = parseInt($('f-art-offset-x').value);
      const oy = parseInt($('f-art-offset-y').value);
      const z  = parseInt($('f-art-zoom').value);
      $('f-art-offset-x-val').textContent = ox;
      $('f-art-offset-y-val').textContent = oy;
      $('f-art-zoom-val').textContent     = (z / 100).toFixed(1) + '×';
    };
    ['f-art-offset-x', 'f-art-offset-y', 'f-art-zoom'].forEach(id => {
      const el = $(id);
      if (el) el.addEventListener('input', () => { _syncCropVal(); _triggerPreview(); });
    });
    _syncCropVal();

    // Art upload
    $('f-art').addEventListener('change', e => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = ev => {
        _artDataUrl = ev.target.result;
        _showArtPreview(_artDataUrl);
        _renderer.setArtImage(_artDataUrl);
      };
      reader.readAsDataURL(file);
    });

    // Drag & drop art
    const artArea = $('art-upload-area');
    artArea.addEventListener('dragover', e => { e.preventDefault(); artArea.classList.add('dragover'); });
    artArea.addEventListener('dragleave', () => artArea.classList.remove('dragover'));
    artArea.addEventListener('drop', e => {
      e.preventDefault();
      artArea.classList.remove('dragover');
      const file = e.dataTransfer.files[0];
      if (!file || !file.type.startsWith('image/')) return;
      const reader = new FileReader();
      reader.onload = ev => {
        _artDataUrl = ev.target.result;
        _showArtPreview(_artDataUrl);
        _renderer.setArtImage(_artDataUrl);
      };
      reader.readAsDataURL(file);
    });

    // Clear art
    $('btn-clear-art').addEventListener('click', () => {
      _artDataUrl = null;
      $('art-preview').style.display = 'none';
      $('art-upload-hint').style.display = '';
      $('f-art').value = '';
      _renderer.clearArt();
    });

    // Add attack
    $('btn-add-attack').addEventListener('click', _addAttackRow);

    // Save
    $('btn-save-card').addEventListener('click', _saveCard);

    // Export PNG
    $('btn-export-png').addEventListener('click', _exportPNG);

    // Cancel
    $('btn-cancel').addEventListener('click', () => {
      reset();
      _onCancel?.();
    });

    _applySections();
  }

  /* ── Section visibility ─────────────────────────────────────── */
  function _applySections() {
    const cat = $('f-category').value;
    const allSections = ['section-stats','section-attacks','section-ritual','section-leader','section-equipment'];
    allSections.forEach(id => {
      const el = $(id);
      if (!el) return;
      const show = (SECTIONS[cat] || []).includes(id);
      el.style.display = show ? '' : 'none';
    });
  }

  /* ── Art preview ────────────────────────────────────────────── */
  function _showArtPreview(src) {
    const prev = $('art-preview');
    const hint = $('art-upload-hint');
    prev.src = src;
    prev.style.display = 'block';
    hint.style.display = 'none';
  }

  /* ── Live preview debounce ──────────────────────────────────── */
  function _triggerPreview() {
    clearTimeout(_debounce);
    _debounce = setTimeout(() => {
      _renderer.render(readCard());
    }, 80);
  }

  /* ── Read form → card object ────────────────────────────────── */
  function readCard() {
    const cat  = $('f-category').value;
    const name = $('f-name').value.trim();

    // Generate id from name (or keep existing)
    const rawId = _editingId || name;
    const id = rawId
      .toLowerCase()
      .replace(/\s+/g, '_')
      .replace(/[^a-z0-9_]/g, '')
      .substring(0, 60) || ('card_' + Date.now());

    const card = {
      id,
      category:   cat,
      faction:    $('f-faction').value,
      name,
      image:      '',
      artOffsetX: parseInt($('f-art-offset-x')?.value)  || 0,
      artOffsetY: parseInt($('f-art-offset-y')?.value)  || 0,
      artZoom:    (parseInt($('f-art-zoom')?.value) || 100) / 100,
      cost: {
        number:    parseInt($('f-cost-number').value) || 0,
        resources: {
          metal:   parseInt($('f-cost-metal').value)  || 0,
          comida:  parseInt($('f-cost-comida').value) || 0,
          madeira: parseInt($('f-cost-madeira').value)|| 0,
        },
      },
      stats: {
        hp:      parseInt($('f-hp')?.value)  || 0,
        defense: parseInt($('f-def')?.value) || 0,
        mov:     parseInt($('f-mov')?.value) || 0,
      },
      attacks: _readAttacks(),
      text:    $('f-text').value.trim(),
      tags:    $('f-tags').value.split(',').map(s => s.trim()).filter(Boolean),
      ritual: {
        speed:       $('f-ritual-speed')?.value || 'rapido',
        is_reaction: $('f-ritual-reaction')?.checked || false,
      },
      leader: {
        role:    $('f-leader-role')?.value || 'general',
        passive: $('f-leader-passive')?.value.trim() || '',
        action:  $('f-leader-action')?.value.trim()  || '',
      },
      equipment: {
        is_legendary:  $('f-eq-legendary')?.checked  || false,
        is_city:       $('f-eq-city')?.checked        || false,
        is_castle:     $('f-eq-castle')?.checked      || false,
        build_rounds:  parseInt($('f-eq-rounds')?.value) || 0,
      },
      template: {
        frame_asset: `client/assets/frames/${cat}.png`,
        seals: [],
        icons: [],
      },
    };
    return card;
  }

  /* ── Read attacks from DOM ──────────────────────────────────── */
  function _readAttacks() {
    const rows = document.querySelectorAll('#attacks-container .attack-row');
    return Array.from(rows).map(row => ({
      name:   row.querySelector('.atk-name').value.trim(),
      hit:    parseInt(row.querySelector('.atk-hit').value) || 0,
      damage: row.querySelector('.atk-dmg').value.trim(),
      range:  parseInt(row.querySelector('.atk-rng').value) || 1,
      text:   row.querySelector('.atk-text').value.trim(),
    }));
  }

  /* ── Add attack row ─────────────────────────────────────────── */
  function _addAttackRow(data = {}) {
    const tpl = document.getElementById('tpl-attack-row');
    const clone = tpl.content.cloneNode(true);
    const container = $('attacks-container');
    const idx = container.querySelectorAll('.attack-row').length + 1;

    clone.querySelector('.atknum').textContent = idx;
    if (data.name)   clone.querySelector('.atk-name').value  = data.name;
    if (data.hit != null) clone.querySelector('.atk-hit').value   = data.hit;
    if (data.damage) clone.querySelector('.atk-dmg').value   = data.damage;
    if (data.range)  clone.querySelector('.atk-rng').value   = data.range;
    if (data.text)   clone.querySelector('.atk-text').value  = data.text;

    clone.querySelector('.btn-remove-attack').addEventListener('click', e => {
      e.target.closest('.attack-row').remove();
      _renumberAttacks();
      _triggerPreview();
    });

    container.appendChild(clone);
  }

  function _renumberAttacks() {
    document.querySelectorAll('#attacks-container .attack-row').forEach((row, i) => {
      row.querySelector('.atknum').textContent = i + 1;
    });
  }

  /* ── Load card into form ────────────────────────────────────── */
  function load(card) {
    _editingId = card.id;
    $('f-category').value = card.category || 'creature';
    $('f-faction').value  = card.faction  || 'neutral';
    $('f-name').value     = card.name     || '';

    const cost = card.cost || {};
    $('f-cost-number').value  = cost.number ?? 0;
    $('f-cost-metal').value   = cost.resources?.metal   ?? 0;
    $('f-cost-comida').value  = cost.resources?.comida  ?? 0;
    $('f-cost-madeira').value = cost.resources?.madeira ?? 0;

    const stats = card.stats || {};
    if ($('f-hp'))  $('f-hp').value  = stats.hp      ?? 0;
    if ($('f-def')) $('f-def').value = stats.defense ?? 0;
    if ($('f-mov')) $('f-mov').value = stats.mov     ?? 0;

    $('f-text').value = card.text || '';
    $('f-tags').value = (card.tags || []).join(', ');

    // Ritual
    const ritual = card.ritual || {};
    if ($('f-ritual-speed'))    $('f-ritual-speed').value   = ritual.speed || 'rapido';
    if ($('f-ritual-reaction')) $('f-ritual-reaction').checked = !!ritual.is_reaction;

    // Leader
    const leader = card.leader || {};
    if ($('f-leader-role'))    $('f-leader-role').value   = leader.role || 'general';
    if ($('f-leader-passive')) $('f-leader-passive').value = leader.passive || '';
    if ($('f-leader-action'))  $('f-leader-action').value  = leader.action  || '';

    // Equipment
    const eq = card.equipment || {};
    if ($('f-eq-legendary')) $('f-eq-legendary').checked = !!eq.is_legendary;
    if ($('f-eq-city'))      $('f-eq-city').checked      = !!eq.is_city;
    if ($('f-eq-castle'))    $('f-eq-castle').checked    = !!eq.is_castle;
    if ($('f-eq-rounds'))    $('f-eq-rounds').value      = eq.build_rounds ?? 0;

    // Attacks
    $('attacks-container').innerHTML = '';
    (card.attacks || []).forEach(atk => _addAttackRow(atk));

    // Art crop
    if ($('f-art-offset-x')) $('f-art-offset-x').value = Math.round((card.artOffsetX ?? 0));
    if ($('f-art-offset-y')) $('f-art-offset-y').value = Math.round((card.artOffsetY ?? 0));
    if ($('f-art-zoom'))     $('f-art-zoom').value     = Math.round((card.artZoom    ?? 1) * 100);
    if ($('f-art-offset-x-val')) $('f-art-offset-x-val').textContent = Math.round(card.artOffsetX ?? 0);
    if ($('f-art-offset-y-val')) $('f-art-offset-y-val').textContent = Math.round(card.artOffsetY ?? 0);
    if ($('f-art-zoom-val'))     $('f-art-zoom-val').textContent     = ((card.artZoom ?? 1)).toFixed(1) + '×';

    // Art image
    if (card.image) {
      const imgSrc = card.image.startsWith('data/')
        ? `http://localhost:3001/${card.image}`
        : card.image;
      _artDataUrl = null; // don't re-upload server-stored image unless changed
      _renderer.setArtImage(imgSrc);
      const prev = $('art-preview');
      prev.src = imgSrc;
      prev.style.display = 'block';
      $('art-upload-hint').style.display = 'none';
    } else {
      _artDataUrl = null;
      $('art-preview').style.display = 'none';
      $('art-upload-hint').style.display = '';
      _renderer.clearArt();
    }

    _applySections();
    _triggerPreview();
    setStatus('');
  }

  /* ── Reset form ─────────────────────────────────────────────── */
  function reset() {
    _editingId = null;
    _artDataUrl = null;
    $('f-category').value  = 'creature';
    $('f-faction').value   = 'neutral';
    $('f-name').value      = '';
    $('f-cost-number').value  = 0;
    $('f-cost-metal').value   = 0;
    $('f-cost-comida').value  = 0;
    $('f-cost-madeira').value = 0;
    $('f-hp').value   = 10;
    $('f-def').value  = 0;
    $('f-mov').value  = 3;
    $('f-text').value = '';
    $('f-tags').value = '';
    if ($('f-ritual-speed'))    $('f-ritual-speed').value    = 'rapido';
    if ($('f-ritual-reaction')) $('f-ritual-reaction').checked = false;
    if ($('f-leader-role'))     $('f-leader-role').value     = 'general';
    if ($('f-leader-passive'))  $('f-leader-passive').value  = '';
    if ($('f-leader-action'))   $('f-leader-action').value   = '';
    if ($('f-eq-legendary'))    $('f-eq-legendary').checked  = false;
    if ($('f-eq-city'))         $('f-eq-city').checked       = false;
    if ($('f-eq-castle'))       $('f-eq-castle').checked     = false;
    if ($('f-eq-rounds'))       $('f-eq-rounds').value       = 0;
    if ($('f-art-offset-x')) { $('f-art-offset-x').value = 0; $('f-art-offset-x-val').textContent = '0'; }
    if ($('f-art-offset-y')) { $('f-art-offset-y').value = 0; $('f-art-offset-y-val').textContent = '0'; }
    if ($('f-art-zoom'))     { $('f-art-zoom').value = 100;   $('f-art-zoom-val').textContent = '1.0×'; }
    $('attacks-container').innerHTML = '';
    $('art-preview').style.display   = 'none';
    $('art-upload-hint').style.display = '';
    $('f-art').value = '';
    _renderer.clearArt();
    _applySections();
    _triggerPreview();
    setStatus('');
  }

  /* ── Save card ──────────────────────────────────────────────── */
  async function _saveCard() {
    const card = readCard();
    if (!card.name) { setStatus('Nome da carta é obrigatório.', true); return; }

    setStatus('Salvando...', false);
    $('btn-save-card').disabled = true;

    try {
      // Get full-res PNG from canvas
      const imageDataUrl = _renderer.exportDataURL();

      let result;
      if (_editingId) {
        result = await Api.updateCard(_editingId, card, imageDataUrl);
      } else {
        result = await Api.saveCard(card, imageDataUrl);
      }

      _editingId = result.card.id;
      setStatus(`✔ Carta "${result.card.name}" salva!`, false);
      _onSaved?.(result.card);
    } catch (err) {
      setStatus('Erro ao salvar: ' + err.message, true);
    } finally {
      $('btn-save-card').disabled = false;
    }
  }

  /* ── Export PNG download ────────────────────────────────────── */
  function _exportPNG() {
    const dataUrl = _renderer.exportDataURL();
    const name    = ($('f-name').value.trim() || 'carta').replace(/\s+/g, '_');
    const a = document.createElement('a');
    a.download = `${name}.png`;
    a.href = dataUrl;
    a.click();
  }

  /* ── Status message ─────────────────────────────────────────── */
  function setStatus(msg, isError = false) {
    const el = $('editor-status');
    el.textContent = msg;
    el.className = 'editor-status' + (isError ? ' err' : msg ? ' ok' : '');
  }

  /* ── Public API ─────────────────────────────────────────────── */
  function setEditingId(id) { _editingId = id; }

  return { init, load, reset, readCard, setStatus, setEditingId };
})();

window.Editor = Editor;
