// LOKASI FILE: src/services/clientPortalService.ts
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { SPK } from "@/types/spk";
import { Worker } from "@/types/worker";
import { AttendanceLog } from "@/types/attendance";
import { PayrollUnitArchive } from "@/types/payroll-archive";
import { startOfDay } from "date-fns";

export interface ClientBastApproval {
  id: string;
  spkId: string;
  dinasName: string;
  periodMonth: number;
  periodYear: number;
  status: "approved" | "revision_requested";
  approvedByName: string;
  approvedByPosition: string;
  notes?: string;
  approvedAt: Date;
}

export type ClientFeedbackCategory = "rating" | "request_manpower" | "complaint" | "other";

export interface ClientFeedback {
  id: string;
  spkId: string;
  dinasName: string;
  senderName: string;
  category: ClientFeedbackCategory;
  rating?: number;
  message: string;
  status: "open" | "resolved";
  adminReply?: string;
  createdAt: Date;
}

const generateRandomCode = () => {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "PDR-";
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
};

export const clientPortalService = {
  // 1. Admin: Generate & aktifkan kode akses portal untuk SPK
  generateAccessCode: async (spkId: string): Promise<string> => {
    const code = generateRandomCode();
    await updateDoc(doc(db, "spk", spkId), {
      clientAccessCode: code,
      clientPortalEnabled: true,
      updatedAt: Timestamp.now(),
    });
    return code;
  },

  togglePortalEnabled: async (spkId: string, enabled: boolean): Promise<void> => {
    await updateDoc(doc(db, "spk", spkId), {
      clientPortalEnabled: enabled,
      updatedAt: Timestamp.now(),
    });
  },

  // 2. Klien: Verifikasi kode akses SPK
  verifyAccessCode: async (rawCode: string): Promise<SPK | null> => {
    const code = rawCode.trim().toUpperCase();
    if (!code) return null;

    const q = query(collection(db, "spk"), where("clientAccessCode", "==", code));
    const snap = await getDocs(q);
    if (snap.empty) return null;

    const docSnap = snap.docs[0];
    const data = docSnap.data();
    if (data.clientPortalEnabled === false) return null;

    return {
      id: docSnap.id,
      ...data,
      startDate: data.startDate?.toDate ? data.startDate.toDate() : new Date(),
      endDate: data.endDate?.toDate ? data.endDate.toDate() : new Date(),
      createdAt: data.createdAt?.toDate ? data.createdAt.toDate() : new Date(),
      updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate() : new Date(),
    } as SPK;
  },

  // 3. Klien: Ambil ringkasan kehadiran hari ini khusus SPK
  getTodayOverview: async (
    spkId: string
  ): Promise<{ workers: Worker[]; todayLogs: AttendanceLog[] }> => {
    const todayStart = startOfDay(new Date());

    const [wSnap, lSnap] = await Promise.all([
      getDocs(query(collection(db, "workers"), where("currentSpkId", "==", spkId))),
      getDocs(
        query(
          collection(db, "attendance_logs"),
          where("spkId", "==", spkId),
          where("date", ">=", Timestamp.fromDate(todayStart))
        )
      ),
    ]);

    const workers = wSnap.docs
      .map((d) => ({ id: d.id, ...d.data() } as Worker))
      .filter((w) => w.status === "active");

    const todayLogs = lSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ...data,
        date: data.date?.toDate ? data.date.toDate() : new Date(),
        checkInTime: data.checkInTime?.toDate ? data.checkInTime.toDate() : new Date(),
        checkOutTime: data.checkOutTime?.toDate ? data.checkOutTime.toDate() : undefined,
      } as AttendanceLog;
    });

    return { workers, todayLogs };
  },

  // 4. Klien: Ambil arsip E-SPJ untuk SPK & periode
  getArchivesByPeriod: async (
    spkId: string,
    month: number,
    year: number
  ): Promise<PayrollUnitArchive[]> => {
    try {
      const q = query(
        collection(db, "payroll_unit_archives"),
        where("spkId", "==", spkId),
        where("periodMonth", "==", month),
        where("periodYear", "==", year)
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ...data,
          uploadedAt: data.uploadedAt?.toDate ? data.uploadedAt.toDate() : new Date(),
        } as PayrollUnitArchive;
      });
    } catch (error) {
      console.error("Error fetching client archives:", error);
      return [];
    }
  },

  // 5. Persetujuan Digital BAST / Timesheet Bulanan
  getBastApproval: async (
    spkId: string,
    month: number,
    year: number
  ): Promise<ClientBastApproval | null> => {
    const id = `${spkId}_${year}_${month}`;
    const snap = await getDoc(doc(db, "client_bast_approvals", id));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      id: snap.id,
      ...data,
      approvedAt: data.approvedAt?.toDate ? data.approvedAt.toDate() : new Date(),
    } as ClientBastApproval;
  },

  getBastApprovalsBySpk: async (spkId: string): Promise<ClientBastApproval[]> => {
    const q = query(collection(db, "client_bast_approvals"), where("spkId", "==", spkId));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ...data,
          approvedAt: data.approvedAt?.toDate ? data.approvedAt.toDate() : new Date(),
        } as ClientBastApproval;
      })
      .sort((a, b) => b.approvedAt.getTime() - a.approvedAt.getTime());
  },

  submitBastApproval: async (payload: {
    spkId: string;
    dinasName: string;
    periodMonth: number;
    periodYear: number;
    status: "approved" | "revision_requested";
    approvedByName: string;
    approvedByPosition: string;
    notes?: string;
  }): Promise<void> => {
    const id = `${payload.spkId}_${payload.periodYear}_${payload.periodMonth}`;
    await setDoc(doc(db, "client_bast_approvals", id), {
      ...payload,
      approvedAt: Timestamp.now(),
    });
  },

  // 6. Penilaian & Tiket Layanan Klien
  getFeedbacksBySpk: async (spkId: string): Promise<ClientFeedback[]> => {
    const q = query(
      collection(db, "client_feedbacks"),
      where("spkId", "==", spkId),
      orderBy("createdAt", "desc")
    );
    try {
      const snap = await getDocs(q);
      return snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ...data,
          createdAt: data.createdAt?.toDate ? data.createdAt.toDate() : new Date(),
        } as ClientFeedback;
      });
    } catch {
      // Fallback tanpa orderBy jika composite index sedang membangun
      const snap = await getDocs(query(collection(db, "client_feedbacks"), where("spkId", "==", spkId)));
      return snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ...data,
            createdAt: data.createdAt?.toDate ? data.createdAt.toDate() : new Date(),
          } as ClientFeedback;
        })
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    }
  },

  submitFeedback: async (payload: {
    spkId: string;
    dinasName: string;
    senderName: string;
    category: ClientFeedbackCategory;
    rating?: number;
    message: string;
  }): Promise<void> => {
    await addDoc(collection(db, "client_feedbacks"), {
      ...payload,
      status: "open",
      createdAt: Timestamp.now(),
    });
  },

  resolveFeedback: async (feedbackId: string, adminReply: string): Promise<void> => {
    await updateDoc(doc(db, "client_feedbacks", feedbackId), {
      status: "resolved",
      adminReply,
      resolvedAt: Timestamp.now(),
    });
  },
};
