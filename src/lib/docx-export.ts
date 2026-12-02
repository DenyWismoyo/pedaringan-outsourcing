import { 
  Document, 
  Packer, 
  Paragraph, 
  Table, 
  TableCell, 
  TableRow, 
  WidthType, 
  BorderStyle, 
  ImageRun, 
  AlignmentType,
  VerticalAlign,
  TextRun,
  SectionType
} from "docx";
import { saveAs } from "file-saver";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { PayrollRow } from "@/types/payroll";
import { CompanyProfile } from "@/services/settingsService";

// Helper: Fetch Image ke ArrayBuffer untuk DOCX
const fetchImageBuffer = async (url: string | undefined): Promise<ArrayBuffer | null> => {
  if (!url) return null;
  try {
    // Mode 'cors' penting agar browser mengizinkan akses ke Firebase Storage
    const response = await fetch(url, { mode: 'cors', credentials: 'omit', cache: 'force-cache' });
    if (!response.ok) return null;
    return await response.arrayBuffer();
  } catch (error) {
    return null;
  }
};

export const generateDocumentationDOCX = async (
  workers: PayrollRow[],
  logs: any[],
  spkName: string,
  unitName: string,
  periodStr: string,
  profile: CompanyProfile | null, // Allow null agar aman
  onProgress: (progress: number, message: string) => void
) => {
  
  const sections = [];
  const companyName = profile?.companyName || "PERUMDA PAU PEDARINGAN KOTA SURAKARTA";

  // Loop per Pekerja (Setiap pekerja mulai di halaman baru atau section baru)
  for (let i = 0; i < workers.length; i++) {
    const worker = workers[i];
    onProgress(Math.round(((i) / workers.length) * 100), `Memproses Word: ${worker.name}`);

    // Filter Logs milik pekerja ini
    const workerLogs = logs
      .filter(l => l.workerId === worker.id && l.status === 'present')
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    if (workerLogs.length === 0) continue;

    // --- SETUP HEADER TABLE (Identitas Worker) ---
    const headerRows = [
        new TableRow({
            children: [
                new TableCell({
                    children: [new Paragraph({ children: [new TextRun({ text: "NAMA PERSONIL", bold: true, size: 20 })] })],
                    width: { size: 20, type: WidthType.PERCENTAGE },
                    shading: { fill: "F0F0F0" },
                    verticalAlign: VerticalAlign.CENTER
                }),
                new TableCell({
                    children: [new Paragraph({ children: [new TextRun({ text: worker.name.toUpperCase(), size: 20 })] })],
                    width: { size: 80, type: WidthType.PERCENTAGE },
                    verticalAlign: VerticalAlign.CENTER
                })
            ]
        }),
        new TableRow({
            children: [
                new TableCell({
                    children: [new Paragraph({ children: [new TextRun({ text: "JABATAN", bold: true, size: 20 })] })],
                    shading: { fill: "F0F0F0" },
                    verticalAlign: VerticalAlign.CENTER
                }),
                new TableCell({
                    children: [new Paragraph({ children: [new TextRun({ text: worker.position, size: 20 })] })],
                    verticalAlign: VerticalAlign.CENTER
                })
            ]
        }),
        new TableRow({
            children: [
                new TableCell({
                    children: [new Paragraph({ children: [new TextRun({ text: "LOKASI / SPK", bold: true, size: 20 })] })],
                    shading: { fill: "F0F0F0" },
                    verticalAlign: VerticalAlign.CENTER
                }),
                new TableCell({
                    children: [new Paragraph({ children: [new TextRun({ text: spkName, size: 20 })] })],
                    verticalAlign: VerticalAlign.CENTER
                })
            ]
        }),
        new TableRow({
            children: [
                new TableCell({
                    children: [new Paragraph({ children: [new TextRun({ text: "PERIODE", bold: true, size: 20 })] })],
                    shading: { fill: "F0F0F0" },
                    verticalAlign: VerticalAlign.CENTER
                }),
                new TableCell({
                    children: [new Paragraph({ children: [new TextRun({ text: periodStr, size: 20 })] })],
                    verticalAlign: VerticalAlign.CENTER
                })
            ]
        })
    ];

    // --- SETUP CONTENT TABLE (Foto Kegiatan) ---
    // Header Tabel Foto
    const contentRows = [
        new TableRow({
            tableHeader: true,
            children: [
                new TableCell({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "TANGGAL", bold: true })] })], width: { size: 15, type: WidthType.PERCENTAGE }, shading: { fill: "CCCCCC" }, verticalAlign: VerticalAlign.CENTER }),
                new TableCell({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "MASUK", bold: true })] })], width: { size: 25, type: WidthType.PERCENTAGE }, shading: { fill: "CCCCCC" }, verticalAlign: VerticalAlign.CENTER }),
                new TableCell({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "KEGIATAN", bold: true })] })], width: { size: 35, type: WidthType.PERCENTAGE }, shading: { fill: "CCCCCC" }, verticalAlign: VerticalAlign.CENTER }),
                new TableCell({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "PULANG", bold: true })] })], width: { size: 25, type: WidthType.PERCENTAGE }, shading: { fill: "CCCCCC" }, verticalAlign: VerticalAlign.CENTER }),
            ]
        })
    ];

    // Isi Tabel Foto
    for (const log of workerLogs) {
        // Fetch gambar secara parallel
        const [inBuff, actBuff, outBuff] = await Promise.all([
            fetchImageBuffer(log.checkInPhotoUrl),
            fetchImageBuffer(log.activityPhotoUrl || log.photoUrl),
            fetchImageBuffer(log.checkOutPhotoUrl)
        ]);

        // Helper untuk membuat cell gambar
        const createImageCell = (buffer: ArrayBuffer | null, label: string) => {
            if (buffer) {
                return new TableCell({
                    children: [
                        new Paragraph({
                            children: [
                                new ImageRun({
                                    data: buffer,
                                    transformation: { width: 120, height: 90 }, // Ukuran thumbnail
                                    type: "png",
                                }),
                            ],
                            alignment: AlignmentType.CENTER
                        }),
                        new Paragraph({ 
                            alignment: AlignmentType.CENTER,
                            children: [new TextRun({ text: label, size: 16 })]
                        })
                    ],
                    verticalAlign: VerticalAlign.CENTER
                });
            } else {
                // PLACEHOLDER UNTUK TEMPEL FOTO MANUAL
                return new TableCell({
                    children: [
                        new Paragraph({ 
                            alignment: AlignmentType.CENTER,
                            children: [new TextRun({ text: "[FOTO TIDAK TERSEDIA]", color: "FF0000", size: 16 })]
                        }),
                        new Paragraph({ 
                            alignment: AlignmentType.CENTER,
                            children: [new TextRun({ text: "Klik & Tempel Foto Disini", italics: true, size: 14 })]
                        }),
                        new Paragraph({ text: "\n\n" }) // Spasi kosong
                    ],
                    verticalAlign: VerticalAlign.CENTER,
                    shading: { fill: "FFF0F0" } // Background merah muda tipis penanda error
                });
            }
        };

        contentRows.push(
            new TableRow({
                children: [
                    new TableCell({
                        children: [
                            new Paragraph({ 
                                alignment: AlignmentType.CENTER,
                                children: [new TextRun({ text: format(new Date(log.date), "dd MMM", { locale: idLocale }), bold: true })]
                            }),
                            new Paragraph({ 
                                alignment: AlignmentType.CENTER,
                                children: [new TextRun({ text: format(new Date(log.date), "yyyy"), size: 16 })]
                            })
                        ],
                        verticalAlign: VerticalAlign.CENTER
                    }),
                    createImageCell(inBuff, format(new Date(log.checkInTime), "HH:mm")),
                    createImageCell(actBuff, "Aktivitas"),
                    createImageCell(outBuff, log.checkOutTime ? format(new Date(log.checkOutTime), "HH:mm") : "-")
                ]
            })
        );
    }

    // Tambahkan Section untuk pekerja ini
    sections.push({
        properties: {
            type: SectionType.NEXT_PAGE, // Mulai di halaman baru untuk setiap pekerja
        },
        children: [
            new Paragraph({ 
                alignment: AlignmentType.CENTER,
                children: [new TextRun({ text: companyName.toUpperCase(), bold: true, size: 24 })]
            }),
            new Paragraph({ 
                alignment: AlignmentType.CENTER,
                children: [new TextRun({ text: "LAPORAN DOKUMENTASI KEGIATAN", size: 20 })]
            }),
            new Paragraph({ text: "" }), // Spasi
            new Table({
                rows: headerRows,
                width: { size: 100, type: WidthType.PERCENTAGE },
                borders: {
                    top: { style: BorderStyle.SINGLE, size: 1 },
                    bottom: { style: BorderStyle.SINGLE, size: 1 },
                    left: { style: BorderStyle.SINGLE, size: 1 },
                    right: { style: BorderStyle.SINGLE, size: 1 },
                }
            }),
            new Paragraph({ text: "" }), // Spasi
            new Table({
                rows: contentRows,
                width: { size: 100, type: WidthType.PERCENTAGE },
                borders: {
                    top: { style: BorderStyle.SINGLE, size: 1 },
                    bottom: { style: BorderStyle.SINGLE, size: 1 },
                    left: { style: BorderStyle.SINGLE, size: 1 },
                    right: { style: BorderStyle.SINGLE, size: 1 },
                    insideHorizontal: { style: BorderStyle.SINGLE, size: 1 },
                    insideVertical: { style: BorderStyle.SINGLE, size: 1 },
                }
            }),
            new Paragraph({ text: "" }), // Spasi Bawah
        ],
    });
  }

  // Generate Blob
  onProgress(100, "Finalisasi Dokumen Word...");
  const doc = new Document({
    sections: sections,
  });

  const blob = await Packer.toBlob(doc);
  saveAs(blob, `Dokumentasi_${unitName}_${periodStr.replace(/\s/g, "_")}.docx`);
};