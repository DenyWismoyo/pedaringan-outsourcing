// LOKASI FILE: src/components/ui/location-picker.tsx
"use client";

import { useEffect, useState, useMemo, useRef } from "react";
import dynamic from "next/dynamic";
import { Loader2, MapPin, Search, Crosshair } from "lucide-react"; // Tambah Icon Search
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input"; // Import Input
import { toast } from "sonner"; // Import Toast untuk feedback

// Interfaces
interface LocationPickerProps {
  lat: number;
  lng: number;
  onLocationSelect: (lat: number, lng: number) => void;
  radius?: number; 
}

// -- BAGIAN 1: KOMPONEN PETA (Internal) --
import { MapContainer, TileLayer, Marker, Popup, Circle, useMapEvents, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import L from "leaflet";

const iconUrl = "https://unpkg.com/leaflet@1.9.3/dist/images/marker-icon.png";
const iconRetinaUrl = "https://unpkg.com/leaflet@1.9.3/dist/images/marker-icon-2x.png";
const shadowUrl = "https://unpkg.com/leaflet@1.9.3/dist/images/marker-shadow.png";

const customIcon = new L.Icon({
  iconUrl: iconUrl,
  iconRetinaUrl: iconRetinaUrl,
  shadowUrl: shadowUrl,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41]
});

// Component Helper: Agar peta ikut bergerak saat koordinat berubah dari luar (Search)
function MapUpdater({ lat, lng }: { lat: number, lng: number }) {
  const map = useMap();
  useEffect(() => {
    map.flyTo([lat, lng], 17); // Zoom level 17 (Cukup dekat untuk presisi gedung)
  }, [lat, lng, map]);
  return null;
}

function MapEvents({ onLocationSelect }: { onLocationSelect: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onLocationSelect(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}

function LocationPickerInternal({ lat, lng, onLocationSelect, radius }: LocationPickerProps) {
  const markerRef = useRef<L.Marker>(null);

  const eventHandlers = useMemo(
    () => ({
      dragend() {
        const marker = markerRef.current;
        if (marker != null) {
          const { lat, lng } = marker.getLatLng();
          onLocationSelect(lat, lng);
        }
      },
    }),
    [onLocationSelect]
  );

  return (
    <MapContainer 
      center={[lat, lng]} 
      zoom={15} 
      style={{ height: "100%", width: "100%" }}
      scrollWheelZoom={false} // Disable scroll agar tidak mengganggu scroll halaman
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      
      {/* Update peta saat search berhasil */}
      <MapUpdater lat={lat} lng={lng} />
      
      <MapEvents onLocationSelect={onLocationSelect} />
      
      {radius && (
         <Circle 
            center={[lat, lng]}
            radius={radius}
            pathOptions={{ color: 'blue', fillColor: 'blue', fillOpacity: 0.1 }}
         />
      )}

      <Marker
        draggable={true}
        eventHandlers={eventHandlers}
        position={[lat, lng]}
        icon={customIcon}
        ref={markerRef}
      >
        <Popup>Titik Presensi</Popup>
      </Marker>
    </MapContainer>
  );
}

// -- BAGIAN 2: WRAPPER UTAMA DENGAN SEARCH --
export function LocationPicker(props: LocationPickerProps) {
  // State untuk pencarian
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearching, setIsSearching] = useState(false);

  // Validasi koordinat agar tidak error map
  const safeProps = {
    ...props,
    lat: props.lat || -6.175392,
    lng: props.lng || 106.827153
  };

  // Fungsi Cari Alamat (Nominatim OpenStreetMap)
  const handleSearch = async () => {
    if (!searchQuery) return;
    setIsSearching(true);
    try {
        const response = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(searchQuery)}`);
        const data = await response.json();

        if (data && data.length > 0) {
            const firstResult = data[0];
            const newLat = parseFloat(firstResult.lat);
            const newLng = parseFloat(firstResult.lon);
            
            props.onLocationSelect(newLat, newLng);
            toast.success(`Lokasi ditemukan: ${firstResult.display_name}`);
        } else {
            toast.error("Lokasi tidak ditemukan. Coba nama gedung atau jalan.");
        }
    } catch (error) {
        toast.error("Gagal mencari lokasi.");
    } finally {
        setIsSearching(false);
    }
  };

  const handleGetCurrentLocation = () => {
    if (navigator.geolocation) {
        toast.info("Mengambil lokasi perangkat...");
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                props.onLocationSelect(pos.coords.latitude, pos.coords.longitude);
                toast.success("Berhasil pindah ke lokasi Anda.");
            },
            (err) => {
                toast.error("Gagal mendapatkan lokasi GPS.");
            },
            { enableHighAccuracy: true }
        );
    } else {
        toast.error("Browser tidak mendukung GPS.");
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end justify-between">
          <label className="text-xs font-semibold text-slate-500 uppercase flex items-center gap-1">
             <MapPin className="h-3 w-3" /> Tentukan Titik Lokasi
          </label>
          <div className="text-[10px] text-slate-400 text-right">
             Pastikan titik tepat di atap gedung.
          </div>
      </div>

      {/* SEARCH BAR BARU */}
      <div className="flex gap-2">
         <Input 
            placeholder="Cari nama gedung, jalan, atau kota..." 
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
            className="text-sm h-9"
         />
         <Button 
            size="sm" 
            variant="default"
            className="h-9 px-3 bg-slate-800 hover:bg-slate-900"
            onClick={handleSearch}
            disabled={isSearching}
         >
            {isSearching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
         </Button>
         <Button 
            size="sm" 
            variant="outline"
            className="h-9 px-3"
            onClick={handleGetCurrentLocation}
            title="Gunakan Lokasi Saya Saat Ini"
         >
            <Crosshair className="h-4 w-4" />
         </Button>
      </div>
      
      <div className="h-[350px] w-full border-2 border-slate-200 rounded-lg overflow-hidden relative shadow-inner z-0">
         <LocationPickerInternal {...safeProps} />
         
         <div className="absolute bottom-2 left-2 bg-white/90 px-2 py-1 rounded text-[10px] font-mono shadow z-[400]">
            Lat: {safeProps.lat.toFixed(6)}, Lng: {safeProps.lng.toFixed(6)}
         </div>
      </div>
    </div>
  );
}