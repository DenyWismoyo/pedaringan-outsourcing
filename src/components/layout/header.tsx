// LOKASI FILE: src/components/layout/header.tsx
"use client";

import { useState } from "react";
import { signOut } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { usePathname, useRouter } from "next/navigation";
import { Sheet, SheetContent, SheetTrigger, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Menu, LogOut, ChevronDown, User, Sparkles } from "lucide-react";
import { Sidebar } from "./sidebar";
import { useAuth } from "@/components/providers/auth-provider";
import { toast } from "sonner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

const PAGE_METAS: Record<string, { title: string; category: string }> = {
  "/": { title: "Executive Dashboard", category: "Ikhtisar" },
  "/workers": { title: "Database Pekerja", category: "Manpower" },
  "/spk": { title: "Kontrak Proyek (SPK)", category: "Operasional" },
  "/attendance": { title: "Monitoring Presensi", category: "Operasional" },
  "/espj": { title: "E-SPJ & Payroll Lapangan", category: "Finansial" },
  "/legal-documents": { title: "Dokumen Legalitas", category: "Legal" },
  "/settings": { title: "Pengaturan Sistem", category: "Sistem" },
};

export function Header() {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  const { user } = useAuth();

  const currentMeta = PAGE_METAS[pathname] || { title: "Admin Portal", category: "Pedaringan" };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      toast.success("Berhasil keluar");
      router.push("/login");
    } catch (error) {
      toast.error("Gagal keluar");
    }
  };

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-4 border-b border-slate-200/80 bg-white/85 backdrop-blur-md px-4 md:px-6 shadow-sm">
      
      {/* Mobile Menu Trigger */}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>
          <Button variant="ghost" size="icon" className="md:hidden -ml-2 text-slate-600 rounded-xl">
            <Menu className="h-6 w-6" />
            <span className="sr-only">Toggle Menu</span>
          </Button>
        </SheetTrigger>
        <SheetContent side="left" className="p-0 w-72 border-r-0">
            {/* Accessibility Fix: Tambahkan Title */}
            <SheetTitle className="sr-only">Navigasi Menu</SheetTitle>
            <Sidebar onCloseMobile={() => setOpen(false)} />
        </SheetContent>
      </Sheet>

      {/* DYNAMIC BREADCRUMB */}
      <div className="w-full flex-1 flex items-center gap-2 overflow-hidden">
        <span className="hidden sm:inline-flex items-center text-[11px] font-semibold text-[#0c5437] bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200/80">
          {currentMeta.category}
        </span>
        <span className="hidden sm:inline-block text-slate-300 text-xs">/</span>
        <h2 className="text-sm md:text-base font-extrabold text-slate-800 truncate tracking-tight">
          {currentMeta.title}
        </h2>
      </div>

      <div className="flex items-center gap-3">
        <div className="text-right hidden md:block">
            <p className="text-sm font-semibold text-slate-700 leading-none">Admin Panel</p>
            <p className="text-[10px] text-slate-500 mt-1">{user?.email}</p>
        </div>

        <DropdownMenu>
            <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="h-10 w-10 rounded-full p-0 border border-slate-200">
                <Avatar className="h-full w-full">
                <AvatarImage src={user?.photoURL || ""} alt={user?.email || ""} />
                <AvatarFallback className="bg-indigo-100 text-indigo-600 font-bold">
                    {user?.email?.substring(0, 2).toUpperCase() || "AD"}
                </AvatarFallback>
                </Avatar>
            </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-56" align="end" forceMount>
            <DropdownMenuLabel className="font-normal md:hidden">
                <div className="flex flex-col space-y-1">
                <p className="text-sm font-medium leading-none">Admin</p>
                <p className="text-xs leading-none text-muted-foreground">
                    {user?.email}
                </p>
                </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator className="md:hidden" />
            <DropdownMenuItem className="cursor-pointer">
                <User className="mr-2 h-4 w-4" />
                <span>Profil Saya</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={handleLogout} className="text-red-600 cursor-pointer focus:text-red-600 focus:bg-red-50">
                <LogOut className="mr-2 h-4 w-4" />
                <span>Keluar Aplikasi</span>
            </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}