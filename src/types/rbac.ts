// LOKASI FILE: src/types/rbac.ts

export type AdminRole = "super_admin" | "koordinator" | "keuangan" | "direksi_spi";

export interface RolePermissions {
  label: string;
  description: string;
  canManageSettings: boolean;
  canManageRbac: boolean;
  canEditAttendance: boolean;
  canEditPayroll: boolean;
  canExportFinance: boolean;
  canEditSpkWorkers: boolean;
  isReadOnly: boolean;
}

export const ROLE_PERMISSIONS: Record<AdminRole, RolePermissions> = {
  super_admin: {
    label: "Super Admin / Kepala Unit",
    description: "Akses penuh seluruh modul, konfigurasi Autopilot WA Bot, dan manajemen hak akses.",
    canManageSettings: true,
    canManageRbac: true,
    canEditAttendance: true,
    canEditPayroll: true,
    canExportFinance: true,
    canEditSpkWorkers: true,
    isReadOnly: false,
  },
  koordinator: {
    label: "Koordinator Lapangan / Danru",
    description: "Monitoring presensi, penyelesaian Antrean Anomali, patroli lapangan, & data personil unit.",
    canManageSettings: false,
    canManageRbac: false,
    canEditAttendance: true,
    canEditPayroll: false,
    canExportFinance: false,
    canEditSpkWorkers: true,
    isReadOnly: false,
  },
  keuangan: {
    label: "Keuangan & Payroll",
    description: "Kalkulasi E-SPJ, ekspor CMS Bank Jateng/BRI/Mandiri, penerbitan Invoice+BAST, & slip gaji.",
    canManageSettings: false,
    canManageRbac: false,
    canEditAttendance: false,
    canEditPayroll: true,
    canExportFinance: true,
    canEditSpkWorkers: false,
    isReadOnly: false,
  },
  direksi_spi: {
    label: "Direksi / Auditor SPI (Read-Only)",
    description: "Pemantauan Executive Dashboard, laporan E-SPJ, & pemeriksaan jejak Audit Trail tanpa hak ubah/hapus.",
    canManageSettings: false,
    canManageRbac: false,
    canEditAttendance: false,
    canEditPayroll: false,
    canExportFinance: true,
    canEditSpkWorkers: false,
    isReadOnly: true,
  },
};

export interface AdminUserProfile {
  id: string; // normalized email
  email: string;
  displayName: string;
  role: AdminRole;
  active: boolean;
  updatedAt?: Date;
}

export type AuditModule =
  | "attendance"
  | "espj_payroll"
  | "spk"
  | "workers"
  | "settings"
  | "rbac"
  | "document_verify";

export interface AuditLogEntry {
  id: string;
  actorEmail: string;
  actorRole: AdminRole;
  module: AuditModule;
  action: string;
  targetId?: string;
  summary: string;
  metadata?: Record<string, any>;
  createdAt: Date;
}
