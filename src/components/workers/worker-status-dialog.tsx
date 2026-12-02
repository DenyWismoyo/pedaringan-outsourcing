"use client";

import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, AlertCircle } from "lucide-react";
import { Worker, WorkerStatus } from "@/types/worker";
import { workerService } from "@/services/workerService";
import { toast } from "sonner";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  worker: Worker | null;
  onSuccess: () => void;
}

export function WorkerStatusDialog({ open, onOpenChange, worker, onSuccess }: Props) {
  const [loading, setLoading] = useState(false);
  const [newStatus, setNewStatus] = useState<WorkerStatus>("inactive");
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");

  const handleSave = async () => {
    if (!worker) return;
    if (!reason) {
        toast.error("Wajib memilih alasan perubahan status.");
        return;
    }

    setLoading(true);
    try {
        await workerService.changeWorkerStatus(worker.id, newStatus, reason, note);
        toast.success(`Status ${worker.fullName} berhasil diperbarui.`);
        onSuccess();
        onOpenChange(false);
        // Reset form
        setReason("");
        setNote("");
    } catch (error) {
        toast.error("Gagal mengubah status.");
    } finally {
        setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-[450px]">
            <DialogHeader>
                <DialogTitle>Ubah Status Kepegawaian</DialogTitle>
                <DialogDescription>
                    Perubahan status akan dicatat dalam riwayat pekerja.
                </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-2">
                <div className="bg-slate-50/80 p-3.5 rounded-xl border border-slate-200 text-sm">
                    <span className="text-slate-500">Pekerja:</span> <span className="font-bold">{worker?.fullName}</span>
                </div>

                <div className="grid gap-2">
                    <Label>Status Baru</Label>
                    <Select onValueChange={(v: WorkerStatus) => setNewStatus(v)} defaultValue={newStatus}>
                        <SelectTrigger>
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="active">Active (Aktif Kembali)</SelectItem>
                            <SelectItem value="inactive">Inactive (Non-Aktif)</SelectItem>
                            <SelectItem value="blacklisted">Blacklist (Daftar Hitam)</SelectItem>
                        </SelectContent>
                    </Select>
                </div>

                <div className="grid gap-2">
                    <Label>Alasan Perubahan</Label>
                    <Select onValueChange={setReason} value={reason}>
                        <SelectTrigger>
                            <SelectValue placeholder="Pilih Alasan..." />
                        </SelectTrigger>
                        <SelectContent>
                            {newStatus === 'active' ? (
                                <>
                                    <SelectItem value="Re-hired">Diperkerjakan Kembali (Re-hire)</SelectItem>
                                    <SelectItem value="Mistake Correction">Koreksi Data</SelectItem>
                                </>
                            ) : (
                                <>
                                    <SelectItem value="Resign">Mengundurkan Diri (Resign)</SelectItem>
                                    <SelectItem value="End of Contract">Habis Kontrak</SelectItem>
                                    <SelectItem value="Terminated">Diberhentikan (PHK/Putus)</SelectItem>
                                    <SelectItem value="Health Issues">Masalah Kesehatan</SelectItem>
                                    <SelectItem value="Disciplinary">Tindakan Indisipliner</SelectItem>
                                    <SelectItem value="Deceased">Meninggal Dunia</SelectItem>
                                    <SelectItem value="Other">Lainnya</SelectItem>
                                </>
                            )}
                        </SelectContent>
                    </Select>
                </div>

                <div className="grid gap-2">
                    <Label>Catatan Tambahan (Opsional)</Label>
                    <Textarea 
                        placeholder="Contoh: Surat resign diterima tanggal..." 
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                    />
                </div>

                {newStatus !== 'active' && (
                    <div className="flex items-center gap-2 p-3 bg-orange-50 text-orange-700 text-xs rounded border border-orange-200">
                        <AlertCircle className="h-4 w-4 shrink-0" />
                        <p>Pekerja ini akan otomatis dilepas dari Unit/SPK saat ini (jika ada).</p>
                    </div>
                )}
            </div>

            <DialogFooter>
                <Button variant="ghost" onClick={() => onOpenChange(false)}>Batal</Button>
                <Button onClick={handleSave} disabled={loading} className={newStatus === 'active' ? "bg-green-600 hover:bg-green-700" : "bg-red-600 hover:bg-red-700"}>
                    {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Simpan Status
                </Button>
            </DialogFooter>
        </DialogContent>
    </Dialog>
  );
}