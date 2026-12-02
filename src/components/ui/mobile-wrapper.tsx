"use client";

import { cn } from "@/lib/utils";

interface Props {
  children: React.ReactNode;
  className?: string;
}

export function MobileWrapper({ children, className }: Props) {
  return (
    <div className="min-h-screen w-full bg-slate-100 flex justify-center">
      <div 
        className={cn(
          "w-full max-w-[480px] bg-slate-50 min-h-screen shadow-2xl relative overflow-hidden flex flex-col", 
          className
        )}
      >
        {children}
      </div>
    </div>
  );
}