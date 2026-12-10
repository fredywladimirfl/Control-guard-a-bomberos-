import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Clock,
  Moon,
  Plus,
  Search,
  Sun,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  Absence,
  ATTENDANCE_STATUSES,
  AttendanceStatus,
  BLUEPRINT_LIMITS,
  CONFIRMATION_STATUSES,
  ConfirmationStatus,
  GuardShift,
  SHIFT_ROLES,
  ShiftAssignment,
  ShiftRole,
  ShiftType,
  StationConfig,
  Volunteer,
} from '../types/roster';
import {
  evaluateShiftCoverage,
  formatRankAndSpecialty,
  formatRankDisplay,
  formatReadableDateEs,
  getShiftScheduleRange,
  getVolunteerAbsenceForDate,
  hasAdjacentShiftConflict,
  isVolunteerOfficer,
  makeShiftId,
  rankReplacementCandidates,
  suggestShiftRole,
} from '../utils/rosterLogic';

interface ShiftDrawerProps {
  isOpen: boolean;
  dateStr: string;
  shiftType: ShiftType;
  station: StationConfig;
  shiftsById: Record<string, GuardShift>;
  volunteers: Volunteer[];
  absences: Absence[];
  onClose: () => void;
  onSave: (payload: {
    dateStr: string;
    shiftType: ShiftType;
    startTime: string;
    endTime: string;
    requiredStaff: number;
    assignments: ShiftAssignment[];
    notes: string;
    existsInDb: boolean;
  }) => Promise<void>;
}

export const ShiftDrawer: React.FC<ShiftDrawerProps> = ({
  isOpen,
  dateStr,
  shiftType,
  station,
  shiftsById,
  volunteers,
  absences,
  onClose,
  onSave,
}) => {
  const shiftId = makeShiftId(dateStr, shiftType);
  const existingShift = shiftsById[shiftId];
  const initialRange = getShiftScheduleRange(existingShift, shiftType, station);

  const [startTime, setStartTime] = useState<string>(initialRange.startTime);
  const [endTime, setEndTime] = useState<string>(initialRange.endTime);
  const [requiredStaff, setRequiredStaff] = useState<number>(
    shiftType === 'nocturno' ? station.minStaffNight : station.minStaffDay,
  );
  const [assignments, setAssignments] = useState<ShiftAssignment[]>([]);
  const [notes, setNotes] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const range = getShiftScheduleRange(existingShift, shiftType, station);
    setStartTime(range.startTime);
    setEndTime(range.endTime);
    setRequiredStaff(
      existingShift?.requiredStaff ??
        (shiftType === 'nocturno' ? station.minStaffNight : station.minStaffDay),
    );
    setAssignments(
      existingShift?.assignments
        ? existingShift.assignments.map((a) => ({
            ...a,
            roleInShift:
              (a.roleInShift as string) === 'Jefe de Guardia'
                ? ('Oficial a Cargo' as ShiftRole)
                : a.roleInShift,
          }))
        : [],
    );
    setNotes(existingShift?.notes ?? '');
    setSearchTerm('');
    setErrorMsg(null);
  }, [
    isOpen,
    shiftId,
    existingShift,
    shiftType,
    station,
    station.minStaffDay,
    station.minStaffNight,
  ]);

  const draftShift: GuardShift = {
    shiftId,
    stationId: station.stationId,
    captainUid: station.captainUid,
    date: dateStr,
    monthKey: dateStr.slice(0, 7),
    shiftType,
    startTime,
    endTime,
    requiredStaff,
    assignments,
    notes,
  };

  const volunteersById = useMemo(() => {
    const map: Record<string, Volunteer> = {};
    for (const v of volunteers) map[v.volunteerId] = v;
    return map;
  }, [volunteers]);

  const activeOfficers = useMemo(
    () =>
      volunteers
        .filter((v) => v.status === 'Activo' && isVolunteerOfficer(v))
        .sort((a, b) => {
          const prio = (v: Volunteer) =>
            v.companyRole === 'Capitán'
              ? 0
              : v.companyRole === 'Teniente 1°'
                ? 1
                : v.rank === 'Teniente'
                  ? 2
                  : 3;
          return prio(a) - prio(b) || a.fullName.localeCompare(b.fullName);
        }),
    [volunteers],
  );

  const currentChiefId = useMemo(
    () =>
      assignments.find(
        (a) =>
          a.roleInShift === 'Oficial a Cargo' || (a.roleInShift as string) === 'Jefe de Guardia',
      )?.volunteerId ?? '',
    [assignments],
  );

  const coverage = evaluateShiftCoverage(draftShift, shiftType, station, volunteersById);

  const assignedIds = useMemo(
    () => new Set(assignments.map((a) => a.volunteerId)),
    [assignments],
  );

  const candidateVolunteers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const ranked = rankReplacementCandidates({
      volunteers,
      assignedIds,
      dateStr,
      shiftType,
      shiftsById,
      absences,
      needsDriver: coverage.missingDriver,
      needsOfficer: coverage.missingOfficer,
      monthKey: dateStr.slice(0, 7),
    });

    if (!q) return ranked;
    return ranked.filter(({ volunteer: v }) => {
      return (
        v.fullName.toLowerCase().includes(q) ||
        v.badgeNumber.toLowerCase().includes(q) ||
        (v.run ?? '').toLowerCase().includes(q) ||
        v.specialty.toLowerCase().includes(q) ||
        formatRankDisplay(v.rank).toLowerCase().includes(q)
      );
    });
  }, [
    volunteers,
    assignedIds,
    searchTerm,
    dateStr,
    shiftType,
    shiftsById,
    absences,
    coverage.missingDriver,
    coverage.missingOfficer,
  ]);

  if (!isOpen) return null;

  const handleAddVolunteer = (v: Volunteer) => {
    if (assignments.length >= BLUEPRINT_LIMITS.ASSIGNMENTS_MAX) {
      setErrorMsg(`Máximo ${BLUEPRINT_LIMITS.ASSIGNMENTS_MAX} voluntarios permitidos por turno.`);
      return;
    }
    const role = suggestShiftRole(v, assignments);
    const next: ShiftAssignment = {
      volunteerId: v.volunteerId,
      fullName: v.fullName,
      badgeNumber: v.badgeNumber,
      rank: v.rank,
      specialty: v.specialty,
      canDriveTruck: v.canDriveTruck,
      confirmationStatus: 'Confirmado',
      roleInShift: role,
      attendanceStatus: 'Pendiente',
    };
    setAssignments((prev) => [...prev, next]);
    setErrorMsg(null);
  };

  const handleRemoveVolunteer = (volunteerId: string) => {
    setAssignments((prev) => prev.filter((a) => a.volunteerId !== volunteerId));
  };

  const handleUpdateRole = (volunteerId: string, roleInShift: ShiftRole) => {
    setAssignments((prev) =>
      prev.map((a) => (a.volunteerId === volunteerId ? { ...a, roleInShift } : a)),
    );
  };

  const handleUpdateConfirmation = (
    volunteerId: string,
    confirmationStatus: ConfirmationStatus,
  ) => {
    setAssignments((prev) =>
      prev.map((a) => (a.volunteerId === volunteerId ? { ...a, confirmationStatus } : a)),
    );
  };

  const handleUpdateAttendance = (
    volunteerId: string,
    attendanceStatus: AttendanceStatus,
  ) => {
    setAssignments((prev) =>
      prev.map((a) => (a.volunteerId === volunteerId ? { ...a, attendanceStatus } : a)),
    );
  };

  const handleMarkAllPresent = () => {
    setAssignments((prev) =>
      prev.map((a) => ({
        ...a,
        confirmationStatus: 'Confirmado',
        attendanceStatus: 'Presente',
      })),
    );
  };

  const handleAssignOfficerInCharge = (officerId: string) => {
    if (!officerId) return;
    const officer = volunteersById[officerId];
    if (!officer) return;

    setAssignments((prev) => {
      const demoted = prev.map((a) =>
        (a.roleInShift === 'Oficial a Cargo' || (a.roleInShift as string) === 'Jefe de Guardia') &&
        a.volunteerId !== officerId
          ? {
              ...a,
              roleInShift: (a.canDriveTruck &&
              !prev.some((x) => x.volunteerId !== a.volunteerId && x.roleInShift === 'Maquinista')
                ? 'Maquinista'
                : 'Voluntario') as ShiftRole,
            }
          : a,
      );

      const existsInShift = demoted.some((a) => a.volunteerId === officerId);
      if (existsInShift) {
        return demoted.map((a) =>
          a.volunteerId === officerId ? { ...a, roleInShift: 'Oficial a Cargo' } : a,
        );
      }

      if (demoted.length >= BLUEPRINT_LIMITS.ASSIGNMENTS_MAX) return demoted;

      const added: ShiftAssignment = {
        volunteerId: officer.volunteerId,
        fullName: officer.fullName,
        badgeNumber: officer.badgeNumber,
        rank: officer.rank,
        specialty: officer.specialty,
        canDriveTruck: officer.canDriveTruck,
        confirmationStatus: 'Confirmado',
        roleInShift: 'Oficial a Cargo',
        attendanceStatus: 'Pendiente',
      };
      return [added, ...demoted];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    try {
      await onSave({
        dateStr,
        shiftType,
        startTime,
        endTime,
        requiredStaff,
        assignments,
        notes,
        existsInDb: Boolean(existingShift),
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al guardar el turno.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40">
      <div className="w-full max-w-2xl bg-white h-full border-l border-slate-200 flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              {shiftType === 'diurno' ? (
                <Sun className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              ) : (
                <Moon className="w-3.5 h-3.5 text-slate-700 shrink-0" />
              )}
              <span className="font-mono tabular-nums">
                {shiftType === 'guardia'
                  ? `Guardia de Fin de Semana (${startTime} – ${endTime} hrs)`
                  : shiftType === 'diurno'
                    ? `Guardia Diurna (${startTime} – ${endTime})`
                    : `Guardia Nocturna (${startTime} – ${endTime})`}
              </span>
            </div>
            <h2 className="font-display text-lg font-semibold text-slate-900 truncate mt-0.5">
              {formatReadableDateEs(dateStr)}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar panel de turno"
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Coverage & Editable Schedule Strip */}
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span
                    className={`text-sm font-semibold ${
                      coverage.status === 'Cubierta'
                        ? 'text-emerald-700'
                        : coverage.status === 'Incompleta'
                          ? 'text-amber-700'
                          : 'text-red-700'
                    }`}
                  >
                    Estado: {coverage.status}
                  </span>
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-sm font-mono tabular-nums text-slate-700">
                    {coverage.assignedCount}/{coverage.requiredStaff} efectivos
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                  <span>
                    Maquinista: {coverage.hasDriver ? 'Cubierto' : station.requireDriver ? 'Faltante' : 'Opcional'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Mando: {coverage.hasOfficer ? 'Cubierto' : station.requireOfficer ? 'Faltante' : 'Opcional'}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <label htmlFor="required-staff-input" className="text-xs font-medium text-slate-600 whitespace-nowrap">
                  Cupo requerido:
                </label>
                <input
                  id="required-staff-input"
                  type="number"
                  min={1}
                  max={BLUEPRINT_LIMITS.MIN_STAFF_MAX}
                  value={requiredStaff}
                  onChange={(e) => setRequiredStaff(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
                  className="w-16 px-2.5 py-1.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-red-600/20 focus:border-red-600"
                />
              </div>
            </div>

            {/* Officer Editable Hours & Officer-in-Charge Quick Selector */}
            <div className="pt-3 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Hora inicio (editable)
                </label>
                <div className="relative">
                  <Clock className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value || '19:00')}
                    className="w-full pl-8 pr-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:border-red-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Hora término (editable)
                </label>
                <div className="relative">
                  <Clock className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value || '22:00')}
                    className="w-full pl-8 pr-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:border-red-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Oficial a cargo (modificar)
                </label>
                <select
                  value={currentChiefId}
                  onChange={(e) => handleAssignOfficerInCharge(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:border-red-600"
                >
                  <option value="">Seleccionar oficial...</option>
                  {activeOfficers.map((off) => (
                    <option key={off.volunteerId} value={off.volunteerId}>
                      {off.companyRole && off.companyRole !== 'Voluntario'
                        ? `${off.companyRole} · ${off.fullName}`
                        : off.fullName}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Assigned Crew */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                Dotación asignada al turno ({assignments.length})
              </h3>
              {assignments.length > 0 && (
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={handleMarkAllPresent}
                    className="text-xs font-medium text-emerald-700 hover:text-emerald-800 transition-colors cursor-pointer"
                  >
                    Marcar todos presentes
                  </button>
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  <button
                    type="button"
                    onClick={() => setAssignments([])}
                    className="text-xs text-slate-500 hover:text-red-600 transition-colors cursor-pointer"
                  >
                    Vaciar turno
                  </button>
                </div>
              )}
            </div>

            {assignments.length === 0 ? (
              <div className="p-6 border border-dashed border-slate-300 rounded-lg text-center text-sm text-slate-500">
                No hay voluntarios asignados en este turno. Selecciona personal de la lista inferior.
              </div>
            ) : (
              <div className="border border-slate-200 rounded-lg divide-y divide-slate-200">
                {assignments.map((member) => {
                  const absenceConflict = getVolunteerAbsenceForDate(
                    member.volunteerId,
                    dateStr,
                    absences,
                  );
                  const restConflict = hasAdjacentShiftConflict(
                    member.volunteerId,
                    dateStr,
                    shiftType,
                    shiftsById,
                  );

                  return (
                    <div key={member.volunteerId} className="p-3.5 space-y-2.5 bg-white">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-sm font-medium text-slate-900">
                            <span className="truncate">{member.fullName}</span>
                            <span className="font-mono text-xs text-slate-500 tabular-nums shrink-0">
                              {member.badgeNumber}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 mt-0.5">
                            {(() => {
                              const liveVol = volunteersById[member.volunteerId];
                              const role = liveVol?.companyRole;
                              const showCargo = Boolean(
                                role && role !== 'Voluntario' && role !== 'Sin cargo',
                              );
                              const rank = liveVol?.rank ?? member.rank;
                              const specialty = liveVol?.specialty ?? member.specialty;
                              const isDriver = liveVol?.canDriveTruck ?? member.canDriveTruck;
                              return (
                                <>
                                  {showCargo && (
                                    <>
                                      <span className="text-red-700 font-semibold">{role}</span>
                                      <span aria-hidden="true">·</span>
                                    </>
                                  )}
                                  <span>{formatRankAndSpecialty(rank, specialty)}</span>
                                  {isDriver && specialty !== 'Maquinista' && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="text-slate-700 font-medium">
                                        Maquinista habilitado
                                      </span>
                                    </>
                                  )}
                                </>
                              );
                            })()}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleRemoveVolunteer(member.volunteerId)}
                          aria-label={`Quitar a ${member.fullName}`}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors shrink-0 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      {(absenceConflict || restConflict) && (
                        <div className="flex flex-wrap items-center gap-3 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          {absenceConflict && (
                            <span>Permiso aprobado ({absenceConflict.reason}) en esta fecha</span>
                          )}
                          {restConflict && (
                            <span>Sin descanso mínimo (asignado al turno contiguo)</span>
                          )}
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div>
                          <label className="block text-xs text-slate-500 mb-1">Función</label>
                          <select
                            value={member.roleInShift}
                            onChange={(e) =>
                              handleUpdateRole(member.volunteerId, e.target.value as ShiftRole)
                            }
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:border-red-600"
                          >
                            {SHIFT_ROLES.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs text-slate-500 mb-1">Confirmación</label>
                          <select
                            value={member.confirmationStatus}
                            onChange={(e) =>
                              handleUpdateConfirmation(
                                member.volunteerId,
                                e.target.value as ConfirmationStatus,
                              )
                            }
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:border-red-600"
                          >
                            {CONFIRMATION_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs text-slate-500 mb-1">Asistencia</label>
                          <select
                            value={member.attendanceStatus ?? 'Pendiente'}
                            onChange={(e) =>
                              handleUpdateAttendance(
                                member.volunteerId,
                                e.target.value as AttendanceStatus,
                              )
                            }
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:border-red-600"
                          >
                            {ATTENDANCE_STATUSES.map((att) => (
                              <option key={att} value={att}>
                                {att}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Available Volunteers Picker */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-slate-900">
                Incorporar voluntario disponible
              </h3>
              <div className="relative w-56">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Buscar por nombre o placa..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-red-600"
                />
              </div>
            </div>

            {volunteers.length === 0 ? (
              <p className="text-xs text-slate-500">
                Aún no hay voluntarios registrados en el cuartel.
              </p>
            ) : candidateVolunteers.length === 0 ? (
              <p className="text-xs text-slate-500">
                No hay otros voluntarios que coincidan con la búsqueda.
              </p>
            ) : (
              <div className="border border-slate-200 rounded-lg max-h-56 overflow-y-auto divide-y divide-slate-100">
                {candidateVolunteers.map(({ volunteer: v, reasons, hasConflict }) => {
                  return (
                    <div
                      key={v.volunteerId}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-sm text-slate-900">
                          <span className="font-medium truncate">{v.fullName}</span>
                          <span className="font-mono text-xs text-slate-500 tabular-nums shrink-0">
                            {v.badgeNumber}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                          {v.companyRole &&
                            v.companyRole !== 'Voluntario' &&
                            v.companyRole !== 'Sin cargo' && (
                              <>
                                <span className="text-red-700 font-semibold">{v.companyRole}</span>
                                <span aria-hidden="true">·</span>
                              </>
                            )}
                          <span>{formatRankAndSpecialty(v.rank, v.specialty)}</span>
                          {v.canDriveTruck && v.specialty !== 'Maquinista' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-slate-700">Maquinista</span>
                            </>
                          )}
                          {reasons.map((r) => (
                            <React.Fragment key={r}>
                              <span aria-hidden="true">·</span>
                              <span
                                className={
                                  hasConflict
                                    ? 'text-amber-700 font-medium'
                                    : 'text-emerald-700 font-medium'
                                }
                              >
                                {r}
                              </span>
                            </React.Fragment>
                          ))}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleAddVolunteer(v)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          hasConflict
                            ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            : 'bg-slate-900 text-white hover:bg-slate-800'
                        }`}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Asignar</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Consignas / Notes */}
          <section className="space-y-2">
            <label htmlFor="shift-notes" className="block text-sm font-semibold text-slate-900">
              Consignas y novedades del turno
            </label>
            <textarea
              id="shift-notes"
              rows={3}
              maxLength={BLUEPRINT_LIMITS.SHIFT_NOTES_MAX}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej: Revisión de bomba B-3, academia nocturna de rescate vehicular, relevo puntual..."
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-600/20 focus:border-red-600 resize-none"
            />
            <div className="text-right text-xs font-mono tabular-nums text-slate-400">
              {notes.length}/{BLUEPRINT_LIMITS.SHIFT_NOTES_MAX}
            </div>
          </section>

          {errorMsg && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
              {errorMsg}
            </div>
          )}
        </form>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <UserCheck className="w-4 h-4 text-slate-400 shrink-0" />
            <span>Los cambios se sincronizan al guardar.</span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>{saving ? 'Guardando...' : 'Guardar turno'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
