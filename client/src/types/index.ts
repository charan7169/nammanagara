// ============================================================================
// NAMMA NAGARA — Frontend TypeScript Types & Enums
// ============================================================================

export enum UserRole {
  SUPER_ADMIN = 'super_admin',
  ADMIN = 'admin',
  ZONAL_OFFICER = 'zonal_officer',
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

export enum AttendanceStatus {
  PRESENT = 'present',
  ABSENT = 'absent',
  LATE = 'late',
  HALF_DAY = 'half_day',
}

export enum PhotoType {
  ORIGINAL = 'original',
  COMPLETION = 'completion',
  DISPUTE = 'dispute',
  VERIFICATION = 'verification',
}

export enum EvidenceType {
  BEFORE_PHOTO = 'before_photo',
  AFTER_PHOTO = 'after_photo',
  LOCATION_PROOF = 'location_proof',
}

export enum AssignmentType {
  SYSTEM = 'system',
  MANUAL = 'manual',
}

export enum VerificationDecision {
  ACCEPTED = 'accepted',
  DISPUTED = 'disputed',
  AUTO_ACCEPTED = 'auto_accepted',
}

export enum OfficerDecision {
  ACCEPT_COMPLETION = 'accept_completion',
  REOPEN = 'reopen',
  NEEDS_INSPECTION = 'needs_inspection',
}

export enum IncentiveStatus {
  PENDING = 'pending',
  CONFIRMED = 'confirmed',
  REVOKED = 'revoked',
}

export enum IncentiveCondition {
  TIMELY_COMPLETION = 'timely_completion',
  HIGH_RATING = 'high_rating',
  STREAK = 'streak',
  VOLUME = 'volume',
  ZERO_DISPUTES = 'zero_disputes',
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

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  zonalOfficeId?: string | null;
  zonalOfficeName?: string | null;
  zonalOfficeCode?: string | null;
  phone?: string | null;
  avatarUrl?: string | null;
  googleId?: string | null;
  licenseNumber?: string | null;
  rating?: number;
  totalCollections?: number;
  isActive: boolean;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface Citizen {
  id: string;
  googleId: string | null;
  name: string;
  email: string;
  phone: string | null;
  avatarUrl: string | null;
  isActive: boolean;
  createdAt: string | Date;
  updatedAt: string | Date;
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
  status?: DriverStatus;
  createdAt: string | Date;
  updatedAt: string | Date;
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
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface OfficeUser {
  id: string;
  zonalOfficeId: string;
  name: string;
  email: string;
  role: OfficeUserRole;
  isActive: boolean;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface Vehicle {
  id: string;
  zonalOfficeId: string;
  registrationNumber: string;
  vehicleType: VehicleType;
  capacityKg: number | null;
  isAvailable: boolean;
  isActive: boolean;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface CollectionArea {
  id: string;
  zonalOfficeId: string;
  name: string;
  code: string;
  boundary: Coordinate[] | null;
  wardNumber: string | null;
  isActive: boolean;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface DriverShift {
  id: string;
  driverId: string;
  shiftType: ShiftType;
  startTime: string;
  endTime: string;
  daysOfWeek: number[];
  isActive: boolean;
  createdAt: string | Date;
}

export interface DriverAttendance {
  id: string;
  driverId: string;
  shiftId: string;
  date: string;
  checkIn: string | Date | null;
  checkOut: string | Date | null;
  status: AttendanceStatus;
}

export interface DriverLocation {
  id: string;
  driverId: string;
  sessionId: string;
  location: Coordinate;
  accuracy: number | null;
  speed: number | null;
  heading: number | null;
  recordedAt: string | Date;
}

export interface ComplaintPhoto {
  id: string;
  complaintId: string;
  photoUrl: string;
  photoType: PhotoType;
  uploadedByType: ActorType;
  uploadedById: string | null;
  uploadedAt: string | Date;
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
  photos?: ComplaintPhoto[];
  createdAt: string | Date;
  updatedAt: string | Date;
  resolvedAt: string | Date | null;
}

export interface CitizenReport {
  id: string;
  complaintNumber: string;
  location: { latitude: number; longitude: number };
  address: string | null;
  collectionAreaId: string | null;
  collectionAreaName: string | null;
  zonalOfficeId: string | null;
  wasteCategory: string;
  description: string | null;
  priority: string;
  status: string;
  requiresGeographicAllocation: boolean;
  photos: string[];
  completionPhotos?: string[];
  disputePhotos?: string[];
  completedAt?: string | null;
  collectorUnit?: { unitCode: string; unitName: string } | null;
  verification?: {
    decision: string;
    disputeReason: string | null;
    officerDecision: string | null;
    officerNotes: string | null;
    decidedAt: string | null;
  } | null;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
}

export interface CollectionTask {
  id: string;
  complaintId: string;
  zonalOfficeId: string;
  assignedDriverId: string | null;
  assignedVehicleId: string | null;
  priorityScore: number;
  estimatedDurationMinutes: number | null;
  status: TaskStatus;
  assignedAt: string | Date | null;
  startedAt: string | Date | null;
  arrivedAt: string | Date | null;
  completedAt: string | Date | null;
  cancelledAt: string | Date | null;
  cancellationReason: string | null;
  complaint?: Complaint;
  driver?: Driver;
  vehicle?: Vehicle;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface TaskAssignment {
  id: string;
  taskId: string;
  driverId: string;
  vehicleId: string | null;
  assignedBy: AssignmentType;
  assignedAt: string | Date;
  unassignedAt: string | Date | null;
  unassignmentReason: string | null;
}

export interface TaskStatusHistory {
  id: string;
  taskId: string;
  status: TaskStatus;
  changedByType: ActorType;
  changedById: string | null;
  notes: string | null;
  location: Coordinate | null;
  changedAt: string | Date;
}

export interface TaskSla {
  id: string;
  taskId: string;
  assignmentDeadline: string | Date | null;
  arrivalDeadline: string | Date | null;
  completionDeadline: string | Date | null;
  assignmentMet: boolean | null;
  arrivalMet: boolean | null;
  completionMet: boolean | null;
  isEscalated: boolean;
  escalatedAt: string | Date | null;
}

export interface TaskEvidence {
  id: string;
  taskId: string;
  evidenceType: EvidenceType;
  photoUrl: string | null;
  location: Coordinate | null;
  capturedAt: string | Date | null;
  uploadedAt: string | Date;
}

export interface CompletionVerification {
  id: string;
  taskId: string;
  complaintId: string;
  verifiedByType: ActorType;
  verifiedById: string | null;
  decision: VerificationDecision;
  citizenSatisfied: boolean | null;
  disputeReason: string | null;
  disputePhotoUrl: string | null;
  officerDecision: OfficerDecision | null;
  officerNotes: string | null;
  decidedAt: string | Date | null;
  createdAt: string | Date;
}

export interface IncentiveRule {
  id: string;
  name: string;
  description: string | null;
  points: number;
  conditionType: IncentiveCondition;
  isActive: boolean;
  createdAt: string | Date;
}

export interface DriverIncentive {
  id: string;
  driverId: string;
  taskId: string | null;
  ruleId: string;
  points: number;
  reason: string | null;
  status: IncentiveStatus;
  confirmedAt: string | Date | null;
  createdAt: string | Date;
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
  readAt: string | Date | null;
  createdAt: string | Date;
}

export interface AuditLog {
  id: string;
  actorType: ActorType;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  oldData: Record<string, unknown> | null;
  newData: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: string | Date;
}

export interface AuthState {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
}

export interface AuthResponseData {
  token: string;
  user: User;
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

export interface ZonalOverviewStats {
  totalComplaints: number;
  pendingComplaints: number;
  inProgressComplaints: number;
  completedComplaints: number;
  disputedComplaints: number;
  unallocatedComplaints: number;
  activeCollectorUnits: number;
  availableCollectorUnits: number;
  onDutyCollectorUnits: number;
  overdueTasks: number;
}

export interface ZonalComplaintSummary {
  id: string;
  complaintNumber: string;
  citizenName: string;
  citizenEmail: string;
  latitude: number;
  longitude: number;
  address: string | null;
  landmark: string | null;
  collectionAreaId: string | null;
  collectionAreaName: string | null;
  zonalOfficeId: string | null;
  wasteCategory: string;
  description: string | null;
  priority: string;
  status: string;
  requiresGeographicAllocation: boolean;
  photos: string[];
  assignedUnitId: string | null;
  assignedUnitCode: string | null;
  assignedUnitName: string | null;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
}

export interface ZonalCollectionArea {
  id: string;
  zonalOfficeId: string;
  name: string;
  code: string;
  wardNumber: string | null;
  isActive: boolean;
  boundary: Coordinate[];
  complaintCount: number;
  resolvedComplaintCount: number;
  assignedUnitCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CollectorUnitSummary {
  id: string;
  zonalOfficeId: string;
  unitCode: string;
  name: string;
  dutyStatus: DriverStatus;
  isAvailable: boolean;
  isActive: boolean;
  notes: string | null;
  driver: {
    id: string;
    name: string;
    phone: string;
    email: string | null;
    licenseNumber: string | null;
    rating: number;
    totalCollections: number;
    isActive: boolean;
  } | null;
  vehicle: {
    id: string;
    registrationNumber: string;
    vehicleType: VehicleType;
    capacityKg: number | null;
    isAvailable: boolean;
    isActive: boolean;
  } | null;
  areas: Array<{
    id: string;
    name: string;
    code: string;
    isPrimary: boolean;
  }>;
  currentLocation: {
    latitude: number;
    longitude: number;
    accuracy: number | null;
    recordedAt: string;
  } | null;
  pendingTasks: number;
  completedTasks: number;
  createdAt: string;
  updatedAt: string;
}

export interface CollectorUnitDetail extends CollectorUnitSummary {
  driverHistory: Array<{
    id: string;
    driverId: string;
    driverName: string;
    driverPhone: string;
    assignedAt: string;
    unassignedAt: string | null;
    unassignmentReason: string | null;
  }>;
  vehicleHistory: Array<{
    id: string;
    vehicleId: string;
    registrationNumber: string;
    vehicleType: VehicleType;
    assignedAt: string;
    unassignedAt: string | null;
    unassignmentReason: string | null;
  }>;
}

export interface AvailableUnitResources {
  drivers: Array<{
    id: string;
    name: string;
    phone: string;
    email: string | null;
    licenseNumber: string | null;
  }>;
  vehicles: Array<{
    id: string;
    registrationNumber: string;
    vehicleType: VehicleType;
    capacityKg: number | null;
  }>;
}

export interface ZonalDisputeItem {
  complaintId: string;
  complaintNumber: string;
  taskId: string | null;
  status: string;
  wasteCategory: string;
  address: string | null;
  latitude: number;
  longitude: number;
  citizenName: string;
  citizenEmail?: string;
  citizenPhone?: string | null;
  completedAt?: string | null;
  evidenceGps?: {
    latitude: number;
    longitude: number;
    capturedAt: string | null;
  } | null;
  collectorUnit: {
    id: string;
    unitCode: string;
    name: string;
    driverName: string | null;
    vehicleReg: string | null;
  } | null;
  originalPhotos: string[];
  completionPhotos: string[];
  disputePhotos: string[];
  disputeReason: string | null;
  officerDecision: string | null;
  officerNotes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ZonalTaskItem {
  id: string;
  complaintId: string;
  complaintNumber: string;
  wasteCategory: string;
  priority: string;
  status: string;
  priorityScore: number;
  address: string | null;
  collectionAreaName: string | null;
  unitId: string | null;
  unitCode: string | null;
  unitName: string | null;
  driverName: string | null;
  vehicleReg: string | null;
  assignedAt: string | null;
  startedAt: string | null;
  arrivedAt: string | null;
  completedAt: string | null;
  completionDeadline: string | null;
  isEscalated: boolean;
  createdAt: string;
}

export interface ZonalAnalyticsData {
  areaPerformance: Array<{
    areaId: string;
    areaName: string;
    areaCode: string;
    totalComplaints: number;
    resolvedComplaints: number;
    disputedComplaints: number;
  }>;
  unitPerformance: Array<{
    unitId: string;
    unitCode: string;
    unitName: string;
    driverName: string | null;
    completedTasks: number;
    pendingTasks: number;
    dutyStatus: string;
  }>;
  categoryBreakdown: Array<{
    wasteCategory: string;
    count: number;
  }>;
}

export interface ZonalSettingsInfo {
  office: {
    id: string;
    name: string;
    code: string;
    address: string;
    city: string;
    state: string;
    phone: string | null;
    email: string | null;
    isActive: boolean;
  };
  staff: Array<{
    id: string;
    name: string;
    email: string;
    role: string;
    isActive: boolean;
  }>;
}
