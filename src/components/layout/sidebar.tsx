"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard,
  Users,
  ClipboardList,
  CalendarCheck,
  Settings,
  Scale,
  Wallet,
  LogOut
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { auth } from "@/lib/firebase";
import { signOut } from "firebase/auth";
import { toast } from "sonner";
import { useRouter } from "next/navigation";

// Konfigurasi menu navigasi
const sidebarItems = [
  {
    title: "Dashboard",
    href: "/",
    icon: LayoutDashboard,
  },
  {
    title: "Pekerja",
    href: "/workers",
    icon: Users,
  },
  {
    title: "SPK Proyek",
    href: "/spk",
    icon: ClipboardList,
  },
  {
    title: "Presensi",
    href: "/attendance",
    icon: CalendarCheck,
  },
  {
    title: "ESPJ Lapangan",
    href: "/espj",
    icon: Wallet,
  },
  {
    title: "Dokumen Legal",
    href: "/legal-documents",
    icon: Scale,
  },
  {
    title: "Pengaturan",
    href: "/settings",
    icon: Settings,
  },
];

interface SidebarProps {
  onCloseMobile?: () => void;
}

export function Sidebar({ onCloseMobile }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();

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
    <aside className="flex h-full flex-col bg-white dark:bg-slate-950 border-r border-slate-200/80 dark:border-slate-800 relative z-10">
      {/* HEADER SIDEBAR */}
      <div className="h-16 flex items-center px-5 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <img
            src="/logo.png"
            alt="Logo Perumda PAU Pedaringan"
            className="h-10 w-10 rounded-full object-contain shadow-sm ring-1 ring-emerald-200/80 bg-white shrink-0"
          />
          <div className="flex flex-col">
            <span className="text-base font-extrabold tracking-tight text-slate-900 dark:text-white leading-none">
              PEDARINGAN <span className="text-[#127a50] dark:text-emerald-400">PAU</span>
            </span>
            <span className="text-[10px] text-slate-500 font-medium tracking-wider mt-0.5 uppercase">
              Kota Surakarta
            </span>
          </div>
        </div>
      </div>
      
      {/* MENU NAVIGASI */}
      <div className="flex-1 overflow-y-auto py-5 px-3.5 scrollbar-none">
        <nav className="space-y-1.5">
          {sidebarItems.map((item) => {
            const isActive = pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href));
            
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onCloseMobile}
                prefetch={false} 
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all duration-200 group relative select-none",
                  isActive
                    ? "bg-emerald-50/90 text-[#0c5437] dark:bg-emerald-950/40 dark:text-emerald-300 font-semibold shadow-sm border border-emerald-200/70 dark:border-emerald-800/60"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-900/50 dark:hover:text-slate-200"
                )}
              >
                <div className={cn(
                  "p-1 rounded-lg transition-colors",
                  isActive ? "bg-[#127a50] text-white shadow-sm shadow-emerald-600/30" : "text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-300"
                )}>
                  <item.icon className="h-4 w-4" />
                </div>
                <span>{item.title}</span>
                {isActive && (
                  <span className="ml-auto w-1.5 h-4 bg-[#127a50] rounded-full" />
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* FOOTER SIDEBAR */}
      <div className="border-t border-slate-100 dark:border-slate-800 p-4 bg-slate-50/50 dark:bg-slate-900/30">
        <div className="space-y-3">
          <div className="hidden md:flex items-center justify-between px-1">
            <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Status Server</span>
            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200/60">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" /> Live
            </span>
          </div>
          
          <Button 
            variant="outline" 
            className="w-full justify-start text-rose-600 hover:text-rose-700 hover:bg-rose-50 border-rose-100/80 rounded-xl h-10 font-medium"
            onClick={handleLogout}
          >
            <LogOut className="mr-2 h-4 w-4 text-rose-500" />
            Keluar Aplikasi
          </Button>
        </div>
      </div>
    </aside>
  );
}