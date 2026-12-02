import { Inter } from "next/font/google";

const inter = Inter({ subsets: ["latin"] });

export const metadata = {
  title: "Monitoring Unit — Pedaringan Kota Surakarta",
  description: "Realtime Personnel Monitoring — Pedaringan Kota Surakarta",
};

export default function MonitoringLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className={`min-h-screen bg-slate-50 ${inter.className}`}>
      {children}
    </div>
  );
}