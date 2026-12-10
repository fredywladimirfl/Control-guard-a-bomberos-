# Security Specification & Payload-First TDD (`security_spec.md`)

## 1. Data Invariants
1. **Station Ownership Invariant**: Every `/stations/{stationId}` document must have `captainUid == request.auth.uid`, verified email (`request.auth.token.email_verified == true`), and immutable `captainUid`, `stationId`, and `createdAt`.
2. **Master Gate Subcollection Invariant**: Every subcollection document under `/stations/{stationId}/(volunteers|shifts|absences)/{docId}` can only be created, read, updated, or deleted if the parent `/stations/{stationId}` exists and has `captainUid == request.auth.uid` (or `isAdmin()`), AND the child document itself carries matching `stationId == stationId` and `captainUid == request.auth.uid`.
3. **Volunteer Integrity Invariant**: A volunteer must belong to an existing station, have valid bounded strings (`fullName <= 80`, `badgeNumber <= 20`, `phone <= 30`), valid rank/specialty/status enums, and `maxShiftsPerMonth` between 1 and 31.
4. **Shift Assignment & Array Boundary Invariant**: A shift ID must match `YYYY-MM-DD_(diurno|nocturno)`, `assignments` must be a list of `<= 16` items, `notes <= 500` chars, and `requiredStaff` between 1 and 20.
5. **Absence Referential Integrity Invariant**: Creating an absence under `/stations/{stationId}/absences/{absenceId}` must verify that the referenced `volunteerId` exists under `/stations/{stationId}/volunteers/{volunteerId}`.
6. **Temporal Integrity & Strict Schema Invariant**: All `createdAt` and `updatedAt` timestamps must strictly equal `request.time`. Updates must use `affectedKeys().hasOnly(...)` per action branch and never allow unvalidated shadow fields.

## 2. "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Read**: `GET /stations/uid1/volunteers/v1` with `auth = null`.
2. **Unverified Email Write**: `CREATE /stations/uid1` with `auth = { uid: 'uid1', token: { email_verified: false } }`.
3. **Cross-Tenant Station Hijack**: `GET /stations/uid1/volunteers/v1` with `auth = { uid: 'attacker', token: { email_verified: true } }`.
4. **Shadow Field Injection on Create**: `CREATE /stations/uid1/volunteers/v1` including `isAdmin: true`.
5. **Shadow Field Injection on Update**: `UPDATE /stations/uid1/volunteers/v1` adding `extraFlag: true`.
6. **Identity Spoofing on Create**: `CREATE /stations/uid1/volunteers/v1` with `captainUid: 'victimUid'`.
7. **Immutable Field Tampering**: `UPDATE /stations/uid1/volunteers/v1` altering `createdAt` or `captainUid`.
8. **ID Poisoning (Resource Exhaustion)**: `CREATE /stations/uid1/volunteers/${'A'.repeat(200)}` or invalid characters `../admin`.
9. **Oversized Array / Denial of Wallet**: `CREATE /stations/uid1/shifts/2026-12-09_diurno` with `assignments` array of length 50.
10. **Orphaned Absence Record**: `CREATE /stations/uid1/absences/abs1` referencing non-existent `volunteerId: 'ghost_999'`.
11. **Client Timestamp Forgery**: `CREATE /stations/uid1/shifts/2026-12-09_diurno` with `createdAt` != `request.time`.
12. **Terminal State Bypass on Absence**: Non-admin attempting to modify a `Rechazado` absence without valid status transition/validation or via spoofed email (`email_verified: false`).
