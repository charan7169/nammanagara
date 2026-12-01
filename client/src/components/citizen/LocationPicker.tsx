import React from 'react';
import { CircleMarker, MapContainer, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';

interface LocationPickerProps {
  latitude: number | null;
  longitude: number | null;
  onChange: (latitude: number, longitude: number) => void;
}

const DEFAULT_CENTER: [number, number] = [12.9716, 77.5946];

function PinSetter({ onChange }: Pick<LocationPickerProps, 'onChange'>) {
  useMapEvents({
    click(event) {
      onChange(event.latlng.lat, event.latlng.lng);
    },
  });
  return null;
}

function Recenter({ center }: { center: [number, number] }) {
  const map = useMap();
  React.useEffect(() => { map.setView(center, map.getZoom()); }, [center, map]);
  return null;
}

export const LocationPicker: React.FC<LocationPickerProps> = ({ latitude, longitude, onChange }) => {
  const center: [number, number] = latitude !== null && longitude !== null
    ? [latitude, longitude]
    : DEFAULT_CENTER;

  return (
    <div className="overflow-hidden rounded-xl border border-neutral-200">
      <MapContainer center={center} zoom={15} className="h-56 w-full" scrollWheelZoom={false}>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <Recenter center={center} />
        <PinSetter onChange={onChange} />
        {latitude !== null && longitude !== null && (
          <CircleMarker center={[latitude, longitude]} radius={10} pathOptions={{ color: '#166534', fillColor: '#22c55e', fillOpacity: 0.9 }} />
        )}
      </MapContainer>
      <p className="px-3 py-2 text-xs text-neutral-500">Tap the map to adjust your report location.</p>
    </div>
  );
};
