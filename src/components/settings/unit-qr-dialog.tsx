"use client";

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { WorkUnit } from "@/types/work-unit";
import { QrCodeGenerator } from "@/components/ui/qr-code-generator"; // Import komponen baru

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  unit: WorkUnit | null;
}

export function UnitQRDialog({ open, onOpenChange, unit }: Props) {
  if (!unit) return null;

  // Value QR Code tetap ID Unit (terenkripsi atau raw ID)
  // Tapi secara visual ID ini tidak akan ditampilkan dalam teks oleh QrCodeGenerator
  const qrValue = unit.id; 

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[400px] print:shadow-none print:border-none bg-white">
        <DialogHeader className="print:hidden">
          <DialogTitle>QR Code Unit Kerja</DialogTitle>
          <DialogDescription>
            Cetak dan tempel QR Code ini di lokasi {unit.name}.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col items-center justify-center py-4 space-y-4 print:py-0">
            {/* Menggunakan Komponen QrCodeGenerator yang Aman (Tanpa ID Text) */}
            <QrCodeGenerator 
              value={qrValue}
              title={unit.name}
              subtitle={unit.code || "Unit Kerja"}
              size={220}
              showActions={true} // Tampilkan tombol cetak/download
            />

            <p className="text-[10px] text-slate-400 text-center max-w-[250px] print:hidden">
               Catatan: Kode ID disembunyikan untuk keamanan. Pastikan QR Code tercetak dengan jelas agar mudah dipindai.
            </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}