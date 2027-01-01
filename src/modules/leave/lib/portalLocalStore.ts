import type {
  ClaimFormType,
  FieldDutyEntry,
  General177Claim,
  General177LineItem,
  OvertimeLineItem,
  StaffDirectoryEntry,
  StaffUser,
} from '../types/leave.ts';

const PORTAL_CLAIMS_KEY = 'matara_ds_portal_general177_claims_v1';
const PORTAL_FIELD_DUTIES_KEY = 'matara_ds_portal_field_duties_v1';

export interface PortalClaimSavePayload {
  formType?: ClaimFormType;
  claimKind?: 'FIELD_DUTY' | 'TRAVEL_SUBSISTENCE' | 'OVERTIME';
  claimMonth: string;
  headquarters?: string;
  salaryScale?: string;
  basicSalary?: number;
  combinedAllowanceRate?: number;
  overtimeHourlyRate?: number;
  vehicleType?: string;
  vehicleRegNo?: string;
  mileageRate?: number;
  voteHead?: string;
  declarationNote?: string;
  items: General177LineItem[];
  overtimeItems?: OvertimeLineItem[];
  submitNow?: boolean;
}

export function loadPortalClaims(): General177Claim[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(PORTAL_CLAIMS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as General177Claim[]) : [];
  } catch {
    return [];
  }
}

export function savePortalClaims(claims: General177Claim[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PORTAL_CLAIMS_KEY, JSON.stringify(claims));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadPortalFieldDuties(): FieldDutyEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(PORTAL_FIELD_DUTIES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as FieldDutyEntry[]) : [];
  } catch {
    return [];
  }
}

export function savePortalFieldDuties(entries: FieldDutyEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PORTAL_FIELD_DUTIES_KEY, JSON.stringify(entries));
  } catch {
    // Ignore storage quota errors
  }
}

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function computeClaimTotals(items: General177LineItem[], otItems: OvertimeLineItem[]) {
  const normalizedItems: General177LineItem[] = (items || []).map((it) => {
    const fareAmount = round2(it.fareAmount || 0);
    const subsistenceAmount = round2(it.subsistenceAmount || 0);
    const lodgingAmount = round2(it.lodgingAmount || 0);
    const otherExpenses = round2(it.otherExpenses || 0);
    const rowTotal = round2(fareAmount + subsistenceAmount + lodgingAmount + otherExpenses);
    return {
      ...it,
      distanceKm: round2(it.distanceKm || 0),
      fareAmount,
      subsistenceAmount,
      lodgingAmount,
      otherExpenses,
      rowTotal,
    };
  });

  const normalizedOt: OvertimeLineItem[] = (otItems || []).map((ot) => {
    const overtimeHours = round2(ot.overtimeHours || 0);
    const hourlyRate = round2(ot.hourlyRate || 0);
    const claimedAmount =
      ot.claimedAmount !== undefined
        ? round2(ot.claimedAmount)
        : round2(overtimeHours * hourlyRate);
    return {
      ...ot,
      overtimeHours,
      hourlyRate,
      claimedAmount,
    };
  });

  const totalDistanceKm = round2(normalizedItems.reduce((s, it) => s + Number(it.distanceKm || 0), 0));
  const totalFareAmount = round2(normalizedItems.reduce((s, it) => s + Number(it.fareAmount || 0), 0));
  const totalSubsistenceAmount = round2(
    normalizedItems.reduce((s, it) => s + Number(it.subsistenceAmount || 0), 0)
  );
  const totalLodgingAmount = round2(
    normalizedItems.reduce((s, it) => s + Number(it.lodgingAmount || 0), 0)
  );
  const totalOtherExpenses = round2(
    normalizedItems.reduce((s, it) => s + Number(it.otherExpenses || 0), 0)
  );
  const travelTotal = round2(normalizedItems.reduce((s, it) => s + Number(it.rowTotal || 0), 0));
  const totalOvertimeHours = round2(
    normalizedOt.reduce((s, ot) => s + Number(ot.overtimeHours || 0), 0)
  );
  const totalOvertimeAmount = round2(
    normalizedOt.reduce((s, ot) => s + Number(ot.claimedAmount || 0), 0)
  );
  const totalClaimedAmount = round2(travelTotal + totalOvertimeAmount);

  return {
    normalizedItems,
    normalizedOt,
    totalDistanceKm,
    totalFareAmount,
    totalSubsistenceAmount,
    totalLodgingAmount,
    totalOtherExpenses,
    totalOvertimeHours,
    totalOvertimeAmount,
    totalClaimedAmount,
  };
}

export function upsertPortalClaim(
  payload: PortalClaimSavePayload,
  currentUser: StaffUser,
  editingClaimId?: string | null
): { claims: General177Claim[]; saved: General177Claim } {
  const existingClaims = loadPortalClaims();
  const nowIso = new Date().toISOString();
  const totals = computeClaimTotals(payload.items, payload.overtimeItems || []);
  const fType: ClaimFormType =
    payload.formType === 'GEN_35A' || payload.claimKind === 'OVERTIME' ? 'GEN_35A' : 'GEN_177';

  if (editingClaimId) {
    const existing = existingClaims.find((c) => c.id === editingClaimId);
    if (existing) {
      const nextStatus =
        payload.submitNow && (existing.status === 'DRAFT' || existing.status === 'RETURNED')
          ? 'SUBMITTED'
          : existing.status;
      const updated: General177Claim = {
        ...existing,
        formType: fType,
        claimKind: payload.claimKind || (fType === 'GEN_35A' ? 'OVERTIME' : 'FIELD_DUTY'),
        claimMonth: payload.claimMonth,
        headquarters: payload.headquarters || existing.headquarters || 'Matara Divisional Secretariat',
        salaryScale: payload.salaryScale,
        basicSalary: payload.basicSalary,
        combinedAllowanceRate: payload.combinedAllowanceRate,
        overtimeHourlyRate: payload.overtimeHourlyRate,
        vehicleType: payload.vehicleType,
        vehicleRegNo: payload.vehicleRegNo,
        mileageRate: payload.mileageRate,
        voteHead: payload.voteHead,
        declarationNote: payload.declarationNote,
        items: totals.normalizedItems,
        overtimeItems: totals.normalizedOt,
        totalDistanceKm: totals.totalDistanceKm,
        totalFareAmount: totals.totalFareAmount,
        totalSubsistenceAmount: totals.totalSubsistenceAmount,
        totalLodgingAmount: totals.totalLodgingAmount,
        totalOtherExpenses: totals.totalOtherExpenses,
        totalOvertimeHours: totals.totalOvertimeHours,
        totalOvertimeAmount: totals.totalOvertimeAmount,
        totalClaimedAmount: totals.totalClaimedAmount,
        originalTotalClaimedAmount:
          existing.originalTotalClaimedAmount ?? totals.totalClaimedAmount,
        status: nextStatus,
        submittedAt:
          nextStatus === 'SUBMITTED' && !existing.submittedAt ? nowIso : existing.submittedAt,
        updatedAt: nowIso,
      };
      const nextList = existingClaims.map((c) => (c.id === editingClaimId ? updated : c));
      savePortalClaims(nextList);
      return { claims: nextList, saved: updated };
    }
  }

  const prefix = fType === 'GEN_35A' ? 'G35A' : 'G177';
  const yr = (payload.claimMonth || new Date().toISOString().slice(0, 7)).slice(0, 4);
  const seq = String(existingClaims.length + 1).padStart(4, '0');
  const created: General177Claim = {
    id: `local-${prefix.toLowerCase()}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    refNumber: `${prefix}/${yr}/${seq}`,
    formType: fType,
    claimKind: payload.claimKind || (fType === 'GEN_35A' ? 'OVERTIME' : 'FIELD_DUTY'),
    userId: currentUser.id,
    employeeCode: currentUser.employeeCode || currentUser.nic || currentUser.id.slice(0, 8),
    nic: currentUser.nic || '',
    employeeName: currentUser.fullName,
    designation: currentUser.designation,
    division: currentUser.division,
    claimMonth: payload.claimMonth,
    headquarters: payload.headquarters || 'Matara Divisional Secretariat',
    salaryScale: payload.salaryScale,
    basicSalary: payload.basicSalary,
    combinedAllowanceRate: payload.combinedAllowanceRate,
    overtimeHourlyRate: payload.overtimeHourlyRate,
    vehicleType: payload.vehicleType,
    vehicleRegNo: payload.vehicleRegNo,
    mileageRate: payload.mileageRate,
    voteHead: payload.voteHead,
    declarationNote: payload.declarationNote,
    items: totals.normalizedItems,
    overtimeItems: totals.normalizedOt,
    totalDistanceKm: totals.totalDistanceKm,
    totalFareAmount: totals.totalFareAmount,
    totalSubsistenceAmount: totals.totalSubsistenceAmount,
    totalLodgingAmount: totals.totalLodgingAmount,
    totalOtherExpenses: totals.totalOtherExpenses,
    totalOvertimeHours: totals.totalOvertimeHours,
    totalOvertimeAmount: totals.totalOvertimeAmount,
    totalClaimedAmount: totals.totalClaimedAmount,
    originalTotalClaimedAmount: totals.totalClaimedAmount,
    status: payload.submitNow ? 'SUBMITTED' : 'DRAFT',
    submittedAt: payload.submitNow ? nowIso : undefined,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const nextList = [created, ...existingClaims];
  savePortalClaims(nextList);
  return { claims: nextList, saved: created };
}

export function applyPortalClaimWorkflowAction(
  claimId: string,
  action: string,
  actor: StaffUser,
  body: Record<string, unknown> = {}
): General177Claim[] {
  const existingClaims = loadPortalClaims();
  const nowIso = new Date().toISOString();
  const note = typeof body.note === 'string' ? body.note : '';

  const nextList = existingClaims.map((claim): General177Claim => {
    if (claim.id !== claimId) return claim;

    switch (action) {
      case 'CHECK':
        return {
          ...claim,
          status: 'CHECKED',
          checkedById: actor.id,
          checkedByName: actor.fullName,
          checkedAt: nowIso,
          checkedNote: note,
          updatedAt: nowIso,
        };
      case 'PAY_RECOMMEND':
        return {
          ...claim,
          status: 'PAY_RECOMMENDED',
          payRecommendedById: actor.id,
          payRecommendedByName: actor.fullName,
          payRecommendedAt: nowIso,
          payRecommendNote: note,
          updatedAt: nowIso,
        };
      case 'GEN177_APPROVE':
        return {
          ...claim,
          status: 'GEN177_APPROVED',
          gen177ApprovedById: actor.id,
          gen177ApprovedByName: actor.fullName,
          gen177ApprovedAt: nowIso,
          gen177ApproveNote: note,
          updatedAt: nowIso,
        };
      case 'ACCOUNTS_PREPARE': {
        const passedItemsPatch = Array.isArray(body.items) ? (body.items as Partial<General177LineItem>[]) : [];
        const passedOtPatch = Array.isArray(body.overtimeItems)
          ? (body.overtimeItems as Partial<OvertimeLineItem>[])
          : [];
        const mergedItems = claim.items.map((it, idx) => ({
          ...it,
          ...(passedItemsPatch[idx] || {}),
        }));
        const mergedOt = (claim.overtimeItems || []).map((ot, idx) => ({
          ...ot,
          ...(passedOtPatch[idx] || {}),
        }));
        const passedAmount = round2(Number(body.passedAmount ?? claim.totalClaimedAmount));
        const deductionsAmount = round2(Number(body.deductionsAmount || 0));
        const netPayableAmount = Math.max(0, round2(passedAmount - deductionsAmount));
        return {
          ...claim,
          status: 'PAYMENT_PREPARED',
          voucherNo: String(body.voucherNo || claim.voucherNo || ''),
          voucherDate: String(body.voucherDate || claim.voucherDate || nowIso.slice(0, 10)),
          voteHead: String(body.voteHead || claim.voteHead || ''),
          items: mergedItems,
          overtimeItems: mergedOt,
          passedAmount,
          deductionsAmount,
          netPayableAmount,
          voucherAdjusted: passedAmount !== claim.totalClaimedAmount || deductionsAmount > 0,
          paymentPreparedById: actor.id,
          paymentPreparedByName: actor.fullName,
          paymentPreparedAt: nowIso,
          accountsCheckById: actor.id,
          accountsCheckByName: actor.fullName,
          accountsCheckedAt: nowIso,
          accountsCheckNote: String(body.accountsCheckNote || note || ''),
          accountBranchNote: String(body.accountBranchNote || note || ''),
          updatedAt: nowIso,
        };
      }
      case 'PAY_APPROVE':
        return {
          ...claim,
          status: 'PAY_APPROVED',
          payApprovedById: actor.id,
          payApprovedByName: actor.fullName,
          payApprovedAt: nowIso,
          payApproveNote: note,
          paymentReadyNotifiedAt: nowIso,
          paymentReadyMessage: `Approved for payment (${claim.refNumber})`,
          updatedAt: nowIso,
        };
      case 'RETURN':
        return {
          ...claim,
          status: 'RETURNED',
          returnedBy: actor.fullName,
          returnedAt: nowIso,
          returnReason: note,
          updatedAt: nowIso,
        };
      case 'ACK_PAYMENT_READY':
        return {
          ...claim,
          paymentReadyAckAt: nowIso,
          updatedAt: nowIso,
        };
      default:
        return claim;
    }
  });

  savePortalClaims(nextList);
  return nextList;
}

export function deletePortalClaim(claimId: string): General177Claim[] {
  const next = loadPortalClaims().filter((c) => c.id !== claimId);
  savePortalClaims(next);
  return next;
}

export function upsertPortalFieldDuty(
  payload: {
    dutyDate: string;
    officeArrivalTime?: string;
    outTime: string;
    inTime: string;
    serviceEndTime?: string;
    fieldHours: number;
    distanceKm?: number;
    purpose: string;
    location: string;
    approveOfficerId?: string;
    editNote?: string;
  },
  currentUser: StaffUser,
  approverDirectory: StaffDirectoryEntry[],
  existingId?: string | null
): FieldDutyEntry[] {
  const existing = loadPortalFieldDuties();
  const nowIso = new Date().toISOString();
  const approver = approverDirectory.find((o) => o.id === payload.approveOfficerId);

  if (existingId) {
    const next = existing.map((fd) =>
      fd.id === existingId
        ? {
            ...fd,
            dutyDate: payload.dutyDate,
            officeArrivalTime: payload.officeArrivalTime || '',
            outTime: payload.outTime,
            inTime: payload.inTime,
            serviceEndTime: payload.serviceEndTime || '',
            fieldHours: payload.fieldHours,
            distanceKm:
              typeof payload.distanceKm === 'number'
                ? payload.distanceKm
                : fd.distanceKm,
            purpose: payload.purpose,
            location: payload.location,
            approveOfficerId: payload.approveOfficerId || fd.approveOfficerId,
            approveOfficerName: approver?.fullName || fd.approveOfficerName,
            editedBy: currentUser.fullName,
            editedAt: nowIso,
            editNote: payload.editNote || fd.editNote,
            updatedAt: nowIso,
          }
        : fd
    );
    savePortalFieldDuties(next);
    return next;
  }

  const yr = (payload.dutyDate || nowIso.slice(0, 10)).slice(0, 4);
  const seq = String(existing.length + 1).padStart(4, '0');
  const created: FieldDutyEntry = {
    id: `local-fd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    refNumber: `FD/${yr}/${seq}`,
    userId: currentUser.id,
    employeeCode: currentUser.employeeCode || currentUser.nic || currentUser.id.slice(0, 8),
    employeeName: currentUser.fullName,
    designation: currentUser.designation,
    division: currentUser.division,
    dutyDate: payload.dutyDate,
    officeArrivalTime: payload.officeArrivalTime || '',
    outTime: payload.outTime,
    inTime: payload.inTime,
    serviceEndTime: payload.serviceEndTime || '',
    fieldHours: payload.fieldHours,
    distanceKm: typeof payload.distanceKm === 'number' ? payload.distanceKm : undefined,
    purpose: payload.purpose,
    location: payload.location,
    approveOfficerId: payload.approveOfficerId,
    approveOfficerName: approver?.fullName,
    status: 'PENDING',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  const next = [created, ...existing];
  savePortalFieldDuties(next);
  return next;
}

export function actionPortalFieldDuty(
  id: string,
  action: 'APPROVE' | 'REJECT',
  actor: StaffUser,
  note?: string
): FieldDutyEntry[] {
  const nowIso = new Date().toISOString();
  const next = loadPortalFieldDuties().map((fd) =>
    fd.id === id
      ? {
          ...fd,
          status: action === 'APPROVE' ? 'APPROVED' : 'REJECTED',
          approvedBy: actor.fullName,
          approvedAt: nowIso,
          approvalNote: note || '',
          updatedAt: nowIso,
        }
      : fd
  );
  savePortalFieldDuties(next);
  return next;
}

export function checkPortalFieldDuties(
  params: { id?: string; userId?: string; month?: string; checkNote?: string },
  actor: StaffUser
): { entries: FieldDutyEntry[]; updatedCount: number } {
  const nowIso = new Date().toISOString();
  let updatedCount = 0;
  const next = loadPortalFieldDuties().map((fd) => {
    const matchSingle = params.id && fd.id === params.id;
    const matchBatch =
      !params.id &&
      params.userId &&
      params.month &&
      fd.userId === params.userId &&
      fd.dutyDate.startsWith(params.month) &&
      fd.status === 'APPROVED';
    if (matchSingle || matchBatch) {
      updatedCount += 1;
      return {
        ...fd,
        checkedById: actor.id,
        checkedByName: actor.fullName,
        checkedAt: nowIso,
        checkNote: params.checkNote || '',
        updatedAt: nowIso,
      };
    }
    return fd;
  });
  savePortalFieldDuties(next);
  return { entries: next, updatedCount };
}

export function deletePortalFieldDuty(id: string): FieldDutyEntry[] {
  const next = loadPortalFieldDuties().filter((fd) => fd.id !== id);
  savePortalFieldDuties(next);
  return next;
}
