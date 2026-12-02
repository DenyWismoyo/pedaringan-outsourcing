"use client";

import { 
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue 
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Loader2, Calculator, CalendarClock, Briefcase, MapPin } from "lucide-react";
import { SPK } from "@/types/spk";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";

interface Props {
  spkList: SPK[];
  month: string;
  year: string;
  spkId: string;
  unit: string; // New Prop
  availableUnits: string[]; // New Prop
  loading: boolean;
  onMonthChange: (v: string) => void;
  onYearChange: (v: string) => void;
  onSpkChange: (v: string) => void;
  onUnitChange: (v: string) => void; // New Prop
  onGenerate: () => void;
}

export function ESPJFilter({ 
  spkList, month, year, spkId, unit, availableUnits, loading, 
  onMonthChange, onYearChange, onSpkChange, onUnitChange, onGenerate 
}: Props) {
  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-2 w-full max-w-full min-w-0">
      <div className="flex flex-col lg:flex-row flex-wrap items-stretch lg:items-center gap-2.5 w-full min-w-0">
        
        {/* SECTION 1: PERIODE */}
        <div className="flex items-center gap-2 w-full sm:w-auto shrink-0 bg-slate-50 p-1.5 rounded-lg border border-slate-200/80">
            <div className="p-1.5 bg-white rounded-md shadow-xs text-slate-500">
                <CalendarClock className="h-4 w-4" />
            </div>
            <div className="flex items-center gap-1.5">
                <Select value={month} onValueChange={onMonthChange}>
                    <SelectTrigger className="w-[120px] sm:w-[130px] border-none bg-transparent hover:bg-slate-100 focus:ring-0 text-xs font-semibold">
                        <SelectValue placeholder="Bulan" />
                    </SelectTrigger>
                    <SelectContent>
                        {Array.from({ length: 12 }, (_, i) => (
                        <SelectItem key={i} value={i.toString()}>
                            {format(new Date(2024, i, 1), "MMMM", { locale: idLocale })}
                        </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
                <div className="w-px h-6 bg-slate-200 self-center"></div>
                <Select value={year} onValueChange={onYearChange}>
                    <SelectTrigger className="w-[75px] border-none bg-transparent hover:bg-slate-100 focus:ring-0 text-xs font-semibold">
                        <SelectValue placeholder="Tahun" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="2025">2025</SelectItem>
                        <SelectItem value="2026">2026</SelectItem>
                    </SelectContent>
                </Select>
            </div>
        </div>

        {/* SECTION 2: SPK TARGET */}
        <div className="flex-1 min-w-[200px] w-full flex items-center gap-2 bg-slate-50 p-1.5 rounded-lg border border-slate-200/80">
             <div className="p-1.5 bg-white rounded-md shadow-xs text-indigo-600 shrink-0">
                <Briefcase className="h-4 w-4" />
             </div>
             <Select value={spkId} onValueChange={onSpkChange}>
                <SelectTrigger className="w-full border-none bg-transparent hover:bg-slate-100 focus:ring-0 text-slate-700 font-medium text-xs sm:text-sm truncate">
                    <SelectValue placeholder="Pilih Proyek / SPK..." />
                </SelectTrigger>
                <SelectContent>
                    {spkList.map(s => (
                        <SelectItem key={s.id} value={s.id}>
                            {s.dinasName} - {s.title}
                        </SelectItem>
                    ))}
                </SelectContent>
            </Select>
        </div>

        {/* SECTION 3: UNIT FILTER */}
        <div className="w-full lg:w-48 xl:w-56 shrink-0 flex items-center gap-2 bg-slate-50 p-1.5 rounded-lg border border-slate-200/80">
             <div className="p-1.5 bg-white rounded-md shadow-xs text-orange-600 shrink-0">
                <MapPin className="h-4 w-4" />
             </div>
             <Select value={unit} onValueChange={onUnitChange} disabled={!spkId || availableUnits.length === 0}>
                <SelectTrigger className="w-full border-none bg-transparent hover:bg-slate-100 focus:ring-0 text-slate-700 text-xs font-medium">
                    <SelectValue placeholder="Semua Unit" />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value="all">Semua Unit</SelectItem>
                    {availableUnits.map(u => (
                        <SelectItem key={u} value={u}>{u}</SelectItem>
                    ))}
                </SelectContent>
            </Select>
        </div>

        {/* SECTION 4: ACTION BUTTON */}
        <Button 
            onClick={onGenerate} 
            className="w-full lg:w-auto shrink-0 h-10 bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs px-5 font-semibold text-xs rounded-lg"
            disabled={loading}
        >
            {loading ? <Loader2 className="animate-spin mr-2 h-4 w-4" /> : <Calculator className="mr-2 h-4 w-4" />}
            {loading ? "Memproses..." : "Hitung Data"}
        </Button>

      </div>
    </div>
  );
}