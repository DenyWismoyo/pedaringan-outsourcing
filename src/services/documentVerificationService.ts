// LOKASI FILE: src/services/documentVerificationService.ts
import { doc, getDoc, serverTimestamp, setDoc, Timestamp } from "firebase/firestore";
import QRCode from "qrcode";
import { auth, db } from "@/lib/firebase";

const VERIFICATION_COLLECTION = "document_verifications";
const BASE_VERIFY_URL = "https://pedaringan-outsourcing.web.app/verify";

export type VerifiableDocType = "INVOICE_BAST" | "ESPJ_REPORT" | "PAYROLL_RECAP";

export interface DynamicVerificationRecord {
  docId: string;
  docType: VerifiableDocType;
  letterNumber: string;
  title: string;
  spkId: string;
  spkName: string;
  clientName: string;
  periodLabel: string;
  workerCount: number;
  totalAmount: number;
  companyName: string;
  issuedBy: string;
  issuedAt: Date;
}

function generateShortCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 4; i++) {
    out += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return out;
}

export const documentVerificationService = {
  registerVerificationDoc: async (params: {
    docType: VerifiableDocType;
    letterNumber: string;
    title: string;
    spkId: string;
    spkName: string;
    clientName: string;
    periodLabel: string;
    year: number;
    monthZeroBased: number;
    workerCount: number;
    totalAmount: number;
    companyName: string;
  }): Promise<{ docId: string; verifyUrl: string; qrDataUrl: string }> => {
    const prefix = params.docType === "INVOICE_BAST" ? "PDR-INV" : "PDR-ESPJ";
    const ym = `${params.year}${String(params.monthZeroBased + 1).padStart(2, "0")}`;
    const docId = `${prefix}-${ym}-${generateShortCode()}`;
    const verifyUrl = `${BASE_VERIFY_URL}?doc=${docId}`;
    const issuedBy = auth.currentUser?.email || "admin@pedaringan.com";

    try {
      await setDoc(doc(db, VERIFICATION_COLLECTION, docId), {
        docId,
        docType: params.docType,
        letterNumber: params.letterNumber,
        title: params.title,
        spkId: params.spkId,
        spkName: params.spkName,
        clientName: params.clientName,
        periodLabel: params.periodLabel,
        workerCount: params.workerCount,
        totalAmount: Math.round(params.totalAmount),
        companyName: params.companyName,
        issuedBy,
        issuedAt: serverTimestamp(),
      });
    } catch (err) {
      console.warn("Gagal mendaftarkan dokumen verifikasi ke Firestore:", err);
    }

    const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
      errorCorrectionLevel: "M",
      margin: 1,
      width: 180,
      color: { dark: "#0c5437", light: "#ffffff" },
    });

    return { docId, verifyUrl, qrDataUrl };
  },

  getVerificationDoc: async (docId: string): Promise<DynamicVerificationRecord | null> => {
    if (!docId) return null;
    try {
      const snap = await getDoc(doc(db, VERIFICATION_COLLECTION, docId.trim().toUpperCase()));
      if (!snap.exists()) return null;
      const d = snap.data();
      return {
        docId: d.docId || snap.id,
        docType: (d.docType as VerifiableDocType) || "INVOICE_BAST",
        letterNumber: d.letterNumber || "-",
        title: d.title || "Dokumen Resmi Perumda PAU Pedaringan",
        spkId: d.spkId || "",
        spkName: d.spkName || "-",
        clientName: d.clientName || "-",
        periodLabel: d.periodLabel || "-",
        workerCount: Number(d.workerCount) || 0,
        totalAmount: Number(d.totalAmount) || 0,
        companyName: d.companyName || "Perumda PAU Pedaringan Kota Surakarta",
        issuedBy: d.issuedBy || "admin@pedaringan.com",
        issuedAt: d.issuedAt instanceof Timestamp ? d.issuedAt.toDate() : new Date(),
      };
    } catch (err) {
      console.warn("Gagal membaca verifikasi dokumen:", err);
      return null;
    }
  },
};
