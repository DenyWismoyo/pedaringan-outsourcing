# 🎨 Kaidah Desain Sistem UI/UX Portal Admin (SENAPATI OC)

Dokumen ini berisi standar baku arsitektur antarmuka pengguna (UI/UX) untuk portal admin SENAPATI OC, memastikan estetika modern, profesional, konsisten, serta responsif di ponsel (mobile) dan desktop.

---

## 1. Sentralisasi CSS Classes Reusable (DRY UI Architecture)
Pola UI berulang **wajib** menggunakan utility class terstandar yang didefinisikan di `src/app/globals.css`:

### A. Kontainer & Kartu (Cards)
- `.admin-card`: Kartu dengan rounded-2xl, background putih, border halus, dan soft ambient shadow.
- `.admin-card-glass`: Kartu dengan efek glassmorphism semi-transparan dan backdrop-blur.
- `.admin-card-interactive`: Kartu dengan micro-interaction hover (shadow elevasi dan transisi halus).
- `.admin-stat-card`: Kartu metrik KPI statistik dengan angka besar (`tabular-nums`) dan label subteks.

### B. Header Halaman (Page Headers)
- `.admin-page-header`: Kontainer flex responsif (kolom di HP, baris di desktop) dengan padding vertikal dan pemisah border bawah yang halus.
- `.admin-page-title`: Tipografi judul utama (`text-2xl font-bold tracking-tight text-slate-800`).
- `.admin-page-subtitle`: Subjudul penjelasan fungsi halaman (`text-xs sm:text-sm text-slate-500 font-normal`).
- `.admin-section-title`: Judul sub-bagian kartu atau widget metrik.

### C. Filter & Kontrol Pencarian
- `.admin-filter-bar`: Kontainer filter seragam dengan border slate halus, padding adaptif, dan shadow lembut.
- `.admin-search-box`: Input field pencarian ber-rounded-xl dengan fokus ring indigo yang elegan.

### D. Tabel Data Enterprise (Bukan Rounded Berlebihan)
- **Radius Presisi**: Gunakan `.admin-table-container` dengan radius halus `rounded-lg` (8px / `0.5rem`) atau `.admin-table-container-sharp` (0px) untuk spreadsheet ledger. **Dilarang memakai `rounded-2xl` atau `rounded-3xl` pada tabel data**, karena sudut bulat ekstrem mengurangi ketegasan profesional dan memotong area data di pojok.
- **Header Kontras Tegas**: Header tabel (`thead`) wajib memiliki latar kontras (`bg-slate-100` / `#f1f5f9`), teks uppercase `text-[11px] font-bold tracking-wider text-slate-700`, dan batas bawah tegas `border-b-2 border-slate-300`.
- **Zebra Striping Halus**: Gunakan kelas `.admin-table-zebra` pada tabel data numerik/lebar (E-SPJ, Absensi, Log) agar baris genap memiliki latar `bg-slate-50` lembut sehingga mata pengguna tidak melompat baris saat membaca baris panjang.
- **Responsivitas & Sticky Identity**: Wajib menyertakan pembungkus `<div className="overflow-x-auto scrollbar-none">`. Kolom identitas (Nama/NIK) wajib memakai `.admin-table-sticky-col` agar tetap terkunci di sisi kiri saat digeser horizontal di ponsel.

### E. Status Pills (Badges Terstandar)
- `.status-pill-present`: Hadir / Aktif (pastel emerald)
- `.status-pill-late`: Terlambat / Berakhir / Peringatan (pastel amber)
- `.status-pill-permission`: Izin (pastel blue)
- `.status-pill-sick`: Sakit (pastel rose)
- `.status-pill-alpha`: Belum Absen / Non-Aktif / Arsip (pastel slate)

---

## 2. Standar Ergonomi Sentuhan Layar Ponsel (Mobile Touch-Target)
- Tombol aksi utama pada tampilan ponsel harus memiliki area sentuh minimum 42px (`.btn-touch` atau `h-10 px-4`).
- Tombol aksi ikonik (`Button size="icon"`) pada kartu mobile minimal `h-8 w-8` atau `h-9 w-9` dengan padding sentuh yang nyaman.
- Hindari tombol teks polos tanpa latar belakang/border di mobile jika posisinya berdekatan dengan elemen klik lainnya.

---

## 3. Navigasi Tab Horizontal Mulus di Mobile (No-Wrap)
- Tab menu dengan jumlah pilihan $\ge 3$ dilarang menggunakan grid tetap yang kaku (`grid-cols-4` dsb) di layar HP sempit.
- Gunakan kontainer swipe horizontal `.admin-tabs-scrollable` dipadukan dengan `.admin-tab-trigger`.
- Menyediakan indikator scroll atau padding tepi kanan agar pengguna mengetahui tab dapat digeser.

---

## 4. Performa Render & Data Saver
- Komponen visual berat (misal: thumbnail foto live presensi) wajib mendukung opsi toggle hemat bandwidth (`dataSaverMode`).
- Foto profil pekerja default menggunakan avatar terkompresi / inisial, dengan foto resolusi penuh hanya dimuat on-demand melalui thumbnail modal/lightbox (`AttendanceImage`).

---

## 5. Standar Pencegahan Horizontal Overflow (Zero-Leak Viewport)
- **Aturan Flexbox `min-w-0`**: Pada CSS Flexbox, elemen flex item (`.flex-1`, `.flex-col`, dll) memiliki default `min-width: auto`. Flex container penampung konten dinamis **wajib** diberi `min-w-0 w-full max-w-full overflow-x-hidden`. Tanpa `min-w-0`, tabel atau konten lebar akan memaksa seluruh flex container melebar melampaui layar.
- **Kaidah Resolusi Laptop Kantor (1366x768)**:
  - Layar 1366px dengan sidebar tetap (256px) hanya menyisakan area konten **~1110px**.
  - Breakpoint Tailwind `xl:` (1280px) **tidak aktif** di laptop 1366px jika sidebar terbuka.
  - Dilarang mengandalkan `xl:flex-row` untuk membuat baris filter horizontal tanpa fallback `flex-wrap` atau breakpoint `lg:`. Selalu gunakan `flex-wrap` pada baris kontrol dan filter.
- **Isolasi Scroll Tabel**: Scroll horizontal hanya boleh terjadi di dalam kontainer tabel itu sendiri (`.admin-table-container > div.overflow-x-auto`), dilarang keras meluber ke tingkat viewport halaman (`body` / `<main>`).
- **Global Viewport Guard**: Tag `html` dan `body` di `globals.css` wajib dikunci dengan `max-width: 100vw; overflow-x: hidden; position: relative;`.
