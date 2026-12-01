import { WasteCategory } from '@/types';

export interface ReportDraft {
  photos: File[];
  latitude: number | null;
  longitude: number | null;
  wasteCategory: WasteCategory;
}

export function getReportDraftError(draft: ReportDraft): string | null {
  if (draft.photos.length === 0) return 'Add at least one clear photo of the waste.';
  if (draft.latitude === null || draft.longitude === null) {
    return 'Allow location access or adjust the pin before submitting.';
  }
  if (
    !Number.isFinite(draft.latitude) ||
    !Number.isFinite(draft.longitude) ||
    draft.latitude < -90 ||
    draft.latitude > 90 ||
    draft.longitude < -180 ||
    draft.longitude > 180
  ) {
    return 'Choose a valid location on the map.';
  }
  return null;
}
