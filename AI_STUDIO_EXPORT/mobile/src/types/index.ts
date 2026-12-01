export type TaskStatus =
  | 'assigned'
  | 'en_route'
  | 'arrived'
  | 'in_progress'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type TaskPriority = 'urgent' | 'high' | 'medium' | 'low';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: string;
  zonalOfficeId?: string;
  isActive: boolean;
}

export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
}

export interface DriverTaskSummary {
  id: string;
  complaintId: string;
  complaintNumber: string;
  priority: TaskPriority | string;
  wasteCategory: string;
  address: string | null;
  description: string | null;
  status: 'assigned' | 'en_route' | 'arrived' | 'in_progress';
  latitude: number;
  longitude: number;
  distanceKm: number | null;
  estimatedMinutes: number | null;
  citizenName: string;
  collectionAreaName: string | null;
}

export interface DriverDashboardData {
  unit: {
    unitId: string;
    unitCode: string;
    unitName: string;
    dutyStatus: string;
    isAvailable: boolean;
    vehicle: {
      registrationNumber: string;
      vehicleType: string;
    };
  } | null;
  activeSession: {
    id: string;
    startedAt: string;
  } | null;
  currentTask: DriverTaskSummary | null;
  upcomingTasks: DriverTaskSummary[];
  stats: {
    completedToday: number;
    pendingCount: number;
  };
}

export interface DriverTaskDetailData {
  id: string;
  complaintId: string;
  complaintNumber: string;
  priority: TaskPriority | string;
  wasteCategory: string;
  address: string | null;
  description: string | null;
  status: TaskStatus;
  latitude: number;
  longitude: number;
  citizenName: string;
  collectionAreaName: string | null;
  photos: string[];
  completionPhotos: string[];
  timeline: Array<{
    status: string;
    notes: string | null;
    changedAt: string;
  }>;
}

export interface DriverHistoryItem {
  id: string;
  complaintNumber: string;
  address: string | null;
  wasteCategory: string;
  completedAt: string;
  verificationStatus: 'verified' | 'disputed' | 'pending_verification';
}

export interface DriverHistoryResponse {
  success: boolean;
  data: DriverHistoryItem[];
  summary: {
    total: number;
    verifiedCount: number;
  };
}

export interface DriverProfileData {
  driver: {
    id: string;
    name: string;
    phone: string;
    email: string | null;
    licenseNumber: string | null;
    rating: number;
    totalCollections: number;
    thisMonthCollections: number;
    incentivePoints: number;
  };
  unit: {
    unitCode: string;
    unitName: string;
    vehicle: {
      registrationNumber: string;
      vehicleType: string;
    };
    areas: Array<{
      id: string;
      name: string;
      code: string;
    }>;
  } | null;
  activeSession: {
    id: string;
    startedAt: string;
  } | null;
  shift: {
    shiftType: string;
    startTime: string;
    endTime: string;
  } | null;
}

export interface CollectorNotification {
  id: string;
  type: 'task_assigned' | 'complaint_verified' | 'duty_alert' | 'sync';
  title: string;
  body: string;
  taskId?: string;
  complaintNumber?: string;
  receivedAt: string;
  read: boolean;
}

export interface QueuedAction {
  id: string;
  type: 'location' | 'task_status' | 'task_complete';
  dedupeKey: string;
  payload: Record<string, unknown>;
  createdAt: string;
  attempts: number;
}

export interface AppSettings {
  highAccuracyGps: boolean;
  notificationsEnabled: boolean;
  soundAlertsEnabled: boolean;
  language: 'en' | 'kn';
  serverBaseUrl: string;
}
