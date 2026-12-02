# 📊 DOKUMEN KAJIAN VALUASI ARSITEKTUR SISTEM & ESTIMASI HARGA WAJAR PROFESIONAL
## Platform Manajemen Outsourcing Autopilot — PAU Pedaringan Kota Surakarta

---

> **Sifat Dokumen:** Kajian Teknis, Ekonomi & Referensi Valuasi Profesional (*Architecture Valuation & Fair Pricing Assessment*)  
> **Tujuan Dokumen:** Menjadi dasar objektif penentuan harga jual/pengadaan, bahan justifikasi *Build vs. Buy* bagi Direksi/Tim Pengadaan BUMD, serta panduan batas negosiasi komersial yang sehat dan profesional.  
> **Basis Audit:** Audit langsung terhadap source code produksi, infrastruktur cloud aktif, dan kapabilitas fungsional sistem per **Tahun 2026**.

---

## 🎯 Ringkasan Eksekutif

1. **Skala Rekayasa Aktual Sistem:** Platform ini bukan aplikasi presensi sederhana — audit codebase aktual mencatat **152 file source code produksi (29.056 baris kode)** yang mengintegrasikan **4 Portal Terpisah**, **95 Komponen UI/Bisnis**, **12 Service Layer**, **11 Engine Pemrosesan Dokumen/Media**, **6 Cloud Functions v2 (Region Jakarta)**, dan **23 Composite Database Indexes**.
2. **Biaya Bangun dari Nol (*Cost-to-Build Valuation*):** Apabila dibangun dari nol melalui vendor *Software House* profesional di Indonesia, sistem setara ini membutuhkan **125 – 160 Man-Days (4–6 bulan tim 4 orang)** dengan estimasi biaya pengembangan **Rp 187.500.000 – Rp 320.000.000** *(belum termasuk biaya pemeliharaan tahunan Rp 36–60 juta/tahun)*.
3. **Nilai Efektivitas Ekonomis (*Value-Based Valuation*):** Pada skala operasional 150–500 personil outsourcing, sistem menghasilkan penghematan nyata (efisiensi 2–5 staf operator + pencegahan kebocoran presensi 2%) sebesar **Rp 14,5 juta – Rp 42,5 juta per bulan** (**Rp 174 juta – Rp 510 juta per tahun**).
4. **Estimasi Harga Wajar Profesional (Model Managed SaaS / Lisensi Layanan):**
   - **Setting Awal (*One-Time Setup*):** Harga wajar pasar berada di **Rp 25.000.000 – Rp 45.000.000** → **Penawaran Rp 25–30 juta sangat wajar, kredibel, dan menguntungkan klien.**
   - **Operasional Manpower Bulanan:** Harga wajar pasar SaaS HRIS/Outsourcing berada di **Rp 10.000 – Rp 25.000 / personil / bulan** → **Tarif Rp 10.000 / orang / bulan** sangat kompetitif sekaligus tetap menjaga margin sehat bagi penyedia sistem.
5. **Estimasi Harga Beli Putus (*Perpetual / White-Label Buyout* — Opsional):** Jika klien suatu saat menginginkan kepemilikan lisensi putus beserta source code penuh, valuasi profesional yang pantas berada di kisaran **Rp 175.000.000 – Rp 250.000.000** (+ kontrak maintenance opsional 15%–20%/tahun).

---

## 1. 🏗️ Audit Arsitektur & Metrik Kuantitatif Sistem Aktual

### 1.1 Inventaris Teknis Codebase & Infrastruktur Produksi

| Dimensi Teknis | Spesifikasi Aktual Terverifikasi | Nilai Kompleksitas |
|:---------------|:---------------------------------|:-------------------|
| **Volume Source Code** | **152 file produksi** (`151` file TypeScript/TSX/CSS + `functions/index.js`), total **29.056 baris kode (LOC)** | Menengah–Tinggi (Enterprise Modular) |
| **Arsitektur Multi-Portal (4 Portal)** | 1. **Admin Operational Center** (8 modul dashboard)<br>2. **PWA Presensi Pekerja** (Login NIK 1-langkah, offline-resilient)<br>3. **Unit Monitoring Portal** (`/monitoring` untuk pengawas lokasi)<br>4. **Client Self-Service Portal** (`/client` untuk OPD/Klien) | Tinggi (4 persona pengguna terpisah) |
| **Frontend & Engine Klien** | Next.js 16 (App Router + Turbopack Static Export), React 19, TypeScript, Tailwind CSS v4, Radix UI, TanStack Query, Leaflet Interactive Map, QR Scanner/Generator, Browser Image Compression | Modern & hemat biaya hosting CDN |
| **Document & Banking Engines** | 11 utility engine: **jsPDF + AutoTable** (E-SPJ, Matriks, Dokumentasi Foto, Invoice + BAST 2-halaman), **DOCX Generator**, **XLSX/CSV Bulk Transfer CMS Bank Jateng / BRI / Mandiri**, **ZIP Exporter**, **Dual-Shift & Cross-Day Lateness Engine** | Sangat bernilai tinggi (domain-specific outsourcing Indonesia) |
| **Backend Serverless & Database** | **Named Firestore Database (`pedaringan`)** di `asia-southeast2` (Jakarta) dengan **23 Composite Indexes**, Dedicated Storage Bucket (`gs://pedaringan`) + CORS, serta **6 Cloud Functions v2 (Node.js 24)** untuk Autopilot WA Bot, Eskalasi, Auto-Close Sesi, & Push FCM | Production-ready & terisolasi penuh |
| **Keamanan & Tata Kelola** | Granular Firestore & Storage Security Rules tervalidasi (proteksi server-side API Token WA Gateway di `settings/automation_config`, validasi skema & ukuran payload Portal Klien, Firebase Auth ID Token verification di Cloud Functions) | Siap standar audit BUMD/korporasi |

### 1.2 Diagram Arsitektur Sistem

```mermaid
flowchart TB
    subgraph Users["4 Portal Pengguna (CDN Global / PWA)"]
        U1["Pekerja Lapangan\n(/presensi — Login NIK)"]
        U2["Pengawas Unit\n(/monitoring)"]
        U3["Klien OPD / Swasta\n(/client — Kode SPK)"]
        U4["Admin & Keuangan\n(Dashboard Utama)"]
    end

    subgraph Cloud["Google Cloud / Firebase (Region Jakarta — asia-southeast2)"]
        HOST["Firebase Hosting\n(17 Static Routes + PWA)"]
        FS["Firestore Named DB: pedaringan\n(23 Composite Indexes + Rules)"]
        ST["Cloud Storage: gs://pedaringan\n(Foto 3-Titik + Arsip PDF + CORS)"]
        FN["6 Cloud Functions v2 (Node 24)\n• WA Bot Reminder & Eskalasi\n• Auto-Close Sesi (02:15 WIB)\n• Authenticated WA Gateway API\n• Push Notification FCM"]
    end

    subgraph External["Ekosistem Eksternal"]
        WA["WhatsApp Gateway\n(Fonnte / Wablas / Custom)"]
        BANK["CMS Bank Transfer\n(Bank Jateng / BRI / Mandiri)"]
    end

    U1 & U2 & U3 & U4 --> HOST
    HOST --> FS & ST
    U4 --> FN
    FN --> FS & WA
    U4 --> BANK
```

---

## 2. 📐 Valuasi Berdasarkan 3 Metode Standar Industri

### Metode 1 — *Cost-to-Build Approach* (Jika Membangun Sendiri / Tender Software House)

Perhitungan berdasarkan *Software Engineering Man-Days* standar Indonesia (rate konsultan/software house profesional 2026: **Rp 1.500.000 – Rp 2.000.000 / manday**):

| No | Modul & Lingkup Rekayasa | Estimasi Usaha (Man-Days) | Biaya Wajar @ Rp 1,5 jt/MD | Biaya Wajar @ Rp 2,0 jt/MD |
|:--:|:-------------------------|:-------------------------:|---------------------------:|---------------------------:|
| 1 | Arsitektur Inti, Auth, Multi-DB Firebase, Security Rules, & PWA Shell | 15 MD | Rp 22.500.000 | Rp 30.000.000 |
| 2 | Modul Master Pekerja, Import/Export Excel, Riwayat & Bulk Edit | 14 MD | Rp 21.000.000 | Rp 28.000.000 |
| 3 | Modul SPK Proyek, Formasi Jabatan, Unit Kerja, Geofencing Map & QR | 18 MD | Rp 27.000.000 | Rp 36.000.000 |
| 4 | PWA Presensi Pekerja (Login NIK, Kamera 3-Titik, Kompresi, Dual-Shift & Shift Malam Lintas Hari, Izin, Slip Gaji) | 26 MD | Rp 39.000.000 | Rp 52.000.000 |
| 5 | Autopilot Engine (Cloud Functions WA Bot, Eskalasi, Auto-Close, Settings Automation, & Antrean Anomali) | 18 MD | Rp 27.000.000 | Rp 36.000.000 |
| 6 | Modul E-SPJ, Matriks Payroll, Generator PDF/DOCX Foto, CMS Bank Jateng/BRI/Mandiri, & Paket Invoice+BAST | 24 MD | Rp 36.000.000 | Rp 48.000.000 |
| 7 | Portal Monitoring Unit (`/monitoring`) & Portal Klien Mandiri (`/client` + Digital BAST + Tiket) | 15 MD | Rp 22.500.000 | Rp 30.000.000 |
| 8 | QA Testing, Rebranding, DevOps CI/CD, & Dokumentasi | 10 MD | Rp 15.000.000 | Rp 20.000.000 |
| | **TOTAL NILAI BANGUN DARI NOL (*REPLACEMENT COST*)** | **140 Man-Days** *(±4,5–6 bulan)* | **Rp 210.000.000** | **Rp 280.000.000** |

> **Insight Kunci untuk Klien:** Dengan memilih skema layanan siap pakai (**Setup Rp 25–30 juta**), Perumda PAU Pedaringan **menghemat 85%–89% belanja modal (CAPEX)** sekaligus memangkas waktu tunggu dari **6 bulan menjadi 7 hari kerja** (*Zero Development Risk*).

---

### Metode 2 — *Value-Based / Economic Effectiveness Approach* (Nilai Efektivitas Nyata)

Dalam standar pengadaan software B2B, harga layanan tahunan yang sehat & adil (*win-win*) berada di rentang **10% – 20% dari total penghematan/nilai tambah tahunan** yang dihasilkan sistem:

| Skala Operasi Pedaringan | Penghematan SDM Back-Office / Tahun | Pencegahan Kebocoran Payroll (2%) / Tahun | Total Nilai Efektivitas / Tahun | Harga Wajar Sistem (10%–20% Nilai) | Harga Penawaran Kita (Tahun 1)* |
|:------------------------:|------------------------------------:|------------------------------------------:|--------------------------------:|-----------------------------------:|--------------------------------:|
| **150 Personil** | Rp 84.000.000 *(2 SDM)* | Rp 90.000.000 | **Rp 174.000.000 / thn** | Rp 17,4 jt – Rp 34,8 jt / thn | **Rp 43–48 jt** *(Thn 2+: Rp 18 jt/thn)* |
| **300 Personil** | Rp 168.000.000 *(4 SDM)* | Rp 180.000.000 | **Rp 348.000.000 / thn** | Rp 34,8 jt – Rp 69,6 jt / thn | **Rp 61–66 jt** *(Thn 2+: Rp 36 jt/thn)* |
| **500 Personil** | Rp 210.000.000 *(5 SDM)* | Rp 300.000.000 | **Rp 510.000.000 / thn** | Rp 51,0 jt – Rp 102,0 jt / thn | **Rp 85–90 jt** *(Thn 2+: Rp 60 jt/thn)* |

> *Tahun 1 sudah termasuk biaya Setup Awal Rp 25–30 juta. Mulai Tahun ke-2, total biaya tahunan sistem hanya **~10% dari total nilai penghematan** — sangat menguntungkan secara finansial bagi BUMD!*

---

### Metode 3 — *Market Benchmark* SaaS HRIS & Outsourcing di Indonesia (2026)

| Penyedia / Kategori | Biaya Setup Awal | Tarif Bulanan / Personil | Ketersediaan Fitur Khusus Outsourcing BUMD* |
|:--------------------|:----------------:|:------------------------:|:--------------------------------------------|
| **SaaS HRIS Umum Tier-1** *(Mekari Talenta, GreatDay, dll.)* | Rp 5 jt – Rp 25 jt | **Rp 18.000 – Rp 35.000 / org / bln** | ❌ Tidak ada E-SPJ ber-kop, tidak ada Portal Klien OPD, wajib login email/akun per pekerja |
| **Vendor Custom Outsourcing System (B2B Enterprise)** | **Rp 35 jt – Rp 75 jt** | **Rp 12.000 – Rp 20.000 / org / bln** | ⚠️ Umumnya butuh customisasi tambahan berbayar |
| **Platform PAU Pedaringan (Penawaran Kita)** | **Rp 25 jt – Rp 30 jt** | **Rp 10.000 / org / bln** | ✅ **100% Lengkap:** Login NIK, Dual-Shift, WA Bot, Antrean Anomali, E-SPJ PDF/DOCX, CMS Bank Jateng, Invoice+BAST, Portal Klien |

---

## 3. 🎯 Kesimpulan Harga Wajar Profesional & Panduan Negosiasi

Berdasarkan triangulasi ketiga metode di atas, berikut **matriks kisaran harga yang benar-benar pantas secara profesional** (adil bagi Perumda PAU Pedaringan sekaligus menjaga profitabilitas, kualitas SLA, dan keberlanjutan tim pengembang):

### 3.1 Model Managed Service / Langganan *(Direkomendasikan untuk Unit Bisnis Rintisan)*

| Posisi Harga | Biaya Setting Awal (*One-Time*) | Biaya Manpower Bulanan | Catatan Strategi Negosiasi |
|:-------------|:-------------------------------:|:----------------------:|:---------------------------|
| **🎯 Harga Pembuka Resmi (*Anchor Price*)** | **Rp 30.000.000,-** | **Rp 10.000 / org / bln** *(min. Rp 1 jt/bln)* | Termasuk paket lengkap + 15 Papan QR Akrilik + Hypercare 30 hari + Rebranding penuh |
| **✅ Harga Deal Ideal (*Target Price*)** | **Rp 25.000.000 – Rp 27.500.000,-** | **Rp 9.000 – Rp 10.000 / org / bln** | Ruang negosiasi paling sehat; bisa melepas papan QR fisik atau memberi bonus training tambahan |
| **🛡️ Batas Bawah Profesional (*Walk-Away Floor*)** | **Rp 20.000.000,-** | **Rp 7.500 / org / bln** | Hanya diberikan jika ada **komitmen kontrak minimal 1 tahun** atau volume jaminan **≥ 300 personil aktif** |

### 3.2 Alternatif Model Beli Putus / Lisensi Permanen *(Jika Ditanyakan oleh Direksi)*
Apabila di kemudian hari Perumda PAU Pedaringan menginginkan kepemilikan sistem secara putus (*White-Label Perpetual License* / migrasi ke akun GCP milik Pedaringan sendiri):
- **Harga Wajar Lisensi Putus + Source Code + Serah Terima Penuh:** **Rp 175.000.000 – Rp 240.000.000,-** *(setara 75%–85% dari biaya bangun dari nol, namun langsung jadi dalam 7 hari tanpa risiko gagal proyek)*.
- **Kontrak Maintenance & SLA Opsional (Tahun ke-2 dst.):** **Rp 2.500.000 – Rp 4.000.000 / bulan** *(15%–20%/tahun dari nilai lisensi, belum termasuk tagihan langsung Google Cloud/Firebase milik Pedaringan)*.

---

## 4. 💡 Argumen Kunci Saat Negosiasi dengan Direksi PAU Pedaringan

1. **Bandingkan dengan Gaji 1 Staf Admin:** *"Biaya bulanan sistem untuk 300 pekerja (Rp 3 juta/bulan) bahkan lebih murah dari menggaji 1 orang staf admin, padahal sistem menggantikan pekerjaan 4 orang operator sekaligus 24 jam nonstop."*
2. **Biaya Rp 10.000/Orang Bisa Di-Pass-Through ke Klien:** *"Dalam RAB penawaran outsourcing Pedaringan ke OPD atau swasta, komponen sistem cukup dimasukkan Rp 10.000/personil/bulan (hanya 0,4% dari upah) di dalam komponen Management Fee — artinya unit bisnis Pedaringan menikmati sistem canggih dengan beban bersih mendekati Rp 0."*
3. **Nilai Aset Sistem > Rp 210 Juta, Bisa Dipakai Hanya dengan Setup Rp 25–30 Juta:** *"Untuk membangun 4 portal, 29.000+ baris kode, Autopilot WA Bot, CMS Bank Jateng, dan Portal Klien dari nol butuh Rp 210–280 juta dan waktu 6 bulan. Di sini Pedaringan cukup keluar Rp 25–30 juta dan minggu depan sudah bisa dipakai pitching ke klien pertama."*
4. **Diskon Berbasis Komitmen, Bukan Potong Harga Cuma-Cuma:** Jika klien menawar setup ke Rp 25 juta atau bulanan di bawah Rp 10.000, tukar dengan nilai tambah timbal balik (*trade-off*): misalnya pembayaran termin tahunan (diskon 10%), komitmen volume >300 personil, atau tanpa pengadaan papan QR fisik.
