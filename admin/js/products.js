import { db } from "/js/firebase-config.js";
import {
  collection,
  onSnapshot,
  query,
  orderBy,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { escHtml, fmtRp, showAdminNotif } from "/admin/js/ui.js";
import { getCurrentRole, getCurrentUser } from "/admin/js/auth.js";

const CATEGORIES = [
  { value: "Lampu", emoji: "", label: "Lampu" },
  { value: "Kipas Angin", emoji: "", label: "Kipas Angin" },
  { value: "Kabel", emoji: "", label: "Kabel" },
  { value: "Saklar", emoji: "", label: "Saklar" },
  { value: "Antena", emoji: "", label: "Antena" },
  { value: "Stopkontak", emoji: "", label: "Stopkontak" },
  { value: "Lainnya", emoji: "", label: "Lainnya" }
];

const MAX_FILE_SIZE = 500 * 1024 * 1024;
const MAX_IMAGE_WIDTH = 1024;
const MAX_IMAGE_HEIGHT = 1024;

let _products = [];
let _prodUnsub = null;
let _mainImageBase64 = "";
let _mainVideoBase64 = "";
let _variantImages = {};
let _variantCounter = 0;
let _editingExistingMedia = "";
let _wired = false;

function formatRupiahValue(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  return digits ? parseInt(digits, 10).toLocaleString("id-ID") : "";
}

function parseRupiah(str) {
  return parseFloat(String(str || "0").replace(/\./g, "").replace(",", ".")) || 0;
}

function compressImage(base64String, callback, maxW = MAX_IMAGE_WIDTH, maxH = MAX_IMAGE_HEIGHT) {
  const img = new Image();
  img.onload = function () {
    const canvas = document.createElement("canvas");
    let w = img.width;
    let h = img.height;
    if (w > h) {
      if (w > maxW) {
        h = Math.round((h * maxW) / w);
        w = maxW;
      }
    } else if (h > maxH) {
      w = Math.round((w * maxH) / h);
      h = maxH;
    }
    canvas.width = w;
    canvas.height = h;
    canvas.getContext("2d").drawImage(img, 0, 0, w, h);
    let compressed = canvas.toDataURL("image/jpeg", 0.85);
    if (compressed.length > MAX_FILE_SIZE) compressed = canvas.toDataURL("image/jpeg", 0.7);
    callback(compressed);
  };
  img.onerror = () => callback(base64String);
  img.src = base64String;
}

function renderCategoryDropdowns() {
  const formSel = document.getElementById("adminCategory");
  if (formSel) {
    formSel.innerHTML =
      '<option value="">-- Pilih Kategori --</option>' +
      CATEGORIES.map((c) => `<option value="${c.value}">${c.label}</option>`).join("");
  }

  const filterSel = document.getElementById("adminFilterCat");
  if (filterSel) {
    filterSel.innerHTML =
      '<option value="all">Semua</option>' +
      CATEGORIES.map((c) => `<option value="${c.value}">${c.label}</option>`).join("");
  }
}

function updateAdminStats() {
  const setTxt = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };
  setTxt("statTotalProd", _products.length);
  setTxt("statLampu", _products.filter((p) => p.category === "Lampu").length);
  setTxt("statKipas", _products.filter((p) => p.category === "Kipas Angin").length);
  setTxt("statKabel", _products.filter((p) => p.category === "Kabel").length);
  setTxt(
    "statLainnya",
    _products.filter((p) => !["Lampu", "Kipas Angin", "Kabel"].includes(p.category)).length
  );
}

export function renderAdminProductList() {
  const searchQ = (document.getElementById("adminSearch")?.value || "").toLowerCase().trim();
  const catFilter = document.getElementById("adminFilterCat")?.value || "all";
  const isOwner = getCurrentRole() === "owner";

  const list = _products.filter((p) => {
    const matchCat = catFilter === "all" || p.category === catFilter;
    const matchSearch = !searchQ || (p.name || "").toLowerCase().includes(searchQ);
    return matchCat && matchSearch;
  });

  const countLabel = document.getElementById("productCountLabel");
  if (countLabel) countLabel.textContent = list.length;

  const container = document.getElementById("adminProductList");
  if (!container) return;

  if (!list.length) {
    container.innerHTML =
      '<div class="admin-empty-state"><div class="admin-empty-icon">📦</div><p>Tidak ada produk.</p></div>';
    return;
  }

  container.innerHTML = list
    .map((p) => {
      const isActive = p.active !== false;
      const isImg =
        p.media && (p.media.startsWith("data:image") || p.media.startsWith("http") || p.media.startsWith("/"));
      const thumb = isImg
        ? `<div class="admin-product-thumb"><img src="${escHtml(p.media)}" alt="${escHtml(p.name)}"></div>`
        : `<div class="admin-product-thumb">${escHtml(p.media || "📦")}</div>`;
      const varCount = p.variantPrices ? Object.keys(p.variantPrices).length : 0;
      const statusBadge = isActive
        ? '<span class="admin-status-badge active">Tampil</span>'
        : '<span class="admin-status-badge hidden-badge">Tersembunyi</span>';
      const toggleLabel = isActive ? "👁️ Sembunyikan" : "👁️ Tampilkan";
      const deleteBtn = isOwner
        ? `<button type="button" class="admin-btn-danger" data-action="delete" data-id="${escHtml(p.id)}">🗑️ Hapus</button>`
        : "";

      return `
        <div class="admin-product-item${isActive ? "" : " is-inactive"}">
          ${thumb}
          <div class="admin-product-meta">
            <div class="admin-product-name">
              <span>${escHtml(p.name)}</span>
              ${statusBadge}
            </div>
            <div class="admin-product-sub">${escHtml(p.category)}${varCount > 0 ? " · " + varCount + " varian" : ""} · Stok: ${Number(p.stock || 0)}</div>
          </div>
          <div class="admin-product-price">${fmtRp(p.price)}</div>
          <div class="admin-product-actions">
            <button type="button" class="admin-btn-toggle-active${isActive ? "" : " is-hidden-prod"}" data-action="toggle-active" data-id="${escHtml(p.id)}">${toggleLabel}</button>
            <button type="button" class="admin-btn-edit" data-action="edit" data-id="${escHtml(p.id)}">✏️ Edit</button>
            ${deleteBtn}
          </div>
        </div>`;
    })
    .join("");
}

function createVariantBlock({ id, name = "", price = "", existingImg = "", oldPrice = null, isStockManager = false }) {
  const div = document.createElement("div");
  div.className = "variant-block";
  div.id = "vblock_" + id;
  if (existingImg) _variantImages[id] = existingImg;

  const oldPriceHtml =
    oldPrice !== null && oldPrice !== undefined
      ? `<div class="admin-old-price-hint">Harga lama: ${fmtRp(oldPrice)}</div>`
      : "";

  const removeBtnHtml = isStockManager
    ? ""
    : `<button type="button" class="admin-btn-danger" data-vaction="remove" data-vid="${id}">Hapus</button>`;

  div.innerHTML = `
    <div class="variant-block-header">
      <span class="variant-block-name">${escHtml(name || "Varian #" + _variantCounter)}</span>
      ${removeBtnHtml}
    </div>
    <div class="admin-form-row">
      <div>
        <div class="variant-row-label">Nama Varian</div>
        <input type="text" id="vname_${id}" value="${escHtml(name)}" placeholder="Contoh: 5 Watt" ${isStockManager ? "disabled" : ""}>
      </div>
      <div>
        <div class="variant-row-label">Harga (Rp)</div>
        <input type="text" id="vprice_${id}" value="${escHtml(price)}" placeholder="15.000" inputmode="numeric">
        ${oldPriceHtml}
      </div>
    </div>
    <div class="variant-img-label">📷 Gambar Varian (opsional)</div>
    <div class="variant-img-upload-row">
      <div class="variant-img-preview" id="vimgpreview_${id}">${
        existingImg ? `<img src="${escHtml(existingImg)}" alt="">` : ""
      }</div>
      <div style="flex:1;">
        <input type="file" id="vimg_${id}" accept="image/*" style="display:none;">
        <button type="button" class="admin-btn-secondary" style="width:100%;font-size:0.78rem;" data-vaction="pick-img" data-vid="${id}">Upload Gambar Varian</button>
        <button type="button" class="admin-btn-secondary" style="width:100%;font-size:0.75rem;margin-top:0.3rem;color:#dc2626;border-color:rgba(239,68,68,0.35);" data-vaction="clear-img" data-vid="${id}">Hapus Gambar</button>
      </div>
    </div>`;

  const nameInput = div.querySelector(`#vname_${id}`);
  if (nameInput && !isStockManager) {
    nameInput.addEventListener("input", () => {
      div.querySelector(".variant-block-name").textContent = nameInput.value || "Varian";
    });
  }

  const priceInput = div.querySelector(`#vprice_${id}`);
  if (priceInput) {
    priceInput.addEventListener("input", () => {
      priceInput.value = formatRupiahValue(priceInput.value);
    });
  }

  const fileInput = div.querySelector(`#vimg_${id}`);
  if (fileInput) {
    fileInput.addEventListener("change", () => previewVariantImage(id, fileInput));
  }

  div.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-vaction]");
    if (!btn) return;
    const act = btn.dataset.vaction;
    if (act === "remove") {
      div.remove();
      delete _variantImages[id];
    } else if (act === "pick-img") {
      fileInput?.click();
    } else if (act === "clear-img") {
      delete _variantImages[id];
      const prev = document.getElementById("vimgpreview_" + id);
      if (prev) prev.innerHTML = "";
      if (fileInput) fileInput.value = "";
    }
  });

  return div;
}

function addVariantRow() {
  _variantCounter++;
  const id = "variant_" + _variantCounter;
  const list = document.getElementById("variantList");
  if (!list) return;
  list.appendChild(createVariantBlock({ id, isStockManager: getCurrentRole() === "stock_manager" }));
}

function toggleVariantManager() {
  const checked = document.getElementById("hasVariants")?.checked;
  const sec = document.getElementById("variantManagerSection");
  if (sec) sec.style.display = checked ? "block" : "none";
  if (checked && document.getElementById("variantList")?.children.length === 0) {
    addVariantRow();
  }
}

function collectVariants() {
  const variantPrices = {};
  const variantImagesOut = {};
  document.querySelectorAll("#variantList .variant-block").forEach((block) => {
    const id = block.id.replace("vblock_", "");
    const name = (document.getElementById("vname_" + id)?.value || "").trim();
    const price = parseRupiah(document.getElementById("vprice_" + id)?.value || "0");
    if (name && price > 0) {
      variantPrices[name] = price;
      if (_variantImages[id]) variantImagesOut[name] = _variantImages[id];
    }
  });
  return { variantPrices, variantImages: variantImagesOut };
}

function previewMainImage(input) {
  if (!input.files?.[0]) return;
  const file = input.files[0];
  if (file.size > MAX_FILE_SIZE) {
    showAdminNotif("File terlalu besar!", true);
    input.value = "";
    return;
  }
  if (!file.type.startsWith("image/")) {
    showAdminNotif("File harus berupa gambar!", true);
    input.value = "";
    return;
  }
  const reader = new FileReader();
  reader.onload = (e) => {
    const box = document.getElementById("mainImgPreviewBox");
    if (box) {
      box.innerHTML =
        '<div style="display:flex;align-items:center;justify-content:center;width:100%;height:100%;">⏳</div>';
    }
    compressImage(e.target.result, (compressed) => {
      _mainImageBase64 = compressed;
      if (box) {
        box.innerHTML = `<img src="${compressed}" style="width:100%;height:100%;object-fit:cover;">`;
      }
      showAdminNotif("Gambar berhasil dimuat!");
    });
  };
  reader.onerror = () => {
    showAdminNotif("Gagal membaca file!", true);
    input.value = "";
  };
  reader.readAsDataURL(file);
}

function previewVariantImage(id, input) {
  if (!input.files?.[0]) return;
  const file = input.files[0];
  if (file.size > MAX_FILE_SIZE || !file.type.startsWith("image/")) {
    showAdminNotif("File tidak valid!", true);
    input.value = "";
    return;
  }
  const reader = new FileReader();
  reader.onload = (e) => {
    compressImage(e.target.result, (compressed) => {
      _variantImages[id] = compressed;
      const prev = document.getElementById("vimgpreview_" + id);
      if (prev) {
        prev.innerHTML = `<img src="${compressed}" style="width:100%;height:100%;object-fit:cover;border-radius:6px;">`;
      }
      showAdminNotif("Gambar varian dimuat!");
    });
  };
  reader.onerror = () => {
    showAdminNotif("Gagal membaca file!", true);
    input.value = "";
  };
  reader.readAsDataURL(file);
}

function previewMainVideo(input) {
  if (!input.files?.[0]) return;
  const file = input.files[0];
  if (file.size > MAX_FILE_SIZE) {
    showAdminNotif("File terlalu besar!", true);
    input.value = "";
    return;
  }
  if (!file.type.startsWith("video/")) {
    showAdminNotif("Harus berupa video!", true);
    input.value = "";
    return;
  }
  const reader = new FileReader();
  reader.onload = (e) => {
    _mainVideoBase64 = e.target.result;
    const sizeMB = (file.size / (1024 * 1024)).toFixed(2);
    const box = document.getElementById("mainVideoPreviewBox");
    if (box) {
      box.innerHTML = `
        <div style="position:relative;width:100%;height:100%;display:flex;align-items:center;justify-content:center;">
          <video style="width:100%;height:100%;object-fit:contain;background:#000;" controls>
            <source src="${e.target.result}" type="${file.type}">
          </video>
          <div style="position:absolute;top:5px;right:5px;background:rgba(0,0,0,0.7);color:#fff;padding:3px 8px;border-radius:4px;font-size:0.75rem;">${sizeMB}MB</div>
        </div>`;
    }
    const clearBtn = document.getElementById("clearVideoBtn");
    if (clearBtn) clearBtn.style.display = "block";
    showAdminNotif(`Video berhasil dimuat! (${sizeMB}MB)`);
  };
  reader.onerror = () => {
    showAdminNotif("Gagal membaca video!", true);
    input.value = "";
  };
  reader.readAsDataURL(file);
}

function clearMainVideo() {
  _mainVideoBase64 = "";
  const box = document.getElementById("mainVideoPreviewBox");
  if (box) {
    box.innerHTML =
      '<div class="placeholder-text">🎬<br>Klik untuk upload video<br><span style="font-size:0.7rem;color:var(--gray);">Maks 500MB</span></div>';
  }
  const inp = document.getElementById("adminMainVideo");
  if (inp) inp.value = "";
  const btn = document.getElementById("clearVideoBtn");
  if (btn) btn.style.display = "none";
  showAdminNotif("Video dihapus");
}

export function resetAdminForm(silent = false) {
  [
    "editProductId",
    "adminName",
    "adminCategory",
    "adminPrice",
    "adminStock",
    "adminDesc",
    "adminDisplayPrice",
    "adminEmoji"
  ].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.value = "";
  });

  const activeChk = document.getElementById("adminActive");
  if (activeChk) activeChk.checked = true;

  _mainImageBase64 = "";
  _mainVideoBase64 = "";
  _variantImages = {};
  _variantCounter = 0;
  _editingExistingMedia = "";

  const imgBox = document.getElementById("mainImgPreviewBox");
  if (imgBox) {
    imgBox.innerHTML = '<div class="placeholder-text">🖼️<br>Klik untuk upload gambar</div>';
  }
  const imgInput = document.getElementById("adminMainImage");
  if (imgInput) imgInput.value = "";

  const vidBox = document.getElementById("mainVideoPreviewBox");
  if (vidBox) {
    vidBox.innerHTML =
      '<div class="placeholder-text">🎬<br>Klik untuk upload video<br><span style="font-size:0.7rem;color:var(--gray);">Maks 500MB</span></div>';
  }
  const vidInput = document.getElementById("adminMainVideo");
  if (vidInput) vidInput.value = "";
  const clearVidBtn = document.getElementById("clearVideoBtn");
  if (clearVidBtn) clearVidBtn.style.display = "none";

  const hasVarChk = document.getElementById("hasVariants");
  if (hasVarChk) hasVarChk.checked = false;
  const varSec = document.getElementById("variantManagerSection");
  if (varSec) varSec.style.display = "none";
  const varList = document.getElementById("variantList");
  if (varList) varList.innerHTML = "";

  const oldPriceHint = document.getElementById("oldPriceHint");
  if (oldPriceHint) {
    oldPriceHint.hidden = true;
    oldPriceHint.textContent = "";
  }

  const titleEl = document.getElementById("formCardTitle");
  if (titleEl) titleEl.textContent = "➕ Tambah Produk Baru";
  const resetBtn = document.getElementById("formResetBtn");
  if (resetBtn) resetBtn.style.display = "none";

  const nameEl = document.getElementById("adminName");
  const catEl = document.getElementById("adminCategory");
  const isStockMgr = getCurrentRole() === "stock_manager";
  if (nameEl) nameEl.disabled = isStockMgr;
  if (catEl) catEl.disabled = isStockMgr;

  if (isStockMgr) {
    const formCard = document.getElementById("productFormCard");
    const grid = document.getElementById("adminProductGrid");
    if (formCard) formCard.hidden = true;
    if (grid) grid.classList.add("is-single-col");
  }

  if (!silent) showAdminNotif("Form direset.");
}

function editProduct(productId) {
  const p = _products.find((x) => x.id === productId);
  if (!p) return;

  const isStockMgr = getCurrentRole() === "stock_manager";
  resetAdminForm(true);

  if (isStockMgr) {
    const formCard = document.getElementById("productFormCard");
    const grid = document.getElementById("adminProductGrid");
    if (formCard) formCard.hidden = false;
    if (grid) grid.classList.remove("is-single-col");
  }

  document.getElementById("editProductId").value = p.id;
  const nameEl = document.getElementById("adminName");
  const catEl = document.getElementById("adminCategory");
  nameEl.value = p.name || "";
  catEl.value = p.category || "";
  nameEl.disabled = isStockMgr;
  catEl.disabled = isStockMgr;

  document.getElementById("adminPrice").value = p.price ? Number(p.price).toLocaleString("id-ID") : "";
  document.getElementById("adminStock").value = p.stock ?? 0;
  document.getElementById("adminDesc").value = p.description || "";
  document.getElementById("adminDisplayPrice").value = p.displayPrice || "";
  document.getElementById("adminActive").checked = p.active !== false;

  const oldPriceHint = document.getElementById("oldPriceHint");
  if (oldPriceHint) {
    oldPriceHint.textContent = `Harga lama: ${fmtRp(p.price)}${
      p.displayPrice ? ` (Display: ${p.displayPrice})` : ""
    }`;
    oldPriceHint.hidden = false;
  }

  _editingExistingMedia = p.media || "";
  if (p.media && (p.media.startsWith("data:image") || p.media.startsWith("http") || p.media.startsWith("/"))) {
    _mainImageBase64 = p.media;
    document.getElementById("mainImgPreviewBox").innerHTML = `<img src="${escHtml(p.media)}" style="width:100%;height:100%;object-fit:cover;">`;
    document.getElementById("adminEmoji").value = "";
  } else {
    _mainImageBase64 = "";
    document.getElementById("adminEmoji").value = p.media || "";
    document.getElementById("mainImgPreviewBox").innerHTML =
      '<div class="placeholder-text">🖼️<br>Klik untuk upload gambar</div>';
  }

  if (!isStockMgr && p.video?.startsWith("data:video")) {
    _mainVideoBase64 = p.video;
    const videoSize = (p.video.length / (1024 * 1024)).toFixed(2);
    document.getElementById("mainVideoPreviewBox").innerHTML =
      `<video controls style="width:100%;height:100%;border-radius:6px;"><source src="${p.video}" type="video/mp4"></video><div style="margin-top:0.3rem;font-size:0.8rem;color:var(--gray);">${videoSize}MB</div>`;
    document.getElementById("clearVideoBtn").style.display = "block";
  }

  if (p.variantPrices && Object.keys(p.variantPrices).length > 0) {
    document.getElementById("hasVariants").checked = true;
    document.getElementById("variantManagerSection").style.display = "block";
    const varList = document.getElementById("variantList");
    varList.innerHTML = "";
    Object.entries(p.variantPrices).forEach(([vname, vprice]) => {
      _variantCounter++;
      const id = "variant_" + _variantCounter;
      const existingImg = p.variantImages?.[vname] || "";
      varList.appendChild(
        createVariantBlock({
          id,
          name: vname,
          price: vprice ? Number(vprice).toLocaleString("id-ID") : "",
          existingImg,
          oldPrice: vprice,
          isStockManager: isStockMgr
        })
      );
    });
  }

  document.getElementById("formCardTitle").textContent = isStockMgr
    ? "✏️ Edit Stok, Harga & Foto"
    : "✏️ Edit Produk";
  document.getElementById("formResetBtn").style.display = "inline-block";
  document.getElementById("adminProductGrid")?.scrollIntoView({ behavior: "smooth" });
}

async function saveProduct() {
  const role = getCurrentRole();
  const user = getCurrentUser();
  if (!role || !user) {
    showAdminNotif("Login sebagai admin terlebih dahulu!", true);
    return;
  }

  const editId = document.getElementById("editProductId").value;
  const price = parseRupiah(document.getElementById("adminPrice").value);
  const stock = parseInt(document.getElementById("adminStock").value, 10) || 0;
  const displayPrice = document.getElementById("adminDisplayPrice").value.trim();
  const active = document.getElementById("adminActive").checked;
  const saveBtn = document.getElementById("saveProductBtn");
  const hasVar = document.getElementById("hasVariants").checked;

  if (role === "stock_manager" && !editId) {
    showAdminNotif("Pengelola stok hanya dapat mengedit produk yang sudah ada.", true);
    return;
  }

  if (!price || price <= 0) {
    showAdminNotif("Harga harus lebih dari 0!", true);
    return;
  }

  let variantPrices = {};
  let variantImgsData = {};
  if (hasVar) {
    const collected = collectVariants();
    variantPrices = collected.variantPrices;
    variantImgsData = collected.variantImages;
    if (!Object.keys(variantPrices).length) {
      showAdminNotif("Tambahkan minimal 1 varian!", true);
      return;
    }
  }

  const uid = user.uid || "system";
  let payload;

  if (role === "stock_manager") {
    payload = {
      stock,
      price,
      displayPrice: displayPrice || "",
      media: _mainImageBase64 || _editingExistingMedia || "",
      active,
      variantPrices: hasVar ? variantPrices : {},
      variantImages: hasVar ? variantImgsData : {},
      updatedAt: serverTimestamp(),
      updatedBy: uid,
      lastModifiedBy: uid
    };
  } else {
    const name = document.getElementById("adminName").value.trim();
    const category = document.getElementById("adminCategory").value;
    const desc = document.getElementById("adminDesc").value.trim();
    const emoji = document.getElementById("adminEmoji").value.trim();

    if (!name) {
      showAdminNotif("Nama produk wajib diisi!", true);
      return;
    }
    if (!category) {
      showAdminNotif("Kategori wajib dipilih!", true);
      return;
    }

    payload = {
      name,
      category,
      price,
      stock,
      description: desc,
      displayPrice: displayPrice || "",
      media: _mainImageBase64 || emoji || "",
      video: _mainVideoBase64 || "",
      active,
      variantPrices: hasVar ? variantPrices : {},
      variantImages: hasVar ? variantImgsData : {},
      updatedAt: serverTimestamp(),
      updatedBy: uid,
      lastModifiedBy: uid
    };
  }

  try {
    if (saveBtn) {
      saveBtn.disabled = true;
      saveBtn.textContent = "⏳ Menyimpan...";
    }
    if (editId) {
      await updateDoc(doc(db, "sadewaProducts", editId), payload);
      showAdminNotif("Produk diperbarui!");
    } else {
      payload.createdAt = serverTimestamp();
      payload.createdBy = uid;
      await addDoc(collection(db, "sadewaProducts"), payload);
      showAdminNotif("Produk ditambahkan!");
    }
    resetAdminForm(true);
  } catch (e) {
    let msg = "Gagal menyimpan produk!\n";
    if (e.code === "permission-denied") msg += "Akses ditolak oleh Firestore Rules.";
    else if (e.code === "unavailable") msg += "Periksa koneksi internet Anda.";
    else msg += e.message || "Error tidak diketahui";
    showAdminNotif(msg, true);
  } finally {
    if (saveBtn) {
      saveBtn.disabled = false;
      saveBtn.textContent = "💾 Simpan Produk";
    }
  }
}

async function toggleProductActive(productId) {
  const p = _products.find((x) => x.id === productId);
  const user = getCurrentUser();
  if (!p || !user) return;
  const nextActive = p.active === false;
  try {
    await updateDoc(doc(db, "sadewaProducts", productId), {
      active: nextActive,
      updatedAt: serverTimestamp(),
      updatedBy: user.uid || "system",
      lastModifiedBy: user.uid || "system"
    });
    showAdminNotif(nextActive ? "Produk ditampilkan di website." : "Produk disembunyikan.");
  } catch (e) {
    showAdminNotif("Gagal mengubah status tampil produk.", true);
  }
}

async function deleteProduct(productId) {
  if (getCurrentRole() !== "owner") {
    showAdminNotif("Anda tidak memiliki izin menghapus produk.", true);
    return;
  }
  const p = _products.find((x) => x.id === productId);
  const name = p?.name || "produk ini";
  if (!confirm(`Hapus produk "${name}"?\n\nTidak dapat dibatalkan.`)) return;

  try {
    await deleteDoc(doc(db, "sadewaProducts", productId));
    showAdminNotif("Produk dihapus!");
  } catch (e) {
    let msg = "Gagal menghapus!\n";
    if (e.code === "permission-denied") msg += "Cek Firestore Rules.";
    else msg += e.message || "Error tidak diketahui";
    showAdminNotif(msg, true);
  }
}

function wireEventsOnce() {
  if (_wired) return;
  _wired = true;

  renderCategoryDropdowns();

  document.getElementById("formResetBtn")?.addEventListener("click", () => resetAdminForm(false));
  document.getElementById("saveProductBtn")?.addEventListener("click", saveProduct);
  document.getElementById("hasVariants")?.addEventListener("change", toggleVariantManager);
  document.getElementById("addVariantBtn")?.addEventListener("click", addVariantRow);

  const priceInput = document.getElementById("adminPrice");
  if (priceInput) {
    priceInput.addEventListener("input", () => {
      priceInput.value = formatRupiahValue(priceInput.value);
    });
  }

  const mainImgInput = document.getElementById("adminMainImage");
  document.getElementById("mainImgPreviewBox")?.addEventListener("click", () => mainImgInput?.click());
  document.getElementById("btnPickMainImage")?.addEventListener("click", () => mainImgInput?.click());
  mainImgInput?.addEventListener("change", () => previewMainImage(mainImgInput));

  const mainVidInput = document.getElementById("adminMainVideo");
  document.getElementById("mainVideoPreviewBox")?.addEventListener("click", () => mainVidInput?.click());
  document.getElementById("btnPickMainVideo")?.addEventListener("click", () => mainVidInput?.click());
  mainVidInput?.addEventListener("change", () => previewMainVideo(mainVidInput));
  document.getElementById("clearVideoBtn")?.addEventListener("click", clearMainVideo);

  document.getElementById("adminSearch")?.addEventListener("input", renderAdminProductList);
  document.getElementById("adminFilterCat")?.addEventListener("change", renderAdminProductList);

  document.getElementById("adminProductList")?.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-action]");
    if (!btn) return;
    const id = btn.dataset.id;
    const action = btn.dataset.action;
    if (action === "edit") editProduct(id);
    else if (action === "delete") deleteProduct(id);
    else if (action === "toggle-active") toggleProductActive(id);
  });
}

export function startProductsListener() {
  wireEventsOnce();
  stopProductsListener();

  const q = query(collection(db, "sadewaProducts"), orderBy("createdAt", "desc"));
  _prodUnsub = onSnapshot(
    q,
    (snapshot) => {
      _products = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      renderAdminProductList();
      updateAdminStats();
    },
    (err) => {
      console.error("startProductsListener:", err);
      showAdminNotif("Gagal memuat daftar produk.", true);
    }
  );
}

export function stopProductsListener() {
  if (_prodUnsub) {
    _prodUnsub();
    _prodUnsub = null;
  }
  _products = [];
}
