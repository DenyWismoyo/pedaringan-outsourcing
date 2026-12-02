"use client";

import { useState, useEffect } from "react";
import { collection, query, where, onSnapshot, orderBy, Timestamp } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { AttendanceLog } from "@/types/attendance";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { FileText, Download, Loader2, Search, Calendar as CalendarIcon } from "lucide-react";
import { Input } from "@/components/ui/input";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { AttendanceImage } from "@/components/ui/attendance-image";

interface Props {
  spkId: string;
  spkName?: string;
}

export function AttendanceLeaveReport({ spkId, spkName }: Props) {
  const [logs, setLogs] = useState<AttendanceLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  
  // Date Filter
  const [startDate, setStartDate] = useState<string>(format(new Date(new Date().getFullYear(), new Date().getMonth(), 1), "yyyy-MM-dd")); // Awal bulan
  const [endDate, setEndDate] = useState<string>(format(new Date(), "yyyy-MM-dd")); // Hari ini

  useEffect(() => {
    if (!spkId) return;
    setLoading(true);

    const start = new Date(startDate); start.setHours(0,0,0,0);
    const end = new Date(endDate); end.setHours(23,59,59,999);

    const q = query(
      collection(db, "attendance_logs"),
      where("spkId", "==", spkId),
      where("date", ">=", Timestamp.fromDate(start)),
      where("date", "<=", Timestamp.fromDate(end)),
      orderBy("date", "desc")
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetchedLogs = snapshot.docs
        .map(doc => ({ id: doc.id, ...doc.data(), date: (doc.data().date as Timestamp)?.toDate() } as unknown as AttendanceLog))
        .filter(log => log.status === 'sick' || log.status === 'permission'); // Filter hanya Izin/Sakit
      
      setLogs(fetchedLogs);
      setLoading(false);
    }, (error) => {
        console.error(error);
        setLoading(false);
    });

    return () => unsubscribe();
  }, [spkId, startDate, endDate]);

  const filteredLogs = logs.filter(log => log.workerName.toLowerCase().includes(searchTerm.toLowerCase()));

  const downloadPDF = () => {
      if (filteredLogs.length === 0) { toast.error("Tidak ada data untuk diunduh"); return; }
      setIsGeneratingPdf(true);
      
      try {
        const doc = new jsPDF();
        doc.setFontSize(14); doc.setFont("helvetica", "bold");
        doc.text("LAPORAN REKAPITULASI IZIN & SAKIT", 105, 15, { align: "center" });
        doc.setFontSize(10); doc.setFont("helvetica", "normal");
        doc.text(`Lokasi: ${spkName || "Semua Lokasi"}`, 105, 22, { align: "center" });
        doc.text(`Periode: ${format(new Date(startDate), "dd MMM yyyy")} - ${format(new Date(endDate), "dd MMM yyyy")}`, 105, 27, { align: "center" });

        const tableBody = filteredLogs.map((log, index) => [
            index + 1,
            format(new Date(log.date), "dd/MM/yyyy"),
            log.workerName,
            log.status === 'sick' ? 'Sakit' : 'Izin',
            log.activityLog || "-",
            log.isValid ? "Disetujui" : (log.approvalStatus === 'rejected' ? "Ditolak" : "Menunggu")
        ]);

        autoTable(doc, {
            head: [['No', 'Tanggal', 'Nama Personil', 'Tipe', 'Keterangan', 'Status']],
            body: tableBody,
            startY: 35,
            theme: 'grid',
            headStyles: { fillColor: [41, 128, 185], textColor: 255 },
            styles: { fontSize: 8, cellPadding: 2 },
        });

        doc.save(`Laporan_Izin_${spkName || spkId}_${startDate}.pdf`);
        toast.success("Laporan berhasil diunduh");
      } catch (e) {
          console.error(e);
          toast.error("Gagal generate PDF");
      } finally {
          setIsGeneratingPdf(false);
      }
  };

  if (!spkId) return <div className="text-center py-10 text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">Pilih Lokasi Proyek (SPK) untuk melihat laporan.</div>;

  return (
    <Card className="border-slate-200/90 shadow-xs">
        <CardHeader className="pb-3 border-b border-slate-200/80 bg-slate-50/50">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <CardTitle className="text-lg flex items-center gap-2">
                        <FileText className="h-5 w-5 text-blue-600" />
                        Laporan Izin & Sakit
                    </CardTitle>
                    <p className="text-sm text-slate-500 mt-1">Data ketidakhadiran pekerja per periode.</p>
                </div>
                <div className="flex items-center gap-2">
                    <Button onClick={downloadPDF} disabled={isGeneratingPdf || logs.length === 0} className="bg-blue-600 hover:bg-blue-700">
                        {isGeneratingPdf ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
                        Download PDF
                    </Button>
                </div>
            </div>
        </CardHeader>
        <CardContent className="p-4 space-y-4">
            {/* Filter Controls */}
            <div className="flex flex-wrap items-center gap-3 bg-white p-1 rounded-lg">
                 <div className="flex items-center gap-2 border border-slate-200 px-3 py-1.5 rounded-lg text-sm bg-slate-50/50">
                    <CalendarIcon className="h-4 w-4 text-slate-400" />
                    <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="outline-none text-slate-700 bg-transparent" />
                    <span className="text-slate-300">-</span>
                    <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} className="outline-none text-slate-700 bg-transparent" />
                 </div>
                 <div className="relative flex-1 min-w-[200px]">
                    <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                    <Input placeholder="Cari nama pekerja..." className="pl-9 h-9" value={searchTerm} onChange={e => setSearchTerm(e.target.value)} />
                 </div>
            </div>

            {loading ? (
                <div className="flex justify-center py-10"><Loader2 className="animate-spin text-slate-400" /></div>
            ) : filteredLogs.length === 0 ? (
                <div className="text-center py-10 text-slate-400 border border-slate-200 rounded-xl bg-slate-50/50">Tidak ada data izin pada periode ini.</div>
            ) : (
                <div className="admin-table-container">
                    <Table>
                        <TableHeader className="bg-slate-50">
                            <TableRow>
                                <TableHead>Tanggal</TableHead>
                                <TableHead>Nama Personil</TableHead>
                                <TableHead>Tipe</TableHead>
                                <TableHead>Keterangan</TableHead>
                                <TableHead>Bukti</TableHead>
                                <TableHead>Status</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {filteredLogs.map(log => (
                                <TableRow key={log.id}>
                                    <TableCell className="font-mono text-xs">{format(new Date(log.date), "dd/MM/yyyy")}</TableCell>
                                    <TableCell className="font-medium">{log.workerName}</TableCell>
                                    <TableCell>
                                        <Badge variant="outline" className={log.status === 'sick' ? "text-red-600 bg-red-50 border-red-100" : "text-blue-600 bg-blue-50 border-blue-100"}>
                                            {log.status === 'sick' ? 'Sakit' : 'Izin'}
                                        </Badge>
                                    </TableCell>
                                    <TableCell className="max-w-[200px] truncate text-xs text-slate-500" title={log.activityLog}>{log.activityLog || "-"}</TableCell>
                                    <TableCell>
                                        {log.photoUrl ? <AttendanceImage src={log.photoUrl} alt="Bukti" size="sm" variant="rounded" /> : "-"}
                                    </TableCell>
                                    <TableCell>
                                        {log.approvalStatus === 'approved' ? <span className="text-xs font-bold text-green-600">Disetujui</span> : 
                                         log.approvalStatus === 'rejected' ? <span className="text-xs font-bold text-red-600">Ditolak</span> : 
                                         <span className="text-xs font-bold text-orange-500">Menunggu</span>}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
            )}
        </CardContent>
    </Card>
  );
}