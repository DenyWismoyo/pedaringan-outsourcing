"use client";

import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Filter, X, RefreshCw, Briefcase, AlertCircle } from "lucide-react";
import { useState, useEffect } from "react";
import { Worker } from "@/types/worker";

export interface FilterState {
  // Audit Data
  missingPhoto: boolean;
  missingBpjs: boolean;
  missingBank: boolean;
  missingNik: boolean;
  
  // Operasional
  jobPositions: string[];
  skills: string[]; // Bisa dikembangkan jadi array jika multi-select skill
  
  // Masa Kerja
  tenure: "all" | "new_hired" | "senior"; // <3 bulan, >1 tahun
  
  // Ukuran
  shirtSize: string | "all";
  shoeSizeMin: string; // string agar input text kosong bisa
  shoeSizeMax: string;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onApply: (filters: FilterState) => void;
  currentFilters: FilterState;
  availablePositions: string[]; // Dari data unique workers
}

export const DEFAULT_FILTERS: FilterState = {
  missingPhoto: false,
  missingBpjs: false,
  missingBank: false,
  missingNik: false,
  jobPositions: [],
  skills: [],
  tenure: "all",
  shirtSize: "all",
  shoeSizeMin: "",
  shoeSizeMax: ""
};

export function WorkerFilterSheet({ open, onOpenChange, onApply, currentFilters, availablePositions }: Props) {
  const [localFilters, setLocalFilters] = useState<FilterState>(currentFilters);

  // Sync state saat sheet dibuka
  useEffect(() => {
    if (open) setLocalFilters(currentFilters);
  }, [open, currentFilters]);

  const handleReset = () => {
    setLocalFilters(DEFAULT_FILTERS);
  };

  const handleApply = () => {
    onApply(localFilters);
    onOpenChange(false);
  };

  const togglePosition = (pos: string) => {
    setLocalFilters(prev => {
        const current = prev.jobPositions;
        const next = current.includes(pos) 
            ? current.filter(p => p !== pos) 
            : [...current, pos];
        return { ...prev, jobPositions: next };
    });
  };

  // Helper Checkbox Wrapper
  const FilterCheckbox = ({ 
    label, 
    checked, 
    onChange 
  }: { label: string, checked: boolean, onChange: (c: boolean) => void }) => (
    <div className="flex items-center space-x-2">
      <Checkbox id={`filter-${label}`} checked={checked} onCheckedChange={onChange} />
      <label htmlFor={`filter-${label}`} className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer">
        {label}
      </label>
    </div>
  );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-[400px] sm:w-[540px] flex flex-col p-0">
        <SheetHeader className="px-6 py-4 border-b">
          <SheetTitle className="flex items-center gap-2">
            <Filter className="h-5 w-5 text-indigo-600" />
            Filter Lanjutan
          </SheetTitle>
          <SheetDescription>
            Kombinasikan opsi filter untuk menemukan data spesifik.
          </SheetDescription>
        </SheetHeader>

        <ScrollArea className="flex-1 px-6 py-4">
            <div className="space-y-6">
                
                {/* 1. AUDIT KELENGKAPAN DATA */}
                <div className="space-y-3">
                    <Label className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-2">
                        <AlertCircle className="h-3 w-3" /> Audit Kelengkapan Data
                    </Label>
                    <div className="grid grid-cols-2 gap-3">
                        <FilterCheckbox 
                            label="Tanpa Foto Profil" 
                            checked={localFilters.missingPhoto} 
                            onChange={(c) => setLocalFilters(p => ({...p, missingPhoto: c}))} 
                        />
                        <FilterCheckbox 
                            label="Belum Ada BPJS" 
                            checked={localFilters.missingBpjs} 
                            onChange={(c) => setLocalFilters(p => ({...p, missingBpjs: c}))} 
                        />
                        <FilterCheckbox 
                            label="Belum Ada Rekening" 
                            checked={localFilters.missingBank} 
                            onChange={(c) => setLocalFilters(p => ({...p, missingBank: c}))} 
                        />
                        <FilterCheckbox 
                            label="NIK / KTP Kosong" 
                            checked={localFilters.missingNik} 
                            onChange={(c) => setLocalFilters(p => ({...p, missingNik: c}))} 
                        />
                    </div>
                </div>

                <Separator />

                {/* 2. OPERASIONAL & POSISI */}
                <div className="space-y-3">
                    <Label className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-2">
                        <Briefcase className="h-3 w-3" /> Posisi & Masa Kerja
                    </Label>
                    
                    <div className="space-y-2">
                        <Label className="text-xs">Pilih Jabatan (Bisa Lebih dari satu)</Label>
                        <div className="flex flex-wrap gap-2">
                            {availablePositions.map(pos => (
                                <Badge 
                                    key={pos} 
                                    variant={localFilters.jobPositions.includes(pos) ? "default" : "outline"}
                                    className={`cursor-pointer ${localFilters.jobPositions.includes(pos) ? 'bg-indigo-600 hover:bg-indigo-700' : 'hover:bg-slate-100'}`}
                                    onClick={() => togglePosition(pos)}
                                >
                                    {pos}
                                </Badge>
                            ))}
                        </div>
                    </div>

                    <div className="space-y-2 pt-2">
                        <Label className="text-xs">Masa Kerja (Senioritas)</Label>
                        <Select value={localFilters.tenure} onValueChange={(v: any) => setLocalFilters(p => ({...p, tenure: v}))}>
                            <SelectTrigger>
                                <SelectValue placeholder="Semua Masa Kerja" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">Semua</SelectItem>
                                <SelectItem value="new_hired">Pegawai Baru (&lt; 3 Bulan)</SelectItem>
                                <SelectItem value="senior">Pegawai Senior (&gt; 1 Tahun)</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                </div>

                <Separator />

                {/* 3. LOGISTIK / UKURAN */}
                <div className="space-y-3">
                    <Label className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                        Logistik & Seragam
                    </Label>
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1">
                            <Label className="text-xs">Ukuran Baju</Label>
                            <Select value={localFilters.shirtSize} onValueChange={(v) => setLocalFilters(p => ({...p, shirtSize: v}))}>
                                <SelectTrigger>
                                    <SelectValue placeholder="Semua Ukuran" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">Semua</SelectItem>
                                    {["S", "M", "L", "XL", "XXL", "3XL"].map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-1">
                            <Label className="text-xs">Range Sepatu</Label>
                            <div className="flex items-center gap-2">
                                <Input 
                                    type="number" placeholder="Min" className="h-9" 
                                    value={localFilters.shoeSizeMin}
                                    onChange={e => setLocalFilters(p => ({...p, shoeSizeMin: e.target.value}))}
                                />
                                <span className="text-slate-400">-</span>
                                <Input 
                                    type="number" placeholder="Max" className="h-9" 
                                    value={localFilters.shoeSizeMax}
                                    onChange={e => setLocalFilters(p => ({...p, shoeSizeMax: e.target.value}))}
                                />
                            </div>
                        </div>
                    </div>
                </div>

            </div>
        </ScrollArea>

        <SheetFooter className="px-6 py-4 border-t gap-2 sm:justify-between">
            <Button variant="outline" onClick={handleReset} className="w-full sm:w-auto text-red-500 hover:text-red-700 hover:bg-red-50 border-red-200">
                <RefreshCw className="mr-2 h-4 w-4" /> Reset
            </Button>
            <div className="flex gap-2 w-full sm:w-auto">
                <Button variant="ghost" onClick={() => onOpenChange(false)} className="w-full sm:w-auto">Batal</Button>
                <Button onClick={handleApply} className="w-full sm:w-auto bg-indigo-600 hover:bg-indigo-700">Terapkan Filter</Button>
            </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}