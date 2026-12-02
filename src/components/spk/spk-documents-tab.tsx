// LOKASI FILE: src/components/spk/spk-documents-tab.tsx
"use client";

import { useState } from "react";
import { SPK, SPKDocument } from "@/types/spk";
import { spkService } from "@/services/spkService";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { FileText, ExternalLink, Trash2, Plus } from "lucide-react";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { toast } from "sonner";

interface Props {
  spk: SPK;
  onUpdate: () => void;
}

export function SPKDocumentsTab({ spk, onUpdate }: Props) {
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [docName, setDocName] = useState("");
  const [docUrl, setDocUrl] = useState("");
  const [docType, setDocType] = useState<"contract" | "addendum" | "bast" | "other">("contract");

  // Helper untuk menangani tanggal dari Firebase (Timestamp) atau Date biasa
  const formatDate = (dateInput: any) => {
    if (!dateInput) return "-";
    // Cek apakah ini Timestamp dari Firebase (punya seconds)
    const dateObj = dateInput.seconds 
      ? new Date(dateInput.seconds * 1000) 
      : new Date(dateInput);
      
    return format(dateObj, "dd MMM yyyy", { locale: idLocale });
  };

  const handleAddDoc = async () => {
    if (!docName || !docUrl) {
        toast.error("Nama dan Link dokumen wajib diisi");
        return;
    }

    const newDoc: SPKDocument = {
        id: crypto.randomUUID(),
        name: docName,
        url: docUrl,
        type: docType,
        uploadedAt: new Date()
    };

    const updatedDocs = [...spk.documents, newDoc];

    try {
        await spkService.updateSPK(spk.id, { documents: updatedDocs });
        toast.success("Dokumen ditambahkan");
        setIsAddOpen(false);
        setDocName(""); setDocUrl("");
        onUpdate();
    } catch (e) {
        toast.error("Gagal menyimpan");
    }
  };

  const handleDelete = async (docId: string) => {
    if(!confirm("Hapus dokumen ini?")) return;
    const updatedDocs = spk.documents.filter(d => d.id !== docId);
    try {
        await spkService.updateSPK(spk.id, { documents: updatedDocs });
        toast.success("Dokumen dihapus");
        onUpdate();
    } catch (e) {
        toast.error("Gagal menghapus");
    }
  };

  return (
    <Card>
        <CardHeader className="flex flex-row items-center justify-between">
            <div>
                <CardTitle>Arsip Digital</CardTitle>
                <CardDescription>Simpan link Google Drive atau URL file terkait kontrak ini.</CardDescription>
            </div>
            <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
                <DialogTrigger asChild>
                    <Button variant="outline"><Plus className="mr-2 h-4 w-4" /> Tambah Dokumen</Button>
                </DialogTrigger>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Input Dokumen Baru</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4 py-2">
                        <div className="grid gap-2">
                            <Label>Jenis Dokumen</Label>
                            <Select onValueChange={(val: any) => setDocType(val)} defaultValue="contract">
                                <SelectTrigger>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="contract">Kontrak Utama / SPK</SelectItem>
                                    <SelectItem value="addendum">Addendum</SelectItem>
                                    <SelectItem value="bast">Berita Acara (BAST)</SelectItem>
                                    <SelectItem value="other">Lainnya</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid gap-2">
                            <Label>Nama Dokumen</Label>
                            <Input placeholder="Contoh: Scan SPK Tanda Tangan Basah" value={docName} onChange={e => setDocName(e.target.value)} />
                        </div>
                        <div className="grid gap-2">
                            <Label>Link File (URL)</Label>
                            <Input placeholder="https://drive.google.com/..." value={docUrl} onChange={e => setDocUrl(e.target.value)} />
                        </div>
                        <Button onClick={handleAddDoc} className="w-full">Simpan Arsip</Button>
                    </div>
                </DialogContent>
            </Dialog>
        </CardHeader>
        <CardContent>
            <div className="space-y-2">
                {spk.documents.length === 0 ? (
                    <p className="text-center text-slate-500 py-8 italic">Belum ada dokumen yang diarsipkan.</p>
                ) : (
                    spk.documents.map((doc) => (
                        <div key={doc.id} className="flex items-center justify-between p-3.5 border border-slate-200/90 rounded-xl hover:bg-slate-50/80 transition-colors shadow-xs">
                            <div className="flex items-center gap-3">
                                <div className={`p-2 rounded-lg ${
                                    doc.type === 'contract' ? 'bg-blue-100 text-blue-600' : 
                                    doc.type === 'bast' ? 'bg-green-100 text-green-600' : 'bg-slate-100 text-slate-600'
                                }`}>
                                    <FileText className="h-5 w-5" />
                                </div>
                                <div>
                                    <p className="font-medium text-slate-800">{doc.name}</p>
                                    {/* Gunakan fungsi formatDate yang baru kita buat */}
                                    <p className="text-xs text-slate-500">
                                        {doc.type.toUpperCase()} • {formatDate(doc.uploadedAt)}
                                    </p>
                                </div>
                            </div>
                            <div className="flex gap-2">
                                <Button variant="ghost" size="sm" asChild className="text-blue-600">
                                    <a href={doc.url} target="_blank" rel="noopener noreferrer">
                                        <ExternalLink className="h-4 w-4 mr-1" /> Buka
                                    </a>
                                </Button>
                                <Button variant="ghost" size="icon" onClick={() => handleDelete(doc.id)} className="text-red-400 hover:text-red-600">
                                    <Trash2 className="h-4 w-4" />
                                </Button>
                            </div>
                        </div>
                    ))
                )}
            </div>
        </CardContent>
    </Card>
  );
}