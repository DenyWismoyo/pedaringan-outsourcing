---
name: dual-shift-attendance-lifecycle
description: Panduan arsitektur, state machine lifecycle, dan audit checklist untuk sistem absensi pekerja dengan jadwal dual-shift (2 sesi/hari) dan shift malam lintas hari (cross-day).
---

# Dual-Shift & Cross-Day Attendance Architecture

Panduan ini mendokumentasikan pola standar, lifecycle state machine, dan audit checklist untuk menangani absensi multi-shift dan lintas hari (overnight) pada aplikasi manajemen tenaga kerja.

## 1. State Machine Dokumen Absensi (Lifecycle)

Dokumen absensi satu hari dapat menampung hingga 2 sesi kerja:
- **Sesi 1**: `checkInTime` ➔ `activityLog` & `activityPhotoUrl` ➔ `checkOutTime`
- **Jeda Istirahat (Break Window)**: Sesi 1 selesai (`checkOutTime` ada), Sesi 2 belum masuk (`shift2CheckInTime` null)
- **Sesi 2**: `shift2CheckInTime` ➔ `shift2ActivityLog` & `shift2ActivityPhotoUrl` ➔ `shift2CheckOutTime`
- **Selesai (Completed)**: Kedua sesi telah check-out, dokumen ditutup permanen.

## 2. Aturan Emas Bounding Dokumen Lintas Hari (`isCrossDayActive`)

Jangan pernah menggunakan kondisi negatif tak terbatas seperti `(!shift2CheckInTime)` untuk menahan dokumen terbuka. Selalu gunakan batas waktu (timeout window):

1. **Sesi 1 Berjalan**: Aktif jika `checkInTime` ada dan `!checkOutTime`, maksimal 18 jam sejak check-in.
2. **Jeda Istirahat**: Hanya aktif jika `checkOutTime` ada, `!shift2CheckInTime`, dan durasi jeda `<= 12 jam` (atau belum melewati jendela toleransi masuk Sesi 2).
3. **Sesi 2 Berjalan**: Aktif jika `shift2CheckInTime` ada dan `!shift2CheckOutTime`, maksimal 18 jam sejak check-in Sesi 2.
4. **Selesai**: Jika `shift2CheckOutTime` ada, dokumen HARUS ditutup (`return null`), membuka jalan untuk lembaran hari baru.

## 3. Isolasi State UI Antar Tab Sesi

Saat pekerja beralih tab antara Sesi 1 dan Sesi 2:
- Wajib me-reset state lokal form: `activityText`, `activityPreview`, `checkoutPreview`, `tempActivityPhoto`, `tempCheckoutPhoto`.
- Auto-select tab hanya dievaluasi sekali saat log pertama kali dimuat, bukan menimpa pilihan navigasi user secara agresif.
- Popup pilihan sesi tidak boleh memblokir layar pada setiap render/refresh jika status sesi sudah dapat diinferensi dari log.

## 4. Konversi Data Firestore Timestamp

Setiap fungsi pembacaan data Firestore (`getLogs`, `getAttendanceByWorkerIds`, `getWorkerHistory`, `getWorkerHistoryPaginated`) WAJIB mengonversi field Sesi 2 ke JS `Date`:
- `shift2CheckInTime: (data.shift2CheckInTime as Timestamp)?.toDate()`
- `shift2CheckOutTime: (data.shift2CheckOutTime as Timestamp)?.toDate()`

## 5. Simetri Fitur Admin

Setiap fitur admin yang memanipulasi absensi harus mendukung Sesi 2 secara penuh:
1. **Revisi/Input Manual**: Menyediakan input jam masuk dan pulang Sesi 2.
2. **Kalkulasi Checkout Lintas Hari**: `combineDateAndTime` harus mendeteksi jika jam checkout < jam checkin (misal 22:00 -> 06:00) dan otomatis menambahkan 1 hari kalender.
3. **Detail Log Stream**: Menampilkan rincian jam dan bukti foto 3-titik untuk Sesi 1 dan Sesi 2.
4. **Monitoring Kehadiran**: Memperhitungkan pekerja yang masuk shift malam kemarin sebagai hadir di hari berjalan jika shiftnya masih aktif.

## 6. Anti-Crash & Single-Responsibility Media Pipeline

Pekerja lapangan banyak menggunakan smartphone berspesifikasi rendah (*entry-level/low-end*):
1. **Aturan Satu Kali Kompresi (Single Compression)**: Kompresi foto (`compressImage`) hanya boleh dilakukan SEKALI pada level UI/Form sebelum dikirim.
2. **Pure Service Upload**: Fungsi service storage (misal `uploadActivityPhoto`) WAJIB berupa pure upload function (`file: File | Blob`), DILARANG memanggil fungsi kompresi gambar lagi di dalamnya. Double compression melipatgandakan alokasi canvas/blob di memori dan memicu crash *Out-Of-Memory (OOM)* pada browser HP.

## 7. Resilient Network & Timeout Guard

Koneksi seluler di lokasi proyek sering kali fluktuatif atau putus mendadak:
1. **Wajib Upload Timeout**: Setiap fungsi transfer file ke cloud storage WAJIB dibungkus `Promise.race()` dengan timeout maksimum (30-45 detik).
2. **Graceful Error**: Jika waktu habis, gagalkan proses secara elegan dan berikan pesan kesalahan dalam Bahasa Indonesia yang santun dan solutif.

## 8. Date-Bound Session Persistence

Saat menyimpan preferensi sesi pekerja di browser (`sessionStorage` / `localStorage`):
1. **Validasi Tanggal Kalender**: Selalu pasangkan ID sesi dengan tanggal kalender berjalan (`yyyy-MM-dd`).
2. **Auto-Purge Berganti Hari**: Saat aplikasi dimuat, periksa apakah tanggal tersimpan cocok dengan tanggal hari ini. Jika beda hari, hapus sesi kemarin agar pekerja tidak terkunci di shift yang salah.

## 9. Prinsip UX untuk Pengguna Non-Teknis & Pekerja Senior (50+ Tahun)

1. **Dilarang Silent Return**: Jangan pernah menghentikan aksi klik tombol tanpa respons visual (misal `if (!log) return;`). Selalu tampilkan toast penjelasan jika data masih belum siap.
2. **Pesan Bahasa Indonesia Tanpa Istilah Teknis**: Hindari istilah teknis (seperti `null pointer`, `CORS`, `403 Forbidden`). Gunakan panduan tindakan jelas (contoh: *"Koneksi internet lambat. Coba lagi atau hubungi admin."*).
3. **Pembersihan Resource Hardware**: Listener GPS (`watchPosition`) dan stream kamera wajib di-reset bersih (`watchIdRef.current = null`) saat berpindah layar untuk mencegah baterai boros dan HP panas.
