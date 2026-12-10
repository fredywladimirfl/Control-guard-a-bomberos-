import React, { useMemo, useState } from 'react';
import { CalendarOff, Check, Plus, Trash2, X } from 'lucide-react';
import {
  ABSENCE_REASONS,
  Absence,
  AbsenceReason,
  AbsenceStatus,
  BLUEPRINT_LIMITS,
  Volunteer,
} from '../types/roster';
import { getTodayDateStr } from '../utils/rosterLogic';

interface AbsencesViewProps {
  volunteers: Volunteer[];
  absences: Absence[];
  loading: boolean;
  onCreateAbsence: (input: {
    volunteerId: string;
    volunteerName: string;
    startDate: string;
    endDate: string;
    reason: AbsenceReason;
    notes: string;
    status: AbsenceStatus;
  }) => Promise<void>;
  onUpdateStatus: (absenceId: string, status: AbsenceStatus, notes: string) => Promise<void>;
  onDeleteAbsence: (absenceId: string) => Promise<void>;
}

export const AbsencesView: React.FC<AbsencesViewProps> = ({
  volunteers,
  absences,
  loading,
  onCreateAbsence,
  onUpdateStatus,
  onDeleteAbsence,
}) => {
  const today = getTodayDateStr();
  const [modalOpen, setModalOpen] = useState(false);
  const [volunteerId, setVolunteerId] = useState('');
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [reason, setReason] = useState<AbsenceReason>('Laboral');
  const [notes, setNotes] = useState('');
  const [status, setStatus] = useState<AbsenceStatus>('Aprobado');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'Todos' | AbsenceStatus>('Todos');

  const sortedAbsences = useMemo(() => {
    return [...absences]
      .filter((a) => statusFilter === 'Todos' || a.status === statusFilter)
      .sort((a, b) => b.startDate.localeCompare(a.startDate));
  }, [absences, statusFilter]);

  const openModal = () => {
    setVolunteerId(volunteers[0]?.volunteerId ?? '');
    setStartDate(today);
    setEndDate(today);
    setReason('Laboral');
    setNotes('');
    setStatus('Aprobado');
    setErrorMsg(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const vol = volunteers.find((v) => v.volunteerId === volunteerId);
    if (!vol) {
      setErrorMsg('Selecciona un voluntario válido.');
      return;
    }
    if (endDate < startDate) {
      setErrorMsg('La fecha de término debe ser igual o posterior a la de inicio.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      await onCreateAbsence({
        volunteerId: vol.volunteerId,
        volunteerName: vol.fullName,
        startDate,
        endDate,
        reason,
        notes,
        status,
      });
      setModalOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al registrar permiso.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
          {(['Todos', 'Aprobado', 'Pendiente', 'Rechazado'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                statusFilter === st
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={openModal}
          disabled={volunteers.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Registrar permiso o licencia</span>
        </button>
      </div>

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-12 bg-slate-100 rounded-lg animate-pulse" />
          ))}
        </div>
      ) : sortedAbsences.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3">
          <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center mx-auto">
            <CalendarOff className="w-5 h-5" />
          </div>
          <h3 className="font-display text-base font-semibold text-slate-900">
            No hay permisos registrados
          </h3>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Registra licencias médicas, compromisos laborales o comisiones para que el planificador
            mensual evite asignar guardias en esas fechas.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Voluntario</th>
                <th className="py-3 px-4">Desde / Hasta</th>
                <th className="py-3 px-4">Motivo</th>
                <th className="py-3 px-4">Detalle</th>
                <th className="py-3 px-4">Estado</th>
                <th className="py-3 px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {sortedAbsences.map((abs) => (
                <tr key={abs.absenceId} className="hover:bg-slate-50 transition-colors">
                  <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                    {abs.volunteerName}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
                    {abs.startDate} → {abs.endDate}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                    {abs.reason}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600 max-w-xs truncate">
                    {abs.notes || '—'}
                  </td>
                  <td className="py-3 px-4 text-xs whitespace-nowrap">
                    <span
                      className={`font-medium ${
                        abs.status === 'Aprobado'
                          ? 'text-emerald-700'
                          : abs.status === 'Pendiente'
                            ? 'text-amber-700'
                            : 'text-red-700'
                      }`}
                    >
                      {abs.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      {abs.status === 'Pendiente' && (
                        <>
                          <button
                            type="button"
                            onClick={() => onUpdateStatus(abs.absenceId, 'Aprobado', abs.notes)}
                            title="Aprobar permiso"
                            className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded-md cursor-pointer"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onUpdateStatus(abs.absenceId, 'Rechazado', abs.notes)}
                            title="Rechazar permiso"
                            className="p-1.5 text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteAbsence(abs.absenceId)}
                        title="Eliminar registro"
                        className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-slate-900">
                Registrar permiso o indisponibilidad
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
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Voluntario</label>
                <select
                  required
                  value={volunteerId}
                  onChange={(e) => setVolunteerId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-red-600"
                >
                  {volunteers.map((v) => (
                    <option key={v.volunteerId} value={v.volunteerId}>
                      {v.badgeNumber} — {v.fullName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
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
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Motivo</label>
                  <select
                    value={reason}
                    onChange={(e) => setReason(e.target.value as AbsenceReason)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-red-600"
                  >
                    {ABSENCE_REASONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Estado</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as AbsenceStatus)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-red-600"
                  >
                    <option value="Aprobado">Aprobado</option>
                    <option value="Pendiente">Pendiente</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Observaciones
                </label>
                <textarea
                  rows={2}
                  maxLength={BLUEPRINT_LIMITS.ABSENCE_NOTES_MAX}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Detalle breve del permiso..."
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
                  {saving ? 'Guardando...' : 'Guardar permiso'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
