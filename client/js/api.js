/* ═══════════════════════════════════════════════════════════════
   API  –  communicates with the Express backend
   ═══════════════════════════════════════════════════════════════ */

const API_BASE = 'http://localhost:3001/api';

const Api = {
  /* ----------- Compendium ---------------------------------------- */
  async getCompendium() {
    const r = await fetch(`${API_BASE}/compendium`);
    if (!r.ok) throw new Error(`GET /compendium → ${r.status}`);
    return r.json();
  },

  async importCompendium(data) {
    const r = await fetch(`${API_BASE}/compendium/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data }),
    });
    if (!r.ok) throw new Error(await r.text());
    return r.json();
  },

  /* ----------- Cards --------------------------------------------- */
  async saveCard(card, imageDataUrl) {
    const payload = { card, imageData: imageDataUrl || null };
    // POST creates or upserts by id
    const r = await fetch(`${API_BASE}/cards`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!r.ok) throw new Error(await r.text());
    return r.json();
  },

  async updateCard(id, card, imageDataUrl) {
    const payload = { card, imageData: imageDataUrl || null };
    const r = await fetch(`${API_BASE}/cards/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!r.ok) throw new Error(await r.text());
    return r.json();
  },

  async deleteCard(id) {
    const r = await fetch(`${API_BASE}/cards/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (!r.ok) throw new Error(await r.text());
    return r.json();
  },
};

window.Api = Api;
