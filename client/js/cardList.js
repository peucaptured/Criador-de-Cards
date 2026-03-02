/* ═══════════════════════════════════════════════════════════════
   CardList  –  sidebar list of saved cards
   ═══════════════════════════════════════════════════════════════ */

const CardList = (() => {
  let _cards    = [];
  let _onEdit   = null;
  let _onDelete = null;
  let _onDup    = null;
  let _activeId = null;

  const CATEGORY_LABEL = {
    creature:  '⚔ Criatura',
    equipment: '⚙ Equip.',
    ritual:    '✨ Ritual',
    leader:    '👑 Líder',
  };

  function init({ onEdit, onDelete, onDuplicate }) {
    _onEdit   = onEdit;
    _onDelete = onDelete;
    _onDup    = onDuplicate;

    document.getElementById('search-cards').addEventListener('input', e => {
      _render(e.target.value.toLowerCase());
    });
  }

  function setCards(cards) {
    _cards = cards || [];
    _render('');
  }

  function setActive(id) {
    _activeId = id;
    document.querySelectorAll('.card-item').forEach(el => {
      el.classList.toggle('active', el.dataset.id === id);
    });
  }

  function _render(filter) {
    const ul  = document.getElementById('card-list');
    const tpl = document.getElementById('tpl-card-item');
    ul.innerHTML = '';

    const filtered = filter
      ? _cards.filter(c =>
          (c.name   || '').toLowerCase().includes(filter) ||
          (c.category || '').includes(filter) ||
          (c.faction  || '').includes(filter))
      : _cards;

    if (filtered.length === 0) {
      ul.innerHTML = '<div class="empty-state">Nenhuma carta encontrada.</div>';
      return;
    }

    filtered.forEach(card => {
      const clone = tpl.content.cloneNode(true);
      const li = clone.querySelector('.card-item');
      li.dataset.id       = card.id;
      li.dataset.category = card.category;
      if (card.id === _activeId) li.classList.add('active');

      li.querySelector('.card-item-name').textContent = card.name || '(sem nome)';
      li.querySelector('.card-item-meta').textContent =
        `${CATEGORY_LABEL[card.category] || card.category} · ${card.faction || ''}`;

      li.querySelector('.btn-edit').addEventListener('click', e => {
        e.stopPropagation();
        _onEdit?.(card.id);
      });
      li.querySelector('.btn-duplicate').addEventListener('click', e => {
        e.stopPropagation();
        _onDup?.(card.id);
      });
      li.querySelector('.btn-delete').addEventListener('click', e => {
        e.stopPropagation();
        if (confirm(`Deletar "${card.name}"?`)) _onDelete?.(card.id);
      });

      li.addEventListener('click', () => _onEdit?.(card.id));
      ul.appendChild(clone);
    });
  }

  function addOrUpdate(card) {
    const idx = _cards.findIndex(c => c.id === card.id);
    if (idx >= 0) _cards[idx] = card;
    else _cards.push(card);
    _render(document.getElementById('search-cards').value.toLowerCase());
  }

  function remove(id) {
    _cards = _cards.filter(c => c.id !== id);
    _render(document.getElementById('search-cards').value.toLowerCase());
  }

  return { init, setCards, setActive, addOrUpdate, remove };
})();

window.CardList = CardList;
