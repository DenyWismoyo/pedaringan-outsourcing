"use client";

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { MapPin, Camera, Lock, RefreshCw, XCircle, Settings, CheckCircle2 } from "lucide-react";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  type: "location" | "camera";
}

export function PermissionGuideDialog({ open, onOpenChange, type }: Props) {
  const isLoc = type === "location";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md max-w-[90vw] rounded-xl">
        <DialogHeader>
          <div className={`mx-auto w-12 h-12 rounded-full flex items-center justify-center mb-2 ${isLoc ? 'bg-orange-100 text-orange-600' : 'bg-red-100 text-red-600'}`}>
            {isLoc ? <MapPin className="h-6 w-6" /> : <Camera className="h-6 w-6" />}
          </div>
          <DialogTitle className="text-center">
            {isLoc ? "Aktifkan Lokasi (GPS)" : "Izinkan Kamera"}
          </DialogTitle>
        </DialogHeader>
        
        <div className="space-y-4 py-2 text-sm text-slate-600">
          <p className="text-center font-medium">
            {isLoc 
              ? "Aplikasi tidak bisa mendeteksi posisi Anda. Mohon izinkan akses lokasi agar absen valid."
              : "Aplikasi butuh kamera untuk foto bukti absen."
            }
          </p>

          <div className="bg-slate-50 p-4 rounded-lg border border-slate-200 space-y-3">
            <p className="text-xs font-bold text-slate-500 uppercase mb-2">Cara Mengaktifkan:</p>
            
            <div className="flex items-start gap-3">
              <div className="bg-white p-1.5 rounded-lg border border-slate-200 shrink-0 shadow-xs">
                <Lock className="h-4 w-4 text-slate-700" />
              </div>
              <p>1. Tap ikon <span className="font-bold">Gembok</span> 🔒 atau <span className="font-bold">Pengaturan</span> di samping alamat website (atas layar).</p>
            </div>

            <div className="flex items-start gap-3">
              <div className="bg-white p-1.5 rounded-lg border border-slate-200 shrink-0 shadow-xs">
                <Settings className="h-4 w-4 text-slate-700" />
              </div>
              <p>2. Klik <span className="font-bold">Izin</span> atau <span className="font-bold">Permissions</span>.</p>
            </div>

            <div className="flex items-start gap-3">
              <div className="bg-white p-1.5 rounded-lg border border-slate-200 shrink-0 shadow-xs">
                {isLoc ? <MapPin className="h-4 w-4 text-green-600" /> : <Camera className="h-4 w-4 text-green-600" />}
              </div>
              <p>3. Nyalakan akses untuk <span className="font-bold text-green-700">{isLoc ? "Lokasi" : "Kamera"}</span> (Pilih 'Izinkan').</p>
            </div>
             
            <div className="flex items-start gap-3">
               <div className="bg-white p-1.5 rounded-lg border border-slate-200 shrink-0 shadow-xs">
                 <RefreshCw className="h-4 w-4 text-blue-600" />
               </div>
               <p>4. Lalu <span className="font-bold text-blue-600">Refresh / Muat Ulang</span> halaman ini.</p>
            </div>
          </div>
        </div>

        <DialogFooter className="flex-col gap-2 sm:flex-row">
           <Button 
            className="w-full bg-blue-600 hover:bg-blue-700" 
            onClick={() => window.location.reload()}
           >
             <RefreshCw className="mr-2 h-4 w-4" /> Saya Sudah Aktifkan (Refresh)
           </Button>
           
           <Button 
            variant="ghost" 
            className="w-full text-slate-400 hover:text-slate-600 text-xs" 
            onClick={() => onOpenChange(false)}
           >
             Tutup (Gunakan Mode Darurat)
           </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}