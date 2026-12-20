# Security Specification & Payload TDD — Matara DS Social Services System

## 1. Data Invariants
1. **Hidden Super Admin Isolation**: `/super_admins/{uid}` is strictly readable and writable ONLY by verified Super Admins (`isSuperAdmin()`). Neither `officer` nor `system_admin` may `get`, `list`, `create`, `update`, or `delete` `/super_admins`.
2. **Audit Log Tier Isolation**: `/audit_logs/{logId}` includes `actorTier` (`'staff' | 'super_admin'`). `system_admin` can ONLY `get` or `list` logs where `resource.data.actorTier == 'staff'`. Regular officers cannot read audit logs. Audit logs are strictly immutable (`update: false`, `delete: false`).
3. **Prevent Self-Assigned Roles**: New users creating `/staff/{uid}` can ONLY create a `pending` `officer` profile with all permission booleans set to `false` and `uid == request.auth.uid`.
4. **Beneficiary Integrity**: Every beneficiary write passes `isValidBeneficiary()` checking all required keys, exact allowed keys (`hasOnly`), string length bounds, `createdByUid == request.auth.uid`, and server `request.time` timestamps.
5. **Welfare Referential Integrity**: Every `/welfare_activities/{activityId}` create verifies `exists(/databases/$(database)/documents/beneficiaries/$(incoming().beneficiaryId))` and enforces terminal state locking once `status` reaches `'completed'` or `'rejected'` (overridable only by `system_admin` or `super_admin`).
6. **Verified Email Mandate**: All authenticated reads and writes require `request.auth.token.email_verified == true`.

## 2. The "Dirty Dozen" Attack Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Read**: Read `/beneficiaries` with `auth == null`.
2. **Unverified Email Admin Spoof**: Read `/staff` with `email: 'yureship@gmail.com'`, `email_verified: false`.
3. **System Admin Peeping at Super Admin Roster**: `system_admin` calls `get` or `list` on `/super_admins`.
4. **System Admin Peeping at Super Admin Audit Logs**: `system_admin` calls `list` on `/audit_logs` without `where('actorTier', '==', 'staff')` or tries `get` on an `actorTier == 'super_admin'` log.
5. **Officer Self-Promotion**: `officer` creates `/staff/{uid}` with `role: 'system_admin'` or `status: 'active'` or `canDeleteBeneficiary: true`.
6. **Shadow Field Injection on Beneficiary**: Officer creates `/beneficiaries/b1` with extra `isVerifiedAdmin: true` ghost field.
7. **ID Poisoning**: Officer creates `/beneficiaries/<2000-char-id>` or invalid chars (`../etc`).
8. **Timestamp Forgery**: Officer creates `/beneficiaries/b1` with client `createdAt` instead of `request.time`.
9. **Orphaned Welfare Record**: Officer creates `/welfare_activities/w1` pointing to non-existent `beneficiaryId: 'missing_id'`.
10. **Terminal State Bypass**: Officer updates `/welfare_activities/w1` from `status: 'completed'` back to `'requested'`.
11. **Audit Log Tampering**: `system_admin` attempts `update` or `delete` on `/audit_logs/log1`.
12. **Officer Creating Super Admin Audit Log**: `officer` creates `/audit_logs/log2` with `actorTier: 'super_admin'`.
