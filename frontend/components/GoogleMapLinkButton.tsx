interface GoogleMapLinkButtonProps {
  lat?: number | null;
  lng?: number | null;
  label?: string;
}

export default function GoogleMapLinkButton({
  lat,
  lng,
  label = "Google Maps-এ লোকেশন দেখুন",
}: GoogleMapLinkButtonProps) {
  if (!lat || !lng) return null;

  const googleMapsUrl = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

  return (
    <a
      href={googleMapsUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-white bg-emerald-600 rounded-md hover:bg-emerald-700 transition"
    >
      <span>🗺️</span>
      <span>{label}</span>
    </a>
  );
}