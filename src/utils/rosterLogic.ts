import {
  Absence,
  AttendanceReport,
  AttendanceReportEntry,
  AttendanceReportMark,
  BLUEPRINT_PATTERNS,
  CompanyRole,
  GuardDaysMode,
  GuardShift,
  QuarteringAttendee,
  QuarteringEvent,
  QuarteringTargetGroup,
  Rank,
  ShiftAssignment,
  ShiftRole,
  ShiftType,
  Specialty,
  StationConfig,
  Volunteer,
} from '../types/roster';

const MONTH_NAMES_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

const WEEKDAY_SHORT_ES = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

export function getMonthKeyFromDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getInitialPlanningMonthKey(): string {
  const nowKey = getMonthKeyFromDate(new Date());
  return nowKey < '2027-01' ? '2027-01' : nowKey;
}

export function getTodayDateStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatMonthLabel(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!y || !m || m < 1 || m > 12) return monthKey;
  return `${MONTH_NAMES_ES[m - 1]} ${y}`;
}

export function shiftMonthKey(monthKey: string, delta: number): string {
  const [yStr, mStr] = monthKey.split('-');
  const date = new Date(Number(yStr), Number(mStr) - 1 + delta, 1);
  return getMonthKeyFromDate(date);
}

export function getWeekdayHeaders(): string[] {
  return WEEKDAY_SHORT_ES;
}

export interface CalendarCell {
  dateStr: string;
  dayNumber: number;
  isCurrentMonth: boolean;
  isWeekend: boolean;
  isToday: boolean;
}

export function buildMonthGrid(monthKey: string): CalendarCell[] {
  const [yStr, mStr] = monthKey.split('-');
  const year = Number(yStr);
  const monthIdx = Number(mStr) - 1;
  const firstDay = new Date(year, monthIdx, 1);
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
  const todayStr = getTodayDateStr();

  // Convert JS getDay (0=Sun..6=Sat) to Monday-first (0=Mon..6=Sun)
  const startOffset = (firstDay.getDay() + 6) % 7;
  const cells: CalendarCell[] = [];

  // Leading days from previous month
  for (let i = startOffset - 1; i >= 0; i--) {
    const d = new Date(year, monthIdx, -i);
    const dateStr = formatDateObj(d);
    const wd = d.getDay();
    cells.push({
      dateStr,
      dayNumber: d.getDate(),
      isCurrentMonth: false,
      isWeekend: wd === 0 || wd === 6,
      isToday: dateStr === todayStr,
    });
  }

  // Current month days
  for (let day = 1; day <= daysInMonth; day++) {
    const d = new Date(year, monthIdx, day);
    const dateStr = formatDateObj(d);
    const wd = d.getDay();
    cells.push({
      dateStr,
      dayNumber: day,
      isCurrentMonth: true,
      isWeekend: wd === 0 || wd === 6,
      isToday: dateStr === todayStr,
    });
  }

  // Trailing days to complete weeks
  const remainder = cells.length % 7;
  if (remainder !== 0) {
    const needed = 7 - remainder;
    for (let i = 1; i <= needed; i++) {
      const d = new Date(year, monthIdx + 1, i);
      const dateStr = formatDateObj(d);
      const wd = d.getDay();
      cells.push({
        dateStr,
        dayNumber: d.getDate(),
        isCurrentMonth: false,
        isWeekend: wd === 0 || wd === 6,
        isToday: dateStr === todayStr,
      });
    }
  }

  return cells;
}

export function getMonthDates(monthKey: string): string[] {
  const [yStr, mStr] = monthKey.split('-');
  const year = Number(yStr);
  const monthIdx = Number(mStr) - 1;
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
  const dates: string[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    dates.push(`${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  }
  return dates;
}

function formatDateObj(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatReadableDateEs(dateStr: string): string {
  const [yStr, mStr, dStr] = dateStr.split('-');
  const d = new Date(Number(yStr), Number(mStr) - 1, Number(dStr));
  const dayNames = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  return `${dayNames[d.getDay()]} ${Number(dStr)} de ${MONTH_NAMES_ES[Number(mStr) - 1]} ${yStr}`;
}

export function isDateWeekend(dateStr: string): boolean {
  const [yStr, mStr, dStr] = dateStr.split('-');
  const d = new Date(Number(yStr), Number(mStr) - 1, Number(dStr));
  const wd = d.getDay();
  return wd === 0 || wd === 6;
}

export function isSaturdayOrSunday(dateStr: string): boolean {
  const [yStr, mStr, dStr] = dateStr.split('-');
  const d = new Date(Number(yStr), Number(mStr) - 1, Number(dStr));
  const wd = d.getDay();
  return wd === 6 || wd === 0;
}

export function isFridayToSunday(dateStr: string): boolean {
  const [yStr, mStr, dStr] = dateStr.split('-');
  const d = new Date(Number(yStr), Number(mStr) - 1, Number(dStr));
  const wd = d.getDay();
  return wd === 5 || wd === 6 || wd === 0;
}

export function getShiftTypesForMode(mode: GuardDaysMode = 'sab_dom'): ShiftType[] {
  return mode === 'sab_dom' ? ['guardia'] : ['diurno', 'nocturno'];
}

export function getShiftScheduleRange(
  shift: GuardShift | undefined,
  shiftType: ShiftType,
  station?: StationConfig,
): { startTime: string; endTime: string } {
  const validStart = shift?.startTime && BLUEPRINT_PATTERNS.TIME.test(shift.startTime);
  const validEnd = shift?.endTime && BLUEPRINT_PATTERNS.TIME.test(shift.endTime);
  if (validStart && validEnd && shift?.startTime && shift?.endTime) {
    return { startTime: shift.startTime, endTime: shift.endTime };
  }
  if (shiftType === 'guardia') {
    return {
      startTime:
        station?.defaultStartTime && BLUEPRINT_PATTERNS.TIME.test(station.defaultStartTime)
          ? station.defaultStartTime
          : '19:00',
      endTime:
        station?.defaultEndTime && BLUEPRINT_PATTERNS.TIME.test(station.defaultEndTime)
          ? station.defaultEndTime
          : '22:00',
    };
  }
  if (shiftType === 'diurno') {
    return { startTime: '08:00', endTime: '20:00' };
  }
  return { startTime: '20:00', endTime: '08:00' };
}

export function getShiftDurationHours(startTime: string, endTime: string): number {
  const [sh, sm] = startTime.split(':').map(Number);
  const [eh, em] = endTime.split(':').map(Number);
  if (Number.isNaN(sh) || Number.isNaN(sm) || Number.isNaN(eh) || Number.isNaN(em)) return 3;
  const startMin = sh * 60 + sm;
  let endMin = eh * 60 + em;
  if (endMin <= startMin) endMin += 24 * 60;
  return Math.round(((endMin - startMin) / 60) * 10) / 10;
}

export function getActiveGuardDates(
  monthKey: string,
  mode: GuardDaysMode = 'sab_dom',
  startDate?: string,
): string[] {
  const all = getMonthDates(monthKey);
  const byMode =
    mode === 'lun_dom'
      ? all
      : mode === 'vie_dom'
        ? all.filter((d) => isFridayToSunday(d))
        : all.filter((d) => isSaturdayOrSunday(d));
  if (!startDate) return byMode;
  return byMode.filter((d) => d >= startDate);
}

export interface WeekendBlock {
  index: number;
  label: string;
  dates: string[];
}

export function groupMonthWeekends(
  monthKey: string,
  mode: GuardDaysMode = 'sab_dom',
  startDate?: string,
): WeekendBlock[] {
  const weekendMode: GuardDaysMode = mode === 'lun_dom' ? 'vie_dom' : mode;
  const targetDates = getActiveGuardDates(monthKey, weekendMode, startDate);
  if (targetDates.length === 0) return [];

  const blocks: WeekendBlock[] = [];
  let currentGroup: string[] = [];

  for (const dateStr of targetDates) {
    if (currentGroup.length === 0) {
      currentGroup.push(dateStr);
      continue;
    }
    const prevDate = currentGroup[currentGroup.length - 1];
    const [py, pm, pd] = prevDate.split('-').map(Number);
    const [cy, cm, cd] = dateStr.split('-').map(Number);
    const diffDays = Math.round(
      (new Date(cy, cm - 1, cd).getTime() - new Date(py, pm - 1, pd).getTime()) /
        (1000 * 60 * 60 * 24),
    );
    if (diffDays <= 1) {
      currentGroup.push(dateStr);
    } else {
      blocks.push(buildWeekendBlock(blocks.length + 1, currentGroup));
      currentGroup = [dateStr];
    }
  }

  if (currentGroup.length > 0) {
    blocks.push(buildWeekendBlock(blocks.length + 1, currentGroup));
  }

  return blocks;
}

function buildWeekendBlock(index: number, dates: string[]): WeekendBlock {
  const first = dates[0];
  const last = dates[dates.length - 1];
  const [fy, fm, fd] = first.split('-').map(Number);
  const [, lm, ld] = last.split('-').map(Number);
  const monthShort = MONTH_NAMES_ES[lm - 1].slice(0, 3);
  const rangeLabel =
    first === last
      ? `${fd} ${MONTH_NAMES_ES[fm - 1].slice(0, 3)} ${fy}`
      : fm === lm
        ? `${String(fd).padStart(2, '0')} al ${String(ld).padStart(2, '0')} ${monthShort} ${fy}`
        : `${String(fd).padStart(2, '0')} ${MONTH_NAMES_ES[fm - 1].slice(0, 3)} al ${String(ld).padStart(2, '0')} ${monthShort} ${fy}`;

  return {
    index,
    label: `Fin de semana ${index} · ${rangeLabel}`,
    dates,
  };
}

export function formatWeekendDispatchText(
  weekend: WeekendBlock,
  station: StationConfig,
  shiftsById: Record<string, GuardShift>,
  volunteersById?: Record<string, Volunteer>,
): string {
  const shiftTypes = getShiftTypesForMode(station.guardDaysMode ?? 'sab_dom');
  const lines: string[] = [
    `*${station.name.toUpperCase()} (${station.companyCode})*`,
    `*ROL DE GUARDIA — ${weekend.label.toUpperCase()}*`,
    '',
  ];

  for (const dateStr of weekend.dates) {
    lines.push(`*${formatReadableDateEs(dateStr)}*`);
    for (const shiftType of shiftTypes) {
      const shift = shiftsById[makeShiftId(dateStr, shiftType)];
      const range = getShiftScheduleRange(shift, shiftType, station);
      const label =
        shiftType === 'guardia'
          ? `Guardia (${range.startTime}–${range.endTime})`
          : shiftType === 'diurno'
            ? `Diurna (${range.startTime}–${range.endTime})`
            : `Nocturna (${range.startTime}–${range.endTime})`;
      const crew = shift?.assignments ?? [];
      lines.push(
        `  _${label}_ (${crew.length}/${shift?.requiredStaff ?? (shiftType === 'nocturno' ? station.minStaffNight : station.minStaffDay)})`,
      );
      if (crew.length === 0) {
        lines.push('  · Sin personal asignado');
      } else {
        for (const a of crew) {
          const vol = volunteersById?.[a.volunteerId];
          const cargo = formatPlanMemberCargo(a, vol, false);
          lines.push(`  · ${formatRankDisplay(vol?.rank ?? a.rank)} ${a.fullName} [${cargo}]`);
        }
      }
      if (shift?.notes) {
        lines.push(`  Consigna: ${shift.notes}`);
      }
    }
    lines.push('');
  }

  return lines.join('\n').trim();
}

export function makeShiftId(dateStr: string, shiftType: ShiftType): string {
  return `${dateStr}_${shiftType}`;
}

export function getPreviousDateStr(dateStr: string): string {
  const [yStr, mStr, dStr] = dateStr.split('-');
  const d = new Date(Number(yStr), Number(mStr) - 1, Number(dStr) - 1);
  return formatDateObj(d);
}

export function getNextDateStr(dateStr: string): string {
  const [yStr, mStr, dStr] = dateStr.split('-');
  const d = new Date(Number(yStr), Number(mStr) - 1, Number(dStr) + 1);
  return formatDateObj(d);
}

export function isOfficerRank(rank: Rank): boolean {
  return rank === 'Capitán' || rank === 'Teniente' || rank === 'Sargento';
}

export function isOfficerCompanyRole(companyRole?: CompanyRole): boolean {
  return (
    companyRole === 'Director' ||
    companyRole === 'Capitán' ||
    companyRole === 'Teniente 1°' ||
    companyRole === 'Teniente de Máquina' ||
    companyRole === 'Ayudante de Compañía'
  );
}

export function isPrimaryGuardOfficer(
  volunteer: Pick<Volunteer, 'rank' | 'companyRole'>,
): boolean {
  return (
    volunteer.companyRole === 'Capitán' ||
    volunteer.companyRole === 'Teniente 1°' ||
    (volunteer.rank === 'Capitán' && volunteer.companyRole !== 'Director')
  );
}

export function isVolunteerOfficer(
  volunteer: Pick<Volunteer, 'rank' | 'companyRole'>,
): boolean {
  return isOfficerRank(volunteer.rank) || isOfficerCompanyRole(volunteer.companyRole);
}

export function formatRankDisplay(rank: Rank): string {
  return rank === 'Bombero' ? 'Bombero Voluntario' : rank;
}

export function formatRankAndSpecialty(rank: Rank, specialty: Specialty): string {
  const rankLabel = formatRankDisplay(rank);
  if (specialty === 'General') return rankLabel;
  return `${rankLabel} · ${specialty}`;
}

function shortenCompanyRole(role: CompanyRole): string {
  switch (role) {
    case 'Teniente de Máquina':
      return 'Tte. Máquina';
    case 'Ayudante de Compañía':
      return 'Ayudante';
    case 'Instructor de Cadetes':
      return 'Inst. Cadetes';
    default:
      return role;
  }
}

export function formatPlanMemberCargo(
  assignment: ShiftAssignment,
  volunteer?: Volunteer,
  compact = false,
): string {
  const companyRole = volunteer?.companyRole;
  const hasOfficialCargo = Boolean(
    companyRole && companyRole !== 'Voluntario' && companyRole !== 'Sin cargo',
  );
  const roleLabel = hasOfficialCargo && companyRole
    ? compact
      ? shortenCompanyRole(companyRole)
      : companyRole
    : '';
  const isDriver = Boolean(volunteer?.canDriveTruck || assignment.canDriveTruck);

  if (
    assignment.roleInShift === 'Oficial a Cargo' ||
    (assignment.roleInShift as string) === 'Jefe de Guardia'
  ) {
    if (roleLabel) {
      return compact ? `${roleLabel} · Oficial a cargo` : `${roleLabel} · Oficial a Cargo`;
    }
    return compact ? 'Oficial a cargo' : 'Oficial a Cargo';
  }

  if (assignment.roleInShift === 'Maquinista') {
    if (roleLabel) {
      return compact ? `${roleLabel} · Maq.` : `${roleLabel} · Maquinista`;
    }
    return 'Maquinista';
  }

  if (assignment.roleInShift === 'Pitón / Rescate') {
    if (roleLabel) {
      return `${roleLabel} · Rescate`;
    }
    return compact ? 'Rescate' : 'Pitón / Rescate';
  }

  if (roleLabel) {
    return roleLabel;
  }

  if (isDriver) {
    return 'Maquinista';
  }

  return 'Voluntario';
}

export interface ShiftCoverageSummary {
  status: 'Cubierta' | 'Incompleta' | 'Descubierta';
  assignedCount: number;
  requiredStaff: number;
  hasDriver: boolean;
  hasOfficer: boolean;
  missingDriver: boolean;
  missingOfficer: boolean;
  missingCount: number;
}

export function evaluateShiftCoverage(
  shift: GuardShift | undefined,
  shiftType: ShiftType,
  station: StationConfig,
  volunteersById?: Record<string, Volunteer>,
): ShiftCoverageSummary {
  const requiredStaff = shift?.requiredStaff ?? (shiftType === 'diurno' ? station.minStaffDay : station.minStaffNight);
  const assignments = shift?.assignments ?? [];
  const assignedCount = assignments.length;
  const hasDriver = assignments.some((a) => {
    const vol = volunteersById?.[a.volunteerId];
    return Boolean(vol?.canDriveTruck || a.canDriveTruck || a.roleInShift === 'Maquinista');
  });
  const hasOfficer = assignments.some((a) => {
    const vol = volunteersById?.[a.volunteerId];
    return Boolean(
      (vol && isVolunteerOfficer(vol)) ||
        isOfficerRank(a.rank) ||
        a.roleInShift === 'Oficial a Cargo' ||
        (a.roleInShift as string) === 'Jefe de Guardia',
    );
  });

  const missingDriver = station.requireDriver && !hasDriver;
  const missingOfficer = station.requireOfficer && !hasOfficer;
  const missingCount = Math.max(0, requiredStaff - assignedCount);

  let status: 'Cubierta' | 'Incompleta' | 'Descubierta' = 'Cubierta';
  if (assignedCount === 0) {
    status = 'Descubierta';
  } else if (missingCount > 0 || missingDriver || missingOfficer) {
    status = 'Incompleta';
  }

  return {
    status,
    assignedCount,
    requiredStaff,
    hasDriver,
    hasOfficer,
    missingDriver,
    missingOfficer,
    missingCount,
  };
}

export function getVolunteerAbsenceForDate(
  volunteerId: string,
  dateStr: string,
  absences: Absence[],
): Absence | undefined {
  return absences.find(
    (abs) =>
      abs.volunteerId === volunteerId &&
      abs.status === 'Aprobado' &&
      dateStr >= abs.startDate &&
      dateStr <= abs.endDate,
  );
}

export function hasAdjacentShiftConflict(
  volunteerId: string,
  dateStr: string,
  shiftType: ShiftType,
  shiftsById: Record<string, GuardShift>,
): boolean {
  if (shiftType === 'guardia') {
    const sameDay = shiftsById[makeShiftId(dateStr, 'diurno')];
    const sameNight = shiftsById[makeShiftId(dateStr, 'nocturno')];
    return Boolean(
      sameDay?.assignments.some((a) => a.volunteerId === volunteerId) ||
        sameNight?.assignments.some((a) => a.volunteerId === volunteerId),
    );
  }
  if (shiftType === 'diurno') {
    const prevNight = shiftsById[makeShiftId(getPreviousDateStr(dateStr), 'nocturno')];
    const sameNight = shiftsById[makeShiftId(dateStr, 'nocturno')];
    return Boolean(
      prevNight?.assignments.some((a) => a.volunteerId === volunteerId) ||
        sameNight?.assignments.some((a) => a.volunteerId === volunteerId),
    );
  }
  const sameDay = shiftsById[makeShiftId(dateStr, 'diurno')];
  const nextDay = shiftsById[makeShiftId(getNextDateStr(dateStr), 'diurno')];
  return Boolean(
    sameDay?.assignments.some((a) => a.volunteerId === volunteerId) ||
      nextDay?.assignments.some((a) => a.volunteerId === volunteerId),
  );
}

export function suggestShiftRole(volunteer: Volunteer, existingAssignments: ShiftAssignment[]): ShiftRole {
  const alreadyHasOfficerInCharge = existingAssignments.some(
    (a) => a.roleInShift === 'Oficial a Cargo' || (a.roleInShift as string) === 'Jefe de Guardia',
  );
  const alreadyHasDriver = existingAssignments.some((a) => a.roleInShift === 'Maquinista');

  if (!alreadyHasOfficerInCharge && isVolunteerOfficer(volunteer)) {
    return 'Oficial a Cargo';
  }
  if (!alreadyHasDriver && volunteer.canDriveTruck) {
    return 'Maquinista';
  }
  if (volunteer.specialty === 'Rescate' || volunteer.specialty === 'MatPel') {
    return 'Pitón / Rescate';
  }
  return 'Voluntario';
}

export interface AutoPlanOptions {
  monthKey: string;
  station: StationConfig;
  volunteers: Volunteer[];
  existingShifts: Record<string, GuardShift>;
  absences: Absence[];
  preserveExisting: boolean;
  daysMode?: GuardDaysMode;
  startFromDate?: string;
  officerScope?: 'two_officers' | 'all_officers';
}

export function generateBalancedMonthPlan(options: AutoPlanOptions): GuardShift[] {
  const {
    monthKey,
    station,
    volunteers,
    existingShifts,
    absences,
    preserveExisting,
    daysMode = station.guardDaysMode ?? 'sab_dom',
    startFromDate = daysMode === 'sab_dom' ? station.guardStartDate ?? '2027-01-09' : undefined,
    officerScope = daysMode === 'sab_dom' ? 'two_officers' : 'all_officers',
  } = options;
  const activeVolunteers = volunteers.filter((v) => v.status === 'Activo');
  const allDates = getMonthDates(monthKey);
  const targetDates = getActiveGuardDates(monthKey, daysMode, startFromDate);
  const targetDateSet = new Set(targetDates);
  const activeShiftTypes = getShiftTypesForMode(daysMode);

  const twoPrimaryOfficers = activeVolunteers.filter((v) => isPrimaryGuardOfficer(v));
  const useTwoOfficers = officerScope === 'two_officers' && twoPrimaryOfficers.length >= 2;
  const officerPoolPredicate = (v: Volunteer) =>
    useTwoOfficers ? isPrimaryGuardOfficer(v) : isVolunteerOfficer(v);

  // Track total shifts, dedicated Officer/Maquinista turns, weekend day balance, and rest order
  const shiftCounts: Record<string, number> = {};
  const officerRoleCounts: Record<string, number> = {};
  const officerSatCounts: Record<string, number> = {};
  const officerSunCounts: Record<string, number> = {};
  const driverRoleCounts: Record<string, number> = {};
  const lastShiftIndex: Record<string, number> = {};

  for (const v of activeVolunteers) {
    shiftCounts[v.volunteerId] = 0;
    officerRoleCounts[v.volunteerId] = 0;
    officerSatCounts[v.volunteerId] = 0;
    officerSunCounts[v.volunteerId] = 0;
    driverRoleCounts[v.volunteerId] = 0;
    lastShiftIndex[v.volunteerId] = -100;
  }

  // Deterministic month rotation offset so consecutive months start rotating from a fresh order
  const [yPart, mPart] = monthKey.split('-').map(Number);
  const monthSeed = ((yPart || 2027) * 12 + (mPart || 1)) % Math.max(1, activeVolunteers.length);
  const rotationOrderMap: Record<string, number> = {};
  const sortedBase = [...activeVolunteers].sort((a, b) =>
    a.badgeNumber.localeCompare(b.badgeNumber),
  );
  sortedBase.forEach((v, idx) => {
    rotationOrderMap[v.volunteerId] =
      (idx + monthSeed) % Math.max(1, sortedBase.length);
  });

  // Working copy of shifts (count existing/preserved shifts across the month)
  const workingShifts: Record<string, GuardShift> = {};
  let runningOrder = 0;
  for (const dateStr of allDates) {
    const [ys, ms, ds] = dateStr.split('-').map(Number);
    const wd = new Date(ys, ms - 1, ds).getDay();
    for (const shiftType of activeShiftTypes) {
      runningOrder += 1;
      const id = makeShiftId(dateStr, shiftType);
      const prev = existingShifts[id];
      const range = getShiftScheduleRange(prev, shiftType, station);
      const keepAssignments =
        (!targetDateSet.has(dateStr) || preserveExisting || (startFromDate && dateStr < startFromDate)) && prev
          ? [...prev.assignments]
          : [];
      workingShifts[id] = {
        shiftId: id,
        stationId: station.stationId,
        captainUid: station.captainUid,
        date: dateStr,
        monthKey,
        shiftType,
        startTime: range.startTime,
        endTime: range.endTime,
        requiredStaff:
          prev?.requiredStaff ??
          (shiftType === 'nocturno' ? station.minStaffNight : station.minStaffDay),
        assignments: keepAssignments,
        notes: prev?.notes ?? '',
      };
      for (const a of workingShifts[id].assignments) {
        shiftCounts[a.volunteerId] = (shiftCounts[a.volunteerId] ?? 0) + 1;
        if (
          a.roleInShift === 'Oficial a Cargo' ||
          (a.roleInShift as string) === 'Jefe de Guardia'
        ) {
          officerRoleCounts[a.volunteerId] = (officerRoleCounts[a.volunteerId] ?? 0) + 1;
          if (wd === 6) officerSatCounts[a.volunteerId] = (officerSatCounts[a.volunteerId] ?? 0) + 1;
          if (wd === 0) officerSunCounts[a.volunteerId] = (officerSunCounts[a.volunteerId] ?? 0) + 1;
        }
        if (a.roleInShift === 'Maquinista') {
          driverRoleCounts[a.volunteerId] = (driverRoleCounts[a.volunteerId] ?? 0) + 1;
        }
        lastShiftIndex[a.volunteerId] = runningOrder;
      }
    }
  }

  const generated: GuardShift[] = [];
  let shiftSequenceIdx = 100;

  for (const dateStr of targetDates) {
    if (startFromDate && dateStr < startFromDate) continue;
    const weekend = isDateWeekend(dateStr);
    const [ys, ms, ds] = dateStr.split('-').map(Number);
    const wd = new Date(ys, ms - 1, ds).getDay();

    for (const shiftType of activeShiftTypes) {
      shiftSequenceIdx += 1;
      const id = makeShiftId(dateStr, shiftType);
      const shift = workingShifts[id];
      const assignments = [...shift.assignments];

      const isEligible = (v: Volunteer, allowOverCap: boolean): boolean => {
        if (assignments.some((a) => a.volunteerId === v.volunteerId)) return false;
        if (getVolunteerAbsenceForDate(v.volunteerId, dateStr, absences)) return false;
        if (hasAdjacentShiftConflict(v.volunteerId, dateStr, shiftType, workingShifts)) return false;
        if (!allowOverCap && (shiftCounts[v.volunteerId] ?? 0) >= v.maxShiftsPerMonth) return false;
        return true;
      };

      const preferenceBonus = (v: Volunteer): number => {
        if (v.availabilityPreference === 'Cualquiera') return 0;
        if (v.availabilityPreference === 'Diurno' && shiftType === 'diurno') return -0.04;
        if (v.availabilityPreference === 'Nocturno' && shiftType === 'nocturno') return -0.04;
        if (v.availabilityPreference === 'Fines de semana' && weekend) return -0.04;
        return 0.06;
      };

      const vIsSpecialist = (v: Volunteer) => v.canDriveTruck || isVolunteerOfficer(v);

      const sortByRoleRotation = (
        list: Volunteer[],
        roleFocus: 'officer' | 'driver' | 'general',
      ) =>
        [...list].sort((a, b) => {
          if (roleFocus === 'officer') {
            const roleDiff =
              (officerRoleCounts[a.volunteerId] ?? 0) -
              (officerRoleCounts[b.volunteerId] ?? 0);
            if (roleDiff !== 0) return roleDiff;
            // Balance Saturdays and Sundays fairly between the two officers
            if (wd === 6) {
              const satDiff =
                (officerSatCounts[a.volunteerId] ?? 0) -
                (officerSatCounts[b.volunteerId] ?? 0);
              if (satDiff !== 0) return satDiff;
            } else if (wd === 0) {
              const sunDiff =
                (officerSunCounts[a.volunteerId] ?? 0) -
                (officerSunCounts[b.volunteerId] ?? 0);
              if (sunDiff !== 0) return sunDiff;
            }
            const dualDiff = (a.canDriveTruck ? 1 : 0) - (b.canDriveTruck ? 1 : 0);
            if (dualDiff !== 0) return dualDiff;
          } else if (roleFocus === 'driver') {
            const roleDiff =
              (driverRoleCounts[a.volunteerId] ?? 0) -
              (driverRoleCounts[b.volunteerId] ?? 0);
            if (roleDiff !== 0) return roleDiff;
            // Keep the two primary officers (Capitán and Teniente 1°) separate on Sáb/Dom when other drivers can cover
            if (useTwoOfficers) {
              const officerDiff =
                (isPrimaryGuardOfficer(a) ? 1 : 0) - (isPrimaryGuardOfficer(b) ? 1 : 0);
              if (officerDiff !== 0) return officerDiff;
            }
          }

          const ratioA = (shiftCounts[a.volunteerId] ?? 0) / Math.max(1, a.maxShiftsPerMonth);
          const ratioB = (shiftCounts[b.volunteerId] ?? 0) / Math.max(1, b.maxShiftsPerMonth);
          const specialistBufferA =
            roleFocus === 'general'
              ? useTwoOfficers && isPrimaryGuardOfficer(a)
                ? 0.45
                : vIsSpecialist(a)
                  ? 0.12
                  : 0
              : 0;
          const specialistBufferB =
            roleFocus === 'general'
              ? useTwoOfficers && isPrimaryGuardOfficer(b)
                ? 0.45
                : vIsSpecialist(b)
                  ? 0.12
                  : 0
              : 0;

          const scoreA = ratioA + specialistBufferA + preferenceBonus(a);
          const scoreB = ratioB + specialistBufferB + preferenceBonus(b);
          if (Math.abs(scoreA - scoreB) > 0.02) return scoreA - scoreB;

          const restDiff =
            (lastShiftIndex[a.volunteerId] ?? -100) -
            (lastShiftIndex[b.volunteerId] ?? -100);
          if (restDiff !== 0) return restDiff;

          return (rotationOrderMap[a.volunteerId] ?? 0) - (rotationOrderMap[b.volunteerId] ?? 0);
        });

      const pickCandidate = (
        predicate: (v: Volunteer) => boolean,
        roleFocus: 'officer' | 'driver' | 'general',
      ): Volunteer | undefined => {
        const strictPool = sortByRoleRotation(
          activeVolunteers.filter((v) => predicate(v) && isEligible(v, false)),
          roleFocus,
        );
        if (strictPool.length > 0) return strictPool[0];
        const fallbackPool = sortByRoleRotation(
          activeVolunteers.filter((v) => predicate(v) && isEligible(v, true)),
          roleFocus,
        );
        return fallbackPool[0];
      };

      // 1. Rotate Officer in charge (Capitán & Teniente 1° or all officers) into every shift
      if (
        station.requireOfficer &&
        assignments.length < shift.requiredStaff &&
        !assignments.some(
          (a) =>
            isOfficerRank(a.rank) ||
            a.roleInShift === 'Oficial a Cargo' ||
            (a.roleInShift as string) === 'Jefe de Guardia',
        )
      ) {
        const officer =
          pickCandidate(officerPoolPredicate, 'officer') ??
          pickCandidate((v) => isVolunteerOfficer(v), 'officer');
        if (officer) {
          assignments.push({
            volunteerId: officer.volunteerId,
            fullName: officer.fullName,
            badgeNumber: officer.badgeNumber,
            rank: officer.rank,
            specialty: officer.specialty,
            canDriveTruck: officer.canDriveTruck,
            confirmationStatus: 'Pendiente',
            roleInShift: 'Oficial a Cargo',
            attendanceStatus: 'Pendiente',
          });
          shiftCounts[officer.volunteerId] = (shiftCounts[officer.volunteerId] ?? 0) + 1;
          officerRoleCounts[officer.volunteerId] =
            (officerRoleCounts[officer.volunteerId] ?? 0) + 1;
          if (wd === 6) {
            officerSatCounts[officer.volunteerId] =
              (officerSatCounts[officer.volunteerId] ?? 0) + 1;
          }
          if (wd === 0) {
            officerSunCounts[officer.volunteerId] =
              (officerSunCounts[officer.volunteerId] ?? 0) + 1;
          }
          lastShiftIndex[officer.volunteerId] = shiftSequenceIdx;
        }
      }

      // 2. Rotate dedicated Maquinista into every shift
      if (
        station.requireDriver &&
        assignments.length < shift.requiredStaff &&
        !assignments.some((a) => a.roleInShift === 'Maquinista')
      ) {
        const driver = pickCandidate((v) => v.canDriveTruck, 'driver');
        if (driver) {
          assignments.push({
            volunteerId: driver.volunteerId,
            fullName: driver.fullName,
            badgeNumber: driver.badgeNumber,
            rank: driver.rank,
            specialty: driver.specialty,
            canDriveTruck: driver.canDriveTruck,
            confirmationStatus: 'Pendiente',
            roleInShift: 'Maquinista',
            attendanceStatus: 'Pendiente',
          });
          shiftCounts[driver.volunteerId] = (shiftCounts[driver.volunteerId] ?? 0) + 1;
          driverRoleCounts[driver.volunteerId] =
            (driverRoleCounts[driver.volunteerId] ?? 0) + 1;
          lastShiftIndex[driver.volunteerId] = shiftSequenceIdx;
        }
      }

      // 3. Fill remaining slots equitably across general & rested crew
      while (assignments.length < shift.requiredStaff) {
        const nextVol = pickCandidate(() => true, 'general');
        if (!nextVol) break;
        const assignedRole = suggestShiftRole(nextVol, assignments);
        assignments.push({
          volunteerId: nextVol.volunteerId,
          fullName: nextVol.fullName,
          badgeNumber: nextVol.badgeNumber,
          rank: nextVol.rank,
          specialty: nextVol.specialty,
          canDriveTruck: nextVol.canDriveTruck,
          confirmationStatus: 'Pendiente',
          roleInShift: assignedRole,
          attendanceStatus: 'Pendiente',
        });
        shiftCounts[nextVol.volunteerId] = (shiftCounts[nextVol.volunteerId] ?? 0) + 1;
        if (assignedRole === 'Oficial a Cargo') {
          officerRoleCounts[nextVol.volunteerId] =
            (officerRoleCounts[nextVol.volunteerId] ?? 0) + 1;
        } else if (assignedRole === 'Maquinista') {
          driverRoleCounts[nextVol.volunteerId] =
            (driverRoleCounts[nextVol.volunteerId] ?? 0) + 1;
        }
        lastShiftIndex[nextVol.volunteerId] = shiftSequenceIdx;
      }

      const updatedShift: GuardShift = {
        ...shift,
        assignments,
      };
      workingShifts[id] = updatedShift;
      generated.push(updatedShift);
    }
  }

  return generated;
}

export function exportMonthRosterCsv(
  monthKey: string,
  station: StationConfig,
  shiftsById: Record<string, GuardShift>,
  volunteersById?: Record<string, Volunteer>,
): void {
  const daysMode = station.guardDaysMode ?? 'sab_dom';
  const shiftTypes = getShiftTypesForMode(daysMode);
  const dates = getActiveGuardDates(
    monthKey,
    daysMode,
    daysMode === 'sab_dom' ? station.guardStartDate ?? '2027-01-09' : undefined,
  );
  const rows: string[][] = [
    [
      'Fecha',
      'Turno',
      'Horario',
      'Estado Cobertura',
      'Dotación Asignada',
      'Dotación Requerida',
      'Maquinista',
      'Efectivos',
      'Consignas',
    ],
  ];

  for (const dateStr of dates) {
    for (const shiftType of shiftTypes) {
      const id = makeShiftId(dateStr, shiftType);
      const shift = shiftsById[id];
      const cov = evaluateShiftCoverage(shift, shiftType, station, volunteersById);
      const range = getShiftScheduleRange(shift, shiftType, station);
      const horario = `${range.startTime} - ${range.endTime}`;
      const crewText = (shift?.assignments ?? [])
        .map((a) => {
          const vol = volunteersById?.[a.volunteerId];
          const cargo = formatPlanMemberCargo(a, vol, false);
          return `${formatRankDisplay(vol?.rank ?? a.rank)} ${a.fullName} (${a.badgeNumber}) [${cargo} · Asist: ${a.attendanceStatus ?? 'Pendiente'}]`;
        })
        .join(' | ');

      rows.push([
        dateStr,
        shiftType === 'guardia' ? 'Guardia Sáb–Dom' : shiftType === 'diurno' ? 'Diurno' : 'Nocturno',
        horario,
        cov.status,
        String(cov.assignedCount),
        String(cov.requiredStaff),
        cov.hasDriver ? 'Sí' : 'No',
        crewText || 'Sin asignar',
        (shift?.notes ?? '').replace(/\r?\n/g, ' '),
      ]);
    }
  }

  const csvContent =
    '\uFEFF' +
    rows
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `guardia_${station.companyCode.replace(/\s+/g, '_')}_${monthKey}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export interface AttendanceSummary {
  totalAssignments: number;
  confirmedCount: number;
  presentCount: number;
  absentCount: number;
  replacementCount: number;
  pendingCount: number;
  evaluatedCount: number;
  attendanceRate: number | null;
  confirmationRate: number | null;
}

export function computeAttendanceStats(
  dates: string[],
  shiftsById: Record<string, GuardShift>,
  shiftTypes: ShiftType[] = ['guardia', 'diurno', 'nocturno'],
): AttendanceSummary {
  let totalAssignments = 0;
  let confirmedCount = 0;
  let presentCount = 0;
  let absentCount = 0;
  let replacementCount = 0;
  let pendingCount = 0;

  for (const dateStr of dates) {
    for (const shiftType of shiftTypes) {
      const shift = shiftsById[makeShiftId(dateStr, shiftType)];
      if (!shift) continue;
      for (const a of shift.assignments) {
        totalAssignments += 1;
        if (a.confirmationStatus === 'Confirmado') confirmedCount += 1;
        const att = a.attendanceStatus ?? 'Pendiente';
        if (att === 'Presente') presentCount += 1;
        else if (att === 'Ausente') absentCount += 1;
        else if (att === 'Reemplazo') replacementCount += 1;
        else pendingCount += 1;
      }
    }
  }

  const evaluatedCount = presentCount + absentCount;
  const attendanceRate =
    evaluatedCount > 0 ? Math.round((presentCount / evaluatedCount) * 100) : null;
  const confirmationRate =
    totalAssignments > 0 ? Math.round((confirmedCount / totalAssignments) * 100) : null;

  return {
    totalAssignments,
    confirmedCount,
    presentCount,
    absentCount,
    replacementCount,
    pendingCount,
    evaluatedCount,
    attendanceRate,
    confirmationRate,
  };
}

export function computeVolunteerAttendance(
  volunteerId: string,
  dates: string[],
  shiftsById: Record<string, GuardShift>,
  shiftTypes: ShiftType[] = ['guardia', 'diurno', 'nocturno'],
): {
  total: number;
  present: number;
  absent: number;
  replacement: number;
  pending: number;
  evaluated: number;
  rate: number | null;
} {
  let total = 0;
  let present = 0;
  let absent = 0;
  let replacement = 0;
  let pending = 0;

  for (const dateStr of dates) {
    for (const shiftType of shiftTypes) {
      const shift = shiftsById[makeShiftId(dateStr, shiftType)];
      if (!shift) continue;
      for (const a of shift.assignments) {
        if (a.volunteerId !== volunteerId) continue;
        total += 1;
        const att = a.attendanceStatus ?? 'Pendiente';
        if (att === 'Presente') present += 1;
        else if (att === 'Ausente') absent += 1;
        else if (att === 'Reemplazo') replacement += 1;
        else pending += 1;
      }
    }
  }

  const evaluated = present + absent;
  const rate = evaluated > 0 ? Math.round((present / evaluated) * 100) : null;

  return { total, present, absent, replacement, pending, evaluated, rate };
}

export interface CaptainRecommendation {
  id: string;
  priority: 'alta' | 'media' | 'optima';
  title: string;
  detail: string;
  advice: string;
  actionLabel?: string;
  actionType:
    | 'open_shift'
    | 'adjust_cap'
    | 'go_volunteers'
    | 'go_settings'
    | 'go_plan'
    | 'none';
  targetShift?: { dateStr: string; shiftType: ShiftType };
  targetVolunteer?: Volunteer;
  suggestedCap?: number;
}

export function generateCaptainRecommendations(params: {
  monthKey: string;
  station: StationConfig;
  volunteers: Volunteer[];
  shiftsById: Record<string, GuardShift>;
  absences: Absence[];
}): CaptainRecommendation[] {
  const { monthKey, station, volunteers, shiftsById, absences } = params;
  const recs: CaptainRecommendation[] = [];
  const daysMode = station.guardDaysMode ?? 'sab_dom';
  const shiftTypes = getShiftTypesForMode(daysMode);
  const activeDates = getActiveGuardDates(
    monthKey,
    daysMode,
    daysMode === 'sab_dom' ? station.guardStartDate ?? '2027-01-09' : undefined,
  );
  const allMonthDates = getMonthDates(monthKey);
  const todayStr = getTodayDateStr();
  const activeVolunteers = volunteers.filter((v) => v.status === 'Activo');

  if (activeVolunteers.length === 0) {
    recs.push({
      id: 'no-volunteers',
      priority: 'alta',
      title: 'Sin dotación activa registrada',
      detail: 'No hay voluntarios en estado Activo para asignar a las guardias.',
      advice:
        'Carga la nómina de la 6ª Compañía en Dotación o cambia el estado de los voluntarios disponibles a Activo.',
      actionLabel: 'Ir a dotación',
      actionType: 'go_volunteers',
    });
    return recs;
  }

  // 1. Check structural capacity vs demand
  const slotsPerDay =
    daysMode === 'sab_dom' ? station.minStaffDay : station.minStaffDay + station.minStaffNight;
  const totalSlotsNeeded = activeDates.length * slotsPerDay;
  const totalCapAvailable = activeVolunteers.reduce((acc, v) => acc + v.maxShiftsPerMonth, 0);
  if (totalCapAvailable < totalSlotsNeeded) {
    const suggestedPerPerson = Math.ceil(totalSlotsNeeded / activeVolunteers.length);
    recs.push({
      id: 'capacity-deficit',
      priority: 'alta',
      title: 'Capacidad mensual inferior al cupo requerido',
      detail: `Se requieren ${totalSlotsNeeded} puestos de guardia en ${activeDates.length} días, pero la suma de topes individuales es ${totalCapAvailable}.`,
      advice: `Aumenta el tope mensual promedio a ${suggestedPerPerson} turnos por voluntario o reduce el cupo mínimo en Parámetros.`,
      actionLabel: 'Ajustar parámetros',
      actionType: 'go_settings',
    });
  }

  // 2. Check driver coverage & uncovered shifts
  const driverVolunteers = activeVolunteers.filter((v) => v.canDriveTruck);
  let missingDriverShift: { dateStr: string; shiftType: ShiftType } | undefined;
  let missingDriverTotal = 0;
  let uncoveredTotal = 0;
  let pendingRollCallShift: { dateStr: string; shiftType: ShiftType } | undefined;
  let pendingRollCallCount = 0;

  const volunteersById: Record<string, Volunteer> = {};
  for (const v of volunteers) volunteersById[v.volunteerId] = v;

  for (const dateStr of activeDates) {
    for (const shiftType of shiftTypes) {
      const shift = shiftsById[makeShiftId(dateStr, shiftType)];
      const cov = evaluateShiftCoverage(shift, shiftType, station, volunteersById);
      if (cov.status === 'Descubierta') uncoveredTotal += 1;
      if (cov.missingDriver) {
        missingDriverTotal += 1;
        if (!missingDriverShift) missingDriverShift = { dateStr, shiftType };
      }
      if (dateStr <= todayStr && shift && shift.assignments.length > 0) {
        const hasPending = shift.assignments.some(
          (a) => (a.attendanceStatus ?? 'Pendiente') === 'Pendiente',
        );
        if (hasPending) {
          pendingRollCallCount += 1;
          if (!pendingRollCallShift) pendingRollCallShift = { dateStr, shiftType };
        }
      }
    }
  }

  if (uncoveredTotal === activeDates.length * shiftTypes.length && activeDates.length > 0) {
    recs.push({
      id: 'empty-month',
      priority: 'alta',
      title: 'Mes sin guardias generadas',
      detail: `Los ${activeDates.length} días de guardia (${daysMode === 'sab_dom' ? 'sábado y domingo 19:00–22:00' : daysMode === 'vie_dom' ? 'viernes a domingo' : 'mes completo'}) aún no tienen personal asignado.`,
      advice:
        daysMode === 'sab_dom'
          ? 'Ejecuta "Distribuir guardias Sáb–Dom" en el Plan mensual para rotar a los dos oficiales y dotación desde el 9 de enero de 2027.'
          : 'Ejecuta "Generar guardias" en el Plan mensual para crear una base equitativa y luego ajusta manualmente si es necesario.',
      actionLabel: 'Ir al plan mensual',
      actionType: 'go_plan',
    });
  } else if (missingDriverTotal > 0 && missingDriverShift) {
    recs.push({
      id: 'missing-drivers',
      priority: 'alta',
      title: `${missingDriverTotal} turnos sin maquinista habilitado`,
      detail: `Hay ${driverVolunteers.length} maquinistas activos, pero ${missingDriverTotal} turnos no cuentan con maquinista asignado.`,
      advice:
        driverVolunteers.length < 3
          ? 'Habilita al menos 3–4 maquinistas en Dotación para cubrir rotación de fines de semana sin fatiga, o asigna manualmente uno en el turno faltante.'
          : 'Reasigna a un maquinista con menor carga en el turno pendiente para garantizar la salida del carro bomba.',
      actionLabel: 'Abrir primer turno faltante',
      actionType: 'open_shift',
      targetShift: missingDriverShift,
    });
  }

  // 3. Past shifts missing roll call (attendance)
  if (pendingRollCallCount > 0 && pendingRollCallShift) {
    recs.push({
      id: 'pending-rollcall',
      priority: 'media',
      title: `${pendingRollCallCount} turnos cumplidos sin registro de asistencia`,
      detail: 'Existen guardias de fechas pasadas o de hoy cuya asistencia sigue como Pendiente.',
      advice:
        'Ingresa a cada turno cumplido y utiliza "Marcar todos presentes" (o registra inasistencias) para obtener el porcentaje real de asistencia.',
      actionLabel: 'Registrar asistencia',
      actionType: 'open_shift',
      targetShift: pendingRollCallShift,
    });
  }

  // 4. Per-volunteer attendance < 75%
  for (const v of activeVolunteers) {
    const att = computeVolunteerAttendance(v.volunteerId, allMonthDates, shiftsById, shiftTypes);
    if (att.evaluated >= 2 && att.rate !== null && att.rate < 75) {
      const targetCap = Math.max(2, Math.min(v.maxShiftsPerMonth - 1, 3));
      recs.push({
        id: `low-att-${v.volunteerId}`,
        priority: 'alta',
        title: `Baja asistencia de ${v.fullName} (${att.rate}%)`,
        detail: `Registra ${att.present} asistencias y ${att.absent} inasistencias en ${att.evaluated} turnos evaluados.`,
        advice:
          'Se aconseja confirmar su disponibilidad real de fin de semana, reducir temporalmente su tope mensual o asignar reemplazo preventivo.',
        actionLabel: v.maxShiftsPerMonth > targetCap ? `Bajar tope a ${targetCap}` : 'Ver en dotación',
        actionType: v.maxShiftsPerMonth > targetCap ? 'adjust_cap' : 'go_volunteers',
        targetVolunteer: v,
        suggestedCap: targetCap,
      });
    }
  }

  // 5. Idle vs overloaded volunteers & rest conflicts
  const counts: Record<string, number> = {};
  for (const v of activeVolunteers) counts[v.volunteerId] = 0;
  let restConflict: { volunteerName: string; dateStr: string; shiftType: ShiftType } | undefined;

  for (const dateStr of allMonthDates) {
    for (const shiftType of shiftTypes) {
      const shift = shiftsById[makeShiftId(dateStr, shiftType)];
      if (!shift) continue;
      for (const a of shift.assignments) {
        if (counts[a.volunteerId] !== undefined) counts[a.volunteerId] += 1;
        if (
          !restConflict &&
          hasAdjacentShiftConflict(a.volunteerId, dateStr, shiftType, shiftsById)
        ) {
          restConflict = { volunteerName: a.fullName, dateStr, shiftType };
        }
      }
    }
  }

  const idleVols = activeVolunteers.filter((v) => (counts[v.volunteerId] ?? 0) === 0);
  const overloadedVols = activeVolunteers.filter(
    (v) => (counts[v.volunteerId] ?? 0) > v.maxShiftsPerMonth,
  );

  if (overloadedVols.length > 0 && idleVols.length > 0) {
    recs.push({
      id: 'rebalance-load',
      priority: 'media',
      title: `Desbalance entre sobrecargados (${overloadedVols.length}) y sin turnos (${idleVols.length})`,
      detail: `${overloadedVols[0].fullName} supera su tope mensual, mientras ${idleVols[0].fullName} aún no tiene turnos asignados.`,
      advice:
        'Transfiere uno de los turnos del personal sobrecargado hacia los voluntarios activos sin guardias este mes.',
      actionLabel: 'Ir al plan mensual',
      actionType: 'go_plan',
    });
  } else if (idleVols.length >= 3 && uncoveredTotal < activeDates.length * 2) {
    recs.push({
      id: 'idle-volunteers',
      priority: 'media',
      title: `${idleVols.length} voluntarios activos sin guardias en el mes`,
      detail: `Integrantes como ${idleVols
        .slice(0, 2)
        .map((v) => v.fullName)
        .join(' y ')} no figuran en ningún turno.`,
      advice:
        'Considera rotarlos en los próximos fines de semana para mantener entrenamiento parejo y evitar fatiga en la dotación habitual.',
      actionLabel: 'Revisar dotación',
      actionType: 'go_volunteers',
    });
  }

  if (restConflict) {
    recs.push({
      id: 'rest-conflict',
      priority: 'alta',
      title: `Riesgo de fatiga: turnos contiguos para ${restConflict.volunteerName}`,
      detail: `Tiene asignados dos bloques seguidos alrededor del ${formatReadableDateEs(restConflict.dateStr)}.`,
      advice:
        'Se recomienda separar al menos 12 horas entre turnos asignando un relevo en uno de los dos bloques.',
      actionLabel: 'Corregir turno',
      actionType: 'open_shift',
      targetShift: { dateStr: restConflict.dateStr, shiftType: restConflict.shiftType },
    });
  }

  // 6. Pending leave approvals
  const pendingAbsences = absences.filter((a) => a.status === 'Pendiente').length;
  if (pendingAbsences > 0) {
    recs.push({
      id: 'pending-absences',
      priority: 'media',
      title: `${pendingAbsences} solicitudes de permiso pendientes de resolución`,
      detail: 'Hay permisos sin aprobar o rechazar que pueden afectar la disponibilidad de fin de semana.',
      advice: 'Resuelve las solicitudes en la pestaña Permisos antes de confirmar la rotación.',
      actionType: 'none',
    });
  }

  if (recs.length === 0) {
    recs.push({
      id: 'all-nominal',
      priority: 'optima',
      title: 'Plan de guardia y dotación en estado óptimo',
      detail:
        'La cobertura de viernes a domingo, los maquinistas, los descansos y la asistencia se encuentran equilibrados.',
      advice:
        'Mantén el pase de asistencia al día tras cada guardia de fin de semana y exporta el rol para difusión interna.',
      actionType: 'none',
    });
  }

  return recs;
}

export interface ReplacementCandidate {
  volunteer: Volunteer;
  score: number;
  reasons: string[];
  hasConflict: boolean;
}

export function rankReplacementCandidates(params: {
  volunteers: Volunteer[];
  assignedIds: Set<string>;
  dateStr: string;
  shiftType: ShiftType;
  shiftsById: Record<string, GuardShift>;
  absences: Absence[];
  needsDriver: boolean;
  needsOfficer: boolean;
  monthKey: string;
}): ReplacementCandidate[] {
  const {
    volunteers,
    assignedIds,
    dateStr,
    shiftType,
    shiftsById,
    absences,
    needsDriver,
    needsOfficer,
    monthKey,
  } = params;

  const monthCounts: Record<string, number> = {};
  for (const s of Object.values(shiftsById)) {
    if (s.monthKey !== monthKey) continue;
    for (const a of s.assignments) {
      monthCounts[a.volunteerId] = (monthCounts[a.volunteerId] ?? 0) + 1;
    }
  }

  return volunteers
    .filter((v) => !assignedIds.has(v.volunteerId))
    .map((v) => {
      let score = 100;
      const reasons: string[] = [];
      const abs = getVolunteerAbsenceForDate(v.volunteerId, dateStr, absences);
      const rest = hasAdjacentShiftConflict(v.volunteerId, dateStr, shiftType, shiftsById);
      const unavailable = v.status !== 'Activo' || Boolean(abs);

      if (v.status !== 'Activo') {
        score -= 200;
        reasons.push(v.status);
      }
      if (abs) {
        score -= 180;
        reasons.push(`Permiso (${abs.reason})`);
      }
      if (rest) {
        score -= 80;
        reasons.push('Turno contiguo');
      }
      if (needsDriver && v.canDriveTruck) {
        score += 45;
        reasons.push('Cubre maquinista');
      }
      if (needsOfficer && isVolunteerOfficer(v)) {
        score += 35;
        reasons.push('Cubre mando');
      }
      const count = monthCounts[v.volunteerId] ?? 0;
      score -= count * 6;
      if (count === 0 && !unavailable && !rest) {
        reasons.push('Disponible sin turnos');
      }

      return {
        volunteer: v,
        score,
        reasons,
        hasConflict: unavailable || rest,
      };
    })
    .sort((a, b) => b.score - a.score || a.volunteer.fullName.localeCompare(b.volunteer.fullName));
}

export function buildQuarteringAttendees(
  volunteers: Volunteer[],
  targetGroup: QuarteringTargetGroup,
  existingAttendees: QuarteringAttendee[] = [],
): QuarteringAttendee[] {
  const prevStatusMap = new Map(
    existingAttendees.map((a) => [a.volunteerId, a.responseStatus]),
  );

  const activePool = volunteers.filter((v) => v.status === 'Activo');
  const selected = activePool.filter((v) => {
    if (targetGroup === 'Toda la compañía') return true;
    if (targetGroup === 'Oficiales y Maquinistas') {
      return isVolunteerOfficer(v) || v.canDriveTruck;
    }
    return isVolunteerOfficer(v) || v.canDriveTruck || v.companyRole === 'Voluntario';
  });

  return selected
    .sort((a, b) => {
      const scoreA = isVolunteerOfficer(a) ? 0 : a.canDriveTruck ? 1 : 2;
      const scoreB = isVolunteerOfficer(b) ? 0 : b.canDriveTruck ? 1 : 2;
      if (scoreA !== scoreB) return scoreA - scoreB;
      return a.fullName.localeCompare(b.fullName);
    })
    .slice(0, 40)
    .map((v) => {
      const roleParts: string[] = [];
      if (v.companyRole && v.companyRole !== 'Sin cargo' && v.companyRole !== 'Voluntario') {
        roleParts.push(v.companyRole);
      }
      if (v.canDriveTruck && v.companyRole !== 'Teniente de Máquina') {
        roleParts.push('Maquinista');
      }
      const roleLabel =
        roleParts.length > 0 ? roleParts.join(' · ') : formatRankDisplay(v.rank);

      return {
        volunteerId: v.volunteerId,
        fullName: v.fullName,
        badgeNumber: v.badgeNumber,
        roleLabel: roleLabel.slice(0, 40),
        canDriveTruck: v.canDriveTruck,
        responseStatus: prevStatusMap.get(v.volunteerId) ?? 'Convocado',
      };
    });
}

export function formatQuarteringDispatchText(
  quartering: QuarteringEvent,
  station: StationConfig,
): string {
  const lines: string[] = [
    `*${station.name.toUpperCase()} (${station.companyCode})*`,
    `*${quartering.type.toUpperCase()} — ${quartering.status.toUpperCase()}*`,
    `*Motivo:* ${quartering.title}`,
    `*Inicio:* ${formatReadableDateEs(quartering.startDate)} · ${quartering.startTime} hrs`,
    quartering.endDate !== quartering.startDate
      ? `*Término estimado:* ${formatReadableDateEs(quartering.endDate)}`
      : '',
    `*Alcance:* ${quartering.targetGroup} (Mín. ${quartering.requiredDrivers} maquinistas)`,
    quartering.notes ? `*Consigna:* ${quartering.notes}` : '',
    '',
    `*Personal convocado (${quartering.attendees.length}):*`,
    ...quartering.attendees.map(
      (a) => `· ${a.fullName} [${a.roleLabel}] — ${a.responseStatus}`,
    ),
  ];

  return lines.filter((l) => l !== '').join('\n');
}

function getVolunteerReportRoleLabel(v: Volunteer): string {
  const parts: string[] = [];
  if (v.companyRole && v.companyRole !== 'Sin cargo' && v.companyRole !== 'Voluntario') {
    parts.push(v.companyRole);
  }
  if (v.canDriveTruck && v.companyRole !== 'Teniente de Máquina') {
    parts.push('Maquinista');
  }
  if (parts.length > 0) {
    return parts.join(' · ').slice(0, 40);
  }
  return formatRankDisplay(v.rank).slice(0, 40);
}

function volunteerReportSortOrder(v: Volunteer): number {
  if (v.status === 'Liberado por salud') return 6;
  if (v.companyRole === 'Capitán') return 0;
  if (v.companyRole === 'Teniente 1°') return 1;
  if (v.companyRole === 'Teniente de Máquina') return 2;
  if (isOfficerCompanyRole(v.companyRole) || isOfficerRank(v.rank)) return 3;
  if (v.canDriveTruck) return 4;
  return 5;
}

export function buildAttendanceReportEntriesFromCompany(
  volunteers: Volunteer[],
  absences: Absence[],
  dateStr: string,
  existingEntries: AttendanceReportEntry[] = [],
  defaultMark: AttendanceReportMark = 'Presente',
): AttendanceReportEntry[] {
  const existingMap = new Map(existingEntries.map((e) => [e.volunteerId, e.attendance]));

  return [...volunteers]
    .sort(
      (a, b) =>
        volunteerReportSortOrder(a) - volunteerReportSortOrder(b) ||
        a.fullName.localeCompare(b.fullName),
    )
    .slice(0, 40)
    .map((v) => {
      const preserved = existingMap.get(v.volunteerId);
      let attendance: AttendanceReportMark;
      if (preserved) {
        attendance = preserved;
      } else if (v.status === 'Liberado por salud') {
        attendance = 'Exento';
      } else if (v.status !== 'Activo' || getVolunteerAbsenceForDate(v.volunteerId, dateStr, absences)) {
        attendance = 'Con permiso';
      } else {
        attendance = defaultMark;
      }

      return {
        volunteerId: v.volunteerId,
        fullName: v.fullName,
        badgeNumber: v.badgeNumber,
        roleLabel: getVolunteerReportRoleLabel(v),
        attendance,
      };
    });
}

export function buildAttendanceReportEntriesFromShift(
  shift: GuardShift,
  volunteers: Volunteer[],
  absences: Absence[],
  includeWholeCompany: boolean,
): AttendanceReportEntry[] {
  const volById = new Map(volunteers.map((v) => [v.volunteerId, v]));
  const shiftMap = new Map(shift.assignments.map((a) => [a.volunteerId, a]));

  if (!includeWholeCompany) {
    return shift.assignments.slice(0, 40).map((a) => {
      const vol = volById.get(a.volunteerId);
      const att = a.attendanceStatus ?? 'Pendiente';
      const mark: AttendanceReportMark =
        att === 'Ausente' ? 'Ausente' : vol?.status === 'Liberado por salud' ? 'Exento' : 'Presente';
      return {
        volunteerId: a.volunteerId,
        fullName: vol?.fullName ?? a.fullName,
        badgeNumber: vol?.badgeNumber ?? a.badgeNumber,
        roleLabel: formatPlanMemberCargo(a, vol, false).slice(0, 40),
        attendance: mark,
      };
    });
  }

  return [...volunteers]
    .sort(
      (a, b) =>
        volunteerReportSortOrder(a) - volunteerReportSortOrder(b) ||
        a.fullName.localeCompare(b.fullName),
    )
    .slice(0, 40)
    .map((v) => {
      const assigned = shiftMap.get(v.volunteerId);
      let attendance: AttendanceReportMark;
      if (assigned) {
        attendance = assigned.attendanceStatus === 'Ausente' ? 'Ausente' : 'Presente';
      } else if (v.status === 'Liberado por salud') {
        attendance = 'Exento';
      } else if (
        v.status !== 'Activo' ||
        getVolunteerAbsenceForDate(v.volunteerId, shift.date, absences)
      ) {
        attendance = 'Con permiso';
      } else {
        attendance = 'Ausente';
      }
      return {
        volunteerId: v.volunteerId,
        fullName: v.fullName,
        badgeNumber: v.badgeNumber,
        roleLabel: assigned
          ? formatPlanMemberCargo(assigned, v, false).slice(0, 40)
          : getVolunteerReportRoleLabel(v),
        attendance,
      };
    });
}

export function buildAttendanceReportEntriesFromQuartering(
  quartering: QuarteringEvent,
  volunteers: Volunteer[],
  absences: Absence[],
): AttendanceReportEntry[] {
  const attMap = new Map(quartering.attendees.map((a) => [a.volunteerId, a]));
  return [...volunteers]
    .sort(
      (a, b) =>
        volunteerReportSortOrder(a) - volunteerReportSortOrder(b) ||
        a.fullName.localeCompare(b.fullName),
    )
    .slice(0, 40)
    .map((v) => {
      const qAtt = attMap.get(v.volunteerId);
      let attendance: AttendanceReportMark;
      if (v.status === 'Liberado por salud') {
        attendance = 'Exento';
      } else if (qAtt) {
        attendance =
          qAtt.responseStatus === 'En cuartel' || qAtt.responseStatus === 'Confirmado'
            ? 'Presente'
            : 'Ausente';
      } else if (
        v.status !== 'Activo' ||
        getVolunteerAbsenceForDate(v.volunteerId, quartering.startDate, absences)
      ) {
        attendance = 'Con permiso';
      } else {
        attendance = 'Ausente';
      }
      return {
        volunteerId: v.volunteerId,
        fullName: v.fullName,
        badgeNumber: v.badgeNumber,
        roleLabel: qAtt?.roleLabel || getVolunteerReportRoleLabel(v),
        attendance,
      };
    });
}

export function computeAttendanceReportStats(entries: AttendanceReportEntry[]): {
  total: number;
  present: number;
  absent: number;
  excused: number;
  exempt: number;
  obligated: number;
  rate: number | null;
} {
  let present = 0;
  let absent = 0;
  let excused = 0;
  let exempt = 0;
  for (const e of entries) {
    if (e.attendance === 'Presente') present += 1;
    else if (e.attendance === 'Ausente') absent += 1;
    else if (e.attendance === 'Con permiso') excused += 1;
    else exempt += 1;
  }
  const obligated = entries.length - exempt;
  const rate = obligated > 0 ? Math.round((present / obligated) * 100) : null;
  return {
    total: entries.length,
    present,
    absent,
    excused,
    exempt,
    obligated,
    rate,
  };
}

export function formatAttendanceReportDispatchText(
  report: AttendanceReport,
  station: StationConfig,
): string {
  const stats = computeAttendanceReportStats(report.entries);
  const presentList = report.entries.filter((e) => e.attendance === 'Presente');
  const absentList = report.entries.filter((e) => e.attendance === 'Ausente');
  const excusedList = report.entries.filter((e) => e.attendance === 'Con permiso');
  const exemptList = report.entries.filter((e) => e.attendance === 'Exento');

  const lines: string[] = [
    `*${station.name.toUpperCase()} (${station.companyCode})*`,
    `*PARTE DE ASISTENCIA N° ${report.reportNumber} — ${report.activityType.toUpperCase()}*`,
    `*Acto / Clave:* ${report.title}`,
    `*Fecha y horario:* ${formatReadableDateEs(report.date)} · ${report.startTime}–${report.endTime} hrs`,
    report.location ? `*Lugar:* ${report.location}` : '',
    report.unitCode ? `*Unidad / Material Mayor:* ${report.unitCode}` : '',
    report.officerInCharge ? `*Oficial a Cargo:* ${report.officerInCharge}` : '',
    report.driverName ? `*Maquinista:* ${report.driverName}` : '',
    `*Resumen asistencia:* ${stats.present}/${stats.obligated} obligados (${stats.rate !== null ? `${stats.rate}%` : '—'}) · ${stats.absent} ausentes · ${stats.excused} con permiso · ${stats.exempt} exentos`,
    '',
    `*Asistentes (${presentList.length}):*`,
    ...(presentList.length > 0
      ? presentList.map((e) => `· ${e.badgeNumber} ${e.fullName} [${e.roleLabel}]`)
      : ['· Sin asistentes registrados']),
  ];

  if (absentList.length > 0) {
    lines.push('', `*Ausentes (${absentList.length}):*`);
    lines.push(...absentList.map((e) => `· ${e.badgeNumber} ${e.fullName}`));
  }
  if (excusedList.length > 0) {
    lines.push('', `*Con permiso / licencia (${excusedList.length}):*`);
    lines.push(...excusedList.map((e) => `· ${e.badgeNumber} ${e.fullName}`));
  }
  if (exemptList.length > 0) {
    lines.push('', `*Liberados por salud / exentos (${exemptList.length}):*`);
    lines.push(...exemptList.map((e) => `· ${e.badgeNumber} ${e.fullName}`));
  }
  if (report.notes) {
    lines.push('', `*Observaciones:* ${report.notes}`);
  }

  return lines.filter((l) => l !== '').join('\n');
}

export function exportAttendanceReportCsv(
  report: AttendanceReport,
  station: StationConfig,
): void {
  const stats = computeAttendanceReportStats(report.entries);
  const rows: string[][] = [
    ['Compañía', `${station.name} (${station.companyCode})`],
    ['N° Parte', report.reportNumber],
    ['Tipo de Servicio', report.activityType],
    ['Estado', report.status],
    ['Acto / Clave', report.title],
    ['Lugar', report.location || '—'],
    ['Fecha', report.date],
    ['Horario', `${report.startTime} - ${report.endTime}`],
    ['Unidad', report.unitCode || '—'],
    ['Oficial a Cargo', report.officerInCharge || '—'],
    ['Maquinista', report.driverName || '—'],
    [
      'Resumen',
      `Presentes: ${stats.present} | Ausentes: ${stats.absent} | Con permiso: ${stats.excused} | Exentos: ${stats.exempt} | Asistencia: ${stats.rate !== null ? `${stats.rate}%` : '—'}`,
    ],
    ['Observaciones', report.notes || '—'],
    [],
    ['N° Reg. Nac.', 'Nombre completo', 'Cargo / Función', 'Asistencia'],
    ...report.entries.map((e) => [e.badgeNumber, e.fullName, e.roleLabel, e.attendance]),
  ];

  const csvContent =
    '\uFEFF' +
    rows
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `parte_${report.reportNumber.replace(/[^a-zA-Z0-9_-]/g, '_')}_${report.date}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
