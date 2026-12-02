// LOKASI FILE: src/services/automationService.ts
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  Timestamp,
} from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { AutomationConfig, AutomationLog, AutomationLogType } from "@/types/automation";

const CONFIG_DOC_REF = () => doc(db, "settings", "automation_config");
const LOGS_COLLECTION = "automation_logs";

// URL Cloud Functions v2 (asia-southeast2, project dashboardpocket)
const WA_FUNCTION_URL =
  process.env.NEXT_PUBLIC_PEDARINGAN_WA_FUNCTION_URL ||
  "https://asia-southeast2-dashboardpocket.cloudfunctions.net/pedaringanSendWhatsApp";

export const DEFAULT_AUTOMATION_CONFIG: AutomationConfig = {
  enabled: false,
  waProvider: "fonnte",
  waApiUrl: "https://api.fonnte.com/send",
  waApiToken: "",
  coordinatorPhones: [],
  executivePhones: [],
  checkInReminderTime: "07:30",
  escalationDelayMinutes: 30,
  checkoutReminderTime: "16:30",
  autoCloseAfterHours: 16,
  portalUrl: "https://pedaringan-outsourcing.web.app/presensi",
};

export interface WhatsAppRecipient {
  phone: string;
  message: string;
  targetName?: string;
  workerId?: string;
  spkId?: string;
  type?: AutomationLogType;
}

export const automationService = {
  getConfig: async (): Promise<AutomationConfig> => {
    try {
      const snap = await getDoc(CONFIG_DOC_REF());
      if (!snap.exists()) {
        return { ...DEFAULT_AUTOMATION_CONFIG };
      }
      const data = snap.data();
      return {
        ...DEFAULT_AUTOMATION_CONFIG,
        ...data,
        coordinatorPhones: Array.isArray(data.coordinatorPhones) ? data.coordinatorPhones : [],
        executivePhones: Array.isArray(data.executivePhones) ? data.executivePhones : [],
        updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate() : undefined,
      };
    } catch (error) {
      console.error("Error loading automation config:", error);
      return { ...DEFAULT_AUTOMATION_CONFIG };
    }
  },

  saveConfig: async (config: Partial<AutomationConfig>): Promise<void> => {
    await setDoc(
      CONFIG_DOC_REF(),
      {
        ...config,
        updatedAt: Timestamp.now(),
      },
      { merge: true }
    );
  },

  getRecentLogs: async (maxItems: number = 30): Promise<AutomationLog[]> => {
    try {
      const q = query(
        collection(db, LOGS_COLLECTION),
        orderBy("createdAt", "desc"),
        limit(maxItems)
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          dateKey: data.dateKey || "",
          type: data.type || "manual_reminder",
          targetPhone: data.targetPhone || "-",
          targetName: data.targetName || "-",
          workerId: data.workerId,
          spkId: data.spkId,
          status: data.status || "sent",
          messagePreview: data.messagePreview || "",
          error: data.error,
          createdAt: data.createdAt?.toDate ? data.createdAt.toDate() : new Date(),
        } as AutomationLog;
      });
    } catch (error) {
      console.error("Error fetching automation logs:", error);
      return [];
    }
  },

  sendWhatsAppBatch: async (
    recipients: WhatsAppRecipient[]
  ): Promise<{ sent: number; failed: number; errors: string[] }> => {
    const user = auth.currentUser;
    if (!user) throw new Error("Anda harus login sebagai Admin.");

    const idToken = await user.getIdToken();
    const res = await fetch(WA_FUNCTION_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ recipients }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Gagal mengirim WhatsApp (HTTP ${res.status})`);
    }
    return {
      sent: data.sent || 0,
      failed: data.failed || 0,
      errors: Array.isArray(data.errors) ? data.errors : [],
    };
  },

  formatWaMeUrl: (phone: string, message: string): string => {
    let cleaned = (phone || "").replace(/\D/g, "");
    if (cleaned.startsWith("0")) cleaned = "62" + cleaned.substring(1);
    return `https://wa.me/${cleaned}?text=${encodeURIComponent(message)}`;
  },
};
