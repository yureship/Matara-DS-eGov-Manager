import {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  PageBreak,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';

const FONT_FAMILY = 'Iskoola Pota';
const BRAND_NAVY = '1E3A5F';
const ACCENT_TEAL = '0F766E';
const SOFT_BG = 'F1F5F9';
const TIP_BG = 'EFF6FF';
const WARN_BG = 'FFFBEB';
const BORDER_HEX = 'CBD5E1';

const thinBorders = {
  top: { style: BorderStyle.SINGLE, size: 4, color: BORDER_HEX },
  bottom: { style: BorderStyle.SINGLE, size: 4, color: BORDER_HEX },
  left: { style: BorderStyle.SINGLE, size: 4, color: BORDER_HEX },
  right: { style: BorderStyle.SINGLE, size: 4, color: BORDER_HEX },
};

function txt(
  text: string,
  opts: { bold?: boolean; italic?: boolean; size?: number; color?: string } = {}
): TextRun {
  return new TextRun({
    text,
    font: FONT_FAMILY,
    size: opts.size ?? 21, // 10.5pt
    bold: opts.bold ?? false,
    italics: opts.italic ?? false,
    color: opts.color ?? '1E293B',
  });
}

function p(
  text: string,
  opts: {
    bold?: boolean;
    size?: number;
    color?: string;
    spaceBefore?: number;
    spaceAfter?: number;
    align?: (typeof AlignmentType)[keyof typeof AlignmentType];
  } = {}
): Paragraph {
  return new Paragraph({
    alignment: opts.align ?? AlignmentType.LEFT,
    spacing: {
      before: opts.spaceBefore ?? 40,
      after: opts.spaceAfter ?? 90,
      line: 276,
    },
    children: [txt(text, opts)],
  });
}

function sectionHeading(num: string, title: string): Paragraph {
  return new Paragraph({
    spacing: { before: 240, after: 110 },
    border: {
      bottom: { style: BorderStyle.SINGLE, size: 8, color: BRAND_NAVY },
    },
    children: [
      txt(`${num}.  ${title}`, {
        bold: true,
        size: 26, // 13pt
        color: BRAND_NAVY,
      }),
    ],
  });
}

function subHeading(title: string): Paragraph {
  return new Paragraph({
    spacing: { before: 150, after: 70 },
    children: [
      txt(title, {
        bold: true,
        size: 23, // 11.5pt
        color: ACCENT_TEAL,
      }),
    ],
  });
}

function step(stepNum: string, lead: string, detail: string): Paragraph {
  return new Paragraph({
    spacing: { before: 35, after: 75, line: 276 },
    indent: { left: 260 },
    children: [
      txt(`${stepNum} `, { bold: true, color: BRAND_NAVY, size: 21 }),
      txt(`${lead}: `, { bold: true, color: '0F172A', size: 21 }),
      txt(detail, { color: '1E293B', size: 21 }),
    ],
  });
}

function bullet(lead: string, detail: string): Paragraph {
  return new Paragraph({
    spacing: { before: 30, after: 65, line: 276 },
    indent: { left: 320 },
    children: [
      txt('•  ', { bold: true, color: BRAND_NAVY }),
      ...(lead ? [txt(`${lead}: `, { bold: true, color: '0F172A' })] : []),
      txt(detail, { color: '1E293B' }),
    ],
  });
}

function calloutBox(title: string, lines: string[], tone: 'tip' | 'warn' = 'tip'): Table {
  const fill = tone === 'warn' ? WARN_BG : TIP_BG;
  const accent = tone === 'warn' ? 'B45309' : BRAND_NAVY;
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    rows: [
      new TableRow({
        children: [
          new TableCell({
            shading: { type: ShadingType.CLEAR, color: 'auto', fill },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 4, color: BORDER_HEX },
              bottom: { style: BorderStyle.SINGLE, size: 4, color: BORDER_HEX },
              right: { style: BorderStyle.SINGLE, size: 4, color: BORDER_HEX },
              left: { style: BorderStyle.SINGLE, size: 24, color: accent },
            },
            margins: { top: 110, bottom: 110, left: 160, right: 140 },
            children: [
              new Paragraph({
                spacing: { before: 0, after: 60 },
                children: [txt(title, { bold: true, size: 21, color: accent })],
              }),
              ...lines.map(
                (line) =>
                  new Paragraph({
                    spacing: { before: 20, after: 40, line: 260 },
                    children: [txt(line, { size: 20, color: '1E293B' })],
                  })
              ),
            ],
          }),
        ],
      }),
    ],
  });
}

function infoTable(headers: string[], rows: string[][], colWidthsPct: number[]): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    rows: [
      new TableRow({
        tableHeader: true,
        children: headers.map(
          (h, i) =>
            new TableCell({
              width: { size: colWidthsPct[i], type: WidthType.PERCENTAGE },
              shading: { type: ShadingType.CLEAR, color: 'auto', fill: BRAND_NAVY },
              borders: thinBorders,
              margins: { top: 90, bottom: 90, left: 110, right: 110 },
              children: [
                new Paragraph({
                  spacing: { before: 0, after: 0 },
                  children: [txt(h, { bold: true, size: 20, color: 'FFFFFF' })],
                }),
              ],
            })
        ),
      }),
      ...rows.map(
        (r, rIdx) =>
          new TableRow({
            children: r.map(
              (cellText, cIdx) =>
                new TableCell({
                  width: { size: colWidthsPct[cIdx], type: WidthType.PERCENTAGE },
                  shading:
                    rIdx % 2 === 1
                      ? { type: ShadingType.CLEAR, color: 'auto', fill: SOFT_BG }
                      : undefined,
                  borders: thinBorders,
                  margins: { top: 80, bottom: 80, left: 110, right: 110 },
                  children: [
                    new Paragraph({
                      spacing: { before: 0, after: 0, line: 250 },
                      children: [
                        txt(cellText, {
                          bold: cIdx === 0,
                          size: 19,
                          color: cIdx === 0 ? '0F172A' : '334155',
                        }),
                      ],
                    }),
                  ],
                })
            ),
          })
      ),
    ],
  });
}

function coverBanner(roleTitleSi: string, roleTitleEn: string, docCode: string): (Paragraph | Table)[] {
  const banner = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    rows: [
      new TableRow({
        children: [
          new TableCell({
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: BRAND_NAVY },
            borders: thinBorders,
            margins: { top: 200, bottom: 200, left: 220, right: 220 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 60 },
                children: [
                  txt('මාතර ප්‍රාදේශීය ලේකම් කාර්යාලය — MATARA DIVISIONAL SECRETARIAT', {
                    bold: true,
                    size: 22,
                    color: 'BAE6FD',
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 20, after: 80 },
                children: [
                  txt('කඩදාසි රහිත මාර්ගගත නිවාඩු කළමනාකරණ පද්ධතිය (Paperless Leave Management System)', {
                    bold: true,
                    size: 26,
                    color: 'FFFFFF',
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 20, after: 40 },
                children: [
                  txt(roleTitleSi, { bold: true, size: 30, color: 'FDE68A' }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 0 },
                children: [
                  txt(roleTitleEn, { bold: true, size: 22, color: 'E2E8F0' }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  const meta = infoTable(
    ['ලේඛන විස්තරය (Document Info)', 'තොරතුරු (Details)'],
    [
      ['ලේඛන අංකය (Doc Ref)', docCode],
      ['පද්ධති අනුවාදය (Edition)', '2026 Updated Complete Edition (All Latest Features Included)'],
      ['නීතිමය පදනම (Legal Basis)', 'ශ්‍රී ලංකා ආයතන සංග්‍රහයේ XII පරිච්ඡේදය (Establishments Code Ch. XII) & PA Circulars'],
      ['භාෂා පහසුකම් (Languages)', 'සිංහල / English / தமிழ் (Trilingual UI + Auto-Translation)'],
      ['පොදු ආරම්භක මුරපදය (Common PW)', 'Leave@2026 (මුරපදය වෙනස් නොකළ නිලධාරීන් සඳහා)'],
    ],
    [36, 64]
  );

  return [banner, new Paragraph({ spacing: { before: 120, after: 120 } }), meta];
}

export function createSystemAdminGuideDocument(): Document {
  const children: (Paragraph | Table)[] = [
    ...coverBanner(
      'පද්ධති පරිපාලක (System Admin) — පියවරෙන් පියවර උපදෙස් අත්පොත',
      'SYSTEM ADMINISTRATOR — COMPLETE STEP-BY-STEP USER GUIDE',
      'MDS/LMS/GUIDE/SYS-ADMIN/2026'
    ),

    sectionHeading('1', 'හැඳින්වීම සහ System Admin වගකීම් (Role Overview)'),
    p(
      'මාතර ප්‍රාදේශීය ලේකම් කාර්යාලයේ කඩදාසි රහිත නිවාඩු කළමනාකරණ පද්ධතියේ තාක්ෂණික සහ පරිපාලන පාලනය System Admin (පද්ධති පරිපාලක) වෙත පැවරී ඇත. කාර්යාලයේ සියලු නිලධාරීන් පද්ධතියට ඇතුළත් කිරීම, Leave Officer වසම්/තනතුරු සීමා ලබාදීම, Divisions/Designations/GN Divisions කළමනාකරණය, ගැසට් නිවාඩු දින සහ චක්‍රලේඛ නීති සැකසීම මෙන්ම Google Sheets සම්බන්ධතාවය පවත්වාගැනීම මෙමගින් සිදු කෙරේ.'
    ),
    calloutBox(
      'වැදගත් ආරක්ෂක සීමාවන් (System Admin Boundaries)',
      [
        '• නිලධාරීන්ගේ නිවාඩු ශේෂ (Balances) සෘජුව වෙනස් කිරීම සහ පොදු 190 (General 190) පත්‍රයට Special Notes ඇතුළත් කිරීම Leave Officer සතු වගකීමකි.',
        '• Super Admin (ප්‍රාදේශීය ලේකම් / DS) ගිණුම් සහ එම නිවාඩු වාර්තා System Admin හට වෙනස් කිරීමට හෝ මැකීමට නොහැකි වන සේ ආරක්ෂා කර ඇත.',
      ],
      'warn'
    ),

    sectionHeading('2', 'පද්ධතියට පිවිසීම සහ ආරම්භක සැකසුම් (Login & Preferences)'),
    step('පියවර 1', 'පද්ධතියට පිවිසීම (Sign In)', 'වෙබ් ලිපිනය විවෘත කර ඔබගේ Staff ID, Username හෝ ජාතික හැඳුනුම්පත් අංකය (NIC) සහ මුරපදය (Password) ඇතුළත් කර Sign In ඔබන්න.'),
    step('පියවර 2', 'පළමු වර පිවිසීමේදී මුරපදය මාරු කිරීම', 'පොදු ආරම්භක මුරපදය Leave@2026 භාවිතා කර පිවිසියේ නම්, ඉහළ මෙනුවේ "පැතිකඩ සහ ආරක්ෂාව (Profile & Security)" වෙත ගොස් අවම අක්ෂර 8ක නව පෞද්ගලික මුරපදයක් සකසන්න.'),
    step('පියවර 3', 'භාෂාව සහ UI තේමාව', 'ඉහළ තීරුවෙන් සිංහල / English / தமிழ் අතර මාරු වීමටත්, Light Mode හෝ Dark Mode තෝරාගැනීමටත් හැකිය.'),

    sectionHeading('3', 'ප්‍රධාන පුවරුව (Dashboard) සහ පෞද්ගලික නිවාඩු අයදුම් කිරීම'),
    p('System Admin හටද සාමාන්‍ය නිලධාරියෙකු ලෙස තම පෞදේගලික නිවාඩු අයදුම් කිරීමට සහ පසුගිය වසර 5 නිවාඩු ඉතිහාසය බැලීමට Dashboard හි පහසුකම් ඇත:'),
    bullet('පසුගිය වසර 5 නිවාඩු සාරාංශය (Past 5 Years Leave Summary)', 'Dashboard හිදීම පෙර වසර 5ක අනියම් සහ විවේක නිවාඩු හිමිකම, භාවිතය සහ ඉතිරිය පෙන්වයි.'),
    bullet('නිවාඩු අයදුම් කිරීම (Apply Leave)', '"නිවාඩු අයදුම් කරන්න" බොත්තම ඔබා නිවාඩු වර්ගය, ආරම්භක දිනය සහ "නැවත සේවයට පැමිණෙන දිනය (Return to Service Date)" තෝරන්න (නැවත පැමිණෙන දිනය ස්වයංක්‍රීයව නිවාඩු දින ගණනින් ඉවත් වේ).'),
    bullet('Duty Leave රාජකාරි ලිපි ඇමිණීම (Duty Letter Attachment)', 'Duty Leave (රාජකාරි නිවාඩු) තෝරන විට අදාළ නිල ලිපිය PDF, JPG, PNG, හෝ WebP (උපරිම 1.5 MB) ලෙස Attach කළ හැකිය.'),
    bullet('Covering / Recommending / Approving Officers Auto-Save', 'ඔබ පෙර තෝරාගත් වැඩබලන, නිර්දේශ සහ අනුමත නිලධාරීන් ඊළඟ අයදුම්පතේදී ස්වයංක්‍රීයව පිරවී පවතී. අවශ්‍ය නම් Remove (×) හෝ Clear All මගින් ඉවත් කර වෙනත් අය තෝරාගත හැකිය.'),
    bullet('Pending නිවාඩු සංස්කරණය (Edit Leave / Officers)', 'නිවාඩුවක් ඉදිරිපත් කළ පසු වැඩබලන, නිර්දේශ හෝ අනුමත නිලධාරීන් Tick කිරීමට පෙර නිවාඩු වර්ගය, දින, හේතුව, Duty Letter සහ නිලධාරීන් වෙනස් කළ හැකිය.'),

    sectionHeading('4', 'නිලධාරීන් පද්ධතියට එක් කිරීම හා කළමනාකරණය (Staff & Balances Tab)'),
    p('Admin Console → "Staff & Balances" ටැබය වෙත පිවිස පහත පියවර අනුගමනය කරන්න:'),
    subHeading('4.1 තනි නිලධාරියෙකු අලුතින් ඇතුළත් කිරීම (+ Add Staff Officer)'),
    step('පියවර 1', 'පෝරමය විවෘත කිරීම', '"+ Add Staff Officer" බොත්තම ඔබන්න.'),
    step('පියවර 2', 'මූලික තොරතුරු ඇතුළත් කිරීම', 'සම්පූර්ණ නම (Full Name), NIC අංකය (අනිවාර්යයි), පත්වීම් වර්ගය (Permanent / Probation / Contract / Primary-Minor), සහ පළමු පත්වීම් දිනය (First Appointment Date) ලබා දෙන්න. Email ලිපිනය සහ Staff ID අනිවාර්ය නොවේ (Optional).'),
    step('පියවර 3', 'අංශය, තනතුර සහ GN වසම', 'Division සහ Designation තෝරන්න. තනතුර Grama Niladhari නම් අදාළ GN Division (වසම) තෝරන්න.'),
    step('පියවර 4', 'Role එක සහ ආරම්භක මුරපදය', 'USER, LEAVE_OFFICER හෝ SYSTEM_ADMIN තෝරන්න. LEAVE_OFFICER තේරුවේ නම් ඔහුට අයත් "Assigned Designations" (නිවාඩු පාලනය කළ යුතු තනතුරු) තෝරන්න. මුරපදය ස්වයංක්‍රීයව Leave@2026 ලෙස සැකසේ.'),
    step('පියවර 5', 'සුරැකීම', '"Create Staff Account" ඔබා ගිණුම සාදන්න.'),

    subHeading('4.2 නිලධාරීන් විශාල පිරිසක් එකවර ඇතුළත් කිරීම (Bulk Import / Paste)'),
    step('පියවර 1', 'Bulk Import විවෘත කිරීම', '"Bulk Import / Paste" බොත්තම ඔබන්න.'),
    step('පියවර 2', 'Excel / Google Sheet දත්ත Paste කිරීම', 'Excel හෝ Google Sheet වෙතින් copy කළ තීරු (Staff ID, NIC, Name, Designation, Division, First Appointment Date ආදිය) Paste කර Preview පරීක්ෂා කර Import කරන්න. (Google Sheet හි Staff_Import / Users tab වෙතින් කෙලින්ම Pull කිරීමද කළ හැකිය).'),

    subHeading('4.3 දැනට සිටින නිලධාරීන්ගේ තොරතුරු හා මුරපද යාවත්කාලීන කිරීම'),
    bullet('Edit / Desig (තනතුර / වසම / Staff ID සංස්කරණය)', 'නිලධාරියෙකුගේ Staff ID, නම, තනතුර, අංශය, GN වසම, First Appointment Date හෝ Leave Officer Assigned Designations වෙනස් කිරීමට "Edit / Desig" භාවිත කරන්න.'),
    bullet('Reset Password (තනි මුරපදය නැවත සැකසීම)', 'නිලධාරියෙකුට මුරපදය අමතක වූ විට "Reset Password" ඔබා නව මුරපදයක් (හෝ Leave@2026) ලබා දෙන්න.'),
    bullet('Common PW → Leave@2026 බොත්තම', 'තවමත් තාවකාලික මුරපදය වෙනස් කර නොමැති (Unchanged) සියලුම නිලධාරීන්ගේ පොදු මුරපදය එකවර Leave@2026 බවට පත් කිරීමට Staff Roster ඉහළ ඇති "Common PW → Leave@2026" බොත්තම භාවිත කරන්න.'),
    bullet('Remove', 'වැරදීමකින් ඇතුළත් කළ හෝ විශ්‍රාම/ස්ථාන මාරු වූ අනවශ්‍ය නිලධාරි ගිණුම් අක්‍රිය හෝ ඉවත් කිරීමට Remove භාවිත කරන්න.'),

    sectionHeading('5', 'Divisions, Designations සහ GN Divisions කළමනාකරණය'),
    step('පියවර 1', 'ටැබය විවෘත කිරීම', 'Admin Console → "Divisions & Designations" ටැබයට යන්න.'),
    step('පියවර 2', 'නව අංශ, තනතුරු හෝ ග්‍රාම නිලධාරී වසම් එක් කිරීම', 'Divisions, Designations හෝ GN Divisions කොටසේ ඇති කොටුවේ නම ටයිප් කර "+ Add" ඔබන්න.'),
    step('පියවර 3', 'අනවශ්‍ය ඒවා ඉවත් කිරීම (Delete)', 'ලැයිස්තුවේ ඇති අනවශ්‍ය හෝ වැරදි Division, Designation, හෝ GN Division ඉදිරියේ ඇති "Delete" (කුණු කූඩය) බොත්තම ඔබා ඉවත් කරන්න.'),

    sectionHeading('6', 'රජයේ ගැසට් නිවාඩු දින සහ චක්‍රලේඛ නීති (Holidays & Circular Rules)'),
    subHeading('6.1 Holidays Tab (රජයේ හා පෝය නිවාඩු දින)'),
    step('පියවර 1', 'නිවාඩු දිනයක් එක් කිරීම', 'Admin Console → "Holidays" වෙත ගොස් දිනය, ඉංග්‍රීසි නම, සිංහල නම සහ වර්ගය (Public / Poya / Mercantile) ලබා දී Add කරන්න. මෙම දින ස්වයංක්‍රීයව වැඩ කරන දින ගණනයෙන් ඉවත් වේ.'),
    step('පියවර 2', 'වැරදි නිවාඩු දිනයක් ඉවත් කිරීම', 'අදාළ දිනය ඉදිරියේ ඇති Delete බොත්තම ඔබන්න.'),
    subHeading('6.2 Circular Rules Tab (ආයතන සංග්‍රහ නීති සීමා)'),
    p('Admin Console → "Circular Rules" වෙතින් පහත සීමාවන් යාවත්කාලීන කළ හැකිය:'),
    bullet('Casual & Vacation Entitlements', 'අනියම් නිවාඩු (21), ආධුනික මාසික සීමාව (1), උපරිම අඛණ්ඩ අනියම් දින (6), විවේක නිවාඩු (24 / කණිෂ්ඨ 14), ඉදිරියට ගෙන යා හැකි උපරිමය (48).'),
    bullet('Medical, Short, Maternity & Approval Caps', 'වෛද්‍ය නිවාඩු (21), වෛද්‍ය සහතිකය අවශ්‍ය වන දින සීමාව (2), මාසික කෙටි නිවාඩු (2), මාතෘ (84) / පීතෘ (3), සහ Leave Officer අනුමත කළ හැකි උපරිම දින සීමාව (5).'),

    sectionHeading('7', 'වාර්තා, Excel Backup, පොදු 190 සහ Audit Logs'),
    bullet('Full Leave Backup (.xlsx)', 'Staff & Balances ඉහළ ඇති "Full Leave Backup (.xlsx)" බොත්තම මගින් සියලුම නිලධාරීන්ගේ ශේෂ, පෙර වසර 5 දත්ත, සියලු නිවාඩු අයදුම්පත් සහ නිවාඩු දින ඇතුළත් සම්පූර්ණ Excel ගොනුව එක click එකකින් download වේ.'),
    bullet('Reports (වාර්තා) සහ පොදු 190', 'Reports ටැබය මගින් අංශ අනුව නිවාඩු වාර්තා ද, පොදු 190 / Bulk General 190 මගින් Word (.docx) හා Print/PDF ආකෘති ද ලබාගත හැකිය.'),
    bullet('Audit Logs', 'පද්ධතියේ සිදුවූ සියලුම වෙනස්කම් (Login, Password resets, Rule changes, Leave approvals/edits) වේලාව සහ නිලධාරියා සමඟ Audit Logs ටැබයේ සටහන් වේ.'),

    sectionHeading('8', 'Google Sheets සහ Apps Script සම්බන්ධතාවය (Serverless Mode)'),
    step('පියවර 1', 'Apps Script Hub විවෘත කිරීම', 'වම් මෙනුවේ "Google Sheets & Apps Script" වෙත යන්න.'),
    step('පියවර 2', 'Code.gs යාවත්කාලීන කිරීම', 'පද්ධතියේ නව අංග (උදා: Duty Letter සඳහා Leave_Attachments sheet එක) ක්‍රියාත්මක වීමට, Hub එකෙන් නව Code.gs කේතය copy කර Google Apps Script වෙත paste කර "Deploy → Manage deployments → Edit → New version" ලෙස Deploy කරන්න.'),
    step('පියවර 3', 'Web App URL සහ Sync', 'නිවැරදි /exec URL එක ඇතුළත් කර Connect කරන්න. අවශ්‍ය විට "Sync Snapshot to Google Sheets" මගින් සියලු දත්ත Google Sheet වෙත sync කරන්න.'),

    new Paragraph({ children: [new PageBreak()] }),
    sectionHeading('9', 'System Admin ක්ෂණික යොමු වගුව (Quick Reference Summary)'),
    infoTable(
      ['කාර්යය (Task)', 'යා යුතු ස්ථානය (Menu / Tab)', 'ප්‍රධාන බොත්තම / සටහන'],
      [
        ['නව නිලධාරියෙකු එක් කිරීම', 'Admin Console → Staff & Balances', '+ Add Staff Officer (Email අනිවාර්ය නොවේ)'],
        ['නිලධාරීන් විශාල පිරිසක් එක් කිරීම', 'Admin Console → Staff & Balances', 'Bulk Import / Paste'],
        ['වෙනස් නොකළ මුරපද Leave@2026 කිරීම', 'Admin Console → Staff & Balances', 'Common PW → Leave@2026'],
        ['තනතුර / Staff ID / GN වෙනස් කිරීම', 'Admin Console → Staff & Balances', 'Edit / Desig'],
        ['Division / Designation / GN ඉවත් කිරීම', 'Admin Console → Divisions & Designations', 'Delete බොත්තම'],
        ['රජයේ / පෝය නිවාඩු දින සැකසීම', 'Admin Console → Holidays', 'Add Holiday / Delete'],
        ['චක්‍රලේඛ නීති සීමා වෙනස් කිරීම', 'Admin Console → Circular Rules', 'Save Circular Rules'],
        ['සම්පූර්ණ Excel Backup ලබාගැනීම', 'Admin Console → Staff & Balances', 'Full Leave Backup (.xlsx)'],
        ['Google Apps Script යාවත්කාලීන කිරීම', 'Google Sheets & Apps Script', 'Copy Code.gs → Deploy New Version'],
      ],
      [34, 34, 32]
    ),
  ];

  return new Document({
    sections: [
      {
        properties: {
          page: {
            margin: { top: 720, bottom: 720, left: 820, right: 820 },
          },
        },
        children,
      },
    ],
  });
}

export function createLeaveOfficerGuideDocument(): Document {
  const children: (Paragraph | Table)[] = [
    ...coverBanner(
      'නිවාඩු විෂය භාර නිලධාරි (Leave Officer / Leave Admin) — පියවරෙන් පියවර උපදෙස් අත්පොත',
      'LEAVE OFFICER (LEAVE ADMIN) — COMPLETE STEP-BY-STEP USER GUIDE',
      'MDS/LMS/GUIDE/LEAVE-OFFICER/2026'
    ),

    sectionHeading('1', 'හැඳින්වීම සහ Leave Officer වගකීම් (Role Overview)'),
    p(
      'මාතර ප්‍රාදේශීය ලේකම් කාර්යාලයේ නිවාඩු විෂය භාර නිලධාරි (Leave Officer / Leave Admin) හට System Admin විසින් තමන්ට පවරා ඇති තනතුරු කාණ්ඩවල (Assigned Designations) සියලු නිලධාරීන්ගේ නිවාඩු අයදුම්පත් පරීක්ෂා කිරීම, අනුමත කිරීම (දින 5 දක්වා හෝ නියමිත සීමාව තුළ), නිවාඩු ශේෂ ගැළපීම, අතින් නිවාඩු ඇතුළත් කිරීම (Manual Entry), පොදු 190 පත්‍රයට විශේෂ සටහන් (Special Notes) එක් කිරීම සහ මාසික Excel Backup ලබාගැනීම පැවරේ.'
    ),

    sectionHeading('2', 'පද්ධතියට පිවිසීම සහ මාසික Backup සිහිකැඳවීම (Login & Monthly Reminder)'),
    step('පියවර 1', 'පිවිසීම (Sign In)', 'ඔබගේ Staff ID, Username හෝ NIC සහ මුරපදය භාවිතා කර Sign In වන්න. තවමත් මුරපදය වෙනස් කර නැත්නම් ආරම්භක පොදු මුරපදය Leave@2026 භාවිත කර පිවිස "Profile & Security" හිදී නව මුරපදයක් සකසන්න.'),
    step('පියවර 2', 'මාසික Full Leave Backup සිහිකැඳවීම', 'සෑම නව මාසයක් ආරම්භයේදීම Dashboard ඉහළින් සහ Notifications (සීනුව) තුළ "මාසික සම්පූර්ණ නිවාඩු Backup සිහිකැඳවීම" පෙන්වයි. එහි ඇති "Full Leave Backup (.xlsx)" බොත්තම ඔබා Excel ගොනුව සුරක්ෂිතව බාගත කරන්න ("Remind Tomorrow" මගින් තාවකාලිකව කල් දැමිය හැකිය).'),
    step('පියවර 3', 'පෞද්ගලික පැතිකඩ', 'Profile & Security හිදී ඔබට පළමු පත්වීම් දිනය (First Appointment Date), දුරකථන අංකය ආදිය යාවත්කාලීන කළ හැකිය (Email අනිවාර්ය නොවේ).'),

    sectionHeading('3', 'නිවාඩු අනුමත කිරීමේ පිළිවෙළ (3-Step Approval Workflow)'),
    p('නිලධාරියෙකු නිවාඩුවක් ඉදිරිපත් කළ පසු පද්ධතිය පහත අනුපිළිවෙළට අනිවාර්යයෙන් ක්‍රියාත්මක වේ:'),
    step('1 වන පියවර', 'වැඩබලන නිලධාරි (1. Covering Officer — සිටී නම් පමණි)', 'අයදුම්කරු වැඩබලන නිලධාරියෙකු නම් කර ඇත්නම්, පළමුව එම නිලධාරියා තම Dashboard / Approvals හි "වැඩබැලීම පිළිගන්න (Tick)" කළ යුතුය. එතෙක් Recommend සහ Approve බොත්තම් අගුළු දමා (Locked) තිබේ. (වැඩබලන නිලධාරියෙකු නොමැති නම් කෙලින්ම 2 වන පියවරට යයි.)'),
    step('2 වන පියවර', 'නිර්දේශ කරන නිලධාරි (2. Recommending Officer)', 'වැඩබලන නිලධාරි Tick කළ පසු නිර්දේශ කරන නිලධාරියා "Recommend" කළ යුතුය. එතෙක් Approving Officer අගුළු දමා ඇත.'),
    step('3 වන පියවර', 'අනුමත කරන නිලධාරි (3. Approving Officer / DS Sanction)', 'නිර්දේශයෙන් පසු Approving Officer හට "Approve" හෝ "Reject" කළ හැකිය. (නිවාඩු දින 5කට වැඩි විට, මාතෘ/පීතෘ/වැටුප් රහිත හෝ DS Sanction තේරූ විට අවසන් අනුමැතිය ප්‍රාදේශීය ලේකම් / Super Admin වෙත යොමු වේ.)'),
    calloutBox(
      'Duty Leave රාජකාරි ලිපිය පරීක්ෂා කිරීම (Duty Letter View & Download)',
      [
        '• නිලධාරියෙකු Duty Leave (රාජකාරි නිවාඩු) සඳහා නිල ලිපියක් (PDF හෝ ඡායාරූපයක්) attach කර ඇත්නම්, Approvals වගුවේ හෝ Approve/Review Popup කවුළුව ඇතුළත "Duty Letter / රාජකාරි ලිපිය" බොත්තම දිස්වේ.',
        '• එය මත click කර ලිපිය පරීක්ෂා කර (Preview) හා Download කරගෙන නිවාඩුව නිර්දේශ/අනුමත කරන්න.',
      ],
      'tip'
    ),

    sectionHeading('4', 'නිවාඩු සංස්කරණය හා නිවැරදි කිරීම (Approvals Queue & Edit/Correct)'),
    p('වම් මෙනුවේ "නිවාඩු අනුමැතිය / නිවාඩු අංශය (Approvals Queue)" හිදී:'),
    bullet('Pending / Recommended නිවාඩු සංස්කරණය (Edit Leave)', 'ඔබට අයත් තනතුරුවල නිලධාරීන්ගේ Pending හෝ Recommended නිවාඩුවක දින, නිවාඩු වර්ගය, Return Date හෝ MC Ref වැරදි නම් "Edit Leave" මගින් නිවැරදි කළ හැකිය.'),
    bullet('අනුමත කළ නිවාඩු නිවැරදි කිරීම (Correct)', 'දැනටමත් Approved වූ නිවාඩුවක දෝෂයක් ඇත්නම් "Correct" බොත්තම ඔබා නිවැරදි කිරීමට හේතුව (Mandatory Audit Reason) සටහන් කර Save කරන්න — පද්ධතිය ස්වයංක්‍රීයව පැරණි ශේෂය ආපසු හරවා නව දින ගණන අඩු කරයි.'),
    bullet('ඉකුත් නිවාඩු අනුමත කිරීම (Lapsed Leave Approval)', 'ඉකුත් නිවාඩු (Lapsed) අනුමත කරන විට පෙර වසර 5 විවේක නිවාඩු ශේෂ වගුව දිස්වන අතර අඩු කළ යුතු වසර තෝරා අනුමත කළ හැකිය.'),
    bullet('අයදුම්කරුගේ Pending නිවාඩු Edit කිරීම (Applicant Info)', 'නිලධාරීන් විසින්ම තම Pending නිවාඩු (Covering/Recommend/Approve නිලධාරීන් Tick කිරීමට පෙර) දින, නිවාඩු වර්ගය හා නිලධාරීන් Edit කළ හැකි බවද සලකන්න.'),

    sectionHeading('5', 'පරිපාලන කොටස — නිවාඩු ශේෂ සහ Manual Leave Entry'),
    p('Admin Console → "Staff & Balances" වෙත ගොස් ඔබට අදාළ නිලධාරීන් සඳහා පහත කාර්යයන් කළ හැකිය:'),
    subHeading('5.1 වත්මන් සහ පසුගිය වසර 5 නිවාඩු ශේෂ සැකසීම'),
    step('පියවර 1', 'වත්මන් වසරේ ශේෂ (Adjust Balance)', 'නිලධාරියා ඉදිරියේ ඇති "Adjust" බොත්තම ඔබා Casual, Vacation, Carried Forward, Medical, Duty, No-Pay, Special ශේෂ වෙනස් කර අනිවාර්ය Audit Reason එක සටහන් කර Save කරන්න.'),
    step('පියවර 2', 'පසුගිය වසර 5 ශේෂ (5-Yr History)', '"5-Yr History" බොත්තම මගින් පෙර වසර 5 සඳහා Casual හා Vacation හිමිකම සහ භාවිතය වෙන වෙනම යාවත්කාලීන කරන්න. විශාල පිරිසකගේ පෙර වසර දත්ත එකවර දැමීමට "Bulk Past-Year Import" භාවිත කරන්න.'),

    subHeading('5.2 Manual Final Leave Entry (+ Manual Leave Entry)'),
    step('පියවර 1', 'කවුළුව විවෘත කිරීම', '"Manual Leave Entry" බොත්තම ඔබන්න (ලේඛන පොත්වලින් හෝ පැරණි ලිපිගොනුවලින් කෙලින්ම අනුමත නිවාඩු ලෙස ඇතුළත් කිරීමට).'),
    step('පියවර 2', 'විස්තර ඇතුළත් කිරීම', 'නිලධාරියා (NIC/Staff ID), නිවාඩු වර්ගය, ආරම්භක දිනය, Return to Service Date, වැඩ කරන දින ගණන (Medical/Half-Pay/No-Pay/Local/Foreign සඳහා මාස හා දින ලෙස) ඇතුළත් කරන්න.'),
    step('පියවර 3', 'Duty Leave ලිපියක් ඇමිණීම & Balance Deduct', 'නිවාඩු වර්ගය DUTY නම් අදාළ Duty Letter (PDF/Photo) මෙහිදීම Attach කළ හැකිය. පැරණි වසරක සටහනක් නම් "Deduct from current-year balance" tick එක ඉවත් කර Save කරන්න.'),

    subHeading('5.3 හිලව් නිවාඩු (+ Lieu Leave Direct Entry)'),
    p('නිලධාරියා ඉදිරියේ ඇති "+ Lieu" බොත්තම ඔබා රජයේ/සති අන්ත රාජකාරි දිනය සඳහන් කර Super Admin අනුමැතියකින් තොරව කෙලින්ම හිලව් නිවාඩු (Lieu Leave) ලියාපදිංචි කළ හැකිය.'),

    sectionHeading('6', 'පොදු 190 ආකෘතිය (General 190) සහ විශේෂ සටහන් (Special Notes)'),
    subHeading('6.1 පොදු 190 මුද්‍රණය සහ Word (.docx) බාගත කිරීම'),
    bullet('තනි නිලධාරියෙකුගේ පොදු 190', 'Staff Roster හි නිලධාරියා ඉදිරියේ ඇති "පොදු 190" බොත්තම ඔබා වර්ෂය තෝරා "Download Word (.docx)" හෝ "Print / Save PDF" ලබාගන්න.'),
    bullet('සියලු නිලධාරීන්ගේ පොදු 190 (Bulk General 190)', 'Admin Console හි "Bulk General 190" බොත්තම මගින් අංශය අනුව සියලු නිලධාරීන්ගේ පොදු 190 පත්‍ර එකම Word (.docx) හෝ Multi-page PDF ගොනුවක් ලෙස ලබාගන්න.'),

    subHeading('6.2 පොදු 190 ආකෘතියට Special Note එක් කරන ආකාරය'),
    step('පියවර 1', 'සටහන් කවුළුව විවෘත කිරීම', 'ක්‍රම දෙකකින් විවෘත කළ හැකිය: (අ) Staff Roster හි නිලධාරියා ඉදිරියේ ඇති "Special Note" බොත්තම ඔබන්න, හෝ (ආ) නිලධාරියාගේ "පොදු 190" පත්‍රය විවෘත කර ඉහළ තීරුවේ ඇති "Add {Year} Note / Edit {Year} Note" බොත්තම ඔබන්න.'),
    step('පියවර 2', 'වර්ෂය සහ සටහන ලිවීම', 'අදාළ වර්ෂය තෝරා විශේෂ සටහන (උදා: වැඩබැලීමේ දීමනා, ස්ථාන මාරු, වැටුප් රහිත/වර්ධක සටහන් — අක්ෂර 1000 දක්වා) ටයිප් කර "Save Note" ඔබන්න. අවශ්‍ය නම් "Clear Note" මගින් ඉවත් කළ හැකිය.'),
    step('පියවර 3', 'පොදු 190 අවසානයේ පෙන්වීම', 'සුරැකූ පසු එම විශේෂ සටහන 190 පොදු ආකෘති පත්‍රයේ වගුවට හා වාර්ෂික එකතුවට පහළින් අවසානයටම ("විශේෂ සටහන් (Special Note): ...") Print/PDF සහ Word (.docx) (තනි හා Bulk) යන සියල්ලෙහිම ස්වයංක්‍රීයව එකතු වේ.'),

    sectionHeading('7', 'අනෙකුත් පහසුකම්: Divisions/Designations ඉවත් කිරීම, Reports සහ Full Backup'),
    bullet('Divisions, Designations & GN Divisions', 'Admin Console → "Divisions & Designations" ටැබය වෙත ගොස් අලුත් අංශ/තනතුරු/GN වසම් එකතු කිරීමටත්, අනවශ්‍ය ඒවා "Delete" කිරීමටත් Leave Officer හට බලය ඇත.'),
    bullet('Full Leave Backup (.xlsx)', 'Admin Console හි "Full Leave Backup (.xlsx)" බොත්තම මගින් සියලුම නිලධාරීන්ගේ වත්මන් ශේෂ, පෙර වසර 5 දත්ත, නිවාඩු ඉල්ලීම් සහ නිවාඩු දින එකම Excel ගොනුවකින් download වේ.'),
    bullet('Reports (වාර්තා) & Audit Logs', 'Reports ටැබයෙන් කාර්යාල නිවාඩු විශ්ලේෂණ වාර්තා ද, Audit Logs ටැබයෙන් සියලු නිවාඩු ක්‍රියාකාරකම් වාර්තා ද පරීක්ෂා කළ හැකිය.'),

    sectionHeading('8', 'පෞද්ගලික නිවාඩු අයදුම් කිරීමේ පහසුකම් (Personal Leave Tools)'),
    p('Leave Officer තම පෞද්ගලික නිවාඩු අයදුම් කිරීමේදී:'),
    bullet('Auto-Saved Officers', 'කලින් තෝරාගත් Covering / Recommending / Approving Officers ස්වයංක්‍රීයව පිරවෙන අතර Remove (×) හෝ Clear All මගින් වෙනස් කළ හැකිය.'),
    bullet('Duty Letter Attachment', 'Duty Leave සඳහා PDF/Photo ලිපියක් attach කළ හැකිය.'),
    bullet('Pending Leave Edit', 'Covering / Recommending / Approving නිලධාරීන් Tick කිරීමට පෙර නිවාඩු වර්ගය, දින, හේතුව, Duty Letter හා නිලධාරීන් Edit කළ හැකිය.'),

    new Paragraph({ children: [new PageBreak()] }),
    sectionHeading('9', 'Leave Officer ක්ෂණික යොමු වගුව (Quick Reference Summary)'),
    infoTable(
      ['කාර්යය (Task)', 'යා යුතු ස්ථානය (Menu / Tab)', 'ප්‍රධාන බොත්තම / ක්‍රියාව'],
      [
        ['නිවාඩු අනුමත කිරීම / ප්‍රතික්ෂේප කිරීම', 'Approvals Queue (නිවාඩු අංශය)', 'Approve / Reject (Covering හා Recommend පසුව)'],
        ['Duty Leave ලිපිය බැලීම / බාගැනීම', 'Approvals Queue / Review Modal', 'Duty Letter / රාජකාරි ලිපිය'],
        ['Pending / Approved නිවාඩු නිවැරදි කිරීම', 'Approvals Queue (නිවාඩු අංශය)', 'Edit Leave / Correct'],
        ['සම්පූර්ණ Excel Backup ගැනීම', 'Dashboard Banner හෝ Admin Console', 'Full Leave Backup (.xlsx)'],
        ['නිවාඩු ශේෂ හා වසර 5 ශේෂ ගැළපීම', 'Admin Console → Staff & Balances', 'Adjust / 5-Yr History / Bulk Past-Year Import'],
        ['පොත්වලින් නිවාඩු ඇතුළත් කිරීම', 'Admin Console → Staff & Balances', '+ Manual Leave Entry (Duty Letter සහිතව)'],
        ['හිලව් නිවාඩු (Lieu) සෘජුව දැමීම', 'Admin Console → Staff & Balances', '+ Lieu'],
        ['පොදු 190 පත්‍රයට Special Note දැමීම', 'Staff Directory / පොදු 190 Modal', 'Special Note / Add {Year} Note (අවසානයට එක් වේ)'],
        ['තනි හා සියලු පොදු 190 (.docx / PDF)', 'Admin Console → Staff & Balances', 'පොදු 190 / Bulk General 190'],
        ['අනවශ්‍ය Division / Designation මැකීම', 'Admin Console → Divisions & Designations', 'Delete බොත්තම'],
      ],
      [34, 33, 33]
    ),
  ];

  return new Document({
    sections: [
      {
        properties: {
          page: {
            margin: { top: 720, bottom: 720, left: 820, right: 820 },
          },
        },
        children,
      },
    ],
  });
}

function triggerDocxDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function downloadSystemAdminGuideDocx(): Promise<void> {
  const doc = createSystemAdminGuideDocument();
  const blob = await Packer.toBlob(doc);
  triggerDocxDownload(blob, 'Matara_DS_System_Admin_User_Guide.docx');
}

export async function downloadLeaveOfficerGuideDocx(): Promise<void> {
  const doc = createLeaveOfficerGuideDocument();
  const blob = await Packer.toBlob(doc);
  triggerDocxDownload(blob, 'Matara_DS_Leave_Officer_User_Guide.docx');
}
