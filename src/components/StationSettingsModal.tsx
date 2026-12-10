import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { BLUEPRINT_LIMITS, GuardDaysMode, StationConfig } from '../types/roster';

interface StationSettingsModalProps {
  isOpen: boolean;
  station: StationConfig;
  onClose: () => void;
  onSave: (
    updates: Pick<
      StationConfig,
      | 'name'
      | 'companyCode'
      | 'minStaffDay'
      | 'minStaffNight'
      | 'requireDriver'
      | 'requireOfficer'
      | 'guardDaysMode'
      | 'guardStartDate'
      | 'defaultStartTime'
      | 'defaultEndTime'
    >,
  ) => Promise<void>;
}

export const StationSettingsModal: React.FC<StationSettingsModalProps> = ({
  isOpen,
  station,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState(station.name);
  const [companyCode, setCompanyCode] = useState(station.companyCode);
  const [minStaffDay, setMinStaffDay] = useState(station.minStaffDay);
  const [minStaffNight, setMinStaffNight] = useState(station.minStaffNight);
  const [requireDriver, setRequireDriver] = useState(station.requireDriver);
  const [requireOfficer, setRequireOfficer] = useState(station.requireOfficer);
  const [guardDaysMode, setGuardDaysMode] = useState<GuardDaysMode>(
    station.guardDaysMode ?? 'sab_dom',
  );
  const [guardStartDate, setGuardStartDate] = useState(
    station.guardStartDate ?? '2027-01-09',
  );
  const [defaultStartTime, setDefaultStartTime] = useState(
    station.defaultStartTime ?? '19:00',
  );
  const [defaultEndTime, setDefaultEndTime] = useState(
    station.defaultEndTime ?? '22:00',
  );
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setName(station.name);
    setCompanyCode(station.companyCode);
    setMinStaffDay(station.minStaffDay);
    setMinStaffNight(station.minStaffNight);
    setRequireDriver(station.requireDriver);
    setRequireOfficer(station.requireOfficer);
    setGuardDaysMode(station.guardDaysMode ?? 'sab_dom');
    setGuardStartDate(station.guardStartDate ?? '2027-01-09');
    setDefaultStartTime(station.defaultStartTime ?? '19:00');
    setDefaultEndTime(station.defaultEndTime ?? '22:00');
    setErrorMsg(null);
  }, [isOpen, station]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    try {
      await onSave({
        name,
        companyCode,
        minStaffDay,
        minStaffNight,
        requireDriver,
        requireOfficer,
        guardDaysMode,
        guardStartDate,
        defaultStartTime,
        defaultEndTime,
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo actualizar la configuración.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="font-display text-lg font-semibold text-slate-900">
            Parámetros de guardia de la compañía
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nombre del cuartel o compañía
              </label>
              <input
                type="text"
                required
                maxLength={BLUEPRINT_LIMITS.STATION_NAME_MAX}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-red-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Código corto
              </label>
              <input
                type="text"
                required
                maxLength={BLUEPRINT_LIMITS.COMPANY_CODE_MAX}
                value={companyCode}
                onChange={(e) => setCompanyCode(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-red-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Días activos de guardia
              </label>
              <select
                value={guardDaysMode}
                onChange={(e) => setGuardDaysMode(e.target.value as GuardDaysMode)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-red-600"
              >
                <option value="sab_dom">Sábado y Domingo (19:00–22:00)</option>
                <option value="vie_dom">Viernes a Domingo (Diurno/Nocturno)</option>
                <option value="lun_dom">Todos los días (Lunes a Domingo)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Fecha de inicio oficial
              </label>
              <input
                type="date"
                value={guardStartDate}
                onChange={(e) => setGuardStartDate(e.target.value || '2027-01-09')}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-red-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Hora inicio base (Sáb–Dom)
              </label>
              <input
                type="time"
                value={defaultStartTime}
                onChange={(e) => setDefaultStartTime(e.target.value || '19:00')}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-red-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Hora término base (Sáb–Dom)
              </label>
              <input
                type="time"
                value={defaultEndTime}
                onChange={(e) => setDefaultEndTime(e.target.value || '22:00')}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-red-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Cupo mínimo guardia / diurna
              </label>
              <input
                type="number"
                min={1}
                max={BLUEPRINT_LIMITS.MIN_STAFF_MAX}
                value={minStaffDay}
                onChange={(e) =>
                  setMinStaffDay(Math.max(1, Math.min(20, Number(e.target.value) || 1)))
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-red-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Cupo mínimo nocturna
              </label>
              <input
                type="number"
                min={1}
                max={BLUEPRINT_LIMITS.MIN_STAFF_MAX}
                value={minStaffNight}
                onChange={(e) =>
                  setMinStaffNight(Math.max(1, Math.min(20, Number(e.target.value) || 1)))
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-red-600"
              />
            </div>
          </div>

          <div className="space-y-2.5 pt-2">
            <label className="flex items-center gap-2.5 text-sm text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={requireDriver}
                onChange={(e) => setRequireDriver(e.target.checked)}
                className="rounded border-slate-300 text-red-600 focus:ring-red-600"
              />
              <span>Exigir al menos un maquinista habilitado por turno</span>
            </label>

            <label className="flex items-center gap-2.5 text-sm text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={requireOfficer}
                onChange={(e) => setRequireOfficer(e.target.checked)}
                className="rounded border-slate-300 text-red-600 focus:ring-red-600"
              />
              <span>Exigir un oficial a cargo por turno</span>
            </label>
          </div>

          {errorMsg && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
              {errorMsg}
            </div>
          )}

          <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Guardando...' : 'Guardar parámetros'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
