import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Layers,
  List,
  Moon,
  Printer,
  RefreshCw,
  Sun,
} from 'lucide-react';
import {
  Absence,
  GuardDaysMode,
  GuardShift,
  QuarteringEvent,
  ShiftAssignment,
  ShiftType,
  StationConfig,
  Volunteer,
} from '../types/roster';
import {
  buildMonthGrid,
  computeAttendanceStats,
  evaluateShiftCoverage,
  exportMonthRosterCsv,
  formatMonthLabel,
  formatPlanMemberCargo,
  formatReadableDateEs,
  formatWeekendDispatchText,
  generateCaptainRecommendations,
  getActiveGuardDates,
  getShiftDurationHours,
  getShiftScheduleRange,
  getShiftTypesForMode,
  getTodayDateStr,
  getWeekdayHeaders,
  groupMonthWeekends,
  isFridayToSunday,
  isPrimaryGuardOfficer,
  isSaturdayOrSunday,
  isVolunteerOfficer,
  makeShiftId,
  shiftMonthKey,
  WeekendBlock,
} from '../utils/rosterLogic';

interface MonthlyCalendarViewProps {
  monthKey: string;
  station: StationConfig;
  volunteers: Volunteer[];
  shiftsById: Record<string, GuardShift>;
  absences: Absence[];
  quarterings?: QuarteringEvent[];
  loading: boolean;
  onChangeMonth: (delta: number) => void;
  onJumpToday: () => void;
  onSelectShift: (dateStr: string, shiftType: ShiftType) => void;
  onAutoPlan: (
    preserveExisting: boolean,
    daysMode: GuardDaysMode,
    monthsCount: 1 | 3,
    officerScope: 'two_officers' | 'all_officers',
  ) => Promise<void>;
  onChangeGuardDaysMode: (mode: GuardDaysMode) => Promise<void>;
  onNavigateVolunteers: () => void;
  onNavigateSummary: () => void;
  onNavigateQuarterings: () => void;
}

type ViewMode = 'weekends' | 'calendar' | 'list';
type ShiftFilter = 'all' | 'gaps' | 'diurno' | 'nocturno';

function formatCrewPreview(assignments: ShiftAssignment[]): string {
  if (assignments.length === 0) return '';
  const shortNames = assignments.slice(0, 2).map((a) => {
    const parts = a.fullName.trim().split(/\s+/);
    if (parts.length >= 3) return `${parts[0]} ${parts[2]}`;
    return parts.slice(0, 2).join(' ');
  });
  const extra = assignments.length > 2 ? ` +${assignments.length - 2}` : '';
  return `${shortNames.join(', ')}${extra}`;
}

export const MonthlyCalendarView: React.FC<MonthlyCalendarViewProps> = ({
  monthKey,
  station,
  volunteers,
  shiftsById,
  absences,
  quarterings = [],
  loading,
  onChangeMonth,
  onJumpToday,
  onSelectShift,
  onAutoPlan,
  onChangeGuardDaysMode,
  onNavigateVolunteers,
  onNavigateSummary,
  onNavigateQuarterings,
}) => {
  const [viewMode, setViewMode] = useState<ViewMode>('weekends');
  const [filter, setFilter] = useState<ShiftFilter>('all');
  const [autoPlanning, setAutoPlanning] = useState(false);
  const [showAutoPlanModal, setShowAutoPlanModal] = useState(false);
  const [preserveExisting, setPreserveExisting] = useState(false);
  const [monthsCount, setMonthsCount] = useState<1 | 3>(1);
  const [officerScope, setOfficerScope] = useState<'two_officers' | 'all_officers'>('two_officers');
  const [copiedWeekendIdx, setCopiedWeekendIdx] = useState<number | null>(null);

  const daysMode: GuardDaysMode = station.guardDaysMode ?? 'sab_dom';
  const shiftTypes = useMemo(() => getShiftTypesForMode(daysMode), [daysMode]);
  const effectiveStartDate =
    daysMode === 'sab_dom' ? station.guardStartDate ?? '2027-01-09' : undefined;

  const cells = useMemo(() => buildMonthGrid(monthKey), [monthKey]);
  const activeDates = useMemo(
    () => getActiveGuardDates(monthKey, daysMode, effectiveStartDate),
    [monthKey, daysMode, effectiveStartDate],
  );
  const weekendBlocks = useMemo(
    () => groupMonthWeekends(monthKey, daysMode, effectiveStartDate),
    [monthKey, daysMode, effectiveStartDate],
  );
  const weekdays = getWeekdayHeaders();
  const todayStr = getTodayDateStr();

  const volunteersById = useMemo(() => {
    const map: Record<string, Volunteer> = {};
    for (const v of volunteers) map[v.volunteerId] = v;
    return map;
  }, [volunteers]);

  const monthlyStats = useMemo(() => {
    let totalShifts = 0;
    let coveredShifts = 0;
    let incompleteShifts = 0;
    let uncoveredShifts = 0;
    let missingDriverCount = 0;
    let totalAssignedHours = 0;

    for (const dateStr of activeDates) {
      for (const shiftType of shiftTypes) {
        totalShifts += 1;
        const shift = shiftsById[makeShiftId(dateStr, shiftType)];
        const cov = evaluateShiftCoverage(shift, shiftType, station, volunteersById);
        const range = getShiftScheduleRange(shift, shiftType, station);
        const durationHours = getShiftDurationHours(range.startTime, range.endTime);
        if (cov.status === 'Cubierta') coveredShifts += 1;
        else if (cov.status === 'Incompleta') incompleteShifts += 1;
        else uncoveredShifts += 1;
        if (cov.missingDriver) missingDriverCount += 1;
        totalAssignedHours += cov.assignedCount * durationHours;
      }
    }

    return {
      totalShifts,
      coveredShifts,
      incompleteShifts,
      uncoveredShifts,
      missingDriverCount,
      totalAssignedHours: Math.round(totalAssignedHours * 10) / 10,
    };
  }, [activeDates, shiftTypes, shiftsById, station, volunteersById]);

  const attendanceStats = useMemo(
    () => computeAttendanceStats(activeDates, shiftsById, shiftTypes),
    [activeDates, shiftsById, shiftTypes],
  );

  const topAdvice = useMemo(() => {
    const recs = generateCaptainRecommendations({
      monthKey,
      station,
      volunteers,
      shiftsById,
      absences,
    });
    return recs[0];
  }, [monthKey, station, volunteers, shiftsById, absences]);

  const activeVolunteerCount = useMemo(
    () => volunteers.filter((v) => v.status === 'Activo').length,
    [volunteers],
  );

  const activeDriverCount = useMemo(
    () => volunteers.filter((v) => v.status === 'Activo' && v.canDriveTruck).length,
    [volunteers],
  );

  const activePrimaryOfficerCount = useMemo(
    () => volunteers.filter((v) => v.status === 'Activo' && isPrimaryGuardOfficer(v)).length,
    [volunteers],
  );

  const activeOfficerCount = useMemo(
    () => volunteers.filter((v) => v.status === 'Activo' && isVolunteerOfficer(v)).length,
    [volunteers],
  );

  const handleConfirmAutoPlan = async () => {
    setAutoPlanning(true);
    try {
      await onAutoPlan(preserveExisting, daysMode, monthsCount, officerScope);
      setShowAutoPlanModal(false);
    } finally {
      setAutoPlanning(false);
    }
  };

  const handleCopyWeekendDispatch = async (weekend: WeekendBlock) => {
    const text = formatWeekendDispatchText(weekend, station, shiftsById, volunteersById);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedWeekendIdx(weekend.index);
      setTimeout(() => {
        setCopiedWeekendIdx((prev) => (prev === weekend.index ? null : prev));
      }, 2500);
    } catch {
      // Clipboard fallback not needed if denied
    }
  };

  const quarterLabel = `${formatMonthLabel(monthKey)} – ${formatMonthLabel(shiftMonthKey(monthKey, 2))}`;

  return (
    <div className="space-y-6">
      {/* Month Controls & Primary Actions */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center bg-white border border-slate-200 rounded-lg p-1">
            <button
              type="button"
              onClick={() => onChangeMonth(-1)}
              aria-label="Mes anterior"
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-4 text-sm font-display font-semibold text-slate-900 min-w-36 text-center whitespace-nowrap">
              {formatMonthLabel(monthKey)}
            </span>
            <button
              type="button"
              onClick={() => onChangeMonth(1)}
              aria-label="Mes siguiente"
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={onJumpToday}
            className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Inicio Enero 2027
          </button>

          {/* View Mode Segmented Control */}
          <div className="inline-flex items-center bg-slate-100 p-1 rounded-lg">
            <button
              type="button"
              onClick={() => setViewMode('weekends')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'weekends'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Fines de semana</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'calendar'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Calendario</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>Listado</span>
            </button>
          </div>

          {/* Days Mode Segmented Control */}
          <div className="inline-flex items-center bg-slate-100 p-1 rounded-lg">
            <button
              type="button"
              onClick={() => void onChangeGuardDaysMode('sab_dom')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                daysMode === 'sab_dom'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sáb–Dom
            </button>
            <button
              type="button"
              onClick={() => void onChangeGuardDaysMode('vie_dom')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                daysMode === 'vie_dom'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Vie–Dom
            </button>
            <button
              type="button"
              onClick={() => void onChangeGuardDaysMode('lun_dom')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                daysMode === 'lun_dom'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Lun–Dom
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 no-print">
          <button
            type="button"
            onClick={() => exportMonthRosterCsv(monthKey, station, shiftsById, volunteersById)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exportar CSV</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Imprimir rol</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMonthsCount(1);
              setPreserveExisting(false);
              setOfficerScope(daysMode === 'sab_dom' ? 'two_officers' : 'all_officers');
              setShowAutoPlanModal(true);
            }}
            disabled={activeVolunteerCount === 0}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>
              {daysMode === 'sab_dom'
                ? 'Distribuir guardias Sáb–Dom'
                : daysMode === 'vie_dom'
                  ? 'Rotar guardias Vie–Dom'
                  : 'Rotar guardias del mes'}
            </span>
          </button>
        </div>
      </div>

      {/* KPI Operational Strip (Flat 1px Hairline Grid) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-4">
          <p className="text-xs text-slate-500">
            {daysMode === 'sab_dom'
              ? 'Turnos Sáb–Dom cubiertos'
              : daysMode === 'vie_dom'
                ? 'Turnos Vie–Dom cubiertos'
                : 'Turnos cubiertos'}
          </p>
          <p className="mt-1 text-2xl font-display font-semibold tabular-nums text-slate-900">
            {monthlyStats.coveredShifts} / {monthlyStats.totalShifts}
          </p>
          <p className="mt-0.5 text-xs text-emerald-700">
            {Math.round((monthlyStats.coveredShifts / Math.max(1, monthlyStats.totalShifts)) * 100)}%
            de dotación completa
          </p>
        </div>

        <div className="p-4">
          <p className="text-xs text-slate-500">Turnos con faltantes</p>
          <p className="mt-1 text-2xl font-display font-semibold tabular-nums text-slate-900">
            {monthlyStats.incompleteShifts + monthlyStats.uncoveredShifts}
          </p>
          <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
            {monthlyStats.incompleteShifts} incompletos · {monthlyStats.uncoveredShifts} sin asignar
          </p>
        </div>

        <div className="p-4">
          <p className="text-xs text-slate-500">Alertas de maquinista</p>
          <p className="mt-1 text-2xl font-display font-semibold tabular-nums text-slate-900">
            {monthlyStats.missingDriverCount}
          </p>
          <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
            {activeDriverCount} maquinistas · {activeOfficerCount} oficiales activos
          </p>
        </div>

        <div className="p-4">
          <p className="text-xs text-slate-500">Asistencia registrada</p>
          <p className="mt-1 text-2xl font-display font-semibold tabular-nums text-slate-900">
            {attendanceStats.attendanceRate !== null ? `${attendanceStats.attendanceRate}%` : '—'}
          </p>
          <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
            {attendanceStats.evaluatedCount > 0
              ? `${attendanceStats.presentCount} presentes · ${attendanceStats.absentCount} ausentes`
              : `${attendanceStats.totalAssignments} asignados · ${monthlyStats.totalAssignedHours} h`}
          </p>
        </div>
      </div>

      {/* Active Quartering Alert Strip */}
      {!loading &&
        quarterings
          .filter((q) => q.status === 'Activo')
          .slice(0, 1)
          .map((q) => (
            <div
              key={q.quarteringId}
              className={`px-4 py-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print ${
                q.type === 'Acuartelamiento General'
                  ? 'bg-red-50/70 border-red-200'
                  : 'bg-amber-50/70 border-amber-200'
              }`}
            >
              <div className="min-w-0 text-xs">
                <span
                  className={`font-semibold mr-2 ${
                    q.type === 'Acuartelamiento General' ? 'text-red-800' : 'text-amber-800'
                  }`}
                >
                  {q.type} vigente:
                </span>
                <span className="font-medium text-slate-900">{q.title}</span>{' '}
                <span className="text-slate-600 font-mono tabular-nums">
                  ({q.startDate} · {q.startTime} hrs · {q.attendees.length} convocados)
                </span>
              </div>
              <button
                type="button"
                onClick={onNavigateQuarterings}
                className="text-xs font-medium text-red-700 hover:text-red-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Gestionar acuartelamiento
              </button>
            </div>
          ))}

      {/* Priority Captain Advice Strip */}
      {!loading && volunteers.length > 0 && topAdvice && (
        <div className="px-4 py-3 bg-white border border-slate-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
          <div className="min-w-0 text-xs">
            <span
              className={`font-semibold mr-2 ${
                topAdvice.priority === 'alta'
                  ? 'text-red-700'
                  : topAdvice.priority === 'media'
                    ? 'text-amber-700'
                    : 'text-emerald-700'
              }`}
            >
              Recomendación del capitán:
            </span>
            <span className="font-medium text-slate-900">{topAdvice.title}.</span>{' '}
            <span className="text-slate-600">{topAdvice.advice}</span>
          </div>
          <button
            type="button"
            onClick={onNavigateSummary}
            className="text-xs font-medium text-red-600 hover:text-red-700 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Ver consejos y asistencia
          </button>
        </div>
      )}

      {/* Empty Volunteer Warning Banner */}
      {!loading && volunteers.length === 0 && (
        <div className="p-4 bg-white border border-slate-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Tu compañía aún no tiene voluntarios registrados
              </p>
              <p className="text-xs text-slate-600 mt-0.5">
                Carga la nómina oficial de la 6ª Compañía en Dotación para generar y editar las
                guardias desde Enero 2027.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onNavigateVolunteers}
            className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Ir a dotación
          </button>
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(daysMode === 'sab_dom'
            ? ([
                { id: 'all', label: 'Todos los turnos' },
                { id: 'gaps', label: 'Solo con faltantes' },
              ] as const)
            : ([
                { id: 'all', label: 'Todos los turnos' },
                { id: 'gaps', label: 'Solo con faltantes' },
                { id: 'diurno', label: 'Solo diurnos' },
                { id: 'nocturno', label: 'Solo nocturnos' },
              ] as const)
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === item.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
          <span>
            {daysMode === 'sab_dom'
              ? 'Días editables por oficiales: Sábado y Domingo (desde 09 Ene 2027)'
              : daysMode === 'vie_dom'
                ? 'Días editables: Viernes, Sábado y Domingo'
                : 'Días editables: Lunes a Domingo'}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {daysMode === 'sab_dom'
              ? `Horario base: ${station.defaultStartTime ?? '19:00'}–${station.defaultEndTime ?? '22:00'} hrs`
              : 'Diurno 08:00–20:00 · Nocturno 20:00–08:00'}
          </span>
        </div>
      </div>

      {/* Main Schedule View */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div key={idx} className="h-14 bg-slate-100 rounded-lg animate-pulse" />
          ))}
        </div>
      ) : viewMode === 'weekends' ? (
        /* Weekend-by-Weekend Command Cards */
        <div className="space-y-5">
          {weekendBlocks.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
              No hay fines de semana activos para el mes seleccionado según la fecha de inicio configurada.
            </div>
          ) : (
            weekendBlocks.map((weekend) => {
              const isCopied = copiedWeekendIdx === weekend.index;
              return (
                <section
                  key={weekend.index}
                  className="bg-white border border-slate-200 rounded-xl overflow-hidden"
                >
                  <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-display text-base font-semibold text-slate-900">
                        {weekend.label}
                      </h3>
                      <p className="text-xs text-slate-500">
                        Haz clic en cualquier turno para que los oficiales modifiquen horario, mando,
                        dotación o asistencia.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleCopyWeekendDispatch(weekend)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer no-print"
                    >
                      {isCopied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-700" />
                          <span className="text-emerald-700">Citación copiada</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copiar citación WhatsApp</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div
                    className={`grid grid-cols-1 divide-y md:divide-y-0 md:divide-x divide-slate-200 ${
                      weekend.dates.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-3'
                    }`}
                  >
                    {weekend.dates.map((dateStr) => {
                      return (
                        <div key={dateStr} className="p-4 space-y-3">
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-semibold text-slate-900">
                              {formatReadableDateEs(dateStr)}
                            </span>
                            <span className="text-[11px] font-medium text-slate-500">
                              Editable por oficiales
                            </span>
                          </div>

                          {shiftTypes
                            .filter((shiftType) => {
                              const shift = shiftsById[makeShiftId(dateStr, shiftType)];
                              const cov = evaluateShiftCoverage(
                                shift,
                                shiftType,
                                station,
                                volunteersById,
                              );
                              if (filter === 'diurno' && shiftType !== 'diurno') return false;
                              if (filter === 'nocturno' && shiftType !== 'nocturno') return false;
                              if (filter === 'gaps' && cov.status === 'Cubierta') return false;
                              return true;
                            })
                            .map((shiftType) => {
                              const shift = shiftsById[makeShiftId(dateStr, shiftType)];
                              const cov = evaluateShiftCoverage(
                                shift,
                                shiftType,
                                station,
                                volunteersById,
                              );
                              const range = getShiftScheduleRange(shift, shiftType, station);

                              return (
                                <button
                                  key={shiftType}
                                  type="button"
                                  onClick={() => onSelectShift(dateStr, shiftType)}
                                  className={`w-full text-left p-3.5 rounded-lg border transition-colors cursor-pointer ${
                                    cov.status === 'Cubierta'
                                      ? 'bg-emerald-50/50 border-emerald-200 hover:bg-emerald-50'
                                      : cov.status === 'Incompleta'
                                        ? 'bg-amber-50/60 border-amber-200 hover:bg-amber-50'
                                        : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                                  }`}
                                >
                                  <div className="flex items-center justify-between text-xs mb-2.5">
                                    <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                                      {shiftType === 'diurno' ? (
                                        <Sun className="w-3.5 h-3.5 text-amber-600" />
                                      ) : (
                                        <Moon className="w-3.5 h-3.5 text-slate-700" />
                                      )}
                                      <span className="font-mono tabular-nums">
                                        {shiftType === 'guardia'
                                          ? `Guardia · ${range.startTime}–${range.endTime} hrs`
                                          : shiftType === 'diurno'
                                            ? `Diurno · ${range.startTime}–${range.endTime}`
                                            : `Nocturno · ${range.startTime}–${range.endTime}`}
                                      </span>
                                    </span>
                                    <span className="font-mono tabular-nums font-semibold text-slate-900">
                                      {cov.assignedCount}/{cov.requiredStaff}
                                    </span>
                                  </div>

                                  {shift && shift.assignments.length > 0 ? (
                                    <ul className="space-y-1.5 text-xs text-slate-700">
                                      {shift.assignments.map((a) => {
                                        const liveVol = volunteersById[a.volunteerId];
                                        const cargo = formatPlanMemberCargo(a, liveVol, true);
                                        const hasBoardCargo = Boolean(
                                          liveVol?.companyRole &&
                                            liveVol.companyRole !== 'Voluntario' &&
                                            liveVol.companyRole !== 'Sin cargo',
                                        );
                                        const cargoColor =
                                          a.roleInShift === 'Oficial a Cargo' ||
                                          (a.roleInShift as string) === 'Jefe de Guardia'
                                            ? 'text-red-700 font-semibold'
                                            : a.roleInShift === 'Maquinista' || hasBoardCargo
                                              ? 'text-slate-800 font-medium'
                                              : 'text-slate-500';
                                        return (
                                          <li
                                            key={a.volunteerId}
                                            className="flex items-center justify-between gap-2"
                                          >
                                            <span className="truncate">{a.fullName}</span>
                                            <span className={`text-[11px] shrink-0 ${cargoColor}`}>
                                              {cargo}
                                            </span>
                                          </li>
                                        );
                                      })}
                                    </ul>
                                  ) : (
                                    <p className="text-xs text-slate-400">Sin personal asignado</p>
                                  )}

                                  <div className="mt-2.5 pt-2 border-t border-slate-200/70 flex items-center justify-between text-[11px]">
                                    <span
                                      className={
                                        cov.status === 'Cubierta'
                                          ? 'text-emerald-700 font-medium'
                                          : cov.status === 'Incompleta'
                                            ? 'text-amber-800 font-medium'
                                            : 'text-red-700 font-medium'
                                      }
                                    >
                                      {cov.status}
                                    </span>
                                    {cov.missingDriver ? (
                                      <span className="text-red-700 font-medium">Falta maquinista</span>
                                    ) : (
                                      <span className="text-slate-500">Modificar turno</span>
                                    )}
                                  </div>
                                </button>
                              );
                            })}
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })
          )}
        </div>
      ) : viewMode === 'calendar' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50">
            {weekdays.map((day, idx) => {
              const isGuardCol =
                daysMode === 'lun_dom' ||
                (daysMode === 'vie_dom' && idx >= 4) ||
                (daysMode === 'sab_dom' && idx >= 5);
              return (
                <div
                  key={day}
                  className={`px-3 py-2.5 text-xs font-semibold border-r last:border-r-0 border-slate-200 ${
                    isGuardCol ? 'text-slate-900 bg-slate-100/70' : 'text-slate-400'
                  }`}
                >
                  {day}
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-slate-200">
            {cells.map((cell) => {
              if (!cell.isCurrentMonth) {
                return (
                  <div
                    key={cell.dateStr}
                    className="min-h-36 p-2 bg-slate-50/70 text-slate-400"
                  >
                    <span className="text-xs font-mono tabular-nums">{cell.dayNumber}</span>
                  </div>
                );
              }

              const isGuardDay =
                (daysMode === 'lun_dom' ||
                  (daysMode === 'vie_dom' && isFridayToSunday(cell.dateStr)) ||
                  (daysMode === 'sab_dom' && isSaturdayOrSunday(cell.dateStr))) &&
                (!effectiveStartDate || cell.dateStr >= effectiveStartDate);

              if (!isGuardDay) {
                const hasCustomShift = shiftTypes.some(
                  (st) => (shiftsById[makeShiftId(cell.dateStr, st)]?.assignments.length ?? 0) > 0,
                );
                return (
                  <div
                    key={cell.dateStr}
                    className={`min-h-36 p-2.5 flex flex-col justify-between ${
                      cell.isToday ? 'bg-red-50/20' : 'bg-slate-50/40'
                    }`}
                  >
                    <span
                      className={`text-xs font-mono tabular-nums ${
                        cell.isToday ? 'text-red-600 font-semibold' : 'text-slate-400'
                      }`}
                    >
                      {cell.dayNumber}
                      {cell.isToday ? ' · Hoy' : ''}
                    </span>
                    <div className="text-[11px] text-slate-400">
                      {hasCustomShift ? 'Turno extraordinario' : 'Sin guardia'}
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={cell.dateStr}
                  className={`min-h-40 p-2 flex flex-col gap-1.5 ${
                    cell.isToday ? 'bg-red-50/30' : 'bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-xs font-mono tabular-nums font-semibold ${
                        cell.isToday ? 'text-red-600' : 'text-slate-900'
                      }`}
                    >
                      {cell.dayNumber}
                      {cell.isToday ? ' · Hoy' : ''}
                    </span>
                    <span className="text-[11px] text-slate-500">Editable</span>
                  </div>

                  {shiftTypes
                    .filter((st) => {
                      if (filter === 'diurno' && st !== 'diurno') return false;
                      if (filter === 'nocturno' && st !== 'nocturno') return false;
                      if (filter === 'gaps') {
                        const s = shiftsById[makeShiftId(cell.dateStr, st)];
                        return evaluateShiftCoverage(s, st, station, volunteersById).status !== 'Cubierta';
                      }
                      return true;
                    })
                    .map((st) => {
                      const shift = shiftsById[makeShiftId(cell.dateStr, st)];
                      const cov = evaluateShiftCoverage(shift, st, station, volunteersById);
                      const range = getShiftScheduleRange(shift, st, station);
                      const crew = formatCrewPreview(shift?.assignments ?? []);

                      return (
                        <button
                          key={st}
                          type="button"
                          onClick={() => onSelectShift(cell.dateStr, st)}
                          className={`w-full text-left p-2 rounded-md border transition-colors cursor-pointer ${
                            cov.status === 'Cubierta'
                              ? 'bg-emerald-50/60 border-emerald-200 hover:bg-emerald-50'
                              : cov.status === 'Incompleta'
                                ? 'bg-amber-50/70 border-amber-200 hover:bg-amber-50'
                                : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 text-xs">
                            <span className="inline-flex items-center gap-1 font-medium text-slate-800">
                              {st === 'diurno' ? (
                                <Sun className="w-3 h-3 text-amber-600 shrink-0" />
                              ) : (
                                <Moon className="w-3 h-3 text-slate-700 shrink-0" />
                              )}
                              <span>
                                {st === 'guardia'
                                  ? `${range.startTime}–${range.endTime}`
                                  : st === 'diurno'
                                    ? 'Diurno'
                                    : 'Nocturno'}
                              </span>
                            </span>
                            <span className="font-mono tabular-nums font-semibold text-slate-900">
                              {cov.assignedCount}/{cov.requiredStaff}
                            </span>
                          </div>
                          {crew && <p className="mt-1 text-[11px] text-slate-700 truncate">{crew}</p>}
                          <div className="mt-1 flex items-center justify-between text-[11px]">
                            <span
                              className={
                                cov.status === 'Cubierta'
                                  ? 'text-emerald-700 font-medium'
                                  : cov.status === 'Incompleta'
                                    ? 'text-amber-800 font-medium'
                                    : 'text-red-700 font-medium'
                              }
                            >
                              {cov.status}
                            </span>
                            {cov.missingDriver && (
                              <span className="text-red-700 font-medium">Sin maq.</span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* High-Density Daily Table View (Filtered to Active Guard Days) */
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Fecha</th>
                <th className="py-3 px-4">Turno y horario</th>
                <th className="py-3 px-4">Estado</th>
                <th className="py-3 px-4">Dotación asignada</th>
                <th className="py-3 px-4 text-right">Cupo</th>
                <th className="py-3 px-4 text-right no-print">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {activeDates.flatMap((dateStr) =>
                shiftTypes
                  .filter((st) => {
                    if (filter === 'diurno' && st !== 'diurno') return false;
                    if (filter === 'nocturno' && st !== 'nocturno') return false;
                    if (filter === 'gaps') {
                      const s = shiftsById[makeShiftId(dateStr, st)];
                      return evaluateShiftCoverage(s, st, station, volunteersById).status !== 'Cubierta';
                    }
                    return true;
                  })
                  .map((shiftType) => {
                    const shift = shiftsById[makeShiftId(dateStr, shiftType)];
                    const cov = evaluateShiftCoverage(shift, shiftType, station, volunteersById);
                    const range = getShiftScheduleRange(shift, shiftType, station);
                    const assignments = shift?.assignments ?? [];

                    return (
                      <tr
                        key={`${dateStr}_${shiftType}`}
                        className={`hover:bg-slate-50 transition-colors ${
                          dateStr === todayStr ? 'bg-red-50/20' : ''
                        }`}
                      >
                        <td className="py-2.5 px-4 whitespace-nowrap text-xs font-medium text-slate-900">
                          {formatReadableDateEs(dateStr)}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap text-xs text-slate-700 font-mono tabular-nums">
                          <span className="inline-flex items-center gap-1.5">
                            {shiftType === 'diurno' ? (
                              <Sun className="w-3.5 h-3.5 text-amber-600" />
                            ) : (
                              <Moon className="w-3.5 h-3.5 text-slate-700" />
                            )}
                            <span>
                              {shiftType === 'guardia'
                                ? `Guardia (${range.startTime}–${range.endTime})`
                                : shiftType === 'diurno'
                                  ? `Diurno (${range.startTime}–${range.endTime})`
                                  : `Nocturno (${range.startTime}–${range.endTime})`}
                            </span>
                          </span>
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap text-xs">
                          <span
                            className={`font-medium ${
                              cov.status === 'Cubierta'
                                ? 'text-emerald-700'
                                : cov.status === 'Incompleta'
                                  ? 'text-amber-700'
                                  : 'text-red-700'
                            }`}
                          >
                            {cov.status}
                          </span>
                          {cov.missingDriver && (
                            <span className="text-red-600 ml-2">· Falta maquinista</span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-xs text-slate-700">
                          {assignments.length === 0 ? (
                            <span className="text-slate-400">Sin efectivos asignados</span>
                          ) : (
                            <span>
                              {assignments
                                .map(
                                  (a) =>
                                    `${a.fullName} (${formatPlanMemberCargo(a, volunteersById[a.volunteerId], false)})`,
                                )
                                .join(' · ')}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-slate-900 whitespace-nowrap">
                          {cov.assignedCount} / {cov.requiredStaff}
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap no-print">
                          <button
                            type="button"
                            onClick={() => onSelectShift(dateStr, shiftType)}
                            className="text-xs font-medium text-red-600 hover:text-red-700 cursor-pointer"
                          >
                            Modificar turno
                          </button>
                        </td>
                      </tr>
                    );
                  }),
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Auto-Plan Modal (1 Mes or Trimestre Completo) */}
      {showAutoPlanModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-5">
            <div className="space-y-1.5">
              <h3 className="font-display text-lg font-semibold text-slate-900">
                {daysMode === 'sab_dom'
                  ? `Distribuir guardias Sáb–Dom — ${formatMonthLabel(monthKey)}`
                  : daysMode === 'vie_dom'
                    ? `Rotar guardias Vie–Dom — ${formatMonthLabel(monthKey)}`
                    : `Rotar guardias del mes — ${formatMonthLabel(monthKey)}`}
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                {daysMode === 'sab_dom'
                  ? `Distribuye guardias de ${station.defaultStartTime ?? '19:00'} a ${station.defaultEndTime ?? '22:00'} hrs (${effectiveStartDate ? `desde ${effectiveStartDate}` : 'mes completo'}) con ${officerScope === 'two_officers' ? `${activePrimaryOfficerCount} oficiales (Capitán y Teniente 1°)` : `${activeOfficerCount} mandos`}, ${activeDriverCount} maquinistas y ${activeVolunteerCount} efectivos.`
                  : `Rota equitativamente a ${activeOfficerCount} mandos, ${activeDriverCount} maquinistas y la dotación activa (${activeVolunteerCount} efectivos), respetando descansos de 12 horas y permisos aprobados.`}
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700">Oficiales en rotación</p>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setOfficerScope('two_officers')}
                  className={`p-3 text-left rounded-lg border text-xs transition-colors cursor-pointer ${
                    officerScope === 'two_officers'
                      ? 'border-red-600 bg-red-50/40 text-slate-900'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <span className="font-semibold block">Los 2 oficiales ({activePrimaryOfficerCount})</span>
                  <span className="text-[11px] text-slate-500">
                    Capitán y Teniente 1°
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setOfficerScope('all_officers')}
                  className={`p-3 text-left rounded-lg border text-xs transition-colors cursor-pointer ${
                    officerScope === 'all_officers'
                      ? 'border-red-600 bg-red-50/40 text-slate-900'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <span className="font-semibold block">Todos los mandos ({activeOfficerCount})</span>
                  <span className="text-[11px] text-slate-500">
                    Incluye Tte. Máquina, Director y Ayudante
                  </span>
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700">Horizonte de planificación</p>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setMonthsCount(1)}
                  className={`p-3 text-left rounded-lg border text-xs transition-colors cursor-pointer ${
                    monthsCount === 1
                      ? 'border-red-600 bg-red-50/40 text-slate-900'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <span className="font-semibold block">Solo {formatMonthLabel(monthKey)}</span>
                  <span className="text-[11px] text-slate-500">
                    {activeDates.length} días activos
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setMonthsCount(3)}
                  className={`p-3 text-left rounded-lg border text-xs transition-colors cursor-pointer ${
                    monthsCount === 3
                      ? 'border-red-600 bg-red-50/40 text-slate-900'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <span className="font-semibold block">Trimestre (3 meses)</span>
                  <span className="text-[11px] text-slate-500 truncate block">{quarterLabel}</span>
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700">Modo de rotación</p>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => setPreserveExisting(false)}
                  className={`p-3 text-left rounded-lg border text-xs transition-colors cursor-pointer ${
                    !preserveExisting
                      ? 'border-red-600 bg-red-50/40 text-slate-900'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <span className="font-semibold block">
                    Rotar oficiales y maquinistas (rol completo)
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Reorganiza los turnos activos alternando mandos y maquinistas en cada jornada.
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreserveExisting(true)}
                  className={`p-3 text-left rounded-lg border text-xs transition-colors cursor-pointer ${
                    preserveExisting
                      ? 'border-red-600 bg-red-50/40 text-slate-900'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <span className="font-semibold block">Completar solo cupos vacíos</span>
                  <span className="text-[11px] text-slate-500">
                    Mantiene los voluntarios ya asignados y rellena únicamente los espacios faltantes.
                  </span>
                </button>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowAutoPlanModal(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmAutoPlan}
                disabled={autoPlanning}
                className="px-4 py-2 text-xs font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {autoPlanning
                  ? 'Rotando...'
                  : monthsCount === 3
                    ? 'Rotar trimestre'
                    : 'Rotar guardias'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
