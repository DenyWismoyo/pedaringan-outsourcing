"use client";

import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Eye, ImageOff, Loader2, Camera, ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";
import { imageCache } from "@/lib/image-view-cache"; // IMPORT CACHE

interface AttendanceImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  size?: "sm" | "md" | "lg";
  variant?: "rounded" | "square";
  forceLoad?: boolean;
}

export function AttendanceImage({ 
  src, 
  alt, 
  className, 
  size = "sm", 
  variant = "rounded",
  forceLoad = false 
}: AttendanceImageProps) {
  // Cek cache saat inisialisasi state
  const [isRevealed, setIsRevealed] = useState(() => {
    return forceLoad || imageCache.has(src);
  });
  
  const [isLoaded, setIsLoaded] = useState(false);
  const [hasError, setHasError] = useState(false);

  // Efek samping: Jika src berubah, cek ulang cache
  useEffect(() => {
    if (forceLoad || imageCache.has(src)) {
        setIsRevealed(true);
    }
  }, [src, forceLoad]);

  const handleReveal = () => {
      setIsRevealed(true);
      imageCache.add(src); // SIMPAN KE CACHE
  };

  const sizeClasses = {
    sm: "h-8 w-8",
    md: "h-16 w-16", 
    lg: "w-full aspect-video" 
  };

  if (!src) {
    return (
      <div className={cn(
        "bg-slate-100 flex items-center justify-center text-slate-300 border border-slate-200",
        sizeClasses[size], 
        variant === "rounded" ? "rounded-full" : "rounded-md",
        className
      )}>
        <ImageOff className="h-4 w-4" />
      </div>
    );
  }

  // MODE 1: BELUM DI-REVEAL (HEMAT DATA)
  if (!isRevealed) {
    return (
      <Dialog>
        <DialogTrigger asChild>
          <div 
            className={cn(
              "bg-indigo-50 hover:bg-indigo-100 cursor-pointer flex items-center justify-center text-indigo-400 hover:text-indigo-600 border border-indigo-200 transition-colors shadow-sm",
              sizeClasses[size],
              variant === "rounded" ? "rounded-full" : "rounded-md",
              className
            )}
            title="Klik untuk lihat foto (Hemat Data)"
            onClick={handleReveal} // Tandai dilihat saat diklik
          >
            <Camera className="h-3.5 w-3.5" />
          </div>
        </DialogTrigger>
        
        {/* Modal Preview saat pertama kali klik */}
        <DialogContent className="p-0 overflow-hidden bg-transparent border-none shadow-none max-w-3xl flex justify-center items-center">
             <div className="relative">
                <img 
                    src={src} 
                    alt={alt} 
                    className="max-h-[85vh] w-auto rounded-lg shadow-2xl object-contain bg-black/50 backdrop-blur-sm" 
                />
             </div>
        </DialogContent>
      </Dialog>
    );
  }

  // MODE 2: SUDAH DI-REVEAL (TAMPILKAN THUMBNAIL CACHE)
  return (
    <Dialog>
      <DialogTrigger asChild>
        <div className={cn(
          "relative overflow-hidden bg-slate-100 border border-slate-200 group cursor-pointer",
          sizeClasses[size],
          variant === "rounded" ? "rounded-full" : "rounded-md",
          className
        )}>
          {!isLoaded && !hasError && (
            <div className="absolute inset-0 flex items-center justify-center bg-slate-50">
              <Loader2 className="h-3 w-3 animate-spin text-slate-400" />
            </div>
          )}
          
          {hasError ? (
            <div className="flex items-center justify-center h-full w-full text-red-300 bg-red-50">
                <ImageOff className="h-4 w-4" />
            </div>
          ) : (
            <>
                {/* Image tag standar akan otomatis menggunakan browser cache jika URL sama */}
                <img 
                    src={src} 
                    alt={alt} 
                    className={cn(
                        "h-full w-full object-cover transition-all duration-500",
                        !isLoaded ? "opacity-0 scale-95" : "opacity-100 scale-100",
                        "group-hover:scale-110"
                    )}
                    loading="lazy"
                    onLoad={() => setIsLoaded(true)}
                    onError={() => setHasError(true)}
                />
                {/* Overlay Hover */}
                <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <Eye className="text-white h-4 w-4 drop-shadow-md" />
                </div>
            </>
          )}
        </div>
      </DialogTrigger>
      
      {/* Modal Preview Full Size */}
      <DialogContent className="p-0 overflow-hidden bg-transparent border-none shadow-none max-w-4xl flex justify-center items-center">
         <div className="relative group">
             <img 
                src={src} 
                alt={alt} 
                className="max-h-[90vh] max-w-[95vw] rounded-lg shadow-2xl object-contain bg-black" 
             />
             <Button 
                variant="secondary"
                size="icon"
                className="absolute top-4 right-4 bg-white/20 hover:bg-white/40 text-white rounded-full backdrop-blur-md border border-white/30"
                onClick={() => window.open(src, '_blank')}
                title="Buka di Tab Baru"
             >
                <ExternalLink className="h-4 w-4" />
             </Button>
         </div>
      </DialogContent>
    </Dialog>
  );
}