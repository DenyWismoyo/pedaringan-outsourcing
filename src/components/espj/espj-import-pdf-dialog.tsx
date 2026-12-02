// LOKASI FILE: src/components/espj/espj-import-pdf-dialog.tsx
// Blueprint Komponen UI untuk Upload PDF

"use client";

import { useState, useRef } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { UploadCloud, FileText, CheckCircle2, Loader2, AlertCircle } from "lucide-react";
import { payrollArchiveService } from "@/services/payrollArchiveService";
import { toast } from "sonner";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  spkId: string;
  unitId: string;
  unitName: string;
  month: number;
  year: number;
  onSuccess: (url: string) => void;
}

export function ESPJImportPdfDialog({ open, onOpenChange, spkId, unitId, unitName, month, year, onSuccess }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (!selected) return;

    if (selected.type !== "application/pdf") {
      toast.error("Format file harus PDF");
      return;
    }

    if (selected.size > 10 * 1024 * 1024) { // Limit 10MB
      toast.error("Ukuran file maksimal 10MB");
      return;
    }

    setFile(selected);
  };

  const handleUpload = async () => {
    if (!file || !spkId || !unitId) return;

    setIsUploading(true);
    setProgress(0);

    try {
      const url = await payrollArchiveService.uploadArchive(
        file, spkId, unitId, unitName, month, year,
        (p) => setProgress(Math.round(p))
      );
      
      toast.success("Slip Gaji PDF berhasil diunggah dan diarsipkan.");
      onSuccess(url);
      setTimeout(() => onOpenChange(false), 1000);
    } catch (error) {
      toast.error("Gagal mengunggah PDF");
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(val) => !isUploading && onOpenChange(val)}>
      <DialogContent className="sm:max-w-[450px]">
        <DialogHeader>
          <DialogTitle>Import Slip Gaji (PDF)</DialogTitle>
          <DialogDescription>
            Unggah file PDF rekapitulasi / slip gaji eksternal untuk Unit <b>{unitName}</b> periode {month + 1}/{year}.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 py-4">
          {!file ? (
            <div 
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-slate-300 rounded-xl p-8 flex flex-col items-center justify-center text-center cursor-pointer hover:bg-slate-50 hover:border-blue-400 transition-colors"
            >
              <UploadCloud className="h-10 w-10 text-slate-400 mb-2" />
              <p className="text-sm font-medium text-slate-700">Klik untuk memilih file PDF</p>
              <p className="text-xs text-slate-500 mt-1">Maksimal 10MB</p>
              <input 
                type="file" 
                ref={fileInputRef} 
                className="hidden" 
                accept="application/pdf"
                onChange={handleFileChange}
              />
            </div>
          ) : (
            <div className="border border-blue-200/80 rounded-xl p-4 flex items-center gap-3 bg-blue-50/50 shadow-xs">
              <div className="p-2 bg-red-100 text-red-600 rounded-md">
                <FileText className="h-6 w-6" />
              </div>
              <div className="flex-1 overflow-hidden">
                <p className="text-sm font-medium text-slate-800 truncate">{file.name}</p>
                <p className="text-xs text-slate-500">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
              </div>
              {!isUploading && (
                <Button variant="ghost" size="sm" className="text-slate-400 hover:text-red-500" onClick={() => setFile(null)}>
                  Batal
                </Button>
              )}
            </div>
          )}

          {isUploading && (
            <div className="space-y-2">
              <div className="flex justify-between text-xs text-slate-500">
                <span>Mengunggah...</span>
                <span>{progress}%</span>
              </div>
              <Progress value={progress} className="h-2" />
            </div>
          )}
          
          {progress === 100 && !isUploading && (
            <div className="bg-green-50 text-green-700 p-3 rounded-lg flex items-center gap-2 text-sm">
                <CheckCircle2 className="h-4 w-4" /> PDF Berhasil Diarsipkan
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isUploading}>
            Tutup
          </Button>
          <Button onClick={handleUpload} disabled={!file || isUploading} className="bg-blue-600 hover:bg-blue-700">
            {isUploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <UploadCloud className="mr-2 h-4 w-4" />}
            {isUploading ? "Memproses..." : "Upload PDF"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}