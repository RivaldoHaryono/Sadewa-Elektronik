import { escHtml, fmtRp, lockBodyScroll, unlockBodyScroll } from "/admin/js/ui.js";
import { getCachedPaymentSettings } from "/admin/js/settings.js";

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

function paymentLabel(method, provider) {
  const labels = {
    bank: '<img src="/icon/bri-logo.png" alt="BRI" class="inv-pay-icon inv-pay-icon-bank">',
    ewallet: "📱 E-Wallet",
    qris: '<img src="/icon/qris-logo.png" alt="QRIS" class="inv-pay-icon">'
  };
  let base = labels[method] || method || "-";
  const settings = getCachedPaymentSettings();
  const banks = settings?.banks || {};
  if (method === "bank" && banks[provider]) {
    base += " — " + escHtml(banks[provider].bankName);
  } else if (method === "ewallet" && provider) {
    base += " — " + escHtml(provider.toUpperCase());
  }
  return base;
}

export function buildInvoiceHtml(order) {
  const itemsRows = (order.items || [])
    .map((i) => {
      const name = i.name || i.nameSnapshot || "-";
      const price = Number(i.price ?? i.priceSnapshot ?? 0);
      const qty = Number(i.qty || 1);
      return `
        <tr>
          <td>${escHtml(name)}${i.variant ? ' <span class="inv-variant">(' + escHtml(i.variant) + ")</span>" : ""}</td>
          <td class="inv-center">${qty}</td>
          <td class="inv-right">${fmtRp(price)}</td>
          <td class="inv-right">${fmtRp(price * qty)}</td>
        </tr>`;
    })
    .join("");

  const shippingRow =
    (order.shippingCost || 0) > 0
      ? `<div class="inv-total-row"><span>Ongkos Kirim${
          order.shippingCourier
            ? " (" +
              escHtml(order.shippingCourier) +
              (order.shippingService ? " - " + escHtml(order.shippingService) : "") +
              ")"
            : ""
        }</span><span>${fmtRp(order.shippingCost)}</span></div>`
      : "";

  const totalVal = order.total ?? order.totalSnapshot ?? 0;

  return `
    <div class="invoice-print-area" id="invoicePrintArea">
      <div class="inv-header">
        <div class="inv-brand">
          <img src="/logo-sadewa.png" alt="Sadewa" class="inv-logo" onerror="this.style.display='none'" />
          <div>
            <div class="inv-brand-name">Sadewa Elektronik</div>
            <div class="inv-brand-sub">Cidahu, Sukabumi &middot; wa.me/6285872189172</div>
          </div>
        </div>
        <div class="inv-meta">
          <div class="inv-title">INVOICE</div>
          <div><b>No:</b> ${escHtml(order.invoiceNumber)}</div>
          <div><b>Tanggal:</b> ${fmtInvDate(order.createdAt)}</div>
          <div class="inv-status-line"><b>Status:</b> ${statusIcon(order.status)}</div>
        </div>
      </div>
      <div class="inv-parties">
        <div>
          <div class="inv-label">Ditagihkan Kepada</div>
          <div class="inv-buyer-name">${escHtml(order.buyerName)}</div>
          <div>${escHtml(order.buyerPhone)}</div>
          <div>${escHtml(order.buyerRegion)}</div>
          <div>${escHtml(order.buyerAddress)}${order.buyerDetail ? ", " + escHtml(order.buyerDetail) : ""}</div>
        </div>
        <div>
          <div class="inv-label">Metode Pembayaran</div>
          <div>${paymentLabel(order.paymentMethod, order.paymentProvider)}</div>
          <div class="inv-label" style="margin-top:.75rem">Dikirim via</div>
          <div>${
            order.channel === "whatsapp"
              ? '<img src="/icon/whatsapp-logo.png" alt="WhatsApp" class="inv-pay-icon"> WhatsApp'
              : '<img src="/icon/whatsapp-logo.png" alt="WhatsApp" class="inv-pay-icon"> Chat Langsung'
          }</div>
        </div>
      </div>
      <table class="inv-table">
        <thead><tr><th>Produk</th><th class="inv-center">Qty</th><th class="inv-right">Harga</th><th class="inv-right">Subtotal</th></tr></thead>
        <tbody>${itemsRows}</tbody>
      </table>
      <div class="inv-totals">
        <div class="inv-total-row"><span>Subtotal</span><span>${fmtRp(order.subtotal)}</span></div>
        ${shippingRow}
        <div class="inv-total-row inv-grand-total"><span>Total</span><span>${fmtRp(totalVal)}</span></div>
      </div>
      <div class="inv-footer">🙏 Terima kasih telah berbelanja di Sadewa Elektronik!</div>
    </div>`;
}

export function openInvoiceModal(order) {
  const c = document.getElementById("invoiceContent");
  if (c) c.innerHTML = buildInvoiceHtml(order);
  const modal = document.getElementById("invoiceModal");
  if (!modal) return;
  const wasActive = modal.classList.contains("active");
  modal.classList.add("active");
  if (!wasActive) lockBodyScroll();
}

export function closeInvoiceModal() {
  const modal = document.getElementById("invoiceModal");
  if (!modal) return;
  const wasActive = modal.classList.contains("active");
  modal.classList.remove("active");
  if (wasActive) unlockBodyScroll();
}

export function initInvoiceModal() {
  const modal = document.getElementById("invoiceModal");
  const closeHeader = document.getElementById("closeInvoiceHeaderBtn");
  const closeFooter = document.getElementById("closeInvoiceFooterBtn");
  const printBtn = document.getElementById("printInvoiceBtn");

  if (modal) {
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeInvoiceModal();
    });
  }
  if (closeHeader) closeHeader.addEventListener("click", closeInvoiceModal);
  if (closeFooter) closeFooter.addEventListener("click", closeInvoiceModal);
  if (printBtn) printBtn.addEventListener("click", () => window.print());
}
