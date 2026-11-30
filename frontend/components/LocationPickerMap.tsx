"use client";

import { useState } from "react";
import { MapContainer, TileLayer, Marker, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const markerIcon = L.icon({
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
});

interface LocationPickerMapProps {
  initialLat?: number;
  initialLng?: number;
  onLocationSelect: (lat: number, lng: number) => void;
}

function ClickHandler({ onSelect }: { onSelect: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onSelect(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}

export default function LocationPickerMap({
  initialLat = 23.8103, // ডিফল্ট: ঢাকা
  initialLng = 90.4125,
  onLocationSelect,
}: LocationPickerMapProps) {
  const [position, setPosition] = useState<[number, number]>([initialLat, initialLng]);

  const handleSelect = (lat: number, lng: number) => {
    setPosition([lat, lng]);
    onLocationSelect(lat, lng);
  };

  const handleCurrentLocation = () => {
    if ("geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition((pos) => {
        handleSelect(pos.coords.latitude, pos.coords.longitude);
      });
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-gray-700">
          ম্যাপে ক্লিক করে সঠিক লোকেশন পিন করুন
        </span>
        <button
          type="button"
          onClick={handleCurrentLocation}
          className="text-xs bg-blue-50 text-blue-600 px-2.5 py-1 rounded border border-blue-200 hover:bg-blue-100"
        >
          📍 আমার বর্তমান লোকেশন নিন
        </button>
      </div>

      <div className="h-64 w-full rounded-lg overflow-hidden border border-gray-300 relative z-0">
        <MapContainer center={position} zoom={13} style={{ height: "100%", width: "100%" }}>
          <TileLayer
            attribution="&copy; OpenStreetMap contributors"
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <Marker position={position} icon={markerIcon} />
          <ClickHandler onSelect={handleSelect} />
        </MapContainer>
      </div>

      <p className="text-xs text-gray-500">
        নির্বাচিত কো-অর্ডিনেট: {position[0].toFixed(5)}, {position[1].toFixed(5)}
      </p>
    </div>
  );
}