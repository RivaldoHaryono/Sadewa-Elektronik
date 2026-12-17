
var _sadewaModalLockCount = 0;

// ═══════════════════════════════════════════════════════════
// CATEGORIES — sumber tunggal daftar kategori produk.
// Dipakai untuk render: #categoryBar, #adminCategory, #adminFilterCat
// Tidak mengubah logika filterCategory() atau firebase-app.js.
// ═══════════════════════════════════════════════════════════
var CATEGORIES = [
  { value: 'Lampu',      emoji: '', label: 'Lampu' },
  { value: 'Kipas Angin',emoji: '', label: 'Kipas Angin' },
  { value: 'Kabel',      emoji: '', label: 'Kabel' },
  { value:'Saklar', emoji:'', label:'Saklar'},
  { value: 'Antena',     emoji: '', label: 'Antena' },
  { value: 'Stopkontak', emoji: '', label: 'Stopkontak' },
  { value: 'Lainnya',    emoji: '', label: 'Lainnya' },
];

// Render #categoryBar (tombol filter produk)
function renderCategoryBar() {
  var bar = document.getElementById('categoryBar');
  if (!bar) return;
  // Tombol "Semua" selalu ada
  var html = '<button class="cat-btn active" onclick="filterCategory(&apos;all&apos;, this)"> Semua</button>';
  CATEGORIES.forEach(function (c) {
    html += '<button class="cat-btn" onclick="filterCategory(&apos;' + c.value + '&apos;, this)">' +
            c.label + '</button>';
  });
  bar.innerHTML = html;
}

// Render #adminCategory (dropdown form tambah/edit produk)
function renderAdminCategorySelect() {
  var sel = document.getElementById('adminCategory');
  if (!sel) return;
  var html = '<option value="">-- Pilih Kategori --</option>';
  CATEGORIES.forEach(function (c) {
    html += '<option value="' + c.value + '">' + c.emoji + ' ' + c.label + '</option>';
  });
  sel.innerHTML = html;
}

// Render #adminFilterCat (dropdown filter daftar produk)
function renderAdminFilterCat() {
  var sel = document.getElementById('adminFilterCat');
  if (!sel) return;
  var html = '<option value="all">Semua</option>';
  CATEGORIES.forEach(function (c) {
    html += '<option value="' + c.value + '">' + c.label + '</option>';
  });
  sel.innerHTML = html;
}

// Jalankan saat DOM siap
document.addEventListener('DOMContentLoaded', function () {
  renderCategoryBar();
  renderAdminCategorySelect();
  renderAdminFilterCat();
});


window.lockBodyScroll = function () {
  _sadewaModalLockCount++;
  document.body.style.overflow = 'hidden';
};
window.unlockBodyScroll = function () {
  _sadewaModalLockCount = Math.max(0, _sadewaModalLockCount - 1);
  if (_sadewaModalLockCount === 0) document.body.style.overflow = '';
};

// Fase 4.1: fungsi scroll ke section kontak (menggantikan inline scrollIntoView di hero)
window.scrollToContact = function () {
  var el = document.getElementById('contact');
  if (el) el.scrollIntoView({ behavior: 'smooth' });
};

(function () {
  'use strict';

  function getProducts() { return (window._sadewaProducts || []).filter(function (p) { return p.active !== false; }); }
  function escHtml(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  function appendMsg(cls, html) {
    var log = document.getElementById('chatlog'); if (!log) return;
    var d = document.createElement('div'); d.className = 'message ' + cls; d.innerHTML = html;
    log.appendChild(d); log.scrollTop = log.scrollHeight;
  }

  function appendChips(chips) {
    var log = document.getElementById('chatlog'); if (!log || !chips || !chips.length) return;
    var wrap = document.createElement('div'); wrap.className = 'chat-chips';
    chips.forEach(function (chip) {
      var btn = document.createElement('button'); btn.className = 'chat-chip'; btn.textContent = chip;
      btn.addEventListener('click', function () {
        // FIX: dulu ini menghapus SEMUA .chat-chips di seluruh riwayat chat
        // (querySelectorAll ke seluruh document), jadi chip dari balasan
        // sebelumnya ikut hilang. Sekarang hanya hapus grup chip yang baru
        // diklik (wrap ini sendiri), riwayat sebelumnya tetap ada.
        wrap.remove();
        triggerSend(chip);
      });
      wrap.appendChild(btn);
    });
    log.appendChild(wrap); log.scrollTop = log.scrollHeight;
  }

  function showTyping() {
    var log = document.getElementById('chatlog'); if (!log) return;
    var d = document.createElement('div'); d.id = 'typingIndicator'; d.className = 'typing-indicator';
    d.innerHTML = '<div class="typing-dot"></div><div class="typing-dot"></div><div class="typing-dot"></div>';
    log.appendChild(d); log.scrollTop = log.scrollHeight;
  }
  function hideTyping() { var el = document.getElementById('typingIndicator'); if (el) el.remove(); }

  function genReply(raw) {
    var products = getProducts(), q = raw.toLowerCase().trim();
    if (/^(halo|hai|hi|hello|hei|assalam|selamat|permisi|mau tanya|tes|test)/.test(q)) return { html:'Halo! Selamat datang di <b>Sadewa Elektronik</b> <br>Ada yang bisa saya bantu?', chips: ['Lampu','Kipas Angin','Kabel','Saklar','Antena','Stopkontak','Daftar Harga','Lokasi','Jam Buka','Cara Bayar'] };
    if (/terima kasih|makasih|thanks/.test(q)) return { html:'Sama-sama! Ada yang lain?', chips: ['Lampu','Kipas Angin','Kabel','Lokasi'] };
    if (/jam|buka|tutup|operasional/.test(q)) return { html:'⏰ <b>Jam Operasional:</b><br>Senin–Minggu: 08:00–20:00 WIB<br><br>Buka setiap hari!', chips: ['Lokasi','WhatsApp','Lihat Produk'] };
    if (/lokasi|alamat|dimana|cidahu|maps/.test(q)) return { html:'<b>Sadewa Elektronik:</b><br>Bojong-pari, Cidahu, West Java<br><a href="https://maps.app.goo.gl/GF1r9Dp8J8ZhPWfj7"target="_blank"style="color:var(--primary);"> Buka Google Maps</a>', chips: ['Jam Buka','WhatsApp','Lihat Produk'] };
    if (/whatsapp|wa |kontak|telepon|hubungi/.test(q)) return { html:'<b>Kontak:</b><br>WhatsApp: <b>+62 858-7218-9172</b><br><a href="https://wa.me/+6285872189172"target="_blank"style="color:var(--primary);"> Chat Sekarang</a>', chips: ['Lokasi','Jam Buka'] };
    if (/bayar|pembayaran|transfer|gopay|ovo|dana|qris|bca|mandiri/.test(q)) return { html:'<b>Metode Bayar:</b><br> Transfer Bank: BRI<br> QRIS (bisa pakai e-wallet/m-banking apa saja)', chips: ['Cara Beli','Lihat Produk'] };
    if (/cara beli|cara pesan|gimana/.test(q)) return { html:'<b>Cara Beli:</b><br>1. Pilih produk<br>2. Pilih varian<br>3. Klik <b>Beli Sekarang</b><br>4. Pilih metode bayar<br>5. Detail terkirim ke WhatsApp!', chips: ['Cara Bayar','Lampu','Kipas Angin'] };
    if (/^(daftar|semua|produk apa|ada apa|daftar harga)|^produk$|^semua produk$/.test(q)) {
      if (!products.length) return { html:'Produk sedang dimuat, coba lagi sebentar ya...', chips: ['Coba Lagi','Lokasi','WhatsApp'] };
      var r ='<b>Produk kami ('+ products.length +'item):</b><br><br>';
      products.slice(0, 10).forEach(function (p, i) { r += (i + 1) + '. ' + p.name + ' — <span style="color:var(--primary);font-weight:700;">Rp ' + p.price.toLocaleString('id-ID') + '</span><br>'; });
      if (products.length > 10) r += '<br>...dan ' + (products.length - 10) + ' lainnya.';
      return { html: r, chips: ['Lampu','Kipas Angin','Kabel','Saklar'] };
    }
    if (/rekomen|rekomendasi|saran|terbaik/.test(q)) {
      var catKw = { 'Lampu': ['lampu', 'led', 'bohlam', 'watt'], 'Kipas Angin': ['kipas', 'fan'], 'Kabel': ['kabel'], 'Saklar': ['saklar'], 'Stopkontak': ['stopkontak', 'colokan'] };
      var matched = null;
      for (var cat in catKw) { if (catKw[cat].some(function (k) { return q.indexOf(k) !== -1; })) { matched = cat; break; } }
      var pool = matched ? products.filter(function (p) { return p.category === matched; }) : products;
      if (!pool.length) return { html:'Hubungi kami via <a href="https://wa.me/+6285872189172"target="_blank"style="color:var(--primary);">WhatsApp</a>.', chips: ['WhatsApp'] };
      var r = '<b>Rekomendasi' + (matched ? ' ' + matched : '') + ':</b><br><br>';
      pool.slice(0, 3).forEach(function (p, i) { r += (i + 1) +'. <b>'+ p.name +'</b><br> Rp'+ p.price.toLocaleString('id-ID') +'<br><br>'; });
      return { html: r, chips: ['Cara Beli','Cara Bayar'] };
    }
    var catMap = [
      { kw: 'Ada lampu apa?', cat: 'Lampu' }, { kw: 'lampu', cat: 'Lampu' },
      { kw: 'Kipas angin ada?', cat: 'Kipas Angin' }, { kw: 'kipas angin', cat: 'Kipas Angin' }, { kw: 'kipas', cat: 'Kipas Angin' },
      { kw: 'Kabel apa saja?', cat: 'Kabel' }, { kw: 'kabel', cat: 'Kabel' },
      { kw:'saklar', cat:'Saklar'}, { kw:'saklar', cat:'Saklar'},
      { kw: 'Antena TV ada?', cat: 'Antena' }, { kw: 'antena', cat: 'Antena' },
      { kw: 'Ada colokan T?', cat: 'Stopkontak' }, { kw: 'stopkontak', cat: 'Stopkontak' },
      { kw: 'lainnya', cat: 'Lainnya' }
    ];
    for (var ci = 0; ci < catMap.length; ci++) {
      if (q.indexOf(catMap[ci].kw) !== -1) {
        var catName = catMap[ci].cat;
        var catProds = products.filter(function (p) { return p.category === catName; });
        if (!catProds.length) return { html:'Belum ada produk <b>'+ catName +'</b>. Hubungi <a href="https://wa.me/+6285872189172"target="_blank"style="color:var(--primary);">WhatsApp</a>.', chips: ['WhatsApp'] };
        var r = '<b>' + catName + ' (' + catProds.length + ' produk):</b><br><br>';
        catProds.forEach(function (p) {
          var icon = (p.media && p.media.startsWith('data:image')) ?'<img src="'+ p.media +'"style="width:48px;height:36px;object-fit:cover;border-radius:6px;vertical-align:middle;margin-right:6px;">':'<span style="font-size:1.1rem;margin-right:6px;">'+ (p.media ||'') +'</span>';
          r += '<div style="display:flex;align-items:center;padding:4px 0;border-bottom:1px dashed rgba(255,255,255,0.08);">' + icon + '<span><b>' + p.name + '</b> — <span style="color:var(--primary);">Rp ' + p.price.toLocaleString('id-ID') + '</span></span></div>';
        });
        return { html: r, chips: ['Cara Beli','Cara Bayar','WhatsApp'] };
      }
    }
    if (/harga/.test(q)) {
      var nm = products.find(function (p) { return q.indexOf(p.name.toLowerCase()) !== -1; });
      if (nm) return { html:'<b>'+ nm.name +'</b>: <span style="color:var(--primary);font-weight:800;">Rp'+ nm.price.toLocaleString('id-ID') +'</span>', chips: ['Cara Beli','Cara Bayar'] };
      return { html:'Sebutkan nama produk. Contoh: <em>"harga lampu LED"</em>', chips: ['Lampu','Kipas Angin'] };
    }
    var exact = products.find(function (p) { return q.indexOf(p.name.toLowerCase()) !== -1 || p.name.toLowerCase().indexOf(q) !== -1; });
    if (exact) {
      var icon2 = (exact.media && exact.media.startsWith('data:image')) ?'<img src="'+ exact.media +'"style="width:110px;height:80px;object-fit:cover;border-radius:10px;display:block;margin:8px 0;">':'<div style="font-size:2.5rem;margin:8px 0;">'+ (exact.media ||'') +'</div>';
      return { html:'<b>'+ exact.name +'</b><br>'+ icon2 +'<span style="color:var(--primary);font-weight:800;">Rp'+ exact.price.toLocaleString('id-ID') +'</span><br> Stok:'+ (exact.stock ||'Tersedia'), chips: ['Cara Beli','Cara Bayar','WhatsApp'] };
    }
    var partials = products.filter(function (p) { return p.name.toLowerCase().indexOf(q) !== -1 || (p.description && p.description.toLowerCase().indexOf(q) !== -1); });
    if (partials.length) {
      var r = '<b>' + partials.length + ' produk</b>:<br><br>';
      partials.slice(0, 5).forEach(function (p) { r += '• <b>' + p.name + '</b> — Rp ' + p.price.toLocaleString('id-ID') + '<br>'; });
      return { html: r, chips: ['Cara Beli', 'WhatsApp'] };
    }
    return { html:'Maaf, tidak ada info tentang"<b>'+ escHtml(raw) +'</b>".', chips: ['Lampu','Kipas Angin','Kabel','Lokasi','Jam Buka','Cara Bayar'] };
  }

  function triggerSend(text) {
    var inp = document.getElementById('userInput'), btn = document.getElementById('sendBtn');
    if (!text && inp) text = inp.value.trim(); if (!text) return;
    if (inp) inp.value = ''; if (btn) btn.disabled = true;
    appendMsg('user-message', '<b>Anda:</b><br>' + escHtml(text));
    showTyping();
    setTimeout(function () {
      hideTyping();
      var result = genReply(text);
      appendMsg('bot-message', '<b>Sadewa AI:</b><br>' + result.html);
      if (result.chips && result.chips.length) appendChips(result.chips);
      if (btn) btn.disabled = false;
      if (inp) inp.focus();
    }, 450 + Math.floor(Math.random() * 350));
  }

  window.handleSend = function () { triggerSend(null); };

  function initChatbot() {
    appendMsg('bot-message','<b>Sadewa AI:</b><br>Halo! Selamat datang di <b>Sadewa Elektronik</b> <br>Pilih topik atau ketik pertanyaan:');
    appendChips(['Lampu','Kipas Angin','Kabel','Saklar','Antena','Stopkontak','Daftar Harga','Lokasi','Jam Buka','Cara Bayar']);
    var inp = document.getElementById('userInput');
    if (inp) inp.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); window.handleSend(); } });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initChatbot);
  else initChatbot();
})();

// ============================================================
// AUTO-SAVE ALAMAT PENGIRIMAN
// ============================================================
(function () {
  var STORAGE_KEY = 'sadewa_shipping_address_v1';
  var FIELDS = ['shipName', 'shipPhone', 'shipRegion', 'shipAddress', 'shipDetail', 'shipNote'];
  var saveTimer;

  function loadSavedAddress() {
    try {
      var saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      if (!Object.keys(saved).length) return;
      FIELDS.forEach(function (fieldId) {
        var el = document.getElementById(fieldId);
        if (el && saved[fieldId]) el.value = saved[fieldId];
      });
      showAddressSavedBanner();
    } catch (e) {}
  }

  function saveAddress() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      try {
        var data = {};
        FIELDS.forEach(function (fieldId) {
          var el = document.getElementById(fieldId);
          if (el) data[fieldId] = el.value;
        });
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      } catch (e) {}
    }, 800);
  }

  function showAddressSavedBanner() {
    if (document.getElementById('addressAutoFillBanner')) return;
    var step1 = document.getElementById('checkoutStep1'); if (!step1) return;
    var banner = document.createElement('div');
    banner.id = 'addressAutoFillBanner';
    banner.style.cssText = 'background:rgba(16,185,129,0.12);border:1px solid rgba(16,185,129,0.35);border-radius:10px;padding:0.75rem 1rem;margin-bottom:1rem;display:flex;align-items:center;justify-content:space-between;gap:0.75rem;font-size:0.88rem';
    banner.innerHTML ='<span style="color:#10b981;font-weight:700;"> Alamat diisi otomatis dari pembelian sebelumnya</span><button onclick="clearSavedAddress()"style="background:none;border:1px solid rgba(239,68,68,0.4);color:#ef4444;border-radius:6px;padding:3px 10px;font-size:0.78rem;font-weight:700;cursor:pointer;"> Hapus</button>';
    step1.insertBefore(banner, step1.firstChild);
  }

  window.clearSavedAddress = function () {
    localStorage.removeItem(STORAGE_KEY);
    FIELDS.forEach(function (fieldId) { var el = document.getElementById(fieldId); if (el) el.value = ''; });
    var banner = document.getElementById('addressAutoFillBanner'); if (banner) banner.remove();
  };

  function attachListeners() {
    FIELDS.forEach(function (fieldId) {
      var el = document.getElementById(fieldId);
      if (el) { el.addEventListener('input', saveAddress); el.addEventListener('change', saveAddress); }
    });
  }

  // Hook ke openPaymentModal
  var origOpenPaymentModal = window.openPaymentModal;
  window.openPaymentModal = function () {
    if (origOpenPaymentModal) origOpenPaymentModal.apply(this, arguments);
    setTimeout(function () { attachListeners(); loadSavedAddress(); }, 100);
  };

  document.addEventListener('DOMContentLoaded', attachListeners);
})();

// ============================================================
// CHAT PAGE SYSTEM (Buyer Fullscreen Chat)
// ============================================================
(function () {
  'use strict';

  function _esc(t) { return String(t || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>'); }
  function _fmtTime(ts) {
    if (!ts) return '';
    const d = ts.toDate ? ts.toDate() : new Date(ts);
    const now = new Date(), diff = now - d;
    if (diff < 60000) return 'Baru saja';
    if (diff < 3600000) return Math.floor(diff / 60000) + ' mnt lalu';
    if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
  }

  let _cpOpen = false, _cpUnread = 0, _cpMsgUnsub = null;
  // Dipakai untuk incremental rendering (penanda tanggal terakhir yang sudah
  // dirender) & untuk tahu apakah area chat sedang menampilkan state kosong.
  let _cpLastRenderedDate = '';
  let _cpShowingEmptyState = false;

  window._cpShowToast = function (msg) {
    const t = document.getElementById('cpToast'); if (!t) return;
    t.textContent = msg; t.classList.add('show');
    setTimeout(() => t.classList.remove('show'), 2800);
  };

  function _updateCpBadges() {
    const dot = document.getElementById('navChatDot');
    const mbnBadge = document.getElementById('mbnChatBadge');
    const bubbleBadge = document.getElementById('chatBubbleUnread');
    if (dot) {
      if (_cpUnread > 0) { dot.textContent = _cpUnread > 9 ? '9+' : _cpUnread; dot.classList.add('show'); }
      else dot.classList.remove('show');
    }
    if (mbnBadge) {
      if (_cpUnread > 0) { mbnBadge.textContent = _cpUnread; mbnBadge.classList.add('visible'); }
      else mbnBadge.classList.remove('visible');
    }
    if (bubbleBadge) {
      if (_cpUnread > 0) { bubbleBadge.textContent = _cpUnread; bubbleBadge.classList.add('visible'); }
      else bubbleBadge.classList.remove('visible');
    }
  }

  window.openChatPage = function () {
    const overlay = document.getElementById('chatPageOverlay'); if (!overlay) return;
    const wasOpen = _cpOpen;
    overlay.classList.add('active');
    _cpOpen = true; _cpUnread = 0; _updateCpBadges();
    if (!wasOpen) window.lockBodyScroll();
    _cpLoadMessages();
    setTimeout(() => {
      const area = document.getElementById('cpMessagesArea');
      if (area) area.scrollTop = area.scrollHeight;
      document.getElementById('cpInput')?.focus();
    }, 150);
  };

  window.closeChatPage = function () {
    const overlay = document.getElementById('chatPageOverlay'); if (!overlay) return;
    const wasOpen = _cpOpen;
    overlay.classList.remove('active');
    _cpOpen = false;
    if (wasOpen) window.unlockBodyScroll();
    _cpMarkRead();
  };

  window.addEventListener('popstate', function () {
    if (_cpOpen) { window.closeChatPage(); history.pushState(null, '', location.href); }
  });

  async function _cpLoadMessages() {
    const area = document.getElementById('cpMessagesArea'); if (!area) return;
    if (_cpMsgUnsub) { _cpMsgUnsub(); _cpMsgUnsub = null; }
    _cpLastRenderedDate = '';
    _cpShowingEmptyState = false;
    area.innerHTML = '<div class="cp-typing"><div class="cp-typing-dot"></div><div class="cp-typing-dot"></div><div class="cp-typing-dot"></div></div>';
    // Tunggu UID Firebase siap (biasanya nyaris instan kalau pengunjung sudah
    // pernah buka web ini sebelumnya). window._sadewaWaitForUID datang dari
    // firebase-app.js -- jembatan resmi supaya ID-nya selalu sama & valid.
    const sid = window._sadewaWaitForUID ? await window._sadewaWaitForUID() : null;
    if (!sid) { _cpShowEmpty(); return; }
    const tryLoad = function () {
      if (!window._sadewaDb) { setTimeout(tryLoad, 500); return; }
      const { collection, query, orderBy, onSnapshot } = window._sadewaFirestore;
      const db = window._sadewaDb;
      _cpMsgUnsub = onSnapshot(
        query(collection(db, 'sadewaChats', sid, 'messages'), orderBy('createdAt', 'asc')),
        function (snap) {
          const area2 = document.getElementById('cpMessagesArea'); if (!area2) return;
          if (!snap.docs.length) {
            _cpShowEmpty();
            _cpShowingEmptyState = true;
            _cpLastRenderedDate = '';
            return;
          }
          // Kalau area masih menampilkan state kosong/typing dari sebelumnya,
          // bersihkan sekali sebelum mulai render incremental.
          if (_cpShowingEmptyState || area2.querySelector('.cp-typing')) {
            area2.innerHTML = '';
            _cpShowingEmptyState = false;
            _cpLastRenderedDate = '';
          }
          // Incremental rendering: jangan innerHTML='' + render ulang semua
          // pesan tiap ada perubahan. Terapkan hanya perubahan yang terjadi
          // (added/modified/removed), pakai ID pesan Firestore sebagai
          // identifier DOM (data-message-id).
          snap.docChanges().forEach(function (change) {
            const msgId = change.doc.id;
            const msg = change.doc.data();
            if (change.type === 'added') {
              if (!area2.querySelector(`[data-message-id="${msgId}"]`)) {
                const msgDate = msg.createdAt?.toDate ? msg.createdAt.toDate().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
                if (msgDate && msgDate !== _cpLastRenderedDate) {
                  _cpLastRenderedDate = msgDate;
                  const sep = document.createElement('div'); sep.className = 'cp-date-sep'; sep.textContent = msgDate;
                  area2.appendChild(sep);
                }
                _cpAppendMsg(msg, msgId, area2);
              }
            } else if (change.type === 'modified') {
              _cpUpdateMsgEl(msg, msgId, area2);
            } else if (change.type === 'removed') {
              const el = area2.querySelector(`[data-message-id="${msgId}"]`);
              if (el) el.remove();
            }
          });
          if (_cpOpen) { area2.scrollTop = area2.scrollHeight; _cpMarkRead(); }
          else {
            const newUnread = snap.docs.filter(d => d.data().sender === 'seller' && !d.data().readByBuyer).length;
            if (newUnread > _cpUnread) window._cpShowToast('Pesan baru dari Sadewa Elektronik!');
            _cpUnread = newUnread; _updateCpBadges();
          }
        }
      );
    };
    tryLoad();
  }

  function _cpShowEmpty() {
    const area = document.getElementById('cpMessagesArea'); if (!area) return;
    area.innerHTML = `<div class="cp-empty">
      <div class="cp-empty-icon"></div>
      <div class="cp-empty-title">Belum ada percakapan</div>
      <div class="cp-empty-desc">Mulai chat dengan admin kami<br>untuk bertanya tentang produk atau pesanan</div>
      <button class="cp-empty-start-btn"onclick="cpSendChip('Halo, saya ingin bertanya tentang produk')"> Mulai Chat</button>
    </div>`;
  }

  function _cpMsgHtml(msg) {
    const sent = msg.sender === 'buyer';
    let content = '';
    if (msg.orderCard) {
      const items = (msg.orderCard.items || []).map(i => `<div class="cp-order-item">• ${_esc(i.name)}${i.variant ? ` (${_esc(i.variant)})` : ''} ×${i.qty}</div>`).join('');
      content =`<div class="cp-order-card"><div class="cp-order-card-title"> Detail Pesanan</div>${items}<div class="cp-order-total">Total: Rp ${Number(msg.orderCard.total || 0).toLocaleString('id-ID')}</div><div class="cp-order-status"> Pesanan Dikonfirmasi</div></div>`;
    } else { content = `<div class="cp-bubble">${_esc(msg.text)}</div>`; }
    return content + `<div class="cp-msg-time">${sent ? 'Anda' : 'Sadewa'} · ${_fmtTime(msg.createdAt)}</div>`;
  }

  function _cpAppendMsg(msg, msgId, container) {
    const sent = msg.sender === 'buyer';
    const div = document.createElement('div'); div.className = 'cp-msg ' + (sent ? 'sent' : 'recv');
    if (msgId) div.dataset.messageId = msgId;
    div.innerHTML = _cpMsgHtml(msg);
    container.appendChild(div);
  }

  function _cpUpdateMsgEl(msg, msgId, container) {
    const el = container.querySelector(`[data-message-id="${msgId}"]`);
    if (!el) { _cpAppendMsg(msg, msgId, container); return; }
    el.className = 'cp-msg ' + (msg.sender === 'buyer' ? 'sent' : 'recv');
    el.innerHTML = _cpMsgHtml(msg);
  }

  async function _cpMarkRead() {
    if (!window._sadewaWaitForUID) return;
    const sid = await window._sadewaWaitForUID();
    if (!sid || !window._sadewaDb) return;
    try {
      const { collection, query, where, getDocs, doc, writeBatch } = window._sadewaFirestore;
      const db = window._sadewaDb;
      const snap = await getDocs(query(collection(db, 'sadewaChats', sid, 'messages'), where('sender', '==', 'seller'), where('readByBuyer', '==', false)));
      if (!snap.empty) {
        // Tandai semua sekaligus lewat writeBatch (bukan updateDoc satu-satu),
        // di-chunk per 450 operasi untuk aman terhadap limit 500 operasi/batch.
        const docsToMark = snap.docs;
        const CHUNK_SIZE = 450;
        for (let i = 0; i < docsToMark.length; i += CHUNK_SIZE) {
          const batch = writeBatch(db);
          docsToMark.slice(i, i + CHUNK_SIZE).forEach(d => {
            batch.update(doc(db, 'sadewaChats', sid, 'messages', d.id), { readByBuyer: true });
          });
          await batch.commit();
        }
      }
      _cpUnread = 0; _updateCpBadges();
    } catch (e) {}
  }

  window.cpSendMessage = async function () {
    const input = document.getElementById('cpInput');
    const text = (input?.value || '').trim(); if (!text) return;
    const btn = document.getElementById('cpSendBtn'); if (btn) btn.disabled = true;
    input.value = ''; input.style.height = 'auto';
    const sid = window._sadewaWaitForUID ? await window._sadewaWaitForUID() : null;
    if (!sid) {
      console.error('cpSendMessage: sesi buyer belum siap (Firebase Auth gagal/timeout).');
      if (input) input.value = text; // kembalikan teks yang tadi diketik, jangan sampai hilang
      if (btn) btn.disabled = false;
      return;
    }
    if (!_cpMsgUnsub) _cpLoadMessages();
    await _cpDirectSend(sid, text);
    if (btn) btn.disabled = false;
    setTimeout(() => { const area = document.getElementById('cpMessagesArea'); if (area) area.scrollTop = area.scrollHeight; }, 100);
  };

  async function _cpDirectSend(sid, text) {
    if (!window._sadewaDb) return;
    try {
      const { collection, addDoc, doc, setDoc, serverTimestamp, increment } = window._sadewaFirestore;
      const db = window._sadewaDb;
      const name = localStorage.getItem('sadewaBuyerName') || 'Pelanggan';
      await setDoc(doc(db, 'sadewaChats', sid), { sessionId: sid, buyerName: name, lastMessage: text, lastMessageAt: serverTimestamp(), adminUnread: increment(1), updatedAt: serverTimestamp() }, { merge: true });
      await addDoc(collection(db, 'sadewaChats', sid, 'messages'), { text, sender: 'buyer', senderName: name, createdAt: serverTimestamp(), readByAdmin: false, readByBuyer: true });
    } catch (e) { console.error('cpDirectSend:', e); }
  }

  window.cpSendChip = function (text) { const input = document.getElementById('cpInput'); if (input) { input.value = text; window.cpSendMessage(); } };
  window.cpHandleKey = function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); window.cpSendMessage(); } };
  window.cpAutoResize = function (el) { el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, 100) + 'px'; };

  document.addEventListener('DOMContentLoaded', function () {
    const btn = document.getElementById('chatBubbleBtn');
    if (btn) btn.style.display = 'flex';
    // Override toggleBuyerChat untuk membuka chatPage fullscreen
    window.toggleBuyerChat = function () {
      if (!_cpOpen) window.openChatPage();
      else window.closeChatPage();
    };
  });

})();

// ============================================================
// ANTI-COPY PROTECTION
// Mencegah user meng-copy/select teks di halaman secara kasual.
// CATATAN: ini deteren, bukan proteksi absolut — teks tetap ada
// di HTML sehingga user yang membuka "View Source"/DevTools tetap
// bisa membacanya.
//
// Elemen dengan class "selectable" DIKECUALIKAN dari proteksi ini
// (tetap bisa di-copy), contoh: <p class="selectable">0812-xxxx</p>
//
// Seluruh area Chatbot AI (widget kecil & chat page fullscreen) JUGA
// dikecualikan otomatis, supaya pengguna bebas mengetik, men-select,
// dan copy-paste di dalam chat tanpa terganggu proteksi ini.
// ============================================================
(function () {
  'use strict';

  var ALLOW_CLASS = 'selectable';

  // Selector elemen yang dikecualikan dari proteksi anti-copy.
  // Tambahkan selector baru di sini kalau ada area lain yang perlu dibebaskan.
  var ALLOW_SELECTORS = [
    '.' + ALLOW_CLASS,   // elemen manual yang ditandai class "selectable"
    '#chatlog',          // isi percakapan chatbot AI (widget kecil)
    '#userInput',        // kolom ketik chatbot AI (widget kecil)
    '#sendBtn',          // tombol kirim chatbot AI (widget kecil)
    '#chatPageOverlay',  // seluruh chat page fullscreen (buyer chat + admin)
    '#chatBubbleBtn'     // tombol bubble pembuka chat
  ];

  function isFormField(target) {
    if (!target) return false;
    var tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  }

  function isAllowed(target) {
    if (!target) return false;
    // Semua form field (input/textarea/select/contenteditable) selalu
    // dikecualikan — user harus tetap bisa select/copy/cut teks yang
    // mereka ketik sendiri, di mana pun form itu berada.
    if (isFormField(target)) return true;
    if (!target.closest) return false;
    return ALLOW_SELECTORS.some(function (sel) { return target.closest(sel); });
  }

  // 1. Suntik CSS untuk menonaktifkan seleksi teks secara visual
  var allowCss = ALLOW_SELECTORS.map(function (sel) {
    return sel + ' {' +
      '  -webkit-user-select: text;' +
      '  -moz-user-select: text;' +
      '  -ms-user-select: text;' +
      '  user-select: text;' +
      '}';
  }).join('\n');

  var style = document.createElement('style');
  style.textContent =
    'body {' +
    '  -webkit-user-select: none;' +
    '  -moz-user-select: none;' +
    '  -ms-user-select: none;' +
    '  user-select: none;' +
    '}\n' + allowCss;
  document.head.appendChild(style);

  // 2. Blokir klik kanan (context menu)
  document.addEventListener('contextmenu', function (e) {
    if (!isAllowed(e.target)) e.preventDefault();
  });

  // 3. Blokir event select, copy, cut
  ['selectstart', 'copy', 'cut'].forEach(function (evt) {
    document.addEventListener(evt, function (e) {
      if (!isAllowed(e.target)) e.preventDefault();
    });
  });

  // 4. Blokir shortcut keyboard: Ctrl/Cmd + C, X, A, U (view-source), S (save)
  document.addEventListener('keydown', function (e) {
    var ctrlOrCmd = e.ctrlKey || e.metaKey;
    if (!ctrlOrCmd) return;
    var blockedKeys = ['c', 'x', 'a', 'u', 's'];
    if (blockedKeys.indexOf(e.key.toLowerCase()) !== -1 && !isAllowed(e.target)) {
      e.preventDefault();
    }
  });
})();
// ============================================================
// PANDUAN PENGGUNAAN (Help Modal)
// ============================================================
function toggleHelpModal() {
  var modal = document.getElementById('helpModal');
  if (!modal) return;
  if (modal.classList.contains('active')) {
    modal.classList.remove('active');
    document.body.style.overflow = '';
  } else {
    modal.style.display = 'flex';
    requestAnimationFrame(function () { modal.classList.add('active'); });
    document.body.style.overflow = 'hidden';
  }
}

document.addEventListener('DOMContentLoaded', function () {
  var modal = document.getElementById('helpModal');
  if (modal) {
    modal.addEventListener('click', function (e) {
      if (e.target === modal) toggleHelpModal();
    });
  }
});

// ============================================================
// MOBILE HEADER — hamburger menu + panel kategori
// Hanya aktif di ≤767px. Desktop tidak terpengaruh.
// ============================================================
(function () {
  'use strict';

  var menuBtn, panel, overlay, _prevFocus;

  function init() {
    menuBtn = document.getElementById('mhdrMenuBtn');
    panel   = document.getElementById('mhdrPanel');
    overlay = document.getElementById('mhdrOverlay');
    if (!menuBtn || !panel || !overlay) return;

    // Tombol hamburger
    menuBtn.addEventListener('click', toggleMenu);

    // Overlay: tutup saat diklik
    overlay.addEventListener('click', closeMenu);

    // Escape tutup panel
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && panel.classList.contains('is-open')) {
        closeMenu();
      }
    });

    // Accordion grup kategori
    panel.querySelectorAll('.mhdr-group-toggle').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var expanded = btn.getAttribute('aria-expanded') === 'true';
        btn.setAttribute('aria-expanded', String(!expanded));
        var sub = btn.nextElementSibling;
        if (sub) {
          if (expanded) sub.hidden = true;
          else sub.hidden = false;
        }
      });
    });

    // Klik "Semua Produk"
    var allBtn = panel.querySelector('.mhdr-all');
    if (allBtn) {
      allBtn.addEventListener('click', function () {
        closeMenu();
        applyFilter('all', null);
      });
    }

    // Klik sub-item kategori
    panel.querySelectorAll('.mhdr-sub-row[data-filter]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        closeMenu();
        applyFilter(btn.dataset.filter, btn);
      });
    });

    // Ikon cari mobile: membuka search overlay yang sudah ada
    var searchBtn = document.getElementById('soTriggerBtnMobile');
    if (searchBtn && window.openChatPage === undefined) {
      // Delegate ke soTriggerBtn desktop jika ada
      searchBtn.addEventListener('click', function () {
        var desk = document.getElementById('soTriggerBtn');
        if (desk) desk.click();
        else {
          var inp = document.getElementById('productSearch');
          if (inp) { inp.focus(); scrollToSection('#products'); }
        }
      });
    } else if (searchBtn) {
      searchBtn.addEventListener('click', function () {
        var desk = document.getElementById('soTriggerBtn');
        if (desk) desk.click();
      });
    }

    // Sync badge keranjang ke footer panel
    syncCartBadge();
    var cartObs = new MutationObserver(syncCartBadge);
    var cartBadge = document.getElementById('cartBadge');
    if (cartBadge) cartObs.observe(cartBadge, { childList: true, characterData: true, subtree: true });
  }

  function syncCartBadge() {
    var src = document.getElementById('cartBadge');
    var dst = document.getElementById('mhdrCartBadge');
    if (src && dst) dst.textContent = src.textContent || '0';
  }

  function openMenu() {
    _prevFocus = document.activeElement;
    panel.hidden = false;
    // Dua frame agar hidden=false sudah diprose browser sebelum kelas ditambah
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        panel.classList.add('is-open');
        overlay.classList.add('is-open');
        menuBtn.classList.add('is-open');
        menuBtn.setAttribute('aria-expanded', 'true');
        document.body.classList.add('mhdr-panel-open');
        window.lockBodyScroll();
        // Fokus ke item pertama dalam panel
        var firstFocusable = panel.querySelector('button, [href]');
        if (firstFocusable) firstFocusable.focus();
      });
    });
  }

  function closeMenu() {
    panel.classList.remove('is-open');
    overlay.classList.remove('is-open');
    menuBtn.classList.remove('is-open');
    menuBtn.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('mhdr-panel-open');
    window.unlockBodyScroll();
    // Kembalikan fokus ke tombol hamburger
    if (_prevFocus && typeof _prevFocus.focus === 'function') {
      setTimeout(function () { _prevFocus.focus(); }, 50);
    }
    // Sembunyikan panel setelah animasi selesai
    var dur = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 260;
    setTimeout(function () {
      if (!panel.classList.contains('is-open')) panel.hidden = true;
    }, dur);
  }

  function toggleMenu() {
    if (panel.classList.contains('is-open')) closeMenu();
    else openMenu();
  }

  function applyFilter(cat, _btn) {
    // Panggil filterCategory yang sudah ada di firebase-app.js
    if (typeof window.filterCategory === 'function') {
      // Cari tombol cat-btn yang sesuai untuk menyinkronkan highlight
      var matchBtn = null;
      document.querySelectorAll('.cat-btn').forEach(function (b) {
        var txt = b.textContent.trim().toLowerCase();
        if (cat === 'all' && txt.includes('semua')) matchBtn = b;
        else if (cat !== 'all' && b.getAttribute('onclick') && b.getAttribute('onclick').includes(cat)) matchBtn = b;
      });
      window.filterCategory(cat, matchBtn);
    }
    scrollToSection('#products');
  }

  function scrollToSection(selector) {
    setTimeout(function () {
      var el = document.querySelector(selector);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  }

  // Ekspos closeMobileMenu global (dipanggil dari onclick di HTML)
  window.closeMobileMenu = closeMenu;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
