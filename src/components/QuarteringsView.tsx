import React, { useMemo, useState } from 'react';
import {
  BellRing,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Pencil,
  Plus,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  QUARTERING_RESPONSE_STATUSES,
  QUARTERING_STATUSES,
  QUARTERING_TARGET_GROUPS,
  QUARTERING_TYPES,
  QuarteringEvent,
  QuarteringResponseStatus,
  QuarteringStatus,
  QuarteringTargetGroup,
  QuarteringType,
  StationConfig,
  Volunteer,
} from '../types/roster';
import { QuarteringInput } from '../services/stationService';
import {
  buildQuarteringAttendees,
  formatQuarteringDispatchText,
  formatReadableDateEs,
  getTodayDateStr,
} from '../utils/rosterLogic';

interface QuarteringsViewProps {
  station: StationConfig;
  volunteers: Volunteer[];
  quarterings: QuarteringEvent[];
  loading: boolean;
  onCreateQuartering: (input: QuarteringInput) => Promise<void>;
  onUpdateQuartering: (quarteringId: string, input: QuarteringInput) => Promise<void>;
  onDeleteQuartering: (quarteringId: string) => Promise<void>;
}

type QuarteringFilter = 'Todos' | 'Activos' | QuarteringType;

export const QuarteringsView: React.FC<QuarteringsViewProps> = ({
  station,
  volunteers,
  quarterings,
  loading,
  onCreateQuartering,
  onUpdateQuartering,
  onDeleteQuartering,
}) => {
  const today = getTodayDateStr();
  const [filter, setFilter] = useState<QuarteringFilter>('Todos');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<QuarteringEvent | null>(null);
  const [type, setType] = useState<QuarteringType>('Acuartelamiento Preventivo');
  const [status, setStatus] = useState<QuarteringStatus>('Activo');
  const [title, setTitle] = useState('');
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [startTime, setStartTime] = useState('18:00');
  const [targetGroup, setTargetGroup] = useState<QuarteringTargetGroup>(
    'Oficiales y Maquinistas',
  );
  const [requiredDrivers, setRequiredDrivers] = useState<number>(2);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const stats = useMemo(() => {
    const active = quarterings.filter((q) => q.status === 'Activo');
    const preventive = quarterings.filter((q) => q.type === 'Acuartelamiento Preventivo');
    const general = quarterings.filter((q) => q.type === 'Acuartelamiento General');

    let summoned = 0;
    let ready = 0;
    let driversReady = 0;
    for (const q of active) {
      for (const a of q.attendees) {
        summoned += 1;
        if (a.responseStatus === 'Confirmado' || a.responseStatus === 'En cuartel') {
          ready += 1;
          if (a.canDriveTruck) driversReady += 1;
        }
      }
    }

    return {
      activeCount: active.length,
      activeGeneralCount: active.filter((q) => q.type === 'Acuartelamiento General').length,
      preventiveTotal: preventive.length,
      generalTotal: general.length,
      summoned,
      ready,
      readyPct: summoned > 0 ? Math.round((ready / summoned) * 100) : null,
      driversReady,
    };
  }, [quarterings]);

  const sortedQuarterings = useMemo(() => {
    return [...quarterings]
      .filter((q) => {
        if (filter === 'Activos') return q.status === 'Activo';
        if (filter === 'Acuartelamiento Preventivo') {
          return q.type === 'Acuartelamiento Preventivo';
        }
        if (filter === 'Acuartelamiento General') {
          return q.type === 'Acuartelamiento General';
        }
        return true;
      })
      .sort((a, b) => {
        if (a.status === 'Activo' && b.status !== 'Activo') return -1;
        if (a.status !== 'Activo' && b.status === 'Activo') return 1;
        return b.startDate.localeCompare(a.startDate);
      });
  }, [quarterings, filter]);

  const previewAttendees = useMemo(
    () => buildQuarteringAttendees(volunteers, targetGroup, editing?.attendees ?? []),
    [volunteers, targetGroup, editing],
  );

  const openCreateModal = (initialType: QuarteringType) => {
    setEditing(null);
    setType(initialType);
    setStatus('Activo');
    setTitle(
      initialType === 'Acuartelamiento General'
        ? 'Acuartelamiento General de Compañía'
        : 'Acuartelamiento Preventivo por alerta meteorológica / forestal',
    );
    setStartDate(today);
    setEndDate(today);
    setStartTime('18:00');
    setTargetGroup(
      initialType === 'Acuartelamiento General'
        ? 'Toda la compañía'
        : 'Oficiales y Maquinistas',
    );
    setRequiredDrivers(initialType === 'Acuartelamiento General' ? 3 : 2);
    setNotes(
      initialType === 'Acuartelamiento General'
        ? 'Tenida de trabajo completa en cuartel. Máxima disponibilidad de dotación y material mayor.'
        : 'Oficiales y maquinistas atentos a citación inmediata en cuartel. Verificar nivel de carros y equipos.',
    );
    setErrorMsg(null);
    setModalOpen(true);
  };

  const openEditModal = (q: QuarteringEvent) => {
    setEditing(q);
    setType(q.type);
    setStatus(q.status);
    setTitle(q.title);
    setStartDate(q.startDate);
    setEndDate(q.endDate);
    setStartTime(q.startTime);
    setTargetGroup(q.targetGroup);
    setRequiredDrivers(q.requiredDrivers);
    setNotes(q.notes);
    setErrorMsg(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 2) {
      setErrorMsg('Ingresa el motivo o título del acuartelamiento.');
      return;
    }
    if (endDate < startDate) {
      setErrorMsg('La fecha de término no puede ser anterior a la de inicio.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      const payload: QuarteringInput = {
        type,
        status,
        title,
        startDate,
        endDate,
        startTime,
        targetGroup,
        requiredDrivers,
        notes,
        attendees: previewAttendees,
      };
      if (editing) {
        await onUpdateQuartering(editing.quarteringId, payload);
      } else {
        await onCreateQuartering(payload);
      }
      setModalOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al guardar el acuartelamiento.');
    } finally {
      setSaving(false);
    }
  };

  const handleAttendeeStatusChange = async (
    q: QuarteringEvent,
    volunteerId: string,
    responseStatus: QuarteringResponseStatus,
  ) => {
    setBusyId(q.quarteringId);
    try {
      const updatedAttendees = q.attendees.map((a) =>
        a.volunteerId === volunteerId ? { ...a, responseStatus } : a,
      );
      await onUpdateQuartering(q.quarteringId, {
        type: q.type,
        status: q.status,
        title: q.title,
        startDate: q.startDate,
        endDate: q.endDate,
        startTime: q.startTime,
        targetGroup: q.targetGroup,
        requiredDrivers: q.requiredDrivers,
        notes: q.notes,
        attendees: updatedAttendees,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkAllInStation = async (q: QuarteringEvent) => {
    setBusyId(q.quarteringId);
    try {
      const updatedAttendees = q.attendees.map((a) => ({
        ...a,
        responseStatus: 'En cuartel' as QuarteringResponseStatus,
      }));
      await onUpdateQuartering(q.quarteringId, {
        type: q.type,
        status: q.status,
        title: q.title,
        startDate: q.startDate,
        endDate: q.endDate,
        startTime: q.startTime,
        targetGroup: q.targetGroup,
        requiredDrivers: q.requiredDrivers,
        notes: q.notes,
        attendees: updatedAttendees,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleStatusChange = async (q: QuarteringEvent, nextStatus: QuarteringStatus) => {
    setBusyId(q.quarteringId);
    try {
      await onUpdateQuartering(q.quarteringId, {
        type: q.type,
        status: nextStatus,
        title: q.title,
        startDate: q.startDate,
        endDate: q.endDate,
        startTime: q.startTime,
        targetGroup: q.targetGroup,
        requiredDrivers: q.requiredDrivers,
        notes: q.notes,
        attendees: q.attendees,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleCopyDispatch = async (q: QuarteringEvent) => {
    const text = formatQuarteringDispatchText(q, station);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(q.quarteringId);
      setTimeout(() => {
        setCopiedId((prev) => (prev === q.quarteringId ? null : prev));
      }, 2500);
    } catch {
      // Clipboard fallback ignored if denied
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-4">
          <p className="text-xs text-slate-500">Estado operativo del cuartel</p>
          <p
            className={`mt-1 text-lg font-display font-semibold ${
              stats.activeGeneralCount > 0
                ? 'text-red-700'
                : stats.activeCount > 0
                  ? 'text-amber-700'
                  : 'text-slate-900'
            }`}
          >
            {stats.activeGeneralCount > 0
              ? 'Acuartelamiento General'
              : stats.activeCount > 0
                ? 'Acuartelamiento Preventivo'
                : 'Régimen normal'}
          </p>
          <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
            {stats.activeCount} acuartelamiento(s) vigente(s)
          </p>
        </div>

        <div className="p-4">
          <p className="text-xs text-slate-500">Acuartelamiento Preventivo</p>
          <p className="mt-1 text-2xl font-display font-semibold tabular-nums text-slate-900">
            {stats.preventiveTotal}
          </p>
          <p className="mt-0.5 text-xs text-slate-600">
            Alistamiento previo y refuerzo de mandos
          </p>
        </div>

        <div className="p-4">
          <p className="text-xs text-slate-500">Acuartelamiento General</p>
          <p className="mt-1 text-2xl font-display font-semibold tabular-nums text-slate-900">
            {stats.generalTotal}
          </p>
          <p className="mt-0.5 text-xs text-slate-600">
            Convocatoria total de la 6ª Compañía
          </p>
        </div>

        <div className="p-4">
          <p className="text-xs text-slate-500">Respuesta en cuartel (activos)</p>
          <p className="mt-1 text-2xl font-display font-semibold tabular-nums text-slate-900">
            {stats.readyPct !== null ? `${stats.readyPct}%` : '—'}
          </p>
          <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
            {stats.summoned > 0
              ? `${stats.ready}/${stats.summoned} listos · ${stats.driversReady} maquinistas`
              : 'Sin convocatorias activas'}
          </p>
        </div>
      </div>

      {/* Filter & Dual Action Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
          {(
            [
              { id: 'Todos', label: 'Todos' },
              { id: 'Activos', label: 'Vigentes' },
              { id: 'Acuartelamiento Preventivo', label: 'Preventivos' },
              { id: 'Acuartelamiento General', label: 'Generales' },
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
          <button
            type="button"
            onClick={() => openCreateModal('Acuartelamiento Preventivo')}
            disabled={volunteers.length === 0}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BellRing className="w-4 h-4 text-amber-600" />
            <span>Acuartelamiento preventivo</span>
          </button>

          <button
            type="button"
            onClick={() => openCreateModal('Acuartelamiento General')}
            disabled={volunteers.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShieldAlert className="w-4 h-4" />
            <span>Acuartelamiento general</span>
          </button>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-20 bg-slate-100 rounded-lg animate-pulse" />
          ))}
        </div>
      ) : sortedQuarterings.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center max-w-2xl mx-auto space-y-4">
          <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h3 className="font-display text-lg font-semibold text-slate-900">
              No hay acuartelamientos registrados
            </h3>
            <p className="text-sm text-slate-600">
              Convoca un <strong>Acuartelamiento Preventivo</strong> para alistamiento de oficiales y
              maquinistas, o un <strong>Acuartelamiento General</strong> para citar a toda la 6ª
              Compañía ante emergencias mayores o alertas forestales.
            </p>
          </div>
          {volunteers.length > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => openCreateModal('Acuartelamiento Preventivo')}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                <Plus className="w-4 h-4 text-amber-600" />
                <span>Convocar Preventivo</span>
              </button>
              <button
                type="button"
                onClick={() => openCreateModal('Acuartelamiento General')}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Convocar General</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {sortedQuarterings.map((q) => {
            const isExpanded =
              expandedIds[q.quarteringId] ?? q.status === 'Activo';
            const readyCount = q.attendees.filter(
              (a) => a.responseStatus === 'Confirmado' || a.responseStatus === 'En cuartel',
            ).length;
            const inStationCount = q.attendees.filter(
              (a) => a.responseStatus === 'En cuartel',
            ).length;
            const driversReady = q.attendees.filter(
              (a) =>
                a.canDriveTruck &&
                (a.responseStatus === 'Confirmado' || a.responseStatus === 'En cuartel'),
            ).length;
            const isCopied = copiedId === q.quarteringId;

            return (
              <section
                key={q.quarteringId}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden"
              >
                <div className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`font-semibold ${
                          q.type === 'Acuartelamiento General'
                            ? 'text-red-700'
                            : 'text-amber-700'
                        }`}
                      >
                        {q.type}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span
                        className={`font-medium ${
                          q.status === 'Activo'
                            ? 'text-emerald-700'
                            : q.status === 'Finalizado'
                              ? 'text-slate-600'
                              : 'text-red-600'
                        }`}
                      >
                        {q.status}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono tabular-nums text-slate-600">
                        {formatReadableDateEs(q.startDate)} · {q.startTime} hrs
                        {q.endDate !== q.startDate ? ` al ${q.endDate}` : ''}
                      </span>
                    </div>

                    <h3 className="font-display text-base font-semibold text-slate-900">
                      {q.title}
                    </h3>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                      <span>Alcance: {q.targetGroup}</span>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="tabular-nums">
                        {readyCount}/{q.attendees.length} confirmados ({inStationCount} en cuartel)
                      </span>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span
                        className={`tabular-nums ${
                          driversReady >= q.requiredDrivers ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        Maquinistas listos: {driversReady}/{q.requiredDrivers}
                      </span>
                    </div>

                    {q.notes && <p className="text-xs text-slate-600 pt-0.5">{q.notes}</p>}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleCopyDispatch(q)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      {isCopied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-700" />
                          <span className="text-emerald-700">Citación copiada</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copiar WhatsApp</span>
                        </>
                      )}
                    </button>

                    {q.status === 'Activo' ? (
                      <button
                        type="button"
                        disabled={busyId === q.quarteringId}
                        onClick={() => void handleStatusChange(q, 'Finalizado')}
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 disabled:opacity-60 cursor-pointer"
                      >
                        Finalizar
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busyId === q.quarteringId}
                        onClick={() => void handleStatusChange(q, 'Activo')}
                        className="px-3 py-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 rounded-lg hover:bg-emerald-100 disabled:opacity-60 cursor-pointer"
                      >
                        Reactivar
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => openEditModal(q)}
                      aria-label={`Editar ${q.title}`}
                      className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => void onDeleteQuartering(q.quarteringId)}
                      aria-label={`Eliminar ${q.title}`}
                      className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedIds((prev) => ({
                          ...prev,
                          [q.quarteringId]: !isExpanded,
                        }))
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                    >
                      <span>Lista ({q.attendees.length})</span>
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
                    <div className="px-5 py-2.5 border-b border-slate-200 flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">
                        Control de asistencia al acuartelamiento
                      </span>
                      {q.attendees.length > 0 && (
                        <button
                          type="button"
                          disabled={busyId === q.quarteringId}
                          onClick={() => void handleMarkAllInStation(q)}
                          className="font-medium text-emerald-700 hover:text-emerald-800 disabled:opacity-60 cursor-pointer"
                        >
                          Marcar todos en cuartel
                        </button>
                      )}
                    </div>

                    {q.attendees.length === 0 ? (
                      <p className="p-5 text-xs text-slate-500">
                        Sin voluntarios convocados para este alcance.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 bg-slate-50">
                              <th className="py-2 px-5">Reg.</th>
                              <th className="py-2 px-4">Bombero Voluntario</th>
                              <th className="py-2 px-4">Cargo / Función</th>
                              <th className="py-2 px-5 text-right">Estado respuesta</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 text-xs bg-white">
                            {q.attendees.map((a) => (
                              <tr key={a.volunteerId} className="hover:bg-slate-50">
                                <td className="py-2 px-5 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                                  {a.badgeNumber}
                                </td>
                                <td className="py-2 px-4 font-medium text-slate-900 whitespace-nowrap">
                                  {a.fullName}
                                </td>
                                <td className="py-2 px-4 text-slate-600 whitespace-nowrap">
                                  {a.roleLabel}
                                </td>
                                <td className="py-2 px-5 text-right whitespace-nowrap">
                                  <select
                                    value={a.responseStatus}
                                    disabled={busyId === q.quarteringId}
                                    onChange={(e) =>
                                      void handleAttendeeStatusChange(
                                        q,
                                        a.volunteerId,
                                        e.target.value as QuarteringResponseStatus,
                                      )
                                    }
                                    className="px-2.5 py-1 text-xs bg-white border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:border-red-600"
                                  >
                                    {QUARTERING_RESPONSE_STATUSES.map((rs) => (
                                      <option key={rs} value={rs}>
                                        {rs}
                                      </option>
                                    ))}
                                  </select>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-slate-900">
                {editing ? 'Editar acuartelamiento' : 'Convocar acuartelamiento'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Tipo de acuartelamiento
                  </label>
                  <select
                    value={type}
                    onChange={(e) => {
                      const nextType = e.target.value as QuarteringType;
                      setType(nextType);
                      if (!editing) {
                        setTargetGroup(
                          nextType === 'Acuartelamiento General'
                            ? 'Toda la compañía'
                            : 'Oficiales y Maquinistas',
                        );
                      }
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-red-600"
                  >
                    {QUARTERING_TYPES.map((t) => (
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
                    onChange={(e) => setStatus(e.target.value as QuarteringStatus)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-red-600"
                  >
                    {QUARTERING_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Motivo / Alerta operativa
                </label>
                <input
                  type="text"
                  required
                  maxLength={BLUEPRINT_LIMITS.QUARTERING_TITLE_MAX}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ej. Alerta Roja Forestal — Sector Menque"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-red-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Fecha inicio
                  </label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => {
                      setStartDate(e.target.value);
                      if (endDate < e.target.value) setEndDate(e.target.value);
                    }}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-red-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Fecha término
                  </label>
                  <input
                    type="date"
                    required
                    min={startDate}
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-red-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Hora citación
                  </label>
                  <input
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-red-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Alcance de citación
                  </label>
                  <select
                    value={targetGroup}
                    onChange={(e) => setTargetGroup(e.target.value as QuarteringTargetGroup)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-red-600"
                  >
                    {QUARTERING_TARGET_GROUPS.map((tg) => (
                      <option key={tg} value={tg}>
                        {tg}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Mínimo maquinistas
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    value={requiredDrivers}
                    onChange={(e) =>
                      setRequiredDrivers(Math.max(0, Math.min(10, Number(e.target.value) || 0)))
                    }
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-red-600"
                  />
                </div>
              </div>

              <div className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-600">
                Se convocará a <strong className="text-slate-900">{previewAttendees.length}</strong>{' '}
                integrantes activos (
                <strong className="text-slate-900">
                  {previewAttendees.filter((a) => a.canDriveTruck).length}
                </strong>{' '}
                maquinistas habilitados).
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Consignas e instrucciones
                </label>
                <textarea
                  rows={2}
                  maxLength={BLUEPRINT_LIMITS.QUARTERING_NOTES_MAX}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Tenida, unidades asignadas, punto de reunión..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-red-600 resize-none"
                />
              </div>

              {errorMsg && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
                  {errorMsg}
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Guardando...' : editing ? 'Guardar cambios' : 'Convocar acuartelamiento'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
