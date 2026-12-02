// LOKASI FILE: src/services/auditTrailService.ts
import {
  addDoc,
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
} from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { AdminRole, AuditLogEntry, AuditModule } from "@/types/rbac";
import { format } from "date-fns";

const AUDIT_COLLECTION = "audit_logs";

export const auditTrailService = {
  record: async (params: {
    module: AuditModule;
    action: string;
    summary: string;
    targetId?: string;
    actorRole?: AdminRole;
    metadata?: Record<string, any>;
  }): Promise<void> => {
    try {
      const actorEmail = auth.currentUser?.email || "system@pedaringan.com";
      await addDoc(collection(db, AUDIT_COLLECTION), {
        actorEmail,
        actorRole: params.actorRole || "super_admin",
        module: params.module,
        action: params.action,
        targetId: params.targetId || null,
        summary: params.summary,
        metadata: params.metadata || null,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      // Audit logging tidak boleh mengganggu proses operasional utama
      console.warn("Gagal mencatat audit trail:", err);
    }
  },

  getRecentLogs: async (maxItems = 80): Promise<AuditLogEntry[]> => {
    const q = query(
      collection(db, AUDIT_COLLECTION),
      orderBy("createdAt", "desc"),
      limit(maxItems)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        actorEmail: data.actorEmail || "-",
        actorRole: (data.actorRole as AdminRole) || "super_admin",
        module: (data.module as AuditModule) || "settings",
        action: data.action || "-",
        targetId: data.targetId || undefined,
        summary: data.summary || "-",
        metadata: data.metadata || undefined,
        createdAt: data.createdAt instanceof Timestamp ? data.createdAt.toDate() : new Date(),
      };
    });
  },

  exportCsv: (logs: AuditLogEntry[]): void => {
    const header = ["Waktu (WIB)", "Aktor (Email)", "Peran", "Modul", "Aksi", "Target ID", "Ringkasan Perubahan"];
    const escape = (v: string) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = logs.map((l) => [
      format(l.createdAt, "yyyy-MM-dd HH:mm:ss"),
      l.actorEmail,
      l.actorRole,
      l.module,
      l.action,
      l.targetId || "-",
      l.summary,
    ]);
    const csv = [header, ...rows].map((r) => r.map(escape).join(",")).join("\r\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Audit_Trail_SPI_Pedaringan_${format(new Date(), "yyyyMMdd_HHmm")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  },
};
