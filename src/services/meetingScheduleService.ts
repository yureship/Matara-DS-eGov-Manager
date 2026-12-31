import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  AnnualMeetingSchedule,
  DEFAULT_MEETING_SCHEDULE_2027,
  MeetingScheduleRow,
} from '../data/meetingSchedule2027';

function buildScheduleDocId(officeId: string, year: number): string {
  const safeOffice = String(officeId || 'MATARA_KS').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48);
  return `${safeOffice}_${year}`;
}

export async function loadMeetingSchedule(
  officeId: string,
  districtId: string,
  year: number
): Promise<AnnualMeetingSchedule> {
  const docId = buildScheduleDocId(officeId, year);
  try {
    const snap = await getDoc(doc(db, 'meeting_schedules', docId));
    if (snap.exists()) {
      const data = snap.data() as Omit<AnnualMeetingSchedule, 'id'>;
      return {
        id: snap.id,
        officeId: data.officeId || officeId,
        districtId: data.districtId || districtId,
        year: Number(data.year) || year,
        titleSi: data.titleSi || `${year} වර්ෂයේ මාසික රැස්වීම් කාලසටහන`,
        officeLabelSi: data.officeLabelSi || 'දිස්ත්‍රික් ලේකම් කාර්යාලය, මාතර',
        noteSi: data.noteSi || '',
        signatorySi: data.signatorySi || '',
        signedDate: data.signedDate || '',
        rows: Array.isArray(data.rows) ? data.rows : [],
        updatedByUid: data.updatedByUid,
        updatedAt: data.updatedAt,
      };
    }
  } catch (err) {
    console.warn('Could not fetch meeting schedule, falling back to baseline if 2027:', err);
  }

  if (year === 2027) {
    return {
      id: docId,
      officeId,
      districtId,
      ...DEFAULT_MEETING_SCHEDULE_2027,
      rows: DEFAULT_MEETING_SCHEDULE_2027.rows.map((r) => ({ ...r, months: { ...r.months } })),
    };
  }

  return {
    id: docId,
    officeId,
    districtId,
    year,
    titleSi: `${year} වර්ෂයේ මාසික රැස්වීම් කාලසටහන`,
    officeLabelSi: 'දිස්ත්‍රික් ලේකම් කාර්යාලය, මාතර',
    noteSi:
      'සැලකිය යුතුයි :- ඉහත රැස්වීම් දින රාජකාරී අවශ්‍යතාවයන් අනුව වෙනස් වුවහොත්, ඒ බව කල් ඇතිව දැනුම්දීමට කටයුතු කරනු ලැබේ.',
    signatorySi: '',
    signedDate: '',
    rows: [],
  };
}

export async function saveMeetingSchedule(
  schedule: AnnualMeetingSchedule,
  actorUid: string
): Promise<AnnualMeetingSchedule> {
  const docId = buildScheduleDocId(schedule.officeId, schedule.year);
  const cleanRows: MeetingScheduleRow[] = (schedule.rows || []).slice(0, 80).map((r, idx) => {
    const cleanMonths: Record<string, string> = {};
    for (let m = 1; m <= 12; m += 1) {
      const k = String(m);
      const val = String(r.months?.[k] || '').trim().slice(0, 20);
      if (val) cleanMonths[k] = val;
    }
    return {
      id: String(r.id || `row_${idx + 1}`).slice(0, 48),
      groupNo: String(r.groupNo || '').trim().slice(0, 16),
      committee: String(r.committee || '').trim().slice(0, 200),
      time: String(r.time || '').trim().slice(0, 60),
      months: cleanMonths,
    };
  });

  const payload = {
    officeId: String(schedule.officeId).slice(0, 64),
    districtId: String(schedule.districtId || '').slice(0, 64),
    year: Math.max(2020, Math.min(2050, Math.round(Number(schedule.year) || 2027))),
    titleSi: String(schedule.titleSi || '').trim().slice(0, 200),
    officeLabelSi: String(schedule.officeLabelSi || '').trim().slice(0, 200),
    noteSi: String(schedule.noteSi || '').trim().slice(0, 500),
    signatorySi: String(schedule.signatorySi || '').trim().slice(0, 200),
    signedDate: String(schedule.signedDate || '').trim().slice(0, 30),
    rows: cleanRows,
    updatedByUid: actorUid,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'meeting_schedules', docId), payload);
    return { id: docId, ...payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `meeting_schedules/${docId}`);
    throw err;
  }
}
