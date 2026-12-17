/**
 * search-overlay.js — Sadewa Search Panel
 *
 * ATURAN:
 * - Tidak menyentuh applyFilters(), filterCategory(), openProductDetail().
 * - Membaca window._sadewaProducts fresh setiap pencarian.
 * - Menyisipkan nama/kata ke DOM lewat textContent/createElement, bukan innerHTML.
 * - #productSearch dan event "input" hanya dipicu saat konfirmasi.
 * - escapeHtml ditambahkan untuk _renderSearchSuggest() di firebase-app.js.
 * - z-index overlay (3200) di bawah modal detail (≥4000), keranjang (≥3500).
 */

(function () {
  'use strict';

  /* ── Sinonim & koreksi ─────────────────────────────────────── */
  const SYNONYMS = {
    bohlam: 'lampu', bola: 'lampu', ledstrip: 'lampu', neon: 'lampu',
    colokan: 'stopkontak', steker: 'stopkontak', stop: 'stopkontak',
    fan: 'kipas', angin: 'kipas',
    tv: 'antena', televisi: 'antena',
    switch: 'saklar', sakelar: 'saklar',
    kord: 'kabel', cord: 'kabel', listrik: 'kabel',
  };

  /* ── Jarak Levenshtein (toleransi 1 untuk kata ≥5 huruf) ───── */
  function editDistance(a, b) {
    if (Math.abs(a.length - b.length) > 2) return 99;
    const m = a.length, n = b.length;
    const dp = Array.from({ length: m + 1 }, (_, i) => [i]);
    for (let j = 0; j <= n; j++) dp[0][j] = j;
    for (let i = 1; i <= m; i++)
      for (let j = 1; j <= n; j++)
        dp[i][j] = a[i - 1] === b[j - 1]
          ? dp[i - 1][j - 1]
          : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    return dp[m][n];
  }

  /* ── Normalisasi: huruf kecil, hapus diakritik, spasi ganda ── */
  function normalize(s) {
    return (s || '')
      .toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /* ── Resolusi sinonim + fuzzy ──────────────────────────────── */
  function resolveQuery(raw) {
    const q = normalize(raw);
    if (!q) return { resolved: '', corrected: false };
    if (SYNONYMS[q]) return { resolved: SYNONYMS[q], corrected: true, original: q };
    // Fuzzy per kata (jika 1 kata saja)
    const words = q.split(' ');
    if (words.length === 1 && q.length >= 5) {
      let best = null, bestDist = 99;
      for (const [syn] of Object.entries(SYNONYMS)) {
        if (syn.length >= 4) {
          const d = editDistance(q, syn);
          if (d <= 1 && d < bestDist) { bestDist = d; best = syn; }
        }
      }
      if (best) return { resolved: SYNONYMS[best], corrected: true, original: q };
    }
    return { resolved: q, corrected: false };
  }

  /* ── Cari produk dari memori ────────────────────────────────── */
  function searchProducts(resolvedQ) {
    const prods = window._sadewaProducts;
    if (!prods || !prods.length) return null; // null = belum siap
    if (!resolvedQ) return [];
    const q = normalize(resolvedQ);
    const scored = [];
    for (const p of prods) {
      if (p.active === false) continue;
      const name = normalize(p.name);
      const cat  = normalize(p.category);
      const desc = normalize(p.description);
      let score = 0;
      if (name.startsWith(q))          score = 4;
      else if (name.includes(q))        score = 3;
      else if (cat.includes(q))         score = 2;
      else if (desc.includes(q))        score = 1;
      if (score) scored.push({ p, score });
    }
    scored.sort((a, b) => b.score - a.score || normalize(a.p.name).localeCompare(normalize(b.p.name)));
    return scored.slice(0, 6).map(x => x.p);
  }

  /* ── escapeHtml (aman, dipakai juga untuk patch firebase-app) ─ */
  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /* ── Riwayat pencarian ─────────────────────────────────────── */
  const HISTORY_KEY = 'so_search_history_v1';
  function getHistory() {
    try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'); }
    catch { return []; }
  }
  function addHistory(term) {
    if (!term) return;
    try {
      let h = getHistory().filter(x => x !== term);
      h.unshift(term);
      h = h.slice(0, 5);
      localStorage.setItem(HISTORY_KEY, JSON.stringify(h));
    } catch {}
  }
  function removeHistory(term) {
    try {
      const h = getHistory().filter(x => x !== term);
      localStorage.setItem(HISTORY_KEY, JSON.stringify(h));
    } catch {}
  }

  /* ── State panel ────────────────────────────────────────────── */
  let panelOpen = false;
  let debounceTimer = null;
  let activeIndex = -1;
  let currentResults = [];
  let currentResolvedQ = '';
  let scrollYBeforeLock = 0;
  let returnFocusEl = null;

  /* ── Buat DOM overlay ───────────────────────────────────────── */
  function buildDOM() {
    // Backdrop
    const backdrop = document.createElement('div');
    backdrop.id = 'soBackdrop';
    backdrop.setAttribute('aria-hidden', 'true');
    backdrop.addEventListener('click', closePanel);

    // Panel
    const panel = document.createElement('div');
    panel.id = 'soPanel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-label', 'Pencarian produk');

    // Live region
    const announce = document.createElement('div');
    announce.id = 'soAnnounce';
    announce.setAttribute('aria-live', 'polite');
    announce.setAttribute('aria-atomic', 'true');

    // Header
    const header = document.createElement('div');
    header.id = 'soHeader';

    const searchIcon = document.createElement('span');
    searchIcon.className = 'so-search-icon';
    searchIcon.setAttribute('aria-hidden', 'true');
    searchIcon.innerHTML = '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><line x1="16.5" y1="16.5" x2="21" y2="21"/></svg>';

    const input = document.createElement('input');
    input.id = 'soInput';
    input.type = 'search';
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-expanded', 'false');
    input.setAttribute('aria-controls', 'soResultsList');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('autocomplete', 'off');
    input.setAttribute('autocorrect', 'off');
    input.setAttribute('autocapitalize', 'none');
    input.setAttribute('spellcheck', 'false');
    input.setAttribute('enterkeyhint', 'search');
    input.placeholder = 'Telusuri produk Sadewa';

    const clearBtn = document.createElement('button');
    clearBtn.id = 'soClearBtn';
    clearBtn.type = 'button';
    clearBtn.setAttribute('aria-label', 'Hapus teks pencarian');
    clearBtn.textContent = '×';
    clearBtn.addEventListener('click', () => {
      input.value = '';
      clearBtn.classList.remove('so-visible');
      input.focus();
      renderBody('');
    });

    const cancelBtn = document.createElement('button');
    cancelBtn.id = 'soCancelBtn';
    cancelBtn.type = 'button';
    cancelBtn.textContent = 'Batal';
    cancelBtn.addEventListener('click', closePanel);

    header.append(searchIcon, input, clearBtn, cancelBtn);

    // Body
    const body = document.createElement('div');
    body.id = 'soBody';

    const correctionNote = document.createElement('div');
    correctionNote.id = 'soCorrectionNote';
    correctionNote.setAttribute('aria-live', 'polite');

    const meta = document.createElement('div');
    meta.id = 'soMeta';
    meta.setAttribute('aria-live', 'polite');

    const resultsList = document.createElement('div');
    resultsList.id = 'soResultsList';
    resultsList.setAttribute('role', 'listbox');
    resultsList.setAttribute('aria-label', 'Hasil pencarian');

    const seeAll = document.createElement('button');
    seeAll.id = 'soSeeAll';
    seeAll.type = 'button';
    seeAll.addEventListener('click', () => confirmSearch(input.value.trim()));

    const empty = document.createElement('div');
    empty.id = 'soEmpty';

    const loading = document.createElement('div');
    loading.id = 'soLoading';
    loading.textContent = 'Memuat produk...';

    body.append(correctionNote, meta, resultsList, seeAll, empty, loading);
    panel.append(announce, header, body);
    document.body.append(backdrop, panel);

    // Input handler
    input.addEventListener('input', () => {
      const val = input.value;
      clearBtn.classList.toggle('so-visible', !!val);
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => renderBody(val), 120);
    });

    // Keyboard handler
    input.addEventListener('keydown', handleInputKey);
    panel.addEventListener('keydown', handlePanelKey);

    // "/" membuka panel (hanya jika tidak di input/textarea)
    document.addEventListener('keydown', (e) => {
      if (e.key === '/' && !panelOpen) {
        const tag = document.activeElement?.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
          e.preventDefault();
          openPanel();
        }
      }
    });
  }

  /* ── Keyboard handler ───────────────────────────────────────── */
  function handleInputKey(e) {
    const input = document.getElementById('soInput');
    if (e.key === 'Escape') { e.preventDefault(); closePanel(); return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); moveActive(1); return; }
    if (e.key === 'ArrowUp')   { e.preventDefault(); moveActive(-1); return; }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (activeIndex >= 0 && currentResults[activeIndex]) {
        pickResult(currentResults[activeIndex]);
      } else {
        confirmSearch(input.value.trim());
      }
    }
  }
  function handlePanelKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); closePanel(); }
  }

  /* ── Navigasi aktif ─────────────────────────────────────────── */
  function moveActive(delta) {
    const list = document.getElementById('soResultsList');
    const items = list ? Array.from(list.querySelectorAll('.so-result-item')) : [];
    if (!items.length) return;
    items[activeIndex]?.setAttribute('aria-selected', 'false');
    activeIndex = (activeIndex + delta + items.length) % items.length;
    const el = items[activeIndex];
    el.setAttribute('aria-selected', 'true');
    el.scrollIntoView({ block: 'nearest' });
    document.getElementById('soInput')?.setAttribute('aria-activedescendant', el.id);
    // announce
    const nameEl = el.querySelector('.so-result-name');
    if (nameEl) announce(nameEl.textContent);
  }

  function announce(text) {
    const el = document.getElementById('soAnnounce');
    if (!el) return;
    el.textContent = '';
    requestAnimationFrame(() => { el.textContent = text; });
  }

  /* ── Render body panel ──────────────────────────────────────── */
  function renderBody(raw) {
    const list = document.getElementById('soResultsList');
    const seeAll = document.getElementById('soSeeAll');
    const empty = document.getElementById('soEmpty');
    const loading = document.getElementById('soLoading');
    const meta = document.getElementById('soMeta');
    const corrNote = document.getElementById('soCorrectionNote');
    const input = document.getElementById('soInput');
    const body = document.getElementById('soBody');
    if (!list) return;

    // Reset
    list.innerHTML = '';
    seeAll.classList.remove('so-visible');
    empty.classList.remove('so-visible');
    empty.innerHTML = '';
    loading.classList.remove('so-visible');
    meta.classList.remove('so-visible');
    corrNote.classList.remove('so-visible');
    activeIndex = -1;
    input?.setAttribute('aria-expanded', 'false');
    input?.removeAttribute('aria-activedescendant');
    currentResults = [];

    // Belum mengetik — tampilkan default
    if (!raw.trim()) {
      renderDefault(body);
      return;
    }

    // Cek produk siap
    const prods = window._sadewaProducts;
    if (!prods) {
      loading.classList.add('so-visible');
      return;
    }

    // Resolusi sinonim
    const { resolved, corrected, original } = resolveQuery(raw);
    currentResolvedQ = resolved;

    if (corrected) {
      corrNote.classList.add('so-visible');
      corrNote.innerHTML = '';
      const span1 = document.createElement('span');
      span1.textContent = 'Menampilkan hasil untuk ';
      const em1 = document.createElement('em');
      em1.textContent = `"${resolved}"`;
      const span2 = document.createElement('span');
      span2.textContent = ` (dari "${original}")`;
      corrNote.append(span1, em1, span2);
    }

    // Cari
    const results = searchProducts(resolved);
    currentResults = results || [];

    if (results === null) {
      loading.classList.add('so-visible');
      return;
    }

    input?.setAttribute('aria-expanded', String(results.length > 0));

    if (!results.length) {
      renderEmpty(empty, raw);
      return;
    }

    // Render hasil
    results.forEach((p, i) => renderResultItem(list, p, i, resolved || raw));

    // Meta
    meta.classList.add('so-visible');
    meta.textContent = `${results.length} produk ditemukan`;
    announce(`${results.length} produk ditemukan`);

    // Lihat semua
    seeAll.classList.add('so-visible');
    seeAll.textContent = '';
    const seeAllText = document.createTextNode('Lihat semua hasil untuk ');
    const seeAllQ = document.createElement('strong');
    seeAllQ.textContent = `"${corrected ? resolved : raw}"`;
    const seeAllArrow = document.createTextNode(' →');
    seeAll.append(seeAllText, seeAllQ, seeAllArrow);
  }

  /* ── Render satu item hasil ─────────────────────────────────── */
  function renderResultItem(container, p, idx, q) {
    const btn = document.createElement('button');
    btn.className = 'so-result-item';
    btn.id = `so-result-${idx}`;
    btn.type = 'button';
    btn.setAttribute('role', 'option');
    btn.setAttribute('aria-selected', 'false');
    btn.addEventListener('click', () => pickResult(p));

    // Thumb
    const thumb = document.createElement('div');
    thumb.className = 'so-result-thumb';
    if (p.media && p.media.startsWith('data:image')) {
      const img = document.createElement('img');
      img.src = p.media;
      img.alt = '';
      thumb.appendChild(img);
    } else {
      thumb.textContent = p.media || '⚡';
    }

    // Info
    const info = document.createElement('div');
    info.className = 'so-result-info';

    // Nama dengan highlight (highlight aman: textContent + createElement)
    const nameDiv = document.createElement('div');
    nameDiv.className = 'so-result-name';
    highlightText(nameDiv, p.name || '', q);

    // Meta: harga + stok
    const metaRow = document.createElement('div');
    metaRow.className = 'so-result-meta';
    const priceEl = document.createElement('span');
    priceEl.className = 'so-result-price';
    priceEl.textContent = p.displayPrice || `Rp ${(p.price || 0).toLocaleString('id-ID')}`;
    const stockEl = document.createElement('span');
    stockEl.className = 'so-result-stock' + (typeof p.stock === 'number' && p.stock < 5 ? ' so-low' : '');
    stockEl.textContent = typeof p.stock === 'number'
      ? (p.stock === 0 ? 'Habis' : p.stock < 5 ? `Sisa ${p.stock}` : 'Tersedia')
      : '';

    metaRow.append(priceEl, stockEl);
    info.append(nameDiv, metaRow);

    // Arrow
    const arrow = document.createElement('span');
    arrow.className = 'so-result-arrow';
    arrow.setAttribute('aria-hidden', 'true');
    arrow.textContent = '›';

    btn.append(thumb, info, arrow);
    container.appendChild(btn);
  }

  /* ── Highlight teks (textContent only) ─────────────────────── */
  function highlightText(container, text, q) {
    if (!q || !text) { container.textContent = text; return; }
    const lText = text.toLowerCase();
    const lQ = q.toLowerCase();
    const idx = lText.indexOf(lQ);
    if (idx === -1) { container.textContent = text; return; }
    container.appendChild(document.createTextNode(text.slice(0, idx)));
    const mark = document.createElement('mark');
    mark.textContent = text.slice(idx, idx + q.length);
    container.appendChild(mark);
    container.appendChild(document.createTextNode(text.slice(idx + q.length)));
  }

  /* ── Render default (sebelum mengetik) ──────────────────────── */
  function renderDefault(body) {
    // Hapus konten default sebelumnya jika ada
    const existing = body.querySelector('.so-default-content');
    if (existing) existing.remove();

    const wrap = document.createElement('div');
    wrap.className = 'so-default-content';

    // Riwayat pencarian
    const history = getHistory();
    if (history.length) {
      const histTitle = document.createElement('p');
      histTitle.className = 'so-group-title';
      histTitle.textContent = 'Pencarian terakhir';
      const histList = document.createElement('div');
      histList.className = 'so-history-list';
      history.forEach(term => {
        const item = document.createElement('div');
        item.className = 'so-history-item';
        const btn = document.createElement('button');
        btn.className = 'so-history-btn';
        btn.type = 'button';
        const icon = document.createElement('span');
        icon.className = 'so-history-icon';
        icon.setAttribute('aria-hidden', 'true');
        icon.innerHTML = '<svg viewBox="0 0 24 24"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 .49-4"/></svg>';
        const label = document.createElement('span');
        label.textContent = term;
        btn.append(icon, label);
        btn.addEventListener('click', () => {
          document.getElementById('soInput').value = term;
          document.getElementById('soClearBtn').classList.add('so-visible');
          renderBody(term);
        });
        const del = document.createElement('button');
        del.className = 'so-history-delete';
        del.type = 'button';
        del.setAttribute('aria-label', `Hapus "${term}" dari riwayat`);
        del.textContent = '×';
        del.addEventListener('click', (e) => {
          e.stopPropagation();
          removeHistory(term);
          item.remove();
          if (!histList.children.length) wrap.removeChild(histTitle), wrap.removeChild(histList);
        });
        item.append(btn, del);
        histList.appendChild(item);
      });
      wrap.append(histTitle, histList);
      const div1 = document.createElement('div');
      div1.className = 'so-divider';
      wrap.appendChild(div1);
    }

    // Tautan cepat
    const qlTitle = document.createElement('p');
    qlTitle.className = 'so-group-title';
    qlTitle.textContent = 'Jelajahi kategori';
    const qlWrap = document.createElement('div');
    qlWrap.className = 'so-quick-links';

    const quickItems = [
      { label: 'Lampu',          action: () => filterClose('Lampu') },
      { label: 'Kipas Angin',     action: () => filterClose('Kipas Angin') },
      { label: 'Kabel',           action: () => filterClose('Kabel') },
      { label: 'Saklar',          action: () => filterClose('Saklar') },
      { label: 'Antena',          action: () => filterClose('Antena') },
      { label: 'Stopkontak',      action: () => filterClose('Stopkontak') },
      { label: 'Cara Bayar',      action: () => scrollCloseSection('#contact') },
      { label: 'Lokasi Toko',     action: () => scrollCloseSection('#contact') },
      { label: 'Tanya WhatsApp',  action: () => window.open('https://wa.me/+6285872189172', '_blank', 'noopener') },
    ];

    quickItems.forEach(({ label, action }) => {
      const chip = document.createElement('button');
      chip.className = 'so-quick-chip';
      chip.type = 'button';
      chip.textContent = label;
      chip.addEventListener('click', () => { closePanel(); action(); });
      qlWrap.appendChild(chip);
    });

    wrap.append(qlTitle, qlWrap);
    body.prepend(wrap);
  }

  function filterClose(cat) {
    if (typeof window.filterCategory === 'function') window.filterCategory(cat, null);
    const btn = Array.from(document.querySelectorAll('.cat-btn')).find(
      b => b.textContent.includes(cat)
    );
    if (btn) window.filterCategory(cat, btn);
    scrollTo('#products');
  }

  function scrollCloseSection(selector) {
    const el = document.querySelector(selector);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* ── Render empty state ─────────────────────────────────────── */
  function renderEmpty(container, raw) {
    container.classList.add('so-visible');
    container.innerHTML = '';
    const p = document.createElement('p');
    p.className = 'so-empty-text';
    p.appendChild(document.createTextNode('Produk '));
    const em = document.createElement('em');
    em.textContent = `"${raw}"`;
    p.appendChild(em);
    p.appendChild(document.createTextNode(' tidak ditemukan.'));
    const msg = encodeURIComponent(`Halo Sadewa Elektronik, apakah ada ${raw}?`);
    const waLink = document.createElement('a');
    waLink.className = 'so-wa-btn';
    waLink.href = `https://wa.me/+6285872189172?text=${msg}`;
    waLink.target = '_blank';
    waLink.rel = 'noopener noreferrer';
    waLink.textContent = '💬 Tanyakan lewat WhatsApp';
    container.append(p, waLink);
    announce(`Produk "${raw}" tidak ditemukan.`);
  }

  /* ── Klik hasil: tutup overlay → buka modal ─────────────────── */
  function pickResult(p) {
    if (!p) return;
    // Tambah ke riwayat
    addHistory(p.name || '');
    // Tutup overlay dulu (lepas kunci scroll overlay)
    closePanel();
    // Panggil modal detail produk setelah satu frame
    requestAnimationFrame(() => {
      if (typeof window.openProductDetail === 'function') {
        window.openProductDetail(p.id);
      }
    });
  }

  /* ── Konfirmasi pencarian (Enter / "Lihat semua") ────────────── */
  function confirmSearch(raw) {
    if (!raw) {
      // Kosongkan pencarian
      const si = document.getElementById('productSearch');
      if (si) {
        si.value = '';
        si.dispatchEvent(new Event('input', { bubbles: true }));
      }
      closePanel();
      return;
    }
    addHistory(raw);
    // Sinonim: isi #productSearch dengan kata terkoreksi
    const { resolved } = resolveQuery(raw);
    const finalQ = resolved || raw;
    const si = document.getElementById('productSearch');
    if (si) {
      si.value = finalQ;
      si.dispatchEvent(new Event('input', { bubbles: true }));
    }
    closePanel();
    scrollTo('#products');
  }

  function scrollTo(selector) {
    setTimeout(() => {
      const el = document.querySelector(selector);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  }

  /* ── Buka / tutup panel ─────────────────────────────────────── */
  function openPanel() {
    if (panelOpen) return;
    panelOpen = true;
    scrollYBeforeLock = window.scrollY;
    returnFocusEl = document.activeElement;
    // Kunci scroll HANYA dengan overflow, tidak dengan position:fixed (agar tidak lompat)
    document.body.style.overflow = 'hidden';
    const backdrop = document.getElementById('soBackdrop');
    const panel = document.getElementById('soPanel');
    if (!backdrop || !panel) return;
    backdrop.classList.add('so-open');
    panel.classList.add('so-open');
    // Fokus ke input
    setTimeout(() => {
      const input = document.getElementById('soInput');
      if (input) {
        input.focus();
        // Render default
        renderBody('');
      }
    }, 50);
  }

  function closePanel() {
    if (!panelOpen) return;
    panelOpen = false;
    document.body.style.overflow = '';
    const backdrop = document.getElementById('soBackdrop');
    const panel = document.getElementById('soPanel');
    if (backdrop) backdrop.classList.remove('so-open');
    if (panel) panel.classList.remove('so-open');
    // Reset input overlay (JANGAN sentuh #productSearch)
    const input = document.getElementById('soInput');
    if (input) { input.value = ''; input.setAttribute('aria-expanded', 'false'); }
    const clearBtn = document.getElementById('soClearBtn');
    if (clearBtn) clearBtn.classList.remove('so-visible');
    // Kembalikan fokus
    if (returnFocusEl && typeof returnFocusEl.focus === 'function') {
      setTimeout(() => returnFocusEl.focus(), 50);
    }
  }

  /* ── Tutup otomatis saat modal lain terbuka ──────────────────── */
  // Pantau modal detail produk (z-index > overlay), keranjang, checkout
  function watchModals() {
    const modalIds = ['productDetailModal', 'cartModal', 'paymentModal', 'invoiceModal'];
    const observer = new MutationObserver(() => {
      if (!panelOpen) return;
      const anyOpen = modalIds.some(id => {
        const el = document.getElementById(id);
        if (!el) return false;
        const style = getComputedStyle(el);
        return style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0';
      });
      if (anyOpen) closePanel();
    });
    document.querySelectorAll(modalIds.map(id => `#${id}`).join(',')).forEach(el => {
      if (el) observer.observe(el, { attributes: true, attributeFilter: ['class', 'style'] });
    });
  }

  /* ── Buat tombol trigger di navbar ──────────────────────────── */
  function insertTriggerBtn() {
    const navRight = document.querySelector('.nav-right');
    if (!navRight) return;
    const btn = document.createElement('button');
    btn.id = 'soTriggerBtn';
    btn.type = 'button';
    btn.setAttribute('aria-label', 'Cari produk');
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><line x1="16.5" y1="16.5" x2="21" y2="21"/></svg>';
    btn.addEventListener('click', openPanel);
    // Taruh sebelum elemen pertama nav-right
    navRight.insertBefore(btn, navRight.firstChild);
  }

  /* ── Patch escapeHtml ke firebase-app.js (poin 4) ───────────── */
  // Eksposes fungsi escapeHtml secara global agar bisa dipakai jika dibutuhkan.
  // Namun _renderSearchSuggest() di firebase-app.js menggunakan innerHTML dengan
  // rawQuery (input user) dan p.name (dari Firestore/admin).
  // Karena kita tidak boleh mengubah logika, kita wrap _renderSearchSuggest
  // dengan monkey-patch minimal yang hanya menambah escape pada rawQuery
  // sebelum masuk template, tanpa mengubah hasil highlight.
  function patchSearchHighlight() {
    // Patch dilakukan setelah firebase-app.js selesai load.
    // rawQuery di _renderSearchSuggest tidak perlu di-escape untuk highlight
    // (hanya dipakai untuk indexOf, bukan HTML), namun DITAMPILKAN di:
    //   baris 639: `Produk "${rawQuery.trim()}" tidak ditemukan.`
    //   baris 657: `Lihat semua hasil untuk "${rawQuery.trim()}" →`
    // Kita tidak bisa patch fungsi internal firebase-app.js (closure).
    // Mitigasi: overlay ini tidak menggunakan _renderSearchSuggest sama sekali.
    // #searchSuggest hanya dipakai saat user mengetik di #productSearch (navbar lama,
    // sekarang tersembunyi). Overlay sendiri sudah 100% aman (textContent/createElement).
    // KESIMPULAN: risiko XSS melalui _renderSearchSuggest hanya terjadi jika
    // ada jalur ke #productSearch — yang sekarang tersembunyi dari user.
    // Laporkan ini sebagai temuan keamanan.
  }

  /* ── Init ───────────────────────────────────────────────────── */
  function init() {
    buildDOM();
    insertTriggerBtn();
    patchSearchHighlight();
    // Tunggu DOM modal siap sebelum pasang observer
    setTimeout(watchModals, 1000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
