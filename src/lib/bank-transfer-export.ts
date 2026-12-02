// LOKASI FILE: src/lib/bank-transfer-export.ts
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { PayrollRow } from "@/types/payroll";
import { SPK } from "@/types/spk";
import { CompanyProfile } from "@/services/settingsService";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";

export type BankTransferFormat = "bank_jateng" | "bri" | "mandiri";

const sanitizeAccount = (acc?: string) => String(acc || "").replace(/[^0-9]/g, "");

export interface BankExportSummary {
  totalRows: number;
  validCount: number;
  missingAccountCount: number;
  totalAmount: number;
  fileName: string;
}

export function exportBankBulkTransfer(
  rows: PayrollRow[],
  bankFormat: BankTransferFormat,
  periodLabel: string,
  spkName: string
): BankExportSummary {
  const validRows = rows.filter((r) => sanitizeAccount(r.bankAccount).length >= 5 && r.netSalary > 0);
  const missingAccountCount = rows.length - validRows.length;
  const totalAmount = validRows.reduce((sum, r) => sum + Math.round(r.netSalary), 0);
  const remark = `GAJI PAU PEDARINGAN ${periodLabel.toUpperCase()}`.slice(0, 40);
  const safeSpk = spkName.replace(/[^a-zA-Z0-9]/g, "_").slice(0, 24);
  const safePeriod = periodLabel.replace(/[^a-zA-Z0-9]/g, "_");

  if (bankFormat === "bank_jateng") {
    const sheetData = validRows.map((r, idx) => ({
      NO: idx + 1,
      "NO REKENING": sanitizeAccount(r.bankAccount),
      "NAMA PENERIMA": r.name.toUpperCase(),
      NOMINAL: Math.round(r.netSalary),
      "BERITA TRANSFER": remark,
      "UNIT KERJA": r.unit || "-",
      JABATAN: r.position || "-",
    }));

    const ws = XLSX.utils.json_to_sheet(sheetData);
    ws["!cols"] = [
      { wch: 5 },
      { wch: 20 },
      { wch: 28 },
      { wch: 16 },
      { wch: 36 },
      { wch: 20 },
      { wch: 18 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "CMS_BANK_JATENG");
    const fileName = `Bulk_Transfer_BankJateng_${safeSpk}_${safePeriod}.xlsx`;
    XLSX.writeFile(wb, fileName);
    return { totalRows: rows.length, validCount: validRows.length, missingAccountCount, totalAmount, fileName };
  }

  let csvLines: string[] = [];
  let fileName = "";

  if (bankFormat === "bri") {
    csvLines.push("NO_REKENING,NAMA_PENERIMA,NOMINAL,KETERANGAN");
    validRows.forEach((r) => {
      csvLines.push(
        `"${sanitizeAccount(r.bankAccount)}","${r.name.toUpperCase().replace(/"/g, "")}",${Math.round(
          r.netSalary
        )},"${remark}"`
      );
    });
    fileName = `Bulk_Transfer_BRI_${safeSpk}_${safePeriod}.csv`;
  } else {
    csvLines.push("Account No,Beneficiary Name,Amount,Currency,Remark");
    validRows.forEach((r) => {
      csvLines.push(
        `"${sanitizeAccount(r.bankAccount)}","${r.name.toUpperCase().replace(/"/g, "")}",${Math.round(
          r.netSalary
        )},IDR,"${remark}"`
      );
    });
    fileName = `Bulk_Transfer_Mandiri_${safeSpk}_${safePeriod}.csv`;
  }

  const blob = new Blob([csvLines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return { totalRows: rows.length, validCount: validRows.length, missingAccountCount, totalAmount, fileName };
}

export interface InvoiceBastOptions {
  spk: SPK;
  rows: PayrollRow[];
  periodLabel: string;
  month: number;
  year: number;
  profile: CompanyProfile;
  managementFeePercent: number;
  includePpnOnFee: boolean;
  bankInfo: string;
  invoiceNumber?: string;
  verification?: {
    docId: string;
    qrDataUrl: string;
  };
}

const formatRp = (val: number) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(
    Math.round(val)
  );

export function generateInvoiceBastPDF(opts: InvoiceBastOptions): string {
  const {
    spk,
    rows,
    periodLabel,
    month,
    year,
    profile,
    managementFeePercent,
    includePpnOnFee,
    bankInfo,
    verification,
  } = opts;

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const companyName = (profile.companyName || "PERUMDA PAU PEDARINGAN KOTA SURAKARTA").toUpperCase();
  const companyAddress =
    profile.companyAddress || "Jl. Kentingan No. 1, Jebres, Kota Surakarta, Jawa Tengah 57126";
  const city = profile.city || "Surakarta";
  const todayStr = format(new Date(), "dd MMMM yyyy", { locale: idLocale });
  const invNo =
    opts.invoiceNumber?.trim() ||
    `INV/PAU-OC/${year}/${String(month + 1).padStart(2, "0")}/${(spk.spkNumber || spk.id)
      .replace(/[^a-zA-Z0-9]/g, "")
      .slice(0, 8)
      .toUpperCase()}`;

  // Hitung rincian berdasarkan jabatan
  const byPos = new Map<string, { count: number; gross: number; present: number }>();
  let totalGross = 0;
  let totalPresent = 0;
  rows.forEach((r) => {
    const pos = r.position || "Personil Outsourcing";
    const cur = byPos.get(pos) || { count: 0, gross: 0, present: 0 };
    cur.count += 1;
    cur.gross += r.totalPendapatan || r.salarySource || 0;
    cur.present += r.totalHadir || 0;
    byPos.set(pos, cur);
    totalGross += r.totalPendapatan || r.salarySource || 0;
    totalPresent += r.totalHadir || 0;
  });

  const mgmtFee = Math.round(totalGross * (managementFeePercent / 100));
  const ppn = includePpnOnFee ? Math.round(mgmtFee * 0.11) : 0;
  const grandTotal = totalGross + mgmtFee + ppn;

  // ========================================================
  // HALAMAN 1: INVOICE TAGIHAN JASA OUTSOURCING
  // ========================================================
  doc.setFillColor(18, 122, 80); // #127a50 Emerald Pedaringan
  doc.rect(0, 0, pageWidth, 8, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.setTextColor(12, 84, 55);
  doc.text(companyName, 15, 19);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(80, 80, 80);
  doc.text(companyAddress, 15, 24);
  doc.text("Telp: (0271) 635138  |  Email: ppks@pedaringan.com  |  https://pedaringan.com", 15, 28.5);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(18, 122, 80);
  doc.text("INVOICE", pageWidth - 15, 21, { align: "right" });
  doc.setFontSize(8.5);
  doc.setTextColor(60, 60, 60);
  doc.text(`No: ${invNo}`, pageWidth - 15, 26.5, { align: "right" });

  doc.setDrawColor(18, 122, 80);
  doc.setLineWidth(0.6);
  doc.line(15, 32, pageWidth - 15, 32);

  // Info Klien & Kontrak
  doc.setFontSize(9);
  doc.setTextColor(30, 30, 30);
  doc.setFont("helvetica", "bold");
  doc.text("Ditujukan Kepada:", 15, 40);
  doc.setFont("helvetica", "normal");
  doc.text(spk.dinasName || "-", 15, 45);
  doc.text(`u.p. ${spk.picName || "Pejabat Pembuat Komitmen / Pimpinan"}`, 15, 50);

  doc.setFont("helvetica", "bold");
  doc.text("Detail Kontrak:", 115, 40);
  doc.setFont("helvetica", "normal");
  doc.text(`No. SPK  : ${spk.spkNumber || "-"}`, 115, 45);
  doc.text(`Proyek   : ${(spk.title || "-").slice(0, 40)}`, 115, 50);
  doc.text(`Periode  : ${periodLabel}`, 115, 55);
  doc.text(`Tanggal  : ${todayStr}`, 115, 60);

  const tableRows = Array.from(byPos.entries()).map(([pos, info], idx) => [
    String(idx + 1),
    `Jasa Tenaga Alih Daya — ${pos}`,
    `${info.count} Org`,
    `${info.present} HK`,
    formatRp(info.gross),
  ]);

  autoTable(doc, {
    startY: 67,
    head: [["No", "Uraian Pekerjaan", "Formasi", "Total Kehadiran", "Jumlah (Rp)"]],
    body: tableRows,
    theme: "grid",
    headStyles: { fillColor: [18, 122, 80], textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 9 },
    columnStyles: {
      0: { halign: "center", cellWidth: 12 },
      2: { halign: "center", cellWidth: 24 },
      3: { halign: "center", cellWidth: 30 },
      4: { halign: "right", cellWidth: 42 },
    },
    margin: { left: 15, right: 15 },
  });

  const finalY = (doc as any).lastAutoTable.finalY + 6;
  const summaryRows: [string, string][] = [
    ["Subtotal Biaya Personil (Upah & Tunjangan)", formatRp(totalGross)],
    [`Management Fee (${managementFeePercent}%)`, formatRp(mgmtFee)],
  ];
  if (includePpnOnFee) {
    summaryRows.push(["PPN 11% (atas Management Fee — PMK Jasa Tenaga Kerja)", formatRp(ppn)]);
  }
  summaryRows.push(["TOTAL TAGIHAN", formatRp(grandTotal)]);

  autoTable(doc, {
    startY: finalY,
    body: summaryRows,
    theme: "plain",
    styles: { fontSize: 9.5, cellPadding: 2 },
    columnStyles: {
      0: { halign: "right", fontStyle: "bold" },
      1: { halign: "right", cellWidth: 45, fontStyle: "bold" },
    },
    didParseCell: (data) => {
      if (data.row.index === summaryRows.length - 1) {
        data.cell.styles.fillColor = [236, 253, 245];
        data.cell.styles.textColor = [12, 84, 55];
        data.cell.styles.fontSize = 10.5;
      }
    },
    margin: { left: 60, right: 15 },
  });

  const bankY = (doc as any).lastAutoTable.finalY + 10;
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(15, bankY, pageWidth - 30, 18, 2, 2, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(30, 30, 30);
  doc.text("Pembayaran Mohon Ditransfer Ke Rekening Resmi:", 19, bankY + 6);
  doc.setFont("helvetica", "normal");
  doc.text(bankInfo || "Bank Jateng Cabang Surakarta — a.n. Perumda PAU Pedaringan Kota Surakarta", 19, bankY + 12);

  // Tanda tangan Invoice + QR Verifikasi Elektronik
  const sigY = bankY + 26;
  if (verification?.qrDataUrl) {
    doc.addImage(verification.qrDataUrl, "PNG", 15, sigY - 2, 22, 22);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(12, 84, 55);
    doc.text("VERIFIKASI KEASLIAN DOKUMEN", 40, sigY + 4);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(80, 80, 80);
    doc.text(`ID: ${verification.docId}`, 40, sigY + 8.5);
    doc.text("Scan QR Code untuk memeriksa validitas tagihan", 40, sigY + 12.8);
    doc.text("langsung di sistem resmi Perumda PAU Pedaringan.", 40, sigY + 16.5);
  }
  doc.setTextColor(30, 30, 30);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(`${city}, ${todayStr}`, pageWidth - 65, sigY);
  doc.setFont("helvetica", "bold");
  doc.text("Hormat Kami,", pageWidth - 65, sigY + 5);
  doc.text(profile.companyName || "Perumda PAU Pedaringan Kota Surakarta", pageWidth - 65, sigY + 10);
  doc.text(profile.financeName && profile.financeName !== "-" ? profile.financeName : "Bagian Keuangan / Direktur", pageWidth - 65, sigY + 32);

  // ========================================================
  // HALAMAN 2: BERITA ACARA SERAH TERIMA PEKERJAAN (BAST)
  // ========================================================
  doc.addPage();
  doc.setFillColor(18, 122, 80);
  doc.rect(0, 0, pageWidth, 8, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(12, 84, 55);
  doc.text(companyName, pageWidth / 2, 18, { align: "center" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(80, 80, 80);
  doc.text(companyAddress, pageWidth / 2, 23, { align: "center" });
  doc.setDrawColor(18, 122, 80);
  doc.line(15, 27, pageWidth - 15, 27);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.setTextColor(20, 20, 20);
  doc.text("BERITA ACARA SERAH TERIMA PEKERJAAN (BAST)", pageWidth / 2, 36, { align: "center" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(`Nomor: BAST/${invNo.replace("INV/", "")}`, pageWidth / 2, 41.5, { align: "center" });

  const intro = `Pada hari ini, tanggal ${todayStr}, bertempat di ${city}, kami yang bertanda tangan di bawah ini:`;
  doc.text(intro, 15, 52, { maxWidth: pageWidth - 30 });

  doc.setFont("helvetica", "bold");
  doc.text("1. PIHAK PERTAMA (Penyedia Jasa)", 15, 62);
  doc.setFont("helvetica", "normal");
  doc.text(`    Nama / Instansi : ${profile.directorName && profile.directorName !== "-" ? profile.directorName : "Direktur / Kepala Unit"} — ${profile.companyName}`, 15, 67);
  doc.text(`    Alamat          : ${companyAddress}`, 15, 72);

  doc.setFont("helvetica", "bold");
  doc.text("2. PIHAK KEDUA (Pengguna Jasa / Klien)", 15, 81);
  doc.setFont("helvetica", "normal");
  doc.text(`    Nama / Instansi : ${spk.picName || "Pejabat Pembuat Komitmen"} — ${spk.dinasName}`, 15, 86);
  doc.text(`    Nomor SPK       : ${spk.spkNumber || "-"} (${spk.title || "-"})`, 15, 91);

  const bodyBast =
    `Dengan ini menyatakan bahwa PIHAK PERTAMA telah menyelesaikan dan menyerahkan pelaksanaan pekerjaan Jasa Penyediaan Tenaga Alih Daya (Outsourcing) untuk periode bulan ${periodLabel} dengan rincian sebagai berikut:`;
  doc.text(bodyBast, 15, 102, { maxWidth: pageWidth - 30 });

  autoTable(doc, {
    startY: 114,
    head: [["Parameter Pelaksanaan", "Keterangan / Realisasi"]],
    body: [
      ["Periode Pekerjaan", periodLabel],
      ["Jumlah Tenaga Kerja Aktif", `${rows.length} Personil`],
      ["Total Hari Kerja / Kehadiran Terealisasi", `${totalPresent} Hari Kerja (HK)`],
      ["Total Nilai Tagihan (Termasuk Management Fee)", formatRp(grandTotal)],
      ["Status Pekerjaan", "Diterima dengan baik sesuai lampiran rekap E-SPJ & dokumentasi presensi"],
    ],
    theme: "grid",
    headStyles: { fillColor: [18, 122, 80], textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 9 },
    margin: { left: 15, right: 15 },
  });

  const closingY = (doc as any).lastAutoTable.finalY + 10;
  doc.setFontSize(9);
  doc.text(
    "Demikian Berita Acara Serah Terima Pekerjaan ini dibuat dengan sebenar-benarnya dalam rangkap secukupnya untuk dipergunakan sebagai dasar proses pencairan/pembayaran tagihan.",
    15,
    closingY,
    { maxWidth: pageWidth - 30 }
  );

  const bastSigY = closingY + 20;
  doc.setFont("helvetica", "bold");
  doc.text("PIHAK KEDUA (Pengguna Jasa)", 25, bastSigY);
  doc.text("PIHAK PERTAMA (Penyedia Jasa)", pageWidth - 78, bastSigY);

  doc.setFont("helvetica", "normal");
  doc.text(spk.dinasName || "-", 25, bastSigY + 5, { maxWidth: 65 });
  doc.text(profile.companyName || "Perumda PAU Pedaringan", pageWidth - 78, bastSigY + 5, { maxWidth: 65 });

  doc.setFont("helvetica", "bold");
  doc.text(`( ${spk.picName || ".................................."} )`, 25, bastSigY + 32);
  doc.text(
    `( ${profile.directorName && profile.directorName !== "-" ? profile.directorName : ".................................."} )`,
    pageWidth - 78,
    bastSigY + 32
  );

  if (verification?.qrDataUrl) {
    const qrBastY = bastSigY + 40;
    doc.addImage(verification.qrDataUrl, "PNG", 15, qrBastY, 18, 18);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7);
    doc.setTextColor(12, 84, 55);
    doc.text(`Terverifikasi Elektronik • ID: ${verification.docId}`, 36, qrBastY + 7);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(90, 90, 90);
    doc.text("Scan QR Code untuk validasi keaslian BAST pada portal Perumda PAU Pedaringan.", 36, qrBastY + 11.5);
  }

  const safeSpk = (spk.dinasName || "SPK").replace(/[^a-zA-Z0-9]/g, "_").slice(0, 24);
  const safePeriod = periodLabel.replace(/[^a-zA-Z0-9]/g, "_");
  const outName = `Invoice_BAST_Pedaringan_${safeSpk}_${safePeriod}.pdf`;
  doc.save(outName);
  return outName;
}
