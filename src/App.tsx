/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import { collection, doc, limit, onSnapshot, query, where } from 'firebase/firestore';
import {
  BarChart3,
  CalendarDays,
  CalendarOff,
  FileText,
  LogOut,
  Menu,
  Settings,
  Shield,
  ShieldAlert,
  Users,
  X,
} from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  Absence,
  AbsenceReason,
  AbsenceStatus,
  AttendanceReport,
  GuardDaysMode,
  GuardShift,
  QuarteringEvent,
  ShiftAssignment,
  ShiftType,
  StationConfig,
  Volunteer,
} from './types/roster';
import {
  formatMonthLabel,
  generateBalancedMonthPlan,
  getInitialPlanningMonthKey,
  getTodayDateStr,
  shiftMonthKey,
} from './utils/rosterLogic';
import {
  AttendanceReportInput,
  batchSaveGeneratedShifts,
  cleanupLegacyNonSextaData,
  createAbsence,
  createAttendanceReport,
  createQuartering,
  createVolunteer,
  deleteAbsence,
  deleteAttendanceReport,
  deleteQuartering,
  deleteVolunteer,
  deleteVolunteersBatch,
  ensureStationProfile,
  importOfficialRoster,
  QuarteringInput,
  syncJan2027SabDomDistribution,
  syncOfficial2027Designations,
  syncShiftsWithOfficialDesignations,
  updateAbsenceStatus,
  updateAttendanceReport,
  updateQuartering,
  updateStationSettings,
  updateVolunteer,
  upsertGuardShift,
  VolunteerInput,
} from './services/stationService';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginScreen } from './components/LoginScreen';
import { MonthlyCalendarView } from './components/MonthlyCalendarView';
import { ShiftDrawer } from './components/ShiftDrawer';
import { VolunteersView } from './components/VolunteersView';
import { AbsencesView } from './components/AbsencesView';
import { WorkloadSummaryView } from './components/WorkloadSummaryView';
import { QuarteringsView } from './components/QuarteringsView';
import { AttendanceReportsView } from './components/AttendanceReportsView';
import { StationSettingsModal } from './components/StationSettingsModal';

type NavTab = 'plan' | 'reports' | 'quarterings' | 'volunteers' | 'absences' | 'summary';

function AppShell() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [station, setStation] = useState<StationConfig | null>(null);
  const [volunteers, setVolunteers] = useState<Volunteer[]>([]);
  const [shifts, setShifts] = useState<GuardShift[]>([]);
  const [absences, setAbsences] = useState<Absence[]>([]);
  const [quarterings, setQuarterings] = useState<QuarteringEvent[]>([]);
  const [attendanceReports, setAttendanceReports] = useState<AttendanceReport[]>([]);
  const [dataLoading, setDataLoading] = useState(true);

  const [activeTab, setActiveTab] = useState<NavTab>('plan');
  const [monthKey, setMonthKey] = useState<string>(() => getInitialPlanningMonthKey());
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [drawerState, setDrawerState] = useState<{
    isOpen: boolean;
    dateStr: string;
    shiftType: ShiftType;
  }>({
    isOpen: false,
    dateStr: getTodayDateStr(),
    shiftType: 'diurno',
  });

  // Auth Readiness Gate
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setStation(null);
        setVolunteers([]);
        setShifts([]);
        setAbsences([]);
        setQuarterings([]);
        setAttendanceReports([]);
        setDataLoading(false);
      }
    });
    return unsub;
  }, []);

  // Ensure Station Profile & Subscribe to Station Config
  const uid = user?.uid ?? null;
  useEffect(() => {
    if (!authReady || !uid || !user) return;
    let active = true;
    setDataLoading(true);

    ensureStationProfile(user)
      .then((initialStation) => {
        if (active) {
          setStation(initialStation);
        }
      })
      .catch((err) => {
        console.error(err);
      });

    const stationRef = doc(db, 'stations', uid);
    const unsubStation = onSnapshot(
      stationRef,
      (snap) => {
        if (snap.exists()) {
          setStation(snap.data() as StationConfig);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `stations/${uid}`);
      },
    );

    return () => {
      active = false;
      unsubStation();
    };
  }, [authReady, uid, user]);

  // Subscribe to Volunteers, Shifts, Absences strictly after Station is ready
  const stationId = station?.stationId ?? null;
  useEffect(() => {
    if (!authReady || !uid || !stationId) return;

    const volunteersPath = `stations/${stationId}/volunteers`;
    const shiftsPath = `stations/${stationId}/shifts`;
    const absencesPath = `stations/${stationId}/absences`;
    const quarteringsPath = `stations/${stationId}/quarterings`;
    const reportsPath = `stations/${stationId}/attendanceReports`;

    const volQuery = query(
      collection(db, 'stations', stationId, 'volunteers'),
      where('captainUid', '==', uid),
      limit(150),
    );
    const shiftQuery = query(
      collection(db, 'stations', stationId, 'shifts'),
      where('captainUid', '==', uid),
      limit(650),
    );
    const absQuery = query(
      collection(db, 'stations', stationId, 'absences'),
      where('captainUid', '==', uid),
      limit(200),
    );
    const qtrQuery = query(
      collection(db, 'stations', stationId, 'quarterings'),
      where('captainUid', '==', uid),
      limit(100),
    );
    const reportsQuery = query(
      collection(db, 'stations', stationId, 'attendanceReports'),
      where('captainUid', '==', uid),
      limit(120),
    );

    let loadedParts = 0;
    const markLoaded = () => {
      loadedParts += 1;
      if (loadedParts >= 5) setDataLoading(false);
    };

    const unsubVol = onSnapshot(
      volQuery,
      (snap) => {
        setVolunteers(snap.docs.map((d) => d.data() as Volunteer));
        markLoaded();
      },
      (error) => handleFirestoreError(error, OperationType.LIST, volunteersPath),
    );

    const unsubShift = onSnapshot(
      shiftQuery,
      (snap) => {
        setShifts(snap.docs.map((d) => d.data() as GuardShift));
        markLoaded();
      },
      (error) => handleFirestoreError(error, OperationType.LIST, shiftsPath),
    );

    const unsubAbs = onSnapshot(
      absQuery,
      (snap) => {
        setAbsences(snap.docs.map((d) => d.data() as Absence));
        markLoaded();
      },
      (error) => handleFirestoreError(error, OperationType.LIST, absencesPath),
    );

    const unsubQtr = onSnapshot(
      qtrQuery,
      (snap) => {
        setQuarterings(snap.docs.map((d) => d.data() as QuarteringEvent));
        markLoaded();
      },
      (error) => handleFirestoreError(error, OperationType.LIST, quarteringsPath),
    );

    const unsubReports = onSnapshot(
      reportsQuery,
      (snap) => {
        setAttendanceReports(snap.docs.map((d) => d.data() as AttendanceReport));
        markLoaded();
      },
      (error) => handleFirestoreError(error, OperationType.LIST, reportsPath),
    );

    return () => {
      unsubVol();
      unsubShift();
      unsubAbs();
      unsubQtr();
      unsubReports();
    };
  }, [authReady, uid, stationId]);

  const shiftsById = useMemo(() => {
    const map: Record<string, GuardShift> = {};
    for (const s of shifts) {
      map[s.shiftId] = s;
    }
    return map;
  }, [shifts]);

  const existingShiftIds = useMemo(() => new Set(Object.keys(shiftsById)), [shiftsById]);

  const legacyCleanedRef = useRef(false);
  useEffect(() => {
    if (legacyCleanedRef.current || dataLoading || !station) return;
    legacyCleanedRef.current = true;
    void cleanupLegacyNonSextaData(station, volunteers, absences, shifts);
  }, [dataLoading, station, volunteers, absences, shifts]);

  const designationsSyncedRef = useRef(false);
  const sabDomInitializedRef = useRef(false);
  const shiftsSyncedRef = useRef(false);
  useEffect(() => {
    if (dataLoading || !station || volunteers.length === 0) return;

    let cancelled = false;
    void (async () => {
      if (!designationsSyncedRef.current) {
        designationsSyncedRef.current = true;
        const updatedVols = await syncOfficial2027Designations(station.stationId, volunteers);
        if (updatedVols > 0 || cancelled) return;
      }

      if (!sabDomInitializedRef.current) {
        sabDomInitializedRef.current = true;
        const initialized = await syncJan2027SabDomDistribution(
          station,
          volunteers,
          shifts,
          absences,
        );
        if (initialized || cancelled) return;
      }

      if (!shiftsSyncedRef.current && shifts.length > 0) {
        shiftsSyncedRef.current = true;
        await syncShiftsWithOfficialDesignations(station.stationId, volunteers, shifts);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [dataLoading, station, volunteers, shifts, absences]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <p className="text-sm text-slate-600">Verificando sesión de oficial...</p>
      </div>
    );
  }

  if (!user) {
    return <LoginScreen />;
  }

  if (!station) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <p className="text-sm text-slate-600">Preparando libro de guardia del cuartel...</p>
      </div>
    );
  }

  const handleOpenShift = (dateStr: string, shiftType: ShiftType) => {
    setDrawerState({ isOpen: true, dateStr, shiftType });
  };

  const handleSaveShift = async (payload: {
    dateStr: string;
    shiftType: ShiftType;
    startTime: string;
    endTime: string;
    requiredStaff: number;
    assignments: ShiftAssignment[];
    notes: string;
    existsInDb: boolean;
  }) => {
    await upsertGuardShift(
      station.stationId,
      user.uid,
      payload.dateStr,
      payload.shiftType,
      payload.requiredStaff,
      payload.assignments,
      payload.notes,
      payload.existsInDb,
      payload.startTime,
      payload.endTime,
    );
  };

  const handleAutoPlan = async (
    preserveExisting: boolean,
    daysMode: GuardDaysMode,
    monthsCount: 1 | 3,
    officerScope: 'two_officers' | 'all_officers' = 'two_officers',
  ) => {
    const workingMap: Record<string, GuardShift> = { ...shiftsById };
    const allGenerated: GuardShift[] = [];
    const targetMonthKeys: string[] = [];

    for (let offset = 0; offset < monthsCount; offset++) {
      const targetMonth = shiftMonthKey(monthKey, offset);
      targetMonthKeys.push(targetMonth);
      const generated = generateBalancedMonthPlan({
        monthKey: targetMonth,
        station,
        volunteers,
        existingShifts: workingMap,
        absences,
        preserveExisting,
        daysMode,
        startFromDate: daysMode === 'sab_dom' ? station.guardStartDate ?? '2027-01-09' : undefined,
        officerScope,
      });
      for (const s of generated) {
        workingMap[s.shiftId] = s;
      }
      allGenerated.push(...generated);
    }

    const deleteShiftIds =
      !preserveExisting && daysMode === 'sab_dom'
        ? shifts
            .filter(
              (s) =>
                targetMonthKeys.includes(s.monthKey) &&
                (s.shiftType !== 'guardia' ||
                  s.date < (station.guardStartDate ?? '2027-01-09')),
            )
            .map((s) => s.shiftId)
        : [];

    await batchSaveGeneratedShifts(
      station.stationId,
      user.uid,
      allGenerated,
      existingShiftIds,
      deleteShiftIds,
    );
  };

  const handleChangeGuardDaysMode = async (mode: GuardDaysMode) => {
    await updateStationSettings(station.stationId, {
      name: station.name,
      companyCode: station.companyCode,
      minStaffDay: station.minStaffDay,
      minStaffNight: station.minStaffNight,
      requireDriver: station.requireDriver,
      requireOfficer: station.requireOfficer,
      guardDaysMode: mode,
      guardStartDate: station.guardStartDate ?? '2027-01-09',
      defaultStartTime: station.defaultStartTime ?? '19:00',
      defaultEndTime: station.defaultEndTime ?? '22:00',
    });
  };

  const navItems: Array<{ id: NavTab; label: string; icon: React.ReactNode }> = [
    { id: 'plan', label: 'Plan mensual', icon: <CalendarDays className="w-4 h-4 shrink-0" /> },
    { id: 'reports', label: 'Parte de asistencia', icon: <FileText className="w-4 h-4 shrink-0" /> },
    {
      id: 'quarterings',
      label: 'Acuartelamientos',
      icon: <ShieldAlert className="w-4 h-4 shrink-0" />,
    },
    { id: 'volunteers', label: 'Dotación', icon: <Users className="w-4 h-4 shrink-0" /> },
    { id: 'absences', label: 'Permisos', icon: <CalendarOff className="w-4 h-4 shrink-0" /> },
    { id: 'summary', label: 'Asistencia y consejos', icon: <BarChart3 className="w-4 h-4 shrink-0" /> },
  ];

  const currentTabTitle = navItems.find((n) => n.id === activeTab)?.label ?? 'Plan mensual';

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 bg-slate-900 text-slate-100 border-r border-slate-800">
        <div className="px-5 py-5 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-red-600 text-white flex items-center justify-center shrink-0">
              <Shield className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="font-display text-sm font-semibold text-white truncate">
                {station.name}
              </p>
              <p className="font-mono text-xs text-slate-400 truncate">{station.companyCode}</p>
            </div>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-red-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-3">
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Settings className="w-4 h-4 shrink-0" />
            <span>Parámetros de guardia</span>
          </button>

          <div className="px-3 py-2 bg-slate-800/70 rounded-lg space-y-1">
            <p className="text-xs font-medium text-white truncate">
              {user.displayName || 'Capitán de Compañía'}
            </p>
            <p className="text-[11px] text-slate-400 truncate">{user.email}</p>
          </div>

          <button
            type="button"
            onClick={() => signOut(auth)}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Cerrar sesión</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer Nav */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex bg-slate-900/50">
          <div className="w-64 bg-slate-900 text-slate-100 h-full flex flex-col">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <span className="font-display text-sm font-semibold text-white truncate">
                {station.name}
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer ${
                    activeTab === item.id ? 'bg-red-600 text-white' : 'text-slate-300'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ))}
            </nav>
            <div className="p-4 border-t border-slate-800 space-y-2">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setSettingsOpen(true);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-slate-300 rounded-lg cursor-pointer"
              >
                <Settings className="w-4 h-4" />
                <span>Parámetros de guardia</span>
              </button>
              <button
                type="button"
                onClick={() => signOut(auth)}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-slate-400 rounded-lg cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Cerrar sesión</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 md:pl-64 flex flex-col min-w-0">
        <header className="bg-white border-b border-slate-200 px-6 py-3.5 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menú"
              className="md:hidden p-1.5 text-slate-600 hover:text-slate-900 rounded-md cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0 truncate">
              <span className="text-slate-500 hidden sm:inline truncate">
                {station.companyCode}
              </span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-display font-semibold text-slate-900 truncate">
                {currentTabTitle}
              </span>
              <span className="text-slate-300" aria-hidden="true">
                /
              </span>
              <span className="text-slate-600 whitespace-nowrap">{formatMonthLabel(monthKey)}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline text-xs text-slate-500 whitespace-nowrap">
              Cupo base: {station.minStaffDay} día · {station.minStaffNight} noche
            </span>
          </div>
        </header>

        <main className="flex-1 p-6 max-w-[1440px] w-full mx-auto">
          {activeTab === 'plan' && (
            <MonthlyCalendarView
              monthKey={monthKey}
              station={station}
              volunteers={volunteers}
              shiftsById={shiftsById}
              absences={absences}
              quarterings={quarterings}
              loading={dataLoading}
              onChangeMonth={(delta) => setMonthKey((prev) => shiftMonthKey(prev, delta))}
              onJumpToday={() => setMonthKey(getInitialPlanningMonthKey())}
              onSelectShift={handleOpenShift}
              onAutoPlan={handleAutoPlan}
              onChangeGuardDaysMode={handleChangeGuardDaysMode}
              onNavigateVolunteers={() => setActiveTab('volunteers')}
              onNavigateSummary={() => setActiveTab('summary')}
              onNavigateQuarterings={() => setActiveTab('quarterings')}
            />
          )}

          {activeTab === 'reports' && (
            <AttendanceReportsView
              monthKey={monthKey}
              station={station}
              volunteers={volunteers}
              shifts={shifts}
              absences={absences}
              quarterings={quarterings}
              reports={attendanceReports}
              loading={dataLoading}
              onCreateReport={async (input: AttendanceReportInput) => {
                await createAttendanceReport(station.stationId, user.uid, input);
              }}
              onUpdateReport={async (reportId: string, input: AttendanceReportInput) => {
                await updateAttendanceReport(station.stationId, reportId, input);
              }}
              onDeleteReport={async (reportId: string) => {
                await deleteAttendanceReport(station.stationId, reportId);
              }}
            />
          )}

          {activeTab === 'quarterings' && (
            <QuarteringsView
              station={station}
              volunteers={volunteers}
              quarterings={quarterings}
              loading={dataLoading}
              onCreateQuartering={async (input: QuarteringInput) => {
                await createQuartering(station.stationId, user.uid, input);
              }}
              onUpdateQuartering={async (quarteringId: string, input: QuarteringInput) => {
                await updateQuartering(station.stationId, quarteringId, input);
              }}
              onDeleteQuartering={async (quarteringId: string) => {
                await deleteQuartering(station.stationId, quarteringId);
              }}
            />
          )}

          {activeTab === 'volunteers' && (
            <VolunteersView
              monthKey={monthKey}
              volunteers={volunteers}
              shifts={shifts}
              loading={dataLoading}
              onCreateVolunteer={async (input: VolunteerInput) => {
                await createVolunteer(station.stationId, user.uid, input);
              }}
              onUpdateVolunteer={async (volunteerId: string, input: VolunteerInput) => {
                await updateVolunteer(station.stationId, volunteerId, input);
              }}
              onDeleteVolunteer={async (volunteerId: string) => {
                await deleteVolunteer(station.stationId, volunteerId);
              }}
              onDeleteVolunteersBatch={async (volunteerIds: string[]) => {
                await deleteVolunteersBatch(station.stationId, volunteerIds);
              }}
              onImportOfficialRoster={async () => {
                return importOfficialRoster(station.stationId, user.uid, volunteers);
              }}
            />
          )}

          {activeTab === 'absences' && (
            <AbsencesView
              volunteers={volunteers}
              absences={absences}
              loading={dataLoading}
              onCreateAbsence={async (input: {
                volunteerId: string;
                volunteerName: string;
                startDate: string;
                endDate: string;
                reason: AbsenceReason;
                notes: string;
                status: AbsenceStatus;
              }) => {
                await createAbsence(station.stationId, user.uid, input);
              }}
              onUpdateStatus={async (absenceId, status, notes) => {
                await updateAbsenceStatus(station.stationId, absenceId, status, notes);
              }}
              onDeleteAbsence={async (absenceId) => {
                await deleteAbsence(station.stationId, absenceId);
              }}
            />
          )}

          {activeTab === 'summary' && (
            <WorkloadSummaryView
              monthKey={monthKey}
              station={station}
              volunteers={volunteers}
              shiftsById={shiftsById}
              absences={absences}
              loading={dataLoading}
              onSelectShift={handleOpenShift}
              onAdjustVolunteerCap={async (vol, newCap) => {
                await updateVolunteer(station.stationId, vol.volunteerId, {
                  fullName: vol.fullName,
                  badgeNumber: vol.badgeNumber,
                  run: vol.run ?? '',
                  rank: vol.rank,
                  companyRole: vol.companyRole ?? 'Voluntario',
                  specialty: vol.specialty,
                  canDriveTruck: vol.canDriveTruck,
                  availabilityPreference: vol.availabilityPreference,
                  status: vol.status,
                  maxShiftsPerMonth: newCap,
                  phone: vol.phone,
                });
              }}
              onNavigateTab={(tab) => setActiveTab(tab)}
              onOpenSettings={() => setSettingsOpen(true)}
            />
          )}
        </main>
      </div>

      {/* Shift Inspector Drawer */}
      <ShiftDrawer
        isOpen={drawerState.isOpen}
        dateStr={drawerState.dateStr}
        shiftType={drawerState.shiftType}
        station={station}
        shiftsById={shiftsById}
        volunteers={volunteers}
        absences={absences}
        onClose={() => setDrawerState((prev) => ({ ...prev, isOpen: false }))}
        onSave={handleSaveShift}
      />

      {/* Station Settings Modal */}
      <StationSettingsModal
        isOpen={settingsOpen}
        station={station}
        onClose={() => setSettingsOpen(false)}
        onSave={async (updates) => {
          await updateStationSettings(station.stationId, updates);
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
