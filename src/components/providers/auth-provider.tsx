// LOKASI FILE: src/components/providers/auth-provider.tsx
"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { User, onAuthStateChanged } from "firebase/auth";
import { auth } from "@/lib/firebase"; 
import { useRouter, usePathname } from "next/navigation";
import { AdminRole, AdminUserProfile, ROLE_PERMISSIONS, RolePermissions } from "@/types/rbac";
import { rbacService } from "@/services/rbacService";

interface AuthContextType {
  user: User | null;
  loading: boolean;
  role: AdminRole;
  permissions: RolePermissions;
  adminProfile: AdminUserProfile | null;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  role: "super_admin",
  permissions: ROLE_PERMISSIONS.super_admin,
  adminProfile: null,
});

export const useAuth = () => useContext(AuthContext);

export default function AuthProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [user, setUser] = useState<User | null>(null);
  const [adminProfile, setAdminProfile] = useState<AdminUserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    // Listener untuk cek status login user (Realtime dari Firebase)
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser?.email) {
        const profile = await rbacService.getProfileByEmail(currentUser.email);
        setAdminProfile(profile);
      } else {
        setAdminProfile(null);
      }
      setLoading(false);

      // --- LOGIKA PROTEKSI HALAMAN ---

      // 0. PENGECUALIAN: JANGAN CEK ADMIN AUTH JIKA DI HALAMAN PRESENSI, MONITORING, PORTAL KLIEN, ATAU VERIFIKASI TTE
      if (
        pathname.startsWith("/presensi") ||
        pathname.startsWith("/monitoring") ||
        pathname.startsWith("/client") ||
        pathname.startsWith("/verify")
      ) {
        return;
      }
      
      // 1. Jika user BELUM login, dan BUKAN sedang di halaman login -> Tendang ke Login Admin
      if (!currentUser && !pathname.startsWith("/login")) {
        router.push("/login");
      }
      
      // 2. Jika user SUDAH login, tapi malah buka halaman login -> Tendang ke Dashboard (Home)
      else if (currentUser && pathname.startsWith("/login")) {
        router.push("/");
      }
    });

    // Cleanup function saat komponen di-unmount
    return () => unsubscribe();
  }, [router, pathname]);

  const activeRole: AdminRole = adminProfile?.role || "super_admin";
  const activePermissions: RolePermissions = ROLE_PERMISSIONS[activeRole] || ROLE_PERMISSIONS.super_admin;

  return (
    <AuthContext.Provider value={{ user, loading, role: activeRole, permissions: activePermissions, adminProfile }}>
      {/* UPDATE LOGIC RENDER:
         Jika sedang di halaman presensi/monitoring, render children LANGSUNG.
      */}
      {!loading ||
      pathname.startsWith("/presensi") ||
      pathname.startsWith("/monitoring") ||
      pathname.startsWith("/client") ||
      pathname.startsWith("/verify") ? children : (
        // Tampilan Loading Spinner saat cek status login Admin
        <div className="h-screen w-full flex flex-col items-center justify-center bg-slate-50 gap-2">
           <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-emerald-700"></div>
           <p className="text-sm text-slate-500">Memuat sesi...</p>
        </div>
      )}
    </AuthContext.Provider>
  );
}