import {
  EducationQualificationItem,
  FamilyMemberItem,
  HrAlertItem,
  PreviousPostItem,
  PreviousWorkplaceItem,
  RoleType,
  STAFF_REGISTER_HEADERS,
  StaffColumnKey,
  StaffRecord,
  TrilingualLang,
  UserAccount,
} from '../types/staff';
import { matchesAssignedScopeLabel } from './branchScope';

export function createEmptyStaffRecord(): StaffRecord {
  const rec = {} as StaffRecord;
  for (const h of STAFF_REGISTER_HEADERS) {
    rec[h] = '';
  }
  rec.EMPLOYMENT_STATUS = 'ස්ථිර (Permanent)';
  rec.EMPLOYMENT_STATUS_ENGLISH = 'Permanent';
  rec.EMPLOYMENT_STATUS_TAMIL = 'நிரந்தரமான';
  rec.PREVIOUS_PUBLIC_SERVICE_POSTS_JSON = '[]';
  rec.EDUCATION_QUALIFICATIONS_JSON = '[]';
  rec.PREVIOUS_WORKPLACES_JSON = '[]';
  rec.FAMILY_INFORMATION_JSON = '[]';
  return rec;
}

export function normalizeNic(nic: string): string {
  return String(nic || '')
    .trim()
    .replace(/\s+/g, '')
    .toUpperCase();
}

export function isValidNic(nic: string): boolean {
  const clean = normalizeNic(nic);
  return /^(\d{9}[VX]|\d{12})$/.test(clean);
}

function normalizeHeaderToken(val: string): string {
  return String(val || '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\u00A0/g, ' ')
    .trim()
    .replace(/[()[\]]/g, ' ')
    .replace(/[\s\-_/]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toUpperCase();
}

const HEADER_ALIAS_LOOKUP = new Map<string, StaffColumnKey>();
(() => {
  const add = (canonical: StaffColumnKey, aliases: string[]) => {
    HEADER_ALIAS_LOOKUP.set(normalizeHeaderToken(canonical), canonical);
    for (const a of aliases) {
      HEADER_ALIAS_LOOKUP.set(normalizeHeaderToken(a), canonical);
    }
  };
  for (const h of STAFF_REGISTER_HEADERS) {
    HEADER_ALIAS_LOOKUP.set(normalizeHeaderToken(h), h);
  }
  add('STAFF_ID', ['STAFF ID', 'STAFFID', 'EMP ID', 'EMPLOYEE ID', 'ID NO', 'ID_NO']);
  add('DESIGNATION', ['POST', 'POSITION', 'JOB TITLE', 'TITLE', 'තනතුර']);
  add('FULL_NAME', ['FULL NAME', 'FULLNAME', 'NAME', 'NAME SINHALA', 'FULL NAME SINHALA', 'OFFICER NAME', 'සම්පූර්ණ නම', 'නම']);
  add('PERSONAL_FILE_NO', ['PERSONAL FILE NO', 'FILE NO', 'FILE_NO', 'PF NO', 'PF_NO', 'PERSONAL FILE', 'ලිපිගොනු අංකය', 'පුද්ගලික ලිපිගොනු අංකය']);
  add('APPOINTMENT_NO', ['APPOINTMENT NO', 'APP NO', 'APP_NO', 'LETTER NO', 'පත්වීම් අංකය']);
  add('APPOINTMENT_DATE', ['APPOINTMENT DATE', 'FIRST APPOINTMENT DATE', 'APP DATE', 'පත්වීම් දිනය', 'පළමු පත්වීම් දිනය']);
  add('DATE_OF_BIRTH', ['DATE OF BIRTH', 'DOB', 'BIRTH DATE', 'BIRTH_DATE', 'BIRTHDAY', 'උපන් දිනය']);
  add('OFFICE_JOIN_DATE', ['OFFICE JOIN DATE', 'JOIN DATE', 'JOIN_DATE', 'JOINED DATE', 'MATARA JOIN DATE', 'කාර්යාලයට එක්වූ දිනය']);
  add('NIC_NO', ['NIC NO', 'NIC', 'NIC NUMBER', 'NIC_NUMBER', 'NATIONAL ID', 'NATIONAL_ID', 'ID NUMBER', 'ජාතික හැඳුනුම්පත් අංකය']);
  add('ADDRESS', ['PERMANENT ADDRESS', 'RESIDENTIAL ADDRESS', 'ADDRESS SINHALA', 'ලිපිනය']);
  add('PHONE_NO', ['PHONE NO', 'PHONE', 'MOBILE', 'MOBILE NO', 'MOBILE_NO', 'TELEPHONE', 'TP NO', 'CONTACT NO', 'දුරකථන අංකය']);
  add('DIVISION', ['BRANCH', 'SECTION', 'UNIT', 'DIVISION SINHALA', 'අංශය']);
  add('EMPLOYMENT_STATUS', ['EMPLOYMENT STATUS', 'STATUS', 'SERVICE STATUS', 'සේවා තත්ත්වය']);
  add('REMARKS', ['REMARK', 'NOTE', 'NOTES', 'COMMENT', 'COMMENTS', 'විශේෂ සටහන්', 'සටහන්']);
  add('සමත් වූ කඩඉම් විභාගය', ['EB EXAM', 'EB EXAMS', 'EFFICIENCY BAR EXAM', 'EXAM SINHALA']);
  add('වැන්දඹු හා අනත්දරු විශ්‍රාම වැටුප් අංකය', ['WOP NO', 'WOP_NO', 'W OP NO', 'W AND OP NO', 'W&OP NO', 'W&OP_NO', 'WIDOW ORPHAN PENSION NO']);
  add('FULL_NAME_TAMIL', ['TAMIL NAME', 'NAME TAMIL', 'FULL NAME TAMIL']);
  add('FULL_NAME_ENGLISH', ['ENGLISH NAME', 'NAME ENGLISH', 'FULL NAME ENGLISH']);
  add('ADDRESS_TAMIL', ['TAMIL ADDRESS', 'ADDRESS TAMIL']);
  add('ADDRESS_ENGLISH', ['ENGLISH ADDRESS', 'ADDRESS ENGLISH']);
  add('EMPLOYMENT_STATUS_TAMIL', ['STATUS TAMIL', 'EMPLOYMENT STATUS TAMIL']);
  add('EMPLOYMENT_STATUS_ENGLISH', ['STATUS ENGLISH', 'EMPLOYMENT STATUS ENGLISH']);
  add('EXAM_TAMIL', ['EB EXAM TAMIL', 'EXAM TAMIL']);
  add('EXAM_ENGLISH', ['EB EXAM ENGLISH', 'EXAM ENGLISH']);
  add('REMARKS_TAMIL', ['REMARK TAMIL', 'REMARKS TAMIL']);
  add('REMARKS_ENGLISH', ['REMARK ENGLISH', 'REMARKS ENGLISH']);
  add('DIVISION_TAMIL', ['TAMIL DIVISION', 'DIVISION TAMIL']);
  add('DIVISION_ENGLISH', ['ENGLISH DIVISION', 'DIVISION ENGLISH']);
  add('WHATSAPP_NO', ['WHATSAPP NO', 'WHATSAPP', 'WA NO', 'WA_NO', 'WHATSAPP NUMBER']);
  add('LAST_INCREMENT_DATE', ['LAST INCREMENT DATE', 'INCREMENT DATE', 'INCREMENT_DATE', 'LAST INC DATE', 'අවසන් වැටුප් වර්ධක දිනය']);
  add('GRADE_III_APPOINTMENT_DATE', ['GRADE 3 APPOINTMENT DATE', 'GRADE_3_APPOINTMENT_DATE', 'GRADE III APPOINTMENT']);
  add('GRADE_III_EB_PASS_DATE', ['GRADE 3 EB PASS DATE', 'GRADE_3_EB_PASS_DATE', 'GRADE III EB']);
  add('SECOND_LANGUAGE_DATE', ['2ND LANGUAGE DATE', '2ND_LANGUAGE_DATE', 'SECOND LANGUAGE']);
  add('PROBATION_FROM', ['PROBATION START', 'PROBATION FROM DATE']);
  add('PROBATION_TO', ['PROBATION END', 'PROBATION TO DATE']);
  add('POST_CONFIRMATION_DATE', ['CONFIRMATION DATE', 'CONFIRMATION_DATE', 'POST CONFIRMATION']);
  add('GRADE_II_APPOINTMENT_DATE', ['GRADE 2 APPOINTMENT DATE', 'GRADE_2_APPOINTMENT_DATE', 'GRADE II APPOINTMENT']);
  add('GRADE_II_EB_PASS_DATE', ['GRADE 2 EB PASS DATE', 'GRADE_2_EB_PASS_DATE', 'GRADE II EB']);
  add('GRADE_I_APPOINTMENT_DATE', ['GRADE 1 APPOINTMENT DATE', 'GRADE_1_APPOINTMENT_DATE', 'GRADE I APPOINTMENT']);
  add('GRADE_I_EB_PASS_DATE', ['GRADE 1 EB PASS DATE', 'GRADE_1_EB_PASS_DATE', 'GRADE I EB']);
  add('SUPRA_GRADE_APPOINTMENT_DATE', ['SUPRA GRADE APPOINTMENT', 'SUPRA APPOINTMENT DATE']);
  add('PREVIOUS_PUBLIC_SERVICE_POSTS_JSON', ['PREVIOUS PUBLIC SERVICE POSTS', 'PREVIOUS_PUBLIC_SERVICE_POSTS', 'PREVIOUS PUBLIC SERVICE POST DETAILS', 'PREVIOUS PUBLIC SERVICE POSTS DETAILS']);
  add('EDUCATION_QUALIFICATIONS_JSON', ['EDUCATION QUALIFICATIONS', 'EDUCATION_QUALIFICATIONS', 'EDUCATION QUALIFICATION', 'EDUCATION_QUALIFICATION']);
  add('PREVIOUS_WORKPLACES_JSON', ['PREVIOUS WORKPLACES', 'PREVIOUS_WORKPLACES', 'PREVIOUS WORKPLACES DETAILS', 'PREVIOUS WORKPLACE DETAILS']);
  add('FAMILY_INFORMATION_JSON', ['FAMILY INFORMATION', 'FAMILY_INFORMATION', 'FAMILY INFORMATION DETAILS', 'FAMILY DETAILS']);
})();

export function resolveCanonicalHeaderKey(rawHeader: string): string {
  const cleaned = String(rawHeader || '').replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
  if (!cleaned) return '';
  if ((STAFF_REGISTER_HEADERS as readonly string[]).includes(cleaned)) return cleaned;
  return HEADER_ALIAS_LOOKUP.get(normalizeHeaderToken(cleaned)) ?? cleaned;
}

const KNOWN_HEADER_SET = new Set<string>(STAFF_REGISTER_HEADERS);

export function getExtraSheetColumns(staff: StaffRecord): Array<{ key: string; value: string }> {
  const extras: Array<{ key: string; value: string }> = [];
  for (const key of Object.keys(staff)) {
    if (KNOWN_HEADER_SET.has(key)) continue;
    const val = String(staff[key] ?? '').trim();
    if (val !== '') {
      extras.push({ key, value: val });
    }
  }
  return extras;
}

function getNormalizedObjectLookup(obj: Record<string, unknown>): Map<string, string> {
  const map = new Map<string, string>();
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const str = String(v).trim();
    if (!str) continue;
    map.set(k.trim().toLowerCase().replace(/[\s_-]+/g, ''), str);
  }
  return map;
}

function pickField(obj: Record<string, unknown>, lookup: Map<string, string>, candidates: string[]): string {
  for (const c of candidates) {
    const direct = obj[c];
    if (direct !== undefined && direct !== null && String(direct).trim() !== '') {
      return String(direct).trim();
    }
    const norm = c.trim().toLowerCase().replace(/[\s_-]+/g, '');
    const hit = lookup.get(norm);
    if (hit) return hit;
  }
  return '';
}

export function safeParseJsonArray<T extends Record<string, unknown>>(
  raw: string | undefined | null
): { items: T[]; parseError: boolean; rawText?: string } {
  const trimmed = String(raw || '').trim();
  if (!trimmed) {
    return { items: [], parseError: false };
  }
  try {
    let parsed: unknown = JSON.parse(trimmed);
    // Handle double-encoded JSON string
    if (typeof parsed === 'string') {
      const inner = parsed.trim();
      if (inner.startsWith('[') || inner.startsWith('{')) {
        parsed = JSON.parse(inner);
      }
    }
    if (Array.isArray(parsed)) {
      return {
        items: parsed.map((item, idx) => ({
          id: String((item && typeof item === 'object' && (item as Record<string, unknown>).id) || `row-${idx + 1}`),
          ...(typeof item === 'object' && item !== null ? item : { value: String(item) }),
        })) as T[],
        parseError: false,
      };
    }
    if (typeof parsed === 'object' && parsed !== null) {
      return {
        items: [{ id: 'row-1', ...(parsed as Record<string, unknown>) }] as unknown as T[],
        parseError: false,
      };
    }
    return { items: [], parseError: true, rawText: trimmed };
  } catch {
    return { items: [], parseError: true, rawText: trimmed };
  }
}

export function parsePreviousPosts(raw: string): PreviousPostItem[] {
  const { items, parseError, rawText } = safeParseJsonArray<Record<string, unknown>>(raw);
  if (parseError && rawText) {
    return rawText
      .split(/\r?\n|;/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line, idx) => ({
        id: `post-txt-${idx + 1}`,
        post: line,
        department: '',
        grade: '',
        fromDate: '',
        toDate: '',
        remarks: '',
      }));
  }
  return items
    .map((item, idx) => {
      const lk = getNormalizedObjectLookup(item);
      return {
        id: String(item.id || `post-${idx + 1}`),
        post: pickField(item, lk, [
          'post',
          'post_si',
          'post_en',
          'post_ta',
          'designation',
          'designation_si',
          'designation_en',
          'title',
          'position',
          'value',
          'තනතුර',
        ]),
        department: pickField(item, lk, [
          'department',
          'department_si',
          'department_en',
          'department_ta',
          'ministry',
          'ministry_si',
          'office',
          'office_si',
          'institution',
          'institution_si',
          'place_si',
          'place',
          'station',
          'දෙපාර්තමේන්තුව',
          'ආයතනය',
        ]),
        grade: pickField(item, lk, ['grade', 'grade_si', 'grade_en', 'class', 'class_si', 'ශ්‍රේණිය']),
        fromDate: pickField(item, lk, [
          'fromDate',
          'from',
          'from_si',
          'appointmentDate',
          'appointedDate',
          'startDate',
          'start',
          'සිට',
        ]),
        toDate: pickField(item, lk, [
          'toDate',
          'to',
          'to_si',
          'releaseDate',
          'releasedDate',
          'endDate',
          'end',
          'දක්වා',
        ]),
        remarks: pickField(item, lk, [
          'remarks',
          'remarks_si',
          'remarks_en',
          'remark',
          'note',
          'notes',
          'other_si',
          'other',
          'සටහන්',
        ]),
      };
    })
    .filter((p) => Boolean(p.post || p.department || p.grade || p.fromDate || p.toDate || p.remarks));
}

export function parseEducation(raw: string): EducationQualificationItem[] {
  const { items, parseError, rawText } = safeParseJsonArray<Record<string, unknown>>(raw);
  if (parseError && rawText) {
    return rawText
      .split(/\r?\n|;/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line, idx) => ({
        id: `edu-txt-${idx + 1}`,
        qualification: line,
        institution: '',
        year: '',
        gradeOrResult: '',
        stream: '',
      }));
  }
  return items
    .map((item, idx) => {
      const lk = getNormalizedObjectLookup(item);
      return {
        id: String(item.id || `edu-${idx + 1}`),
        qualification: pickField(item, lk, [
          'qualification',
          'qualification_si',
          'qualification_en',
          'qualification_ta',
          'level_si',
          'level_en',
          'level_ta',
          'level',
          'degree',
          'degree_si',
          'exam',
          'exam_si',
          'certificate',
          'title',
          'value',
          'සුදුසුකම',
        ]),
        institution: pickField(item, lk, [
          'institution',
          'institution_si',
          'institution_en',
          'institution_ta',
          'university',
          'university_si',
          'institute',
          'institute_si',
          'school',
          'school_si',
          'college',
          'ආයතනය',
        ]),
        year: pickField(item, lk, ['year', 'year_si', 'completedYear', 'passedYear', 'වර්ෂය']),
        gradeOrResult: pickField(item, lk, [
          'gradeOrResult',
          'result',
          'result_si',
          'other_si',
          'other_en',
          'other',
          'grade',
          'grade_si',
          'class',
          'ප්‍රතිඵලය',
        ]),
        stream: pickField(item, lk, [
          'stream',
          'stream_si',
          'stream_en',
          'field_si',
          'field_en',
          'field_ta',
          'field',
          'subject',
          'subject_si',
          'medium',
          'විෂය',
        ]),
      };
    })
    .filter((e) => Boolean(e.qualification || e.institution || e.year || e.gradeOrResult || e.stream));
}

export function parseWorkplaces(raw: string): PreviousWorkplaceItem[] {
  const { items, parseError, rawText } = safeParseJsonArray<Record<string, unknown>>(raw);
  if (parseError && rawText) {
    return rawText
      .split(/\r?\n|;/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line, idx) => ({
        id: `wp-txt-${idx + 1}`,
        workplace: line,
        designation: '',
        fromDate: '',
        toDate: '',
        duration: '',
      }));
  }
  return items
    .map((item, idx) => {
      const lk = getNormalizedObjectLookup(item);
      return {
        id: String(item.id || `wp-${idx + 1}`),
        workplace: pickField(item, lk, [
          'workplace',
          'workplace_si',
          'workplace_en',
          'workplace_ta',
          'place_si',
          'place_en',
          'place_ta',
          'place',
          'office',
          'office_si',
          'station',
          'station_si',
          'department',
          'department_si',
          'ministry',
          'ministry_si',
          'value',
          'සේවාස්ථානය',
        ]),
        designation: pickField(item, lk, [
          'designation',
          'designation_si',
          'designation_en',
          'post',
          'post_si',
          'position',
          'title',
          'තනතුර',
        ]),
        fromDate: pickField(item, lk, ['fromDate', 'from', 'from_si', 'startDate', 'start', 'appointmentDate', 'සිට']),
        toDate: pickField(item, lk, ['toDate', 'to', 'to_si', 'endDate', 'end', 'releaseDate', 'දක්වා']),
        duration: pickField(item, lk, ['duration', 'duration_si', 'period', 'years', 'කාලසීමාව']),
      };
    })
    .filter((w) => Boolean(w.workplace || w.designation || w.fromDate || w.toDate || w.duration));
}

export function parseFamily(raw: string): FamilyMemberItem[] {
  const { items, parseError, rawText } = safeParseJsonArray<Record<string, unknown>>(raw);
  if (parseError && rawText) {
    return rawText
      .split(/\r?\n|;/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line, idx) => ({
        id: `fam-txt-${idx + 1}`,
        name: line,
        relationship: '',
        nicOrDob: '',
        occupation: '',
        contactNo: '',
        dependent: '',
      }));
  }
  return items
    .map((item, idx) => {
      const lk = getNormalizedObjectLookup(item);
      const explicitNicOrDob = pickField(item, lk, ['nicOrDob']);
      const nicVal = pickField(item, lk, ['nic_si', 'nic_en', 'nic', 'nicNo', 'හැඳුනුම්පත']);
      const dobVal = pickField(item, lk, ['dob', 'dob_si', 'dateOfBirth', 'birthDate', 'age']);
      const combinedNicOrDob =
        explicitNicOrDob ||
        (nicVal && dobVal && nicVal !== dobVal ? `${nicVal} / ${dobVal}` : nicVal || dobVal);

      const explicitOccupation = pickField(item, lk, [
        'occupation',
        'occupation_si',
        'occupation_en',
        'job',
        'job_si',
        'profession',
        'designation_si',
        'designation',
        'school',
        'school_si',
        'රැකියාව',
      ]);
      const workplaceVal = pickField(item, lk, ['workplace_si', 'workplace_en', 'workplace']);
      const combinedOccupation =
        explicitOccupation && workplaceVal && !explicitOccupation.includes(workplaceVal)
          ? `${explicitOccupation} (${workplaceVal})`
          : explicitOccupation || workplaceVal;

      return {
        id: String(item.id || `fam-${idx + 1}`),
        name: pickField(item, lk, [
          'name',
          'name_si',
          'name_en',
          'name_ta',
          'memberName',
          'fullName',
          'fullName_si',
          'value',
          'නම',
        ]),
        relationship: pickField(item, lk, [
          'relationship',
          'relationship_si',
          'relationship_en',
          'relationship_ta',
          'relation',
          'relation_si',
          'type',
          'ඥාතිත්වය',
        ]),
        nicOrDob: combinedNicOrDob,
        occupation: combinedOccupation,
        contactNo: pickField(item, lk, [
          'contactNo',
          'contact_si',
          'phone',
          'phone_si',
          'mobile',
          'mobile_si',
          'tel',
          'දුරකථන',
        ]),
        dependent: pickField(item, lk, ['dependent', 'dependent_si', 'isDependent', 'යැපෙන්නෙක්ද']),
      };
    })
    .filter((f) => Boolean(f.name || f.relationship || f.nicOrDob || f.occupation || f.contactNo || f.dependent));
}

/**
 * Parses Google Sheets / Excel TSV clipboard text safely, preserving quoted newlines
 * and dynamically matching headers (even if trailing duplicate headers exist or header casing differs).
 */
export function parseTsvMatrix(tsv: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  const normalized = tsv.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    const next = normalized[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentCell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentCell += ch;
      }
    } else {
      if (ch === '"' && currentCell === '') {
        inQuotes = true;
      } else if (ch === '\t') {
        currentRow.push(currentCell);
        currentCell = '';
      } else if (ch === '\n') {
        currentRow.push(currentCell);
        if (currentRow.some((c) => c.trim() !== '')) {
          rows.push(currentRow);
        }
        currentRow = [];
        currentCell = '';
      } else {
        currentCell += ch;
      }
    }
  }

  if (currentCell !== '' || currentRow.length > 0) {
    currentRow.push(currentCell);
    if (currentRow.some((c) => c.trim() !== '')) {
      rows.push(currentRow);
    }
  }

  return rows;
}

export function parseTsvToStaffRecords(tsv: string): {
  records: StaffRecord[];
  hasHeaderRow: boolean;
  matchedColumns: number;
  warnings: string[];
} {
  const matrix = parseTsvMatrix(tsv);
  if (matrix.length === 0) {
    return { records: [], hasHeaderRow: false, matchedColumns: 0, warnings: ['No rows detected.'] };
  }

  const firstRowNormalized = matrix[0].map((c) => c.trim());
  const firstRowResolved = firstRowNormalized.map((c) => {
    const resolved = resolveCanonicalHeaderKey(c);
    return KNOWN_HEADER_SET.has(resolved) ? (resolved as StaffColumnKey) : null;
  });
  const headerMatches = firstRowResolved.filter(Boolean).length;
  const hasHeaderRow = headerMatches >= 2;

  const warnings: string[] = [];
  const records: StaffRecord[] = [];

  if (hasHeaderRow) {
    if (firstRowNormalized.length > STAFF_REGISTER_HEADERS.length) {
      warnings.push(
        `Detected ${firstRowNormalized.length} columns (including duplicate trailing headers). Merged non-empty values safely without altering schema.`
      );
    }

    for (let r = 1; r < matrix.length; r++) {
      const row = matrix[r];
      const rec = createEmptyStaffRecord();
      const populatedKeys = new Set<string>();
      for (let c = 0; c < row.length; c++) {
        const key = firstRowResolved[c] ?? firstRowNormalized[c];
        if (!key) continue;
        const val = String(row[c] ?? '').trim();
        if (!populatedKeys.has(key) && val !== '') {
          rec[key] = val;
          populatedKeys.add(key);
        }
      }
      if (rec.NIC_NO) {
        rec.NIC_NO = normalizeNic(rec.NIC_NO);
      }
      if (rec.STAFF_ID || rec.NIC_NO || rec.FULL_NAME || rec.FULL_NAME_ENGLISH || rec.FULL_NAME_TAMIL) {
        records.push(rec);
      }
    }

    if (records.length > 0 && records.every((r) => !r.NIC_NO)) {
      warnings.push('NIC_NO column appears empty in the pasted rows — rows will be matched by STAFF_ID instead.');
    }

    return { records, hasHeaderRow: true, matchedColumns: headerMatches, warnings };
  }

  // Positional fallback in exact 45-column STAFF_REGISTER_HEADERS order
  for (let r = 0; r < matrix.length; r++) {
    const row = matrix[r];
    const rec = createEmptyStaffRecord();
    for (let c = 0; c < Math.min(row.length, STAFF_REGISTER_HEADERS.length); c++) {
      const key = STAFF_REGISTER_HEADERS[c];
      rec[key] = String(row[c] ?? '').trim();
    }
    if (row.length > STAFF_REGISTER_HEADERS.length) {
      const trailingStart = 29;
      for (let c = STAFF_REGISTER_HEADERS.length; c < row.length; c++) {
        const offset = c - STAFF_REGISTER_HEADERS.length;
        const targetIdx = trailingStart + offset;
        if (targetIdx < STAFF_REGISTER_HEADERS.length) {
          const targetKey = STAFF_REGISTER_HEADERS[targetIdx];
          const val = String(row[c] ?? '').trim();
          if (val !== '' && rec[targetKey] === '') {
            rec[targetKey] = val;
          }
        }
      }
    }
    if (rec.NIC_NO) {
      rec.NIC_NO = normalizeNic(rec.NIC_NO);
    }
    if (rec.STAFF_ID || rec.NIC_NO || rec.FULL_NAME || rec.FULL_NAME_ENGLISH || rec.FULL_NAME_TAMIL) {
      records.push(rec);
    }
  }

  if (records.length > 0 && records.every((r) => !r.NIC_NO)) {
    warnings.push(
      'No header row detected and NIC_NO column (col 9) is empty. If your paste starts from another column, include Row 1 headers when copying.'
    );
  }

  return {
    records,
    hasHeaderRow: false,
    matchedColumns: Math.min(matrix[0].length, STAFF_REGISTER_HEADERS.length),
    warnings,
  };
}

function escapeTsvCell(val: string): string {
  const s = String(val ?? '');
  if (s.includes('\t') || s.includes('\n') || s.includes('"')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportStaffToTsv(records: StaffRecord[], includeHeader = true): string {
  const lines: string[] = [];
  if (includeHeader) {
    lines.push(STAFF_REGISTER_HEADERS.map((h) => escapeTsvCell(h)).join('\t'));
  }
  for (const rec of records) {
    lines.push(STAFF_REGISTER_HEADERS.map((h) => escapeTsvCell(rec[h] || '')).join('\t'));
  }
  return lines.join('\n');
}

export function getLocalizedField(
  staff: StaffRecord,
  lang: TrilingualLang,
  field: 'FULL_NAME' | 'ADDRESS' | 'DIVISION' | 'EMPLOYMENT_STATUS' | 'EXAM' | 'REMARKS'
): string {
  if (field === 'EXAM') {
    if (lang === 'ta') return staff.EXAM_TAMIL || staff['සමත් වූ කඩඉම් විභාගය'] || staff.EXAM_ENGLISH || '';
    if (lang === 'en') return staff.EXAM_ENGLISH || staff['සමත් වූ කඩඉම් විභාගය'] || staff.EXAM_TAMIL || '';
    return staff['සමත් වූ කඩඉම් විභාගය'] || staff.EXAM_ENGLISH || staff.EXAM_TAMIL || '';
  }

  const tamilKey = `${field}_TAMIL` as StaffColumnKey;
  const englishKey = `${field}_ENGLISH` as StaffColumnKey;
  const sinhalaKey = field as StaffColumnKey;

  if (lang === 'ta') return staff[tamilKey] || staff[sinhalaKey] || staff[englishKey] || '';
  if (lang === 'en') return staff[englishKey] || staff[sinhalaKey] || staff[tamilKey] || '';
  return staff[sinhalaKey] || staff[englishKey] || staff[tamilKey] || '';
}

export function parseDateSafe(dateStr: string | undefined): Date | null {
  const clean = String(dateStr || '').trim();
  if (!clean) return null;
  const isoMatch = clean.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (isoMatch) {
    const d = new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]));
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const dmyMatch = clean.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (dmyMatch) {
    const first = Number(dmyMatch[1]);
    const second = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);
    // Support DD/MM/YYYY (Sri Lanka standard) and fallback MM/DD/YYYY if second > 12
    const month = second > 12 ? first : second;
    const day = second > 12 ? second : first;
    const d = new Date(year, month - 1, day);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (!/\d{4}/.test(clean)) return null;
  const parsed = new Date(clean);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function formatDateIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function normalizeDateForInput(raw: string | undefined): {
  isoDate: string;
  isExactDateOrEmpty: boolean;
} {
  const clean = String(raw || '').trim();
  if (!clean) return { isoDate: '', isExactDateOrEmpty: true };
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    return { isoDate: clean, isExactDateOrEmpty: true };
  }
  const parsed = parseDateSafe(clean);
  if (parsed && !/^\d{4}$/.test(clean)) {
    return { isoDate: formatDateIso(parsed), isExactDateOrEmpty: true };
  }
  return { isoDate: clean, isExactDateOrEmpty: false };
}

export function computeHrAlerts(records: StaffRecord[], referenceDate = new Date()): HrAlertItem[] {
  const alerts: HrAlertItem[] = [];
  const today = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
  const msPerDay = 86400000;

  for (const s of records) {
    const name = s.FULL_NAME_ENGLISH || s.FULL_NAME || s.NIC_NO;

    const lastInc = parseDateSafe(s.LAST_INCREMENT_DATE);
    if (lastInc) {
      const nextInc = new Date(lastInc.getFullYear() + 1, lastInc.getMonth(), lastInc.getDate());
      const daysDelta = Math.round((nextInc.getTime() - today.getTime()) / msPerDay);
      if (daysDelta < 0) {
        alerts.push({
          id: `inc-${s.NIC_NO}`,
          staffId: s.STAFF_ID,
          nicNo: s.NIC_NO,
          fullName: name,
          designation: s.DESIGNATION,
          category: 'increment',
          severity: 'overdue',
          title: 'Annual Increment Overdue',
          dueDate: formatDateIso(nextInc),
          daysDelta,
          detail: `Last increment ${s.LAST_INCREMENT_DATE} · Overdue by ${Math.abs(daysDelta)} days`,
        });
      } else if (daysDelta <= 45) {
        alerts.push({
          id: `inc-${s.NIC_NO}`,
          staffId: s.STAFF_ID,
          nicNo: s.NIC_NO,
          fullName: name,
          designation: s.DESIGNATION,
          category: 'increment',
          severity: 'upcoming',
          title: 'Annual Increment Due Soon',
          dueDate: formatDateIso(nextInc),
          daysDelta,
          detail: `Last increment ${s.LAST_INCREMENT_DATE} · Due in ${daysDelta} days`,
        });
      }
    }

    const dob = parseDateSafe(s.DATE_OF_BIRTH);
    if (dob) {
      const retireDate = new Date(dob.getFullYear() + 60, dob.getMonth(), dob.getDate());
      const daysDelta = Math.round((retireDate.getTime() - today.getTime()) / msPerDay);
      if (daysDelta <= 365 && daysDelta >= -30) {
        alerts.push({
          id: `ret-${s.NIC_NO}`,
          staffId: s.STAFF_ID,
          nicNo: s.NIC_NO,
          fullName: name,
          designation: s.DESIGNATION,
          category: 'retirement',
          severity: daysDelta <= 90 ? 'overdue' : 'upcoming',
          title: daysDelta < 0 ? 'Retirement Date Reached' : 'Upcoming Retirement (Age 60)',
          dueDate: formatDateIso(retireDate),
          daysDelta,
          detail:
            daysDelta < 0
              ? `Reached 60 yrs on ${formatDateIso(retireDate)}`
              : `${daysDelta} days remaining until retirement`,
        });
      }
    }

    const probTo = parseDateSafe(s.PROBATION_TO);
    if (probTo && !s.POST_CONFIRMATION_DATE.trim()) {
      const daysDelta = Math.round((probTo.getTime() - today.getTime()) / msPerDay);
      if (daysDelta <= 60) {
        alerts.push({
          id: `prob-${s.NIC_NO}`,
          staffId: s.STAFF_ID,
          nicNo: s.NIC_NO,
          fullName: name,
          designation: s.DESIGNATION,
          category: 'probation',
          severity: daysDelta < 0 ? 'overdue' : 'upcoming',
          title: 'Post Confirmation Pending',
          dueDate: formatDateIso(probTo),
          daysDelta,
          detail:
            daysDelta < 0
              ? `Probation ended ${formatDateIso(probTo)} — confirmation date missing`
              : `Probation ends in ${daysDelta} days`,
        });
      }
    }

    const appDate = parseDateSafe(s.APPOINTMENT_DATE);
    if (
      appDate &&
      !s.SECOND_LANGUAGE_DATE.trim() &&
      !isSecondLanguageExemptDesignation(s.DESIGNATION)
    ) {
      const langDue = new Date(appDate.getFullYear() + 5, appDate.getMonth(), appDate.getDate());
      const daysDelta = Math.round((langDue.getTime() - today.getTime()) / msPerDay);
      if (daysDelta <= 180) {
        alerts.push({
          id: `lang-${s.NIC_NO}`,
          staffId: s.STAFF_ID,
          nicNo: s.NIC_NO,
          fullName: name,
          designation: s.DESIGNATION,
          category: 'second_language',
          severity: daysDelta < 0 ? 'overdue' : 'info',
          title: 'Second Language Requirement Pending',
          dueDate: formatDateIso(langDue),
          daysDelta,
          detail: 'Second language pass date not recorded',
        });
      }
    }
  }

  return alerts.sort((a, b) => a.daysDelta - b.daysDelta);
}

export function isSecondLanguageNotApplicable(value: string | undefined): boolean {
  const clean = String(value || '')
    .replace(/[\u200B\u200C\uFEFF]/g, '')
    .trim()
    .toLowerCase();
  if (!clean) return false;
  return (
    clean === 'n/a' ||
    clean === 'na' ||
    clean === 'not applicable' ||
    clean === 'exempt' ||
    clean === 'none' ||
    clean.includes('අදාළ නොවේ') ||
    clean.includes('අදාල නොවේ') ||
    clean.includes('பொருந்தாது')
  );
}

export function isSecondLanguageExemptDesignation(designation: string | undefined): boolean {
  const raw = String(designation || '').trim();
  if (!raw) return false;
  // Keep \u200D (ZWJ) intact because Sinhala conjuncts (e.g. ග්‍රාම) require it
  const normalized = raw.replace(/[\u200B\u200C\uFEFF]/g, '').replace(/\s+/g, ' ').trim();
  if (/ග්\u200D?රාම[\s\-]*නිලධාර[ිී]/u.test(normalized)) return true;
  if (/\bgrama[\s\-]*niladhari\b/i.test(normalized)) return true;
  if (/\bgrama[\s\-]*seva\b/i.test(normalized)) return true;
  if (/^gn$/i.test(normalized)) return true;
  if (/கிராம[\s\-]*(உத்தியோகத்தர்|சேவகர்)/u.test(normalized)) return true;
  return false;
}

export function hasRole(user: UserAccount | null | undefined, role: RoleType): boolean {
  return Boolean(user?.roles?.includes(role));
}

export function isStaffUnderSubjectScope(user: UserAccount, staff: StaffRecord): boolean {
  if (!hasRole(user, 'SUBJECT_OFFICER') && !hasRole(user, 'SECTION_HEAD')) return false;
  const assigned = user.assignedDesignations || [];
  if (assigned.includes('*')) return true;
  if (matchesAssignedScopeLabel(assigned, staff)) return true;
  if (hasRole(user, 'SECTION_HEAD') && user.division) {
    return matchesAssignedScopeLabel([user.division], staff);
  }
  return false;
}

export function canEditStaffRecord(user: UserAccount | null | undefined, staff: StaffRecord): boolean {
  if (!user) return false;
  if (hasRole(user, 'SUPER_ADMIN') || hasRole(user, 'SYSTEM_ADMIN')) return true;
  return isStaffUnderSubjectScope(user, staff);
}

export function canAttachStaffDoc(user: UserAccount | null | undefined, staff: StaffRecord): boolean {
  if (!user) return false;
  if (normalizeNic(user.nicNo) === normalizeNic(staff.NIC_NO)) return true;
  return canEditStaffRecord(user, staff);
}

export function canDeleteStaffDoc(user: UserAccount | null | undefined, staff: StaffRecord): boolean {
  if (!user) return false;
  return isStaffUnderSubjectScope(user, staff);
}

export function canViewStaffDirectory(user: UserAccount | null | undefined): boolean {
  if (!user) return false;
  return (
    hasRole(user, 'SUPER_ADMIN') ||
    hasRole(user, 'SYSTEM_ADMIN') ||
    hasRole(user, 'ADMIN_VIEWER') ||
    hasRole(user, 'SECTION_HEAD') ||
    hasRole(user, 'SUBJECT_OFFICER')
  );
}

export function canPrintAllStaff(user: UserAccount | null | undefined): boolean {
  if (!user) return false;
  return (
    hasRole(user, 'SUPER_ADMIN') ||
    hasRole(user, 'SYSTEM_ADMIN') ||
    hasRole(user, 'ADMIN_VIEWER') ||
    hasRole(user, 'SECTION_HEAD') ||
    hasRole(user, 'SUBJECT_OFFICER')
  );
}

export function formatRoleLabel(role: RoleType): Record<TrilingualLang, string> {
  switch (role) {
    case 'SUPER_ADMIN':
      return { si: 'සුපිරි පරිපාලක', ta: 'சூப்பர் நிர்வாகி', en: 'Super Admin' };
    case 'SYSTEM_ADMIN':
      return { si: 'පද්ධති පරිපාලක', ta: 'கணினி நிர்வாகி', en: 'System Admin' };
    case 'ADMIN_VIEWER':
      return { si: 'පරිපාලන නිලධාරී', ta: 'நிர்வாக அதிகாரி', en: 'Administrative Officer' };
    case 'SECTION_HEAD':
      return {
        si: 'අංශ ප්‍රධානී',
        ta: 'பிரிவுத் தலைவர்',
        en: 'Section Head',
      };
    case 'SUBJECT_OFFICER':
      return {
        si: 'විෂය නිලධාරී',
        ta: 'விடய உத்தியோகத்தர்',
        en: 'Subject Officer',
      };
    case 'OFFICER':
    default:
      return { si: 'කාර්යාල නිලධාරී', ta: 'அலுவலக உத்தியோகத்தர்', en: 'Office Officer' };
  }
}

export function formatWhatsAppLink(phone: string): string {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0') && digits.length >= 9) return `https://wa.me/94${digits.slice(1)}`;
  if (digits.length === 9) return `https://wa.me/94${digits}`;
  if (digits.startsWith('94')) return `https://wa.me/${digits}`;
  return `https://wa.me/${digits}`;
}

export function formatTelHref(phone: string): string {
  const trimmed = String(phone || '').trim();
  if (!trimmed) return '';
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 9 && !trimmed.startsWith('+')) {
    return `tel:0${digits}`;
  }
  return `tel:${trimmed.replace(/[^\d+]/g, '')}`;
}

