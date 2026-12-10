import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Copy,
  Download,
  FileText,
  Pencil,
  Plus,
  Printer,
  Trash2,
  X,
} from 'lucide-react';
import {
  Absence,
  ATTENDANCE_REPORT_MARKS,
  ATTENDANCE_REPORT_STATUSES,
  ATTENDANCE_REPORT_TYPES,
  AttendanceReport,
  AttendanceReportEntry,
  AttendanceReportMark,
  AttendanceReportStatus,
  AttendanceReportType,
  BLUEPRINT_LIMITS,
  GuardShift,
  QuarteringEvent,
  StationConfig,
  Volunteer,
} from '../types/roster';
import { AttendanceReportInput } from '../services/stationService';
import {
  buildAttendanceReportEntriesFromCompany,
  buildAttendanceReportEntriesFromQuartering,
  buildAttendanceReportEntriesFromShift,
  computeAttendanceReportStats,
  exportAttendanceReportCsv,
  formatAttendanceReportDispatchText,
  formatReadableDateEs,
  getShiftScheduleRange,
  getTodayDateStr,
  isVolunteerOfficer,
} from '../utils/rosterLogic';

interface AttendanceReportsViewProps {
  monthKey: string;
  station: StationConfig;
  volunteers: Volunteer[];
  shifts: GuardShift[];
  absences: Absence[];
  quarterings: QuarteringEvent[];
  reports: AttendanceReport[];
  loading: boolean;
  onCreateReport: (input: AttendanceReportInput) => Promise<void>;
  onUpdateReport: (reportId: string, input: AttendanceReportInput) => Promise<void>;
  onDeleteReport: (reportId: string) => Promise<void>;
}

type ReportFilter = 'Todos' | 'Emitido' | 'Borrador' | AttendanceReportType;

export const AttendanceReportsView: React.FC<AttendanceReportsViewProps> = ({
  monthKey,
  station,
  volunteers,
  shifts,
  absences,
  quarterings,
  reports,
  loading,
  onCreateReport,
  onUpdateReport,
  onDeleteReport,
}) => {
  const today = getTodayDateStr();
  const [filter, setFilter] = useState<ReportFilter>('Todos');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [printingReportId, setPrintingReportId] = useState<string | null>(null);

  // Create / Edit Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AttendanceReport | null>(null);
  const [reportNumber, setReportNumber] = useState('PA-2027-001');
  const [activityType, setActivityType] = useState<AttendanceReportType>('Guardia');
  const [status, setStatus] = useState<AttendanceReportStatus>('Emitido');
  const [title, setTitle] = useState('Guardia de Fin de Semana');
  const [location, setLocation] = useState('Cuartel 6ª Compañía Menque');
  const [date, setDate] = useState('2027-01-09');
  const [startTime, setStartTime] = useState('19:00');
  const [endTime, setEndTime] = useState('22:00');
  const [officerInCharge, setOfficerInCharge] = useState('');
  const [driverName, setDriverName] = useState('');
  const [unitCode, setUnitCode] = useState('B-6');
  const [notes, setNotes] = useState('');
  const [entries, setEntries] = useState<AttendanceReportEntry[]>([]);
  const [selectedShiftId, setSelectedShiftId] = useState('');
  const [selectedQuarteringId, setSelectedQuarteringId] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const handleAfterPrint = () => setPrintingReportId(null);
    window.addEventListener('afterprint', handleAfterPrint);
    return () => window.removeEventListener('afterprint', handleAfterPrint);
  }, []);

  const officersList = useMemo(
    () =>
      volunteers
        .filter((v) => v.status === 'Activo' && isVolunteerOfficer(v))
        .sort((a, b) => {
          const prio = (v: Volunteer) =>
            v.companyRole === 'Capitán'
              ? 0
              : v.companyRole === 'Teniente 1°'
                ? 1
                : v.companyRole === 'Teniente de Máquina'
                  ? 2
                  : 3;
          return prio(a) - prio(b) || a.fullName.localeCompare(b.fullName);
        }),
    [volunteers],
  );

  const driversList = useMemo(
    () =>
      volunteers
        .filter((v) => v.status === 'Activo' && v.canDriveTruck)
        .sort((a, b) => a.fullName.localeCompare(b.fullName)),
    [volunteers],
  );

  const sortedShifts = useMemo(
    () =>
      [...shifts]
        .filter((s) => s.assignments.length > 0)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [shifts],
  );

  const monthShifts = useMemo(
    () => sortedShifts.filter((s) => s.monthKey === monthKey),
    [sortedShifts, monthKey],
  );

  const sortedReports = useMemo(
    () =>
      [...reports]
        .filter((r) => {
          if (filter === 'Todos') return true;
          if (filter === 'Emitido' || filter === 'Borrador') return r.status === filter;
          return r.activityType === filter;
        })
        .sort((a, b) => b.date.localeCompare(a.date) || b.reportNumber.localeCompare(a.reportNumber)),
    [reports, filter],
  );

  const summaryStats = useMemo(() => {
    const issued = reports.filter((r) => r.status === 'Emitido');
    const drafts = reports.filter((r) => r.status === 'Borrador');
    let rateSum = 0;
    let rateCount = 0;
    for (const r of reports) {
      const st = computeAttendanceReportStats(r.entries);
      if (st.rate !== null) {
        rateSum += st.rate;
        rateCount += 1;
      }
    }
    const latest = [...reports].sort((a, b) => b.date.localeCompare(a.date))[0];
    const exemptCount = volunteers.filter((v) => v.status === 'Liberado por salud').length;
    return {
      total: reports.length,
      issuedCount: issued.length,
      draftCount: drafts.length,
      avgRate: rateCount > 0 ? Math.round(rateSum / rateCount) : null,
      latest,
      exemptCount,
    };
  }, [reports, volunteers]);

  const nextReportNumber = useMemo(() => {
    const year = monthKey.slice(0, 4) || '2027';
    const count = reports.filter((r) => r.date.startsWith(year)).length + 1;
    return `PA-${year}-${String(count).padStart(3, '0')}`;
  }, [reports, monthKey]);

  const draftStats = useMemo(() => computeAttendanceReportStats(entries), [entries]);

  const formatOfficerLabel = (v?: Volunteer): string => {
    if (!v) return '';
    return v.companyRole && v.companyRole !== 'Voluntario' && v.companyRole !== 'Sin cargo'
      ? `${v.companyRole} · ${v.fullName}`
      : v.fullName;
  };

  const applyShiftSource = (shift: GuardShift, includeWholeCompany: boolean) => {
    const range = getShiftScheduleRange(shift, shift.shiftType, station);
    const volById = new Map(volunteers.map((v) => [v.volunteerId, v]));
    const officerAssig = shift.assignments.find(
      (a) =>
        a.roleInShift === 'Oficial a Cargo' ||
        (a.roleInShift as string) === 'Jefe de Guardia',
    );
    const driverAssig = shift.assignments.find((a) => a.roleInShift === 'Maquinista');
    const officerVol = officerAssig ? volById.get(officerAssig.volunteerId) : undefined;
    const driverVol = driverAssig ? volById.get(driverAssig.volunteerId) : undefined;

    setActivityType('Guardia');
    setTitle(
      shift.shiftType === 'guardia'
        ? 'Guardia de Fin de Semana'
        : shift.shiftType === 'diurno'
          ? 'Guardia Diurna'
          : 'Guardia Nocturna',
    );
    setLocation(`Cuartel ${station.name}`);
    setDate(shift.date);
    setStartTime(range.startTime);
    setEndTime(range.endTime);
    setOfficerInCharge(
      officerVol ? formatOfficerLabel(officerVol) : officerAssig?.fullName ?? '',
    );
    setDriverName(driverVol?.fullName ?? driverAssig?.fullName ?? '');
    setNotes(shift.notes || '');
    setEntries(
      buildAttendanceReportEntriesFromShift(shift, volunteers, absences, includeWholeCompany),
    );
  };

  const applyQuarteringSource = (q: QuarteringEvent) => {
    setActivityType('Acuartelamiento');
    setTitle(q.title);
    setLocation(`Cuartel ${station.name}`);
    setDate(q.startDate);
    setStartTime(q.startTime);
    setEndTime('22:00');
    setOfficerInCharge(formatOfficerLabel(officersList[0]));
    setDriverName(driversList[0]?.fullName ?? '');
    setNotes(q.notes || '');
    setEntries(buildAttendanceReportEntriesFromQuartering(q, volunteers, absences));
  };

  const openCreateModal = (mode: 'new' | 'from_shift') => {
    setEditing(null);
    setReportNumber(nextReportNumber);
    setStatus('Emitido');
    setUnitCode('B-6');
    setErrorMsg(null);
    setSelectedQuarteringId('');

    const preferredShift = monthShifts[0] ?? sortedShifts[0];
    if (mode === 'from_shift' && preferredShift) {
      setSelectedShiftId(preferredShift.shiftId);
      applyShiftSource(preferredShift, false);
    } else {
      setSelectedShiftId(preferredShift?.shiftId ?? '');
      const defaultDate = monthKey >= today.slice(0, 7) ? `${monthKey}-09` : today;
      setActivityType('Emergencia');
      setTitle('Llamado de Emergencia / Acto de Compañía');
      setLocation(`Sector ${station.name}`);
      setDate(defaultDate);
      setStartTime(station.defaultStartTime ?? '19:00');
      setEndTime(station.defaultEndTime ?? '22:00');
      setOfficerInCharge(formatOfficerLabel(officersList[0]));
      setDriverName(driversList[0]?.fullName ?? '');
      setNotes('');
      setEntries(
        buildAttendanceReportEntriesFromCompany(
          volunteers,
          absences,
          defaultDate,
          [],
          'Presente',
        ),
      );
    }

    setModalOpen(true);
  };

  const openEditModal = (r: AttendanceReport) => {
    setEditing(r);
    setReportNumber(r.reportNumber);
    setActivityType(r.activityType);
    setStatus(r.status);
    setTitle(r.title);
    setLocation(r.location);
    setDate(r.date);
    setStartTime(r.startTime);
    setEndTime(r.endTime);
    setOfficerInCharge(r.officerInCharge);
    setDriverName(r.driverName);
    setUnitCode(r.unitCode);
    setNotes(r.notes);
    setEntries([...r.entries]);
    setSelectedShiftId('');
    setSelectedQuarteringId('');
    setErrorMsg(null);
    setModalOpen(true);
  };

  const handleEntryMarkChange = (volunteerId: string, attendance: AttendanceReportMark) => {
    setEntries((prev) =>
      prev.map((e) => (e.volunteerId === volunteerId ? { ...e, attendance } : e)),
    );
  };

  const handleMarkAll = (mark: AttendanceReportMark) => {
    const exemptIds = new Set(
      volunteers.filter((v) => v.status === 'Liberado por salud').map((v) => v.volunteerId),
    );
    setEntries((prev) =>
      prev.map((e) => ({
        ...e,
        attendance: exemptIds.has(e.volunteerId) ? 'Exento' : mark,
      })),
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 2) {
      setErrorMsg('Ingresa el título o clave del servicio.');
      return;
    }
    if (!reportNumber.trim()) {
      setErrorMsg('Ingresa un número de parte válido.');
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    try {
      const payload: AttendanceReportInput = {
        reportNumber,
        activityType,
        status,
        title,
        location,
        date,
        startTime,
        endTime,
        officerInCharge,
        driverName,
        unitCode,
        notes,
        entries,
      };
      if (editing) {
        await onUpdateReport(editing.reportId, payload);
      } else {
        await onCreateReport(payload);
      }
      setModalOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al guardar el parte de asistencia.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickEntryUpdate = async (
    r: AttendanceReport,
    volunteerId: string,
    attendance: AttendanceReportMark,
  ) => {
    setBusyId(r.reportId);
    try {
      await onUpdateReport(r.reportId, {
        reportNumber: r.reportNumber,
        activityType: r.activityType,
        status: r.status,
        title: r.title,
        location: r.location,
        date: r.date,
        startTime: r.startTime,
        endTime: r.endTime,
        officerInCharge: r.officerInCharge,
        driverName: r.driverName,
        unitCode: r.unitCode,
        notes: r.notes,
        entries: r.entries.map((e) => (e.volunteerId === volunteerId ? { ...e, attendance } : e)),
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleStatusToggle = async (r: AttendanceReport, nextStatus: AttendanceReportStatus) => {
    setBusyId(r.reportId);
    try {
      await onUpdateReport(r.reportId, {
        reportNumber: r.reportNumber,
        activityType: r.activityType,
        status: nextStatus,
        title: r.title,
        location: r.location,
        date: r.date,
        startTime: r.startTime,
        endTime: r.endTime,
        officerInCharge: r.officerInCharge,
        driverName: r.driverName,
        unitCode: r.unitCode,
        notes: r.notes,
        entries: r.entries,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleCopyDispatch = async (r: AttendanceReport) => {
    const text = formatAttendanceReportDispatchText(r, station);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(r.reportId);
      setTimeout(() => {
        setCopiedId((prev) => (prev === r.reportId ? null : prev));
      }, 2500);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handlePrintReport = (r: AttendanceReport) => {
    setExpandedIds((prev) => ({ ...prev, [r.reportId]: true }));
    setPrintingReportId(r.reportId);
    setTimeout(() => {
      window.print();
    }, 80);
  };

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200 no-print">
        <div className="p-4">
          <p className="text-xs text-slate-500">Partes registrados</p>
          <p className="mt-1 text-2xl font-display font-semibold tabular-nums text-slate-900">
            {summaryStats.total}
          </p>
          <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
            {summaryStats.issuedCount} emitidos · {summaryStats.draftCount} borradores
          </p>
        </div>

        <div className="p-4">
          <p className="text-xs text-slate-500">Asistencia promedio en partes</p>
          <p className="mt-1 text-2xl font-display font-semibold tabular-nums text-slate-900">
            {summaryStats.avgRate !== null ? `${summaryStats.avgRate}%` : '—'}
          </p>
          <p className="mt-0.5 text-xs text-slate-600">
            Calculado sobre dotación obligada
          </p>
        </div>

        <div className="p-4">
          <p className="text-xs text-slate-500">Último parte generado</p>
          <p className="mt-1 text-lg font-display font-semibold tabular-nums text-slate-900 truncate">
            {summaryStats.latest ? summaryStats.latest.reportNumber : '—'}
          </p>
          <p className="mt-0.5 text-xs text-slate-600 truncate">
            {summaryStats.latest
              ? `${summaryStats.latest.activityType} · ${summaryStats.latest.date}`
              : 'Sin partes emitidos'}
          </p>
        </div>

        <div className="p-4">
          <p className="text-xs text-slate-500">Exentos por salud</p>
          <p className="mt-1 text-2xl font-display font-semibold tabular-nums text-sky-700">
            {summaryStats.exemptCount}
          </p>
          <p className="mt-0.5 text-xs text-slate-600">
            No penalizan el % de asistencia
          </p>
        </div>
      </div>

      {/* Filter & Action Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
          {(
            [
              { id: 'Todos', label: 'Todos' },
              { id: 'Emitido', label: 'Emitidos' },
              { id: 'Borrador', label: 'Borradores' },
              { id: 'Guardia', label: 'Guardias' },
              { id: 'Emergencia', label: 'Emergencias' },
              { id: 'Academia', label: 'Academias' },
            ] as const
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

        <div className="flex flex-wrap items-center gap-2.5">
          {sortedShifts.length > 0 && (
            <button
              type="button"
              onClick={() => openCreateModal('from_shift')}
              disabled={volunteers.length === 0}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ClipboardCheck className="w-4 h-4 text-red-600" />
              <span>Generar desde guardia</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => openCreateModal('new')}
            disabled={volunteers.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Generar parte de asistencia</span>
          </button>
        </div>
      </div>

      {/* Reports List */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-20 bg-slate-100 rounded-lg animate-pulse" />
          ))}
        </div>
      ) : sortedReports.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center max-w-2xl mx-auto space-y-4">
          <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center mx-auto">
            <FileText className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h3 className="font-display text-lg font-semibold text-slate-900">
              No hay partes de asistencia generados
            </h3>
            <p className="text-sm text-slate-600">
              Genera partes oficiales de asistencia para tus{' '}
              <strong>guardias de fin de semana, emergencias, academias o acuartelamientos</strong>,
              con nómina automática, control de exentos por salud, impresión oficial y envío por
              WhatsApp o CSV.
            </p>
          </div>
          {volunteers.length > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              {sortedShifts.length > 0 && (
                <button
                  type="button"
                  onClick={() => openCreateModal('from_shift')}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  <ClipboardCheck className="w-4 h-4 text-red-600" />
                  <span>Generar desde guardia</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => openCreateModal('new')}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Nuevo parte de asistencia</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {sortedReports.map((r) => {
            const st = computeAttendanceReportStats(r.entries);
            const isExpanded = expandedIds[r.reportId] ?? false;
            const isCopied = copiedId === r.reportId;
            const hideInPrint = printingReportId !== null && printingReportId !== r.reportId;

            return (
              <section
                key={r.reportId}
                className={`bg-white border border-slate-200 rounded-xl overflow-hidden ${
                  hideInPrint ? 'no-print' : ''
                }`}
              >
                <div className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        {r.reportNumber}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span
                        className={`font-semibold ${
                          r.activityType === 'Emergencia'
                            ? 'text-red-700'
                            : r.activityType === 'Acuartelamiento'
                              ? 'text-amber-700'
                              : 'text-slate-800'
                        }`}
                      >
                        {r.activityType}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span
                        className={`font-medium ${
                          r.status === 'Emitido' ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {r.status}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono tabular-nums text-slate-600">
                        {formatReadableDateEs(r.date)} · {r.startTime}–{r.endTime} hrs
                      </span>
                    </div>

                    <h3 className="font-display text-base font-semibold text-slate-900">
                      {r.title}
                    </h3>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                      {r.location && <span>Lugar: {r.location}</span>}
                      {r.unitCode && (
                        <>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-mono">Unidad: {r.unitCode}</span>
                        </>
                      )}
                      {r.officerInCharge && (
                        <>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span>Oficial: {r.officerInCharge}</span>
                        </>
                      )}
                      {r.driverName && (
                        <>
                          <span className="text-slate-300" aria-hidden="true">
                            ·
                          </span>
                          <span>Maquinista: {r.driverName}</span>
                        </>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs pt-0.5 tabular-nums">
                      <span className="font-semibold text-emerald-700">
                        {st.present} presentes
                      </span>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-red-700">{st.absent} ausentes</span>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-amber-700">{st.excused} con permiso</span>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-sky-700">{st.exempt} exentos</span>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono font-semibold text-slate-900">
                        Asistencia: {st.rate !== null ? `${st.rate}%` : '—'}
                      </span>
                    </div>

                    {r.notes && <p className="text-xs text-slate-600 pt-0.5">{r.notes}</p>}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0 no-print">
                    <button
                      type="button"
                      onClick={() => void handleCopyDispatch(r)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      {isCopied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-700" />
                          <span className="text-emerald-700">Parte copiado</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>WhatsApp</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => exportAttendanceReportCsv(r, station)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>CSV</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handlePrintReport(r)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Imprimir</span>
                    </button>

                    {r.status === 'Borrador' ? (
                      <button
                        type="button"
                        disabled={busyId === r.reportId}
                        onClick={() => void handleStatusToggle(r, 'Emitido')}
                        className="px-3 py-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 rounded-lg hover:bg-emerald-100 disabled:opacity-60 cursor-pointer"
                      >
                        Emitir parte
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busyId === r.reportId}
                        onClick={() => void handleStatusToggle(r, 'Borrador')}
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 disabled:opacity-60 cursor-pointer"
                      >
                        Reabrir
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => openEditModal(r)}
                      aria-label={`Editar parte ${r.reportNumber}`}
                      className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => void onDeleteReport(r.reportId)}
                      aria-label={`Eliminar parte ${r.reportNumber}`}
                      className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedIds((prev) => ({
                          ...prev,
                          [r.reportId]: !isExpanded,
                        }))
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                    >
                      <span>Nómina ({r.entries.length})</span>
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="bg-slate-50/50">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 bg-slate-50">
                            <th className="py-2 px-5">N° Reg.</th>
                            <th className="py-2 px-4">Bombero Voluntario</th>
                            <th className="py-2 px-4">Cargo / Función</th>
                            <th className="py-2 px-5 text-right">Asistencia</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 text-xs bg-white">
                          {r.entries.map((entry) => (
                            <tr key={entry.volunteerId} className="hover:bg-slate-50">
                              <td className="py-2 px-5 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                                {entry.badgeNumber}
                              </td>
                              <td className="py-2 px-4 font-medium text-slate-900 whitespace-nowrap">
                                {entry.fullName}
                              </td>
                              <td className="py-2 px-4 text-slate-600 whitespace-nowrap">
                                {entry.roleLabel}
                              </td>
                              <td className="py-2 px-5 text-right whitespace-nowrap">
                                <select
                                  value={entry.attendance}
                                  disabled={busyId === r.reportId}
                                  onChange={(e) =>
                                    void handleQuickEntryUpdate(
                                      r,
                                      entry.volunteerId,
                                      e.target.value as AttendanceReportMark,
                                    )
                                  }
                                  className={`px-2.5 py-1 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-red-600 ${
                                    entry.attendance === 'Presente'
                                      ? 'text-emerald-700 font-medium'
                                      : entry.attendance === 'Ausente'
                                        ? 'text-red-700 font-medium'
                                        : entry.attendance === 'Con permiso'
                                          ? 'text-amber-700 font-medium'
                                          : 'text-sky-700 font-medium'
                                  }`}
                                >
                                  {ATTENDANCE_REPORT_MARKS.map((m) => (
                                    <option key={m} value={m}>
                                      {m}
                                    </option>
                                  ))}
                                </select>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Print Signature Block */}
                    <div className="hidden print:grid grid-cols-2 gap-12 px-8 py-10 bg-white border-t border-slate-200 text-xs text-slate-700">
                      <div className="pt-8 border-t border-slate-400 text-center">
                        <p className="font-semibold text-slate-900">
                          {r.officerInCharge || 'Oficial a Cargo'}
                        </p>
                        <p>Oficial a Cargo — {station.name}</p>
                      </div>
                      <div className="pt-8 border-t border-slate-400 text-center">
                        <p className="font-semibold text-slate-900">Capitán / Secretario(a)</p>
                        <p>V°B° Libro de Guardia</p>
                      </div>
                    </div>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Generate / Edit Parte de Asistencia Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
              <div>
                <h3 className="font-display text-lg font-semibold text-slate-900">
                  {editing ? `Editar Parte ${editing.reportNumber}` : 'Generar Parte de Asistencia'}
                </h3>
                <p className="text-xs text-slate-500">
                  Carga la dotación desde una guardia, un acuartelamiento o la nómina completa de
                  la compañía.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
              {/* Quick Pre-fill Sources */}
              {!editing && (sortedShifts.length > 0 || quarterings.length > 0) && (
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
                  <p className="text-xs font-semibold text-slate-800">
                    Importar datos automáticamente desde:
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {sortedShifts.length > 0 && (
                      <div className="space-y-1.5">
                        <label className="block text-[11px] font-medium text-slate-600">
                          Turno de guardia
                        </label>
                        <div className="flex items-center gap-2">
                          <select
                            value={selectedShiftId}
                            onChange={(e) => setSelectedShiftId(e.target.value)}
                            className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-red-600"
                          >
                            {sortedShifts.map((s) => (
                              <option key={s.shiftId} value={s.shiftId}>
                                {s.date} · {s.shiftType === 'guardia' ? 'Guardia' : s.shiftType} (
                                {s.assignments.length})
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => {
                              const sh = sortedShifts.find((s) => s.shiftId === selectedShiftId);
                              if (sh) applyShiftSource(sh, false);
                            }}
                            className="px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-100 whitespace-nowrap cursor-pointer"
                          >
                            Solo turno
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const sh = sortedShifts.find((s) => s.shiftId === selectedShiftId);
                              if (sh) applyShiftSource(sh, true);
                            }}
                            className="px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-100 whitespace-nowrap cursor-pointer"
                          >
                            Toda cía.
                          </button>
                        </div>
                      </div>
                    )}

                    {quarterings.length > 0 && (
                      <div className="space-y-1.5">
                        <label className="block text-[11px] font-medium text-slate-600">
                          Acuartelamiento
                        </label>
                        <div className="flex items-center gap-2">
                          <select
                            value={selectedQuarteringId}
                            onChange={(e) => setSelectedQuarteringId(e.target.value)}
                            className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-red-600"
                          >
                            <option value="">Seleccionar acuartelamiento...</option>
                            {quarterings.map((q) => (
                              <option key={q.quarteringId} value={q.quarteringId}>
                                {q.startDate} · {q.title}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={!selectedQuarteringId}
                            onClick={() => {
                              const q = quarterings.find(
                                (item) => item.quarteringId === selectedQuarteringId,
                              );
                              if (q) applyQuarteringSource(q);
                            }}
                            className="px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                          >
                            Cargar
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Metadata Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">N° Parte</label>
                  <input
                    type="text"
                    required
                    maxLength={BLUEPRINT_LIMITS.REPORT_NUMBER_MAX}
                    value={reportNumber}
                    onChange={(e) => setReportNumber(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-red-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Tipo de acto
                  </label>
                  <select
                    value={activityType}
                    onChange={(e) => setActivityType(e.target.value as AttendanceReportType)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-red-600"
                  >
                    {ATTENDANCE_REPORT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Estado</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as AttendanceReportStatus)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-red-600"
                  >
                    {ATTENDANCE_REPORT_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Título / Clave del servicio
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={BLUEPRINT_LIMITS.REPORT_TITLE_MAX}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Ej. Guardia de Fin de Semana / Clave 10-2"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-red-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Lugar</label>
                  <input
                    type="text"
                    maxLength={BLUEPRINT_LIMITS.REPORT_LOCATION_MAX}
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Cuartel / Sector"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-red-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Fecha</label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-red-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Hora inicio
                  </label>
                  <input
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-red-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Hora término
                  </label>
                  <input
                    type="time"
                    required
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-red-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Unidad / Carro
                  </label>
                  <input
                    type="text"
                    maxLength={BLUEPRINT_LIMITS.REPORT_UNIT_MAX}
                    value={unitCode}
                    onChange={(e) => setUnitCode(e.target.value)}
                    placeholder="B-6"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-red-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Oficial a Cargo
                  </label>
                  <input
                    type="text"
                    list="report-officers-list"
                    maxLength={BLUEPRINT_LIMITS.REPORT_PERSON_MAX}
                    value={officerInCharge}
                    onChange={(e) => setOfficerInCharge(e.target.value)}
                    placeholder="Ej. Capitán · FREDY WLADIMIR FLORES SANDOVAL"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-red-600"
                  />
                  <datalist id="report-officers-list">
                    {officersList.map((o) => (
                      <option key={o.volunteerId} value={formatOfficerLabel(o)} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Maquinista
                  </label>
                  <input
                    type="text"
                    list="report-drivers-list"
                    maxLength={BLUEPRINT_LIMITS.REPORT_PERSON_MAX}
                    value={driverName}
                    onChange={(e) => setDriverName(e.target.value)}
                    placeholder="Nombre del maquinista"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-red-600"
                  />
                  <datalist id="report-drivers-list">
                    {driversList.map((d) => (
                      <option key={d.volunteerId} value={d.fullName} />
                    ))}
                  </datalist>
                </div>
              </div>

              {/* Roll Call Table */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-slate-900">
                      Lista de asistencia ({draftStats.present}/{draftStats.obligated} obligados ·{' '}
                      {draftStats.rate !== null ? `${draftStats.rate}%` : '—'})
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {draftStats.absent} ausentes · {draftStats.excused} con permiso ·{' '}
                      {draftStats.exempt} exentos por salud
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => handleMarkAll('Presente')}
                      className="text-emerald-700 font-medium hover:underline cursor-pointer"
                    >
                      Todos presentes
                    </button>
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <button
                      type="button"
                      onClick={() => handleMarkAll('Ausente')}
                      className="text-slate-600 hover:text-slate-900 hover:underline cursor-pointer"
                    >
                      Todos ausentes
                    </button>
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setEntries(
                          buildAttendanceReportEntriesFromCompany(
                            volunteers,
                            absences,
                            date,
                            [],
                            'Presente',
                          ),
                        )
                      }
                      className="text-red-600 font-medium hover:underline cursor-pointer"
                    >
                      Cargar compañía completa
                    </button>
                  </div>
                </div>

                <div className="border border-slate-200 rounded-lg max-h-64 overflow-y-auto divide-y divide-slate-100">
                  {entries.map((entry) => (
                    <div
                      key={entry.volunteerId}
                      className="px-3.5 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs font-medium text-slate-900">
                          <span className="font-mono text-slate-500 tabular-nums shrink-0">
                            {entry.badgeNumber}
                          </span>
                          <span className="truncate">{entry.fullName}</span>
                        </div>
                        <p className="text-[11px] text-slate-500">{entry.roleLabel}</p>
                      </div>

                      <div className="inline-flex items-center gap-1 bg-slate-100 p-0.5 rounded-md shrink-0">
                        {ATTENDANCE_REPORT_MARKS.map((mark) => {
                          const active = entry.attendance === mark;
                          return (
                            <button
                              key={mark}
                              type="button"
                              onClick={() => handleEntryMarkChange(entry.volunteerId, mark)}
                              className={`px-2 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                                active
                                  ? mark === 'Presente'
                                    ? 'bg-emerald-600 text-white'
                                    : mark === 'Ausente'
                                      ? 'bg-red-600 text-white'
                                      : mark === 'Con permiso'
                                        ? 'bg-amber-600 text-white'
                                        : 'bg-sky-700 text-white'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              {mark === 'Con permiso' ? 'Permiso' : mark}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Observaciones y novedades del servicio
                </label>
                <textarea
                  rows={2}
                  maxLength={BLUEPRINT_LIMITS.REPORT_NOTES_MAX}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Novedades de material mayor, tiempos de respuesta o consignas..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-red-600 resize-none"
                />
              </div>

              {errorMsg && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
                  {errorMsg}
                </div>
              )}
            </form>

            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={(e) => void handleSubmit(e)}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-60 cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>
                  {saving ? 'Guardando...' : editing ? 'Guardar cambios' : 'Guardar parte'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
