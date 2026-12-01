import { describe, expect, it } from 'vitest';
import { getReportDraftError } from './reportDraft';
import { WasteCategory } from '@/types';

describe('getReportDraftError', () => {
  it('requires a photo and location before a report can be submitted', () => {
    expect(
      getReportDraftError({
        photos: [],
        latitude: null,
        longitude: null,
        wasteCategory: WasteCategory.MIXED,
      })
    ).toBe('Add at least one clear photo of the waste.');

    expect(
      getReportDraftError({
        photos: [new File(['photo'], 'waste.jpg', { type: 'image/jpeg' })],
        latitude: null,
        longitude: null,
        wasteCategory: WasteCategory.MIXED,
      })
    ).toBe('Allow location access or adjust the pin before submitting.');
  });

  it('rejects invalid coordinates and accepts a complete draft', () => {
    expect(
      getReportDraftError({
        photos: [new File(['photo'], 'waste.jpg', { type: 'image/jpeg' })],
        latitude: 91,
        longitude: 77.5946,
        wasteCategory: WasteCategory.MIXED,
      })
    ).toBe('Choose a valid location on the map.');

    expect(
      getReportDraftError({
        photos: [new File(['photo'], 'waste.jpg', { type: 'image/jpeg' })],
        latitude: 12.9716,
        longitude: 77.5946,
        wasteCategory: WasteCategory.MIXED,
      })
    ).toBeNull();
  });
});
