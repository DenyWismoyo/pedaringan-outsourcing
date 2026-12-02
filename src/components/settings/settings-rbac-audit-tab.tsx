// LOKASI FILE: src/components/settings/settings-rbac-audit-tab.tsx
"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/components/providers/auth-provider";
import { rbacService } from "@/services/rbacService";
import { auditTrailService } from "@/services/auditTrailService";
import {
  AdminRole,
  AdminUserProfile,
  AuditLogEntry,
  ROLE_PERMISSIONS,
} from "@/types/rbac";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  ShieldCheck,
  UserPlus,
  Trash2,
  Download,
  RefreshCw,
  Loader2,
  History,
  Lock,
} from "lucide-react";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import { toast } from "sonner";

const ROLE_BADGE_CLASS: Record<AdminRole, string> = {
  super_admin: "bg-emerald-100 text-emerald-800 border-emerald-200",
  koordinator: "bg-blue-100 text-blue-800 border-blue-200",
  keuangan: "bg-amber-100 text-amber-800 border-amber-200",
  direksi_spi: "bg-slate-100 text-slate-800 border-slate-300",
};

export function SettingsRbacAuditTab() {
  const { user, role, permissions } = useAuth();
  const [users, setUsers] = useState<AdminUserProfile[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const [newEmail, setNewEmail] = useState("");
  const [newName, setNewName] = useState("");
  const [newRole, setNewRole] = useState<AdminRole>("koordinator");
  const [saving, setSaving] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [uList, logs] = await Promise.all([
        rbacService.listAdminUsers(),
        auditTrailService.getRecentLogs(80),
      ]);
      setUsers(uList);
      setAuditLogs(logs);
    } catch (e) {
      console.error("Gagal memuat RBAC/Audit:", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSaveRole = async () => {
    if (!permissions.canManageRbac) {
      toast.error("Hanya Super Admin yang dapat mengatur peran pengguna.");
      return;
    }
    if (!newEmail.trim() || !newEmail.includes("@")) {
      toast.error("Masukkan alamat email akun admin yang valid.");
      return;
    }
    setSaving(true);
    try {
      await rbacService.upsertAdminUser({
        email: newEmail,
        displayName: newName || newEmail.split("@")[0],
        role: newRole,
        active: true,
      });
      await auditTrailService.record({
        module: "rbac",
        action: "UPSERT_ROLE",
        targetId: newEmail.trim().toLowerCase(),
        actorRole: role,
        summary: `Menetapkan peran ${ROLE_PERMISSIONS[newRole].label} untuk ${newEmail.trim().toLowerCase()}`,
      });
      toast.success("Peran pengguna berhasil disimpan.");
      setNewEmail("");
      setNewName("");
      await loadAll();
    } catch (e: any) {
      toast.error("Gagal menyimpan peran: " + (e?.message || ""));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteUser = async (email: string) => {
    if (!permissions.canManageRbac) return;
    if (email.toLowerCase() === (user?.email || "").toLowerCase()) {
      toast.error("Tidak dapat menghapus peran akun Anda sendiri.");
      return;
    }
    if (!confirm(`Hapus pengaturan peran untuk ${email}?`)) return;
    try {
      await rbacService.deleteAdminUser(email);
      await auditTrailService.record({
        module: "rbac",
        action: "DELETE_ROLE",
        targetId: email,
        actorRole: role,
        summary: `Menghapus entri RBAC untuk ${email}`,
      });
      toast.success("Entri peran dihapus.");
      await loadAll();
    } catch {
      toast.error("Gagal menghapus peran.");
    }
  };

  return (
    <div className="space-y-6">
      {/* RINGKASAN PERAN SAAT INI */}
      <Card className="border-emerald-200 bg-emerald-50/40">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base flex items-center gap-2 text-emerald-950">
                <ShieldCheck className="h-5 w-5 text-emerald-700" />
                Tata Kelola Hak Akses Multi-Role BUMD (RBAC)
              </CardTitle>
              <CardDescription>
                Sesi Anda: <strong>{user?.email || "-"}</strong> • Peran aktif:{" "}
                <Badge variant="outline" className={`ml-1 ${ROLE_BADGE_CLASS[role]}`}>
                  {ROLE_PERMISSIONS[role].label}
                </Badge>
              </CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={loadAll} className="rounded-xl">
              <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
              Muat Ulang
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            {(Object.keys(ROLE_PERMISSIONS) as AdminRole[]).map((rKey) => (
              <div key={rKey} className="bg-white rounded-xl p-3 border border-slate-200 space-y-1">
                <Badge variant="outline" className={ROLE_BADGE_CLASS[rKey]}>
                  {ROLE_PERMISSIONS[rKey].label}
                </Badge>
                <p className="text-slate-600 leading-relaxed pt-1">{ROLE_PERMISSIONS[rKey].description}</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* KELOLA PENGGUNA ADMIN */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-emerald-700" />
            Penetapan Peran Pengguna Internal PAU Pedaringan
          </CardTitle>
          <CardDescription>
            Tetapkan peran berdasarkan email Firebase Auth untuk pemisahan tugas Operasional, Keuangan, & Auditor SPI.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {permissions.canManageRbac ? (
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end bg-slate-50 p-4 rounded-2xl border border-slate-200">
              <div className="space-y-1">
                <Label className="text-xs font-bold">Email Akun</Label>
                <Input
                  placeholder="keuangan@pedaringan.com"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  className="bg-white rounded-xl h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold">Nama Lengkap</Label>
                <Input
                  placeholder="Nama Pejabat / Staf"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="bg-white rounded-xl h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-bold">Peran (Role)</Label>
                <Select value={newRole} onValueChange={(v) => setNewRole(v as AdminRole)}>
                  <SelectTrigger className="bg-white rounded-xl h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(ROLE_PERMISSIONS) as AdminRole[]).map((r) => (
                      <SelectItem key={r} value={r}>
                        {ROLE_PERMISSIONS[r].label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button
                onClick={handleSaveRole}
                disabled={saving}
                className="h-9 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : <UserPlus className="h-4 w-4 mr-1.5" />}
                Simpan Peran
              </Button>
            </div>
          ) : (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 flex items-center gap-2">
              <Lock className="h-4 w-4 shrink-0" />
              Mode Read-Only: hanya Super Admin yang dapat menambah atau mengubah penetapan peran.
            </div>
          )}

          <div className="border rounded-xl overflow-hidden">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b text-slate-600 font-bold">
                <tr>
                  <th className="p-3">Nama & Email</th>
                  <th className="p-3">Peran Akses</th>
                  <th className="p-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {users.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="p-4 text-center text-slate-400">
                      Belum ada penetapan peran kustom (akun default beroperasi sebagai Super Admin).
                    </td>
                  </tr>
                ) : (
                  users.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="p-3">
                        <p className="font-bold text-slate-800">{u.displayName}</p>
                        <p className="text-slate-500">{u.email}</p>
                      </td>
                      <td className="p-3">
                        <Badge variant="outline" className={ROLE_BADGE_CLASS[u.role]}>
                          {ROLE_PERMISSIONS[u.role].label}
                        </Badge>
                      </td>
                      <td className="p-3 text-right">
                        {permissions.canManageRbac && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDeleteUser(u.email)}
                            className="text-rose-600 hover:bg-rose-50 h-8"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* AUDIT TRAIL SPI / BPK */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <History className="h-4 w-4 text-emerald-700" />
                Jejak Audit Aktivitas Admin (Audit Trail SPI / BPK)
              </CardTitle>
              <CardDescription>
                Merekam otomatis perubahan anomali absensi, ekspor CMS Bank, penerbitan Invoice/BAST, & perubahan hak akses.
              </CardDescription>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => auditTrailService.exportCsv(auditLogs)}
              disabled={auditLogs.length === 0}
              className="rounded-xl text-xs"
            >
              <Download className="h-3.5 w-3.5 mr-1.5" />
              Export Audit CSV (SPI)
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="py-8 text-center">
              <Loader2 className="h-5 w-5 animate-spin text-emerald-700 mx-auto" />
            </div>
          ) : auditLogs.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400 border border-dashed rounded-xl">
              Belum ada aktivitas sensitif yang terekam pada Audit Trail.
            </div>
          ) : (
            <div className="border rounded-xl overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b text-slate-600 font-bold">
                  <tr>
                    <th className="p-2.5">Waktu (WIB)</th>
                    <th className="p-2.5">Aktor & Peran</th>
                    <th className="p-2.5">Modul / Aksi</th>
                    <th className="p-2.5">Ringkasan Perubahan</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/70">
                      <td className="p-2.5 whitespace-nowrap text-slate-500">
                        {format(log.createdAt, "dd MMM yy, HH:mm", { locale: idLocale })}
                      </td>
                      <td className="p-2.5">
                        <p className="font-semibold text-slate-800">{log.actorEmail}</p>
                        <span className="text-[10px] text-slate-500 uppercase">{log.actorRole}</span>
                      </td>
                      <td className="p-2.5 whitespace-nowrap">
                        <Badge variant="outline" className="text-[10px] bg-slate-50">
                          {log.module} • {log.action}
                        </Badge>
                      </td>
                      <td className="p-2.5 text-slate-700">{log.summary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
