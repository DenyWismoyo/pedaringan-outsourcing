// LOKASI FILE: src/components/workers/worker-bulk-edit-dialog.tsx
"use client";

import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, Users, Save, Briefcase, ChevronRight } from "lucide-react";
import { workerService } from "@/services/workerService";
import { settingsService, JobPosition } from "@/services/settingsService";
import { spkService } from "@/services/spkService";
import { SPK } from "@/types/spk";
import { toast } from "sonner";

interface Props {
  selectedIds: string[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

export function WorkerBulkEditDialog({ selectedIds, open, onOpenChange, onSuccess }: Props) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activeTab, setActiveTab] = useState<"general" | "assign">("general");
  
  // Field yang akan diedit (General)
  const [newUnit, setNewUnit] = useState("");
  const [newPosition, setNewPosition] = useState("");
  const [newStatus, setNewStatus] = useState<string>("no_change");

  // Field Assignment SPK
  const [targetSpkId, setTargetSpkId] = useState("");
  const [targetReqId, setTargetReqId] = useState(""); // Jabatan di SPK
  const [selectedSpk, setSelectedSpk] = useState<SPK | null>(null);

  // Master Data
  const [positions, setPositions] = useState<JobPosition[]>([]);
  const [existingUnits, setExistingUnits] = useState<string[]>([]);
  const [spkList, setSpkList] = useState<SPK[]>([]);

  useEffect(() => {
    if (open) {
      // Reset Form
      setNewUnit("");
      setNewPosition("");
      setNewStatus("no_change");
      setTargetSpkId("");
      setTargetReqId("");
      setSelectedSpk(null);
      setActiveTab("general");

      // Load Master Data
      const loadData = async () => {
        const [settings, workers, spks] = await Promise.all([
            settingsService.getSettings(),
            workerService.getWorkers(),
            spkService.getSPK()
        ]);
        if (settings.jobPositions) setPositions(settings.jobPositions);
        
        const units = Array.from(new Set(workers.map(w => w.unit).filter(Boolean))).sort();
        setExistingUnits(units);

        setSpkList(spks.filter(s => s.status === 'active'));
      };
      loadData();
    }
  }, [open]);

  // Handle Pilih SPK untuk Assignment
  useEffect(() => {
    if (targetSpkId) {
        const spk = spkList.find(s => s.id === targetSpkId) || null;
        setSelectedSpk(spk);
        setTargetReqId(""); // Reset jabatan saat ganti SPK
    }
  }, [targetSpkId, spkList]);

  const handleSaveGeneral = async () => {
    if (!newUnit && !newPosition && newStatus === "no_change") {
        toast.warning("Tidak ada perubahan yang dipilih.");
        return;
    }

    if (!confirm(`Ubah data untuk ${selectedIds.length} pekerja terpilih?`)) return;

    setIsSubmitting(true);
    try {
        const updates: any = {};
        if (newUnit) {
            updates.unit = newUnit;
            updates.assignedUnitId = null;
            updates.assignedUnitName = null;
        }
        if (newPosition) updates.position = newPosition;
        if (newStatus !== "no_change") updates.status = newStatus;

        await workerService.updateWorkersBatch(selectedIds, updates);
        
        toast.success("Update massal berhasil!");
        onSuccess();
        onOpenChange(false);
    } catch (e) {
        toast.error("Gagal update");
    } finally {
        setIsSubmitting(false);
    }
  };

  const handleAssignSPK = async () => {
    if (!targetSpkId || !targetReqId) {
        toast.error("Pilih Lokasi SPK dan Jabatan.");
        return;
    }

    if (!confirm(`Tugaskan ${selectedIds.length} personil ke ${selectedSpk?.dinasName}? \n\nStatus mereka akan berubah menjadi 'On Duty'.`)) return;

    setIsSubmitting(true);
    try {
        // Gunakan fungsi assign batch
        const promises = selectedIds.map(id => 
            spkService.assignWorkerToSPK(targetSpkId, id, targetReqId)
        );
        await Promise.all(promises);
        
        toast.success(`Berhasil menugaskan ${selectedIds.length} personil.`);
        onSuccess();
        onOpenChange(false);
    } catch (e) {
        toast.error("Gagal penugasan");
    } finally {
        setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[550px]">
        <DialogHeader>
          <div className="flex items-center gap-2 text-blue-600 mb-1">
            <Users className="h-6 w-6" />
            <DialogTitle>Aksi Massal ({selectedIds.length} Terpilih)</DialogTitle>
          </div>
          <DialogDescription>
            Pilih tindakan yang ingin dilakukan untuk data terpilih.
          </DialogDescription>
        </DialogHeader>

        {/* TAB NAVIGASI */}
        <div className="flex border-b border-slate-200 mb-4">
            <button 
                onClick={() => setActiveTab("general")}
                className={`flex-1 py-2 text-sm font-medium border-b-2 transition-colors ${
                    activeTab === "general" ? "border-blue-600 text-blue-600" : "border-transparent text-slate-500 hover:text-slate-700"
                }`}
            >
                Edit Data Umum
            </button>
            <button 
                onClick={() => setActiveTab("assign")}
                className={`flex-1 py-2 text-sm font-medium border-b-2 transition-colors ${
                    activeTab === "assign" ? "border-green-600 text-green-600" : "border-transparent text-slate-500 hover:text-slate-700"
                }`}
            >
                Penugasan Proyek
            </button>
        </div>

        {activeTab === "general" ? (
            <div className="grid gap-5 py-2">
                {/* 1. UBAH UNIT */}
                <div className="space-y-2">
                    <Label>Pindahkan ke Unit Baru</Label>
                    <div className="relative">
                        <Input 
                            placeholder="Ketik nama unit atau pilih..." 
                            list="unit-bulk-suggestions"
                            value={newUnit}
                            onChange={e => setNewUnit(e.target.value)}
                            className="bg-blue-50/50 border-blue-200 focus:border-blue-400"
                        />
                        <datalist id="unit-bulk-suggestions">
                            {existingUnits.map((u, i) => <option key={i} value={u} />)}
                        </datalist>
                    </div>
                </div>

                {/* 2. UBAH JABATAN */}
                <div className="space-y-2">
                    <Label>Ubah Jabatan / Posisi</Label>
                    <Select onValueChange={setNewPosition} value={newPosition}>
                        <SelectTrigger className="bg-slate-50">
                            <SelectValue placeholder="-- Jangan Ubah --" />
                        </SelectTrigger>
                        <SelectContent>
                            {positions.map(p => (
                                <SelectItem key={p.id} value={p.title}>{p.title}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>

                {/* 3. UBAH STATUS */}
                <div className="space-y-2">
                    <Label>Update Status Kepegawaian</Label>
                    <Select onValueChange={setNewStatus} value={newStatus}>
                        <SelectTrigger className="bg-slate-50">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="no_change">-- Jangan Ubah --</SelectItem>
                            <SelectItem value="active">Aktif</SelectItem>
                            <SelectItem value="inactive">Non-Aktif / Resign</SelectItem>
                            <SelectItem value="blacklisted">Blacklist</SelectItem>
                        </SelectContent>
                    </Select>
                </div>
            </div>
        ) : (
            <div className="grid gap-5 py-2">
                <div className="bg-green-50 p-3 rounded-lg text-sm text-green-800 border border-green-200">
                    <p className="font-bold flex items-center gap-2"><Briefcase className="h-4 w-4" /> Penugasan Massal</p>
                    <p className="mt-1">Pindahkan personil terpilih ke dalam kontrak SPK aktif. Status mereka akan otomatis menjadi <b>"On Duty"</b>.</p>
                </div>

                <div className="space-y-2">
                    <Label>Pilih Lokasi / SPK</Label>
                    <Select onValueChange={setTargetSpkId} value={targetSpkId}>
                        <SelectTrigger className="bg-white border-green-300">
                            <SelectValue placeholder="Pilih Proyek..." />
                        </SelectTrigger>
                        <SelectContent>
                            {spkList.map(s => (
                                <SelectItem key={s.id} value={s.id}>{s.dinasName} - {s.title}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>

                <div className="space-y-2">
                    <Label>Pilih Posisi dalam SPK</Label>
                    <Select onValueChange={setTargetReqId} value={targetReqId} disabled={!targetSpkId}>
                        <SelectTrigger className="bg-white">
                            <SelectValue placeholder={!targetSpkId ? "Pilih SPK dulu..." : "Pilih Jabatan..."} />
                        </SelectTrigger>
                        <SelectContent>
                            {selectedSpk?.requirements.map(r => (
                                <SelectItem key={r.id} value={r.id}>
                                    {r.title} (Kuota: {r.quota})
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
            </div>
        )}

        <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>Batal</Button>
            
            {activeTab === "general" ? (
                <Button onClick={handleSaveGeneral} disabled={isSubmitting} className="bg-blue-600 hover:bg-blue-700">
                    {isSubmitting ? <Loader2 className="animate-spin mr-2 h-4 w-4" /> : <Save className="mr-2 h-4 w-4" />}
                    Simpan Perubahan
                </Button>
            ) : (
                <Button onClick={handleAssignSPK} disabled={isSubmitting || !targetReqId} className="bg-green-600 hover:bg-green-700">
                    {isSubmitting ? <Loader2 className="animate-spin mr-2 h-4 w-4" /> : <ChevronRight className="mr-2 h-4 w-4" />}
                    Proses Penugasan
                </Button>
            )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}