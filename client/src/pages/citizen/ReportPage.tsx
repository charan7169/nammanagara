import React, { useEffect, useState } from 'react';
import { Camera, Crosshair, MapPin, Upload } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { LocationPicker } from '@/components/citizen/LocationPicker';
import { api } from '@/utils/api';
import { getReportDraftError } from '@/utils/reportDraft';
import { type CitizenReport, WasteCategory, type ApiResponse } from '@/types';

const categories: Array<{ value: WasteCategory; label: string }> = [
  { value: WasteCategory.MIXED, label: 'Mixed' }, { value: WasteCategory.ORGANIC, label: 'Organic' },
  { value: WasteCategory.DRY, label: 'Dry' }, { value: WasteCategory.HAZARDOUS, label: 'Hazardous' },
  { value: WasteCategory.CONSTRUCTION, label: 'Construction' }, { value: WasteCategory.E_WASTE, label: 'E-waste' }, { value: WasteCategory.BULK, label: 'Bulk' },
];

const ReportPage: React.FC = () => {
  const navigate = useNavigate();
  const [photos, setPhotos] = useState<File[]>([]);
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [wasteCategory, setWasteCategory] = useState(WasteCategory.MIXED);
  const [description, setDescription] = useState('');
  const [locating, setLocating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);

  const captureLocation = () => {
    if (!navigator.geolocation) { setLocationError('Location is not supported by this browser. Adjust the map pin instead.'); return; }
    setLocating(true); setLocationError(null);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => { setLatitude(coords.latitude); setLongitude(coords.longitude); setLocating(false); },
      () => { setLocationError('We could not access your location. Allow permission or adjust the map pin.'); setLocating(false); },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }
    );
  };

  useEffect(() => { captureLocation(); }, []);
  const addPhotos = (files: FileList | null) => {
    const next = Array.from(files ?? []).filter((file) => ['image/jpeg', 'image/png', 'image/webp'].includes(file.type));
    if (next.length !== (files?.length ?? 0)) toast.error('Use JPEG, PNG, or WebP photos.');
    setPhotos((current) => [...current, ...next].slice(0, 3));
  };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const error = getReportDraftError({ photos, latitude, longitude, wasteCategory });
    if (error) { toast.error(error); return; }
    const formData = new FormData();
    photos.forEach((photo) => formData.append('photos', photo));
    formData.set('latitude', String(latitude)); formData.set('longitude', String(longitude));
    formData.set('wasteCategory', wasteCategory); if (description.trim()) formData.set('description', description.trim());
    setSubmitting(true);
    try {
      const response = await api.post<ApiResponse<{ complaint: CitizenReport }>, FormData>('/citizen/complaints', formData);
      const complaint = response.data?.complaint;
      if (!complaint) throw new Error(response.message ?? 'Report could not be submitted.');
      toast.success(complaint.requiresGeographicAllocation ? 'Report submitted for area allocation.' : 'Garbage report submitted.');
      navigate(`/citizen/reports/${complaint.id}`, { replace: true });
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Report could not be submitted.'); }
    finally { setSubmitting(false); }
  };

  return <form onSubmit={submit} className="mx-auto max-w-lg space-y-5">
    <header><h1 className="text-2xl font-bold text-neutral-900">Report garbage</h1><p className="mt-1 text-sm text-neutral-500">Add a photo and confirm the location. It takes about a minute.</p></header>
    <Card className="space-y-3"><div className="flex items-center justify-between"><h2 className="font-semibold text-neutral-800">Photo evidence</h2><span className="text-xs text-neutral-500">{photos.length}/3</span></div>
      <div className="grid grid-cols-3 gap-2">{photos.map((photo, index) => <div key={`${photo.name}-${index}`} className="relative aspect-square overflow-hidden rounded-lg bg-neutral-100"><img src={URL.createObjectURL(photo)} alt={`Selected waste photo ${index + 1}`} className="h-full w-full object-cover" /><button type="button" onClick={() => setPhotos((current) => current.filter((_, itemIndex) => itemIndex !== index))} className="absolute right-1 top-1 rounded-full bg-white px-2 py-0.5 text-xs shadow">Remove</button></div>)}</div>
      <label className="flex min-h-24 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-civic-300 bg-civic-50 text-sm font-semibold text-civic-800"><Camera className="h-6 w-6" />Capture or choose photo<input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" multiple onChange={(event) => addPhotos(event.target.files)} /></label>
    </Card>
    <Card className="space-y-3"><div className="flex items-center justify-between"><div><h2 className="font-semibold text-neutral-800">Location</h2><p className="text-xs text-neutral-500">Your phone location is used to find the right collection area.</p></div><Button type="button" variant="outline" size="sm" loading={locating} onClick={captureLocation} leftIcon={<Crosshair className="h-4 w-4" />}>Locate</Button></div>
      {locationError && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">{locationError}</p>}
      <LocationPicker latitude={latitude} longitude={longitude} onChange={(lat, lng) => { setLatitude(lat); setLongitude(lng); setLocationError(null); }} />
      {latitude !== null && longitude !== null && <div className="flex items-center gap-2 text-xs text-neutral-500"><MapPin className="h-4 w-4 text-civic-700" />{latitude.toFixed(6)}, {longitude.toFixed(6)}</div>}
    </Card>
    <Card className="space-y-4"><div><label className="mb-2 block text-sm font-semibold text-neutral-800">Waste category</label><select value={wasteCategory} onChange={(event) => setWasteCategory(event.target.value as WasteCategory)} className="w-full rounded-xl border border-neutral-300 bg-white px-3 py-3 text-sm">{categories.map((category) => <option key={category.value} value={category.value}>{category.label}</option>)}</select></div><div><label className="mb-2 block text-sm font-semibold text-neutral-800">Short description <span className="font-normal text-neutral-400">(optional)</span></label><textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={500} rows={3} className="w-full rounded-xl border border-neutral-300 px-3 py-3 text-sm" placeholder="Landmark or any helpful detail" /></div></Card>
    <Button type="submit" size="lg" fullWidth loading={submitting} leftIcon={<Upload className="h-5 w-5" />}>Submit report</Button>
  </form>;
};
export default ReportPage;
