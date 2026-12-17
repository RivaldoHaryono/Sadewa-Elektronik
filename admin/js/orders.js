import { db } from "/js/firebase-config.js";
import {
  collection,
  query,
  orderBy,
  getDocs,
  updateDoc,
  doc
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { escHtml, fmtRp, showAdminNotif } from "/admin/js/ui.js";
import { getCurrentRole } from "/admin/js/auth.js";
import { openInvoiceModal } from "/admin/js/invoice.js";

const ORDER_STATUSES = ["Ditangguhkan", "Diproses", "Dikirim", "Selesai", "Dibatalkan"];

let _adminOrders = [];
let _wired = false;

function statusIcon(s) {
  const map = {
    Ditangguhkan: "⏸️",
    Diproses: "📦",
    Dikirim: "🚚",
    Selesai: "✅",
    Dibatalkan: "❌"
  };
  return (map[s] || "⏸️") + " " + (s || "Ditangguhkan");
}

function fmtInvDate(d) {
  const dt = d && d.toDate ? d.toDate() : d instanceof Date ? d : new Date(d);
  if (isNaN(dt.getTime())) return "-";
  return (
    dt.toLocaleDateString("id-ID", {
      day: "2-digit",
      month: "long",
      year: "numeric"
    }) +
    " · " +
    dt.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })
  );
}

function localDateStr(dt) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
}

function getFilteredOrders(overrideStatus) {
  const kw = (document.getElementById("adminOrderSearch")?.value || "").toLowerCase();
  const filterStatus =
    overrideStatus || document.getElementById("adminOrderFilterStatus")?.value || "all";
  const dateFrom = document.getElementById("adminOrderDateFrom")?.value || "";
  const dateTo = document.getElementById("adminOrderDateTo")?.value || "";

  let orders = _adminOrders || [];
  if (kw) {
    orders = orders.filter(
      (o) =>
        (o.buyerName || "").toLowerCase().includes(kw) ||
        (o.invoiceNumber || "").toLowerCase().includes(kw) ||
        (o.buyerPhone || "").includes(kw)
    );
  }
  if (filterStatus !== "all") {
    orders = orders.filter((o) => o.status === filterStatus);
  }
  if (dateFrom || dateTo) {
    orders = orders.filter((o) => {
      const raw = o.createdAt;
      const dt = raw && raw.toDate ? raw.toDate() : raw instanceof Date ? raw : new Date(raw);
      if (isNaN(dt.getTime())) return false;
      const dayStr = localDateStr(dt);
      if (dateFrom && dayStr < dateFrom) return false;
      if (dateTo && dayStr > dateTo) return false;
      return true;
    });
  }
  return orders;
}

export function renderAdminOrders() {
  const listEl = document.getElementById("adminOrderList");
  if (!listEl) return;

  const orders = getFilteredOrders();
  const countLabel = document.getElementById("adminOrderCountLabel");
  if (countLabel) countLabel.textContent = orders.length;

  if (!orders.length) {
    listEl.innerHTML =
      '<div class="admin-empty-state"><div class="admin-empty-icon">🧾</div><p>Tidak ada pesanan yang cocok dengan filter.</p></div>';
    return;
  }

  listEl.innerHTML = orders
    .map((o) => {
      const totalVal = o.total ?? o.totalSnapshot ?? 0;
      const itemsText = (o.items || [])
        .map((i) => escHtml(i.name || i.nameSnapshot) + " x" + i.qty)
        .join(", ");

      return `
        <div class="admin-order-item${o.status === "Ditangguhkan" ? " is-pending-review" : ""}">
          <div class="admin-order-main">
            <div class="admin-order-top">
              <span class="admin-order-inv">🧾 ${escHtml(o.invoiceNumber)}${
                o.status === "Ditangguhkan"
                  ? '<span class="admin-order-pending-badge">⚠️ Perlu Verifikasi</span>'
                  : ""
              }</span>
              <span class="admin-order-date">${fmtInvDate(o.createdAt)}</span>
            </div>
            <div class="admin-order-buyer">${escHtml(o.buyerName)} &middot; ${escHtml(o.buyerPhone)}</div>
            <div class="admin-order-items">${itemsText}</div>
          </div>
          <div class="admin-order-side">
            <div class="admin-order-total">${fmtRp(totalVal)}</div>
            <select class="admin-order-status-select" data-order-id="${escHtml(o.id)}">
              ${ORDER_STATUSES.map(
                (s) =>
                  `<option value="${s}"${s === o.status ? " selected" : ""}>${statusIcon(s)}</option>`
              ).join("")}
            </select>
            <button type="button" class="admin-order-invoice-btn" data-invoice-id="${escHtml(o.id)}">🧾 Invoice</button>
          </div>
        </div>`;
    })
    .join("");
}

async function updateOrderStatus(id, status) {
  if (getCurrentRole() !== "owner") return;
  try {
    await updateDoc(doc(db, "sadewaOrders", id), { status });
    const o = _adminOrders.find((x) => x.id === id);
    if (o) o.status = status;
    renderAdminOrders();
    showAdminNotif("✅ Status pesanan diperbarui");
  } catch (e) {
    console.error("updateOrderStatus:", e);
    showAdminNotif("❌ Gagal memperbarui status", true);
  }
}

function csvEscape(value) {
  const s = value === null || value === undefined ? "" : String(value);
  if (/[",\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

function exportOrdersToCSV(overrideStatus, filenameTag) {
  let orders = getFilteredOrders(overrideStatus);
  const totalBeforeFilter = orders.length;
  orders = orders.filter((o) => !!o.buyerGoogleEmail);
  const skippedCount = totalBeforeFilter - orders.length;

  if (!orders.length) {
    const msg =
      skippedCount > 0
        ? `Tidak ada pelanggan valid untuk di-export (${skippedCount} order lama dilewati karena belum ada data login Google)`
        : "Tidak ada data untuk di-export";
    showAdminNotif(msg, true);
    return;
  }

  const headers = [
    "No. Invoice",
    "Tanggal",
    "Nama Pembeli",
    "Email Gmail",
    "No. HP",
    "Wilayah",
    "Alamat Lengkap",
    "Produk",
    "Subtotal",
    "Ongkir",
    "Total",
    "Metode Pembayaran",
    "Status"
  ];

  const rows = orders.map((o) => [
    o.invoiceNumber || "",
    fmtInvDate(o.createdAt),
    o.buyerName || "",
    o.buyerGoogleEmail,
    o.buyerPhone || "",
    o.buyerRegion || "",
    o.buyerAddress || "",
    (o.items || [])
      .map(
        (i) =>
          `${i.name || i.nameSnapshot}${i.variant ? " (" + i.variant + ")" : ""} x${i.qty}`
      )
      .join("; "),
    o.subtotal || 0,
    o.shippingCost || 0,
    o.total ?? o.totalSnapshot ?? 0,
    o.paymentMethod || "",
    o.status || ""
  ]);

  const csvContent =
    "\ufeff" + [headers, ...rows].map((row) => row.map(csvEscape).join(",")).join("\r\n");

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const todayStr = localDateStr(new Date());
  const tag = filenameTag ? `-${filenameTag}` : "";
  a.href = url;
  a.download = `Sadewa-Elektronik-Pesanan${tag}-${todayStr}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  const extra = skippedCount > 0 ? ` (${skippedCount} order lama dilewati)` : "";
  showAdminNotif(`${orders.length} data pelanggan berhasil di-export${extra}`);
}

function exportSoldProducts() {
  const statusSelect = document.getElementById("adminOrderFilterStatus");
  if (statusSelect) statusSelect.value = "Selesai";
  renderAdminOrders();
  exportOrdersToCSV("Selesai", "Produk-Terjual");
}

function wireOrdersEvents() {
  if (_wired) return;
  _wired = true;

  document.getElementById("adminOrderFilterStatus")?.addEventListener("change", renderAdminOrders);
  document.getElementById("adminOrderSearch")?.addEventListener("input", renderAdminOrders);
  document.getElementById("adminOrderDateFrom")?.addEventListener("change", renderAdminOrders);
  document.getElementById("adminOrderDateTo")?.addEventListener("change", renderAdminOrders);

  document.getElementById("reloadOrdersBtn")?.addEventListener("click", loadAdminOrders);
  document
    .getElementById("exportFilteredBtn")
    ?.addEventListener("click", () => exportOrdersToCSV());
  document.getElementById("exportSoldBtn")?.addEventListener("click", exportSoldProducts);

  const listEl = document.getElementById("adminOrderList");
  listEl?.addEventListener("change", (e) => {
    const sel = e.target.closest("select[data-order-id]");
    if (!sel) return;
    updateOrderStatus(sel.dataset.orderId, sel.value);
  });

  listEl?.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-invoice-id]");
    if (!btn) return;
    const o = _adminOrders.find((x) => x.id === btn.dataset.invoiceId);
    if (o) openInvoiceModal(o);
  });
}

export async function loadAdminOrders() {
  if (getCurrentRole() !== "owner") return;
  wireOrdersEvents();

  const listEl = document.getElementById("adminOrderList");
  if (!listEl) return;
  listEl.innerHTML = '<div class="admin-empty-state"><p>⏳ Memuat pesanan...</p></div>';
  try {
    const qy = query(collection(db, "sadewaOrders"), orderBy("createdAt", "desc"));
    const snap = await getDocs(qy);
    _adminOrders = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    renderAdminOrders();
  } catch (e) {
    console.error("loadAdminOrders:", e);
    listEl.innerHTML =
      '<div class="admin-empty-state"><p>⚠️ Gagal memuat pesanan.</p></div>';
  }
}

export function clearOrdersState() {
  _adminOrders = [];
}
