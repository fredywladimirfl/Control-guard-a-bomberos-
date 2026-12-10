import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Volunteer, VolunteerStatus } from '../types/roster';
import { formatMonthLabel } from '../utils/rosterLogic';

export interface VolunteerComplianceRow {
  volunteer: Volunteer;
  day: number;
  night: number;
  weekend: number;
  total: number;
  yearTotal: number;
  yearHours: number;
  loadState: string;
  att: {
    total: number;
    present: number;
    absent: number;
    replacement: number;
    pending: number;
    evaluated: number;
    rate: number | null;
  };
}

export interface GuardDateCompliancePoint {
  dateStr: string;
  label: string;
  assigned: number;
  required: number;
  present: number;
  absent: number;
  replacement: number;
  pending: number;
}

interface VolunteerComplianceChartsProps {
  monthKey: string;
  selectedYear: string;
  rows: VolunteerComplianceRow[];
  datePoints: GuardDateCompliancePoint[];
  loading?: boolean;
  onNavigateTab: (tab: 'plan' | 'volunteers' | 'absences' | 'summary') => void;
}

type ChartMetricMode = 'attendance' | 'cap' | 'hours';
type RosterFilterMode = 'active' | 'assigned' | 'specialists' | 'all';

interface ChartVolunteerDatum {
  volunteerId: string;
  shortName: string;
  fullName: string;
  badgeNumber: string;
  roleLabel: string;
  status: VolunteerStatus;
  loadState: string;
  assigned: number;
  cap: number;
  withinCap: number;
  overload: number;
  remainingCap: number;
  capPct: number;
  present: number;
  replacement: number;
  pending: number;
  absent: number;
  attendanceRate: number | null;
  yearTotal: number;
  yearHours: number;
}

interface CustomTooltipPayloadItem {
  name?: string;
  value?: number;
  color?: string;
  payload?: ChartVolunteerDatum;
}

interface CustomDateTooltipPayloadItem {
  name?: string;
  value?: number;
  color?: string;
  payload?: GuardDateCompliancePoint;
}

function buildShortVolunteerName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 2) return fullName;
  // Use first name + primary surname (usually index 2 for 4-word names, index 1 for 3-word names)
  const surname = parts.length >= 4 ? parts[2] : parts[1];
  return `${parts[0]} ${surname}`;
}

function getRoleSummary(v: Volunteer): string {
  if (v.companyRole && v.companyRole !== 'Sin cargo' && v.companyRole !== 'Voluntario') {
    return v.canDriveTruck && v.companyRole !== 'Teniente de Máquina'
      ? `${v.companyRole} · Maquinista`
      : v.companyRole;
  }
  if (v.canDriveTruck) return 'Maquinista';
  return 'Bombero Voluntario';
}

const VolunteerBarTooltip: React.FC<{
  active?: boolean;
  payload?: CustomTooltipPayloadItem[];
  metricMode: ChartMetricMode;
}> = ({ active, payload, metricMode }) => {
  if (!active || !payload || payload.length === 0) return null;
  const datum = payload[0]?.payload;
  if (!datum) return null;

  return (
    <div className="bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 shadow-sm text-xs max-w-xs space-y-1.5">
      <div>
        <p className="font-semibold text-slate-900">{datum.fullName}</p>
        <p className="text-[11px] text-slate-500">
          Reg. {datum.badgeNumber} · {datum.roleLabel}
          {datum.status !== 'Activo' ? ` · ${datum.status}` : ''}
        </p>
      </div>

      <div className="border-t border-slate-100 pt-1.5 space-y-1 font-mono tabular-nums text-[11px]">
        {metricMode === 'attendance' && (
          <>
            <div className="flex items-center justify-between gap-4">
              <span className="text-emerald-700">Presentes</span>
              <span className="font-semibold text-slate-900">{datum.present}</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-sky-700">Con reemplazo</span>
              <span className="font-semibold text-slate-900">{datum.replacement}</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-slate-600">Pendientes</span>
              <span className="font-semibold text-slate-900">{datum.pending}</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-red-700">Ausentes</span>
              <span className="font-semibold text-slate-900">{datum.absent}</span>
            </div>
            <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-1">
              <span className="text-slate-600">Asistencia efectiva</span>
              <span className="font-semibold text-slate-900">
                {datum.attendanceRate !== null ? `${datum.attendanceRate}%` : 'Sin evaluar'}
              </span>
            </div>
          </>
        )}

        {metricMode === 'cap' && (
          <>
            <div className="flex items-center justify-between gap-4">
              <span className="text-slate-700">Turnos asignados</span>
              <span className="font-semibold text-slate-900">{datum.assigned}</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-slate-600">Tope mensual</span>
              <span className="font-semibold text-slate-900">{datum.cap}</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-slate-600">Cumplimiento de tope</span>
              <span className="font-semibold text-slate-900">{datum.capPct}%</span>
            </div>
            <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-1">
              <span className="text-slate-600">Estado de carga</span>
              <span className="font-semibold text-slate-900">{datum.loadState}</span>
            </div>
          </>
        )}

        {metricMode === 'hours' && (
          <>
            <div className="flex items-center justify-between gap-4">
              <span className="text-red-700">Horas acumuladas año</span>
              <span className="font-semibold text-slate-900">{datum.yearHours} h</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-slate-600">Total guardias año</span>
              <span className="font-semibold text-slate-900">{datum.yearTotal}</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-slate-600">Turnos este mes</span>
              <span className="font-semibold text-slate-900">{datum.assigned}</span>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

const GuardDateTooltip: React.FC<{
  active?: boolean;
  payload?: CustomDateTooltipPayloadItem[];
}> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;

  return (
    <div className="bg-white border border-slate-200 rounded-lg px-3 py-2 shadow-sm text-xs space-y-1">
      <p className="font-semibold text-slate-900 font-mono tabular-nums">{pt.dateStr}</p>
      <div className="space-y-0.5 font-mono tabular-nums text-[11px]">
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600">Dotación asignada</span>
          <span className="font-semibold text-slate-900">
            {pt.assigned} / {pt.required}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-emerald-700">Presentes</span>
          <span className="font-semibold text-slate-900">{pt.present}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600">Pendientes</span>
          <span className="font-semibold text-slate-900">{pt.pending}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-sky-700">Reemplazo</span>
          <span className="font-semibold text-slate-900">{pt.replacement}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-red-700">Ausentes</span>
          <span className="font-semibold text-slate-900">{pt.absent}</span>
        </div>
      </div>
    </div>
  );
};

const DistributionTooltip: React.FC<{
  active?: boolean;
  payload?: Array<{ name?: string; value?: number }>;
  total: number;
}> = ({ active, payload, total }) => {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0];
  const val = Number(item?.value ?? 0);
  const pct = total > 0 ? Math.round((val / total) * 100) : 0;

  return (
    <div className="bg-white border border-slate-200 rounded-lg px-3 py-2 shadow-sm text-xs space-y-0.5">
      <p className="font-semibold text-slate-900">{item?.name}</p>
      <p className="font-mono tabular-nums text-[11px] text-slate-600">
        {val} voluntarios ({pct}%)
      </p>
    </div>
  );
};

export const VolunteerComplianceCharts: React.FC<VolunteerComplianceChartsProps> = ({
  monthKey,
  selectedYear,
  rows,
  datePoints,
  loading = false,
  onNavigateTab,
}) => {
  const [metricMode, setMetricMode] = useState<ChartMetricMode>('cap');
  const [rosterFilter, setRosterFilter] = useState<RosterFilterMode>('active');

  const chartData = useMemo<ChartVolunteerDatum[]>(() => {
    const filtered = rows.filter((r) => {
      if (rosterFilter === 'active') return r.volunteer.status === 'Activo';
      if (rosterFilter === 'assigned') return r.total > 0;
      if (rosterFilter === 'specialists') {
        const isOfficer =
          r.volunteer.rank === 'Capitán' ||
          r.volunteer.rank === 'Teniente' ||
          r.volunteer.rank === 'Sargento' ||
          r.volunteer.companyRole === 'Capitán' ||
          r.volunteer.companyRole === 'Teniente 1°' ||
          r.volunteer.companyRole === 'Teniente de Máquina' ||
          r.volunteer.companyRole === 'Ayudante de Compañía' ||
          r.volunteer.companyRole === 'Director';
        return r.volunteer.status === 'Activo' && (isOfficer || r.volunteer.canDriveTruck);
      }
      return true;
    });

    const mapped = filtered.map((r) => {
      const cap = Math.max(1, r.volunteer.maxShiftsPerMonth);
      const assigned = r.total;
      const withinCap = Math.min(assigned, cap);
      const overload = Math.max(0, assigned - cap);
      const remainingCap = Math.max(0, cap - assigned);
      const capPct = Math.round((assigned / cap) * 100);

      return {
        volunteerId: r.volunteer.volunteerId,
        shortName: buildShortVolunteerName(r.volunteer.fullName),
        fullName: r.volunteer.fullName,
        badgeNumber: r.volunteer.badgeNumber,
        roleLabel: getRoleSummary(r.volunteer),
        status: r.volunteer.status,
        loadState: r.loadState,
        assigned,
        cap,
        withinCap,
        overload,
        remainingCap,
        capPct,
        present: r.att.present,
        replacement: r.att.replacement,
        pending: r.att.pending,
        absent: r.att.absent,
        attendanceRate: r.att.rate,
        yearTotal: r.yearTotal,
        yearHours: Math.round(r.yearHours * 10) / 10,
      };
    });

    if (metricMode === 'hours') {
      return [...mapped].sort(
        (a, b) => b.yearHours - a.yearHours || b.assigned - a.assigned || a.fullName.localeCompare(b.fullName),
      );
    }
    if (metricMode === 'attendance') {
      return [...mapped].sort(
        (a, b) =>
          b.present - a.present ||
          b.assigned - a.assigned ||
          a.fullName.localeCompare(b.fullName),
      );
    }
    return [...mapped].sort(
      (a, b) => b.assigned - a.assigned || b.capPct - a.capPct || a.fullName.localeCompare(b.fullName),
    );
  }, [rows, rosterFilter, metricMode]);

  const distributionData = useMemo(() => {
    const activeRows = rows.filter((r) => r.volunteer.status === 'Activo');
    const exemptOrLeave = rows.filter((r) => r.volunteer.status !== 'Activo').length;

    let enMeta = 0;
    let disponible = 0;
    let sobrecarga = 0;
    let sinTurnos = 0;

    for (const r of activeRows) {
      if (r.total === 0) {
        sinTurnos += 1;
      } else if (r.loadState === 'Sobrecarga') {
        sobrecarga += 1;
      } else if (r.loadState === 'En meta') {
        enMeta += 1;
      } else {
        disponible += 1;
      }
    }

    const segments = [
      {
        key: 'En meta',
        name: 'En meta (≥75% tope)',
        value: enMeta,
        color: '#16A34A',
        swatchClass: 'bg-emerald-600',
      },
      {
        key: 'Disponible',
        name: 'Con cupo disponible',
        value: disponible,
        color: '#0F172A',
        swatchClass: 'bg-slate-900',
      },
      {
        key: 'Sobrecarga',
        name: 'Sobre el tope mensual',
        value: sobrecarga,
        color: '#DC2626',
        swatchClass: 'bg-red-600',
      },
      {
        key: 'Sin turnos',
        name: 'Sin turnos este mes',
        value: sinTurnos,
        color: '#CBD5E1',
        swatchClass: 'bg-slate-300',
      },
      {
        key: 'Exento / Licencia',
        name: 'Exentos / Licencia',
        value: exemptOrLeave,
        color: '#0284C7',
        swatchClass: 'bg-sky-600',
      },
    ];

    const nonZero = segments.filter((s) => s.value > 0);
    const total = rows.length;
    return { segments, nonZero, total };
  }, [rows]);

  const hasAnyShiftData = useMemo(() => rows.some((r) => r.total > 0 || r.yearTotal > 0), [rows]);

  if (loading) {
    return (
      <section className="space-y-3">
        <div className="h-6 w-72 bg-slate-200 rounded animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 h-80 bg-white border border-slate-200 rounded-xl p-6 animate-pulse" />
          <div className="h-80 bg-white border border-slate-200 rounded-xl p-6 animate-pulse" />
        </div>
      </section>
    );
  }

  if (rows.length === 0) {
    return (
      <section className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3">
        <h2 className="font-display text-lg font-semibold text-slate-900">
          Cumplimiento de turnos por voluntario
        </h2>
        <p className="text-xs text-slate-600 max-w-md mx-auto">
          Carga la nómina de voluntarios para visualizar los gráficos de cumplimiento, asistencia y
          horas acumuladas.
        </p>
        <button
          type="button"
          onClick={() => onNavigateTab('volunteers')}
          className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
        >
          Ir a dotación
        </button>
      </section>
    );
  }

  const barChartHeight = Math.max(300, chartData.length * 30 + 52);

  return (
    <section className="space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Cumplimiento de turnos por voluntario — {formatMonthLabel(monthKey)}
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Comparativa visual entre turnos asignados, tope mensual, registro de asistencia y horas
            acumuladas en {selectedYear}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
            role="group"
            aria-label="Métrica del gráfico"
          >
            {(
              [
                { id: 'cap', label: 'Turnos vs. tope' },
                { id: 'attendance', label: 'Asistencia real' },
                { id: 'hours', label: `Horas ${selectedYear}` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMetricMode(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  metricMode === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div
            className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
            role="group"
            aria-label="Filtro de voluntarios"
          >
            {(
              [
                { id: 'active', label: 'Activos' },
                { id: 'assigned', label: 'Con turnos' },
                { id: 'specialists', label: 'Mandos y Maq.' },
                { id: 'all', label: 'Todos' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRosterFilter(tab.id)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  rosterFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {!hasAnyShiftData ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm font-semibold text-slate-900">
              Aún no hay turnos planificados en {formatMonthLabel(monthKey)}
            </p>
            <p className="text-xs text-slate-600">
              Genera la distribución mensual en el Plan mensual para activar las barras de
              cumplimiento y cobertura por fecha.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('plan')}
            className="px-4 py-2 text-xs font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-center"
          >
            Ir al plan mensual
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
          {/* Primary Per-Volunteer Bar Chart */}
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  {metricMode === 'cap'
                    ? 'Carga mensual frente al tope por voluntario'
                    : metricMode === 'attendance'
                      ? 'Estado de asistencia por voluntario en el mes'
                      : `Horas acumuladas en guardias (${selectedYear})`}
                </h3>
                <p className="text-xs text-slate-500 tabular-nums">
                  Mostrando {chartData.length} de {rows.length} voluntarios
                </p>
              </div>

              {/* Clean square-swatch legend */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600">
                {metricMode === 'cap' && (
                  <>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-slate-900 inline-block" />
                      Asignados
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-red-600 inline-block" />
                      Sobre tope
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-slate-200 inline-block" />
                      Disponible hasta tope
                    </span>
                  </>
                )}
                {metricMode === 'attendance' && (
                  <>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 inline-block" />
                      Presentes
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-sky-600 inline-block" />
                      Reemplazos
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-slate-400 inline-block" />
                      Pendientes
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-red-600 inline-block" />
                      Ausentes
                    </span>
                  </>
                )}
                {metricMode === 'hours' && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-red-600 inline-block" />
                    Horas acumuladas ({selectedYear})
                  </span>
                )}
              </div>
            </div>

            {chartData.length === 0 ? (
              <div className="h-64 flex items-center justify-center text-xs text-slate-500">
                Ningún voluntario coincide con el filtro seleccionado.
              </div>
            ) : (
              <div className="w-full">
                <ResponsiveContainer width="100%" height={barChartHeight}>
                  <BarChart
                    data={chartData}
                    layout="vertical"
                    margin={{ top: 4, right: 20, left: 8, bottom: 4 }}
                    barCategoryGap="24%"
                  >
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E2E8F0" />
                    <XAxis
                      type="number"
                      allowDecimals={metricMode === 'hours'}
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={{ stroke: '#CBD5E1' }}
                      tickLine={false}
                      unit={metricMode === 'hours' ? ' h' : ''}
                    />
                    <YAxis
                      type="category"
                      dataKey="shortName"
                      width={136}
                      tick={{ fontSize: 11, fill: '#0F172A' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: '#F8FAFC' }}
                      content={<VolunteerBarTooltip metricMode={metricMode} />}
                    />

                    {metricMode === 'cap' && (
                      <>
                        <Bar
                          dataKey="withinCap"
                          name="Asignados"
                          stackId="cap"
                          fill="#0F172A"
                          radius={[0, 0, 0, 0]}
                        />
                        <Bar
                          dataKey="overload"
                          name="Sobre tope"
                          stackId="cap"
                          fill="#DC2626"
                          radius={[0, 0, 0, 0]}
                        />
                        <Bar
                          dataKey="remainingCap"
                          name="Disponible"
                          stackId="cap"
                          fill="#E2E8F0"
                          radius={[0, 3, 3, 0]}
                        />
                      </>
                    )}

                    {metricMode === 'attendance' && (
                      <>
                        <Bar dataKey="present" name="Presentes" stackId="att" fill="#16A34A" />
                        <Bar dataKey="replacement" name="Reemplazos" stackId="att" fill="#0284C7" />
                        <Bar dataKey="pending" name="Pendientes" stackId="att" fill="#94A3B8" />
                        <Bar
                          dataKey="absent"
                          name="Ausentes"
                          stackId="att"
                          fill="#DC2626"
                          radius={[0, 3, 3, 0]}
                        />
                      </>
                    )}

                    {metricMode === 'hours' && (
                      <Bar
                        dataKey="yearHours"
                        name={`Horas ${selectedYear}`}
                        fill="#DC2626"
                        radius={[0, 3, 3, 0]}
                      />
                    )}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Right Companion Donut: Company Compliance Distribution + Date Breakdown */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-5">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Distribución de cumplimiento
              </h3>
              <p className="text-xs text-slate-500">
                Estado de la dotación respecto a su meta mensual ({distributionData.total}{' '}
                voluntarios)
              </p>
            </div>

            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={distributionData.nonZero}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={78}
                    paddingAngle={2}
                    strokeWidth={0}
                  >
                    {distributionData.nonZero.map((entry) => (
                      <Cell key={entry.key} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip content={<DistributionTooltip total={distributionData.total} />} />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="divide-y divide-slate-100 border-t border-slate-100">
              {distributionData.segments.map((seg) => {
                const pct =
                  distributionData.total > 0
                    ? Math.round((seg.value / distributionData.total) * 100)
                    : 0;
                return (
                  <div
                    key={seg.key}
                    className="py-2 flex items-center justify-between gap-3 text-xs"
                  >
                    <span className="flex items-center gap-2 text-slate-700 min-w-0 truncate">
                      <span
                        className={`w-2.5 h-2.5 rounded-xs shrink-0 inline-block ${seg.swatchClass}`}
                      />
                      <span className="truncate">{seg.name}</span>
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900 shrink-0">
                      {seg.value} <span className="text-slate-400 font-normal">({pct}%)</span>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Guard-Date Coverage & Attendance Chart */}
      {datePoints.length > 0 && hasAnyShiftData && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Asistencia y cumplimiento por fecha de guardia
              </h3>
              <p className="text-xs text-slate-500">
                Efectivos presentes, pendientes, con reemplazo y ausentes en cada jornada del mes.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 inline-block" />
                Presentes
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-sky-600 inline-block" />
                Reemplazos
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-slate-400 inline-block" />
                Pendientes
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-red-600 inline-block" />
                Ausentes
              </span>
            </div>
          </div>

          <div className="w-full h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={datePoints} margin={{ top: 8, right: 12, left: -16, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#475569' }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip cursor={{ fill: '#F8FAFC' }} content={<GuardDateTooltip />} />
                <Bar dataKey="present" name="Presentes" stackId="date" fill="#16A34A" />
                <Bar dataKey="replacement" name="Reemplazos" stackId="date" fill="#0284C7" />
                <Bar dataKey="pending" name="Pendientes" stackId="date" fill="#94A3B8" />
                <Bar
                  dataKey="absent"
                  name="Ausentes"
                  stackId="date"
                  fill="#DC2626"
                  radius={[3, 3, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </section>
  );
};
