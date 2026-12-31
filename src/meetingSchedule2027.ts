export interface MeetingScheduleRow {
  id: string;
  groupNo: string;
  committee: string;
  time: string;
  /** Key = '1'..'12' (Jan..Dec), value = comma-separated day numbers e.g. "12" */
  months: Record<string, string>;
}

export interface AnnualMeetingSchedule {
  id: string;
  officeId: string;
  districtId: string;
  year: number;
  titleSi: string;
  officeLabelSi: string;
  noteSi: string;
  signatorySi: string;
  signedDate: string;
  rows: MeetingScheduleRow[];
  updatedByUid?: string;
  updatedAt?: unknown;
}

export const MEETING_MONTH_LABELS_SI = [
  'ජන',
  'පෙබ',
  'මාර්තු',
  'අප්‍රේල්',
  'මැයි',
  'ජුනි',
  'ජුලි',
  'අගෝ',
  'සැප්',
  'ඔක්',
  'නොවැ',
  'දෙසැ',
] as const;

export const DEFAULT_MEETING_SCHEDULE_2027: Omit<AnnualMeetingSchedule, 'id' | 'officeId' | 'districtId'> = {
  year: 2027,
  titleSi: '2027 වර්ෂයේ මාසික රැස්වීම් කාලසටහන',
  officeLabelSi: 'දිස්ත්‍රික් ලේකම් කාර්යාලය, මාතර',
  noteSi: 'සැලකිය යුතුයි :- ඉහත රැස්වීම් දින රාජකාරී අවශ්‍යතාවයන් අනුව වෙනස් වුවහොත්, ඒ බව කල් ඇතිව දැනුම්දීමට කටයුතු කරනු ලැබේ.',
  signatorySi: 'ඕ. වී. චන්දන තිලකරත්න, දිස්ත්‍රික් ලේකම් / දිසාපති, මාතර.',
  signedDate: '2026-12-31',
  rows: [
    {
      id: 'm01_a',
      groupNo: '01',
      committee: 'දිස්ත්‍රික් කෘෂිකර්ම කමිටුව',
      time: 'පෙ.ව. 9.30',
      months: { '1': '12', '2': '09', '3': '09', '4': '09', '5': '11', '6': '15', '7': '13', '8': '10', '9': '14', '10': '12', '11': '09', '12': '14' },
    },
    {
      id: 'm01_b',
      groupNo: '01',
      committee: 'ඉඩම් පරිහරණ සැලසුම් කමිටුව',
      time: 'ප.ව. 12.30',
      months: { '2': '09', '5': '11', '8': '10', '11': '09' },
    },
    {
      id: 'm01_c',
      groupNo: '01',
      committee: 'දිස්ත්‍රික් පරිසර කමිටුව / ජල කමිටුව',
      time: 'ප.ව. 2.30',
      months: { '1': '12', '3': '09', '5': '11', '7': '13', '9': '14', '11': '09' },
    },
    {
      id: 'm02_a',
      groupNo: '02',
      committee: 'භූ සම්පත් කැණීම් පිළිබඳ දිස්ත්‍රික් අධීක්ෂණ කමිටුව',
      time: 'පෙ.ව. 9.00',
      months: { '1': '21', '2': '18', '3': '18', '4': '22', '5': '21', '6': '17', '7': '22', '8': '19', '9': '23', '10': '21', '11': '18', '12': '23' },
    },
    {
      id: 'm02_b',
      groupNo: '02',
      committee: 'ප්‍රාදේශීය ලේකම් සාකච්ඡාව',
      time: 'පෙ.ව. 9.30',
      months: { '1': '21', '2': '18', '3': '18', '4': '22', '5': '21', '6': '17', '7': '22', '8': '19', '9': '23', '10': '21', '11': '18', '12': '23' },
    },
    {
      id: 'm02_c',
      groupNo: '02',
      committee: 'දිස්ත්‍රික් නිවාස කමිටුව',
      time: 'ප.ව. 2.00',
      months: { '1': '21', '2': '18', '3': '18', '4': '22', '5': '21', '6': '17', '7': '22', '8': '19', '9': '23', '10': '21', '11': '18', '12': '23' },
    },
    {
      id: 'm03',
      groupNo: '03',
      committee: 'විගණන කළමනාකරණ කමිටුව',
      time: 'පෙ.ව. 9.30',
      months: { '3': '04', '6': '02', '8': '25', '11': '11' },
    },
    {
      id: 'm04',
      groupNo: '04',
      committee: 'දිස්ත්‍රික් සමෘද්ධි ප්‍රගති සමාලෝචන රැස්වීම',
      time: 'පෙ.ව. 9.30',
      months: { '2': '12', '7': '09', '11': '12' },
    },
    {
      id: 'm05',
      groupNo: '05',
      committee: 'දිස්ත්‍රික් ළමා හා කාන්තා සංවර්ධන කමිටුව',
      time: 'පෙ.ව. 9.00',
      months: { '3': '19', '6': '25', '9': '24', '12': '28' },
    },
    {
      id: 'm06',
      groupNo: '06',
      committee: 'වාර්ෂික සැලැස්ම සකස් කිරීමේ කමිටුව',
      time: 'පෙ.ව. 9.30',
      months: { '1': '05', '4': '29', '7': '06', '10': '26' },
    },
    {
      id: 'm07',
      groupNo: '07',
      committee: 'ආහාර සුරක්ෂිතතා කමිටුව',
      time: 'පෙ.ව. 9.30',
      months: { '2': '16', '6': '22', '10': '19' },
    },
    {
      id: 'm08',
      groupNo: '08',
      committee: 'ක්ෂේත්‍ර නිලධාරි ප්‍රගති සමාලෝචන රැස්වීම',
      time: 'පෙ.ව. 9.30',
      months: { '1': '28', '2': '25', '3': '25', '4': '23', '5': '27', '6': '24', '7': '29', '8': '26', '9': '28', '10': '26', '11': '25', '12': '28' },
    },
    {
      id: 'm09',
      groupNo: '09',
      committee: 'සැලසුම් කමිටුව',
      time: 'පෙ.ව. 9.30',
      months: { '2': '17', '4': '27', '6': '29', '8': '24', '10': '26' },
    },
    {
      id: 'm10',
      groupNo: '10',
      committee: 'දිස්ත්‍රික් සම්බන්ධීකරණ කමිටුව',
      time: 'පෙ.ව. 9.30',
      months: { '1': '26', '3': '30', '5': '25', '7': '27', '9': '28', '11': '16' },
    },
  ],
};

/** Expand a schedule into a map of YYYY-MM-DD -> meeting entries for calendar overlays */
export function expandScheduleByIsoDate(
  schedule: Pick<AnnualMeetingSchedule, 'year' | 'rows'>
): Map<string, Array<{ groupNo: string; committee: string; time: string }>> {
  const map = new Map<string, Array<{ groupNo: string; committee: string; time: string }>>();
  if (!schedule?.rows) return map;
  for (const row of schedule.rows) {
    for (const [mKey, rawDay] of Object.entries(row.months || {})) {
      const monthNum = Number(mKey);
      if (!Number.isFinite(monthNum) || monthNum < 1 || monthNum > 12) continue;
      const dayMatches = String(rawDay || '').match(/\d{1,2}/g);
      if (!dayMatches) continue;
      for (const dStr of dayMatches) {
        const dayNum = Number(dStr);
        if (dayNum < 1 || dayNum > 31) continue;
        const iso = `${schedule.year}-${String(monthNum).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
        const list = map.get(iso) || [];
        list.push({ groupNo: row.groupNo, committee: row.committee, time: row.time });
        map.set(iso, list);
      }
    }
  }
  return map;
}
