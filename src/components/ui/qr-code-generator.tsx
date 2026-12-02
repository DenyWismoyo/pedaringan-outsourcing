"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { Download, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

interface QrCodeGeneratorProps extends React.HTMLAttributes<HTMLDivElement> {
  value: string;
  title?: string;
  subtitle?: string;
  size?: number;
  showActions?: boolean;
}

export function QrCodeGenerator({
  value,
  title,
  subtitle,
  size = 200,
  showActions = false,
  className,
  ...props
}: QrCodeGeneratorProps) {
  // Hapus state copied karena tombol salin dihapus demi keamanan

  // URL API untuk fallback (tanpa library npm seperti react-qr-code)
  // Ini memastikan QR code tetap tampil di environment ini tanpa perlu install package.
  // Untuk production, Anda bisa menggantinya dengan <QRCode /> dari library.
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(value)}&margin=10&bgcolor=ffffff&color=000000&format=png`;

  // Hapus handleCopy demi keamanan (User tidak boleh tahu raw ID)

  const handleDownload = async () => {
    try {
      const response = await fetch(qrUrl);
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      // Gunakan nama generik atau title unit, jangan gunakan 'value' (ID) sebagai nama file
      link.download = `qrcode-${title || "unit-kerja"}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      toast.success("QR Code berhasil diunduh");
    } catch (e) {
      console.error(e);
      toast.error("Gagal mengunduh gambar");
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className={cn("flex flex-col items-center gap-4", className)} {...props}>
      {/* Area yang akan tercetak */}
      <div 
        id="printable-qr" 
        className="bg-white border-4 border-slate-900 p-6 rounded-xl flex flex-col items-center text-center shadow-sm w-fit print:border-4 print:border-black print:p-0 print:shadow-none"
      >
        {title && (
          <h3 className="text-lg font-extrabold uppercase tracking-tight text-slate-900 mb-1 print:text-xl print:mb-2">
            {title}
          </h3>
        )}
        
        {subtitle && (
          <p className="text-xs font-mono text-slate-500 mb-4 bg-slate-100 px-2 py-0.5 rounded print:bg-transparent print:text-black print:mb-2">
            {subtitle}
          </p>
        )}

        {/* QR IMAGE CONTAINER */}
        <div className="relative bg-white" style={{ width: size, height: size }}>
            {/* Menggunakan img tag untuk kompatibilitas maksimal tanpa library */}
            <img 
                src={qrUrl} 
                alt="Scan untuk Absensi" // Sembunyikan value dari alt text
                className="w-full h-full object-contain mix-blend-multiply"
                crossOrigin="anonymous" // Penting untuk download blob
            />
        </div>

        {/* Tampilan ID Dihapus untuk Keamanan */}
        
        <p className="hidden print:block text-[10px] font-bold mt-4 text-black">
            SCAN UNTUK ABSENSI
        </p>
      </div>

      {/* Action Buttons (Disembunyikan saat print) */}
      {showActions && (
        <div className="flex flex-wrap justify-center gap-2 print:hidden w-full max-w-[300px]">
            {/* Tombol Salin ID dihapus agar ID tidak mudah dicopy */}
            <Button variant="outline" size="sm" onClick={handleDownload} className="flex-1">
                <Download className="h-3.5 w-3.5 mr-2" /> Unduh
            </Button>
            <Button variant="default" size="sm" onClick={handlePrint} className="flex-1 bg-slate-900 text-white hover:bg-slate-800">
                <Printer className="h-3.5 w-3.5 mr-2" /> Cetak
            </Button>
        </div>
      )}
    </div>
  );
}