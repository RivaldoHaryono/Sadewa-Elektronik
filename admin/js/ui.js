let _notifTimer = null;
let _modalLockCount = 0;
let _deferredInstallPrompt = null;

export function escHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function fmtRp(n) {
  return 'Rp ' + Number(n || 0).toLocaleString('id-ID');
}

export function showAdminNotif(msg, isError = false) {
  const notif = document.getElementById('adminNotif');
  if (!notif) return;
  notif.textContent = msg;
  notif.className = 'admin-notif ' + (isError ? 'error' : 'success');
  notif.classList.add('show');
  clearTimeout(_notifTimer);
  _notifTimer = setTimeout(() => notif.classList.remove('show'), 3200);
}

export function lockBodyScroll() {
  _modalLockCount++;
  document.body.style.overflow = 'hidden';
}

export function unlockBodyScroll() {
  _modalLockCount = Math.max(0, _modalLockCount - 1);
  if (_modalLockCount === 0) document.body.style.overflow = '';
}

export function applyRoleUI(role) {
  const isStockManager = role === 'stock_manager';
  document.body.classList.toggle('role-stock-manager', isStockManager);

  const badge = document.getElementById('adminRoleBadge');
  if (badge) {
    badge.textContent = isStockManager ? 'Pengelola Stok' : 'Pemilik';
  }

  const grid = document.getElementById('adminProductGrid');
  const formCard = document.getElementById('productFormCard');
  if (isStockManager) {
    if (formCard) formCard.hidden = true;
    if (grid) grid.classList.add('is-single-col');
  } else {
    if (formCard) formCard.hidden = false;
    if (grid) grid.classList.remove('is-single-col');
  }
}

export function switchAdminTab(tabName, role, onTabActivate) {
  const safeTab = role === 'stock_manager' ? 'products' : tabName;

  const panels = {
    products: document.getElementById('tabProducts'),
    orders: document.getElementById('tabOrders'),
    chat: document.getElementById('adminChatPanel'),
    settings: document.getElementById('tabSettings')
  };

  Object.entries(panels).forEach(([key, el]) => {
    if (!el) return;
    const isTarget = key === safeTab;
    el.hidden = !isTarget;
    if (key === 'chat') {
      el.classList.toggle('active', isTarget);
    }
  });

  document.querySelectorAll('.admin-tab-btn[data-tab]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === safeTab);
  });

  if (typeof onTabActivate === 'function') {
    onTabActivate(safeTab);
  }
}

export function initPwaInstall() {
  const topbarBtn = document.getElementById('installAppBtn');
  const loginBtn = document.getElementById('installAppLoginBtn');

  const setInstallVisible = (visible) => {
    if (topbarBtn) topbarBtn.hidden = !visible;
    if (loginBtn) loginBtn.hidden = !visible;
  };

  const triggerInstall = async () => {
    if (!_deferredInstallPrompt) return;
    _deferredInstallPrompt.prompt();
    try {
      await _deferredInstallPrompt.userChoice;
    } catch (_) {}
    _deferredInstallPrompt = null;
    setInstallVisible(false);
  };

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    _deferredInstallPrompt = e;
    setInstallVisible(true);
  });

  window.addEventListener('appinstalled', () => {
    _deferredInstallPrompt = null;
    setInstallVisible(false);
    showAdminNotif('Aplikasi Sadewa Admin berhasil dipasang.');
  });

  if (topbarBtn) topbarBtn.addEventListener('click', triggerInstall);
  if (loginBtn) loginBtn.addEventListener('click', triggerInstall);
}
