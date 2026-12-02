// LOKASI FILE: src/components/attendance/attendance-approval.tsx
"use client";

import { useState, useEffect } from "react";
import { collection, query, where, onSnapshot, orderBy, Timestamp } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { AttendanceLog } from "@/types/attendance";
import { attendanceService } from "@/services/attendanceService";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { CheckCircle, XCircle, FileText, Calendar, Loader2, AlertCircle, Filter, AlertTriangle, History, Clock } from "lucide-react";
import { toast } from "sonner";
import { AttendanceImage } from "@/components/ui/attendance-image";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";

interface Props {
  spkId: string;
}

export function AttendanceApproval({ spkId }: Props) {
  const [logs, setLogs] = useState<AttendanceLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [indexError, setIndexError] = useState(false);

  const [rejectDialog, setRejectDialog] = useState(false);
  const [selectedLogId, setSelectedLogId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [approveDialog, setApproveDialog] = useState(false);
  const [logToApprove, setLogToApprove] = useState<AttendanceLog | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  useEffect(() => {
    if (!spkId) return;
    setLoading(true); setIndexError(false);
    
    const pastDate = new Date(); 
    pastDate.setDate(pastDate.getDate() - 60); 
    pastDate.setHours(0,0,0,0);

    const q = query(
      collection(db, "attendance_logs"),
      where("spkId", "==", spkId),
      where("date", ">=", Timestamp.fromDate(pastDate)),
      orderBy("date", "desc")
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetchedLogs = snapshot.docs
        .map((doc) => {
          const data = doc.data();
          return { id: doc.id, ...data, date: (data.date as Timestamp)?.toDate() } as unknown as AttendanceLog;
        })
        .filter(log => log.status === 'sick' || log.status === 'permission');
      setLogs(fetchedLogs); 
      setLoading(false);
    }, (error) => {
      console.error("Error fetching logs:", error); 
      setLoading(false);
      if (error.message.includes("index")) setIndexError(true);
    });
    return () => unsubscribe();
  }, [spkId]);

  const pendingLogs = logs.filter(log => log.approvalStatus === 'pending' || !log.approvalStatus);
  const historyLogs = logs.filter(log => log.approvalStatus === 'approved' || log.approvalStatus === 'rejected');

  const openApproveDialog = (log: AttendanceLog) => {
    setLogToApprove(log);
    setApproveDialog(true);
  };

  const handleApproveConfirm = async () => {
    if (!logToApprove) return;
    setIsProcessing(true);
    try {
      await attendanceService.processApproval(logToApprove.id, "approved", "", "Admin");
      toast.success(`Pengajuan izin ${logToApprove.workerName} disetujui`);
      setApproveDialog(false);
      setLogToApprove(null);
    } catch (e) {
      toast.error("Gagal memproses persetujuan");
    } finally {
      setIsProcessing(false);
    }
  };

  const openRejectDialog = (logId: string) => { setSelectedLogId(logId); setRejectReason(""); setRejectDialog(true); };

  const handleRejectConfirm = async () => {
    if (!selectedLogId || !rejectReason) { toast.error("Mohon isi alasan penolakan"); return; }
    setIsProcessing(true);
    try {
        await attendanceService.processApproval(selectedLogId, "rejected", rejectReason, "Admin");
        toast.success("Pengajuan ditolak"); setRejectDialog(false);
    } catch (e) { toast.error("Gagal memproses data"); } 
    finally { setIsProcessing(false); }
  };

  if (!spkId) return <div className="flex flex-col items-center justify-center py-10 bg-slate-50 border-2 border-dashed border-slate-200 rounded-xl"><Filter className="h-8 w-8 text-slate-300 mb-2" /><p className="text-slate-500 text-sm">Pilih Unit Kerja / SPK terlebih dahulu.</p></div>;
  if (loading) return <div className="p-10 flex justify-center"><Loader2 className="animate-spin text-indigo-500" /></div>;
  if (indexError) return <div className="bg-red-50 border border-red-200 p-4 rounded-xl flex items-start gap-3 text-red-700"><AlertTriangle className="h-6 w-6 shrink-0 mt-0.5" /><div><h4 className="font-bold">Database Index Diperlukan</h4><p className="text-sm mt-1">Buka Console Browser untuk link pembuatan index.</p></div></div>;

  return (
    <Tabs defaultValue="pending" className="w-full">
      <div className="flex items-center justify-between mb-4">
          <TabsList>
            <TabsTrigger value="pending" className="flex items-center gap-2">
                <Clock className="h-4 w-4" /> Menunggu
                {pendingLogs.length > 0 && <span className="bg-red-500 text-white text-[10px] px-1.5 py-0.5 rounded-full ml-1">{pendingLogs.length}</span>}
            </TabsTrigger>
            <TabsTrigger value="history" className="flex items-center gap-2">
                <History className="h-4 w-4" /> Riwayat
            </TabsTrigger>
          </TabsList>
      </div>

      <TabsContent value="pending" className="space-y-4 animate-in fade-in">
        {pendingLogs.length === 0 ? (
             <div className="flex flex-col items-center justify-center py-20 bg-slate-50 rounded-xl border border-dashed border-slate-300">
                <div className="bg-green-100 p-4 rounded-full mb-3"><CheckCircle className="h-8 w-8 text-green-600" /></div>
                <h3 className="font-semibold text-slate-800">Semua Beres!</h3>
                <p className="text-slate-500 text-sm mt-1">Tidak ada pengajuan izin Pending.</p>
            </div>
        ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {pendingLogs.map(log => {
                    // PERBAIKAN: Ambil foto dari activityPhotoUrl terlebih dahulu
                    const photo = log.activityPhotoUrl || log.photoUrl;
                    return (
                        <Card key={log.id} className="border-l-4 border-l-amber-400 shadow-sm hover:shadow-md transition-shadow bg-white">
                            <CardContent className="p-4">
                                <div className="flex justify-between items-start mb-3">
                                    <div><h3 className="font-bold text-slate-800">{log.workerName}</h3><p className="text-xs text-slate-500 line-clamp-1">{(log as any).dinasName || log.spkTitle}</p></div>
                                    <Badge variant="outline" className={log.status === 'sick' ? "bg-red-50 text-red-600 border-red-200" : "bg-blue-50 text-blue-600 border-blue-200"}>{log.status === 'sick' ? 'Sakit' : 'Izin/Cuti'}</Badge>
                                </div>
                                <div className="bg-slate-50 p-3 rounded-lg text-sm mb-4 space-y-2 border border-slate-100">
                                    <div className="flex items-center gap-2 text-slate-600"><Calendar className="h-4 w-4 text-indigo-500" /><span className="font-medium">{format(log.date, "eeee, dd MMM yyyy", { locale: idLocale })}</span></div>
                                    <div className="flex items-start gap-2 text-slate-700 italic bg-white p-2 rounded border border-slate-200"><FileText className="h-4 w-4 mt-0.5 shrink-0 text-slate-400" /><p className="line-clamp-3">"{log.activityLog}"</p></div>
                                </div>
                                <div className="flex items-center justify-between gap-2 mt-2 pt-2 border-t border-slate-100">
                                    
                                    {/* PERBAIKAN: Menampilkan Bukti */}
                                    {photo ? (
                                        <AttendanceImage src={photo} alt="Bukti Izin" size="sm" variant="rounded" />
                                    ) : <span className="text-xs text-slate-400 italic">Tanpa Bukti</span>}
                                    
                                    <div className="flex gap-2 ml-auto">
                                        <Button size="sm" variant="outline" className="h-8 border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700" onClick={() => openRejectDialog(log.id)} disabled={isProcessing}><XCircle className="h-4 w-4" /></Button>
                                        <Button size="sm" className="h-8 bg-green-600 hover:bg-green-700 text-white" onClick={() => openApproveDialog(log)} disabled={isProcessing}><CheckCircle className="h-4 w-4 mr-1" /> Setujui</Button>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                    );
                })}
            </div>
        )}
      </TabsContent>

      <TabsContent value="history" className="animate-in fade-in">
         {historyLogs.length === 0 ? (
            <div className="text-center py-10 text-slate-400">Belum ada riwayat persetujuan.</div>
         ) : (
            <Card>
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Tanggal</TableHead>
                            <TableHead>Pekerja</TableHead>
                            <TableHead>Tipe</TableHead>
                            <TableHead>Alasan</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead className="text-right">Oleh</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {historyLogs.map(log => (
                            <TableRow key={log.id}>
                                <TableCell className="font-mono text-xs text-slate-600">
                                    {format(log.date, "dd MMM yyyy", { locale: idLocale })}
                                </TableCell>
                                <TableCell>
                                    <div className="flex items-center gap-2">
                                        <Avatar className="h-6 w-6">
                                            <AvatarFallback className="text-[10px]">{log.workerName.substring(0,2)}</AvatarFallback>
                                        </Avatar>
                                        <span className="text-sm font-medium">{log.workerName}</span>
                                    </div>
                                </TableCell>
                                <TableCell>
                                    <Badge variant="outline" className={log.status === 'sick' ? "text-red-600 bg-red-50" : "text-blue-600 bg-blue-50"}>
                                        {log.status === 'sick' ? 'Sakit' : 'Izin'}
                                    </Badge>
                                </TableCell>
                                <TableCell className="max-w-[200px] truncate text-slate-500 italic text-xs" title={log.activityLog}>
                                    "{log.activityLog}"
                                </TableCell>
                                <TableCell>
                                    {log.approvalStatus === 'approved' ? (
                                        <Badge className="bg-green-100 text-green-700 hover:bg-green-100 border-green-200">Disetujui</Badge>
                                    ) : (
                                        <div className="flex flex-col">
                                            <Badge variant="destructive" className="w-fit">Ditolak</Badge>
                                            {log.rejectionReason && <span className="text-[10px] text-red-500 mt-1">"{log.rejectionReason}"</span>}
                                        </div>
                                    )}
                                </TableCell>
                                <TableCell className="text-right text-xs text-slate-500">
                                    {log.reviewedBy || "-"}
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </Card>
         )}
      </TabsContent>

      <Dialog open={rejectDialog} onOpenChange={setRejectDialog}>
            <DialogContent>
                <DialogHeader><DialogTitle className="text-red-600 flex items-center gap-2"><AlertCircle className="h-5 w-5" /> Tolak Pengajuan</DialogTitle></DialogHeader>
                <div className="space-y-4 py-2"><p className="text-sm text-slate-600">Berikan alasan penolakan agar pekerja tahu.</p><Textarea placeholder="Contoh: Bukti surat dokter kurang jelas..." value={rejectReason} onChange={e => setRejectReason(e.target.value)} /></div>
                <DialogFooter><Button variant="ghost" onClick={() => setRejectDialog(false)}>Batal</Button><Button variant="destructive" onClick={handleRejectConfirm} disabled={isProcessing}>{isProcessing ? <Loader2 className="animate-spin mr-2 h-4 w-4" /> : "Konfirmasi Tolak"}</Button></DialogFooter>
            </DialogContent>
      </Dialog>

      <Dialog open={approveDialog} onOpenChange={setApproveDialog}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle className="text-emerald-700 flex items-center gap-2">
                        <CheckCircle className="h-5 w-5 text-emerald-600" /> Konfirmasi Persetujuan Izin
                    </DialogTitle>
                </DialogHeader>
                <div className="py-3 space-y-3 text-sm text-slate-600">
                    <p>Apakah Anda yakin ingin menyetujui pengajuan <strong>{logToApprove?.status === 'sick' ? 'Sakit' : 'Izin'}</strong> untuk pekerja berikut?</p>
                    <div className="bg-slate-50/80 border border-slate-200 p-3.5 rounded-xl text-xs space-y-1.5">
                        <div className="flex justify-between"><span className="text-slate-500">Nama Pekerja:</span> <span className="font-bold text-slate-800 uppercase">{logToApprove?.workerName}</span></div>
                        <div className="flex justify-between"><span className="text-slate-500">Tanggal:</span> <span className="font-semibold text-slate-800">{logToApprove?.date ? format(logToApprove.date, "dd MMMM yyyy", { locale: idLocale }) : "-"}</span></div>
                        {logToApprove?.activityLog && <div className="flex justify-between"><span className="text-slate-500">Alasan:</span> <span className="font-medium text-slate-700 italic truncate max-w-[220px]">"{logToApprove.activityLog}"</span></div>}
                    </div>
                </div>
                <DialogFooter>
                    <Button variant="ghost" onClick={() => setApproveDialog(false)}>Batal</Button>
                    <Button className="bg-emerald-600 hover:bg-emerald-700 text-white" onClick={handleApproveConfirm} disabled={isProcessing}>
                        {isProcessing ? <Loader2 className="animate-spin mr-2 h-4 w-4" /> : "Ya, Setujui"}
                    </Button>
                </DialogFooter>
            </DialogContent>
      </Dialog>
    </Tabs>
  );
}