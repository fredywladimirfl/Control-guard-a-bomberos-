import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  Absence,
  AbsenceReason,
  AbsenceStatus,
  AttendanceReport,
  AttendanceReportEntry,
  AttendanceReportStatus,
  AttendanceReportType,
  BLUEPRINT_LIMITS,
  BLUEPRINT_PATTERNS,
  GuardShift,
  QuarteringAttendee,
  QuarteringEvent,
  QuarteringStatus,
  QuarteringTargetGroup,
  QuarteringType,
  ShiftAssignment,
  ShiftType,
  StationConfig,
  Volunteer,
} from '../types/roster';
import { OFFICIAL_ROSTER } from '../data/officialRoster';
import {
  generateBalancedMonthPlan,
  isVolunteerOfficer,
  makeShiftId,
} from '../utils/rosterLogic';

function clampString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

function sanitizeBadge(value: string): string {
  const cleaned = value.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  return (cleaned || 'B-001').slice(0, BLUEPRINT_LIMITS.BADGE_MAX);
}

export async function ensureStationProfile(user: User): Promise<StationConfig> {
  const stationId = user.uid;
  const stationPath = `stations/${stationId}`;
  const ref = doc(db, 'stations', stationId);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as StationConfig;
    }

    const defaultStation: StationConfig = {
      stationId,
      captainUid: user.uid,
      name: '6ª Compañía de Bomberos',
      companyCode: '6A-CIA',
      minStaffDay: 4,
      minStaffNight: 4,
      requireDriver: true,
      requireOfficer: true,
      guardDaysMode: 'sab_dom',
      guardStartDate: '2027-01-09',
      defaultStartTime: '19:00',
      defaultEndTime: '22:00',
      seededDemo: false,
    };

    await setDoc(ref, {
      ...defaultStation,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return defaultStation;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, stationPath);
  }
}

export async function updateStationSettings(
  stationId: string,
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
): Promise<void> {
  const path = `stations/${stationId}`;
  const ref = doc(db, 'stations', stationId);

  const safeMode =
    updates.guardDaysMode === 'lun_dom'
      ? 'lun_dom'
      : updates.guardDaysMode === 'vie_dom'
        ? 'vie_dom'
        : 'sab_dom';

  const safePayload: Record<string, unknown> = {
    name: clampString(updates.name, BLUEPRINT_LIMITS.STATION_NAME_MAX) || 'Compañía de Bomberos',
    companyCode: clampString(updates.companyCode, BLUEPRINT_LIMITS.COMPANY_CODE_MAX) || 'CIA-01',
    minStaffDay: Math.max(1, Math.min(BLUEPRINT_LIMITS.MIN_STAFF_MAX, Math.round(updates.minStaffDay))),
    minStaffNight: Math.max(1, Math.min(BLUEPRINT_LIMITS.MIN_STAFF_MAX, Math.round(updates.minStaffNight))),
    requireDriver: Boolean(updates.requireDriver),
    requireOfficer: Boolean(updates.requireOfficer),
    guardDaysMode: safeMode,
    updatedAt: serverTimestamp(),
  };

  if (updates.guardStartDate && BLUEPRINT_PATTERNS.DATE.test(updates.guardStartDate)) {
    safePayload.guardStartDate = updates.guardStartDate;
  }
  if (updates.defaultStartTime && BLUEPRINT_PATTERNS.TIME.test(updates.defaultStartTime)) {
    safePayload.defaultStartTime = updates.defaultStartTime;
  }
  if (updates.defaultEndTime && BLUEPRINT_PATTERNS.TIME.test(updates.defaultEndTime)) {
    safePayload.defaultEndTime = updates.defaultEndTime;
  }

  try {
    await updateDoc(ref, safePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export type VolunteerInput = Omit<
  Volunteer,
  'volunteerId' | 'stationId' | 'captainUid' | 'createdAt' | 'updatedAt'
>;

export async function createVolunteer(
  stationId: string,
  captainUid: string,
  input: VolunteerInput,
): Promise<string> {
  const colRef = collection(db, 'stations', stationId, 'volunteers');
  const newDocRef = doc(colRef);
  const volunteerId = newDocRef.id;
  const path = `stations/${stationId}/volunteers/${volunteerId}`;

  const payload: Volunteer = {
    volunteerId,
    stationId,
    captainUid,
    fullName: clampString(input.fullName, BLUEPRINT_LIMITS.VOLUNTEER_NAME_MAX),
    badgeNumber: sanitizeBadge(input.badgeNumber),
    rank: input.rank,
    specialty: input.specialty,
    canDriveTruck: Boolean(input.canDriveTruck),
    availabilityPreference: input.availabilityPreference,
    status: input.status,
    maxShiftsPerMonth: Math.max(
      1,
      Math.min(BLUEPRINT_LIMITS.MAX_SHIFTS_MONTH, Math.round(input.maxShiftsPerMonth)),
    ),
    phone: clampString(input.phone, BLUEPRINT_LIMITS.PHONE_MAX),
    run: clampString(input.run ?? '', BLUEPRINT_LIMITS.RUN_MAX),
    companyRole: input.companyRole ?? 'Voluntario',
  };

  try {
    await setDoc(newDocRef, {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return volunteerId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateVolunteer(
  stationId: string,
  volunteerId: string,
  input: VolunteerInput,
): Promise<void> {
  const path = `stations/${stationId}/volunteers/${volunteerId}`;
  const ref = doc(db, 'stations', stationId, 'volunteers', volunteerId);

  const payload = {
    fullName: clampString(input.fullName, BLUEPRINT_LIMITS.VOLUNTEER_NAME_MAX),
    badgeNumber: sanitizeBadge(input.badgeNumber),
    rank: input.rank,
    specialty: input.specialty,
    canDriveTruck: Boolean(input.canDriveTruck),
    availabilityPreference: input.availabilityPreference,
    status: input.status,
    maxShiftsPerMonth: Math.max(
      1,
      Math.min(BLUEPRINT_LIMITS.MAX_SHIFTS_MONTH, Math.round(input.maxShiftsPerMonth)),
    ),
    phone: clampString(input.phone, BLUEPRINT_LIMITS.PHONE_MAX),
    run: clampString(input.run ?? '', BLUEPRINT_LIMITS.RUN_MAX),
    companyRole: input.companyRole ?? 'Voluntario',
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteVolunteer(stationId: string, volunteerId: string): Promise<void> {
  const path = `stations/${stationId}/volunteers/${volunteerId}`;
  try {
    await deleteDoc(doc(db, 'stations', stationId, 'volunteers', volunteerId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteVolunteersBatch(
  stationId: string,
  volunteerIds: string[],
): Promise<void> {
  if (volunteerIds.length === 0) return;
  const CHUNK_SIZE = 400;
  for (let i = 0; i < volunteerIds.length; i += CHUNK_SIZE) {
    const chunk = volunteerIds.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const id of chunk) {
      batch.delete(doc(db, 'stations', stationId, 'volunteers', id));
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `stations/${stationId}/volunteers`);
    }
  }
}

const LEGACY_DEMO_NAMES = new Set([
  'Teniente Rodrigo Salgado',
  'Sargento Valeria Mendoza',
  'Cabo Esteban Quiroga',
  'Bombero Camila Fuentes',
  'Bombero Matías Herrera',
  'Teniente Sofía Navarro',
  'Bombero Joaquín Paredes',
  'Cabo Daniela Ríos',
]);

export async function cleanupLegacyNonSextaData(
  station: StationConfig,
  volunteers: Volunteer[],
  absences: Absence[],
  shifts: GuardShift[],
): Promise<boolean> {
  const demoVolunteers = volunteers.filter(
    (v) => v.volunteerId.startsWith('vol_demo_') || LEGACY_DEMO_NAMES.has(v.fullName),
  );
  const demoAbsences = absences.filter(
    (a) => a.absenceId.startsWith('abs_demo_') || LEGACY_DEMO_NAMES.has(a.volunteerName),
  );
  const needsStationRename =
    station.name === '3ª Compañía — Bomba Central' && station.companyCode === '3A-CIA';

  const demoIds = new Set(demoVolunteers.map((v) => v.volunteerId));
  const affectedShifts = shifts.filter((s) =>
    s.assignments.some((a) => demoIds.has(a.volunteerId) || LEGACY_DEMO_NAMES.has(a.fullName)),
  );

  if (
    demoVolunteers.length === 0 &&
    demoAbsences.length === 0 &&
    affectedShifts.length === 0 &&
    !needsStationRename
  ) {
    return false;
  }

  const batch = writeBatch(db);
  for (const v of demoVolunteers) {
    batch.delete(doc(db, 'stations', station.stationId, 'volunteers', v.volunteerId));
  }
  for (const a of demoAbsences) {
    batch.delete(doc(db, 'stations', station.stationId, 'absences', a.absenceId));
  }
  for (const s of affectedShifts) {
    const cleanedAssignments = s.assignments.filter(
      (a) => !demoIds.has(a.volunteerId) && !LEGACY_DEMO_NAMES.has(a.fullName),
    );
    batch.update(doc(db, 'stations', station.stationId, 'shifts', s.shiftId), {
      assignments: sanitizeAssignments(cleanedAssignments),
      updatedAt: serverTimestamp(),
    });
  }
  if (needsStationRename) {
    batch.update(doc(db, 'stations', station.stationId), {
      name: '6ª Compañía de Bomberos',
      companyCode: '6A-CIA',
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `stations/${station.stationId}`);
  }
}

function sanitizeAssignments(assignments: ShiftAssignment[]): ShiftAssignment[] {
  return assignments.slice(0, BLUEPRINT_LIMITS.ASSIGNMENTS_MAX).map((a) => ({
    volunteerId: a.volunteerId,
    fullName: clampString(a.fullName, BLUEPRINT_LIMITS.VOLUNTEER_NAME_MAX),
    badgeNumber: sanitizeBadge(a.badgeNumber),
    rank: a.rank,
    specialty: a.specialty,
    canDriveTruck: Boolean(a.canDriveTruck),
    confirmationStatus: a.confirmationStatus,
    roleInShift:
      (a.roleInShift as string) === 'Jefe de Guardia' ? 'Oficial a Cargo' : a.roleInShift,
    attendanceStatus: a.attendanceStatus ?? 'Pendiente',
  }));
}

export async function upsertGuardShift(
  stationId: string,
  captainUid: string,
  dateStr: string,
  shiftType: ShiftType,
  requiredStaff: number,
  assignments: ShiftAssignment[],
  notes: string,
  existsInDb: boolean,
  startTime?: string,
  endTime?: string,
): Promise<void> {
  const shiftId = makeShiftId(dateStr, shiftType);
  if (!BLUEPRINT_PATTERNS.SHIFT_ID.test(shiftId)) {
    throw new Error('Identificador de turno inválido');
  }
  const monthKey = dateStr.slice(0, 7);
  const path = `stations/${stationId}/shifts/${shiftId}`;
  const ref = doc(db, 'stations', stationId, 'shifts', shiftId);

  const safeAssignments = sanitizeAssignments(assignments);
  const safeRequired = Math.max(
    1,
    Math.min(BLUEPRINT_LIMITS.MIN_STAFF_MAX, Math.round(requiredStaff)),
  );
  const safeNotes = clampString(notes, BLUEPRINT_LIMITS.SHIFT_NOTES_MAX);
  const defaultStart =
    shiftType === 'guardia' ? '19:00' : shiftType === 'diurno' ? '08:00' : '20:00';
  const defaultEnd =
    shiftType === 'guardia' ? '22:00' : shiftType === 'diurno' ? '20:00' : '08:00';
  const safeStartTime =
    startTime && BLUEPRINT_PATTERNS.TIME.test(startTime) ? startTime : defaultStart;
  const safeEndTime = endTime && BLUEPRINT_PATTERNS.TIME.test(endTime) ? endTime : defaultEnd;

  try {
    if (existsInDb) {
      await updateDoc(ref, {
        requiredStaff: safeRequired,
        startTime: safeStartTime,
        endTime: safeEndTime,
        assignments: safeAssignments,
        notes: safeNotes,
        updatedAt: serverTimestamp(),
      });
    } else {
      const payload: GuardShift = {
        shiftId,
        stationId,
        captainUid,
        date: dateStr,
        monthKey,
        shiftType,
        startTime: safeStartTime,
        endTime: safeEndTime,
        requiredStaff: safeRequired,
        assignments: safeAssignments,
        notes: safeNotes,
      };
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, existsInDb ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function batchSaveGeneratedShifts(
  stationId: string,
  captainUid: string,
  shiftsToSave: GuardShift[],
  existingShiftIds: Set<string>,
  deleteShiftIds: string[] = [],
): Promise<void> {
  const ops: Array<
    | { kind: 'upsert'; shift: GuardShift }
    | { kind: 'delete'; shiftId: string }
  > = [
    ...deleteShiftIds.map((shiftId) => ({ kind: 'delete' as const, shiftId })),
    ...shiftsToSave.map((shift) => ({ kind: 'upsert' as const, shift })),
  ];

  const CHUNK_SIZE = 400;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const chunk = ops.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);

    for (const op of chunk) {
      if (op.kind === 'delete') {
        batch.delete(doc(db, 'stations', stationId, 'shifts', op.shiftId));
        continue;
      }

      const shift = op.shift;
      const ref = doc(db, 'stations', stationId, 'shifts', shift.shiftId);
      const safeAssignments = sanitizeAssignments(shift.assignments);
      const safeRequired = Math.max(
        1,
        Math.min(BLUEPRINT_LIMITS.MIN_STAFF_MAX, Math.round(shift.requiredStaff)),
      );
      const safeNotes = clampString(shift.notes, BLUEPRINT_LIMITS.SHIFT_NOTES_MAX);
      const defaultStart =
        shift.shiftType === 'guardia'
          ? '19:00'
          : shift.shiftType === 'diurno'
            ? '08:00'
            : '20:00';
      const defaultEnd =
        shift.shiftType === 'guardia'
          ? '22:00'
          : shift.shiftType === 'diurno'
            ? '20:00'
            : '08:00';
      const safeStartTime =
        shift.startTime && BLUEPRINT_PATTERNS.TIME.test(shift.startTime)
          ? shift.startTime
          : defaultStart;
      const safeEndTime =
        shift.endTime && BLUEPRINT_PATTERNS.TIME.test(shift.endTime) ? shift.endTime : defaultEnd;

      if (existingShiftIds.has(shift.shiftId)) {
        batch.update(ref, {
          requiredStaff: safeRequired,
          startTime: safeStartTime,
          endTime: safeEndTime,
          assignments: safeAssignments,
          notes: safeNotes,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(ref, {
          shiftId: shift.shiftId,
          stationId,
          captainUid,
          date: shift.date,
          monthKey: shift.monthKey,
          shiftType: shift.shiftType,
          startTime: safeStartTime,
          endTime: safeEndTime,
          requiredStaff: safeRequired,
          assignments: safeAssignments,
          notes: safeNotes,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `stations/${stationId}/shifts`);
    }
  }
}

export async function createAbsence(
  stationId: string,
  captainUid: string,
  input: {
    volunteerId: string;
    volunteerName: string;
    startDate: string;
    endDate: string;
    reason: AbsenceReason;
    notes: string;
    status: AbsenceStatus;
  },
): Promise<void> {
  const colRef = collection(db, 'stations', stationId, 'absences');
  const newDocRef = doc(colRef);
  const absenceId = newDocRef.id;
  const path = `stations/${stationId}/absences/${absenceId}`;

  const endDate = input.endDate >= input.startDate ? input.endDate : input.startDate;
  const payload: Absence = {
    absenceId,
    stationId,
    captainUid,
    volunteerId: input.volunteerId,
    volunteerName: clampString(input.volunteerName, BLUEPRINT_LIMITS.VOLUNTEER_NAME_MAX),
    startDate: input.startDate,
    endDate,
    monthKey: input.startDate.slice(0, 7),
    reason: input.reason,
    notes: clampString(input.notes, BLUEPRINT_LIMITS.ABSENCE_NOTES_MAX),
    status: input.status,
  };

  try {
    await setDoc(newDocRef, {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAbsenceStatus(
  stationId: string,
  absenceId: string,
  status: AbsenceStatus,
  notes: string,
): Promise<void> {
  const path = `stations/${stationId}/absences/${absenceId}`;
  try {
    await updateDoc(doc(db, 'stations', stationId, 'absences', absenceId), {
      status,
      notes: clampString(notes, BLUEPRINT_LIMITS.ABSENCE_NOTES_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAbsence(stationId: string, absenceId: string): Promise<void> {
  const path = `stations/${stationId}/absences/${absenceId}`;
  try {
    await deleteDoc(doc(db, 'stations', stationId, 'absences', absenceId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function importOfficialRoster(
  stationId: string,
  captainUid: string,
  existingVolunteers: Volunteer[],
): Promise<number> {
  const existingBadges = new Set(existingVolunteers.map((v) => v.badgeNumber.toUpperCase()));
  const existingIds = new Set(existingVolunteers.map((v) => v.volunteerId));

  const missingEntries = OFFICIAL_ROSTER.filter(
    (entry) =>
      !existingBadges.has(entry.badgeNumber.toUpperCase()) && !existingIds.has(entry.id),
  );

  if (missingEntries.length === 0) {
    return 0;
  }

  const batch = writeBatch(db);
  for (const item of missingEntries) {
    const ref = doc(db, 'stations', stationId, 'volunteers', item.id);
    batch.set(ref, {
      volunteerId: item.id,
      stationId,
      captainUid,
      fullName: clampString(item.fullName, BLUEPRINT_LIMITS.VOLUNTEER_NAME_MAX),
      badgeNumber: sanitizeBadge(item.badgeNumber),
      run: clampString(item.run, BLUEPRINT_LIMITS.RUN_MAX),
      rank: item.rank,
      companyRole: item.companyRole,
      specialty: item.specialty,
      canDriveTruck: item.canDriveTruck,
      availabilityPreference: item.availabilityPreference,
      status: item.status ?? 'Activo',
      maxShiftsPerMonth: item.maxShiftsPerMonth,
      phone: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  batch.update(doc(db, 'stations', stationId), {
    seededDemo: true,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return missingEntries.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `stations/${stationId}/volunteers`);
  }
}

export async function syncOfficial2027Designations(
  stationId: string,
  volunteers: Volunteer[],
): Promise<number> {
  if (volunteers.length === 0) return 0;

  const entryByBadge = new Map(
    OFFICIAL_ROSTER.map((entry) => [entry.badgeNumber.toUpperCase(), entry]),
  );
  const entryById = new Map(OFFICIAL_ROSTER.map((entry) => [entry.id, entry]));

  const syncMarkerKey = `sexta_voluntarios_sync_2027_v5_${stationId}`;
  const fullSyncDone =
    typeof window !== 'undefined' && window.localStorage.getItem(syncMarkerKey) === '1';

  const toUpdate: Array<{ volunteer: Volunteer; entry: (typeof OFFICIAL_ROSTER)[number] }> = [];
  for (const vol of volunteers) {
    const entry =
      entryById.get(vol.volunteerId) ?? entryByBadge.get(vol.badgeNumber.toUpperCase());
    if (!entry) continue;

    const needsRoleInit =
      vol.companyRole === undefined ||
      vol.companyRole === 'Sin cargo' ||
      vol.rank === 'Bombero';
    const needsFullNormalization =
      !fullSyncDone &&
      (vol.companyRole !== entry.companyRole ||
        vol.rank !== entry.rank ||
        vol.specialty !== entry.specialty ||
        vol.canDriveTruck !== entry.canDriveTruck ||
        vol.availabilityPreference !== entry.availabilityPreference ||
        (entry.status !== undefined && vol.status !== entry.status));

    if (needsRoleInit || needsFullNormalization) {
      toUpdate.push({ volunteer: vol, entry });
    }
  }

  if (toUpdate.length === 0) {
    if (typeof window !== 'undefined' && !fullSyncDone) {
      window.localStorage.setItem(syncMarkerKey, '1');
    }
    return 0;
  }

  const batch = writeBatch(db);
  for (const { volunteer, entry } of toUpdate) {
    const ref = doc(db, 'stations', stationId, 'volunteers', volunteer.volunteerId);
    batch.update(ref, {
      companyRole: entry.companyRole,
      rank: entry.rank,
      specialty: entry.specialty,
      canDriveTruck: entry.canDriveTruck,
      availabilityPreference: entry.availabilityPreference,
      ...(entry.status ? { status: entry.status } : {}),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(syncMarkerKey, '1');
    }
    return toUpdate.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `stations/${stationId}/volunteers`);
  }
}

export async function syncShiftsWithOfficialDesignations(
  stationId: string,
  volunteers: Volunteer[],
  shifts: GuardShift[],
): Promise<number> {
  if (volunteers.length === 0 || shifts.length === 0) return 0;

  const volunteerById = new Map(volunteers.map((v) => [v.volunteerId, v]));
  const changedShifts: Array<{ shiftId: string; assignments: ShiftAssignment[] }> = [];

  for (const shift of shifts) {
    if (shift.assignments.length === 0) continue;

    let changed = false;
    const updatedAssignments: ShiftAssignment[] = shift.assignments.map((a) => {
      const vol = volunteerById.get(a.volunteerId);
      if (!vol) return a;

      let nextRole =
        (a.roleInShift as string) === 'Jefe de Guardia' ? 'Oficial a Cargo' : a.roleInShift;
      if (nextRole === 'Oficial a Cargo' && !isVolunteerOfficer(vol)) {
        nextRole = 'Voluntario';
      } else if (nextRole === 'Maquinista' && !vol.canDriveTruck) {
        nextRole = 'Voluntario';
      }

      if (
        a.fullName !== vol.fullName ||
        a.badgeNumber !== vol.badgeNumber ||
        a.rank !== vol.rank ||
        a.specialty !== vol.specialty ||
        a.canDriveTruck !== vol.canDriveTruck ||
        a.roleInShift !== nextRole
      ) {
        changed = true;
      }

      return {
        ...a,
        fullName: vol.fullName,
        badgeNumber: vol.badgeNumber,
        rank: vol.rank,
        specialty: vol.specialty,
        canDriveTruck: vol.canDriveTruck,
        roleInShift: nextRole,
      };
    });

    const hasChief = updatedAssignments.some((a) => a.roleInShift === 'Oficial a Cargo');
    if (!hasChief) {
      const officerCandidateIdx =
        updatedAssignments.findIndex((a) => {
          const vol = volunteerById.get(a.volunteerId);
          return vol && isVolunteerOfficer(vol) && a.roleInShift !== 'Maquinista';
        }) ?? -1;
      const fallbackOfficerIdx =
        officerCandidateIdx >= 0
          ? officerCandidateIdx
          : updatedAssignments.findIndex((a) => {
              const vol = volunteerById.get(a.volunteerId);
              return Boolean(vol && isVolunteerOfficer(vol));
            });

      if (fallbackOfficerIdx >= 0) {
        updatedAssignments[fallbackOfficerIdx] = {
          ...updatedAssignments[fallbackOfficerIdx],
          roleInShift: 'Oficial a Cargo',
        };
        changed = true;
      }
    }

    const hasDriver = updatedAssignments.some((a) => a.roleInShift === 'Maquinista');
    if (!hasDriver) {
      const driverCandidateIdx = updatedAssignments.findIndex((a) => {
        const vol = volunteerById.get(a.volunteerId);
        return Boolean(vol?.canDriveTruck && a.roleInShift !== 'Oficial a Cargo');
      });
      const fallbackDriverIdx =
        driverCandidateIdx >= 0
          ? driverCandidateIdx
          : updatedAssignments.findIndex((a) => {
              const vol = volunteerById.get(a.volunteerId);
              return Boolean(vol?.canDriveTruck);
            });

      if (fallbackDriverIdx >= 0) {
        updatedAssignments[fallbackDriverIdx] = {
          ...updatedAssignments[fallbackDriverIdx],
          roleInShift: 'Maquinista',
        };
        changed = true;
      }
    }

    if (changed) {
      changedShifts.push({
        shiftId: shift.shiftId,
        assignments: sanitizeAssignments(updatedAssignments),
      });
    }
  }

  if (changedShifts.length === 0) return 0;

  const CHUNK_SIZE = 400;
  for (let i = 0; i < changedShifts.length; i += CHUNK_SIZE) {
    const chunk = changedShifts.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const item of chunk) {
      batch.update(doc(db, 'stations', stationId, 'shifts', item.shiftId), {
        assignments: item.assignments,
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `stations/${stationId}/shifts`);
    }
  }

  return changedShifts.length;
}

export async function syncJan2027SabDomDistribution(
  station: StationConfig,
  volunteers: Volunteer[],
  shifts: GuardShift[],
  absences: Absence[],
): Promise<boolean> {
  if (volunteers.length === 0) return false;

  const markerKey = `sexta_sabdom_20270109_v3_${station.stationId}`;
  const alreadyDone =
    typeof window !== 'undefined' && window.localStorage.getItem(markerKey) === '1';
  if (alreadyDone) return false;

  const updatedStation: StationConfig = {
    ...station,
    guardDaysMode: 'sab_dom',
    guardStartDate: '2027-01-09',
    defaultStartTime: '19:00',
    defaultEndTime: '22:00',
  };

  if (
    station.guardDaysMode !== 'sab_dom' ||
    station.guardStartDate !== '2027-01-09' ||
    station.defaultStartTime !== '19:00' ||
    station.defaultEndTime !== '22:00'
  ) {
    await updateStationSettings(station.stationId, {
      name: station.name,
      companyCode: station.companyCode,
      minStaffDay: station.minStaffDay,
      minStaffNight: station.minStaffNight,
      requireDriver: station.requireDriver,
      requireOfficer: station.requireOfficer,
      guardDaysMode: 'sab_dom',
      guardStartDate: '2027-01-09',
      defaultStartTime: '19:00',
      defaultEndTime: '22:00',
    });
  }

  const existingShiftIds = new Set(shifts.map((s) => s.shiftId));
  const legacyJanShifts = shifts
    .filter((s) => s.monthKey === '2027-01' && s.shiftType !== 'guardia')
    .map((s) => s.shiftId);

  const generated = generateBalancedMonthPlan({
    monthKey: '2027-01',
    station: updatedStation,
    volunteers,
    existingShifts: {},
    absences,
    preserveExisting: false,
    daysMode: 'sab_dom',
    startFromDate: '2027-01-09',
    officerScope: 'two_officers',
  });

  // Also remove any volunteer marked 'Liberado por salud' from other future pending shifts
  const healthExemptIds = new Set(
    volunteers.filter((v) => v.status === 'Liberado por salud').map((v) => v.volunteerId),
  );
  const otherMonthsToRebalance = new Set<string>();
  const cleanedOtherShifts: Record<string, GuardShift> = {};
  for (const s of shifts) {
    if (s.monthKey === '2027-01') continue;
    const hasExemptPending = s.assignments.some(
      (a) => healthExemptIds.has(a.volunteerId) && (a.attendanceStatus ?? 'Pendiente') === 'Pendiente',
    );
    if (hasExemptPending) {
      otherMonthsToRebalance.add(s.monthKey);
      cleanedOtherShifts[s.shiftId] = {
        ...s,
        assignments: s.assignments.filter(
          (a) =>
            !healthExemptIds.has(a.volunteerId) ||
            (a.attendanceStatus ?? 'Pendiente') !== 'Pendiente',
        ),
      };
    } else {
      cleanedOtherShifts[s.shiftId] = s;
    }
  }

  const extraRebalanced: GuardShift[] = [];
  for (const mk of otherMonthsToRebalance) {
    const plan = generateBalancedMonthPlan({
      monthKey: mk,
      station: updatedStation,
      volunteers,
      existingShifts: cleanedOtherShifts,
      absences,
      preserveExisting: true,
      daysMode: updatedStation.guardDaysMode ?? 'sab_dom',
      officerScope: 'two_officers',
    });
    for (const s of plan) {
      cleanedOtherShifts[s.shiftId] = s;
    }
    extraRebalanced.push(...plan);
  }

  await batchSaveGeneratedShifts(
    station.stationId,
    station.captainUid,
    [...generated, ...extraRebalanced],
    existingShiftIds,
    legacyJanShifts,
  );

  if (typeof window !== 'undefined') {
    window.localStorage.setItem(markerKey, '1');
  }
  return true;
}

function sanitizeQuarteringAttendees(
  attendees: QuarteringAttendee[],
): QuarteringAttendee[] {
  return attendees.slice(0, BLUEPRINT_LIMITS.QUARTERING_ATTENDEES_MAX).map((a) => ({
    volunteerId: a.volunteerId,
    fullName: clampString(a.fullName, BLUEPRINT_LIMITS.VOLUNTEER_NAME_MAX),
    badgeNumber: sanitizeBadge(a.badgeNumber),
    roleLabel: clampString(a.roleLabel || 'Voluntario', 40) || 'Voluntario',
    canDriveTruck: Boolean(a.canDriveTruck),
    responseStatus: a.responseStatus,
  }));
}

export interface QuarteringInput {
  type: QuarteringType;
  status: QuarteringStatus;
  title: string;
  startDate: string;
  endDate: string;
  startTime: string;
  targetGroup: QuarteringTargetGroup;
  requiredDrivers: number;
  notes: string;
  attendees: QuarteringAttendee[];
}

export async function createQuartering(
  stationId: string,
  captainUid: string,
  input: QuarteringInput,
): Promise<string> {
  const colRef = collection(db, 'stations', stationId, 'quarterings');
  const newDocRef = doc(colRef);
  const quarteringId = newDocRef.id;
  const path = `stations/${stationId}/quarterings/${quarteringId}`;

  const endDate = input.endDate >= input.startDate ? input.endDate : input.startDate;
  const safeTime = BLUEPRINT_PATTERNS.TIME.test(input.startTime) ? input.startTime : '18:00';
  const payload: QuarteringEvent = {
    quarteringId,
    stationId,
    captainUid,
    type: input.type,
    status: input.status,
    title: clampString(input.title, BLUEPRINT_LIMITS.QUARTERING_TITLE_MAX) || input.type,
    startDate: input.startDate,
    endDate,
    startTime: safeTime,
    targetGroup: input.targetGroup,
    requiredDrivers: Math.max(0, Math.min(10, Math.round(input.requiredDrivers))),
    notes: clampString(input.notes, BLUEPRINT_LIMITS.QUARTERING_NOTES_MAX),
    attendees: sanitizeQuarteringAttendees(input.attendees),
  };

  try {
    await setDoc(newDocRef, {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return quarteringId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateQuartering(
  stationId: string,
  quarteringId: string,
  input: QuarteringInput,
): Promise<void> {
  const path = `stations/${stationId}/quarterings/${quarteringId}`;
  const ref = doc(db, 'stations', stationId, 'quarterings', quarteringId);
  const endDate = input.endDate >= input.startDate ? input.endDate : input.startDate;
  const safeTime = BLUEPRINT_PATTERNS.TIME.test(input.startTime) ? input.startTime : '18:00';

  try {
    await updateDoc(ref, {
      type: input.type,
      status: input.status,
      title: clampString(input.title, BLUEPRINT_LIMITS.QUARTERING_TITLE_MAX) || input.type,
      startDate: input.startDate,
      endDate,
      startTime: safeTime,
      targetGroup: input.targetGroup,
      requiredDrivers: Math.max(0, Math.min(10, Math.round(input.requiredDrivers))),
      notes: clampString(input.notes, BLUEPRINT_LIMITS.QUARTERING_NOTES_MAX),
      attendees: sanitizeQuarteringAttendees(input.attendees),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteQuartering(
  stationId: string,
  quarteringId: string,
): Promise<void> {
  const path = `stations/${stationId}/quarterings/${quarteringId}`;
  try {
    await deleteDoc(doc(db, 'stations', stationId, 'quarterings', quarteringId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function sanitizeAttendanceReportEntries(
  entries: AttendanceReportEntry[],
): AttendanceReportEntry[] {
  return entries.slice(0, BLUEPRINT_LIMITS.REPORT_ENTRIES_MAX).map((e) => ({
    volunteerId: e.volunteerId,
    fullName: clampString(e.fullName, BLUEPRINT_LIMITS.VOLUNTEER_NAME_MAX),
    badgeNumber: sanitizeBadge(e.badgeNumber),
    roleLabel: clampString(e.roleLabel || 'Voluntario', 40) || 'Voluntario',
    attendance: e.attendance,
  }));
}

export interface AttendanceReportInput {
  reportNumber: string;
  activityType: AttendanceReportType;
  status: AttendanceReportStatus;
  title: string;
  location: string;
  date: string;
  startTime: string;
  endTime: string;
  officerInCharge: string;
  driverName: string;
  unitCode: string;
  notes: string;
  entries: AttendanceReportEntry[];
}

export async function createAttendanceReport(
  stationId: string,
  captainUid: string,
  input: AttendanceReportInput,
): Promise<string> {
  const colRef = collection(db, 'stations', stationId, 'attendanceReports');
  const newDocRef = doc(colRef);
  const reportId = newDocRef.id;
  const path = `stations/${stationId}/attendanceReports/${reportId}`;

  const safeStart = BLUEPRINT_PATTERNS.TIME.test(input.startTime) ? input.startTime : '19:00';
  const safeEnd = BLUEPRINT_PATTERNS.TIME.test(input.endTime) ? input.endTime : '22:00';
  const safeDate = BLUEPRINT_PATTERNS.DATE.test(input.date) ? input.date : '2027-01-09';

  const payload: AttendanceReport = {
    reportId,
    stationId,
    captainUid,
    reportNumber:
      clampString(input.reportNumber, BLUEPRINT_LIMITS.REPORT_NUMBER_MAX) || 'PA-2027-001',
    activityType: input.activityType,
    status: input.status,
    title: clampString(input.title, BLUEPRINT_LIMITS.REPORT_TITLE_MAX) || 'Parte de Asistencia',
    location: clampString(input.location, BLUEPRINT_LIMITS.REPORT_LOCATION_MAX),
    date: safeDate,
    monthKey: safeDate.slice(0, 7),
    startTime: safeStart,
    endTime: safeEnd,
    officerInCharge: clampString(input.officerInCharge, BLUEPRINT_LIMITS.REPORT_PERSON_MAX),
    driverName: clampString(input.driverName, BLUEPRINT_LIMITS.REPORT_PERSON_MAX),
    unitCode: clampString(input.unitCode, BLUEPRINT_LIMITS.REPORT_UNIT_MAX),
    notes: clampString(input.notes, BLUEPRINT_LIMITS.REPORT_NOTES_MAX),
    entries: sanitizeAttendanceReportEntries(input.entries),
  };

  try {
    await setDoc(newDocRef, {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return reportId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAttendanceReport(
  stationId: string,
  reportId: string,
  input: AttendanceReportInput,
): Promise<void> {
  const path = `stations/${stationId}/attendanceReports/${reportId}`;
  const ref = doc(db, 'stations', stationId, 'attendanceReports', reportId);

  const safeStart = BLUEPRINT_PATTERNS.TIME.test(input.startTime) ? input.startTime : '19:00';
  const safeEnd = BLUEPRINT_PATTERNS.TIME.test(input.endTime) ? input.endTime : '22:00';
  const safeDate = BLUEPRINT_PATTERNS.DATE.test(input.date) ? input.date : '2027-01-09';

  try {
    await updateDoc(ref, {
      reportNumber:
        clampString(input.reportNumber, BLUEPRINT_LIMITS.REPORT_NUMBER_MAX) || 'PA-2027-001',
      activityType: input.activityType,
      status: input.status,
      title: clampString(input.title, BLUEPRINT_LIMITS.REPORT_TITLE_MAX) || 'Parte de Asistencia',
      location: clampString(input.location, BLUEPRINT_LIMITS.REPORT_LOCATION_MAX),
      date: safeDate,
      monthKey: safeDate.slice(0, 7),
      startTime: safeStart,
      endTime: safeEnd,
      officerInCharge: clampString(input.officerInCharge, BLUEPRINT_LIMITS.REPORT_PERSON_MAX),
      driverName: clampString(input.driverName, BLUEPRINT_LIMITS.REPORT_PERSON_MAX),
      unitCode: clampString(input.unitCode, BLUEPRINT_LIMITS.REPORT_UNIT_MAX),
      notes: clampString(input.notes, BLUEPRINT_LIMITS.REPORT_NOTES_MAX),
      entries: sanitizeAttendanceReportEntries(input.entries),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAttendanceReport(
  stationId: string,
  reportId: string,
): Promise<void> {
  const path = `stations/${stationId}/attendanceReports/${reportId}`;
  try {
    await deleteDoc(doc(db, 'stations', stationId, 'attendanceReports', reportId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedDemoStation(
  stationId: string,
  captainUid: string,
  _monthKey: string,
): Promise<void> {
  await importOfficialRoster(stationId, captainUid, []);
}
