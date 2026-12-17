import { initAuth, handleLogin, adminLogout, getCurrentRole } from "/admin/js/auth.js";
import {
  applyRoleUI,
  switchAdminTab,
  initPwaInstall,
  showAdminNotif
} from "/admin/js/ui.js";
import {
  startProductsListener,
  stopProductsListener,
  resetAdminForm
} from "/admin/js/products.js";
import { loadAdminOrders, clearOrdersState } from "/admin/js/orders.js";
import { initSettings, loadPaymentSettings } from "/admin/js/settings.js";
import { startAdminChat, stopAdminChat } from "/admin/js/chat.js";
import { initInvoiceModal } from "/admin/js/invoice.js";

function showLoginScreen() {
  const loginView = document.getElementById("loginView");
  const adminPage = document.getElementById("adminPage");
  if (loginView) loginView.hidden = false;
  if (adminPage) adminPage.hidden = true;
}

function showAdminPanel() {
  const loginView = document.getElementById("loginView");
  const adminPage = document.getElementById("adminPage");
  if (loginView) loginView.hidden = true;
  if (adminPage) adminPage.hidden = false;
}

function onAuthenticated(user, role) {
  showAdminPanel();
  applyRoleUI(role);
  resetAdminForm(true);

  switchAdminTab("products", role);
  startProductsListener();

  if (role === "owner") {
    initSettings();
    loadPaymentSettings();
    loadAdminOrders();
    startAdminChat();
  }

  const label = role === "stock_manager" ? "Pengelola Stok" : "Pemilik";
  showAdminNotif(`Login berhasil (${label})`);
}

function onSignedOut(reason) {
  stopProductsListener();
  stopAdminChat();
  clearOrdersState();
  applyRoleUI("owner");
  showLoginScreen();
  if (reason) {
    showAdminNotif(reason, true);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  initPwaInstall();
  initInvoiceModal();

  const loginForm = document.getElementById("adminLoginForm");
  loginForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const u = document.getElementById("loginUsername")?.value || "";
    const p = document.getElementById("loginPassword")?.value || "";
    await handleLogin(u, p);
  });

  document.getElementById("adminLogoutBtn")?.addEventListener("click", async () => {
    await adminLogout();
    showAdminNotif("Logout berhasil");
  });

  document.querySelectorAll(".admin-tab-btn[data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const role = getCurrentRole();
      const tab = btn.dataset.tab;
      switchAdminTab(tab, role, (activeTab) => {
        if (activeTab === "orders") loadAdminOrders();
        else if (activeTab === "chat") startAdminChat();
        else if (activeTab === "settings") loadPaymentSettings();
      });
    });
  });

  initAuth(onAuthenticated, onSignedOut);
});
