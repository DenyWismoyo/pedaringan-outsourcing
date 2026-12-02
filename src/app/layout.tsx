// LOKASI FILE: src/app/layout.tsx

import type { Metadata, Viewport } from "next";
import "./globals.css";
import AuthProvider from "@/components/providers/auth-provider";
import WorkerAuthProvider from "@/components/providers/worker-auth-provider"; 
import QueryProvider from "@/components/providers/query-provider";
import { Toaster } from "@/components/ui/sonner";
import { ServiceWorkerReset } from "@/components/pwa/service-worker-reset"; // IMPORT KOMPONEN BARU

export const metadata: Metadata = {
  title: "PAU Pedaringan — Sistem Manajemen & Presensi",
  description: "Sistem Manajemen Outsourcing & Presensi — Perumda PAU Pedaringan Kota Surakarta",
  manifest: "/manifest.json", 
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512x512.png", sizes: "512x512", type: "image/png" },
    ],
    shortcut: "/favicon.ico",
    apple: "/icons/apple-touch-icon.png",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Presensi Pedaringan",
  },
};

export const viewport: Viewport = {
  themeColor: "#127a50",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" suppressHydrationWarning>
      <body className={`font-sans antialiased bg-slate-50`} suppressHydrationWarning>
        <QueryProvider>
          <AuthProvider>
            <WorkerAuthProvider>
              {/* Tambahkan Reset Handler di sini */}
              <ServiceWorkerReset />
              
              {children}
              <Toaster />
            </WorkerAuthProvider>
          </AuthProvider>
        </QueryProvider>
      </body>
    </html>
  );
}