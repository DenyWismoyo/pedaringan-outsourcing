// LOKASI FILE: src/components/presensi/presensi-leave-dialog.tsx
"use client";

import { useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input"; // Tambahan import Input
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, UploadCloud, FileText, AlertCircle, X } from "lucide-react";
import { attendanceService } from "@/services/attendanceService";
import { toast } from "sonner";
import { Worker } from "@/types/worker";
import { SPK } from "@/types/spk";
import { compressImage } from "@/lib/image-compression"; 
import { format } from "date-fns";

interface Props {
  worker: Worker;
  assignedSpk: SPK | null;
  onSuccess: () => void;
}

export function PresensiLeaveDialog({ worker, assignedSpk, onSuccess }: Props) {
  const [open, setOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  // Form States
  const [type, setType] = useState<"sick" | "permission">("sick");
  const [reason, setReason] = useState("");
  // STATE BARU: Untuk mengakomodasi Izin Multi-Hari
  const [startDate, setStartDate] = useState<string>(format(new Date(), "yyyy-MM-dd"));
  const [endDate, setEndDate] = useState<string>(format(new Date(), "yyyy-MM-dd"));
  
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      if (selectedFile.size > 10 * 1024 * 1024) {
        toast.error("Ukuran file terlalu besar! Maksimal 10MB.");
        return;
      }
      
      if (!selectedFile.type.startsWith("image/")) {
        toast.error("Hanya file gambar yang diperbolehkan.");
        return;
      }

      setFile(selectedFile);
      const reader = new FileReader();
      reader.onloadend = () => setPreview(reader.result as string);
      reader.readAsDataURL(selectedFile);
    }
  };

  const clearFile = (e: React.MouseEvent) => {
    e.stopPropagation();
    setFile(null);
    setPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleSubmit = async () => {
    if (!assignedSpk) return toast.error("Anda tidak memiliki penugasan aktif.");
    if (!reason) return toast.error("Mohon isi alasan/keterangan.");
    if (!file) return toast.error("Wajib melampirkan bukti (Foto Surat Dokter / Surat Izin).");
    
    // VALIDASI LOGIKA TANGGAL BARU
    const start = new Date(startDate);
    const end = new Date(endDate);
    if (end < start) return toast.error("Tanggal selesai tidak boleh mendahului tanggal mulai!");

    setIsSubmitting(true);
    const toastId = toast.loading("Mengompres & Upload bukti...");

    try {
        const compressedFile = await compressImage(file, 'document');
        const path = `leaves/${worker.id}/${Date.now()}_${compressedFile.name.replace(/[^a-zA-Z0-9.]/g, "_")}`;
        
        let attachmentUrl = "";
        try {
            attachmentUrl = await attendanceService.uploadActivityPhoto(compressedFile, path);
        } catch (uploadError: any) {
            console.error("Upload Failed:", uploadError);
            if (uploadError.code === 'storage/unauthorized') {
                throw new Error("Izin akses penyimpanan ditolak. Hubungi Admin.");
            }
            throw new Error("Gagal mengupload foto. Periksa koneksi internet.");
        }

        // 3. Submit Data (Mengirimkan startDate dan endDate ke Backend)
        await attendanceService.submitLeave({
            workerId: worker.id,
            workerName: worker.fullName,
            spkId: assignedSpk.id,
            spkTitle: assignedSpk.title,
            dinasName: assignedSpk.dinasName || "",
            status: type,
            reason: reason,
            attachmentUrl: attachmentUrl,
            startDate: start, // TAMBAHAN BARU
            endDate: end      // TAMBAHAN BARU
        });

        toast.dismiss(toastId);
        toast.success("Pengajuan berhasil dikirim.");
        setOpen(false);
        onSuccess();
        
        // Reset Form
        setReason("");
        setFile(null);
        setPreview(null);
        setStartDate(format(new Date(), "yyyy-MM-dd"));
        setEndDate(format(new Date(), "yyyy-MM-dd"));
        
    } catch (error: any) {
        toast.dismiss(toastId);
        toast.error(error.message || "Gagal mengirim pengajuan.");
    } finally {
        setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" className="text-xs text-slate-500 hover:text-blue-600 h-auto p-0 underline">
            Saya berhalangan hadir (Sakit/Izin)
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[425px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Formulir Ketidakhadiran</DialogTitle>
          <DialogDescription>
            Pengajuan akan diverifikasi oleh Admin HRD.
          </DialogDescription>
        </DialogHeader>
        
        <div className="grid gap-4 py-2">
            
            <div className="grid gap-2">
                <Label>Jenis Pengajuan</Label>
                <Select value={type} onValueChange={(v: any) => setType(v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                        <SelectItem value="sick">Sakit (Wajib Surat Dokter)</SelectItem>
                        <SelectItem value="permission">Izin / Cuti (Kepentingan Pribadi)</SelectItem>
                    </SelectContent>
                </Select>
            </div>

            {/* UI BARU: Rentang Tanggal (Tidak Merusak Desain Lama) */}
            <div className="grid grid-cols-2 gap-3">
               <div className="grid gap-2">
                  <Label>Dari Tanggal</Label>
                  <Input 
                     type="date" 
                     value={startDate}
                     onChange={(e) => setStartDate(e.target.value)}
                     className="text-sm"
                  />
               </div>
               <div className="grid gap-2">
                  <Label>Sampai Tanggal</Label>
                  <Input 
                     type="date" 
                     value={endDate}
                     onChange={(e) => setEndDate(e.target.value)}
                     min={startDate}
                     className="text-sm"
                  />
               </div>
            </div>

            <div className="grid gap-2">
                <Label>Keterangan Lengkap</Label>
                <Textarea 
                    placeholder="Contoh: Demam tinggi sejak semalam..." 
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="text-sm resize-none h-20"
                />
            </div>

            <div className="grid gap-2">
                <Label>Lampiran Bukti</Label>
                <div 
                    onClick={() => fileInputRef.current?.click()}
                    className="border-2 border-dashed border-slate-300 rounded-lg p-4 flex flex-col items-center justify-center cursor-pointer hover:bg-slate-50 transition-colors relative group"
                >
                    {preview ? (
                        <div className="relative w-full h-32">
                            <img src={preview} alt="Preview" className="w-full h-full object-cover rounded-md" />
                            <div className="absolute inset-0 bg-black/40 flex items-center justify-center text-white text-xs opacity-0 group-hover:opacity-100 transition-opacity rounded-md">
                                Klik untuk ganti
                            </div>
                            <button 
                                onClick={clearFile}
                                className="absolute top-1 right-1 bg-red-500 text-white rounded-full p-1 hover:bg-red-600"
                            >
                                <X className="h-3 w-3" />
                            </button>
                        </div>
                    ) : (
                        <div className="text-center py-2">
                            <UploadCloud className="h-8 w-8 text-blue-500 mx-auto mb-2" />
                            <p className="text-xs text-slate-600">Tap untuk upload foto</p>
                            <p className="text-[10px] text-slate-400">Pastikan foto jelas & terbaca</p>
                        </div>
                    )}
                    <input type="file" accept="image/*" className="hidden" ref={fileInputRef} onChange={handleFileChange} />
                </div>
            </div>

            <div className="bg-yellow-50 border border-yellow-200 p-3 rounded text-[11px] text-yellow-800 flex gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <p>Pastikan data yang Anda kirim benar. Manipulasi data dapat dikenakan sanksi sesuai peraturan perusahaan.</p>
            </div>

            <Button onClick={handleSubmit} disabled={isSubmitting} className="w-full bg-blue-600 hover:bg-blue-700">
                {isSubmitting ? <Loader2 className="animate-spin mr-2 h-4 w-4" /> : <span className="flex items-center gap-2"><FileText className="h-4 w-4" /> Kirim Pengajuan</span>}
            </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}