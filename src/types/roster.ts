export type Rank =
  | 'Capitán'
  | 'Teniente'
  | 'Sargento'
  | 'Cabo'
  | 'Bombero Voluntario'
  | 'Bombero';

export type CompanyRole =
  | 'Voluntario'
  | 'Sin cargo'
  | 'Director'
  | 'Secretario(a)'
  | 'Tesorero(a)'
  | 'Capitán'
  | 'Teniente 1°'
  | 'Teniente de Máquina'
  | 'Ayudante de Compañía'
  | 'Instructor de Cadetes'
  | 'Estandarte';

export type Specialty =
  | 'Maquinista'
  | 'Rescate'
  | 'MatPel'
  | 'Prehospitalaria'
  | 'Forestal'
  | 'General';

export type AvailabilityPreference =
  | 'Cualquiera'
  | 'Diurno'
  | 'Nocturno'
  | 'Fines de semana';

export type VolunteerStatus = 'Activo' | 'Licencia' | 'Reserva' | 'Liberado por salud';

export type ShiftType = 'diurno' | 'nocturno' | 'guardia';

export type GuardDaysMode = 'sab_dom' | 'vie_dom' | 'lun_dom';

export type ConfirmationStatus = 'Confirmado' | 'Pendiente' | 'Reemplazo';

export type AttendanceStatus = 'Pendiente' | 'Presente' | 'Ausente' | 'Reemplazo';

export type ShiftRole =
  | 'Oficial a Cargo'
  | 'Maquinista'
  | 'Pitón / Rescate'
  | 'Voluntario';

export type AbsenceReason =
  | 'Laboral'
  | 'Médico'
  | 'Personal'
  | 'Comisión'
  | 'Capacitación';

export type AbsenceStatus = 'Aprobado' | 'Pendiente' | 'Rechazado';

export type QuarteringType = 'Acuartelamiento Preventivo' | 'Acuartelamiento General';

export type QuarteringStatus = 'Activo' | 'Finalizado' | 'Cancelado';

export type QuarteringTargetGroup =
  | 'Toda la compañía'
  | 'Oficiales y Maquinistas'
  | 'Guardia reforzada';

export type QuarteringResponseStatus =
  | 'Convocado'
  | 'Confirmado'
  | 'En cuartel'
  | 'No disponible';

export type AttendanceReportType =
  | 'Guardia'
  | 'Emergencia'
  | 'Academia'
  | 'Acuartelamiento'
  | 'Citación / Reunión';

export type AttendanceReportStatus = 'Borrador' | 'Emitido';

export type AttendanceReportMark = 'Presente' | 'Ausente' | 'Con permiso' | 'Exento';

export const RANKS: Rank[] = [
  'Capitán',
  'Teniente',
  'Sargento',
  'Cabo',
  'Bombero Voluntario',
];

export const COMPANY_ROLES: CompanyRole[] = [
  'Voluntario',
  'Director',
  'Secretario(a)',
  'Tesorero(a)',
  'Capitán',
  'Teniente 1°',
  'Teniente de Máquina',
  'Ayudante de Compañía',
  'Instructor de Cadetes',
  'Estandarte',
  'Sin cargo',
];

export const SPECIALTIES: Specialty[] = [
  'Maquinista',
  'Rescate',
  'MatPel',
  'Prehospitalaria',
  'Forestal',
  'General',
];

export const AVAILABILITY_PREFERENCES: AvailabilityPreference[] = [
  'Cualquiera',
  'Diurno',
  'Nocturno',
  'Fines de semana',
];

export const VOLUNTEER_STATUSES: VolunteerStatus[] = [
  'Activo',
  'Licencia',
  'Reserva',
  'Liberado por salud',
];

export const SHIFT_ROLES: ShiftRole[] = [
  'Oficial a Cargo',
  'Maquinista',
  'Pitón / Rescate',
  'Voluntario',
];

export const CONFIRMATION_STATUSES: ConfirmationStatus[] = [
  'Confirmado',
  'Pendiente',
  'Reemplazo',
];

export const ATTENDANCE_STATUSES: AttendanceStatus[] = [
  'Pendiente',
  'Presente',
  'Ausente',
  'Reemplazo',
];

export const ABSENCE_REASONS: AbsenceReason[] = [
  'Laboral',
  'Médico',
  'Personal',
  'Comisión',
  'Capacitación',
];

export const QUARTERING_TYPES: QuarteringType[] = [
  'Acuartelamiento Preventivo',
  'Acuartelamiento General',
];

export const QUARTERING_STATUSES: QuarteringStatus[] = ['Activo', 'Finalizado', 'Cancelado'];

export const QUARTERING_TARGET_GROUPS: QuarteringTargetGroup[] = [
  'Toda la compañía',
  'Oficiales y Maquinistas',
  'Guardia reforzada',
];

export const QUARTERING_RESPONSE_STATUSES: QuarteringResponseStatus[] = [
  'Convocado',
  'Confirmado',
  'En cuartel',
  'No disponible',
];

export const ATTENDANCE_REPORT_TYPES: AttendanceReportType[] = [
  'Guardia',
  'Emergencia',
  'Academia',
  'Acuartelamiento',
  'Citación / Reunión',
];

export const ATTENDANCE_REPORT_STATUSES: AttendanceReportStatus[] = ['Borrador', 'Emitido'];

export const ATTENDANCE_REPORT_MARKS: AttendanceReportMark[] = [
  'Presente',
  'Ausente',
  'Con permiso',
  'Exento',
];

export const BLUEPRINT_LIMITS = {
  ID_MAX: 128,
  STATION_NAME_MAX: 120,
  COMPANY_CODE_MAX: 24,
  VOLUNTEER_NAME_MAX: 80,
  BADGE_MAX: 20,
  RUN_MAX: 20,
  PHONE_MAX: 30,
  SHIFT_NOTES_MAX: 500,
  ABSENCE_NOTES_MAX: 300,
  QUARTERING_TITLE_MAX: 120,
  QUARTERING_NOTES_MAX: 500,
  QUARTERING_ATTENDEES_MAX: 40,
  REPORT_NUMBER_MAX: 24,
  REPORT_TITLE_MAX: 120,
  REPORT_LOCATION_MAX: 120,
  REPORT_PERSON_MAX: 100,
  REPORT_UNIT_MAX: 24,
  REPORT_NOTES_MAX: 500,
  REPORT_ENTRIES_MAX: 40,
  ASSIGNMENTS_MAX: 16,
  MIN_STAFF_MAX: 20,
  MAX_SHIFTS_MONTH: 31,
} as const;

export const BLUEPRINT_PATTERNS = {
  ID: /^[a-zA-Z0-9_-]+$/,
  BADGE: /^[A-Z0-9-]+$/,
  DATE: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
  TIME: /^[0-2][0-9]:[0-5][0-9]$/,
  MONTH: /^[0-9]{4}-[0-9]{2}$/,
  SHIFT_ID: /^[0-9]{4}-[0-9]{2}-[0-9]{2}_(diurno|nocturno|guardia)$/,
} as const;

export interface StationConfig {
  stationId: string;
  captainUid: string;
  name: string;
  companyCode: string;
  minStaffDay: number;
  minStaffNight: number;
  requireDriver: boolean;
  requireOfficer: boolean;
  guardDaysMode?: GuardDaysMode;
  guardStartDate?: string;
  defaultStartTime?: string;
  defaultEndTime?: string;
  seededDemo: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Volunteer {
  volunteerId: string;
  stationId: string;
  captainUid: string;
  fullName: string;
  badgeNumber: string;
  rank: Rank;
  specialty: Specialty;
  canDriveTruck: boolean;
  availabilityPreference: AvailabilityPreference;
  status: VolunteerStatus;
  maxShiftsPerMonth: number;
  phone: string;
  run?: string;
  companyRole?: CompanyRole;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ShiftAssignment {
  volunteerId: string;
  fullName: string;
  badgeNumber: string;
  rank: Rank;
  specialty: Specialty;
  canDriveTruck: boolean;
  confirmationStatus: ConfirmationStatus;
  roleInShift: ShiftRole;
  attendanceStatus?: AttendanceStatus;
}

export interface GuardShift {
  shiftId: string;
  stationId: string;
  captainUid: string;
  date: string;
  monthKey: string;
  shiftType: ShiftType;
  startTime?: string;
  endTime?: string;
  requiredStaff: number;
  assignments: ShiftAssignment[];
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Absence {
  absenceId: string;
  stationId: string;
  captainUid: string;
  volunteerId: string;
  volunteerName: string;
  startDate: string;
  endDate: string;
  monthKey: string;
  reason: AbsenceReason;
  notes: string;
  status: AbsenceStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface QuarteringAttendee {
  volunteerId: string;
  fullName: string;
  badgeNumber: string;
  roleLabel: string;
  canDriveTruck: boolean;
  responseStatus: QuarteringResponseStatus;
}

export interface QuarteringEvent {
  quarteringId: string;
  stationId: string;
  captainUid: string;
  type: QuarteringType;
  status: QuarteringStatus;
  title: string;
  startDate: string;
  endDate: string;
  startTime: string;
  targetGroup: QuarteringTargetGroup;
  requiredDrivers: number;
  notes: string;
  attendees: QuarteringAttendee[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AttendanceReportEntry {
  volunteerId: string;
  fullName: string;
  badgeNumber: string;
  roleLabel: string;
  attendance: AttendanceReportMark;
}

export interface AttendanceReport {
  reportId: string;
  stationId: string;
  captainUid: string;
  reportNumber: string;
  activityType: AttendanceReportType;
  status: AttendanceReportStatus;
  title: string;
  location: string;
  date: string;
  monthKey: string;
  startTime: string;
  endTime: string;
  officerInCharge: string;
  driverName: string;
  unitCode: string;
  notes: string;
  entries: AttendanceReportEntry[];
  createdAt?: unknown;
  updatedAt?: unknown;
}
