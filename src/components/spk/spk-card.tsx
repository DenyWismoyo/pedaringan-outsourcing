"use client";

import { SPK } from "@/types/spk";
import { Button } from "@/components/ui/button";
import { Building2, Calendar, Banknote, Trash2, ArrowRight, FileText, Archive, ArchiveRestore, Pencil, MoreVertical } from "lucide-react";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { 
  DropdownMenu, 
  DropdownMenuContent, 
  DropdownMenuItem, 
  DropdownMenuSeparator, 
  DropdownMenuTrigger 
} from "@/components/ui/dropdown-menu";

interface Props {
  spk: SPK;
  onDetail: (id: string) => void;
  onDelete: (id: string) => void;
  onArchive: (id: string) => void;
  onActivate: (id: string) => void;
  onEdit: (spk: SPK) => void;
}

export function SPKCard({ spk, onDetail, onDelete, onArchive, onActivate, onEdit }: Props) {
  const toDate = (val: any): Date | null => {
    if (!val) return null;
    if (val instanceof Date) return val;
    if (val.toDate && typeof val.toDate === 'function') return val.toDate();
    const d = new Date(val);
    return isNaN(d.getTime()) ? null : d;
  };

  const startDateObj = toDate(spk.startDate);
  const endDateObj = toDate(spk.endDate);

  const isExpired = endDateObj ? endDateObj < new Date() : false;
  const isActive = spk.status === 'active' && !isExpired;
  const isArchived = spk.status === 'archived';

  let borderAccent = "border-l-indigo-500";
  let statusPillClass = "status-pill-present";
  let statusLabel = "AKTIF";

  if (isArchived) {
    borderAccent = "border-l-slate-300";
    statusPillClass = "status-pill-alpha";
    statusLabel = "ARSIP";
  } else if (isExpired) {
    borderAccent = "border-l-rose-500";
    statusPillClass = "status-pill-alpha";
    statusLabel = "BERAKHIR";
  } else if (!isActive) {
    borderAccent = "border-l-amber-500";
    statusPillClass = "status-pill-late";
    statusLabel = spk.status.toUpperCase();
  }

  return (
    <div className={`admin-card-interactive border-l-4 ${borderAccent} p-5 flex flex-col justify-between ${isArchived ? 'opacity-85' : ''}`}>
      <div>
        {/* Header Kartu */}
        <div className="flex justify-between items-start mb-3.5 gap-2">
            <div className="flex items-center gap-3 overflow-hidden min-w-0">
                <div className={`p-2.5 rounded-xl shrink-0 border ${isActive ? 'bg-indigo-50/80 text-indigo-600 border-indigo-100' : 'bg-slate-100 text-slate-500 border-slate-200'}`}>
                    <Building2 className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                    <h3 className="font-bold text-slate-800 text-base truncate" title={spk.dinasName}>{spk.dinasName}</h3>
                    <div className="flex items-center gap-1.5 mt-0.5">
                        <FileText className="h-3 w-3 text-slate-400 shrink-0" />
                        <span className="text-[11px] text-slate-500 font-mono bg-slate-100 px-2 py-0.5 rounded-md truncate border border-slate-200/50">
                            {spk.spkNumber}
                        </span>
                    </div>
                </div>
            </div>
            
            {/* Badge Status */}
            <div className="shrink-0">
                <span className={`status-pill text-[10px] font-bold ${statusPillClass}`}>
                    {statusLabel}
                </span>
            </div>
        </div>

        {/* Detail Body */}
        <div className="space-y-3 mb-4">
            <p className="text-xs sm:text-sm font-medium text-slate-600 line-clamp-2 min-h-[38px] leading-relaxed">
                {spk.title}
            </p>
            
            <div className="grid grid-cols-2 gap-2 text-xs text-slate-600 pt-3 border-t border-slate-100">
                <div className="flex flex-col gap-1">
                    <span className="text-slate-400 text-[11px] font-medium flex items-center gap-1">
                        <Calendar className="h-3 w-3 text-slate-400" /> Periode
                    </span>
                    <span className="font-semibold text-slate-700 text-xs">
                        {startDateObj ? format(startDateObj, "dd MMM", { locale: idLocale }) : "-"} 
                        <span className="mx-1 text-slate-300 font-normal">s/d</span> 
                        {endDateObj ? format(endDateObj, "dd MMM yy", { locale: idLocale }) : "-"}
                    </span>
                </div>
                <div className="flex flex-col gap-1 items-end text-right">
                    <span className="text-slate-400 text-[11px] font-medium flex items-center gap-1">
                        <Banknote className="h-3 w-3 text-emerald-500" /> Nilai Kontrak
                    </span>
                    <span className="font-bold text-emerald-700 bg-emerald-50/80 border border-emerald-200/60 px-2 py-0.5 rounded-md text-xs tabular-nums">
                        Rp {spk.contractValue?.toLocaleString("id-ID") || "0"}
                    </span>
                </div>
            </div>
        </div>
      </div>

      {/* Footer Actions */}
      <div className="flex gap-2 items-center pt-2 border-t border-slate-100">
          <Button 
              variant="outline" 
              size="sm" 
              className="flex-1 h-9 rounded-xl bg-white hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-200 text-slate-700 border-slate-200/80 font-semibold shadow-xs transition-all"
              onClick={() => onDetail(spk.id)}
          >
              Kelola Detail <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
          </Button>

          <DropdownMenu>
              <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="h-9 w-9 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl">
                      <MoreVertical className="h-4 w-4" />
                  </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="rounded-xl shadow-lg border-slate-200">
                  <DropdownMenuItem onClick={() => onEdit(spk)} className="cursor-pointer text-xs font-medium py-2">
                      <Pencil className="mr-2 h-4 w-4 text-indigo-600" /> Edit Info
                  </DropdownMenuItem>
                  
                  {isArchived ? (
                      <DropdownMenuItem onClick={() => onActivate(spk.id)} className="cursor-pointer text-xs font-medium py-2">
                          <ArchiveRestore className="mr-2 h-4 w-4 text-emerald-600" /> Aktifkan Kembali
                      </DropdownMenuItem>
                  ) : (
                      <DropdownMenuItem onClick={() => onArchive(spk.id)} className="cursor-pointer text-xs font-medium py-2">
                          <Archive className="mr-2 h-4 w-4 text-slate-500" /> Arsipkan
                      </DropdownMenuItem>
                  )}
                  
                  <DropdownMenuSeparator />
                  
                  <DropdownMenuItem 
                      className="cursor-pointer text-xs font-medium py-2 text-rose-600 focus:text-rose-600 focus:bg-rose-50"
                      onClick={(e) => {
                          e.stopPropagation();
                          onDelete(spk.id);
                      }}
                  >
                      <Trash2 className="mr-2 h-4 w-4" /> Hapus Permanen
                  </DropdownMenuItem>
              </DropdownMenuContent>
          </DropdownMenu>
      </div>
    </div>
  );
}