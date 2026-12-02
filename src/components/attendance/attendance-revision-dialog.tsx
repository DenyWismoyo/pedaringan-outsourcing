// LOKASI FILE: src/components/attendance/attendance-revision-dialog.tsx
"use client";

import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, Save, Calendar, Clock, AlertTriangle } from "lucide-react";
import { AttendanceLog, AttendanceStatus } from "@/types/attendance";
import { Worker } from "@/types/worker";
import { SPK } from "@/types/spk";
import { workerService } from "@/services/workerService";
import { spkService } from "@/services/spkService";
import { attendanceService } from "@/services/attendanceService";
import { toast } from "sonner";
import { format } from "date-fns";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: "create" | "edit";
  initialData?: AttendanceLog | null; // Untuk mode edit
  onSuccess: () => void;
}

export function AttendanceRevisionDialog({ open, onOpenChange, mode, initialData, onSuccess }: Props) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loadingMaster, setLoadingMaster] = useState(false);

  // Data Master
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [spkList, setSpkList] = useState<SPK[]>([]);

  // Form State
  const [selectedWorkerId, setSelectedWorkerId] = useState("");
  const [selectedSpkId, setSelectedSpkId] = useState("");
  const [date, setDate] = useState("");
  const [checkIn, setCheckIn] = useState("08:00");
  const [checkOut, setCheckOut] = useState("16:00");
  const [status, setStatus] = useState<AttendanceStatus>("present");
  const [note, setNote] = useState("");

  // Form State Sesi 2
  const [includeShift2, setIncludeShift2] = useState(false);
  const [shift2CheckIn, setShift2CheckIn] = useState("13:00");
  const [shift2CheckOut, setShift2CheckOut] = useState("17:00");

  // Init Data saat Dialog Buka
  useEffect(() => {
    if (open) {
      if (mode === "create") {
        resetForm();
        loadMasterData();
      } else if (mode === "edit" && initialData) {
        // Mode Edit: Pre-fill data
        setSelectedWorkerId(initialData.workerId);
        setSelectedSpkId(initialData.spkId);
        
        // Format Date YYYY-MM-DD
        setDate(initialData.date ? format(initialData.date, "yyyy-MM-dd") : format(new Date(), "yyyy-MM-dd"));
        
        // Format Time HH:mm (Null-Safe)
        setCheckIn(initialData.checkInTime ? format(initialData.checkInTime, "HH:mm") : "08:00");
        setCheckOut(initialData.checkOutTime ? format(initialData.checkOutTime, "HH:mm") : "16:00");
        
        if (initialData.shift2CheckInTime) {
          setIncludeShift2(true);
          setShift2CheckIn(initialData.shift2CheckInTime ? format(initialData.shift2CheckInTime, "HH:mm") : "13:00");
          setShift2CheckOut(initialData.shift2CheckOutTime ? format(initialData.shift2CheckOutTime, "HH:mm") : "17:00");
        } else {
          setIncludeShift2(false);
          setShift2CheckIn("13:00");
          setShift2CheckOut("17:00");
        }

        setStatus(initialData.status);
        setNote(initialData.revisionNote || "");
      }
    }
  }, [open, mode, initialData]);

  // Load Workers & SPK untuk Dropdown (hanya mode create)
  const loadMasterData = async () => {
    setLoadingMaster(true);
    try {
      const [w, s] = await Promise.all([
        workerService.getWorkers({ status: "active" }), // Hanya worker aktif
        spkService.getSPK()
      ]);
      setWorkers(w);
      setSpkList(s.filter(item => item.status === "active"));
    } catch (e) {
      toast.error("Gagal memuat data master");
    } finally {
      setLoadingMaster(false);
    }
  };

  const resetForm = () => {
    setSelectedWorkerId("");
    setSelectedSpkId("");
    setDate(new Date().toISOString().split('T')[0]);
    setCheckIn("08:00");
    setCheckOut("16:00");
    setIncludeShift2(false);
    setShift2CheckIn("13:00");
    setShift2CheckOut("17:00");
    setStatus("present");
    setNote("");
  };

  // Helper untuk menggabungkan Tanggal & Jam menjadi Date Object
  // Mendukung checkout lintas hari (melewati tengah malam)
  const combineDateAndTime = (dateStr: string, timeStr: string, referenceTimeStr?: string): Date => {
    if (!timeStr) return new Date();
    const dateObj = new Date(`${dateStr}T${timeStr}:00`);
    if (referenceTimeStr) {
      const [refH, refM] = referenceTimeStr.split(":").map(Number);
      const [targetH, targetM] = timeStr.split(":").map(Number);
      // Jika jam checkout lebih kecil dari jam checkin (misal 22:00 -> 06:00), maka checkout di H+1
      if (targetH < refH || (targetH === refH && targetM < refM)) {
        dateObj.setDate(dateObj.getDate() + 1);
      }
    }
    return dateObj;
  };

  const handleSubmit = async () => {
    if (!date || !checkIn || !note) {
      toast.error("Mohon lengkapi formulir (Tanggal, Jam Masuk, Catatan Revisi).");
      return;
    }

    if (mode === "create" && (!selectedWorkerId || !selectedSpkId)) {
        toast.error("Pilih Pekerja dan Lokasi SPK.");
        return;
    }

    setIsSubmitting(true);
    try {
        const checkInDate = combineDateAndTime(date, checkIn);
        const checkOutDate = combineDateAndTime(date, checkOut, checkIn);

        let shift2InDate: Date | undefined;
        let shift2OutDate: Date | undefined;
        if (includeShift2 && shift2CheckIn) {
            shift2InDate = combineDateAndTime(date, shift2CheckIn, checkIn);
            if (shift2CheckOut) {
                shift2OutDate = combineDateAndTime(date, shift2CheckOut, shift2CheckIn);
            }
        }

        if (mode === "create") {
            const worker = workers.find(w => w.id === selectedWorkerId);
            const spk = spkList.find(s => s.id === selectedSpkId);

            if (!worker || !spk) throw new Error("Data referensi tidak valid");

            await attendanceService.createManualLog({
                workerId: worker.id,
                workerName: worker.fullName,
                spkId: spk.id,
                spkTitle: spk.title,
                dinasName: spk.dinasName,
                date: checkInDate, // Base date
                checkInTime: checkInDate,
                checkOutTime: checkOutDate,
                ...(includeShift2 && shift2InDate ? { shift2CheckInTime: shift2InDate } : {}),
                ...(includeShift2 && shift2OutDate ? { shift2CheckOutTime: shift2OutDate } : {}),
                status: status,
                notes: note,
                createdBy: "Admin" 
            });
            toast.success("Absen manual berhasil dibuat");

        } else if (mode === "edit" && initialData) {
            await attendanceService.reviseLog(initialData.id, {
                checkInTime: checkInDate,
                checkOutTime: checkOutDate,
                shift2CheckInTime: includeShift2 ? (shift2InDate || null) : null,
                shift2CheckOutTime: includeShift2 ? (shift2OutDate || null) : null,
                status: status,
                notes: note,
                revisedBy: "Admin"
            });
            toast.success("Data absensi berhasil direvisi");
        }

        onSuccess();
        onOpenChange(false);
    } catch (e) {
        console.error(e);
        toast.error("Gagal menyimpan data");
    } finally {
        setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>{mode === "create" ? "Input Absensi Manual" : "Revisi Data Absensi"}</DialogTitle>
          <DialogDescription>
            {mode === "create" 
              ? "Gunakan fitur ini jika pekerja lupa absen sama sekali (HP Mati/Lupa)."
              : "Koreksi data jam masuk/pulang. Perubahan akan tercatat di sistem audit."}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 py-4">
            
            {/* ALERT INFO */}
            <div className="bg-yellow-50 border border-yellow-200 p-3 rounded-lg flex items-start gap-2">
                <AlertTriangle className="h-5 w-5 text-yellow-600 shrink-0 mt-0.5" />
                <div className="text-xs text-yellow-800">
                    <p className="font-semibold">Perhatian:</p>
                    <p>Data yang diinput/revisi akan ditandai sebagai <b>"Manual Entry"</b>. Pastikan memiliki dasar yang kuat untuk melakukan perubahan ini.</p>
                </div>
            </div>

            {/* FIELD WORKER & SPK */}
            <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                    <Label>Nama Pekerja</Label>
                    {mode === "edit" ? (
                        <Input value={initialData?.workerName} disabled className="bg-slate-100" />
                    ) : (
                        <Select value={selectedWorkerId} onValueChange={setSelectedWorkerId}>
                            <SelectTrigger>
                                <SelectValue placeholder={loadingMaster ? "Loading..." : "Pilih Pekerja"} />
                            </SelectTrigger>
                            <SelectContent>
                                {workers.map(w => (
                                    <SelectItem key={w.id} value={w.id}>{w.fullName}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    )}
                </div>
                <div className="grid gap-2">
                    <Label>Lokasi / SPK</Label>
                    {mode === "edit" ? (
                        <Input value={initialData?.spkTitle} disabled className="bg-slate-100" />
                    ) : (
                        <Select value={selectedSpkId} onValueChange={setSelectedSpkId}>
                            <SelectTrigger>
                                <SelectValue placeholder="Pilih Lokasi" />
                            </SelectTrigger>
                            <SelectContent>
                                {spkList.map(s => (
                                    <SelectItem key={s.id} value={s.id}>{s.dinasName}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    )}
                </div>
            </div>

            {/* FIELD TANGGAL & STATUS */}
            <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                    <Label>Tanggal Absen</Label>
                    <div className="relative">
                        <Calendar className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                        <Input 
                            type="date" 
                            value={date} 
                            onChange={e => setDate(e.target.value)} 
                            className="pl-9"
                            disabled={mode === 'edit'} // Tanggal biasanya tidak diubah saat edit, cuma jamnya.
                        />
                    </div>
                </div>
                <div className="grid gap-2">
                    <Label>Status Kehadiran</Label>
                    <Select value={status} onValueChange={(v: any) => setStatus(v)}>
                        <SelectTrigger>
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="present">Hadir (Kerja)</SelectItem>
                            <SelectItem value="sick">Sakit</SelectItem>
                            <SelectItem value="permission">Izin</SelectItem>
                            <SelectItem value="alpha">Alpha</SelectItem>
                        </SelectContent>
                    </Select>
                </div>
            </div>

            {/* FIELD JAM SESI 1 */}
            <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                    <Label>Jam Masuk Sesi 1 (IN)</Label>
                    <div className="relative">
                        <Clock className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                        <Input type="time" value={checkIn} onChange={e => setCheckIn(e.target.value)} className="pl-9 font-mono" />
                    </div>
                </div>
                <div className="grid gap-2">
                    <Label>Jam Pulang Sesi 1 (OUT)</Label>
                    <div className="relative">
                        <Clock className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                        <Input type="time" value={checkOut} onChange={e => setCheckOut(e.target.value)} className="pl-9 font-mono" />
                    </div>
                </div>
            </div>

            {/* TOGGLE & FIELD JAM SESI 2 */}
            <div className="border-t pt-3">
                <div className="flex items-center justify-between mb-2">
                    <Label className="text-xs font-semibold text-slate-700">Presensi Shift Sesi 2</Label>
                    <Button 
                        type="button" 
                        variant="outline" 
                        size="sm" 
                        className={`h-7 text-xs ${includeShift2 ? "bg-indigo-50 text-indigo-700 border-indigo-300" : ""}`}
                        onClick={() => setIncludeShift2(!includeShift2)}
                    >
                        {includeShift2 ? "Aktif (Klik utk Hapus)" : "+ Tambah Sesi 2"}
                    </Button>
                </div>
                {includeShift2 && (
                    <div className="grid grid-cols-2 gap-4 bg-indigo-50/50 p-3 rounded-lg border border-indigo-100">
                        <div className="grid gap-2">
                            <Label className="text-xs text-indigo-900">Jam Masuk S2</Label>
                            <div className="relative">
                                <Clock className="absolute left-2.5 top-2.5 h-4 w-4 text-indigo-400" />
                                <Input type="time" value={shift2CheckIn} onChange={e => setShift2CheckIn(e.target.value)} className="pl-9 font-mono bg-white" />
                            </div>
                        </div>
                        <div className="grid gap-2">
                            <Label className="text-xs text-indigo-900">Jam Pulang S2</Label>
                            <div className="relative">
                                <Clock className="absolute left-2.5 top-2.5 h-4 w-4 text-indigo-400" />
                                <Input type="time" value={shift2CheckOut} onChange={e => setShift2CheckOut(e.target.value)} className="pl-9 font-mono bg-white" />
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* ALASAN REVISI */}
            <div className="grid gap-2">
                <Label>Alasan Revisi / Input Manual <span className="text-red-500">*</span></Label>
                <Textarea 
                    placeholder="Contoh: Pekerja lupa absen pulang, konfirmasi by WA..." 
                    value={note}
                    onChange={e => setNote(e.target.value)}
                    className="h-20"
                />
            </div>

        </div>

        <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>Batal</Button>
            <Button onClick={handleSubmit} disabled={isSubmitting} className="bg-blue-600 hover:bg-blue-700">
                {isSubmitting ? <Loader2 className="animate-spin mr-2 h-4 w-4" /> : <Save className="mr-2 h-4 w-4" />}
                Simpan Data
            </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}