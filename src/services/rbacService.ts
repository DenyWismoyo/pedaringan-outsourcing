// LOKASI FILE: src/services/rbacService.ts
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  Timestamp,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { AdminRole, AdminUserProfile } from "@/types/rbac";

const ADMIN_USERS_COLLECTION = "admin_users";

export function normalizeAdminEmail(email: string): string {
  return email.trim().toLowerCase();
}

export const rbacService = {
  getProfileByEmail: async (email: string | null | undefined): Promise<AdminUserProfile> => {
    const normalized = normalizeAdminEmail(email || "admin@pedaringan.com");
    try {
      const snap = await getDoc(doc(db, ADMIN_USERS_COLLECTION, normalized));
      if (snap.exists()) {
        const d = snap.data();
        return {
          id: snap.id,
          email: d.email || normalized,
          displayName: d.displayName || normalized.split("@")[0],
          role: (d.role as AdminRole) || "super_admin",
          active: d.active !== false,
          updatedAt: d.updatedAt instanceof Timestamp ? d.updatedAt.toDate() : undefined,
        };
      }
    } catch (e) {
      console.warn("RBAC fallback super_admin:", e);
    }
    return {
      id: normalized,
      email: normalized,
      displayName: normalized.split("@")[0],
      role: "super_admin",
      active: true,
    };
  },

  listAdminUsers: async (): Promise<AdminUserProfile[]> => {
    const snap = await getDocs(collection(db, ADMIN_USERS_COLLECTION));
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          email: data.email || d.id,
          displayName: data.displayName || d.id,
          role: (data.role as AdminRole) || "koordinator",
          active: data.active !== false,
          updatedAt: data.updatedAt instanceof Timestamp ? data.updatedAt.toDate() : undefined,
        };
      })
      .sort((a, b) => a.email.localeCompare(b.email));
  },

  upsertAdminUser: async (input: {
    email: string;
    displayName: string;
    role: AdminRole;
    active?: boolean;
  }): Promise<void> => {
    const normalized = normalizeAdminEmail(input.email);
    await setDoc(
      doc(db, ADMIN_USERS_COLLECTION, normalized),
      {
        email: normalized,
        displayName: input.displayName.trim() || normalized.split("@")[0],
        role: input.role,
        active: input.active !== false,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  },

  deleteAdminUser: async (emailId: string): Promise<void> => {
    await deleteDoc(doc(db, ADMIN_USERS_COLLECTION, normalizeAdminEmail(emailId)));
  },
};
