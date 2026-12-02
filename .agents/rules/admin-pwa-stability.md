# 🛡️ Guardrails Stabilitas Admin & PWA Senapati OC

Aturan ini berlaku untuk seluruh pengembangan fitur di portal Admin dan aplikasi PWA Senapati OC.

---

## 1. Null-Safety Formatting Timestamp (Zero Crash Guarantee)
- **Masalah**: Fungsi `format(date, ...)` dari `date-fns` melempar runtime exception `RangeError: Invalid time value` jika parameter bernilai `null`, `undefined`, atau invalid date. Ini memicu layar putih (white screen) pada data presensi legacy atau parsial.
- **Kaidah**:
  - Seluruh formatting tanggal/jam dari Firestore **wajib** menggunakan null-check atau fallback.
  - Contoh:
    ```tsx
    // ❌ SALAH (Bisa memicu White Screen)
    format(log.checkInTime, "HH:mm")

    // ✅ BENAR
    log.checkInTime ? format(log.checkInTime, "HH:mm") : "--:--"
    ```

---

## 2. Eliminasi Dialog Native Browser (`confirm` & `alert`)
- **Masalah**: Pada mode PWA standalone dan browser mobile (Android Chrome/iOS Safari), `window.confirm()` dan `window.alert()` kerap diblokir oleh sandbox security OS, mengakibatkan aksi admin macet tanpa umpan balik.
- **Kaidah**:
  - Dilarang keras menggunakan `window.confirm()` atau `window.alert()` pada alur aksi pengguna.
  - Wajib menggunakan komponen UI `Dialog` atau `AlertDialog` dari `@/components/ui/dialog` untuk setiap konfirmasi aksi kritis (misal: persetujuan izin, rilis gaji, penghapusan data).

---

## 3. Idempotensi Dokumen Finansial / Batch Payroll
- **Masalah**: Finalisasi berulang pada periode atau SPK yang sama tanpa pemeriksaan dokumen lama akan menduplikasi slip gaji bagi pekerja di collection `payroll_history`.
- **Kaidah**:
  - Sebelum menulis snapshot gaji baru, lakukan pra-kueri pada kombinasi unik `(spkId, period)`.
  - Hapus atau timpa dokumen lama yang berstatus `published` dalam batch atomik yang sama sebelum dokumen baru disimpan.
  - Batasi ukuran batch maksimal 400 operasi per commit (Firestore limit = 500).

---

## 4. Standarisasi Tautan WhatsApp Reminder
- **Masalah**: Karakter non-digit atau awalan lokal (`08xx`) pada nomor telepon dapat menyebabkan kegagalan deep-link `wa.me`.
- **Kaidah**:
  - Selalu validasi keberadaan nomor telepon sebelum membuka link (`toast.error` jika kosong).
  - Normalisasi nomor:
    ```ts
    let phone = worker.phone.replace(/\D/g, '');
    if (phone.startsWith('0')) {
      phone = '62' + phone.substring(1);
    }
    ```
  - Sertakan identitas NIK dan tautan portal presensi pada template pesan pengingat.
