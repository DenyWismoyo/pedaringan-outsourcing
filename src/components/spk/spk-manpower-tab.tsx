// LOKASI FILE: src/components/spk/spk-manpower-tab.tsx
"use client";

import { useState } from "react";
import { SPK, SPKPositionRequirement } from "@/types/spk";
import { spkService } from "@/services/spkService";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Plus, Trash2, Users, Pencil, Loader2 } from "lucide-react";
import { toast } from "sonner";

interface Props {
  spk: SPK;
  onUpdate: () => void;
}

export function SPKManpowerTab({ spk, onUpdate }: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  // State form
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [quota, setQuota] = useState(1);
  const [salary, setSalary] = useState(0);
  const [mealAllowance, setMealAllowance] = useState(0); // State Baru

  const resetForm = () => {
    setTitle("");
    setQuota(1);
    setSalary(0);
    setMealAllowance(0);
    setEditingId(null);
  };

  const handleOpenAdd = () => {
    resetForm();
    setIsOpen(true);
  };

  const handleOpenEdit = (req: SPKPositionRequirement) => {
    setTitle(req.title);
    setQuota(req.quota);
    setSalary(req.salary);
    setMealAllowance(req.mealAllowance || 0);
    setEditingId(req.id);
    setIsOpen(true);
  };

  const handleSave = async () => {
    if (!title || quota < 1 || salary < 0) {
        toast.error("Lengkapi data formasi dengan benar");
        return;
    }

    setIsSubmitting(true);

    try {
        let updatedRequirements;
        const payload = {
            title,
            quota: Number(quota),
            salary: Number(salary),
            mealAllowance: Number(mealAllowance) // Simpan field baru
        };

        if (editingId) {
            updatedRequirements = spk.requirements.map(req => 
                req.id === editingId ? { ...req, ...payload } : req
            );
        } else {
            const newReq: SPKPositionRequirement = {
                id: crypto.randomUUID(),
                ...payload,
                filled: 0 
            };
            updatedRequirements = [...spk.requirements, newReq];
        }

        await spkService.updateSPK(spk.id, { requirements: updatedRequirements });
        toast.success(editingId ? "Data diperbarui" : "Posisi ditambahkan");
        
        setIsOpen(false);
        resetForm();
        onUpdate();
    } catch (e) {
        toast.error("Gagal menyimpan data");
    } finally {
        setIsSubmitting(false);
    }
  };

  const handleDelete = async (reqId: string) => {
    if(!confirm("Hapus formasi jabatan ini?")) return;
    const updatedRequirements = spk.requirements.filter(r => r.id !== reqId);
    try {
        await spkService.updateSPK(spk.id, { requirements: updatedRequirements });
        toast.success("Formasi dihapus");
        onUpdate();
    } catch (e) {
        toast.error("Gagal menghapus");
    }
  };

  // Hitung Total (Asumsi 22 hari kerja untuk estimasi visual)
  const estDays = 26; 
  const totalQuota = spk.requirements.reduce((acc, curr) => acc + curr.quota, 0);
  const totalBudget = spk.requirements.reduce((acc, curr) => {
      const perPerson = curr.salary + ((curr.mealAllowance || 0) * estDays);
      return acc + (curr.quota * perPerson);
  }, 0);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
         <Card className="bg-blue-50 border-blue-100">
            <CardContent className="p-4">
                <p className="text-xs text-blue-600 font-bold uppercase">Total Kebutuhan</p>
                <p className="text-2xl font-bold text-blue-900">{totalQuota} <span className="text-sm font-normal">Orang</span></p>
            </CardContent>
         </Card>
         <Card className="bg-green-50 border-green-100">
            <CardContent className="p-4">
                <p className="text-xs text-green-600 font-bold uppercase">Est. Biaya SDM / Bulan</p>
                <p className="text-2xl font-bold text-green-900">Rp {totalBudget.toLocaleString("id-ID")}</p>
                <p className="text-[10px] text-green-600 mt-1">*Asumsi 26 hari kerja + Gaji Pokok</p>
            </CardContent>
         </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
            <div>
                <CardTitle>Daftar Formasi & Standar Gaji</CardTitle>
                <CardDescription>Atur Gaji Pokok (Bulanan) dan Uang Makan (Harian).</CardDescription>
            </div>
            
            <Dialog open={isOpen} onOpenChange={setIsOpen}>
                <DialogTrigger asChild>
                    <Button onClick={handleOpenAdd}><Plus className="mr-2 h-4 w-4" /> Tambah Posisi</Button>
                </DialogTrigger>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{editingId ? "Edit Komponen Gaji" : "Tambah Kebutuhan Personil"}</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4 py-2">
                        <div className="grid gap-2">
                            <Label>Nama Jabatan</Label>
                            <Input placeholder="Contoh: Security Guard" value={title} onChange={e => setTitle(e.target.value)} />
                        </div>
                        <div className="grid gap-2">
                            <Label>Kuota (Orang)</Label>
                            <Input type="number" min="1" value={quota} onChange={e => setQuota(Number(e.target.value))} />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div className="grid gap-2">
                                <Label className="text-blue-600">Gaji Pokok (Bulanan)</Label>
                                <Input type="number" min="0" value={salary} onChange={e => setSalary(Number(e.target.value))} />
                            </div>
                            <div className="grid gap-2">
                                <Label className="text-green-600">Uang Makan (Harian)</Label>
                                <Input type="number" min="0" value={mealAllowance} onChange={e => setMealAllowance(Number(e.target.value))} />
                            </div>
                        </div>
                        <Button onClick={handleSave} className="w-full" disabled={isSubmitting}>
                            {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            {editingId ? "Simpan Perubahan" : "Simpan Data"}
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
        </CardHeader>
        
        <CardContent>
            <div className="rounded-xl border border-slate-200 overflow-hidden">
                <Table>
                    <TableHeader>
                        <TableRow className="bg-slate-50 border-b border-slate-200">
                            <TableHead>Jabatan</TableHead>
                            <TableHead className="text-center">Kuota</TableHead>
                            <TableHead className="text-right">Gaji Pokok</TableHead>
                            <TableHead className="text-right">Uang Makan/Hari</TableHead>
                        <TableHead className="text-right">Aksi</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {spk.requirements.length === 0 ? (
                        <TableRow>
                            <TableCell colSpan={5} className="text-center text-slate-500 py-8">
                                Belum ada data formasi.
                            </TableCell>
                        </TableRow>
                    ) : (
                        spk.requirements.map((req) => (
                            <TableRow key={req.id}>
                                <TableCell className="font-medium">
                                    <div className="flex items-center gap-2">
                                        <Users className="h-4 w-4 text-slate-400" />
                                        {req.title}
                                    </div>
                                </TableCell>
                                <TableCell className="text-center">
                                    <span className="font-bold">{req.quota}</span> Orang
                                </TableCell>
                                <TableCell className="text-right font-medium">
                                    Rp {req.salary.toLocaleString("id-ID")}
                                </TableCell>
                                <TableCell className="text-right text-slate-600">
                                    Rp {(req.mealAllowance || 0).toLocaleString("id-ID")}
                                </TableCell>
                                <TableCell className="text-right">
                                    <div className="flex justify-end gap-1">
                                        <Button 
                                            variant="ghost" size="icon" className="text-blue-500 hover:bg-blue-50"
                                            onClick={() => handleOpenEdit(req)}
                                        >
                                            <Pencil className="h-4 w-4" />
                                        </Button>
                                        <Button 
                                            variant="ghost" size="icon" onClick={() => handleDelete(req.id)} className="text-red-400 hover:bg-red-50"
                                        >
                                            <Trash2 className="h-4 w-4" />
                                        </Button>
                                    </div>
                                </TableCell>
                            </TableRow>
                        ))
                    )}
                </TableBody>
            </Table>
            </div>
        </CardContent>
      </Card>
    </div>
  );
}