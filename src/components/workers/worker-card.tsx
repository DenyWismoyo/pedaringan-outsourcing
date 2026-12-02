// LOKASI FILE: src/components/workers/worker-card.tsx
"use client";

import { Worker } from "@/types/worker";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { MapPin, Phone, Pencil, Trash2, CreditCard, MoreHorizontal, Shirt, Footprints } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface Props {
  worker: Worker;
  onEdit: (worker: Worker) => void;
  onDelete: (id: string) => void;
}

export function WorkerCard({ worker, onEdit, onDelete }: Props) {
  const isInactive = worker.status !== 'active';
  const isBlacklisted = worker.status === 'blacklisted';

  let borderAccent = "border-l-indigo-500";
  if (isBlacklisted) borderAccent = "border-l-rose-600";
  else if (isInactive) borderAccent = "border-l-slate-300";

  return (
    <div className={`admin-card-interactive border-l-4 ${borderAccent} p-4 ${isInactive ? 'opacity-85' : ''}`}>
      <div className="flex items-start justify-between gap-3">
        {/* Info Utama */}
        <div className="flex items-center gap-3 min-w-0">
          <Avatar className="h-12 w-12 rounded-xl border border-slate-200 bg-white shadow-xs shrink-0">
              <AvatarImage src={worker.photoUrl} className="object-cover" />
              <AvatarFallback className="bg-indigo-50 text-indigo-700 font-bold text-sm">
                  {worker.fullName.substring(0, 2).toUpperCase()}
              </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
              <h3 className="font-bold text-slate-800 leading-tight text-sm truncate">{worker.fullName}</h3>
              <p className="text-xs text-slate-500 mt-0.5 font-medium truncate">{worker.position}</p>
              <div className="flex items-center gap-1 mt-1 text-[11px] font-mono text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md w-fit">
                  <CreditCard className="h-3 w-3 text-slate-400" /> {worker.nik}
              </div>
          </div>
        </div>

        {/* Menu Aksi */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg shrink-0">
                  <MoreHorizontal className="h-4 w-4" />
              </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="rounded-xl shadow-lg border-slate-200">
              <DropdownMenuItem onClick={() => onEdit(worker)} className="cursor-pointer text-xs font-medium py-2">
                  <Pencil className="mr-2 h-3.5 w-3.5 text-indigo-600" /> Edit Data
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onDelete(worker.id)} className="cursor-pointer text-xs font-medium py-2 text-rose-600 hover:text-rose-700 focus:text-rose-700">
                  <Trash2 className="mr-2 h-3.5 w-3.5" /> Hapus
              </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="mt-3.5 pt-3 border-t border-slate-100 grid grid-cols-2 gap-2 text-xs">
          <div className="flex items-center gap-1.5 text-slate-600 truncate">
              <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              <span className="truncate font-medium">{worker.unit || "Unit belum set"}</span>
          </div>
          <div className="flex items-center gap-1.5 text-slate-600 truncate">
              <Phone className={`h-3.5 w-3.5 shrink-0 ${!worker.phone ? 'text-rose-400' : 'text-slate-400'}`} />
              {worker.phone ? (
                  <span className="font-medium">{worker.phone}</span>
              ) : (
                  <span className="text-rose-600 font-medium italic text-[10px] bg-rose-50 px-1.5 py-0.5 rounded border border-rose-100">
                      Belum ada No. HP
                  </span>
              )}
          </div>
      </div>

      {/* Info Ukuran */}
      <div className="mt-2.5 flex gap-2 text-[11px] text-slate-600 bg-slate-50/80 p-2 rounded-xl border border-slate-100">
          <div className="flex items-center gap-1.5 bg-white px-2 py-0.5 rounded-lg border border-slate-200/60 shadow-xs">
              <Shirt className="h-3 w-3 text-indigo-500" /> 
              <span>Baju: <b className="text-slate-800">{worker.shirtSize || "-"}</b></span>
          </div>
          <div className="flex items-center gap-1.5 bg-white px-2 py-0.5 rounded-lg border border-slate-200/60 shadow-xs">
              <Footprints className="h-3 w-3 text-amber-500" /> 
              <span>Sepatu: <b className="text-slate-800">{worker.shoeSize || "-"}</b></span>
          </div>
      </div>

      <div className="mt-3 flex justify-between items-center pt-1">
          <span className={`status-pill text-[11px] py-0.5 px-2.5 ${
              worker.status === 'active' 
                ? 'status-pill-present' 
                : worker.status === 'blacklisted'
                ? 'bg-rose-900 text-white border-rose-950 font-bold'
                : 'status-pill-alpha'
          }`}>
              {worker.status === 'active' ? 'Aktif' : worker.status === 'blacklisted' ? 'Blacklist' : 'Non-Aktif'}
          </span>
          
          {worker.status === 'active' && (
              <span className={`text-[11px] font-semibold flex items-center gap-1 ${
                  worker.availability === 'available' ? 'text-blue-600' : 'text-amber-600'
              }`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${worker.availability === 'available' ? 'bg-blue-500' : 'bg-amber-500'}`}></span>
                  {worker.availability === 'available' ? 'Siap Tugas' : 'Sedang Bertugas'}
              </span>
          )}
      </div>
    </div>
  );
}