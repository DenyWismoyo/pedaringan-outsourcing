"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { collection, query, where, getDocs, doc, getDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { Worker } from "@/types/worker";
import { toast } from "sonner";
import { PwaLifecycle } from "@/components/pwa/pwa-lifecycle"; // Import Lifecycle

interface WorkerAuthContextType {
  worker: Worker | null;
  login: (nik: string) => Promise<boolean>;
  logout: () => void;
  loading: boolean;
}

const WorkerAuthContext = createContext<WorkerAuthContextType>({
  worker: null,
  login: async () => false,
  logout: () => {},
  loading: true,
});

export const useWorkerAuth = () => useContext(WorkerAuthContext);

export default function WorkerAuthProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [worker, setWorker] = useState<Worker | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const pathname = usePathname();

  // 1. INTEGRASI TOKEN SYNC
  // Token akan otomatis dicek & diupdate setiap kali 'worker.id' tersedia
  

  // Cek sesi saat aplikasi dibuka dan sinkronisasi di background
  useEffect(() => {
    const storedWorker = localStorage.getItem("worker_session");
    if (storedWorker) {
      try {
          const parsedWorker = JSON.parse(storedWorker);
          setWorker(parsedWorker);
          
          // Background sync untuk mendapatkan data terbaru (seperti pergantian unit oleh admin)
          if (parsedWorker?.id) {
              getDoc(doc(db, "workers", parsedWorker.id)).then((snap) => {
                  if (snap.exists()) {
                      const freshData = { id: snap.id, ...snap.data() } as Worker;
                      setWorker(freshData);
                      localStorage.setItem("worker_session", JSON.stringify(freshData));
                  } else {
                      // Jika data dihapus di database, otomatis logout
                      setWorker(null);
                      localStorage.removeItem("worker_session");
                  }
              }).catch(err => console.error("Gagal sync data worker:", err));
          }
      } catch (e) {
          localStorage.removeItem("worker_session");
      }
    }
    setLoading(false);
  }, []);

  // Proteksi Halaman Presensi
  useEffect(() => {
    if (!loading) {
      if (!worker && pathname.startsWith("/presensi") && pathname !== "/presensi/login") {
        router.push("/presensi/login");
      }
    }
  }, [worker, loading, pathname, router]);

  const login = async (nik: string) => {
    try {
      const q = query(collection(db, "workers"), where("nik", "==", nik));
      const snapshot = await getDocs(q);

      if (snapshot.empty) {
        toast.error("NIK tidak ditemukan.");
        return false;
      }

      const doc = snapshot.docs[0];
      const workerData = { id: doc.id, ...doc.data() } as Worker;

      setWorker(workerData);
      localStorage.setItem("worker_session", JSON.stringify(workerData));
      
      toast.success(`Halo, ${workerData.fullName}!`);
      router.push("/presensi");
      return true;
    } catch (error) {
      console.error("Login error:", error);
      toast.error("Terjadi kesalahan saat login.");
      return false;
    }
  };

  const logout = () => {
    setWorker(null);
    localStorage.removeItem("worker_session");
    router.push("/presensi/login");
    toast.info("Anda telah keluar.");
  };

  return (
    <WorkerAuthContext.Provider value={{ worker, login, logout, loading }}>
      {/* 2. PASANG SATPAM LIFECYCLE DI SINI */}
      <PwaLifecycle /> 
      {children}
    </WorkerAuthContext.Provider>
  );
}