// ============================================================================
// NAMMA NAGARA — Core Backend TypeScript Types & Enums
// ============================================================================

export enum UserRole {
  SUPER_ADMIN = 'super_admin',
  MANAGER = 'manager',
  OPERATOR = 'operator',
  VERIFIER = 'verifier',
  DRIVER = 'driver',
  CITIZEN = 'citizen',
}

export enum OfficeUserRole {
  MANAGER = 'manager',
  OPERATOR = 'operator',
  VERIFIER = 'verifier',
}

export enum ActorType {
  CITIZEN = 'citizen',
  DRIVER = 'driver',
  OFFICE_USER = 'office_user',
  SUPER_ADMIN = 'super_admin',
  SYSTEM = 'system',
}

export enum ComplaintStatus {
  SUBMITTED = 'submitted',
  ASSIGNED = 'assigned',
  DRIVER_EN_ROUTE = 'driver_en_route',
  COLLECTING = 'collecting',
  COMPLETED = 'completed',
  AWAITING_VERIFICATION = 'awaiting_verification',
  VERIFIED = 'verified',
  DISPUTED = 'disputed',
  REOPENED = 'reopened',
  CLOSED = 'closed',
}

export enum TaskStatus {
  PENDING = 'pending',
  ASSIGNED = 'assigned',
  EN_ROUTE = 'en_route',
  ARRIVED = 'arrived',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

export enum DriverStatus {
  OFF_DUTY = 'off_duty',
  AVAILABLE = 'available',
  EN_ROUTE = 'en_route',
  COLLECTING = 'collecting',
  RETURNING = 'returning',
  BREAK = 'break',
}

export enum WasteCategory {
  MIXED = 'mixed',
  ORGANIC = 'organic',
  DRY = 'dry',
  HAZARDOUS = 'hazardous',
  CONSTRUCTION = 'construction',
  E_WASTE = 'e_waste',
  BULK = 'bulk',
}

export enum Priority {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  URGENT = 'urgent',
}

export enum VehicleType {
  AUTO = 'auto',
  MINI_TRUCK = 'mini_truck',
  COMPACTOR = 'compactor',
  TIPPER = 'tipper',
}

export enum ShiftType {
  MORNING = 'morning',
  AFTERNOON = 'afternoon',
  EVENING = 'evening',
}

export enum NotificationType {
  COMPLAINT_UPDATE = 'complaint_update',
  TASK_ASSIGNED = 'task_assigned',
  SLA_WARNING = 'sla_warning',
  VERIFICATION_NEEDED = 'verification_needed',
  SYSTEM = 'system',
}

export interface Coordinate {
  lat: number;
  lng: number;
}

export interface JwtPayload {
  userId: string;
  role: UserRole;
  zonalOfficeId?: string;
  iat?: number;
  exp?: number;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  zonalOfficeId?: string | null;
  phone?: string | null;
  avatarUrl?: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface Citizen {
  id: string;
  googleId: string | null;
  name: string;
  email: string;
  phone: string | null;
  avatarUrl: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface Driver {
  id: string;
  zonalOfficeId: string;
  name: string;
  phone: string;
  email: string | null;
  licenseNumber: string | null;
  avatarUrl: string | null;
  isActive: boolean;
  rating: number;
  totalCollections: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface ZonalOffice {
  id: string;
  name: string;
  code: string;
  address: string;
  city: string;
  state: string;
  phone: string | null;
  email: string | null;
  isActive: boolean;
  jurisdictionPolygon: Coordinate[] | null;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface OfficeUser {
  id: string;
  zonalOfficeId: string;
  name: string;
  email: string;
  role: OfficeUserRole;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface Vehicle {
  id: string;
  zonalOfficeId: string;
  registrationNumber: string;
  vehicleType: VehicleType;
  capacityKg: number | null;
  isAvailable: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface CollectionArea {
  id: string;
  zonalOfficeId: string;
  name: string;
  code: string;
  boundary: Coordinate[] | null;
  wardNumber: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface Complaint {
  id: string;
  complaintNumber: string;
  citizenId: string;
  location: Coordinate;
  address: string | null;
  landmark: string | null;
  collectionAreaId: string | null;
  zonalOfficeId: string | null;
  wasteCategory: WasteCategory;
  description: string | null;
  priority: Priority;
  status: ComplaintStatus;
  isDuplicate: boolean;
  duplicateOf: string | null;
  createdAt: Date;
  updatedAt: Date;
  resolvedAt: Date | null;
}

export interface CollectionTask {
  id: string;
  complaintId: string;
  zonalOfficeId: string;
  collectorUnitId?: string | null;
  assignedDriverId: string | null;
  assignedVehicleId: string | null;
  priorityScore: number;
  estimatedDurationMinutes: number | null;
  status: TaskStatus;
  assignedAt: Date | null;
  startedAt: Date | null;
  arrivedAt: Date | null;
  completedAt: Date | null;
  cancelledAt: Date | null;
  cancellationReason: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CollectorUnit {
  id: string;
  zonalOfficeId: string;
  unitCode: string;
  name: string;
  currentDriverId: string | null;
  currentVehicleId: string | null;
  dutyStatus: DriverStatus;
  isAvailable: boolean;
  isActive: boolean;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface Notification {
  id: string;
  recipientType: ActorType;
  recipientId: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
  type: NotificationType;
  isRead: boolean;
  readAt: Date | null;
  createdAt: Date;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  message?: string;
  data?: T;
  errors?: unknown;
}

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface PaginatedResponse<T = unknown> {
  success: boolean;
  message?: string;
  data: T[];
  pagination: PaginationMeta;
}
