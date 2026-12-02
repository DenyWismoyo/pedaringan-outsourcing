// LOKASI FILE: src/types/automation.ts

export type WhatsAppProvider = "fonnte" | "wablas" | "custom";

export interface AutomationConfig {
  enabled: boolean;
  waProvider: WhatsAppProvider;
  waApiUrl: string;
  waApiToken: string;
  coordinatorPhones: string[]; // Nomor WA Danru / Koordinator Lapangan (eskalasi)
  executivePhones: string[];   // Nomor WA Direksi / Manajer (digest harian)
  checkInReminderTime: string; // HH:mm (default "07:30")
  escalationDelayMinutes: number; // Menit setelah jadwal masuk sebelum eskalasi (default 30)
  checkoutReminderTime: string;   // HH:mm (default "16:30")
  autoCloseAfterHours: number;    // Jam setelah check-in untuk auto-close lupa checkout (default 16)
  portalUrl: string;
  updatedAt?: Date;
}

export type AutomationLogType =
  | "checkin_reminder"
  | "escalation"
  | "checkout_reminder"
  | "auto_close"
  | "payroll_broadcast"
  | "manual_reminder"
  | "executive_digest"
  | "expiry_reminder"
  | "test";

export interface AutomationLog {
  id: string;
  dateKey: string;
  type: AutomationLogType;
  targetPhone: string;
  targetName: string;
  workerId?: string;
  spkId?: string;
  status: "sent" | "failed" | "skipped";
  messagePreview: string;
  error?: string;
  createdAt: Date;
}

export type AnomalyFlag =
  | "FORGOT_CHECKOUT"
  | "LATE_CHECKIN"
  | "OUT_OF_RADIUS"
  | "MISSING_SELFIE"
  | "MISSING_ACTIVITY"
  | "GPS_BYPASS"
  | "SUSPICIOUS_GPS"
  | "LEAVE_PENDING";

export type AnomalyReviewStatus = "pending" | "resolved" | "marked_alpha";
