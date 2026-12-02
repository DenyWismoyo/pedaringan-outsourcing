// LOKASI FILE: src/app/(dashboard)/layout.tsx
import { Sidebar } from "@/components/layout/sidebar";
import { Header } from "@/components/layout/header";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen w-full max-w-[100vw] overflow-x-hidden flex-col md:flex-row bg-slate-50">
      {/* Sidebar Desktop (Hidden di mobile) */}
      <div className="hidden md:block w-64 shrink-0">
        <div className="fixed w-64 h-full z-30">
          <Sidebar />
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 w-full max-w-full overflow-x-hidden md:pl-0">
        <Header />
        <main className="flex-1 p-3.5 sm:p-5 md:p-8 overflow-y-auto overflow-x-hidden w-full max-w-full min-w-0">
          {children}
        </main>
      </div>
    </div>
  );
}