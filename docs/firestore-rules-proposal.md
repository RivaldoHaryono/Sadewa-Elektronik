# Usulan Security Rules & Custom Claim (`stock_manager`)

> Dokumen ini **hanya usulan** sesuai aturan proyek. File `firestore.rules` / `storage.rules` aktif di Firebase Console tidak diubah secara otomatis.

---

## 1. Catatan Struktur Data Saat Ini

### A. Field Stok & Varian pada `sadewaProducts`
Berdasarkan audit kode (`firebase-app.js`, `Script.js`, `search-overlay.js`):
- Field stok di `sadewaProducts` hanya ada satu di level dokumen produk: **`stock`** (tipe angka / `number`).
- **Tidak ada** field stok per varian (`variantStock` dll.). Varian produk hanya menyimpan map:
  - `variantPrices` (`{ "<nama varian>": <harga> }`)
  - `variantImages` (`{ "<nama varian>": "<dataURL/URL>" }`)
- Field baru untuk tampil/sembunyi di sisi klien: **`active`** (boolean; `p.active !== false` dianggap tampil).
- Audit trail edit: `updatedAt` (`serverTimestamp()`), `updatedBy` (`uid`), dan `lastModifiedBy` (`uid`, dipertahankan untuk kompatibilitas).

### B. Struktur Dokumen `sadewaSettings/payment`
Dari `DEFAULT_PAYMENT_SETTINGS` dan `getPaymentSettings()` di `firebase-app.js`:
```json
{
  "banks": {
    "bri": {
      "bankName": "BRI",
      "accountNumber": "3456-01-001829-50-2",
      "accountName": "AI JULAEHA"
    }
  },
  "qris": {
    "imageUrl": "/qris-sadewa.jpeg",
    "merchantName": "SADEWA ELEKTRONIK CIDAHU",
    "nmid": "ID1024348386623 · A01"
  }
}
```

---

## 2. Usulan `firestore.rules`

Pemeriksaan role di JavaScript (`/admin/js/auth.js` & `ui.js`) hanya mengatur tampilan menu. Penegakan keamanan sebenarnya ada di Firestore Rules berikut:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    function isSignedIn() {
      return request.auth != null;
    }

    function isStockManager() {
      return isSignedIn()
        && request.auth.token.role == 'stock_manager';
    }

    function isOwner() {
      return isSignedIn()
        && request.auth.token.email != null
        && request.auth.token.email.matches('.*@sadewa-admin\\.local$')
        && !isStockManager();
    }

    // ── Produk (sadewaProducts) ───────────────────────────────
    // Penyaringan produk aktif/sembunyi dilakukan di sisi klien (p.active !== false),
    // sehingga publik tetap bisa membaca dokumen koleksi ini.
    match /sadewaProducts/{productId} {
      allow read: if true;

      // Pemilik boleh tambah, ubah, dan hapus produk secara penuh
      allow create, update, delete: if isOwner();

      // stock_manager hanya boleh UPDATE field yang diizinkan (tidak boleh create/delete)
      allow update: if isStockManager()
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly([
          'stock',
          'price',
          'displayPrice',
          'media',
          'active',
          'variantPrices',
          'variantImages',
          'updatedAt',
          'updatedBy',
          'lastModifiedBy'
        ])
        && request.resource.data.stock is int
        && request.resource.data.stock >= 0
        && request.resource.data.price is number
        && request.resource.data.price > 0
        && request.resource.data.active is bool;
    }

    // ── Pengaturan Toko (sadewaSettings) ──────────────────────
    match /sadewaSettings/{docId} {
      // Dibaca saat checkout oleh pembeli yang sudah login
      allow read: if isSignedIn();
      allow write: if isOwner();
    }

    // ── Counter Invoice (sadewaCounters) ──────────────────────
    match /sadewaCounters/{counterId} {
      allow read, write: if isSignedIn() && !isStockManager();
    }

    // ── Pesanan (sadewaOrders) ────────────────────────────────
    match /sadewaOrders/{orderId} {
      allow read: if isOwner()
        || (isSignedIn() && resource.data.buyerUid == request.auth.uid);
      allow create: if isSignedIn()
        && !isStockManager()
        && request.resource.data.buyerUid == request.auth.uid;
      allow update: if isOwner();
      allow delete: if false;
    }

    // ── Chat (sadewaChats) ────────────────────────────────────
    match /sadewaChats/{sessionId} {
      allow read, write: if isOwner()
        || (isSignedIn() && !isStockManager()
            && (resource == null || resource.data.ownerUid == request.auth.uid || sessionId == request.auth.uid));

      match /messages/{msgId} {
        allow read, write: if isOwner()
          || (isSignedIn() && !isStockManager());
      }
    }

    // ── Keranjang Cloud (carts) ───────────────────────────────
    match /carts/{uid} {
      allow read, delete: if isSignedIn() && request.auth.uid == uid;
      allow create, update: if isSignedIn()
        && request.auth.uid == uid
        && request.resource.data.keys().hasOnly(['v', 'items', 'updatedAt'])
        && request.resource.data.items is list
        && request.resource.data.items.size() <= 50;
    }
  }
}
```

> **Catatan:** Pastikan rule `sadewaSettings` disesuaikan dengan kondisi di website publik Anda (saat ini checkout mewajibkan `requireBuyerLogin()`, sehingga `isSignedIn()` mencukupi; jika ingin guest tetap bisa membaca tanpa login, ubah `allow read` pada `sadewaSettings` menjadi `if true;`).

---

## 3. Usulan `storage.rules`

Untuk mendukung upload gambar QRIS baru dari halaman Pengaturan Pembayaran (`/admin/`):

```javascript
rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    function isOwner() {
      return request.auth != null
        && request.auth.token.email != null
        && request.auth.token.email.matches('.*@sadewa-admin\\.local$')
        && request.auth.token.role != 'stock_manager';
    }

    // Gambar QRIS & pengaturan toko
    match /settings/{fileName} {
      allow read: if true;
      allow write: if isOwner()
        && request.resource.size < 5 * 1024 * 1024
        && request.resource.contentType.matches('image/.*');
    }
  }
}
```

---

## 4. Cara Memberikan Custom Claim `stock_manager`

Jalankan skrip sekali pakai di mesin lokal (jangan pernah menaruh file service account key ke dalam repository git):

```js
// set-stock-manager.mjs (jalankan lokal dengan GOOGLE_APPLICATION_CREDENTIALS)
import { initializeApp, applicationDefault } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

initializeApp({ credential: applicationDefault() });

const targetEmail = "stok-partner@contoh.com"; // ganti dengan email pihak ketiga
const user = await getAuth().getUserByEmail(targetEmail);
await getAuth().setCustomUserClaims(user.uid, { role: "stock_manager" });
console.log("Custom claim stock_manager berhasil dipasang untuk:", user.uid);
```

Setelah custom claim dipasang, user tersebut perlu logout lalu login ulang di `/admin/` agar token ID membawa claim `{ role: "stock_manager" }`.
