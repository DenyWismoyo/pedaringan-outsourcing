// LOKASI FILE: src/components/legal/legal-form-dialog.tsx
"use client";

import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, UploadCloud, Plus } from "lucide-react";
import { CompanyDocument } from "@/types/company-document";
import { toast } from "sonner";

interface Props {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onSuccess: (data: any, file: File | undefined) => Promise<void>;
  docToEdit?: CompanyDocument | null;
}

export function LegalFormDialog({ open: controlledOpen, onOpenChange, onSuccess, docToEdit }: Props) {
  const [internalOpen, setInternalOpen] = useState(false);
  const isOpen = controlledOpen !== undefined ? controlledOpen : internalOpen;
  const setOpen = onOpenChange || setInternalOpen;

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [hasExpiry, setHasExpiry] = useState(true);
  const [selectedFile, setSelectedFile] = useState<File | undefined>(undefined);

  const { register, handleSubmit, reset, setValue } = useForm();

  useEffect(() => {
    if (isOpen) {
      if (docToEdit) {
        setValue("title", docToEdit.title);
        setValue("docNumber", docToEdit.docNumber);
        setValue("issuer", docToEdit.issuer);
        setValue("category", docToEdit.category);
        setValue("notes", docToEdit.notes);
        
        // Handle Dates
        if (docToEdit.issueDate) {
            setValue("issueDate", new Date(docToEdit.issueDate).toISOString().split('T')[0]);
        }
        
        setHasExpiry(docToEdit.hasExpiry);
        if (docToEdit.hasExpiry && docToEdit.expiryDate) {
            setValue("expiryDate", new Date(docToEdit.expiryDate).toISOString().split('T')[0]);
        } else {
            setValue("expiryDate", "");
        }
      } else {
        reset();
        setHasExpiry(true);
        setSelectedFile(undefined);
      }
    }
  }, [isOpen, docToEdit, setValue, reset]);

  const onSubmit = async (data: any) => {
    // Validasi File (Wajib jika baru)
    if (!docToEdit && !selectedFile) {
        toast.error("Mohon upload dokumen (PDF/Gambar)");
        return;
    }

    setIsSubmitting(true);
    try {
        const formattedData = {
            ...data,
            hasExpiry: hasExpiry,
            issueDate: new Date(data.issueDate),
            expiryDate: hasExpiry && data.expiryDate ? new Date(data.expiryDate) : null,
        };

        await onSuccess(formattedData, selectedFile);
        setOpen(false);
        reset();
    } catch (error) {
        console.error(error);
        toast.error("Gagal menyimpan dokumen");
    } finally {
        setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={setOpen}>
      {!onOpenChange && (
        <DialogTrigger asChild>
            <Button className="bg-blue-600 hover:bg-blue-700">
                <Plus className="mr-2 h-4 w-4" /> Upload Dokumen
            </Button>
        </DialogTrigger>
      )}
      
      <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{docToEdit ? "Edit Dokumen Legalitas" : "Upload Dokumen Baru"}</DialogTitle>
        </DialogHeader>
        
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 py-2">
            
            {/* FILE UPLOAD AREA */}
            <div className="border-2 border-dashed border-slate-300 rounded-lg p-6 bg-slate-50 flex flex-col items-center justify-center text-center">
                <input 
                    type="file" 
                    id="fileUpload" 
                    className="hidden" 
                    accept=".pdf,.jpg,.jpeg,.png"
                    onChange={(e) => setSelectedFile(e.target.files?.[0])}
                />
                
                {selectedFile ? (
                    <div className="flex items-center gap-2 text-green-600 bg-green-50 px-3 py-2 rounded-md">
                        <UploadCloud className="h-5 w-5" />
                        <span className="text-sm font-medium truncate max-w-[200px]">{selectedFile.name}</span>
                        <Button type="button" variant="ghost" size="sm" onClick={() => setSelectedFile(undefined)} className="text-red-500 h-6 w-6 p-0 ml-2">x</Button>
                    </div>
                ) : docToEdit ? (
                    <div className="space-y-2">
                        <p className="text-sm text-slate-500">File saat ini: <a href={docToEdit.fileUrl} target="_blank" className="text-blue-600 underline truncate">{docToEdit.fileName}</a></p>
                        <Label htmlFor="fileUpload" className="cursor-pointer text-xs bg-white border border-slate-200 px-3 py-1.5 rounded-lg hover:bg-slate-50 shadow-xs">
                            Ganti File (Opsional)
                        </Label>
                    </div>
                ) : (
                    <label htmlFor="fileUpload" className="cursor-pointer flex flex-col items-center gap-2">
                        <div className="p-3 bg-blue-100 rounded-full text-blue-600">
                            <UploadCloud className="h-6 w-6" />
                        </div>
                        <div>
                            <p className="text-sm font-medium text-slate-700">Klik untuk upload file</p>
                            <p className="text-xs text-slate-400">PDF, JPG, PNG (Max 5MB)</p>
                        </div>
                    </label>
                )}
            </div>

            <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                    <Label>Kategori Dokumen</Label>
                    <Select onValueChange={(val) => setValue("category", val)} defaultValue={docToEdit?.category}>
                        <SelectTrigger>
                            <SelectValue placeholder="Pilih Kategori" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="legal_basic">Legalitas Dasar (Akta/NIB)</SelectItem>
                            <SelectItem value="operational">Izin Operasional (Disnaker/Polri)</SelectItem>
                            <SelectItem value="hr">Ketenagakerjaan (BPJS/WLK)</SelectItem>
                            <SelectItem value="finance">Keuangan & Pajak</SelectItem>
                            <SelectItem value="iso">Sertifikasi ISO</SelectItem>
                            <SelectItem value="other">Lainnya</SelectItem>
                        </SelectContent>
                    </Select>
                </div>
                <div className="grid gap-2">
                    <Label>Nomor Dokumen</Label>
                    <Input placeholder="Nomor SK / Surat" {...register("docNumber", { required: true })} />
                </div>
            </div>

            <div className="grid gap-2">
                <Label>Nama Dokumen</Label>
                <Input placeholder="Contoh: Surat Izin Operasional Disnaker 2024" {...register("title", { required: true })} />
            </div>

            <div className="grid gap-2">
                <Label>Instansi Penerbit</Label>
                <Input placeholder="Contoh: DPMPTSP Prov. Jateng" {...register("issuer", { required: true })} />
            </div>

            {/* DATES SECTION */}
            <div className="bg-yellow-50 p-4 rounded-lg border border-yellow-100 space-y-4">
                <div className="flex items-center justify-between">
                    <Label className="text-yellow-800">Masa Berlaku</Label>
                    <div className="flex items-center space-x-2">
                        <Checkbox id="hasExpiry" checked={!hasExpiry} onCheckedChange={(c) => setHasExpiry(!c)} />
                        <label htmlFor="hasExpiry" className="text-xs font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 text-slate-600">
                            Berlaku Selamanya (Tidak Ada Expired)
                        </label>
                    </div>
                </div>
                
                <div className="grid grid-cols-2 gap-4">
                    <div className="grid gap-2">
                        <Label className="text-xs">Tanggal Terbit</Label>
                        <Input type="date" {...register("issueDate", { required: true })} className="bg-white" />
                    </div>
                    <div className="grid gap-2">
                        <Label className="text-xs">Tanggal Berakhir</Label>
                        <Input 
                            type="date" 
                            {...register("expiryDate", { required: hasExpiry })} 
                            disabled={!hasExpiry} 
                            className="bg-white disabled:bg-slate-100 disabled:text-slate-400" 
                        />
                    </div>
                </div>
            </div>

            <div className="grid gap-2">
                <Label>Catatan Tambahan</Label>
                <Textarea placeholder="Lokasi penyimpanan asli, atau keterangan lain..." {...register("notes")} />
            </div>

            <Button type="submit" disabled={isSubmitting} className="w-full bg-blue-600 hover:bg-blue-700">
                {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Simpan Dokumen
            </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}