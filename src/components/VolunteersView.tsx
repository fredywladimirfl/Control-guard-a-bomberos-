import React, { useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  AVAILABILITY_PREFERENCES,
  AvailabilityPreference,
  BLUEPRINT_LIMITS,
  COMPANY_ROLES,
  CompanyRole,
  GuardShift,
  RANKS,
  Rank,
  SPECIALTIES,
  Specialty,
  VOLUNTEER_STATUSES,
  Volunteer,
  VolunteerStatus,
} from '../types/roster';
import { OFFICIAL_ROSTER } from '../data/officialRoster';
import { VolunteerInput } from '../services/stationService';
import {
  computeVolunteerAttendance,
  formatRankAndSpecialty,
  formatRankDisplay,
  getMonthDates,
} from '../utils/rosterLogic';

interface VolunteersViewProps {
  monthKey: string;
  volunteers: Volunteer[];
  shifts: GuardShift[];
  loading: boolean;
  onCreateVolunteer: (input: VolunteerInput) => Promise<void>;
  onUpdateVolunteer: (volunteerId: string, input: VolunteerInput) => Promise<void>;
  onDeleteVolunteer: (volunteerId: string) => Promise<void>;
  onDeleteVolunteersBatch: (volunteerIds: string[]) => Promise<void>;
  onImportOfficialRoster: () => Promise<number>;
}

const EMPTY_FORM: VolunteerInput = {
  fullName: '',
  badgeNumber: '',
  run: '',
  rank: 'Bombero Voluntario',
  companyRole: 'Voluntario',
  specialty: 'General',
  canDriveTruck: false,
  availabilityPreference: 'Cualquiera',
  status: 'Activo',
  maxShiftsPerMonth: 6,
  phone: '',
};

type DriverFilter = 'Todos' | 'Solo maquinistas' | 'No maquinistas';
type LoadFilter = 'Todos' | 'Sin turnos' | 'Disponible' | 'En meta' | 'Sobrecarga';
type SortOption = 'name' | 'badge' | 'shifts_desc' | 'shifts_asc' | 'attendance_desc';
type RoleFilter = 'Todos' | 'Cargos 2027' | 'Oficiales' | CompanyRole;

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function normalizeRun(value: string): string {
  return value.replace(/[^0-9kK]/g, '').toLowerCase();
}

export const VolunteersView: React.FC<VolunteersViewProps> = ({
  monthKey,
  volunteers,
  shifts,
  loading,
  onCreateVolunteer,
  onUpdateVolunteer,
  onDeleteVolunteer,
  onDeleteVolunteersBatch,
  onImportOfficialRoster,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'Todos' | VolunteerStatus>('Todos');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('Todos');
  const [rankFilter, setRankFilter] = useState<'Todos' | Rank>('Todos');
  const [specialtyFilter, setSpecialtyFilter] = useState<'Todos' | Specialty>('Todos');
  const [preferenceFilter, setPreferenceFilter] = useState<'Todos' | AvailabilityPreference>('Todos');
  const [driverFilter, setDriverFilter] = useState<DriverFilter>('Todos');
  const [loadFilter, setLoadFilter] = useState<LoadFilter>('Todos');
  const [sortBy, setSortBy] = useState<SortOption>('name');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingVolunteer, setEditingVolunteer] = useState<Volunteer | null>(null);
  const [form, setForm] = useState<VolunteerInput>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const shiftsById = useMemo(() => {
    const map: Record<string, GuardShift> = {};
    for (const s of shifts) {
      map[s.shiftId] = s;
    }
    return map;
  }, [shifts]);

  const monthDates = useMemo(() => getMonthDates(monthKey), [monthKey]);

  const shiftCountByVolunteer = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const s of shifts) {
      if (s.monthKey !== monthKey) continue;
      for (const a of s.assignments) {
        counts[a.volunteerId] = (counts[a.volunteerId] ?? 0) + 1;
      }
    }
    return counts;
  }, [shifts, monthKey]);

  const missingOfficialCount = useMemo(() => {
    const existingBadges = new Set(volunteers.map((v) => v.badgeNumber.toUpperCase()));
    const existingIds = new Set(volunteers.map((v) => v.volunteerId));
    return OFFICIAL_ROSTER.filter(
      (entry) =>
        !existingBadges.has(entry.badgeNumber.toUpperCase()) && !existingIds.has(entry.id),
    ).length;
  }, [volunteers]);

  const attendanceByVolunteer = useMemo(() => {
    const map: Record<string, ReturnType<typeof computeVolunteerAttendance>> = {};
    for (const v of volunteers) {
      map[v.volunteerId] = computeVolunteerAttendance(v.volunteerId, monthDates, shiftsById);
    }
    return map;
  }, [volunteers, monthDates, shiftsById]);

  const activeAdvancedFilterCount = useMemo(() => {
    let count = 0;
    if (roleFilter !== 'Todos') count += 1;
    if (rankFilter !== 'Todos') count += 1;
    if (specialtyFilter !== 'Todos') count += 1;
    if (preferenceFilter !== 'Todos') count += 1;
    if (driverFilter !== 'Todos') count += 1;
    if (loadFilter !== 'Todos') count += 1;
    if (sortBy !== 'name') count += 1;
    return count;
  }, [
    roleFilter,
    rankFilter,
    specialtyFilter,
    preferenceFilter,
    driverFilter,
    loadFilter,
    sortBy,
  ]);

  const hasAnyActiveFilter =
    search.trim().length > 0 || statusFilter !== 'Todos' || activeAdvancedFilterCount > 0;

  const resetAllFilters = () => {
    setSearch('');
    setStatusFilter('Todos');
    setRoleFilter('Todos');
    setRankFilter('Todos');
    setSpecialtyFilter('Todos');
    setPreferenceFilter('Todos');
    setDriverFilter('Todos');
    setLoadFilter('Todos');
    setSortBy('name');
  };

  const filteredVolunteers = useMemo(() => {
    const qText = normalizeText(search);
    const qRun = normalizeRun(search);

    return volunteers
      .filter((v) => {
        if (statusFilter !== 'Todos' && v.status !== statusFilter) return false;

        if (roleFilter === 'Cargos 2027') {
          if (!v.companyRole || v.companyRole === 'Sin cargo' || v.companyRole === 'Voluntario') {
            return false;
          }
        } else if (roleFilter === 'Oficiales') {
          const isOff =
            v.rank === 'Capitán' ||
            v.rank === 'Teniente' ||
            v.rank === 'Sargento' ||
            v.companyRole === 'Director' ||
            v.companyRole === 'Capitán' ||
            v.companyRole === 'Teniente 1°' ||
            v.companyRole === 'Teniente de Máquina' ||
            v.companyRole === 'Ayudante de Compañía';
          if (!isOff) return false;
        } else if (roleFilter !== 'Todos') {
          const effectiveRole = v.companyRole && v.companyRole !== 'Sin cargo' ? v.companyRole : 'Voluntario';
          if (effectiveRole !== roleFilter) return false;
        }

        if (rankFilter !== 'Todos') {
          const effectiveRank = v.rank === 'Bombero' ? 'Bombero Voluntario' : v.rank;
          if (effectiveRank !== rankFilter) return false;
        }

        if (specialtyFilter !== 'Todos' && v.specialty !== specialtyFilter) return false;
        if (preferenceFilter !== 'Todos' && v.availabilityPreference !== preferenceFilter) {
          return false;
        }

        if (driverFilter === 'Solo maquinistas' && !v.canDriveTruck) return false;
        if (driverFilter === 'No maquinistas' && v.canDriveTruck) return false;

        if (loadFilter !== 'Todos') {
          const count = shiftCountByVolunteer[v.volunteerId] ?? 0;
          const cap = Math.max(1, v.maxShiftsPerMonth);
          const ratio = count / cap;
          if (loadFilter === 'Sin turnos' && count !== 0) return false;
          if (loadFilter === 'Disponible' && (v.status !== 'Activo' || ratio >= 0.75)) return false;
          if (loadFilter === 'En meta' && (v.status !== 'Activo' || ratio < 0.75 || count > cap)) {
            return false;
          }
          if (loadFilter === 'Sobrecarga' && count <= cap) return false;
        }

        if (!qText && !qRun) return true;

        const nameMatch = normalizeText(v.fullName).includes(qText);
        const badgeMatch = normalizeText(v.badgeNumber).includes(qText);
        const roleMatch = normalizeText(v.companyRole ?? '').includes(qText);
        const rankMatch = normalizeText(formatRankDisplay(v.rank)).includes(qText);
        const specMatch = normalizeText(v.specialty).includes(qText);

        const rawRun = normalizeRun(v.run ?? '');
        const runTextMatch = normalizeText(v.run ?? '').includes(qText);
        const runDigitsMatch = qRun.length >= 2 && rawRun.includes(qRun);

        return (
          nameMatch ||
          badgeMatch ||
          roleMatch ||
          rankMatch ||
          specMatch ||
          runTextMatch ||
          runDigitsMatch
        );
      })
      .sort((a, b) => {
        if (sortBy === 'badge') {
          return a.badgeNumber.localeCompare(b.badgeNumber, undefined, { numeric: true });
        }
        if (sortBy === 'shifts_desc') {
          const diff =
            (shiftCountByVolunteer[b.volunteerId] ?? 0) -
            (shiftCountByVolunteer[a.volunteerId] ?? 0);
          return diff !== 0 ? diff : a.fullName.localeCompare(b.fullName);
        }
        if (sortBy === 'shifts_asc') {
          const diff =
            (shiftCountByVolunteer[a.volunteerId] ?? 0) -
            (shiftCountByVolunteer[b.volunteerId] ?? 0);
          return diff !== 0 ? diff : a.fullName.localeCompare(b.fullName);
        }
        if (sortBy === 'attendance_desc') {
          const rA = attendanceByVolunteer[a.volunteerId]?.rate ?? -1;
          const rB = attendanceByVolunteer[b.volunteerId]?.rate ?? -1;
          return rB !== rA ? rB - rA : a.fullName.localeCompare(b.fullName);
        }
        return a.fullName.localeCompare(b.fullName);
      });
  }, [
    volunteers,
    search,
    statusFilter,
    roleFilter,
    rankFilter,
    specialtyFilter,
    preferenceFilter,
    driverFilter,
    loadFilter,
    sortBy,
    shiftCountByVolunteer,
    attendanceByVolunteer,
  ]);

  const openCreateModal = () => {
    setEditingVolunteer(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (v: Volunteer) => {
    setEditingVolunteer(v);
    setForm({
      fullName: v.fullName,
      badgeNumber: v.badgeNumber,
      run: v.run ?? '',
      rank: v.rank === 'Bombero' ? 'Bombero Voluntario' : v.rank,
      companyRole: v.companyRole && v.companyRole !== 'Sin cargo' ? v.companyRole : 'Voluntario',
      specialty: v.specialty,
      canDriveTruck: v.canDriveTruck,
      availabilityPreference: v.availabilityPreference,
      status: v.status,
      maxShiftsPerMonth: v.maxShiftsPerMonth,
      phone: v.phone,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.fullName.trim().length < 2) {
      setFormError('Ingresa el nombre completo del voluntario (mínimo 2 caracteres).');
      return;
    }
    if (!form.badgeNumber.trim()) {
      setFormError('Ingresa un N° de Registro Nacional válido (ej. REG-235).');
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      if (editingVolunteer) {
        await onUpdateVolunteer(editingVolunteer.volunteerId, form);
      } else {
        await onCreateVolunteer(form);
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'No se pudo guardar el voluntario.');
    } finally {
      setSaving(false);
    }
  };

  const handleImport = async () => {
    setImporting(true);
    setImportNotice(null);
    try {
      const added = await onImportOfficialRoster();
      setImportNotice(
        added > 0
          ? `Se incorporaron ${added} voluntarios desde la nómina adjunta.`
          : 'Todos los voluntarios de la nómina ya están registrados.',
      );
    } finally {
      setImporting(false);
    }
  };

  const allFilteredSelected =
    filteredVolunteers.length > 0 &&
    filteredVolunteers.every((v) => selectedIds.has(v.volunteerId));

  const toggleSelectAll = () => {
    if (allFilteredSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredVolunteers.map((v) => v.volunteerId)));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleBulkDelete = async () => {
    if (selectedIds.size === 0) return;
    setBulkDeleting(true);
    try {
      await onDeleteVolunteersBatch(Array.from(selectedIds));
      setSelectedIds(new Set());
    } finally {
      setBulkDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Action & Filter Bar */}
      <div className="space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por nombre, RUN (ej. 13.795.721-3) o registro..."
                aria-label="Buscar voluntario por nombre, RUN o registro"
                className="w-full pl-9 pr-8 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-red-600"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Limpiar búsqueda"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(['Todos', ...VOLUNTEER_STATUSES] as const).map((st) => (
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
              onClick={() => setFiltersOpen((prev) => !prev)}
              aria-expanded={filtersOpen}
              className={`inline-flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filtersOpen || activeAdvancedFilterCount > 0
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>
                Filtros avanzados
                {activeAdvancedFilterCount > 0 ? ` (${activeAdvancedFilterCount})` : ''}
              </span>
            </button>
          </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {selectedIds.size > 0 && (
            <button
              type="button"
              onClick={handleBulkDelete}
              disabled={bulkDeleting}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>
                {bulkDeleting
                  ? 'Eliminando...'
                  : `Eliminar seleccionados (${selectedIds.size})`}
              </span>
            </button>
          )}

          {missingOfficialCount > 0 && (
            <button
              type="button"
              onClick={handleImport}
              disabled={importing}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-red-600" />
              <span>
                {importing
                  ? 'Importando nómina...'
                  : `Cargar nómina adjunta (${missingOfficialCount})`}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Nuevo voluntario</span>
          </button>
        </div>
      </div>

      {/* Collapsible Advanced Filters Panel */}
      {filtersOpen && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Cargo 2027
              </label>
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as RoleFilter)}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-red-600"
              >
                <option value="Todos">Todos los cargos</option>
                <option value="Cargos 2027">Solo cargos 2027</option>
                <option value="Oficiales">Solo oficiales</option>
                {COMPANY_ROLES.filter((cr) => cr !== 'Sin cargo').map((cr) => (
                  <option key={cr} value={cr}>
                    {cr}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Grado</label>
              <select
                value={rankFilter}
                onChange={(e) => setRankFilter(e.target.value as 'Todos' | Rank)}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-red-600"
              >
                <option value="Todos">Todos los grados</option>
                {RANKS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Especialidad
              </label>
              <select
                value={specialtyFilter}
                onChange={(e) => setSpecialtyFilter(e.target.value as 'Todos' | Specialty)}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-red-600"
              >
                <option value="Todos">Todas</option>
                {SPECIALTIES.map((sp) => (
                  <option key={sp} value={sp}>
                    {sp}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Maquinista
              </label>
              <select
                value={driverFilter}
                onChange={(e) => setDriverFilter(e.target.value as DriverFilter)}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-red-600"
              >
                <option value="Todos">Todos</option>
                <option value="Solo maquinistas">Solo maquinistas</option>
                <option value="No maquinistas">No maquinistas</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Preferencia horaria
              </label>
              <select
                value={preferenceFilter}
                onChange={(e) =>
                  setPreferenceFilter(e.target.value as 'Todos' | AvailabilityPreference)
                }
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-red-600"
              >
                <option value="Todos">Todas</option>
                {AVAILABILITY_PREFERENCES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Carga del mes
              </label>
              <select
                value={loadFilter}
                onChange={(e) => setLoadFilter(e.target.value as LoadFilter)}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-red-600"
              >
                <option value="Todos">Cualquier carga</option>
                <option value="Sin turnos">Sin turnos (0)</option>
                <option value="Disponible">Con cupo disponible</option>
                <option value="En meta">En meta (≥75% tope)</option>
                <option value="Sobrecarga">Sobre el tope</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Ordenar por
              </label>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-red-600"
              >
                <option value="name">Nombre (A–Z)</option>
                <option value="badge">N° Registro</option>
                <option value="shifts_desc">Más turnos en el mes</option>
                <option value="shifts_asc">Menos turnos en el mes</option>
                <option value="attendance_desc">Mayor % asistencia</option>
              </select>
            </div>
          </div>
        </div>
      )}

      {/* Results Count & Active Reset */}
      {!loading && volunteers.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <span className="tabular-nums">
            Mostrando <strong className="text-slate-900">{filteredVolunteers.length}</strong> de{' '}
            <strong className="text-slate-900">{volunteers.length}</strong> voluntarios
          </span>
          {hasAnyActiveFilter && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600 hover:text-red-700 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Limpiar filtros y búsqueda</span>
            </button>
          )}
        </div>
      )}
    </div>

      {importNotice && (
        <div className="px-4 py-3 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center justify-between gap-3 text-xs text-emerald-800">
          <span>{importNotice}</span>
          <button
            type="button"
            onClick={() => setImportNotice(null)}
            className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Content Area */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-11 bg-slate-100 rounded-lg animate-pulse" />
          ))}
        </div>
      ) : volunteers.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center max-w-2xl mx-auto space-y-5">
          <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center mx-auto">
            <Users className="w-6 h-6" />
          </div>
          <div className="space-y-2">
            <h3 className="font-display text-lg font-semibold text-slate-900">
              Registra la dotación de tu compañía
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Puedes incorporar directamente los 16 voluntarios de tu nómina oficial (Registro
              Nacional y RUN) o registrar un voluntario manualmente.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={handleImport}
              disabled={importing}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>
                {importing
                  ? 'Cargando nómina...'
                  : 'Cargar nómina adjunta (16 voluntarios)'}
              </span>
            </button>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>Agregar voluntario manual</span>
            </button>
          </div>
        </div>
      ) : filteredVolunteers.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <p className="text-sm text-slate-600">
            Ningún voluntario coincide con la búsqueda o los filtros aplicados.
          </p>
          {hasAnyActiveFilter && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restablecer filtros</span>
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 pl-4 pr-2 w-10">
                  <input
                    type="checkbox"
                    aria-label="Seleccionar todos"
                    checked={allFilteredSelected}
                    onChange={toggleSelectAll}
                    className="rounded border-slate-300 text-red-600 focus:ring-red-600 cursor-pointer"
                  />
                </th>
                <th className="py-3 px-4">N° Reg. Nac.</th>
                <th className="py-3 px-4">RUN</th>
                <th className="py-3 px-4">Nombre completo</th>
                <th className="py-3 px-4">Cargo 2027</th>
                <th className="py-3 px-4">Grado y especialidad</th>
                <th className="py-3 px-4">Estado</th>
                <th className="py-3 px-4 text-right">Turnos mes</th>
                <th className="py-3 px-4 text-right">Asistencia</th>
                <th className="py-3 px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {filteredVolunteers.map((v) => {
                const assignedCount = shiftCountByVolunteer[v.volunteerId] ?? 0;
                const att =
                  attendanceByVolunteer[v.volunteerId] ??
                  computeVolunteerAttendance(v.volunteerId, monthDates, shiftsById);
                const isSelected = selectedIds.has(v.volunteerId);
                const roleLabel =
                  v.companyRole &&
                  v.companyRole !== 'Sin cargo' &&
                  v.companyRole !== 'Voluntario'
                    ? v.companyRole
                    : null;
                return (
                  <tr
                    key={v.volunteerId}
                    className={`transition-colors ${isSelected ? 'bg-red-50/40' : 'hover:bg-slate-50'}`}
                  >
                    <td className="py-3 pl-4 pr-2 w-10">
                      <input
                        type="checkbox"
                        aria-label={`Seleccionar a ${v.fullName}`}
                        checked={isSelected}
                        onChange={() => toggleSelectOne(v.volunteerId)}
                        className="rounded border-slate-300 text-red-600 focus:ring-red-600 cursor-pointer"
                      />
                    </td>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums font-medium text-slate-800 whitespace-nowrap">
                      {v.badgeNumber}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
                      {v.run || '—'}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900 text-sm">{v.fullName}</div>
                      {v.phone && (
                        <div className="text-xs font-mono tabular-nums text-slate-500">
                          {v.phone}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs whitespace-nowrap">
                      {roleLabel ? (
                        <div>
                          <span className="font-semibold text-red-700 block">{roleLabel}</span>
                          {v.canDriveTruck && roleLabel !== 'Teniente de Máquina' && (
                            <span className="text-[11px] text-slate-600">
                              Cargo guardia: Maquinista
                            </span>
                          )}
                        </div>
                      ) : v.canDriveTruck ? (
                        <span className="font-medium text-slate-700">Maquinista</span>
                      ) : (
                        <span className="text-slate-600">Voluntario</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                      <span>{formatRankAndSpecialty(v.rank, v.specialty)}</span>
                    </td>
                    <td className="py-3 px-4 text-xs whitespace-nowrap">
                      <span
                        className={`font-medium block ${
                          v.status === 'Activo'
                            ? 'text-emerald-700'
                            : v.status === 'Licencia'
                              ? 'text-amber-700'
                              : v.status === 'Liberado por salud'
                                ? 'text-sky-700'
                                : 'text-slate-600'
                        }`}
                      >
                        {v.status}
                      </span>
                      {v.status === 'Liberado por salud' && (
                        <span className="text-[11px] text-slate-500">
                          Exento de emergencias
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-900 whitespace-nowrap">
                      {assignedCount} / {v.maxShiftsPerMonth}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                      {att.rate !== null ? (
                        <span
                          className={
                            att.rate >= 85
                              ? 'text-emerald-700 font-medium'
                              : att.rate >= 60
                                ? 'text-amber-700 font-medium'
                                : 'text-red-700 font-medium'
                          }
                        >
                          {att.rate}% ({att.present}/{att.evaluated})
                        </span>
                      ) : (
                        <span className="text-slate-400">Sin registro</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {confirmDeleteId === v.volunteerId ? (
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              await onDeleteVolunteer(v.volunteerId);
                              setConfirmDeleteId(null);
                            }}
                            className="text-xs font-medium text-red-600 hover:underline cursor-pointer"
                          >
                            Confirmar baja
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(v)}
                            aria-label={`Editar a ${v.fullName}`}
                            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(v.volunteerId)}
                            aria-label={`Eliminar a ${v.fullName}`}
                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-slate-900">
                {editingVolunteer ? 'Editar ficha de voluntario' : 'Registrar voluntario'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveForm} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nombre completo
                </label>
                <input
                  type="text"
                  required
                  maxLength={BLUEPRINT_LIMITS.VOLUNTEER_NAME_MAX}
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  placeholder="Ej. FREDY WLADIMIR FLORES SANDOVAL"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-red-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    N° Registro Nacional
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={BLUEPRINT_LIMITS.BADGE_MAX}
                    value={form.badgeNumber}
                    onChange={(e) => setForm({ ...form, badgeNumber: e.target.value.toUpperCase() })}
                    placeholder="REG-235"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-red-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">RUN</label>
                  <input
                    type="text"
                    maxLength={BLUEPRINT_LIMITS.RUN_MAX}
                    value={form.run ?? ''}
                    onChange={(e) => setForm({ ...form, run: e.target.value.toUpperCase() })}
                    placeholder="13.795.721-3"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-red-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Grado</label>
                  <select
                    value={form.rank}
                    onChange={(e) => setForm({ ...form, rank: e.target.value as Rank })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-red-600"
                  >
                    {RANKS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Cargo 2027
                  </label>
                  <select
                    value={
                      form.companyRole && form.companyRole !== 'Sin cargo'
                        ? form.companyRole
                        : 'Voluntario'
                    }
                    onChange={(e) =>
                      setForm({ ...form, companyRole: e.target.value as CompanyRole })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-red-600"
                  >
                    {COMPANY_ROLES.map((cr) => (
                      <option key={cr} value={cr}>
                        {cr}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Especialidad
                  </label>
                  <select
                    value={form.specialty}
                    onChange={(e) => setForm({ ...form, specialty: e.target.value as Specialty })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-red-600"
                  >
                    {SPECIALTIES.map((sp) => (
                      <option key={sp} value={sp}>
                        {sp}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Estado</label>
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm({ ...form, status: e.target.value as VolunteerStatus })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-red-600"
                  >
                    {VOLUNTEER_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                  {form.status === 'Liberado por salud' && (
                    <p className="mt-1 text-[11px] text-sky-700">
                      Queda exento de guardias y citaciones de emergencia.
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Preferencia
                  </label>
                  <select
                    value={form.availabilityPreference}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        availabilityPreference: e.target.value as AvailabilityPreference,
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-red-600"
                  >
                    {AVAILABILITY_PREFERENCES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Tope turnos / mes
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={BLUEPRINT_LIMITS.MAX_SHIFTS_MONTH}
                    value={form.maxShiftsPerMonth}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        maxShiftsPerMonth: Math.max(1, Math.min(31, Number(e.target.value) || 1)),
                      })
                    }
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-red-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Teléfono de contacto
                  </label>
                  <input
                    type="text"
                    maxLength={BLUEPRINT_LIMITS.PHONE_MAX}
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="+56 9 0000 0000"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-red-600"
                  />
                </div>

                <label className="flex items-center gap-2.5 pt-4 text-sm text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.canDriveTruck}
                    onChange={(e) => setForm({ ...form, canDriveTruck: e.target.checked })}
                    className="rounded border-slate-300 text-red-600 focus:ring-red-600"
                  />
                  <span>Maquinista habilitado</span>
                </label>
              </div>

              {formError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
                  {formError}
                </div>
              )}

              <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-200">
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
                  {saving ? 'Guardando...' : editingVolunteer ? 'Guardar cambios' : 'Registrar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
