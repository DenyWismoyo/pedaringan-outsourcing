# pedaringan-outsourcing

Platform **Sistem Manajemen Outsourcing Autopilot & Presensi Lapangan** khusus untuk **Perumda PAU "Pedaringan" Kota Surakarta**.

## Akses Live (Firebase Hosting — `dashboardpocket`)
- **Portal Admin (Dashboard):** https://pedaringan-outsourcing.web.app/login
- **Aplikasi Presensi Pekerja (PWA — Login NIK):** https://pedaringan-outsourcing.web.app/presensi/login
- **Portal Klien Mandiri (OPD / Swasta):** https://pedaringan-outsourcing.web.app/client
- **Surat Penawaran Resmi (PT SOSO CREATIVE HUB — Rp 40 jt & 10rb/org):** [public/SURAT_PENAWARAN_RESMI_SOSO_CREATIVE_HUB_PEDARINGAN.md](public/SURAT_PENAWARAN_RESMI_SOSO_CREATIVE_HUB_PEDARINGAN.md) | [Versi PDF](public/SURAT_PENAWARAN_RESMI_SOSO_CREATIVE_HUB_PEDARINGAN.pdf)
- **Dokumen Penawaran Komersial (Paket Lengkap):** [public/PENAWARAN_SISTEM_OUTSOURCING_PEDARINGAN.md](public/PENAWARAN_SISTEM_OUTSOURCING_PEDARINGAN.md)
- **Kajian Valuasi Arsitektur & Estimasi Harga Wajar:** [public/VALUASI_ARSITEKTUR_DAN_ESTIMASI_HARGA_WAJAR.md](public/VALUASI_ARSITEKTUR_DAN_ESTIMASI_HARGA_WAJAR.md)

## Fitur Utama
- **Presensi Pekerja Ramah Pengguna:** Login cepat cukup input NIK, validasi GPS Geofencing / QR, foto 3-titik, dukung dual-shift & shift malam lintas hari, serta slip gaji digital.
- **Autopilot Operasional (Fase 1):** Pengaturan WA Bot Gateway (Fonnte/Wablas/Custom), Cloud Functions pengingat & eskalasi otomatis, Auto-Close sesi lupa checkout, dan Antrean Anomali (*Exception Queue*) 1-klik.
- **Zero-Touch E-SPJ & Portal Klien (Fase 3):** Export Bulk Transfer CMS Bank Jateng (.xlsx), BRI (.csv), dan Mandiri (.csv), Generator Paket Invoice + BAST PDF, Broadcast Slip Gaji via WA, serta Portal Klien Mandiri (`/client`) dengan persetujuan BAST digital & tiket layanan.

## Pengembangan Lokal
```bash
npm install
npm run dev
```

## Deploy Produksi
```bash
npm run build
npx -y firebase-tools@latest deploy --only hosting:pedaringan-outsourcing
npx -y firebase-tools@latest deploy --only firestore
npx -y firebase-tools@latest deploy --only functions:pedaringan
```
