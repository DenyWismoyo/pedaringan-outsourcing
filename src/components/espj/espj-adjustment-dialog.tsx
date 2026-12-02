"use client";

import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PayrollRow, PayrollAdjustment } from "@/types/payroll";
import { Calculator, AlertCircle, Info } from "lucide-react";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  worker: PayrollRow | null;
  onSave: (workerId: string, adjustment: PayrollAdjustment) => void;
}

export function ESPJAdjustmentDialog({ open, onOpenChange, worker, onSave }: Props) {
  // State untuk potongan yang sinkron dengan Excel Import
  const [angsuran, setAngsuran] = useState(0);
  
  // State BPJS Manual
  const [overrideBpjs, setOverrideBpjs] = useState(false);
  const [manualBpjsKes, setManualBpjsKes] = useState(0);
  const [manualBpjsTk, setManualBpjsTk] = useState(0);

  const [keterangan, setKeterangan] = useState("");

  // Load data saat dialog dibuka
  useEffect(() => {
    if (worker && open) {
      setAngsuran(worker.adjustments.angsuran || 0);
      setKeterangan(worker.adjustments.keterangan || "");

      // Cek apakah BPJS di-override sebelumnya
      const hasManualBpjs = worker.adjustments.bpjsKes !== undefined || worker.adjustments.bpjsTk !== undefined;
      setOverrideBpjs(hasManualBpjs);
      
      if (hasManualBpjs) {
        setManualBpjsKes(worker.adjustments.bpjsKes ?? worker.bpjsKes);
        setManualBpjsTk(worker.adjustments.bpjsTk ?? worker.bpjsTk);
      } else {
        // Default ke nilai kalkulasi sistem
        setManualBpjsKes(worker.bpjsKes);
        setManualBpjsTk(worker.bpjsTk);
      }
    }
  }, [worker, open]);

  const handleSave = () => {
    if (!worker) return;
    
    const adjustmentData: PayrollAdjustment = {
      kasbon: 0,   // Set 0 (Sudah dihapus dari Excel)
      denda: 0,    // Set 0 (Sudah dihapus dari Excel)
      lainnya: 0,  // Set 0 (Sudah dihapus dari Excel)
      angsuran: Number(angsuran),
      keterangan
    };

    if (overrideBpjs) {
        adjustmentData.bpjsKes = Number(manualBpjsKes);
        adjustmentData.bpjsTk = Number(manualBpjsTk);
    } else {
        adjustmentData.bpjsKes = undefined;
        adjustmentData.bpjsTk = undefined;
    }

    onSave(worker.id, adjustmentData);
    onOpenChange(false);
  };

  const currentBpjsKes = overrideBpjs ? Number(manualBpjsKes) : (worker?.bpjsKes || 0);
  const currentBpjsTk = overrideBpjs ? Number(manualBpjsTk) : (worker?.bpjsTk || 0);
  
  // Total Potongan
  const totalPotongan = Number(angsuran) + currentBpjsKes + currentBpjsTk;
  const estimasiNet = (worker?.salarySource || 0) + (worker?.insentif || 0) - totalPotongan;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[450px]">
        <DialogHeader>
          <DialogTitle>Penyesuaian Manual Gaji</DialogTitle>
          <DialogDescription>
            Atur potongan BPJS & Angsuran untuk <b>{worker?.name}</b> jika berbeda dari nilai Excel.
          </DialogDescription>
        </DialogHeader>
        
        <div className="grid gap-5 py-4 max-h-[60vh] overflow-y-auto px-1">
          
          {/* INFORMASI GAJI DASAR */}
          <div className="bg-blue-50 p-3 rounded-lg border border-blue-100 flex justify-between items-center">
             <span className="text-blue-700 font-medium text-sm">Gaji Pokok (Pendapatan)</span>
             <span className="font-bold text-blue-900 text-lg">Rp {((worker?.salarySource || 0) + (worker?.insentif || 0)).toLocaleString('id-ID')}</span>
          </div>

          {/* SECTION BPJS */}
          <div className="space-y-3">
             <div className="flex items-center justify-between border-b pb-2">
                <Label className="font-bold text-slate-800">Komponen Potongan BPJS</Label>
                <div className="flex items-center gap-2">
                    <input 
                        type="checkbox" 
                        id="overrideBpjs" 
                        checked={overrideBpjs} 
                        onChange={e => setOverrideBpjs(e.target.checked)}
                        className="rounded border-gray-300 text-blue-600 focus:ring-blue-500 h-4 w-4"
                    />
                    <label htmlFor="overrideBpjs" className="text-xs text-slate-500 cursor-pointer select-none">
                        Sesuaikan Manual
                    </label>
                </div>
             </div>

             <div className="grid gap-3">
                <div className="grid grid-cols-3 items-center gap-2">
                    <Label className="text-xs text-slate-600 col-span-1">BPJS Kesehatan (1%)</Label>
                    <div className="relative col-span-2">
                        <span className="absolute left-3 top-2 text-xs text-slate-400">Rp</span>
                        <Input 
                            type="number" 
                            className={`pl-8 h-9 text-sm ${overrideBpjs ? 'bg-white border-blue-300' : 'bg-slate-50 text-slate-500 border-dashed'}`}
                            value={manualBpjsKes}
                            onChange={e => setManualBpjsKes(Number(e.target.value))}
                            disabled={!overrideBpjs}
                        />
                    </div>
                </div>
                <div className="grid grid-cols-3 items-center gap-2">
                    <Label className="text-xs text-slate-600 col-span-1">JHT (BPJS TK)</Label>
                    <div className="relative col-span-2">
                        <span className="absolute left-3 top-2 text-xs text-slate-400">Rp</span>
                        <Input 
                            type="number" 
                            className={`pl-8 h-9 text-sm ${overrideBpjs ? 'bg-white border-blue-300' : 'bg-slate-50 text-slate-500 border-dashed'}`}
                            value={manualBpjsTk}
                            onChange={e => setManualBpjsTk(Number(e.target.value))}
                            disabled={!overrideBpjs}
                        />
                    </div>
                </div>
             </div>
             
             {!overrideBpjs && (
                 <div className="bg-slate-50 p-2 rounded flex items-start gap-2 mt-1">
                     <Info className="h-4 w-4 text-blue-400 shrink-0 mt-0.5" />
                     <p className="text-[10px] text-slate-500 leading-tight">
                        Secara bawaan, nilai akan ditarik dari hasil kalkulasi sistem (1%) atau dari kolom sinkronisasi Excel.
                     </p>
                 </div>
             )}
          </div>

          {/* SECTION VARIABEL (HANYA ANGSURAN) */}
          <div className="space-y-3 mt-2">
            <Label className="font-bold text-slate-800 border-b pb-2 block">Potongan Koperasi</Label>
            <div className="grid grid-cols-3 items-center gap-2">
                <Label className="text-xs text-red-600 col-span-1">Angsuran Kokarda</Label>
                <div className="relative col-span-2">
                    <span className="absolute left-3 top-2 text-xs text-slate-400">Rp</span>
                    <Input 
                        type="number" 
                        className="pl-8 h-9 text-red-700 font-medium bg-red-50/50 border-red-200 focus:border-red-400" 
                        value={angsuran} 
                        onChange={e => setAngsuran(Number(e.target.value))} 
                        placeholder="0"
                    />
                </div>
            </div>
          </div>

          {/* SECTION CATATAN */}
          <div className="grid gap-2 mt-2">
            <Label className="text-slate-800 font-bold">Catatan Slip Gaji</Label>
            <Textarea 
                placeholder="Keterangan opsional..." 
                className="h-16 text-xs bg-slate-50"
                value={keterangan}
                onChange={e => setKeterangan(e.target.value)}
            />
          </div>

          {/* TOTAL THP */}
          <div className="bg-slate-900 text-white p-4 rounded-xl flex justify-between items-center shadow-lg mt-2">
             <div className="text-xs text-slate-300">
                <p>Estimasi Diterima</p>
                <p className="font-medium text-slate-100">Take Home Pay</p>
             </div>
             <span className="text-2xl font-bold text-green-400">Rp {estimasiNet.toLocaleString('id-ID')}</span>
          </div>

        </div>

        <DialogFooter>
          <Button onClick={handleSave} className="w-full bg-blue-600 hover:bg-blue-700">
            <Calculator className="mr-2 h-4 w-4" /> Simpan Penyesuaian
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}