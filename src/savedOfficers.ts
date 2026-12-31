import type { LeaveRequest, StaffDirectoryEntry } from '../types/leave.ts';

export interface SavedOfficerSelection {
  coveringOfficerId: string;
  recommendOfficerId: string;
  approveOfficerId: string;
  updatedAt: string;
}

const STORAGE_PREFIX = 'mds_saved_leave_officers_v1:';

function isValidOfficerSelection(
  id: string | undefined,
  options: StaffDirectoryEntry[],
  allowDsSanction: boolean
): string {
  if (!id) return '';
  if (allowDsSanction && id === 'DS_SANCTION') return 'DS_SANCTION';
  return options.some((o) => o.id === id) ? id : '';
}

export function loadSavedOfficersForUser(
  userId: string,
  coveringOptions: StaffDirectoryEntry[],
  existingRequests: LeaveRequest[]
): {
  coveringOfficerId: string;
  recommendOfficerId: string;
  approveOfficerId: string;
  fromSaved: boolean;
} {
  if (typeof window !== 'undefined' && userId) {
    try {
      const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${userId}`);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<SavedOfficerSelection>;
        const cov = isValidOfficerSelection(parsed.coveringOfficerId, coveringOptions, false);
        const rec = isValidOfficerSelection(parsed.recommendOfficerId, coveringOptions, false);
        const app = isValidOfficerSelection(parsed.approveOfficerId, coveringOptions, false);
        return {
          coveringOfficerId: cov,
          recommendOfficerId: rec,
          approveOfficerId: app,
          fromSaved: Boolean(cov || rec || app),
        };
      }
    } catch {
      // Ignore storage access errors
    }
  }

  // Cross-device fallback: prefill from applicant's latest submitted leave request
  const ownReqs = existingRequests
    .filter((r) => r.userId === userId && !r.isManualEntry)
    .slice()
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  const latest = ownReqs[0];
  if (latest) {
    const cov = isValidOfficerSelection(latest.coveringOfficerId, coveringOptions, false);
    const rec = isValidOfficerSelection(latest.recommendOfficerId, coveringOptions, false);
    const app = isValidOfficerSelection(latest.approveOfficerId, coveringOptions, false);
    if (cov || rec || app) {
      return {
        coveringOfficerId: cov,
        recommendOfficerId: rec,
        approveOfficerId: app,
        fromSaved: true,
      };
    }
  }

  return {
    coveringOfficerId: '',
    recommendOfficerId: '',
    approveOfficerId: '',
    fromSaved: false,
  };
}

export function saveOfficersForUser(
  userId: string,
  selection: {
    coveringOfficerId: string;
    recommendOfficerId: string;
    approveOfficerId: string;
  }
): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    const payload: SavedOfficerSelection = {
      coveringOfficerId: selection.coveringOfficerId || '',
      recommendOfficerId: selection.recommendOfficerId || '',
      approveOfficerId: selection.approveOfficerId || '',
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(`${STORAGE_PREFIX}${userId}`, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}
