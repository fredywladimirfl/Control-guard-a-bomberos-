import React, { useMemo, useState } from 'react';
import {
  Absence,
  GuardShift,
  ShiftType,
  StationConfig,
  Volunteer,
} from '../types/roster';
import {
  CaptainRecommendation,
  computeAttendanceStats,
  computeVolunteerAttendance,
  evaluateShiftCoverage,
  formatMonthLabel,
  formatRankAndSpecialty,
  formatReadableDateEs,
  generateCaptainRecommendations,
  getActiveGuardDates,
  getMonthDates,
  getShiftDurationHours,
  getShiftScheduleRange,
  getShiftTypesForMode,
  isDateWeekend,
  makeShiftId,
} from '../utils/rosterLogic';
import {
  GuardDateCompliancePoint,
  VolunteerComplianceCharts,
} from './VolunteerComplianceCharts';

interface WorkloadSummaryViewProps {
  monthKey: string;
  station: StationConfig;
  volunteers: Volunteer[];
  shiftsById: Record<string, GuardShift>;
  absences: Absence[];
  loading?: boolean;
  onSelectShift: (dateStr: string, shiftType: ShiftType) => void;
  onAdjustVolunteerCap: (volunteer: Volunteer, newCap: number) => Promise<void>;
  onNavigateTab: (tab: 'plan' | 'volunteers' | 'absences' | 'summary') => void;
  onOpenSettings: () => void;
}

export const WorkloadSummaryView: React.FC<WorkloadSummaryViewProps> = ({
  monthKey,
  station,
  volunteers,
  shiftsById,
  absences,
  loading = false,
  onSelectShift,
  onAdjustVolunteerCap,
  onNavigateTab,
  onOpenSettings,
}) => {
  const [applyingId, setApplyingId] = useState<string | null>(null);

  const daysMode = station.guardDaysMode ?? 'sab_dom';
  const shiftTypes = useMemo(() => getShiftTypesForMode(daysMode), [daysMode]);
  const effectiveStartDate =
    daysMode === 'sab_dom' ? station.guardStartDate ?? '2027-01-09' : undefined;

  const allMonthDates = useMemo(() => getMonthDates(monthKey), [monthKey]);
  const activeGuardDates = useMemo(
    () => getActiveGuardDates(monthKey, daysMode, effectiveStartDate),
    [monthKey, daysMode, effectiveStartDate],
  );

  const attendanceSummary = useMemo(
    () => computeAttendanceStats(activeGuardDates, shiftsById, shiftTypes),
    [activeGuardDates, shiftsById, shiftTypes],
  );

  const recommendations = useMemo(
    () =>
      generateCaptainRecommendations({
        monthKey,
        station,
        volunteers,
        shiftsById,
        absences,
      }),
    [monthKey, station, volunteers, shiftsById, absences],
  );

  const selectedYear = monthKey.slice(0, 4);

  const volunteerRows = useMemo(() => {
    const map: Record<
      string,
      { day: number; night: number; weekend: number; total: number; yearTotal: number; yearHours: number }
    > = {};

    for (const v of volunteers) {
      map[v.volunteerId] = { day: 0, night: 0, weekend: 0, total: 0, yearTotal: 0, yearHours: 0 };
    }

    for (const shift of Object.values(shiftsById)) {
      if (!shift.monthKey.startsWith(`${selectedYear}-`)) continue;
      const range = getShiftScheduleRange(shift, shift.shiftType, station);
      const hrs = getShiftDurationHours(range.startTime, range.endTime);
      for (const a of shift.assignments) {
        if (!map[a.volunteerId]) {
          map[a.volunteerId] = { day: 0, night: 0, weekend: 0, total: 0, yearTotal: 0, yearHours: 0 };
        }
        map[a.volunteerId].yearTotal += 1;
        map[a.volunteerId].yearHours += hrs;
      }
    }

    for (const dateStr of allMonthDates) {
      const weekend = isDateWeekend(dateStr);
      for (const shiftType of shiftTypes) {
        const shift = shiftsById[makeShiftId(dateStr, shiftType)];
        if (!shift) continue;
        for (const a of shift.assignments) {
          if (!map[a.volunteerId]) {
            map[a.volunteerId] = { day: 0, night: 0, weekend: 0, total: 0, yearTotal: 0, yearHours: 0 };
          }
          map[a.volunteerId].total += 1;
          if (shiftType === 'diurno' || shiftType === 'guardia') map[a.volunteerId].day += 1;
          else map[a.volunteerId].night += 1;
          if (weekend) map[a.volunteerId].weekend += 1;
        }
      }
    }

    return volunteers
      .map((v) => {
        const stats = map[v.volunteerId] ?? {
          day: 0,
          night: 0,
          weekend: 0,
          total: 0,
          yearTotal: 0,
          yearHours: 0,
        };
        const ratio = stats.total / Math.max(1, v.maxShiftsPerMonth);
        const loadState =
          v.status !== 'Activo'
            ? v.status
            : stats.total > v.maxShiftsPerMonth
              ? 'Sobrecarga'
              : ratio >= 0.75
                ? 'En meta'
                : 'Disponible';
        const att = computeVolunteerAttendance(v.volunteerId, allMonthDates, shiftsById, shiftTypes);
        return { volunteer: v, ...stats, loadState, att };
      })
      .sort((a, b) => b.total - a.total || a.volunteer.fullName.localeCompare(b.volunteer.fullName));
  }, [volunteers, allMonthDates, shiftsById, selectedYear, shiftTypes, station]);

  const volunteersById = useMemo(() => {
    const map: Record<string, Volunteer> = {};
    for (const v of volunteers) map[v.volunteerId] = v;
    return map;
  }, [volunteers]);

  const gapShifts = useMemo(() => {
    const gaps: Array<{
      dateStr: string;
      shiftType: ShiftType;
      scheduleLabel: string;
      status: string;
      assigned: number;
      required: number;
      missingDriver: boolean;
      missingOfficer: boolean;
    }> = [];

    for (const dateStr of activeGuardDates) {
      for (const shiftType of shiftTypes) {
        const shift = shiftsById[makeShiftId(dateStr, shiftType)];
        const cov = evaluateShiftCoverage(shift, shiftType, station, volunteersById);
        const range = getShiftScheduleRange(shift, shiftType, station);
        if (cov.status !== 'Cubierta') {
          gaps.push({
            dateStr,
            shiftType,
            scheduleLabel:
              shiftType === 'guardia'
                ? `Guardia (${range.startTime}–${range.endTime})`
                : shiftType === 'diurno'
                  ? `Diurno (${range.startTime}–${range.endTime})`
                  : `Nocturno (${range.startTime}–${range.endTime})`,
            status: cov.status,
            assigned: cov.assignedCount,
            required: cov.requiredStaff,
            missingDriver: cov.missingDriver,
            missingOfficer: cov.missingOfficer,
          });
        }
      }
    }
    return gaps;
  }, [activeGuardDates, shiftTypes, shiftsById, station, volunteersById]);

  const guardDatePoints = useMemo<GuardDateCompliancePoint[]>(() => {
    return activeGuardDates.map((dateStr) => {
      const [, mStr, dStr] = dateStr.split('-');
      const [yNum, mNum, dNum] = dateStr.split('-').map(Number);
      const wd = new Date(yNum, mNum - 1, dNum).getDay();
      const dayPrefix = wd === 6 ? 'Sáb' : wd === 0 ? 'Dom' : wd === 5 ? 'Vie' : '';
      const label = dayPrefix ? `${dayPrefix} ${Number(dStr)}/${mStr}` : `${Number(dStr)}/${mStr}`;

      let assigned = 0;
      let required = 0;
      let present = 0;
      let absent = 0;
      let replacement = 0;
      let pending = 0;

      for (const shiftType of shiftTypes) {
        const shift = shiftsById[makeShiftId(dateStr, shiftType)];
        required +=
          shift?.requiredStaff ??
          (shiftType === 'nocturno' ? station.minStaffNight : station.minStaffDay);
        if (!shift) continue;
        assigned += shift.assignments.length;
        for (const a of shift.assignments) {
          const att = a.attendanceStatus ?? 'Pendiente';
          if (att === 'Presente') present += 1;
          else if (att === 'Ausente') absent += 1;
          else if (att === 'Reemplazo') replacement += 1;
          else pending += 1;
        }
      }

      return { dateStr, label, assigned, required, present, absent, replacement, pending };
    });
  }, [activeGuardDates, shiftTypes, shiftsById, station.minStaffDay, station.minStaffNight]);

  const handleRecAction = async (rec: CaptainRecommendation) => {
    if (rec.actionType === 'open_shift' && rec.targetShift) {
      onSelectShift(rec.targetShift.dateStr, rec.targetShift.shiftType);
    } else if (rec.actionType === 'go_volunteers') {
      onNavigateTab('volunteers');
    } else if (rec.actionType === 'go_plan') {
      onNavigateTab('plan');
    } else if (rec.actionType === 'go_settings') {
      onOpenSettings();
    } else if (
      rec.actionType === 'adjust_cap' &&
      rec.targetVolunteer &&
      rec.suggestedCap !== undefined
    ) {
      setApplyingId(rec.id);
      try {
        await onAdjustVolunteerCap(rec.targetVolunteer, rec.suggestedCap);
      } finally {
        setApplyingId(null);
      }
    }
  };

  return (
    <div className="space-y-8">
      {/* Attendance & Confirmation KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-4">
          <p className="text-xs text-slate-500">Porcentaje de asistencia</p>
          <p className="mt-1 text-2xl font-display font-semibold tabular-nums text-slate-900">
            {attendanceSummary.attendanceRate !== null
              ? `${attendanceSummary.attendanceRate}%`
              : '—'}
          </p>
          <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
            {attendanceSummary.evaluatedCount > 0
              ? `${attendanceSummary.presentCount} de ${attendanceSummary.evaluatedCount} evaluados`
              : 'Sin pases de lista registrados'}
          </p>
        </div>

        <div className="p-4">
          <p className="text-xs text-slate-500">Confirmación previa</p>
          <p className="mt-1 text-2xl font-display font-semibold tabular-nums text-slate-900">
            {attendanceSummary.confirmationRate !== null
              ? `${attendanceSummary.confirmationRate}%`
              : '—'}
          </p>
          <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
            {attendanceSummary.confirmedCount} confirmados de {attendanceSummary.totalAssignments}
          </p>
        </div>

        <div className="p-4">
          <p className="text-xs text-slate-500">Inasistencias y reemplazos</p>
          <p className="mt-1 text-2xl font-display font-semibold tabular-nums text-slate-900">
            {attendanceSummary.absentCount} / {attendanceSummary.replacementCount}
          </p>
          <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
            {attendanceSummary.absentCount} ausentes · {attendanceSummary.replacementCount} con
            reemplazo
          </p>
        </div>

        <div className="p-4">
          <p className="text-xs text-slate-500">Turnos por pasar lista</p>
          <p className="mt-1 text-2xl font-display font-semibold tabular-nums text-slate-900">
            {attendanceSummary.pendingCount}
          </p>
          <p className="mt-0.5 text-xs text-slate-600">
            Asignaciones en estado Pendiente
          </p>
        </div>
      </div>

      {/* Recharts Compliance Visualizations */}
      <VolunteerComplianceCharts
        monthKey={monthKey}
        selectedYear={selectedYear}
        rows={volunteerRows}
        datePoints={guardDatePoints}
        loading={loading}
        onNavigateTab={onNavigateTab}
      />

      {/* Actionable Advice Section */}
      <section className="space-y-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Consejos operativos aplicables — {formatMonthLabel(monthKey)}
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Diagnóstico automático según cobertura, maquinistas, descansos y asistencia real de tu
            compañía.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
          {recommendations.map((rec) => (
            <div
              key={rec.id}
              className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span
                    className={`font-semibold ${
                      rec.priority === 'alta'
                        ? 'text-red-700'
                        : rec.priority === 'media'
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                    }`}
                  >
                    {rec.priority === 'alta'
                      ? 'Prioridad alta'
                      : rec.priority === 'media'
                        ? 'Sugerencia'
                        : 'Estado óptimo'}
                  </span>
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-semibold text-slate-900 text-sm">{rec.title}</span>
                </div>
                <p className="text-xs text-slate-600">{rec.detail}</p>
                <p className="text-xs text-slate-800 font-medium">Qué aplicar: {rec.advice}</p>
              </div>

              {rec.actionType !== 'none' && rec.actionLabel && (
                <button
                  type="button"
                  disabled={applyingId === rec.id}
                  onClick={() => void handleRecAction(rec)}
                  className="px-3.5 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-center"
                >
                  {applyingId === rec.id ? 'Aplicando...' : rec.actionLabel}
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Per-Volunteer Workload & Attendance Table */}
      <section className="space-y-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Balance y asistencia por voluntario — {formatMonthLabel(monthKey)}
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Distribución de guardias diurnas, nocturnas, horas acumuladas y porcentaje de
            asistencia individual.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Voluntario</th>
                <th className="py-3 px-4">Grado / Especialidad</th>
                <th className="py-3 px-4 text-right">Diurnas</th>
                <th className="py-3 px-4 text-right">Nocturnas</th>
                <th className="py-3 px-4 text-right">Total / Tope</th>
                <th className="py-3 px-4 text-right">Acum. {selectedYear}</th>
                <th className="py-3 px-4 text-right">Asistencia</th>
                <th className="py-3 px-4">Carga</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {volunteerRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-xs text-slate-500">
                    No hay voluntarios registrados para calcular el balance.
                  </td>
                </tr>
              ) : (
                volunteerRows.map((row) => (
                  <tr key={row.volunteer.volunteerId} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span className="font-medium text-slate-900">{row.volunteer.fullName}</span>
                      <span className="ml-2 font-mono text-xs text-slate-500 tabular-nums">
                        {row.volunteer.badgeNumber}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {row.volunteer.companyRole &&
                        row.volunteer.companyRole !== 'Sin cargo' &&
                        row.volunteer.companyRole !== 'Voluntario' && (
                          <>
                            <span className="font-semibold text-red-700">
                              {row.volunteer.companyRole}
                            </span>
                            <span className="mx-1.5 text-slate-300" aria-hidden="true">
                              ·
                            </span>
                          </>
                        )}
                      {formatRankAndSpecialty(row.volunteer.rank, row.volunteer.specialty)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-slate-800">
                      {row.day}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-slate-800">
                      {row.night}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums font-semibold text-slate-900">
                      {row.total} / {row.volunteer.maxShiftsPerMonth}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-slate-700">
                      {row.yearTotal} ({Math.round(row.yearHours * 10) / 10} h)
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                      {row.att.rate !== null ? (
                        <span
                          className={`font-medium ${
                            row.att.rate >= 85
                              ? 'text-emerald-700'
                              : row.att.rate >= 60
                                ? 'text-amber-700'
                                : 'text-red-700'
                          }`}
                        >
                          {row.att.rate}% ({row.att.present}/{row.att.evaluated})
                        </span>
                      ) : (
                        <span className="text-slate-400">Sin registro</span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-xs whitespace-nowrap">
                      <span
                        className={`font-medium ${
                          row.loadState === 'Sobrecarga'
                            ? 'text-red-700'
                            : row.loadState === 'En meta'
                              ? 'text-emerald-700'
                              : row.loadState === 'Liberado por salud'
                                ? 'text-sky-700'
                                : row.loadState === 'Licencia'
                                  ? 'text-amber-700'
                                  : 'text-slate-600'
                        }`}
                      >
                        {row.loadState}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Audit Table */}
      <section className="space-y-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Auditoría de cobertura ({gapShifts.length} turnos por completar)
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Turnos activos que no cumplen con el cupo mínimo, maquinista o mando requerido.
          </p>
        </div>

        {gapShifts.length === 0 ? (
          <div className="p-6 bg-white border border-slate-200 rounded-xl text-sm text-emerald-700 font-medium">
            Todos los turnos activos cumplen con la dotación mínima y especialidades requeridas.
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Fecha</th>
                  <th className="py-3 px-4">Turno</th>
                  <th className="py-3 px-4">Observación</th>
                  <th className="py-3 px-4 text-right">Dotación</th>
                  <th className="py-3 px-4 text-right">Resolver</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {gapShifts.map((g) => {
                  const reasons: string[] = [];
                  if (g.assigned < g.required) {
                    reasons.push(`Faltan ${g.required - g.assigned} efectivos`);
                  }
                  if (g.missingDriver) reasons.push('Falta maquinista');
                  if (g.missingOfficer) reasons.push('Falta mando');

                  return (
                    <tr key={`${g.dateStr}_${g.shiftType}`} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 text-xs font-medium text-slate-900 whitespace-nowrap">
                        {formatReadableDateEs(g.dateStr)}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-700 whitespace-nowrap font-mono tabular-nums">
                        {g.scheduleLabel}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-amber-800">
                        {reasons.join(' · ')}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums text-slate-900">
                        {g.assigned} / {g.required}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onSelectShift(g.dateStr, g.shiftType)}
                          className="text-xs font-medium text-red-600 hover:text-red-700 cursor-pointer"
                        >
                          Asignar personal
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
