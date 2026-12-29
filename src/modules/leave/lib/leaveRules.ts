import type {
  AppointmentType,
  AttendanceRecord,
  CircularRules,
  FieldDutyEntry,
  FingerprintPolicyMode,
  HalfDayEdge,
  HolidayEntry,
  LeaveBalance,
  LeaveRequest,
  LeaveType,
  PastYearBalance,
  StaffUser,
  WorkStationType,
} from '../types/leave.ts';

export const DEFAULT_DIVISIONS: string[] = [
  'Establishments (ආයතන අංශය)',
  'Administration (පාලන අංශය)',
  'Accounts (ගිණුම් අංශය)',
  'Registrar (රෙජිස්ට්‍රාර් අංශය)',
  'Samurdhi (සමෘද්ධි අංශය)',
  'Lands (ඉඩම් අංශය)',
  'Development (සංවර්ධන අංශය)',
  'Grama Niladhari (ග්‍රාම නිලධාරී අංශය)',
  'Social Services (සමාජ සේවා අංශය)',
  'Pensions (විශ්‍රාම වැටුප් අංශය)',
];

export const DEFAULT_DESIGNATIONS: string[] = [
  'Divisional Secretary',
  'Assistant Divisional Secretary',
  'Accountant',
  'Administrative Officer',
  'Management Service Officer',
  'Development Officer',
  'Grama Niladhari',
  'Administrative Grama Niladhari',
  'Community Empowerment Officer (Praja Savibala Ganvime Niladhari)',
  'Samurdhi Development Officer',
  'Samurdhi Development Officer (Office-Based)',
  'Samurdhi Manager',
  'Samurdhi Manager (Office-Based)',
  'Social Services Officer',
  'Planning Officer',
  'ICT Assistant',
  'Office Employee Service (KKS)',
  'Driver',
];

export const DEFAULT_GN_DIVISIONS: string[] = [
  'Matara Fort',
  'Kotugoda',
  'Uyanwatta',
  'Nupe',
  'Walgama',
  'Weligampitiya',
  'Pamburana',
  'Madiha',
  'Polhena',
  'Thotamuna',
  'Kotuwegoda',
  'Hiththatiya East',
  'Hiththatiya West',
  'Welegoda',
  'Issadeen Town',
  'Pallimulla',
  'Godagama',
  'Weragampita',
  'Navimana North',
  'Navimana South',
  'Meddawatta',
  'Tudawa',
];

export function isOfficeBasedRoleText(designation: string): boolean {
  const des = (designation || '').toLowerCase();
  const isAdminGn =
    (des.includes('admin') || des.includes('paripalana') || des.includes('පරිපාලන')) &&
    (des.includes('grama') || des.includes('ග්‍රාම'));
  const isOfficeSamurdhi =
    (des.includes('office') || des.includes('karyala') || des.includes('කාර්යාල')) &&
    (des.includes('samurdhi') || des.includes('සමෘද්ධි'));
  return isAdminGn || isOfficeSamurdhi;
}

export function requiresGnDivision(
  designation: string,
  division: string,
  workStation?: WorkStationType | string
): boolean {
  if (workStation === 'OFFICE') return false;
  if (isOfficeBasedRoleText(designation)) return false;
  if (workStation === 'GN_WASAM') return true;

  const des = (designation || '').toLowerCase();
  const div = (division || '').toLowerCase();
  return (
    des.includes('grama') ||
    des.includes('praja') ||
    des.includes('empowerment') ||
    des.includes('savibala') ||
    des.includes('samurdhi') ||
    des.includes('ග්‍රාම') ||
    des.includes('ප්‍රජා') ||
    des.includes('සවිබල') ||
    des.includes('සමෘද්ධි') ||
    div.includes('grama niladhari') ||
    div.includes('samurdhi') ||
    div.includes('praja')
  );
}

export const WEEKDAY_OPTIONS: { day: number; en: string; si: string; ta: string }[] = [
  { day: 1, en: 'Monday', si: 'සඳුදා', ta: 'திங்கள்' },
  { day: 2, en: 'Tuesday', si: 'අඟහරුවාදා', ta: 'செவ்வாய்' },
  { day: 3, en: 'Wednesday', si: 'බදාදා', ta: 'புதன்' },
  { day: 4, en: 'Thursday', si: 'බ්‍රහස්පතින්දා', ta: 'வியாழன்' },
  { day: 5, en: 'Friday', si: 'සිකුරාදා', ta: 'வெள்ளி' },
];

export function getWeekdayLabel(day: number | undefined, lang: 'en' | 'si' | 'ta' = 'si'): string {
  const found = WEEKDAY_OPTIONS.find((w) => w.day === day) || WEEKDAY_OPTIONS[0];
  return lang === 'si' ? found.si : lang === 'ta' ? found.ta : found.en;
}

export interface ResolvedFingerprintPolicy {
  mode: 'DAILY' | 'WEEKLY_DAY' | 'EXEMPT';
  requiredDay?: number;
  isAuto: boolean;
  labelEn: string;
  labelSi: string;
  labelTa: string;
}

export function resolveFingerprintPolicy(
  user: Pick<StaffUser, 'designation' | 'division' | 'gnDivision' | 'role' | 'workStation' | 'fingerprintPolicy' | 'fingerprintRequiredDay'>,
  rules?: Partial<CircularRules> | null
): ResolvedFingerprintPolicy {
  const defaultWeeklyDay =
    rules?.prajaFingerprintDayOfWeek && rules.prajaFingerprintDayOfWeek >= 1 && rules.prajaFingerprintDayOfWeek <= 5
      ? rules.prajaFingerprintDayOfWeek
      : 1;
  const userWeeklyDay =
    user.fingerprintRequiredDay && user.fingerprintRequiredDay >= 1 && user.fingerprintRequiredDay <= 5
      ? user.fingerprintRequiredDay
      : defaultWeeklyDay;

  const buildResult = (
    mode: 'DAILY' | 'WEEKLY_DAY' | 'EXEMPT',
    isAuto: boolean,
    day?: number,
    reasonEn?: string,
    reasonSi?: string
  ): ResolvedFingerprintPolicy => {
    if (mode === 'EXEMPT') {
      return {
        mode,
        isAuto,
        labelEn: reasonEn || 'Exempt (No Fingerprint Machine)',
        labelSi: reasonSi || 'ඇඟිලි සලකුණු නිදහස් (භාවිත නොකරයි)',
        labelTa: 'கைரேகை விலக்கு',
      };
    }
    if (mode === 'WEEKLY_DAY') {
      const dNum = day ?? userWeeklyDay;
      return {
        mode,
        requiredDay: dNum,
        isAuto,
        labelEn: reasonEn || `Weekly Designated Day (${getWeekdayLabel(dNum, 'en')})`,
        labelSi: reasonSi || `සතියේ නම් කළ දිනය (${getWeekdayLabel(dNum, 'si')})`,
        labelTa: `வாரத்தில் குறிப்பிட்ட நாள் (${getWeekdayLabel(dNum, 'ta')})`,
      };
    }
    return {
      mode: 'DAILY',
      isAuto,
      labelEn: reasonEn || 'Daily Office Working Days',
      labelSi: reasonSi || 'සෑම කාර්යාල රාජකාරි දිනකම',
      labelTa: 'தினசரி அலுவலக வேலை நாட்கள்',
    };
  };

  if (user.role === 'SUPER_ADMIN') {
    return buildResult('EXEMPT', true, undefined, 'Divisional Secretary (Exempt)', 'ප්‍රාදේශීය ලේකම් (නිදහස්)');
  }

  const explicit = user.fingerprintPolicy as FingerprintPolicyMode | undefined;
  if (explicit && explicit !== 'AUTO') {
    return buildResult(explicit, false, explicit === 'WEEKLY_DAY' ? userWeeklyDay : undefined);
  }

  const des = (user.designation || '').toLowerCase();
  const isAdminGn =
    (des.includes('admin') || des.includes('paripalana') || des.includes('පරිපාලන')) &&
    (des.includes('grama') || des.includes('ග්‍රාම'));
  const isGramaNiladhari = !isAdminGn && (des.includes('grama') || des.includes('ග්‍රාම'));
  if (isGramaNiladhari) {
    return buildResult(
      'EXEMPT',
      true,
      undefined,
      'Grama Niladhari (Field — No Fingerprint)',
      'ග්‍රාම නිලධාරි (ඇඟිලි සලකුණු භාවිත නොකරයි)'
    );
  }

  const isPraja =
    des.includes('praja') ||
    des.includes('savibala') ||
    des.includes('empowerment') ||
    des.includes('ප්‍රජා') ||
    des.includes('සවිබල');
  if (isPraja) {
    return buildResult(
      'WEEKLY_DAY',
      true,
      userWeeklyDay,
      `Community Empowerment — Weekly Day (${getWeekdayLabel(userWeeklyDay, 'en')})`,
      `ප්‍රජා සවිබල නිලධාරි — සතියේ එක් දිනයක් (${getWeekdayLabel(userWeeklyDay, 'si')})`
    );
  }

  const isSamurdhiManager =
    (des.includes('samurdhi') || des.includes('සමෘද්ධි')) &&
    (des.includes('manager') || des.includes('කළමනාකරු'));
  if (isSamurdhiManager) {
    const isOfficeAttached =
      user.workStation === 'OFFICE' ||
      des.includes('office') ||
      des.includes('karyala') ||
      des.includes('කාර්යාල');
    if (isOfficeAttached) {
      return buildResult(
        'DAILY',
        true,
        undefined,
        'Office-Based Samurdhi Manager (Daily Fingerprint)',
        'කාර්යාලගත සමෘද්ධි කළමනාකරු (දිනපතා ඇඟිලි සලකුණු)'
      );
    }
    return buildResult(
      'EXEMPT',
      true,
      undefined,
      'GN Wasam Samurdhi Manager (No Fingerprint)',
      'ග්‍රා.නි. වසම් සමෘද්ධි කළමනාකරු (ඇඟිලි සලකුණු නැත)'
    );
  }

  return buildResult('DAILY', true);
}

export function shouldExpectFingerprintOnDate(
  user: Pick<StaffUser, 'designation' | 'division' | 'gnDivision' | 'role' | 'workStation' | 'fingerprintPolicy' | 'fingerprintRequiredDay'>,
  isoDate: string,
  holidays: HolidayEntry[],
  rules?: Partial<CircularRules> | null
): boolean {
  if (!isIsoDate(isoDate)) return false;
  if (holidays.some((h) => h.date === isoDate)) return false;
  const d = new Date(`${isoDate}T00:00:00Z`);
  const dow = d.getUTCDay();
  if (dow === 0 || dow === 6) return false;
  const policy = resolveFingerprintPolicy(user, rules);
  if (policy.mode === 'EXEMPT') return false;
  if (policy.mode === 'WEEKLY_DAY') {
    return dow === (policy.requiredDay ?? 1);
  }
  return true;
}

export function getActiveLeaveDatesSet(leaveRequests: LeaveRequest[], userId: string): Set<string> {
  const dates = new Set<string>();
  for (const r of leaveRequests) {
    if (r.userId !== userId) continue;
    if (r.status !== 'PENDING' && r.status !== 'RECOMMENDED' && r.status !== 'APPROVED') continue;
    if (!isIsoDate(r.startDate) || !isIsoDate(r.endDate)) continue;
    let cur = r.startDate;
    let guard = 0;
    while (cur <= r.endDate && guard < 400) {
      dates.add(cur);
      cur = addCalendarDays(cur, 1);
      guard += 1;
    }
  }
  return dates;
}

export function getNonFieldLeaveDatesMap(
  leaveRequests: LeaveRequest[],
  userId: string
): Map<string, LeaveRequest> {
  const map = new Map<string, LeaveRequest>();
  for (const r of leaveRequests) {
    if (r.userId !== userId) continue;
    if (r.status !== 'PENDING' && r.status !== 'RECOMMENDED' && r.status !== 'APPROVED') continue;
    if (r.leaveType === 'DUTY') continue;
    if (!isIsoDate(r.startDate) || !isIsoDate(r.endDate)) continue;
    let cur = r.startDate;
    let guard = 0;
    while (cur <= r.endDate && guard < 400) {
      if (!map.has(cur) || r.leaveType === 'HALF_DAY' || r.leaveType === 'SHORT_LEAVE') {
        map.set(cur, r);
      }
      cur = addCalendarDays(cur, 1);
      guard += 1;
    }
  }
  return map;
}

export interface MissedFingerprintSummary {
  flagged: AttendanceRecord[];
  missingDays: { date: string; reasonEn: string; reasonSi: string; reasonTa: string }[];
  fdWithoutArrival: FieldDutyEntry[];
  policy: ResolvedFingerprintPolicy;
}

export function computeUserMissedFingerprintReminders(params: {
  user: StaffUser;
  attendanceRecords: AttendanceRecord[];
  fieldDuties: FieldDutyEntry[];
  holidays: HolidayEntry[];
  leaveRequests: LeaveRequest[];
  rules?: Partial<CircularRules> | null;
  monthFilter?: string;
}): MissedFingerprintSummary {
  const { user, attendanceRecords, fieldDuties, holidays, leaveRequests, rules, monthFilter } = params;
  const policy = resolveFingerprintPolicy(user, rules);
  if (policy.mode === 'EXEMPT') {
    return { flagged: [], missingDays: [], fdWithoutArrival: [], policy };
  }

  const holidaySet = new Set(holidays.map((h) => h.date));
  const activeLeaveDates = getActiveLeaveDatesSet(leaveRequests, user.id);

  const myAttByDate = new Map<string, AttendanceRecord>();
  for (const a of attendanceRecords) {
    if (a.userId === user.id) {
      myAttByDate.set(a.date, a);
    }
  }

  const flagged = attendanceRecords
    .filter((a) => {
      if (a.userId !== user.id || !a.missedFingerprintFlag) return false;
      if (monthFilter && !a.date.startsWith(monthFilter)) return false;
      if (activeLeaveDates.has(a.date)) return false;
      return shouldExpectFingerprintOnDate(user, a.date, holidays, rules);
    })
    .sort((a, b) => b.date.localeCompare(a.date));

  const officeLoggedDates = Array.from(
    new Set(
      attendanceRecords
        .filter((a) => !monthFilter || a.date.startsWith(monthFilter))
        .map((a) => a.date)
    )
  ).sort((a, b) => b.localeCompare(a));

  const missingDays: { date: string; reasonEn: string; reasonSi: string; reasonTa: string }[] = [];
  for (const dt of officeLoggedDates) {
    if (holidaySet.has(dt) || activeLeaveDates.has(dt)) continue;
    if (!shouldExpectFingerprintOnDate(user, dt, holidays, rules)) continue;
    if (!myAttByDate.has(dt)) {
      missingDays.push({
        date: dt,
        reasonEn: 'Office fingerprint report imported for this required working day, but no punch recorded for your Staff/Fingerprint ID.',
        reasonSi: 'මෙම රාජකාරි දිනය සඳහා කාර්යාල ඇඟිලි සලකුණු වාර්තාව ඇතුළත් කර ඇති නමුත් ඔබගේ Staff / Fingerprint ID සඳහා පැමිණීම සටහන් වී නැත.',
        reasonTa: 'இந்த அலுவலக வேலை நாளில் கைரேகைப் பதிவு காணப்படவில்லை.',
      });
    }
  }

  const fdWithoutArrival = fieldDuties
    .filter((fd) => {
      if (fd.userId !== user.id) return false;
      if (monthFilter && !fd.dutyDate.startsWith(monthFilter)) return false;
      if (activeLeaveDates.has(fd.dutyDate)) return false;
      if (!shouldExpectFingerprintOnDate(user, fd.dutyDate, holidays, rules)) return false;
      return !fd.officeArrivalTime && !myAttByDate.get(fd.dutyDate)?.officeArrivalTime;
    })
    .sort((a, b) => b.dutyDate.localeCompare(a.dutyDate));

  return { flagged, missingDays, fdWithoutArrival, policy };
}

export function matchesAssignedDesignation(
  officer: { assignedDesignations?: string[]; role?: string },
  targetDesignation: string
): boolean {
  if (!officer.assignedDesignations || officer.assignedDesignations.length === 0) {
    return true;
  }
  const normTarget = (targetDesignation || '').trim().toLowerCase();
  return officer.assignedDesignations.some((d) => d.trim().toLowerCase() === normTarget);
}

export function isDivisionalSecretaryAccount(
  user: { role?: string; designation?: string } | null | undefined
): boolean {
  if (!user) return false;
  if (user.role === 'SUPER_ADMIN') return true;
  const d = (user.designation || '').trim();
  return /divisional\s*secretary/i.test(d) && !/assistant/i.test(d);
}

function normalizeLeaveEligibilityText(raw: string): string {
  return (raw || '')
    .toLowerCase()
    .replace(/[\u200b-\u200d\ufeff]/g, '')
    .replace(/ළ/g, 'ල')
    .replace(/ී/g, 'ි')
    .replace(/ේ/g, 'ෙ')
    .replace(/ෝ/g, 'ො')
    .replace(/ූ/g, 'ු')
    .replace(/ෑ/g, 'ැ')
    .replace(/[.:,/\\()\-–—]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Staff / Executive Officers (මාණ්ඩලික නිලධාරීන්) and Grama Niladharis
 * (ග්‍රාම නිලධාරීන්, including Administrative GN) perform 7-day / on-call
 * / Saturday office duty and may apply for leave on weekends and public holidays.
 */
export function isWeekendHolidayLeaveEligible(
  user?: Pick<StaffUser, 'designation' | 'division' | 'role'> | null
): boolean {
  if (!user) return false;
  if (user.role === 'SUPER_ADMIN') return true;
  const des = normalizeLeaveEligibilityText(user.designation || '');
  if (!des) return false;

  const isGramaNiladhari =
    des.includes('grama') ||
    des.includes('ග්රාම') ||
    des.includes('ග්රා නි') ||
    des.includes('ග්රානි') ||
    des.includes('கிராம உத்தியோகத்தர்') ||
    des.includes('கிராம சேவகர்') ||
    des.includes('கிராம') ||
    /\b(gn|g n|agn|a g n)\b/.test(des);
  if (isGramaNiladhari) return true;

  const isStaffOfficer =
    des.includes('divisional secretary') ||
    des.includes('assistant divisional') ||
    des.includes('asst divisional') ||
    des.includes('assistant ds') ||
    des.includes('asst ds') ||
    des.includes('asst d s') ||
    des.includes('district secretary') ||
    des.includes('additional district') ||
    des.includes('accountant') ||
    des.includes('accounts officer') ||
    des.includes('administrative officer') ||
    des.includes('assistant director') ||
    des.includes('deputy director') ||
    des.includes('planning director') ||
    /\b(director|ads|a d s|ds|d s|ao|a o|slas|slacs|slps)\b/.test(des) ||
    des.includes('engineer') ||
    des.includes('staff officer') ||
    des.includes('executive') ||
    des.includes('mandalika') ||
    des.includes('මාණ්ඩලික') ||
    des.includes('ප්රාදෙශිය ලෙකම්') ||
    des.includes('ප්රා ලෙ') ||
    des.includes('ප්රාලෙ') ||
    des.includes('සහකාර ප්රා') ||
    des.includes('දිස්ත්රික් ලෙකම්') ||
    des.includes('ගණකාධිකාර') ||
    des.includes('පරිපාලන නිලධාර') ||
    des.includes('අධ්යක්ෂ') ||
    des.includes('ඉංජිනෙරු') ||
    des.includes('ශ්රි ලංකා පරිපාලන') ||
    des.includes('பிரதேச செயலாளர்') ||
    des.includes('கணக்காளர்') ||
    des.includes('நிர்வாக அதிகாரி') ||
    des.includes('பணிப்பாளர்') ||
    des.includes('பொறியியலாளர்');

  return isStaffOfficer;
}

export const DEFAULT_CIRCULAR_RULES: CircularRules = {
  casualEntitlementPermanent: 21,
  casualEntitlementProbationMonthly: 1,
  maxConsecutiveCasualDays: 6,
  vacationEntitlementPermanent: 24,
  vacationEntitlementMinor: 14,
  vacationCarryForwardMax: 48,
  medicalEntitlementFullPay: 21,
  mcRequiredAfterDays: 2,
  shortLeaveMaxPerMonth: 2,
  shortLeaveMinutes: 90,
  maternityLeaveDays: 84,
  paternityLeaveDays: 3,
  leaveOfficerApprovalCapDays: 5,
  prajaFingerprintDayOfWeek: 1,
  circularReference: 'Establishments Code Ch. XII & PA Circulars 03/2006, 17/2014',
};

export const DEFAULT_HOLIDAYS_2026: HolidayEntry[] = [
  { id: 'hol-2026-01-03', date: '2026-01-03', name: 'Duruthu Full Moon Poya Day', nameSi: 'දුරුතු පුර පසළොස්වක පෝය දිනය', category: 'POYA' },
  { id: 'hol-2026-01-15', date: '2026-01-15', name: 'Tamil Thai Pongal Day', nameSi: 'තෛපොංගල් දිනය', category: 'PUBLIC' },
  { id: 'hol-2026-02-01', date: '2026-02-01', name: 'Navam Full Moon Poya Day', nameSi: 'නවම් පුර පසළොස්වක පෝය දිනය', category: 'POYA' },
  { id: 'hol-2026-02-04', date: '2026-02-04', name: 'National Independence Day', nameSi: 'ජාතික නිදහස් දිනය', category: 'PUBLIC' },
  { id: 'hol-2026-02-15', date: '2026-02-15', name: 'Mahasivarathri Day', nameSi: 'මහා ශිවරාත්‍රී දිනය', category: 'PUBLIC' },
  { id: 'hol-2026-03-02', date: '2026-03-02', name: 'Medin Full Moon Poya Day', nameSi: 'මැදින් පුර පසළොස්වක පෝය දිනය', category: 'POYA' },
  { id: 'hol-2026-03-21', date: '2026-03-21', name: 'Id-Ul-Fitr (Ramazan Festival)', nameSi: 'ඊදුල් ෆිත්ර් (රාමසාන් උත්සවය)', category: 'PUBLIC' },
  { id: 'hol-2026-04-01', date: '2026-04-01', name: 'Bak Full Moon Poya Day', nameSi: 'බක් පුර පසළොස්වක පෝය දිනය', category: 'POYA' },
  { id: 'hol-2026-04-03', date: '2026-04-03', name: 'Good Friday', nameSi: 'මහ සිකුරාදා දිනය', category: 'PUBLIC' },
  { id: 'hol-2026-04-13', date: '2026-04-13', name: 'Day Prior to Sinhala & Tamil New Year', nameSi: 'සිංහල හා දෙමළ අලුත් අවුරුදු පෙර දිනය', category: 'PUBLIC' },
  { id: 'hol-2026-04-14', date: '2026-04-14', name: 'Sinhala & Tamil New Year Day', nameSi: 'සිංහල හා දෙමළ අලුත් අවුරුදු දිනය', category: 'PUBLIC' },
  { id: 'hol-2026-05-01', date: '2026-05-01', name: 'May Day & Vesak Full Moon Poya Day', nameSi: 'මැයි දිනය හා වෙසක් පුර පෝය', category: 'POYA' },
  { id: 'hol-2026-05-02', date: '2026-05-02', name: 'Day Following Vesak Full Moon Poya Day', nameSi: 'වෙසක් පෝයට පසු දිනය', category: 'PUBLIC' },
  { id: 'hol-2026-05-28', date: '2026-05-28', name: 'Id-Ul-Alha (Hadji Festival)', nameSi: 'ඊදුල් අල්හා (හජ් උත්සවය)', category: 'PUBLIC' },
  { id: 'hol-2026-05-30', date: '2026-05-30', name: 'Adhi Poson Full Moon Poya Day', nameSi: 'අධි පොසොන් පුර පසළොස්වක පෝය', category: 'POYA' },
  { id: 'hol-2026-06-29', date: '2026-06-29', name: 'Poson Full Moon Poya Day', nameSi: 'පොසොන් පුර පසළොස්වක පෝය දිනය', category: 'POYA' },
  { id: 'hol-2026-07-29', date: '2026-07-29', name: 'Esala Full Moon Poya Day', nameSi: 'ඇසළ පුර පසළොස්වක පෝය දිනය', category: 'POYA' },
  { id: 'hol-2026-08-26', date: '2026-08-26', name: 'Milad-Un-Nabi (Holy Prophet Birthday)', nameSi: 'නබි නායක තුමාගේ උපන් දිනය', category: 'PUBLIC' },
  { id: 'hol-2026-08-27', date: '2026-08-27', name: 'Nikini Full Moon Poya Day', nameSi: 'නිකිණි පුර පසළොස්වක පෝය දිනය', category: 'POYA' },
  { id: 'hol-2026-09-26', date: '2026-09-26', name: 'Binara Full Moon Poya Day', nameSi: 'බිනර පුර පසළොස්වක පෝය දිනය', category: 'POYA' },
  { id: 'hol-2026-10-25', date: '2026-10-25', name: 'Vap Full Moon Poya Day', nameSi: 'වප් පුර පසළොස්වක පෝය දිනය', category: 'POYA' },
  { id: 'hol-2026-11-08', date: '2026-11-08', name: 'Deepavali Festival Day', nameSi: 'දීපවාලි උත්සව දිනය', category: 'PUBLIC' },
  { id: 'hol-2026-11-24', date: '2026-11-24', name: 'Il Full Moon Poya Day', nameSi: 'ඉල් පුර පසළොස්වක පෝය දිනය', category: 'POYA' },
  { id: 'hol-2026-12-23', date: '2026-12-23', name: 'Unduvap Full Moon Poya Day', nameSi: 'උඳුවප් පුර පසළොස්වක පෝය දිනය', category: 'POYA' },
  { id: 'hol-2026-12-25', date: '2026-12-25', name: 'Christmas Day', nameSi: 'නත්තල් දිනය', category: 'PUBLIC' },
];

// Official Sri Lanka Public, Bank & Full Moon Poya Holidays — 2027 (Extraordinary Gazette No. 2493/05)
export const DEFAULT_HOLIDAYS_2027: HolidayEntry[] = [
  { id: 'hol-2027-01-15', date: '2027-01-15', name: 'Tamil Thai Pongal Day', nameSi: 'තෛපොංගල් දිනය', category: 'PUBLIC' },
  { id: 'hol-2027-01-22', date: '2027-01-22', name: 'Duruthu Full Moon Poya Day', nameSi: 'දුරුතු පුර පසළොස්වක පෝය දිනය', category: 'POYA' },
  { id: 'hol-2027-02-04', date: '2027-02-04', name: 'National Independence Day', nameSi: 'ජාතික නිදහස් දිනය', category: 'PUBLIC' },
  { id: 'hol-2027-02-20', date: '2027-02-20', name: 'Navam Full Moon Poya Day', nameSi: 'නවම් පුර පසළොස්වක පෝය දිනය', category: 'POYA' },
  { id: 'hol-2027-03-06', date: '2027-03-06', name: 'Mahasivarathri Day', nameSi: 'මහා ශිවරාත්‍රී දිනය', category: 'PUBLIC' },
  { id: 'hol-2027-03-10', date: '2027-03-10', name: 'Id-Ul-Fitr (Ramazan Festival)', nameSi: 'ඊදුල් ෆිත්ර් (රාමසාන් උත්සවය)', category: 'PUBLIC' },
  { id: 'hol-2027-03-22', date: '2027-03-22', name: 'Medin Full Moon Poya Day', nameSi: 'මැදින් පුර පසළොස්වක පෝය දිනය', category: 'POYA' },
  { id: 'hol-2027-03-26', date: '2027-03-26', name: 'Good Friday', nameSi: 'මහ සිකුරාදා දිනය', category: 'PUBLIC' },
  { id: 'hol-2027-04-13', date: '2027-04-13', name: 'Day Prior to Sinhala & Tamil New Year', nameSi: 'සිංහල හා දෙමළ අලුත් අවුරුදු පෙර දිනය', category: 'PUBLIC' },
  { id: 'hol-2027-04-14', date: '2027-04-14', name: 'Sinhala & Tamil New Year Day', nameSi: 'සිංහල හා දෙමළ අලුත් අවුරුදු දිනය', category: 'PUBLIC' },
  { id: 'hol-2027-04-20', date: '2027-04-20', name: 'Bak Full Moon Poya Day', nameSi: 'බක් පුර පසළොස්වක පෝය දිනය', category: 'POYA' },
  { id: 'hol-2027-05-01', date: '2027-05-01', name: 'May Day', nameSi: 'මැයි දිනය (ජාත්‍යන්තර කම්කරු දිනය)', category: 'PUBLIC' },
  { id: 'hol-2027-05-17', date: '2027-05-17', name: 'Id-Ul-Alha (Hadji Festival)', nameSi: 'ඊදුල් අල්හා (හජ් උත්සවය)', category: 'PUBLIC' },
  { id: 'hol-2027-05-19', date: '2027-05-19', name: 'Vesak Full Moon Poya Day', nameSi: 'වෙසක් පුර පසළොස්වක පෝය දිනය', category: 'POYA' },
  { id: 'hol-2027-05-20', date: '2027-05-20', name: 'Day Following Vesak Full Moon Poya Day', nameSi: 'වෙසක් පෝයට පසු දිනය', category: 'PUBLIC' },
  { id: 'hol-2027-06-18', date: '2027-06-18', name: 'Poson Full Moon Poya Day', nameSi: 'පොසොන් පුර පසළොස්වක පෝය දිනය', category: 'POYA' },
  { id: 'hol-2027-07-18', date: '2027-07-18', name: 'Esala Full Moon Poya Day', nameSi: 'ඇසළ පුර පසළොස්වක පෝය දිනය', category: 'POYA' },
  { id: 'hol-2027-08-15', date: '2027-08-15', name: 'Milad-Un-Nabi (Holy Prophet Birthday)', nameSi: 'නබි නායක තුමාගේ උපන් දිනය', category: 'PUBLIC' },
  { id: 'hol-2027-08-16', date: '2027-08-16', name: 'Nikini Full Moon Poya Day', nameSi: 'නිකිණි පුර පසළොස්වක පෝය දිනය', category: 'POYA' },
  { id: 'hol-2027-09-15', date: '2027-09-15', name: 'Binara Full Moon Poya Day', nameSi: 'බිනර පුර පසළොස්වක පෝය දිනය', category: 'POYA' },
  { id: 'hol-2027-10-15', date: '2027-10-15', name: 'Vap Full Moon Poya Day', nameSi: 'වප් පුර පසළොස්වක පෝය දිනය', category: 'POYA' },
  { id: 'hol-2027-10-28', date: '2027-10-28', name: 'Deepavali Festival Day', nameSi: 'දීපවාලි උත්සව දිනය', category: 'PUBLIC' },
  { id: 'hol-2027-11-13', date: '2027-11-13', name: 'Il Full Moon Poya Day', nameSi: 'ඉල් පුර පසළොස්වක පෝය දිනය', category: 'POYA' },
  { id: 'hol-2027-12-13', date: '2027-12-13', name: 'Unduvap Full Moon Poya Day', nameSi: 'උඳුවප් පුර පසළොස්වක පෝය දිනය', category: 'POYA' },
  { id: 'hol-2027-12-25', date: '2027-12-25', name: 'Christmas Day', nameSi: 'නත්තල් දිනය', category: 'PUBLIC' },
];

export const DEFAULT_HOLIDAYS: HolidayEntry[] = [
  ...DEFAULT_HOLIDAYS_2026,
  ...DEFAULT_HOLIDAYS_2027,
];

/**
 * Merges stored holidays with bundled gazetted defaults for any year that has
 * no entries yet (e.g. legacy 2026-only configs automatically gain 2027 holidays
 * without overwriting manual edits inside years that already exist).
 */
export function mergeWithDefaultHolidays(existing?: HolidayEntry[] | null): HolidayEntry[] {
  const list = Array.isArray(existing) ? existing.filter((h) => h && h.date) : [];
  if (list.length === 0) return [...DEFAULT_HOLIDAYS];

  const byDate = new Map<string, HolidayEntry>();
  const coveredYears = new Set<string>();
  for (const h of list) {
    byDate.set(h.date, h);
    const yr = h.date.slice(0, 4);
    if (/^\d{4}$/.test(yr)) coveredYears.add(yr);
  }
  for (const dh of DEFAULT_HOLIDAYS) {
    const yr = dh.date.slice(0, 4);
    if (!coveredYears.has(yr) && !byDate.has(dh.date)) {
      byDate.set(dh.date, dh);
    }
  }
  return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
}

export function createInitialBalance(
  appointmentType: AppointmentType,
  rules: CircularRules,
  year: number = new Date().getFullYear(),
  carriedForward = 0
): LeaveBalance {
  const casualAllocated =
    appointmentType === 'PERMANENT'
      ? rules.casualEntitlementPermanent
      : appointmentType === 'PRIMARY_MINOR'
        ? rules.casualEntitlementPermanent
        : 12;

  const vacationAllocated =
    appointmentType === 'PERMANENT'
      ? rules.vacationEntitlementPermanent
      : appointmentType === 'PRIMARY_MINOR'
        ? rules.vacationEntitlementMinor
        : 0;

  const medicalAllocated =
    appointmentType === 'PERMANENT' || appointmentType === 'PRIMARY_MINOR'
      ? rules.medicalEntitlementFullPay
      : 7;

  return {
    year,
    casualAllocated,
    casualUsed: 0,
    vacationAllocated,
    vacationCarriedForward: Math.min(carriedForward, rules.vacationCarryForwardMax),
    vacationUsed: 0,
    medicalAllocated,
    medicalUsed: 0,
    dutyUsed: 0,
    noPayUsed: 0,
    specialUsed: 0,
  };
}

export function splitMonthsAndDays(totalDays: number): { months: number; days: number } {
  if (!Number.isFinite(totalDays) || totalDays <= 0) return { months: 0, days: 0 };
  if (totalDays >= 30) {
    const months = Math.floor(totalDays / 30);
    const days = Number((totalDays % 30).toFixed(1));
    return { months, days };
  }
  return { months: 0, days: Number(totalDays.toFixed(1)) };
}

export function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export function addCalendarDays(isoDate: string, days: number): string {
  if (!isIsoDate(isoDate)) return isoDate;
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function getLastLeaveDateBeforeReturn(
  startDate: string,
  returnToServiceDate: string,
  leaveType?: LeaveType,
  halfDayEdge?: HalfDayEdge
): string {
  if (!isIsoDate(startDate)) return startDate;
  if (leaveType === 'HALF_DAY' || leaveType === 'SHORT_LEAVE') {
    return startDate;
  }
  if (!isIsoDate(returnToServiceDate)) return startDate;
  if (normalizeHalfDayEdge(leaveType || 'CASUAL', halfDayEdge) === 'END_MORNING') {
    if (returnToServiceDate < startDate) return '';
    return returnToServiceDate;
  }
  if (returnToServiceDate <= startDate) return '';
  return addCalendarDays(returnToServiceDate, -1);
}

export function getDefaultReturnToServiceDate(
  endDate: string,
  leaveType?: LeaveType,
  halfDayEdge?: HalfDayEdge
): string {
  if (!isIsoDate(endDate)) return endDate;
  if (
    leaveType === 'HALF_DAY' ||
    leaveType === 'SHORT_LEAVE' ||
    normalizeHalfDayEdge(leaveType || 'CASUAL', halfDayEdge) === 'END_MORNING'
  ) {
    return endDate;
  }
  return addCalendarDays(endDate, 1);
}

export function getPastYearsList(referenceYear: number = new Date().getFullYear(), count = 5): number[] {
  const years: number[] = [];
  for (let i = count; i >= 1; i -= 1) {
    years.push(referenceYear - i);
  }
  return years;
}

export function getDefaultPastYearBalance(
  year: number,
  appointmentType: AppointmentType,
  rules: CircularRules
): PastYearBalance {
  const casualAllocated =
    appointmentType === 'PERMANENT' || appointmentType === 'PRIMARY_MINOR'
      ? rules.casualEntitlementPermanent
      : 12;
  const vacationAllocated =
    appointmentType === 'PERMANENT'
      ? rules.vacationEntitlementPermanent
      : appointmentType === 'PRIMARY_MINOR'
        ? rules.vacationEntitlementMinor
        : 0;
  return {
    year,
    casualAllocated,
    casualUsed: 0,
    vacationAllocated,
    vacationUsed: 0,
  };
}

export function supportsHalfDayEdge(leaveType: LeaveType): boolean {
  return (
    leaveType !== 'HALF_DAY' &&
    leaveType !== 'SHORT_LEAVE' &&
    leaveType !== 'MATERNITY' &&
    leaveType !== 'PATERNITY'
  );
}

export function normalizeHalfDayEdge(leaveType: LeaveType, edge?: HalfDayEdge | string): HalfDayEdge {
  if (!supportsHalfDayEdge(leaveType)) return 'NONE';
  if (edge === 'START_AFTERNOON' || edge === 'END_MORNING') return edge;
  return 'NONE';
}

export function calculateWorkingDays(
  startDate: string,
  endDate: string,
  leaveType: LeaveType,
  holidays: HolidayEntry[],
  halfDayEdge: HalfDayEdge = 'NONE',
  includeNonWorkingDays = false
): number {
  if (!isIsoDate(startDate) || !isIsoDate(endDate)) return 0;
  if (endDate < startDate) return 0;

  if (leaveType === 'SHORT_LEAVE') {
    return 0;
  }

  const holidaySet = new Set(holidays.map((h) => h.date));

  if (leaveType === 'HALF_DAY') {
    if (!includeNonWorkingDays) {
      const d = new Date(`${startDate}T00:00:00Z`);
      const dayOfWeek = d.getUTCDay();
      if (dayOfWeek === 0 || dayOfWeek === 6 || holidaySet.has(startDate)) {
        return 0;
      }
    }
    return 0.5;
  }

  let count = 0;
  const current = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);

  let safety = 0;
  while (current <= end && safety < 400) {
    const dayOfWeek = current.getUTCDay();
    const iso = current.toISOString().slice(0, 10);
    if (includeNonWorkingDays || (dayOfWeek !== 0 && dayOfWeek !== 6 && !holidaySet.has(iso))) {
      count += 1;
    }
    current.setUTCDate(current.getUTCDate() + 1);
    safety += 1;
  }

  const safeEdge = normalizeHalfDayEdge(leaveType, halfDayEdge);
  if (count >= 1 && (safeEdge === 'START_AFTERNOON' || safeEdge === 'END_MORNING')) {
    return Number((count - 0.5).toFixed(1));
  }

  return count;
}

export function countShortLeavesInMonth(
  requests: LeaveRequest[],
  userId: string,
  dateStr: string
): number {
  const monthPrefix = dateStr.slice(0, 7);
  return requests.filter(
    (r) =>
      r.userId === userId &&
      r.leaveType === 'SHORT_LEAVE' &&
      r.startDate.startsWith(monthPrefix) &&
      (r.status === 'PENDING' || r.status === 'RECOMMENDED' || r.status === 'APPROVED')
  ).length;
}

export function hasDateOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return aStart <= bEnd && bStart <= aEnd;
}

export interface LeaveValidationResult {
  valid: boolean;
  workingDays: number;
  requiresMc: boolean;
  requiresSuperAdmin: boolean;
  warnings: string[];
  errors: string[];
}

export function validateLeaveAgainstCode(params: {
  user: StaffUser;
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  halfDayEdge?: HalfDayEdge;
  balanceImpact?: 'VACATION' | 'NO_PAY';
  medicalCertRef?: string;
  hasMedicalLetter?: boolean;
  coveringOfficerId?: string;
  existingRequests: LeaveRequest[];
  allUsers: StaffUser[];
  holidays: HolidayEntry[];
  rules: CircularRules;
}): LeaveValidationResult {
  const {
    user,
    leaveType,
    startDate,
    endDate,
    halfDayEdge,
    balanceImpact,
    medicalCertRef,
    hasMedicalLetter,
    coveringOfficerId,
    existingRequests,
    allUsers,
    holidays,
    rules,
  } = params;

  const errors: string[] = [];
  const warnings: string[] = [];

  if (!isIsoDate(startDate) || !isIsoDate(endDate)) {
    errors.push('Valid start and end dates (YYYY-MM-DD) are required.');
    return { valid: false, workingDays: 0, requiresMc: false, requiresSuperAdmin: false, warnings, errors };
  }

  if (endDate < startDate) {
    errors.push('End date cannot be earlier than start date.');
    return { valid: false, workingDays: 0, requiresMc: false, requiresSuperAdmin: false, warnings, errors };
  }

  if ((leaveType === 'HALF_DAY' || leaveType === 'SHORT_LEAVE') && startDate !== endDate) {
    errors.push('Half-day and Short Leave applications must be for a single calendar date.');
  }

  const allowNonWorkingDays = isWeekendHolidayLeaveEligible(user);
  const safeEdge = normalizeHalfDayEdge(leaveType, halfDayEdge);
  const holidaySetForEdge = new Set(holidays.map((h) => h.date));
  const isWorkingDate = (iso: string): boolean => {
    const d = new Date(`${iso}T00:00:00Z`);
    const dow = d.getUTCDay();
    return dow !== 0 && dow !== 6 && !holidaySetForEdge.has(iso);
  };

  if (!allowNonWorkingDays) {
    if (safeEdge === 'START_AFTERNOON' && !isWorkingDate(startDate)) {
      errors.push('Start date for afternoon half-day falls on a weekend or public holiday.');
    } else if (safeEdge === 'END_MORNING' && !isWorkingDate(endDate)) {
      errors.push('Return date (morning half-day before reporting afternoon) falls on a weekend or public holiday.');
    }
  }

  const workingDays = calculateWorkingDays(
    startDate,
    endDate,
    leaveType,
    holidays,
    safeEdge,
    allowNonWorkingDays
  );

  if (leaveType !== 'SHORT_LEAVE' && workingDays <= 0) {
    errors.push('Selected date range contains zero working days (weekends/public holidays excluded).');
  } else if (allowNonWorkingDays) {
    let includesNonWorking = false;
    const scan = new Date(`${startDate}T00:00:00Z`);
    const scanEnd = new Date(`${endDate}T00:00:00Z`);
    let guard = 0;
    while (scan <= scanEnd && guard < 400) {
      if (!isWorkingDate(scan.toISOString().slice(0, 10))) {
        includesNonWorking = true;
        break;
      }
      scan.setUTCDate(scan.getUTCDate() + 1);
      guard += 1;
    }
    if (includesNonWorking) {
      warnings.push(
        'Includes weekend/public holiday date(s), counted under Staff Officer / Grama Niladhari leave schedule.'
      );
    }
  }

  // Check overlapping active requests for the applicant
  const applicantOverlap = existingRequests.find(
    (r) =>
      r.userId === user.id &&
      (r.status === 'PENDING' || r.status === 'RECOMMENDED' || r.status === 'APPROVED') &&
      hasDateOverlap(startDate, endDate, r.startDate, r.endDate)
  );
  if (applicantOverlap) {
    errors.push(`Overlaps with your existing ${applicantOverlap.leaveType} request (${applicantOverlap.refNumber}).`);
  }

  // Check Covering Officer conflicts
  if (coveringOfficerId) {
    const coverUser = allUsers.find((u) => u.id === coveringOfficerId && u.active);
    if (!coverUser) {
      errors.push('Selected covering officer is invalid or inactive.');
    } else if (coverUser.id === user.id) {
      errors.push('You cannot nominate yourself as Covering Officer.');
    } else {
      const coverOnLeave = existingRequests.find(
        (r) =>
          r.userId === coverUser.id &&
          (r.status === 'PENDING' || r.status === 'RECOMMENDED' || r.status === 'APPROVED') &&
          hasDateOverlap(startDate, endDate, r.startDate, r.endDate)
      );
      if (coverOnLeave) {
        errors.push(`Covering officer ${coverUser.fullName} has a leave request during those dates (${coverOnLeave.refNumber}).`);
      }
    }
  } else if (leaveType !== 'SHORT_LEAVE' && leaveType !== 'DUTY') {
    warnings.push('No Covering Officer nominated. Division head may request cover assignment.');
  }

  const bal = user.balance;
  const casualRemaining = Math.max(0, bal.casualAllocated - bal.casualUsed);
  const vacationRemaining = Math.max(0, bal.vacationAllocated + bal.vacationCarriedForward - bal.vacationUsed);
  const medicalRemaining = Math.max(0, bal.medicalAllocated - bal.medicalUsed);

  let requiresMc = false;
  let requiresSuperAdmin = false;

  if (leaveType === 'CASUAL' || leaveType === 'HALF_DAY') {
    if (workingDays > casualRemaining) {
      errors.push(`Insufficient Casual Leave balance (${casualRemaining} days remaining, requested ${workingDays}).`);
    }
    if (workingDays > rules.maxConsecutiveCasualDays) {
      requiresSuperAdmin = true;
      warnings.push(
        `Exceeds standard ${rules.maxConsecutiveCasualDays}-day consecutive casual limit (Establishments Code Ch. XII). Requires Divisional Secretary approval.`
      );
    }
  } else if (leaveType === 'VACATION') {
    if (user.appointmentType === 'PROBATION' || user.appointmentType === 'CONTRACT') {
      warnings.push('Probationary/Contract officers require special Divisional Secretary sanction for Vacation Leave.');
      requiresSuperAdmin = true;
    }
    if (workingDays > vacationRemaining) {
      errors.push(`Insufficient Vacation Leave balance (${vacationRemaining} days remaining, requested ${workingDays}).`);
    }
  } else if (leaveType === 'MEDICAL') {
    if (workingDays > rules.mcRequiredAfterDays) {
      requiresMc = true;
      const hasMcRef = Boolean(medicalCertRef && medicalCertRef.trim().length >= 3);
      if (!hasMcRef && !hasMedicalLetter) {
        errors.push(
          `Doctor Letter / Medical Certificate attachment or MC reference is mandatory for Medical Leave exceeding ${rules.mcRequiredAfterDays} consecutive working days (Establishments Code Ch. XII).`
        );
      }
    }
    if (workingDays > medicalRemaining) {
      requiresSuperAdmin = true;
      warnings.push(
        `Requested ${workingDays} days exceeds full-pay Medical Leave balance (${medicalRemaining} days). Excess requires Divisional Secretary half-pay/no-pay sanction.`
      );
    }
  } else if (leaveType === 'SHORT_LEAVE') {
    const usedThisMonth = countShortLeavesInMonth(existingRequests, user.id, startDate);
    if (usedThisMonth >= rules.shortLeaveMaxPerMonth) {
      errors.push(`Monthly Short Leave limit reached (${rules.shortLeaveMaxPerMonth} per calendar month).`);
    }
  } else if (leaveType === 'MATERNITY') {
    requiresSuperAdmin = true;
    if (workingDays > rules.maternityLeaveDays) {
      errors.push(`Full-pay Maternity Leave cannot exceed ${rules.maternityLeaveDays} working days per confinement.`);
    }
  } else if (leaveType === 'PATERNITY') {
    requiresSuperAdmin = true;
    if (workingDays > rules.paternityLeaveDays) {
      errors.push(`Paternity Leave under PA Circular 03/2006 cannot exceed ${rules.paternityLeaveDays} working days.`);
    }
  } else if (leaveType === 'NO_PAY' || leaveType === 'HALF_PAY') {
    requiresSuperAdmin = true;
    warnings.push('Half-Pay and No-Pay Leave require Divisional Secretary authorization.');
  } else if (leaveType === 'LAPSED') {
    requiresSuperAdmin = true;
    warnings.push('Lapsed Vacation Leave requires Divisional Secretary / Leave Officer verification.');
  } else if (leaveType === 'FOREIGN' || leaveType === 'LOCAL') {
    requiresSuperAdmin = true;
    const impact = balanceImpact === 'NO_PAY' ? 'NO_PAY' : 'VACATION';
    if (impact === 'VACATION' && workingDays > vacationRemaining) {
      warnings.push(
        `Requested ${workingDays} days exceeds remaining Vacation Leave balance (${vacationRemaining} days). Written Divisional Secretary No-Pay sanction may apply.`
      );
    }
    warnings.push(
      leaveType === 'FOREIGN'
        ? 'Foreign Leave (විදේශීය නිවාඩු — Establishments Code Ch. XII): Requires Divisional Secretary written sanction (deducted from Vacation or No-Pay). Leave Officer can record written approval directly.'
        : 'Local Study / Training / Special Leave (දේශීය නිවාඩු): Requires Divisional Secretary written sanction (deducted from Vacation or No-Pay). Leave Officer can record written approval directly.'
    );
  } else if (leaveType === 'LIEU') {
    warnings.push(
      'Lieu Leave (Establishments Code Ch. XII §25): Approved directly by the Leave Officer (Super Admin approval not required). Please state the authorized Public Holiday / Weekend duty date(s) in the reason.'
    );
  }

  if (workingDays > rules.leaveOfficerApprovalCapDays && leaveType !== 'LIEU') {
    requiresSuperAdmin = true;
    warnings.push(
      `Leave exceeding ${rules.leaveOfficerApprovalCapDays} working days is routed to Divisional Secretary after Leave Officer recommendation.`
    );
  }

  return {
    valid: errors.length === 0,
    workingDays,
    requiresMc,
    requiresSuperAdmin,
    warnings,
    errors,
  };
}
