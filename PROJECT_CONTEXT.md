# **Project Architecture Context**

App Name: Construction/Manpower Management System  
Tech Stack: Next.js (App Router), TypeScript, Tailwind CSS, Firebase (Firestore/Auth).  
UI Library: shadcn/ui (Radix UI \+ Tailwind).

## **1\. Core Data Models (Single Source of Truth)**

Refer to src/types/\*.ts for exact fields.

* **Worker (types/worker.ts):** Data tukang/kuli. Fields: isActive, dailyRate, role, skills.  
* **SPK (types/spk.ts):** Surat Perintah Kerja (Proyek).  
  * **Relasi:** Memiliki sub-collection atau array manpower (pekerja yang ditugaskan).  
  * **Status:** DRAFT \-\> IN\_PROGRESS \-\> COMPLETED \-\> CANCELLED.  
* **Attendance (types/attendance.ts):** Absensi harian.  
  * **Logika:** Worker absen berdasarkan lokasi proyek (SPK) atau koordinat GPS.  
* **Payroll (types/payroll.ts):** Penggajian.  
  * **Rumus:** (Hadir \* Rate) \+ Lembur \- Kasbon.  
* **Inventory (types/inventory.ts):** Material proyek.  
* **Applicant (types/applicant.ts):** Modul rekrutmen pekerja baru.  
* **CompanyDocument (types/company-document.ts):** Dokumen legal perusahaan & stats.  
* **ESPJ (types/espj folder):** Elektronik Surat Pertanggungjawaban (Laporan pengeluaran).

## **2\. Service Layer Pattern (src/services/)**

Logic layer interacting with Firebase Firestore/Storage.  
RULE: UI Components MUST NOT call these services directly. Use Custom Hooks (src/hooks/).

* workerService: CRUD Worker, Bulk Import, Photo Upload.  
* spkService: SPK Lifecycle, Manpower assignment, Budgeting.  
* attendanceService: Check-in/out logic, Geofencing, Approval system.  
* payrollService: Salary generation, Slip printing.  
* inventoryService: Stock movement (In/Out), Opname.  
* settingsService: App configuration (Position rates, Profile).

## **3\. Directory Structure Map**

* src/app/(dashboard)/: Protected Admin Routes.  
  * /workers: Manajemen pekerja.  
  * /spk: Manajemen proyek/SPK.  
  * /attendance: Monitoring absensi real-time & approval.  
  * /payroll: Penggajian.  
  * /inventory: Gudang.  
  * /recruitment: Pelamar kerja.  
  * /legal-documents: Arsip dokumen.  
  * /espj: Laporan keuangan lapangan.  
* src/app/presensi/: **Mode Kiosk/Mobile**. Interface khusus untuk pekerja melakukan absensi (Minim fitur admin).  
* src/components/\[feature\]: UI Components grouped by feature domain.  
  * components/spk: Overview, Manpower, Docs, Profitability tabs.  
  * components/ui: Generic UI (Button, Input, Card, Dialog).

## **4\. Key Business Logic Flow**

1. **SPK Creation:** Admin membuat SPK \-\> Assign Worker \-\> Status IN\_PROGRESS.  
2. **Attendance Cycle:**  
   * Worker login via NIK/QR di app/presensi.  
   * System checks: Apakah Worker terdaftar di SPK aktif? \-\> Validasi Geolocation \-\> Check In.  
3. **Payroll Cycle:**  
   * End of month/week \-\> Admin generate Payroll \-\> System pulls Attendance data \-\> Calculate Total \-\> Print Slip.  
4. **ESPJ Flow:**  
   * Lapangan input pengeluaran \-\> Admin approve \-\> Adjustment saldo.

## **5\. Rules for AI Development (IMPORTANT)**

1. **Strict Typing:** Always import types from src/types/. Avoid any.  
2. **Facade Pattern:** UI Components (tsx) should only retrieve data/functions from Custom Hooks (useSPK, useWorkers, etc).  
3. **Service Isolation:** If logic involves Firestore doc or collection, put it in src/services/, then expose via Hook.  
4. **Component Modularity:** If a component exceeds 200 lines, break it down into smaller sub-components in the same folder.