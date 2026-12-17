import { auth } from "/js/firebase-config.js";
import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";

const IDLE_TIMEOUT_MS = 4 * 60 * 60 * 1000; // 4 jam tidak aktif
const LAST_ACTIVITY_KEY = "sadewa_admin_last_activity";

let _currentUser = null;
let _currentRole = null;
let _lastActivityAt = Date.now();
let _idleTimerId = null;
let _activityListenersAttached = false;
let _authChangeHandler = null;
let _manualSignOutReason = "";

export function getCurrentUser() {
  return _currentUser;
}

export function getCurrentRole() {
  return _currentRole;
}

function resolveLoginEmail(rawInput) {
  const clean = (rawInput || "").trim();
  if (!clean) return "";
  return clean.includes("@") ? clean : `${clean.toLowerCase()}@sadewa-admin.local`;
}

async function detectRole(user) {
  if (!user) return null;
  const tokenResult = await user.getIdTokenResult(true);
  const claims = tokenResult?.claims || {};
  if (claims.role === "stock_manager") {
    return "stock_manager";
  }
  const email = (user.email || "").toLowerCase();
  if (email.endsWith("@sadewa-admin.local")) {
    return "owner";
  }
  return null;
}

function recordActivity() {
  const now = Date.now();
  if (now - _lastActivityAt < 10000) return;
  _lastActivityAt = now;
  try {
    localStorage.setItem(LAST_ACTIVITY_KEY, String(now));
  } catch (_) {}
}

function readStoredActivity() {
  try {
    const raw = Number(localStorage.getItem(LAST_ACTIVITY_KEY) || "0");
    return Number.isFinite(raw) && raw > 0 ? raw : Date.now();
  } catch (_) {
    return Date.now();
  }
}

function resetActivityClock() {
  _lastActivityAt = Date.now();
  try {
    localStorage.setItem(LAST_ACTIVITY_KEY, String(_lastActivityAt));
  } catch (_) {}
}

async function checkIdleTimeout() {
  if (!_currentUser) return;
  const latest = Math.max(_lastActivityAt, readStoredActivity());
  if (Date.now() - latest >= IDLE_TIMEOUT_MS) {
    _manualSignOutReason = "Sesi berakhir otomatis karena 4 jam tidak aktif.";
    await adminLogout();
  }
}

function startIdleMonitor() {
  if (!_activityListenersAttached) {
    ["pointerdown", "keydown", "scroll", "touchstart", "mousemove"].forEach((evt) => {
      window.addEventListener(evt, recordActivity, { passive: true });
    });
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) checkIdleTimeout();
    });
    window.addEventListener("focus", checkIdleTimeout);
    _activityListenersAttached = true;
  }
  if (_idleTimerId) clearInterval(_idleTimerId);
  _idleTimerId = setInterval(checkIdleTimeout, 30000);
}

function stopIdleMonitor() {
  if (_idleTimerId) {
    clearInterval(_idleTimerId);
    _idleTimerId = null;
  }
}

export function showLoginError(message) {
  const box = document.getElementById("loginErrorBox");
  if (!box) return;
  if (!message) {
    box.hidden = true;
    box.textContent = "";
    return;
  }
  box.textContent = message;
  box.hidden = false;
}

export async function handleLogin(usernameOrEmail, password) {
  const email = resolveLoginEmail(usernameOrEmail);
  if (!email || !password) {
    showLoginError("Silakan isi username/email dan password.");
    return false;
  }

  showLoginError("");
  const submitBtn = document.getElementById("loginSubmitBtn");
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = "⏳ Memverifikasi...";
  }

  try {
    resetActivityClock();
    const cred = await signInWithEmailAndPassword(auth, email, password);
    const role = await detectRole(cred.user);
    if (!role) {
      _manualSignOutReason = "Akun ini tidak punya akses.";
      await signOut(auth);
      return false;
    }
    return true;
  } catch (err) {
    console.warn("handleLogin:", err?.code || err?.message);
    showLoginError("Username/email atau password salah.");
    return false;
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = "Masuk";
    }
  }
}

export async function adminLogout() {
  stopIdleMonitor();
  try {
    await signOut(auth);
  } catch (err) {
    console.error("adminLogout:", err);
  }
}

export function initAuth(onAuthenticated, onSignedOut) {
  _authChangeHandler = async (user) => {
    if (!user) {
      _currentUser = null;
      _currentRole = null;
      stopIdleMonitor();
      const reason = _manualSignOutReason;
      _manualSignOutReason = "";
      if (reason) showLoginError(reason);
      onSignedOut(reason);
      return;
    }

    // Cek apakah sesi sebelumnya sudah melewati batas 4 jam idle
    const storedAt = readStoredActivity();
    if (Date.now() - storedAt >= IDLE_TIMEOUT_MS) {
      _manualSignOutReason = "Sesi berakhir otomatis karena 4 jam tidak aktif.";
      await signOut(auth);
      return;
    }

    try {
      const role = await detectRole(user);
      if (!role) {
        _manualSignOutReason = "Akun ini tidak punya akses.";
        await signOut(auth);
        return;
      }

      _currentUser = user;
      _currentRole = role;
      resetActivityClock();
      startIdleMonitor();
      showLoginError("");
      onAuthenticated(user, role);
    } catch (err) {
      console.error("detectRole error:", err);
      _manualSignOutReason = "Akun ini tidak punya akses.";
      await signOut(auth);
    }
  };

  return onAuthStateChanged(auth, _authChangeHandler);
}
