// LOKASI FILE: src/types/attendance.ts

// Tipe yang sudah ada (JANGAN DIHAPUS)
export type AttendanceStatus = "present" | "sick" | "permission" | "alpha";
export type ApprovalStatus = "pending" | "approved" | "rejected";

export interface AttendanceLog {
  // --- FIELD UTAMA (EXISTING) ---
  id: string;
  workerId: string;
  workerName: string; 
  spkId: string;
  spkTitle: string; 
  date: Date; // Timestamp di Firebase (biasanya dikonversi ke Date di service)
  dinasName?: string; // Opsional: Kadang diperlukan untuk laporan
  workerUnit?: string; // Unit saat check-in
  
  // --- WAKTU PRESENSI ---
  checkInTime: Date; // Timestamp
  checkOutTime?: Date; // Timestamp
  shift2CheckInTime?: Date;
  shift2CheckOutTime?: Date;
  shift2ActivityLog?: string;
  shift2CheckInPhotoUrl?: string;
  shift2ActivityPhotoUrl?: string;
  shift2CheckOutPhotoUrl?: string;
  
  // --- KETERLAMBATAN ---
  isLate?: boolean;       // Status terlambat (Sesi 1 / shift reguler)
  lateMinutes?: number;   // Durasi terlambat dalam menit (Sesi 1 / shift reguler)
  shift2IsLate?: boolean;     // Status terlambat Sesi 2 (dual shift)
  shift2LateMinutes?: number; // Durasi terlambat Sesi 2 dalam menit

  // Snapshot jadwal acuan saat check-in (audit & rekalkulasi)
  scheduledCheckIn?: string;        // Jam masuk Sesi 1 yang dipakai, "HH:mm"
  shift2ScheduledCheckIn?: string;  // Jam masuk Sesi 2 yang dipakai, "HH:mm"
  lateToleranceUsed?: number;       // Toleransi (menit) yang dipakai

  // --- LAPORAN & AKTIVITAS ---
  activityLog?: string; 
  status: AttendanceStatus;
  
  // --- BUKTI VISUAL (3-POINT VALIDATION) ---
  checkInPhotoUrl?: string;   
  activityPhotoUrl?: string;  
  checkOutPhotoUrl?: string;  
  
  // Field Legacy (Jaga-jaga untuk data lama)
  photoUrl?: string; 
  
  // --- VALIDASI & APPROVAL ---
  isValid?: boolean; 
  approvalStatus?: ApprovalStatus; 
  rejectionReason?: string;
  reviewedBy?: string; // Admin yang memvalidasi

  // --- LOKASI & METADATA ---
  coordinate?: {
    lat: number;
    lng: number;
  };
  distanceFromSite?: number; // Jarak aktual user ke titik target (meter)
  shift2Coordinate?: {
    lat: number;
    lng: number;
  };
  shift2DistanceFromSite?: number;
  shift2ValidationMethod?: 
    | "UNIT_SPECIFIC" 
    | "SPK_DEFAULT" 
    | "MANUAL" 
    | "GPS_TOLERANT" 
    | "QR_SCAN"
    | "GPS_VALID" 
    | "GPS_FAR_BYPASS" 
    | "GPS_ERROR_BYPASS";
  shift2TargetLocationName?: string;
  shift2ScannedUnitId?: string;
  
  // --- VALIDASI METODE (DIPERLUAS) ---
  // Kita tambahkan tipe baru (GPS_VALID, GPS_FAR_BYPASS, dll) ke union type yang sudah ada
  validationMethod?: 
    | "UNIT_SPECIFIC" 
    | "SPK_DEFAULT" 
    | "MANUAL" 
    | "GPS_TOLERANT" 
    | "QR_SCAN"
    // Tipe Baru untuk Audit Gaptek/Error
    | "GPS_VALID" 
    | "GPS_FAR_BYPASS" 
    | "GPS_ERROR_BYPASS";

  // --- Validasi & Audit (BARU) ---
  // Field tambahan untuk menampung data nama lokasi target dan unit ID hasil scan
  targetLocationName?: string;
  scannedUnitId?: string;

  // --- Manual Entry / Revisi (BARU) ---
  // Field untuk menandai data hasil input manual/revisi admin
  isManualEntry?: boolean;
  revisedBy?: string;     // Nama admin yang merevisi (bisa beda dengan reviewedBy)
  revisionNote?: string;  // Catatan kenapa direvisi

  // --- Autopilot & Exception Queue (FASE 1) ---
  autoClosed?: boolean;
  autoClosedAt?: Date;
  anomalyFlags?: string[];
  reviewStatus?: "pending" | "resolved" | "marked_alpha";
  reviewNote?: string;

  // --- Anti-Fraud GPS & Offline Sync ---
  gpsAccuracy?: number;
  gpsSource?: string;
  isSuspiciousLocation?: boolean;
  suspiciousReason?: string;
  isOfflineSync?: boolean;
  offlineCapturedAt?: string;
}