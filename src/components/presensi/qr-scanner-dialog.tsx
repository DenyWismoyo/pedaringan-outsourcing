"use client";

import { useState, useEffect, useRef } from "react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { X, Loader2, AlertTriangle, QrCode } from "lucide-react";
import { toast } from "sonner";
import { attendanceService } from "@/services/attendanceService";
import { Scanner } from '@yudiel/react-qr-scanner';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  spkId: string;
  onSuccess: (unitData: { unitId: string; unitName: string }) => void;
}

export function QRScannerDialog({ open, onOpenChange, spkId, onSuccess }: Props) {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const isProcessingRef = useRef(false);

  useEffect(() => {
    if (open) {
      setErrorMsg("");
      setLoading(false);
      isProcessingRef.current = false;
    }
  }, [open]);

  const handleScan = async (result: any[]) => {
    if (!result || result.length === 0) return;
    const code = result[0]?.rawValue;

    if (code && !isProcessingRef.current) {
      isProcessingRef.current = true;
      setLoading(true);
      setErrorMsg("");

      try {
        const validation = await attendanceService.validateQrCode(spkId, code);
        if (validation.isValid) {
          toast.success(`OK: ${validation.targetName}`);
          onSuccess({ unitId: code, unitName: validation.targetName });
          onOpenChange(false);
        } else {
          setErrorMsg("QR Salah / Bukan Proyek Ini");
          toast.error("QR Tidak Valid");
          setTimeout(() => {
             isProcessingRef.current = false;
             setLoading(false);
             setErrorMsg("");
          }, 2000);
        }
      } catch (e) {
        setErrorMsg("Error Koneksi");
        setTimeout(() => {
             isProcessingRef.current = false;
             setLoading(false);
        }, 2000);
      }
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[400px] p-0 bg-black text-white border-none">
        
        {/* HEADER SEDERHANA */}
        <div className="absolute top-0 left-0 right-0 z-20 p-4 flex justify-between items-center bg-black/50">
            <span className="font-bold text-white">Scan QR Unit</span>
            <button onClick={() => onOpenChange(false)} className="bg-white/20 rounded-full p-2">
                <X className="h-6 w-6" />
            </button>
        </div>

        <div className="relative w-full aspect-[3/4] bg-black flex flex-col justify-center overflow-hidden">
            {!loading ? (
                <div className="w-full h-full relative">
                    <Scanner
                        onScan={handleScan}
                        onError={(err) => console.warn(err)}
                        components={{ finder: false }}
                        styles={{
                            container: { width: '100%', height: '100%' },
                            video: { width: '100%', height: '100%', objectFit: 'cover' }
                        }}
                    />
                    {/* VIEWFINDER STATIS (TANPA ANIMASI) */}
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
                        <div className="w-64 h-64 border-4 border-white/70 relative">
                            <div className="absolute -bottom-8 left-0 right-0 text-center font-bold text-white drop-shadow-md">
                                Arahkan kamera ke QR
                            </div>
                        </div>
                    </div>
                </div>
            ) : (
                <div className="flex flex-col items-center justify-center h-full space-y-4 bg-slate-900">
                    <Loader2 className="h-12 w-12 text-white animate-spin" />
                    <p className="font-bold text-xl">Memeriksa...</p>
                </div>
            )}

            {errorMsg && (
                <div className="absolute bottom-0 left-0 right-0 bg-red-600 p-4 text-center z-30">
                    <p className="font-bold text-white text-lg">{errorMsg}</p>
                </div>
            )}
        </div>
      </DialogContent>
    </Dialog>
  );
}