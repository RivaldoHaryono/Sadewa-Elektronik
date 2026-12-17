import { db, storage } from "/js/firebase-config.js";
import { doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { ref, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-storage.js";
import { showAdminNotif } from "/admin/js/ui.js";
import { getCurrentRole } from "/admin/js/auth.js";

export const DEFAULT_PAYMENT_SETTINGS = {
  banks: {
    bri: {
      bankName: "BRI",
      accountNumber: "3456-01-001829-50-2",
      accountName: "AI JULAEHA"
    }
  },
  qris: {
    imageUrl: "/qris-sadewa.jpeg",
    merchantName: "SADEWA ELEKTRONIK CIDAHU",
    nmid: "ID1024348386623 · A01"
  }
};

let _cachedSettings = structuredClone(DEFAULT_PAYMENT_SETTINGS);
let _rawExistingDoc = null;
let _wired = false;

export function getCachedPaymentSettings() {
  return _cachedSettings;
}

function populateForm(data) {
  const bri = data?.banks?.bri || DEFAULT_PAYMENT_SETTINGS.banks.bri;
  const qris = data?.qris || DEFAULT_PAYMENT_SETTINGS.qris;

  const setVal = (id, v) => {
    const el = document.getElementById(id);
    if (el) el.value = v || "";
  };

  setVal("settingBankName", bri.bankName);
  setVal("settingBankNumber", bri.accountNumber);
  setVal("settingBankHolder", bri.accountName);
  setVal("settingQrisUrl", qris.imageUrl);
  setVal("settingQrisMerchant", qris.merchantName);
  setVal("settingQrisNmid", qris.nmid);

  const preview = document.getElementById("settingQrisPreview");
  if (preview && qris.imageUrl) {
    preview.src = qris.imageUrl;
  }
}

export async function loadPaymentSettings() {
  if (getCurrentRole() !== "owner") return;
  try {
    const snap = await getDoc(doc(db, "sadewaSettings", "payment"));
    if (snap.exists()) {
      _rawExistingDoc = snap.data();
      _cachedSettings = {
        ...DEFAULT_PAYMENT_SETTINGS,
        ..._rawExistingDoc,
        banks: {
          ...DEFAULT_PAYMENT_SETTINGS.banks,
          ...(_rawExistingDoc.banks || {})
        },
        qris: {
          ...DEFAULT_PAYMENT_SETTINGS.qris,
          ...(_rawExistingDoc.qris || {})
        }
      };
    } else {
      _rawExistingDoc = null;
      _cachedSettings = structuredClone(DEFAULT_PAYMENT_SETTINGS);
    }
    populateForm(_cachedSettings);
  } catch (err) {
    console.error("loadPaymentSettings:", err);
    showAdminNotif("Gagal memuat pengaturan pembayaran.", true);
  }
}

async function handleQrisFileUpload(file) {
  if (!file) return;
  if (!file.type.startsWith("image/")) {
    showAdminNotif("File QRIS harus berupa gambar.", true);
    return;
  }
  const btn = document.getElementById("btnPickQrisFile");
  try {
    if (btn) {
      btn.disabled = true;
      btn.textContent = "⏳ Mengunggah gambar QRIS...";
    }
    const ext = (file.name.split(".").pop() || "png").toLowerCase();
    const storageRef = ref(storage, `settings/qris-${Date.now()}.${ext}`);
    await uploadBytes(storageRef, file, { contentType: file.type });
    const downloadUrl = await getDownloadURL(storageRef);

    const urlInput = document.getElementById("settingQrisUrl");
    if (urlInput) urlInput.value = downloadUrl;
    const preview = document.getElementById("settingQrisPreview");
    if (preview) preview.src = downloadUrl;
    showAdminNotif("Gambar QRIS berhasil diunggah! Klik Simpan untuk menerapkan.");
  } catch (err) {
    console.error("handleQrisFileUpload:", err);
    showAdminNotif("Gagal upload gambar QRIS ke Storage. Anda bisa isi URL manual.", true);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = "🖼️ Upload Gambar QRIS Baru (Firebase Storage)";
    }
  }
}

async function savePaymentSettings(e) {
  e.preventDefault();
  if (getCurrentRole() !== "owner") return;

  const bankName = document.getElementById("settingBankName")?.value.trim();
  const accountNumber = document.getElementById("settingBankNumber")?.value.trim();
  const accountName = document.getElementById("settingBankHolder")?.value.trim();
  const imageUrl = document.getElementById("settingQrisUrl")?.value.trim();
  const merchantName = document.getElementById("settingQrisMerchant")?.value.trim();
  const nmid = document.getElementById("settingQrisNmid")?.value.trim();

  if (!bankName || !accountNumber || !accountName || !imageUrl || !merchantName || !nmid) {
    showAdminNotif("Semua kolom rekening dan QRIS wajib diisi.", true);
    return;
  }

  const saveBtn = document.getElementById("saveSettingsBtn");
  try {
    if (saveBtn) {
      saveBtn.disabled = true;
      saveBtn.textContent = "⏳ Menyimpan...";
    }

    // Pertahankan bentuk asli dokumen sadewaSettings/payment & field lain yang mungkin sudah ada
    const existing = _rawExistingDoc || {};
    const payload = {
      ...existing,
      banks: {
        ...(existing.banks || {}),
        bri: {
          ...(existing.banks?.bri || {}),
          bankName,
          accountNumber,
          accountName
        }
      },
      qris: {
        ...(existing.qris || {}),
        imageUrl,
        merchantName,
        nmid
      }
    };

    await setDoc(doc(db, "sadewaSettings", "payment"), payload, { merge: true });
    _rawExistingDoc = payload;
    _cachedSettings = payload;
    showAdminNotif("Pengaturan pembayaran disimpan!");
  } catch (err) {
    console.error("savePaymentSettings:", err);
    showAdminNotif("Gagal menyimpan pengaturan pembayaran.", true);
  } finally {
    if (saveBtn) {
      saveBtn.disabled = false;
      saveBtn.textContent = "💾 Simpan Pengaturan Pembayaran";
    }
  }
}

export function initSettings() {
  if (_wired) return;
  _wired = true;

  document.getElementById("paymentSettingsForm")?.addEventListener("submit", savePaymentSettings);
  document.getElementById("reloadSettingsBtn")?.addEventListener("click", loadPaymentSettings);

  const qrisUrlInput = document.getElementById("settingQrisUrl");
  qrisUrlInput?.addEventListener("input", () => {
    const preview = document.getElementById("settingQrisPreview");
    if (preview && qrisUrlInput.value.trim()) {
      preview.src = qrisUrlInput.value.trim();
    }
  });

  const qrisFileInput = document.getElementById("settingQrisFile");
  document.getElementById("btnPickQrisFile")?.addEventListener("click", () => qrisFileInput?.click());
  qrisFileInput?.addEventListener("change", () => {
    if (qrisFileInput.files?.[0]) handleQrisFileUpload(qrisFileInput.files[0]);
  });
}
