"use client";

import dynamic from "next/dynamic";

const LocationPickerMap = dynamic(() => import("./LocationPickerMap"), {
  ssr: false,
  loading: () => (
    <div className="h-64 w-full rounded-lg bg-gray-100 animate-pulse flex items-center justify-center text-sm text-gray-500">
      ম্যাপ লোড হচ্ছে...
    </div>
  ),
});

interface LocationPickerProps {
  initialLat?: number;
  initialLng?: number;
  onLocationSelect: (lat: number, lng: number) => void;
}

export default function LocationPicker(props: LocationPickerProps) {
  return <LocationPickerMap {...props} />;
}