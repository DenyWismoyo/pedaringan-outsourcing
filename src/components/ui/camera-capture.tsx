// LOKASI FILE: src/components/ui/camera-capture.tsx
"use client";

import React, { useRef, useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { RefreshCw, X, Check, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { compressImage } from "@/lib/image-compression"; // Import utility

interface CameraCaptureProps {
  onCapture: (file: File) => void;
  onClose: () => void;
  onError?: (err: any) => void;
  mode?: "user" | "environment"; // user = selfie, environment = belakang
  title?: string;
}

export function CameraCapture({ onCapture, onClose, onError, mode = "user", title = "Ambil Foto" }: CameraCaptureProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [cameraMode, setCameraMode] = useState<"user" | "environment">(mode);
  const [isLoading, setIsLoading] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false); // State baru untuk loading kompresi

  // Mulai Kamera
  const startCamera = async () => {
    setIsLoading(true);
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: cameraMode }
        });
        
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play();
        }
      } catch (err: any) {
        console.error("Gagal akses kamera:", err);
        if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
          toast.error("Izin kamera diperlukan.");
        } else {
          toast.error("Gagal membuka kamera. Pastikan kamera tidak dipakai aplikasi lain.");
        }
        if (onError) onError(err);
        onClose();
      } finally {
        setIsLoading(false);
      }
    } else {
      toast.error("Browser tidak mendukung kamera.");
      onClose();
    }
  };

  useEffect(() => {
    startCamera();
    return () => stopCamera();
  }, [cameraMode]);

  const stopCamera = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      const tracks = stream.getTracks();
      tracks.forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
  };

  const takePhoto = () => {
    if (videoRef.current && canvasRef.current) {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      
      const context = canvas.getContext('2d');
      if (context) {
        if (cameraMode === "user") {
            context.translate(canvas.width, 0);
            context.scale(-1, 1);
        }
        
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        
        const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
        setCapturedImage(dataUrl);
        video.pause(); 
      }
    }
  };

  const retakePhoto = () => {
    setCapturedImage(null);
    if (videoRef.current) {
        videoRef.current.play();
    }
  };

  // FUNGSI UTAMA: Konfirmasi & Kompres
  const confirmPhoto = async () => {
    if (!canvasRef.current) return;

    setIsProcessing(true); // Tampilkan loading
    try {
      canvasRef.current.toBlob(async (blob) => {
        if (blob) {
          // 1. Buat File object dari Blob
          const originalFile = new File([blob], `photo_${Date.now()}.jpg`, { type: "image/jpeg" });
          
          // 2. Kompres File
          const compressedFile = await compressImage(originalFile);
          
          // 3. Kirim File yang sudah dikompres
          onCapture(compressedFile);
          stopCamera();
        } else {
            toast.error("Gagal memproses gambar");
        }
        setIsProcessing(false);
      }, 'image/jpeg', 0.9);
    } catch (error) {
        console.error(error);
        toast.error("Gagal mengompres gambar");
        setIsProcessing(false);
    }
  };

  const switchCamera = () => {
    stopCamera();
    setCameraMode(prev => prev === "user" ? "environment" : "user");
  };

  return (
    <div className="fixed inset-0 z-50 bg-black flex flex-col justify-between">
      {/* Header */}
      <div className="absolute top-0 left-0 right-0 p-4 flex justify-between items-center z-10 bg-gradient-to-b from-black/50 to-transparent">
        <button onClick={onClose} className="text-white p-2 rounded-full bg-white/20 hover:bg-white/30 backdrop-blur-sm">
            <X className="h-6 w-6" />
        </button>
        <span className="text-white font-medium drop-shadow-md">{title}</span>
        <button onClick={switchCamera} className="text-white p-2 rounded-full bg-white/20 hover:bg-white/30 backdrop-blur-sm">
            <RefreshCw className="h-6 w-6" />
        </button>
      </div>

      {/* Viewfinder Area */}
      <div className="flex-1 relative bg-black flex items-center justify-center overflow-hidden">
        {isLoading && (
            <div className="absolute inset-0 flex items-center justify-center text-white gap-2">
                <Loader2 className="animate-spin" /> Membuka Kamera...
            </div>
        )}
        
        <video 
            ref={videoRef} 
            className={`absolute w-full h-full object-cover ${cameraMode === 'user' && !capturedImage ? 'scale-x-[-1]' : ''}`} 
            playsInline
            muted
        />
        
        <canvas ref={canvasRef} className="hidden" />

        {capturedImage && (
            <img src={capturedImage} className="absolute w-full h-full object-cover" alt="Captured" />
        )}
      </div>

      {/* Footer Controls */}
      <div className="p-8 pb-12 bg-black/80 flex justify-center items-center gap-8">
        {capturedImage ? (
            <>
                <Button variant="outline" onClick={retakePhoto} disabled={isProcessing} className="h-12 w-12 rounded-full border-white text-white bg-transparent hover:bg-white/20 p-0">
                    <RefreshCw className="h-5 w-5" />
                </Button>
                
                <Button 
                    onClick={confirmPhoto} 
                    disabled={isProcessing}
                    className="h-16 px-8 rounded-full bg-green-600 hover:bg-green-500 text-white font-bold text-lg shadow-lg shadow-green-900/20"
                >
                    {isProcessing ? <Loader2 className="animate-spin h-6 w-6" /> : <><Check className="h-6 w-6 mr-2" /> Gunakan</>}
                </Button>
            </>
        ) : (
            <button 
                onClick={takePhoto}
                disabled={isLoading}
                className="h-20 w-20 rounded-full border-4 border-white flex items-center justify-center bg-white/20 hover:bg-white/30 active:scale-95 transition-all shadow-lg"
            >
                <div className="h-16 w-16 bg-white rounded-full"></div>
            </button>
        )}
      </div>
    </div>
  );
}