"use client";

import { Button } from "@/components/ui/button";
import { LogOut, Bell } from "lucide-react";
import { Worker } from "@/types/worker";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

interface Props {
  worker: Worker | null;
  onLogout: () => void;
}

export function PresensiHeader({ worker, onLogout }: Props) {
  // Ambil nama depan saja
  const firstName = worker?.fullName?.split(" ")[0] || "Petugas";

  return (
    <header className="px-5 pt-6 pb-2 bg-slate-50/80 backdrop-blur-md sticky top-0 z-30 flex justify-between items-center transition-all">
      <div className="flex items-center gap-3">
        <Avatar className="h-11 w-11 shadow-sm ring-2 ring-emerald-600/20 bg-emerald-50">
            <AvatarImage src={worker?.photoUrl} className="object-cover" />
            <AvatarFallback className="bg-gradient-to-tr from-emerald-700 to-blue-500 text-white font-bold text-sm">
                {firstName.substring(0, 1)}
            </AvatarFallback>
        </Avatar>
        <div className="flex flex-col">
            <span className="text-[11px] font-medium text-slate-400">Selamat Datang,</span>
            <h1 className="font-extrabold text-lg text-slate-800 leading-tight tracking-tight">
                {firstName}
            </h1>
        </div>
      </div>
      
      <div className="flex items-center gap-1.5">
        <Button 
          variant="ghost" 
          size="icon" 
          className="rounded-full h-9 w-9 text-slate-400 hover:text-emerald-700 hover:bg-white/80 transition-colors"
        >
          <Bell className="h-4 w-4" />
        </Button>
        <Button 
          variant="ghost" 
          size="icon" 
          onClick={onLogout} 
          className="rounded-full h-9 w-9 text-slate-400 hover:text-rose-600 hover:bg-rose-50/80 transition-colors"
        >
          <LogOut className="h-4 w-4" />
        </Button>
      </div>
    </header>
  );
}