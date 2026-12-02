import { MobileWrapper } from "@/components/ui/mobile-wrapper";

export default function PresensiLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    // Menggunakan MobileWrapper agar konsisten di desktop & mobile
    <MobileWrapper>
        {children}
    </MobileWrapper>
  );
}