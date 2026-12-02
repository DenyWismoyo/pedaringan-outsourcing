"use client";

import React, { useState, useRef, useEffect } from "react";
import { ChevronRight, Loader2, Check } from "lucide-react";
import { cn } from "@/lib/utils";

interface SwipeButtonProps {
  onSuccess: () => Promise<void>;
  text?: string;
  color?: "blue" | "orange" | "green";
  disabled?: boolean;
}

export function SwipeButton({ onSuccess, text = "Geser untuk Konfirmasi", color = "blue", disabled = false }: SwipeButtonProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [dragWidth, setDragWidth] = useState(0);
  const [isConfirmed, setIsConfirmed] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const sliderWidth = 50; // Lebar tombol bulat

  // Warna Tema Borderless
  const theme = {
    blue: {
      gradient: "from-blue-600 to-indigo-600",
      track: "bg-indigo-50/80",
      text: "text-indigo-600",
      fill: "bg-gradient-to-r from-blue-500/20 to-indigo-500/30"
    },
    orange: {
      gradient: "from-amber-500 to-orange-600",
      track: "bg-orange-50/80",
      text: "text-orange-600",
      fill: "bg-gradient-to-r from-amber-500/20 to-orange-500/30"
    },
    green: {
      gradient: "from-emerald-500 to-teal-600",
      track: "bg-emerald-50/80",
      text: "text-emerald-600",
      fill: "bg-gradient-to-r from-emerald-500/20 to-teal-500/30"
    },
  };

  const currentTheme = theme[color];

  const handleStart = () => {
    if (disabled || isConfirmed || isLoading) return;
    setIsDragging(true);
  };

  const handleMove = (clientX: number) => {
    if (!isDragging || !containerRef.current) return;
    
    const rect = containerRef.current.getBoundingClientRect();
    const offsetX = clientX - rect.left;
    const maxDrag = rect.width - sliderWidth - 8; // 8px padding

    if (offsetX >= 0 && offsetX <= maxDrag) {
      setDragWidth(offsetX);
    } else if (offsetX > maxDrag) {
      setDragWidth(maxDrag);
    }
  };

  const handleEnd = async () => {
    if (!isDragging || !containerRef.current) return;
    setIsDragging(false);

    const rect = containerRef.current.getBoundingClientRect();
    const maxDrag = rect.width - sliderWidth - 8;

    // Jika geser lebih dari 85%, trigger sukses
    if (dragWidth > maxDrag * 0.85) {
      setDragWidth(maxDrag);
      setIsConfirmed(true);
      setIsLoading(true);
      try {
        await onSuccess();
      } catch {
        setIsConfirmed(false); // Reset jika gagal
        setDragWidth(0);
      } finally {
        setIsLoading(false);
      }
    } else {
      // Kembalikan ke awal jika belum sampai ujung
      setDragWidth(0);
    }
  };

  // Mouse Events
  const onMouseDown = () => handleStart();
  const onMouseMove = (e: React.MouseEvent) => handleMove(e.clientX);
  const onMouseUp = () => handleEnd();

  // Touch Events
  const onTouchStart = () => handleStart();
  const onTouchMove = (e: React.TouchEvent) => handleMove(e.touches[0].clientX);
  const onTouchEnd = () => handleEnd();

  // Reset logic if needed externally
  useEffect(() => {
    if (!isLoading && isConfirmed) {
       // Tetap di kanan sebagai feedback visual "Done"
    }
  }, [isLoading, isConfirmed]);

  return (
    <div 
      className={cn(
        "relative h-14 rounded-full select-none overflow-hidden transition-all duration-300 shadow-[inset_0_2px_4px_rgba(0,0,0,0.05)]",
        disabled 
          ? "bg-slate-100 opacity-60 cursor-not-allowed" 
          : `${currentTheme.track} cursor-pointer active:brightness-95`
      )}
      ref={containerRef}
      onMouseMove={onMouseMove}
      onMouseUp={onMouseUp}
      onMouseLeave={onMouseUp}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
    >
      {/* Dynamic Fill Progress saat di-swipe */}
      <div 
        className={cn("absolute inset-y-0 left-0 transition-all rounded-full pointer-events-none", currentTheme.fill)}
        style={{ width: `${dragWidth + sliderWidth}px` }}
      />

      {/* Background Text */}
      <div className={cn(
        "absolute inset-0 flex items-center justify-center text-xs font-bold uppercase tracking-wider transition-opacity", 
        disabled ? "text-slate-400" : currentTheme.text,
        isDragging && "opacity-60"
      )}>
        {isLoading ? "Memproses..." : isConfirmed ? "Berhasil!" : text}
      </div>

      {/* Slider Knob Button */}
      <div
        className={cn(
          "absolute top-1 left-1 h-12 w-12 rounded-full flex items-center justify-center shadow-[0_4px_16px_rgba(0,0,0,0.18)] transition-transform duration-75 z-10 active:scale-95",
          disabled ? "bg-slate-300" : `bg-gradient-to-tr ${currentTheme.gradient}`
        )}
        style={{ transform: `translateX(${dragWidth}px)` }}
        onMouseDown={onMouseDown}
        onTouchStart={onTouchStart}
      >
        {isLoading ? (
          <Loader2 className="h-5 w-5 text-white animate-spin" />
        ) : isConfirmed ? (
          <Check className="h-5 w-5 text-white stroke-[3]" />
        ) : (
          <ChevronRight className="h-6 w-6 text-white stroke-[2.5]" />
        )}
      </div>
    </div>
  );
}