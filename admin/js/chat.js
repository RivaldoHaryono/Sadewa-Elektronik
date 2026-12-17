import { db } from "/js/firebase-config.js";
import {
  collection,
  query,
  orderBy,
  onSnapshot,
  doc,
  updateDoc,
  addDoc,
  serverTimestamp,
  increment
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { escHtml } from "/admin/js/ui.js";
import { getCurrentRole } from "/admin/js/auth.js";

let _convUnsub = null;
let _msgUnsub = null;
let _allConvs = [];
let _activeConvId = null;
let _adminChatUnread = 0;
let _wired = false;

function formatMultiline(t) {
  return escHtml(t || "").replace(/\n/g, "<br>");
}

function fmtTime(ts) {
  if (!ts) return "";
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  const now = new Date();
  const diff = now - d;
  if (diff < 60000) return "Baru saja";
  if (diff < 3600000) return Math.floor(diff / 60000) + " mnt";
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
  }
  return d.toLocaleDateString("id-ID", { day: "numeric", month: "short" });
}

function fmtShort(ts) {
  if (!ts) return "";
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  return d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
}

function buildOrderCard(order) {
  const items = (order.items || [])
    .map(
      (i) =>
        `<div class="bcw-order-card-item">• ${escHtml(i.name)}${
          i.variant ? ` (${escHtml(i.variant)})` : ""
        } ×${i.qty} — Rp ${Number(i.price).toLocaleString("id-ID")}</div>`
    )
    .join("");
  return `<div class="bcw-order-card">
    <div class="bcw-order-card-title">🧾 Detail Pesanan</div>
    ${items}
    <div class="bcw-order-card-total">Total: Rp ${Number(order.total).toLocaleString("id-ID")}</div>
    <div class="bcw-order-status">✅ Pesanan Dikonfirmasi</div>
  </div>`;
}

function updateAdminBadge() {
  const b = document.getElementById("adminChatTabBadge");
  if (!b) return;
  if (_adminChatUnread > 0) {
    b.textContent = _adminChatUnread > 99 ? "99+" : String(_adminChatUnread);
    b.classList.add("visible");
  } else {
    b.classList.remove("visible");
  }
}

function renderConvList(convs) {
  const list = document.getElementById("acpConvList");
  if (!list) return;
  if (!convs?.length) {
    list.innerHTML =
      '<div class="acp-empty-state"><div class="acp-empty-icon">💬</div><p style="font-size:.875rem;">Belum ada percakapan</p></div>';
    return;
  }

  list.innerHTML = convs
    .map((c) => {
      const active = c.id === _activeConvId;
      const unread = c.adminUnread || 0;
      const initChar = (c.buyerName || "P")[0].toUpperCase();
      return `<div class="acp-conv-item${active ? " active" : ""}${
        unread > 0 && !active ? " has-new" : ""
      }" data-conv-id="${escHtml(c.id)}">
        <div class="acp-conv-avatar">${escHtml(initChar)}</div>
        <div class="acp-conv-info">
          <div class="acp-conv-name">${escHtml(c.buyerName || "Pelanggan")}</div>
          <div class="acp-conv-preview">${escHtml((c.lastMessage || "").substring(0, 45))}</div>
        </div>
        <div class="acp-conv-meta">
          <div class="acp-conv-time">${fmtTime(c.lastMessageAt)}</div>
          ${unread > 0 ? `<div class="acp-conv-badge">${unread}</div>` : ""}
        </div>
      </div>`;
    })
    .join("");
}

function filterConversations() {
  const q = (document.getElementById("acpSearch")?.value || "").toLowerCase();
  renderConvList(
    q
      ? _allConvs.filter(
          (c) =>
            (c.buyerName || "").toLowerCase().includes(q) ||
            (c.lastMessage || "").toLowerCase().includes(q)
        )
      : _allConvs
  );
}

async function sendAdminMessage() {
  if (!_activeConvId || getCurrentRole() !== "owner") return;
  const inp = document.getElementById("acpInput");
  const text = (inp?.value || "").trim();
  if (!text) return;

  const btn = document.getElementById("acpSendBtn");
  if (btn) btn.disabled = true;
  inp.value = "";
  inp.style.height = "auto";

  try {
    await addDoc(collection(db, "sadewaChats", _activeConvId, "messages"), {
      text,
      sender: "seller",
      senderName: "Sadewa Elektronik",
      createdAt: serverTimestamp(),
      readByAdmin: true,
      readByBuyer: false
    });
    await updateDoc(doc(db, "sadewaChats", _activeConvId), {
      lastMessage: text,
      lastMessageAt: serverTimestamp(),
      buyerUnread: increment(1)
    });
  } catch (e) {
    console.error("sendAdminMessage:", e);
  } finally {
    if (btn) btn.disabled = false;
    inp?.focus();
  }
}

async function openAdminConv(cid) {
  _activeConvId = cid;
  filterConversations();

  const conv = _allConvs.find((c) => c.id === cid) || {};
  const area = document.getElementById("acpChatArea");
  if (!area) return;

  const waNum = (conv.buyerPhone || "").replace(/^0/, "").replace(/\D/g, "");
  const waLink = waNum
    ? `<a href="https://wa.me/62${waNum}" target="_blank" rel="noopener noreferrer" class="acp-action-btn">💬 WA</a>`
    : "";

  area.innerHTML = `
    <div class="acp-chat-header">
      <div class="acp-chat-avatar">${escHtml((conv.buyerName || "P")[0].toUpperCase())}</div>
      <div>
        <div class="acp-chat-customer-name">${escHtml(conv.buyerName || "Pelanggan")}</div>
        <div class="acp-chat-customer-sub">${
          conv.buyerPhone ? escHtml(conv.buyerPhone) : "Tanpa nomor"
        }</div>
      </div>
      <div class="acp-chat-actions">${waLink}</div>
    </div>
    <div class="acp-quick-replies">
      <button type="button" class="acp-qr-chip" data-qr="Halo! Pesanan Anda sudah kami terima">Terima pesanan</button>
      <button type="button" class="acp-qr-chip" data-qr="Pesanan sedang kami proses">Diproses</button>
      <button type="button" class="acp-qr-chip" data-qr="Pesanan sudah dikirim, mohon ditunggu ya!">Dikirim</button>
      <button type="button" class="acp-qr-chip" data-qr="Terima kasih sudah berbelanja di Sadewa Elektronik!">Terima kasih</button>
      <button type="button" class="acp-qr-chip" data-qr="Mohon maaf, stok sedang kosong">Stok habis</button>
    </div>
    <div class="acp-messages" id="acpMessages"></div>
    <div class="acp-input-area">
      <textarea class="acp-input" id="acpInput" placeholder="Balas pesan..." rows="1"></textarea>
      <button type="button" class="acp-send" id="acpSendBtn" aria-label="Kirim">➤</button>
    </div>`;

  area.querySelectorAll(".acp-qr-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      const inp = document.getElementById("acpInput");
      if (inp) {
        inp.value = chip.dataset.qr || "";
        inp.focus();
      }
    });
  });

  const inp = document.getElementById("acpInput");
  inp?.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendAdminMessage();
    }
  });
  inp?.addEventListener("input", () => {
    inp.style.height = "auto";
    inp.style.height = Math.min(inp.scrollHeight, 100) + "px";
  });
  document.getElementById("acpSendBtn")?.addEventListener("click", sendAdminMessage);

  try {
    await updateDoc(doc(db, "sadewaChats", cid), { adminUnread: 0 });
  } catch (_) {}

  if (_msgUnsub) _msgUnsub();
  const mq = query(
    collection(db, "sadewaChats", cid, "messages"),
    orderBy("createdAt", "asc")
  );
  _msgUnsub = onSnapshot(mq, (snap) => {
    const container = document.getElementById("acpMessages");
    if (!container) return;
    container.innerHTML = "";
    let lastDate = "";

    snap.docs.forEach((d) => {
      const msg = d.data();
      const sent = msg.sender === "seller";
      const msgDate = msg.createdAt?.toDate
        ? msg.createdAt.toDate().toLocaleDateString("id-ID", {
            day: "numeric",
            month: "long",
            year: "numeric"
          })
        : "";
      if (msgDate && msgDate !== lastDate) {
        lastDate = msgDate;
        const sep = document.createElement("div");
        sep.className = "chat-date-sep";
        sep.textContent = msgDate;
        container.appendChild(sep);
      }

      const div = document.createElement("div");
      div.className = "acp-msg " + (sent ? "sent" : "recv");
      div.innerHTML =
        (msg.orderCard
          ? buildOrderCard(msg.orderCard)
          : `<div class="bcw-bubble">${formatMultiline(msg.text)}</div>`) +
        `<div class="bcw-time">${
          sent ? "Admin" : escHtml(msg.senderName || "Pelanggan")
        } · ${fmtShort(msg.createdAt)}</div>`;
      container.appendChild(div);
    });

    container.scrollTop = container.scrollHeight;

    snap.docs.forEach((d) => {
      if (d.data().sender === "buyer" && !d.data().readByAdmin) {
        updateDoc(doc(db, "sadewaChats", cid, "messages", d.id), {
          readByAdmin: true
        }).catch(() => {});
      }
    });
  });
}

function wireChatEvents() {
  if (_wired) return;
  _wired = true;

  document.getElementById("acpSearch")?.addEventListener("input", filterConversations);
  document.getElementById("acpConvList")?.addEventListener("click", (e) => {
    const item = e.target.closest(".acp-conv-item[data-conv-id]");
    if (!item) return;
    openAdminConv(item.dataset.convId);
  });
}

export function startAdminChat() {
  if (getCurrentRole() !== "owner") return;
  wireChatEvents();
  if (_convUnsub) return;

  const q = query(collection(db, "sadewaChats"), orderBy("updatedAt", "desc"));
  _convUnsub = onSnapshot(
    q,
    (snap) => {
      _allConvs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      filterConversations();
      _adminChatUnread = _allConvs.reduce((s, c) => s + (c.adminUnread || 0), 0);
      updateAdminBadge();
    },
    (err) => {
      console.error("startAdminChat:", err);
    }
  );
}

export function stopAdminChat() {
  if (_convUnsub) {
    _convUnsub();
    _convUnsub = null;
  }
  if (_msgUnsub) {
    _msgUnsub();
    _msgUnsub = null;
  }
  _allConvs = [];
  _activeConvId = null;
  _adminChatUnread = 0;
  updateAdminBadge();
}
