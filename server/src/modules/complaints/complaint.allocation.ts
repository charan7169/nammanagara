export interface AreaAllocation {
  collectionAreaId: string;
  zonalOfficeId: string;
}

export interface AllocationState {
  collectionAreaId: string | null;
  zonalOfficeId: string | null;
  requiresGeographicAllocation: boolean;
}

export function getAllocationState(allocation: AreaAllocation | null): AllocationState {
  return allocation
    ? {
        collectionAreaId: allocation.collectionAreaId,
        zonalOfficeId: allocation.zonalOfficeId,
        requiresGeographicAllocation: false,
      }
    : {
        collectionAreaId: null,
        zonalOfficeId: null,
        requiresGeographicAllocation: true,
      };
}
