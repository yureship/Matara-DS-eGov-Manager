import { BranchId, SectionId, StaffRole, SubSectionId } from '../types';
import { ALL_BRANCH_IDS, ALL_SECTION_IDS, normalizeNic } from './sriLankaUtils';

export interface PdfStaffSeedEntry {
  nic: string;
  needsNic?: boolean;
  fullName: string;
  designation: string;
  division: string;
  staffDivision: string;
  branches: BranchId[];
  sections: SectionId[];
  subSections: SubSectionId[];
  role: StaffRole;
  defaultSubjects?: string[];
}

export function mapDivisionStringToBranchesAndSections(
  divisionRaw: string,
  designationRaw: string = ''
): {
  branches: BranchId[];
  sections: SectionId[];
  subSections: SubSectionId[];
  staffDivision: string;
  role: StaffRole;
  defaultSubjects: string[];
} {
  const div = divisionRaw.trim().toLowerCase();
  const des = designationRaw.trim();
  const desLower = des.toLowerCase();

  // Executive / All branch
  if (
    div.includes('all branch') ||
    div.includes('සියලුම') ||
    des.includes('ප්‍රාදේශීය ලේකම්') ||
    des.includes('පරිපාලන නිලධාරී') ||
    desLower.includes('divisional secretary') ||
    desLower.includes('administrative officer')
  ) {
    let role: StaffRole = 'administrative_officer';
    if (des.includes('සහකාර ප්‍රාදේශීය ලේකම්') || desLower.includes('assistant ds')) role = 'assistant_ds';
    else if (des.includes('ප්‍රාදේශීය ලේකම්') || desLower.includes('divisional secretary')) role = 'divisional_secretary';
    return {
      branches: [...ALL_BRANCH_IDS],
      sections: [...ALL_SECTION_IDS],
      subSections: [],
      staffDivision: 'විධායක / සියලුම අංශ (All Branches)',
      role,
      defaultSubjects: [],
    };
  }

  const branches = new Set<BranchId>();
  const sections = new Set<SectionId>();
  const subSections = new Set<SubSectionId>();
  const subjects: string[] = [];

  if (div.includes('establishment') || div.includes('ආයතන')) branches.add('B01');
  if (div.includes('administration') || div.includes('පාලන')) branches.add('B02');
  if (div.includes('account') || div.includes('finance') || div.includes('ගිණුම්')) branches.add('B03');
  if (div.includes('registrar') || div.includes('රෙජිස්ට්‍රාර්')) branches.add('B04');
  if (div.includes('samurdhi') || div.includes('සමෘද්ධි')) branches.add('B05');
  if (div.includes('land') || div.includes('ඉඩම්')) branches.add('B06');
  if (div.includes('development') || div.includes('සංවර්ධන')) branches.add('B07');
  if (div.includes('grama') || div.includes('nildhari') || div.includes('niladhari') || div.includes('ග්‍රාම')) {
    branches.add('B08');
  }

  // Social Services or specialty subject mapping with sub-section precision
  const isSocialServices = div.includes('social') || div.includes('සමාජ');
  if (isSocialServices) {
    if (des.includes('පරිසර') || desLower.includes('parisara') || desLower.includes('environment')) sections.add('01');
    if (des.includes('ඵලදායීතා') || des.includes('ඵලදායිතා') || desLower.includes('productivity') || desLower.includes('paladayitha')) sections.add('02');
    if (des.includes('දේශීය වෛද්‍ය') || des.includes('ආයුර්වේද') || desLower.includes('ayurveda') || desLower.includes('indigenous')) sections.add('03');
    if (des.includes('අන්තරායකර') || des.includes('මත්ද්‍රව්‍ය') || desLower.includes('drug')) sections.add('04');
    if (des.includes('සමථ') || desLower.includes('samatha') || desLower.includes('mediation')) sections.add('05');
    if (des.includes('ක්‍රීඩා') || desLower.includes('krida') || desLower.includes('sport')) sections.add('06');
    if (des.includes('විදේශ රැකියා') || desLower.includes('foreign employment') || desLower.includes('slbfe')) sections.add('07');
    if (des.includes('නිපුණතා') || des.includes('කුඩා ව්‍යාපාර') || desLower.includes('skill') || desLower.includes('enterprise') || desLower.includes('sedu')) sections.add('08');
    if (des.includes('උපදේශන') || des.includes('මනෝ') || des.includes('මානව සම්පත්') || desLower.includes('counsel')) sections.add('09');
    if (des.includes('තරුණ') || desLower.includes('youth')) sections.add('10');
    if (des.includes('බෞද්ධ') || des.includes('පූජා භූමි') || des.includes('දහම් පාස') || des.includes('විහාර') || desLower.includes('buddhist')) {
      sections.add('11');
      if (des.includes('පූජා භූමි')) {
        ['11a', '11j', '11k'].forEach((s) => subSections.add(s));
      } else if (des.includes('දහම් පාස')) {
        ['11b', '11d', '11e', '11f', '11g', '11h', '11i', '11j'].forEach((s) => subSections.add(s));
      } else {
        ['11a', '11b', '11c', '11d', '11e', '11f', '11g', '11h', '11i', '11j', '11k', '11l', '11m'].forEach((s) =>
          subSections.add(s)
        );
      }
    }
    if (des.includes('ආපදා') || desLower.includes('disaster')) {
      sections.add('12');
      ['12a', '12b', '12c', '12d'].forEach((s) => subSections.add(s));
    }
    if (des.includes('සංස්කෘතික') || des.includes('කලා') || desLower.includes('cultural')) {
      sections.add('13');
      ['13a', '13b', '13c', '13d', '13e'].forEach((s) => subSections.add(s));
    }
    if (des.includes('නිවාස') || desLower.includes('housing')) {
      sections.add('14');
      subSections.add('14f');
    }
    if (des.includes('ආබාධිත') || desLower.includes('disab')) {
      sections.add('14');
      ['14a', '14d'].forEach((s) => subSections.add(s));
    }
    if (des.includes('වකුගඩු') || desLower.includes('kidney') || desLower.includes('ckdu')) {
      sections.add('14');
      subSections.add('14b');
    }
    if (des.includes('ස්වේච්ඡා') || desLower.includes('ngo') || desLower.includes('voluntary')) {
      sections.add('14');
      subSections.add('14c');
    }
    if (
      des.includes('සමාජ සේවා') ||
      des.includes('ළමා') ||
      des.includes('ළමාවිය') ||
      des.includes('පරිවාස') ||
      des.includes('වනිතා') ||
      des.includes('වෙරළ') ||
      des.includes('ඒකාබද්ධතා') ||
      des.includes('සංඛ්‍යාලේඛණ') ||
      des.includes('ග්‍රා.ආර්ථික') ||
      des.includes('කළමනාකරණ') ||
      des.includes('කාර්යාල') ||
      desLower.includes('social service')
    ) {
      sections.add('14');
      if (des.includes('සමාජ සේවා') || desLower.includes('social service')) {
        ['14a', '14b', '14c', '14d', '14e', '14f', '14g', '14h', '14i', '14j'].forEach((s) => subSections.add(s));
      }
    }
    if (des.includes('වැඩිහිටි') || desLower.includes('elder') || desLower.includes('senior')) {
      sections.add('15');
      ['15a', '15b'].forEach((s) => subSections.add(s));
    }
    if (des.includes('ප්‍රජා විශෝධන') || des.includes('විශෝධන') || desLower.includes('correction') || desLower.includes('probation')) {
      sections.add('16');
      ['16a', '16b'].forEach((s) => subSections.add(s));
    }
    if (sections.size === 0) {
      sections.add('14');
      subSections.add('14a');
    }
  }

  // Extract parenthetical subject note or specialty role as starter subject tag
  const parenMatch = des.match(/\(([^)]+)\)/);
  if (parenMatch && parenMatch[1]) {
    subjects.push(parenMatch[1].trim());
  } else if (des.includes('විදාතා') || desLower.includes('vidatha')) {
    subjects.push('විදාතා තාක්ෂණ ඒකකය (Vidatha)');
  } else if (des.includes('විශ්‍රාම වැටුප්') || desLower.includes('pension')) {
    subjects.push('විශ්‍රාම වැටුප් (Pensions)');
  } else if (des.includes('හැඳුනුම්පත්') || des.includes('හැදුනුම්පත්') || desLower.includes('nic')) {
    subjects.push('ජාතික හැඳුනුම්පත් (NIC)');
  }

  // Role heuristic
  let role: StaffRole = 'subject_officer';
  if (
    des.includes('අංශ ප්‍රධානී') ||
    des.includes('ප්‍රධාන ලිපිකරු') ||
    desLower.includes('section head') ||
    desLower.includes('head of') ||
    desLower.includes('chief clerk')
  ) {
    role = 'section_head';
  } else if (
    des.includes('ගණකාධිකාරී') ||
    des.includes('නියෝජ්‍ය අධ්‍යක්ෂ') ||
    des.includes('සහකාර අධ්‍යක්ෂ') ||
    des.includes('පරිපාලන ග්‍රාම නිලධාරී') ||
    des.includes('අතිරේක දිස්ත්‍රික් රෙජිස්ට්‍රාර්') ||
    des.includes('මාණ්ඩලික') ||
    desLower.includes('accountant') ||
    desLower.includes('deputy director') ||
    desLower.includes('assistant director') ||
    desLower.includes('staff officer') ||
    desLower.includes('additional district registrar')
  ) {
    role = 'branch_staff_officer';
  } else if (
    des.includes('කළමනාකරණ සේවා') ||
    des.includes('කාර්යාල කාර්ය සහායක') ||
    des.includes('ලේඛන සහකාර') ||
    des.includes('මුරකරු') ||
    des.includes('රියදුරු') ||
    des.includes('පිළිගැනීමේ') ||
    desLower.includes('records') ||
    desLower.includes('management service') ||
    desLower.includes('office assistant')
  ) {
    role = 'records_officer';
  }

  // Strict single-branch exclusivity for non-executive officers
  const primaryBranchList: BranchId[] = isSocialServices
    ? []
    : branches.size > 0
    ? [Array.from(branches)[0]]
    : [];
  const primaryBranch = primaryBranchList[0];

  let staffDivision = divisionRaw.trim() || 'ආයතන අංශය (Establishments)';
  if (isSocialServices) staffDivision = 'සමාජ සේවා අංශය (Social Services Division)';
  else if (primaryBranch === 'B01') staffDivision = 'ආයතන අංශය (Establishments)';
  else if (primaryBranch === 'B02') staffDivision = 'පාලන අංශය (Administration)';
  else if (primaryBranch === 'B03') staffDivision = 'ගිණුම් අංශය (Accounts)';
  else if (primaryBranch === 'B04') staffDivision = 'රෙජිස්ට්‍රාර් අංශය (Registrar)';
  else if (primaryBranch === 'B05') staffDivision = 'සමෘද්ධි අංශය (Samurdhi)';
  else if (primaryBranch === 'B06') staffDivision = 'ඉඩම් අංශය (Lands)';
  else if (primaryBranch === 'B07') staffDivision = 'සංවර්ධන අංශය (Development)';
  else if (primaryBranch === 'B08') staffDivision = 'ග්‍රාම නිලධාරී අංශය (Grama Niladhari)';

  return {
    branches: primaryBranchList,
    sections: isSocialServices ? Array.from(sections) : [],
    subSections: isSocialServices ? Array.from(subSections) : [],
    staffDivision,
    role,
    defaultSubjects: subjects,
  };
}

interface RawPdfRow {
  nic: string;
  needsNic?: boolean;
  fullName: string;
  designation: string;
  division: string;
  extraSections?: SectionId[];
}

const RAW_PDF_ROWS: RawPdfRow[] = [
  // Page 1
  { nic: '197476200296', fullName: 'කේ.කේ. රූපා මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Development' },
  { nic: '197953801015', fullName: 'ජී.එල්.පී.සී. කල්‍යාණි මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Development' },
  { nic: '800373999V', fullName: 'පී.එම්. හේවාපතිරණ මයා', designation: 'සංවර්ධන නිලධාරි', division: 'Development' },
  { nic: '865832222V', fullName: 'ටී.එච්.එන්. කන්දගේ මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Registrar' },
  { nic: '785911750V', fullName: 'ටී.සී.එන්. විතාරණ මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Establishment' },
  { nic: '848652857V', fullName: 'ආර්.එච්.ඩී.ඒ. කුලසිරි මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Development' },
  { nic: '816170605V', fullName: 'බී.කේ.ඩබ්. කුමුදුනි මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Development' },
  { nic: '198601702658', fullName: 'ඩබ්.ඒ.සී. මධුරංග මයා', designation: 'සංවර්ධන නිලධාරි', division: 'Establishment' },
  { nic: '797460389V', fullName: 'ඒ.අයි.ආර්. ගමගේ මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Administration' },
  { nic: '198456000031', fullName: 'ආර්.ඩබ්.ඒ.ආර්. මදුමාලි මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Development' },
  { nic: '197053303629', fullName: 'එච්.ජී.එන්.අයි. නානායක්කාර මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Establishment' },
  { nic: '737730999V', fullName: 'ඒ.එච්. ප්‍රීතිකා ලසන්ති මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Registrar' },
  { nic: '858651727V', fullName: 'ජී.ඊ.එස්. කුලසිංහ මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Accounts & Finance' },
  { nic: '878302508V', fullName: 'ජී.පී.සී. කුමාරි මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Accounts & Finance' },
  { nic: '827623504V', fullName: 'බී.ජී.අයි.එස්. මල්කාන්ති මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Establishment' },
  { nic: '836520220V', fullName: 'ඒ.වී.ඩී. නදීශානි මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Registrar' },
  { nic: '757332337V', fullName: 'එන්.අයි. ගමගේ මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Establishment' },
  { nic: '867993940V', fullName: 'එස්.ඩී. සේනාධීර මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Accounts & Finance' },
  { nic: '848193445V', fullName: 'ඩී.ඒ.පී. ජයසිංහ මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Accounts & Finance' },
  { nic: '857593103V', fullName: 'ඒ.පී.එච්.එම්. ආරච්චිගේ මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Social Services', extraSections: ['14'] },
  { nic: '848303356V', fullName: 'කේ.එම්. අයෝමි මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Development' },
  { nic: '745533230V', fullName: 'ඩබ්.ජී.එන්. අනුරාධා මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Registrar' },
  { nic: '865361076V', fullName: 'ඩබ්.පී.පී. සිරිමාලි මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Accounts & Finance' },
  { nic: '713532789V', fullName: 'ජී.එස්.ඒ. කුමාර මයා', designation: 'සංවර්ධන නිලධාරි', division: 'Establishment' },
  { nic: '866051437V', fullName: 'එන්.පී. වීරසිංහ මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Social Services', extraSections: ['14'] },
  { nic: '727943030V', fullName: 'එච්. හීන්පැල්ලගේ මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Registrar' },
  { nic: '812353373V', fullName: 'කේ.ඒ.එච්.සී. උදයාංගන මයා', designation: 'සංවර්ධන නිලධාරි', division: 'Accounts & Finance' },
  { nic: '845703922V', fullName: 'එල්.පී.ආර්. ගුණවර්ධන මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Registrar' },
  { nic: '885272029V', fullName: 'එන්.එන්. ලලනි මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Accounts & Finance' },
  { nic: '800951011V', fullName: 'එච්.කේ. ප්‍රියන්ත මයා', designation: 'සංවර්ධන නිලධාරි', division: 'Accounts & Finance' },
  { nic: '198373104453', fullName: 'කේ.එච්.එන්. ප්‍රියංගිකා මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Accounts & Finance' },
  { nic: '198270104133', fullName: 'එස්.කේ. වීරසිංහ මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Social Services', extraSections: ['14'] },
  { nic: '896793225V', fullName: 'ජී.එස්.සී. කල්‍යාණි මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Accounts & Finance' },
  { nic: '888513329V', fullName: 'එච්.වයි.සී. දුර්නිමා මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Registrar' },
  { nic: '897073404V', fullName: 'එන්.පී.ජී.ඩී. තරානි මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Registrar' },
  { nic: '907443604V', fullName: 'ඩබ්.ටී. මනෝරි මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Registrar' },
  { nic: '898662250V', fullName: 'එස්.පී.අයි. මධුෂානි මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Establishment' },
  { nic: '886083238V', fullName: 'එම්.ජී.ටී.පී. සේපාල මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Registrar' },

  // Page 2
  { nic: '916090471V', fullName: 'එල්.කේ.කේ. මාධවී මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Accounts & Finance' },
  { nic: '817460755V', fullName: 'කේ.ජී.ආර්. වාසනා මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Land' },
  { nic: '875580469V', fullName: 'එම්.කේ.සී.ජේ. පෙරේරා මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Registrar' },
  { nic: '917882690V', fullName: 'එච්.කේ.ජී.එස්. චාමිකා මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Accounts & Finance' },
  { nic: '838134378V', fullName: 'ටී.ආර්. ජයතුංග මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Land' },
  { nic: '895704300V', fullName: 'ඩී.පී.ඒ.ටී. මදුමාලි මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Registrar' },
  { nic: '925202096V', fullName: 'බී.සී. නදිරංගි මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Accounts & Finance' },
  { nic: '198577200547', fullName: 'ටී.පී. විජේසිංහ මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Land' },
  { nic: '856214311V', fullName: 'කේ.කේ.එම්. හේෂාණි මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Establishment' },
  { nic: '866723834V', fullName: 'බී.යූ.එන්. ජයංගනී මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Establishment' },
  { nic: '895022357V', fullName: 'ආර්.පී.ජී.ඩී.එස්. ජයතිලක මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Social Services', extraSections: ['14'] },
  { nic: '868033673V', fullName: 'ජී.එස්. දිල්රුක්ෂි මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Establishment' },
  { nic: '855524309V', fullName: 'ඩී.ඩී.ඩී.එස්. සමරසිංහ මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Establishment' },
  { nic: '837122155V', fullName: 'බී.එච්.ඩී. චන්ද්‍රිකා මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Registrar' },
  { nic: '866843805V', fullName: 'ඩබ්.කේ.ඒ.එල්. කාංචනී මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Accounts & Finance' },
  { nic: '198353103549', fullName: 'කේ.කේ.ආර්. දයාංගනී මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Establishment' },
  { nic: '836983351V', fullName: 'ඒ.ටී.එන්.ඒ. ජයමිණි මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Establishment' },
  { nic: '875421131V', fullName: 'කේ.එච්.ඒ. ප්‍රියමාලී මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Land' },
  { nic: '198657303976', fullName: 'එච්.ඩබ්.ටී. ෂශිනිකා මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Land' },
  { nic: '935841712V', fullName: 'එච්.එම්.එම්.ආර්. ආරියවංශ මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Land' },
  { nic: '887502277V', fullName: 'අයි.එස්. හෙට්ටිආරච්චිගේ මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Development' },
  { nic: '906690322V', fullName: 'බී.කේ.එච්.ඩී. චතුරානි මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Establishment' },
  { nic: '945590408V', fullName: 'එස්.ඩබ්. සිරිවර්ධන මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Establishment' },
  { nic: '936910220V', fullName: 'ඒ.ඩබ්. චාතූර්යා මන්දාරි මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Establishment' },
  { nic: '836134257V', fullName: 'එච්.කේ.සී. ප්‍රසාදිකා මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Development' },
  { nic: '197667202610', fullName: 'කේ.එල්.යූ. චන්දිමා මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Social Services', extraSections: ['14'] },
  { nic: '895091790V', fullName: 'එම්.එල්.ඒ. නවෝදා මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Registrar' },
  { nic: '751651511V', fullName: 'ඒ.එම්. නිහාල් ජයවික්‍රම මයා', designation: 'සංවර්ධන නිලධාරි', division: 'Establishment' },
  { nic: '766832016V', fullName: 'එස්.ඒ.ඩී. ආශිකා මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Registrar' },
  { nic: '198556703967', fullName: 'වී.ඒ.ඩී. සුරේෂිකා මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Registrar' },
  { nic: '726151202V', fullName: 'ඩබ්.එම්.එස්. ගුණසේකර මිය', designation: 'සංවර්ධන ක්ෂේත්‍ර නිලධාරී (සංවර්ධන)', division: 'Development' },
  { nic: '755112232V', fullName: 'කේ.වී.එන්.එන්. විතාරණ මිය', designation: 'සංවර්ධන ක්ෂේත්‍ර නිලධාරී (සංවර්ධන)', division: 'Development' },
  { nic: '787321577V', fullName: 'එල්.කේ.එච්.එස්. පුෂ්පකුමාරි මිය', designation: 'සංවර්ධන ක්ෂේත්‍ර නිලධාරී (සංවර්ධන)', division: 'Accounts & Finance' },
  { nic: '785582764V', fullName: 'ඊ. ගුණවර්ධන මිය', designation: 'සංවර්ධන ක්ෂේත්‍ර නිලධාරී (සංවර්ධන)', division: 'Development' },
  { nic: '767914091V', fullName: 'ඒ.එච්.පී. දිල්රුක්ෂි මිය', designation: 'සංවර්ධන ක්ෂේත්‍ර නිලධාරී (සංවර්ධන)', division: 'Development' },
  { nic: '810884843V', fullName: 'කේ.එම්. ප්‍රසන්ජිත් මයා', designation: 'සංවර්ධන නිලධාරි', division: 'Land' },
  { nic: '826650982V', fullName: 'එච්.ජී.පී.එස්. කව්මුදු මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Administration' },
  { nic: '798050168V', fullName: 'එල්.එන්. දර්ශනි මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Administration' },
  { nic: '888183850V', fullName: 'ආර්.එල්.ඒ.කේ.එස්. සුපෙම්මිණි මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Administration' },

  // Page 3
  { nic: '908024400V', fullName: 'ඩබ්.ආර්.ඒ. දිල්හානි මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Administration' },
  { nic: '199082503221', fullName: 'එල්.ජී.ටී. දිනුෂිකා මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Administration' },
  { nic: '867232079V', fullName: 'ටී.පී.සී. දිල්රුක්ෂි මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Administration' },
  { nic: '947270877V', fullName: 'ඒ.පී. ගුණසේකර මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Administration' },
  { nic: '762631750V', fullName: 'එස්.සී. ඉහලපතිරණ මයා', designation: 'සංවර්ධන නිලධාරි', division: 'Administration' },
  { nic: '197956903491', fullName: 'පී.කේ.ඒ.ජේ. ප්‍රියංකා මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Registrar' },
  { nic: '893610987V', fullName: 'එම්.කේ.එල්. සඳරුවන් මයා', designation: 'සංවර්ධන නිලධාරි', division: 'Development' },
  { nic: '923424164V', fullName: 'වී.කේ.ඩබ්.සී. එරංග මයා', designation: 'සංවර්ධන නිලධාරි', division: 'Development' },
  { nic: '678090379V', fullName: 'පී. සෙනෙවිරත්න මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Development' },
  { nic: '198761503823', fullName: 'අයි.එච්.අයි.යූ. විපුලසේන මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Development' },
  { nic: '897224275V', fullName: 'එච්.ආර්.ඕ. උරේෂා මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Development' },
  { nic: '908020553V', fullName: 'පී.එම්.එම්. ෂාමෙලා මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Development' },
  { nic: '947270303V', fullName: 'එන්.ඒ.එන්. පියුමාලි මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Development' },
  { nic: '936240607V', fullName: 'එච්.කේ.පී.ඩබ්. ප්‍රේමතිලක මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Development' },
  { nic: '197564100547', fullName: 'ඩී.ඒ.ජී.පී. දෙවිපුර මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Development' },
  { nic: '712740994V', fullName: 'කේ. ගුණසේකර මයා', designation: 'සංවර්ධන නිලධාරි', division: 'Development' },
  { nic: '848203025V', fullName: 'එන්.ඩී. වීරසිංහ මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Development' },
  { nic: '833324136V', fullName: 'ඒ.ආර්. විජේසිංහ මයා', designation: 'සංවර්ධන නිලධාරි', division: 'Development' },
  { nic: '907212297V', fullName: 'කේ.ඩී.අයි. ගෞරි මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Development' },
  { nic: '798133900V', fullName: 'ජී.ජී.අයි. ප්‍රියදර්ශනී මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Development' },
  { nic: '856952860V', fullName: 'එන්.ඒ. චාන්දනී මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Development' },
  { nic: '806363820V', fullName: 'වී.ජී.එන්. සඳමාලි මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Development' },
  { nic: '867001158V', fullName: 'එච්.සී. සේනානායකගේ මිය', designation: 'සංවර්ධන නිලධාරි', division: 'Development' },
  { nic: '810531452V', fullName: 'ඒ.එම්. සමරවික්‍රම මයා', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '791644593V', fullName: 'කේ.කේ. වැල්ලහේවා මයා', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '815740050V', fullName: 'ඒ.ජේ.වී. තරංගා මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '827753513V', fullName: 'වී.එස්. සමරවීර මයා', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '806023590V', fullName: 'ජී.එම්.ඩී. ප්‍රියංගනී මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '835953750V', fullName: 'එම්.පී. සම්මුආරච්චි මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '795252517V', fullName: 'කේ.කේ.සී. සකුන්තලා මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '197850500630', fullName: 'එච්.පී. නදිකා මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '848630888V', fullName: 'එච්.කේ.සී. ඉනෝකා මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '197877400626', fullName: 'එච්. රුවන්පතිරණ මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '197903303870', fullName: 'එච්.ඩබ්.සී. රංගනාත් මයා', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '833353110V', fullName: 'ආර්.ජී.එස්. නවෝදක මයා', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '808640465V', fullName: 'ඩබ්.කේ.අයි. නිරෝෂණි මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '848642851V', fullName: 'සී. සුරියආරච්චි මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '811720810V', fullName: 'ඩී.ඩී.එම්.ආර්. චන්ද්‍රනාත් මයා', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '782610724V', fullName: 'කේ.එච්.ඒ. කුමාර මයා', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },

  // Page 4
  { nic: '198477203130', fullName: 'ඩබ්.කේ.ටී. රුක්මාලි මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '807021362V', fullName: 'ඒ.ජී.ඒ. ඒකනායක මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '746681798V', fullName: 'එල්.ඩී. සන්නසුරිය මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '197570402053', fullName: 'එච්.ඒ.පී. නිල්මිණි මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '197654200091', fullName: 'ජී.පී. සුරියආරච්චි මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '838632807V', fullName: 'ජී.එච්.සී.එස්. අමරසේන මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '816541530V', fullName: 'පී.සී. සුරවිර මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '797794066V', fullName: 'සී. මලවිආරච්චි මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '828621700V', fullName: 'එච්.කේ.අයි. ලක්මිණි මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '198169100056', fullName: 'එන්.එස්. අලගියවන්න මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '807771175V', fullName: 'ඩබ්ලිව්.ටී.සී. ධෞපදි මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '196872900151', fullName: 'එස්.පී.එස්. ඉන්ද්‍රානි මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '198357104330', fullName: 'පී.එච්. චතුරිකා මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '761453262V', fullName: 'ඩී.එස්. සුරියආරච්චි මයා', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '801260748V', fullName: 'එස්. අබේසිංහ මයා', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '817620035V', fullName: 'ඊ.ඩී. අනුරුද්ධිකා මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '762952440V', fullName: 'එස්.ජී.එන්.පී. සමරසිංහ මයා', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '197765902250', fullName: 'එස්.ජී. කොඩිතුවක්කු ආරච්චි මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '198761401329', fullName: 'පී.බී.ඩී. නිලුක්ෂලා මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '197870701996', fullName: 'එල්. කෝරලේගේ මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '811861162V', fullName: 'කේ.ඩී.ඒ.එස්.ඩී. පුෂ්පකුමාර මයා', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '798210122V', fullName: 'එල්.ඒ.ඒ. දිල්හානි මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '798351745V', fullName: 'ජේ.ඒ.සී. දමයන්ති මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '788593422V', fullName: 'කේ.ඩී. තේනබදු මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '816412196V', fullName: 'එන්.ඩබ්. විදානගේ මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '820221753V', fullName: 'එස්.ඩබ්ලිව්.එච්. නිශ්ශංක මයා', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '846131086V', fullName: 'එච්.ජී.ඒ. නදිශානි මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '197884902340', fullName: 'ජේ.පී. ගලප්පත්ති මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '795993673V', fullName: 'ඩී.එස්. මුණසිංහ මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '818644418V', fullName: 'කේ.ඒ.ඩී. අනෝෂිකා මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '198076704412', fullName: 'එල්.ඩබ්ලිව්.එස්. දිල්හානි මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '757422212V', fullName: 'ඩබ්.බී. දමයන්ති මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '793044291V', fullName: 'ආර්.ආර්. තුඩුවවත්ත මයා', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '787911528V', fullName: 'බී.ජී. නිරෝෂා මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '848562815V', fullName: 'ජේ.කේ.සී. කුමුදිනී මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '797670868V', fullName: 'ඩබ්ලිව්.ඒ.වී. හේමන්ති මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '835522610V', fullName: 'එන්.ඒ.සී. මල්කාන්ති මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '766742343V', fullName: 'එම්.ටී.සී. රම්‍යකාන්ති මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '757603276V', fullName: 'එච්.ජී.ඩී. සංජිවනි මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },

  // Page 5
  { nic: '817914667V', fullName: 'එම්.ඕ.එච්.සී. මදුරංගනි මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '198529402185', fullName: 'ඒ.ආර්. තුෂාර මයා', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '198468601483', fullName: 'එච්.ඒ.එම්.ටී. ගුණසේකර මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '767332467V', fullName: 'එන්. පුංචිහේවා මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '198255901931', fullName: 'ජී.ඩබ්.එල්.එල්.කේ. විජයරත්න මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '845722641V', fullName: 'කේ.කේ.එන්. සඳමාලි මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '798690599V', fullName: 'වයි.අයි. නිශාන්ති මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '852100605V', fullName: 'එස්.එච්.එම්. ප්‍රසන්න මයා', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '812251260V', fullName: 'ටී.ආර්. කුමාර මයා', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '800171148V', fullName: 'එන්.ඒ.අයි. නන්දන මයා', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '831140720V', fullName: 'ආර්.ඒ.පී.කේ. රණධීර මයා', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '740151169V', fullName: 'ආර්.ජී.ආර්. ගුණවර්ධන මයා', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '198679004093', fullName: 'එම්.එස්.ඩී. මධුරංගි මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '818163460V', fullName: 'එස්.ආර්. දිලානි මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '827972380V', fullName: 'ඩබ්.බී. කුමාරි මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '198350201289', fullName: 'කේ.ජී.අයි. ප්‍රියදර්ශනී මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '198064204021', fullName: 'ඩබ්.කේ.ටී.එම්. ද අල්විස් මිය', designation: 'ප්‍රජා සවිබලගැන්වීමේ නිලධාරි', division: 'Development' },
  { nic: '770972051V', fullName: 'ඒ.එම්.එස්.අයි. අත්තනායක මයා', designation: 'ප්‍රාදේශීය ලේකම්', division: 'All branch' },
  { nic: '813512939V', fullName: 'ඩබ්.වී.පී. අනුර මයා', designation: 'සහකාර ප්‍රාදේශීය ලේකම්', division: 'All branch' },
  { nic: '897223899V', fullName: 'කේ.එස්.ඩී. හෂනිකා මිය', designation: 'ගණකාධිකාරී', division: 'Accounts & Finance' },
  { nic: '686350738V', fullName: 'කේ.ඩබ්. මුණසිංආරච්චි මිය', designation: 'නියෝජ්‍ය අධ්‍යක්ෂ', division: 'Development' },
  { nic: '663580469V', fullName: 'සුමිත් ද අල්විස් මයා', designation: 'සහකාර අධ්‍යක්ෂ', division: 'Development' },
  { nic: '196985801794', fullName: 'නීතා පතිරණගේ මිය', designation: 'පරිපාලන නිලධාරී', division: 'All branch' },
  { nic: '728530367V', fullName: 'එච්.ඒ. නිලන්ති මිය', designation: 'පරිපාලන ග්‍රාම නිලධාරී', division: 'Grama Nildhari' },
  { nic: '745522483V', fullName: 'බී.පී. ප්‍රියදර්ශනී මිය', designation: 'කළමනාකරණ සේවා නිලධාරි', division: 'Establishment' },
  { nic: '835680428V', fullName: 'ටී.එම්.එස්. හර්සිකා මිය', designation: 'කළමනාකරණ සේවා නිලධාරි', division: 'Administration' },
  { nic: '197480503069', fullName: 'එස්.පී.සී.එන්. ශ්‍රියාණි මිය', designation: 'කළමනාකරණ සේවා නිලධාරි', division: 'Accounts & Finance' },
  { nic: '875314378V', fullName: 'ඊ.පී.එස්. මධුභාසිනී මිය', designation: 'කළමනාකරණ සේවා නිලධාරි', division: 'Establishment' },
  { nic: '898292150V', fullName: 'ජේ.එන්. මධුභාෂිනී මිය', designation: 'කළමනාකරණ සේවා නිලධාරි', division: 'Establishment' },
  { nic: '842011965V', fullName: 'එච්.එම්.ජේ.එල්. බණ්ඩාර මයා', designation: 'කළමනාකරණ සේවා නිලධාරි', division: 'Establishment' },
  { nic: '817154018V', fullName: 'එච්.එම්. කරුණාරත්න මිය', designation: 'කළමනාකරණ සේවා නිලධාරි', division: 'Establishment' },
  { nic: '897122391V', fullName: 'එම්.එච්.ඒ. තිශාන්ති මිය', designation: 'කළමනාකරණ සේවා නිලධාරි', division: 'Establishment' },
  { nic: '707491493V', fullName: 'පී.එච්.එම්.පී.පී. වර්ණසූරිය මිය', designation: 'කළමනාකරණ සේවා නිලධාරි', division: 'Social Services', extraSections: ['14'] },
  { nic: '846301534V', fullName: 'ආර්.ඩබ්.එස්. ආරියවංශ මිය', designation: 'කළමනාකරණ සේවා නිලධාරි', division: 'Land' },
  { nic: '196906900209', fullName: 'ජේ.එල්.එම්.සී. ජයවර්ධන මයා', designation: 'කළමනාකරණ සේවා නිලධාරි', division: 'Registrar' },
  { nic: '198975202888', fullName: 'ජී.එල්.ආර්. මධුෂානි මිය', designation: 'කළමනාකරණ සේවා නිලධාරි', division: 'Administration & Establishment' },
  { nic: '842564867V', fullName: 'එච්.ආර්.ඩී. රනිල් කුමාර මයා', designation: 'කළමනාකරණ සේවා නිලධාරි', division: 'Accounts & Finance' },
  { nic: '758061728V', fullName: 'ඩබ්.එන්.එන්. ප්‍රියානි මිය', designation: 'කළමනාකරණ සේවා නිලධාරි', division: 'Accounts & Finance' },
  { nic: '798643460V', fullName: 'එච්.ටී. ප්‍රියා කුමාරි මිය', designation: 'කළමනාකරණ සේවා නිලධාරි', division: 'Development' },

  // Page 6
  { nic: '865592698V', fullName: 'ඩබ්.ඒ.පී.එන්. සඳමාලි මිය', designation: 'කළමනාකරණ සේවා නිලධාරි', division: 'Establishment' },
  { nic: '795011854V', fullName: 'ආර්.කේ.එන්. සංජීවනි මිය', designation: 'කළමනාකරණ සේවා නිලධාරි', division: 'Establishment' },
  { nic: '197976300292', fullName: 'එල්.ඒ.එච්.ඩබ්. ජයසේකර මයා', designation: 'කළමනාකරණ සේවා නිලධාරි', division: 'Establishment' },
  { nic: '945763191V', fullName: 'එච්.ජී.අයි.අයි. සමරසිංහ මිය', designation: 'කළමනාකරණ සේවා නිලධාරි', division: 'Administration & Establishment' },
  { nic: '857980107V', fullName: 'එස්.එන්.එම්. විජේසිංහ මිය', designation: 'කළමනාකරණ සේවා නිලධාරි', division: 'Administration & Establishment' },
  { nic: '968613324V', fullName: 'එච්.ටී.ඒ.ජේ. යාපා මිය', designation: 'කළමනාකරණ සේවා නිලධාරි', division: 'Administration & Establishment' },
  { nic: '890750818V', fullName: 'එන්.ඒ. කරුණානායක මයා', designation: 'කළමනාකරණ සේවා නිලධාරි', division: 'Establishment' },
  { nic: '198356504710', fullName: 'කේ.ඩබ්.කේ.එන්. සංජීවනි මිය', designation: 'කළමනාකරණ සේවා නිලධාරි', division: 'Establishment' },
  { nic: '728162490V', fullName: 'එච්.එන්.ටී. නිලුක්ෂි මිය', designation: 'කළමනාකරණ සේවා නිලධාරි', division: 'Accounts & Finance' },
  { nic: '725910843V', fullName: 'ආර්.සී. සේනානායක මිය', designation: 'කළමනාකරණ සේවා නිලධාරි', division: 'Land' },
  { nic: '670973514V', fullName: 'එම්.ඩී.ඒ. මුණදෙනිය මයා', designation: 'කළමනාකරණ සේවා නිලධාරි', division: 'Registrar' },
  { nic: '895254312V', fullName: 'යූ.අයි. සමරවික්‍රම මිය', designation: 'කළමනාකරණ සේවා නිලධාරි', division: 'Social Services', extraSections: ['14'] },
  { nic: '876820587V', fullName: 'එච්.ජී. නදිශානි මිය', designation: 'කළමනාකරණ සේවා නිලධාරි', division: 'Establishment' },
  { nic: '197560900755', fullName: 'එන්.එච්.ආර්.එන්. නිශාන්ති මිය', designation: 'කළමනාකරණ සේවා නිලධාරි', division: 'Establishment' },
  { nic: '197779602302', fullName: 'එස්.ඩබ්.එන්.එන්. සිල්වා මිය', designation: 'කළමනාකරණ සේවා නිලධාරි', division: 'Accounts & Finance' },
  { nic: '885913636V', fullName: 'එස්.එච්.සී.ආර්. විජේසිංහ මිය', designation: 'කළමනාකරණ සේවා නිලධාරි', division: 'Establishment' },
  { nic: '698642874V', fullName: 'කේ.ඩී.එස්. ප්‍රියදර්ශිකා මිය', designation: 'කළමනාකරණ සේවා නිලධාරි', division: 'Accounts & Finance' },
  { nic: '885820751V', fullName: 'එන්.ජී.ඒ.ආර්. කුමාරි මිය', designation: 'කළමනාකරණ සේවා නිලධාරි', division: 'Accounts & Finance' },
  { nic: '847761210V', fullName: 'එස්.එච්. පතිරණ මිය', designation: 'කළමනාකරණ සේවා නිලධාරි', division: 'Registrar' },
  { nic: '197079800427', fullName: 'එල්.ජී.එස්. සුභාෂිණි මිය', designation: 'කළමනාකරණ සේවා නිලධාරි', division: 'Establishment' },
  { nic: '737893332V', fullName: 'ඊ.ජේ.කේ.පී.ආර්. ප්‍රියංගනි මිය', designation: 'කළමනාකරණ සේවා නිලධාරි', division: 'Establishment' },
  { nic: '806120138V', fullName: 'ටී.වී.ජී. කාන්චනා සෙව්වන්දි මිය', designation: 'කළමනාකරණ සේවා නිලධාරි', division: 'Establishment' },
  { nic: '727502092V', fullName: 'පී.කේ. නිලන්ති මිය', designation: 'කළමනාකරණ සේවා නිලධාරි', division: 'Land' },
  { nic: '866671184V', fullName: 'එන්.කේ. හෙන්දාවිතාරණ මිය', designation: 'කළමනාකරණ සේවා නිලධාරි', division: 'Establishment' },
  { nic: '747951551V', fullName: 'එච්.ඩබ්. දීපානි මිය', designation: 'කළමනාකරණ සේවා නිලධාරි', division: 'Administration' },
  { nic: '742930645V', fullName: 'පී.කේ.ඒ. සිරිවර්ධන මයා', designation: 'කාර්යාල කාර්ය සහායක', division: 'Establishment' },
  { nic: '936470289V', fullName: 'කේ.කේ.යූ. හර්ෂමාලි මිය', designation: 'කාර්යාල කාර්ය සහායක', division: 'Administration' },
  { nic: '198976101040', fullName: 'ජී.ඩී. රණසිංහ මිය', designation: 'කාර්යාල කාර්ය සහායක', division: 'Accounts & Finance' },
  { nic: '198151003670', fullName: 'එල්. ප්‍රියංකා කුමාරි මිය', designation: 'කාර්යාල කාර්ය සහායක', division: 'Establishment' },
  { nic: '787710450V', fullName: 'අනුෂා විජේනායක මිය', designation: 'කාර්යාල කාර්ය සහායක', division: 'Development' },
  { nic: '198004700307', fullName: 'කේ. සුජිත් මයා', designation: 'කාර්යාල කාර්ය සහායක', division: 'Social Services', extraSections: ['14'] },
  { nic: '196818700687', fullName: 'ටී.කේ. සුදත් නිශාන්ත මයා', designation: 'කාර්යාල කාර්ය සහායක', division: 'Establishment' },
  { nic: '198272902095', fullName: 'ජී.කේ.කේ. චතුරංගි මිය', designation: 'කාර්යාල කාර්ය සහායක', division: 'Administration' },
  { nic: '197311200811', fullName: 'එල්.පී.එස්.ජේ. අබේවීර මයා', designation: 'කාර්යාල කාර්ය සහායක', division: 'Establishment' },
  { nic: '842842360V', fullName: 'එම්.එම්. හිෆාස් මයා', designation: 'කාර්යාල කාර්ය සහායක', division: 'Land' },
  { nic: '857371135V', fullName: 'බී.ජී.වයි.එන්. පෙරේරා මිය', designation: 'තොරතුරු සන්නිවේදන හා තාක්ෂණ සහකාර', division: 'Establishment' },
  { nic: '198610401255', fullName: 'ජේ.කේ. චින්තක මයා', designation: 'රියදුරු', division: 'Establishment' },
  { nic: '786040639V', fullName: 'කේ.ඒ. දිස්නා කුමාරි මිය', designation: 'තොරතුරු සන්නිවේදන හා තාක්ෂණ සහකාර', division: 'Grama Niladhari' },
  { nic: '715760924V', fullName: 'ආර්.ඩබ්.එච්. ගංගා කුමාරි මිය', designation: 'පිළිගැනීමේ නිලධාරී', division: 'Grama Niladhari' },

  // Page 7 (Grama Niladhari)
  { nic: '917933715V', fullName: 'කේ.පී.එම්.අයි. දසුනි මිය', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '197105000819', fullName: 'ආර්. රත්නසිරි මයා', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '695710356V', fullName: 'එච්.එච්. නන්දනී මිය', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '686390071V', fullName: 'ජී.කේ. හෙට්ටිආරච්චි මිය', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '682701080V', fullName: 'එම්.ජී. සිසිර සුමිත් මයා', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '692472080V', fullName: 'කේ.ආර්.වී.වී. රණසිංහ මයා', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '730253591V', fullName: 'ඊ. චමින්ද කුමාර මයා', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '725550260V', fullName: 'ඒ. හේවාගීගන මිය', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '721511944V', fullName: 'එච්.එම්.ඩබ්. අරුණ ජයන්ත මයා', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '680131074V', fullName: 'පී.එච්.එස්. ජයරත්න මයා', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '693321662V', fullName: 'එච්.ජේ.එම්. සුහුරි මයා', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '710173664V', fullName: 'ජී. නලින් ප්‍රසාද් මයා', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '760213411V', fullName: 'එච්.ඩබ්. නන්දක කුමාර මයා', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '772203217V', fullName: 'අසංග කුමාර සමරනායක මයා', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '196754200653', fullName: 'පද්මා හෙට්ටිආරච්චි මිය', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '197323300402', fullName: 'මහේෂ් විදානපතිරණ මයා', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '770363292V', fullName: 'එච්.ඩබ්.එස්. පියුමාල් මයා', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '197750102145', fullName: 'එස්.ජී.ඒ.යූ. රාජසිංහ මිය', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '770522692V', fullName: 'චින්තක ඉඳුරුවගේ මයා', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '760930679V', fullName: 'එම්.ඒ.ඒ. අෆ්රාස් මයා', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '197868300168', fullName: 'පී.එම්.අයි. හේමන්තිකා මිය', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '198656600251', fullName: 'ඒ.කේ.පී.ජී. සුගන්ධිකා මිය', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '842594065V', fullName: 'පී.එම්. අබේගුණවර්ධන මයා', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '198483803228', fullName: 'ඩබ්.ඩබ්.ඒ.යූ.එස්. වික්‍රමරත්න මිය', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '198612003638', fullName: 'එච්.ඊ.බී. ප්‍රභාත් මයා', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '198629403120', fullName: 'එම්. සුපුන් සම්පත් මයා', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '198852000907', fullName: 'ඩී.ඩබ්. දිලූකා නිල්මිණී මිය', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '886411090V', fullName: 'එච්.ඊ.ඩබ්. තාරකා මිය', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '198872202860', fullName: 'ලකීෂා ආර්. පරණහේවා මිය', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '887422249V', fullName: 'අයි. සිතාරා තරංගනී මිය', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '883100441V', fullName: 'සී.සී. හේවාමද්දුම මයා', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '198972103311', fullName: 'එස්.එච්.අයි. මදුෂානි මිය', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '906891590V', fullName: 'අයි.පී. ඉරේෂා මදුශානි මිය', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '903033240V', fullName: 'එස්.එච්. කුලතුංග මයා', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '843312276V', fullName: 'ආර්.ඒ.බී. රංගන මයා', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '848193810V', fullName: 'ඒ.එම්.ටී. දන්තිකා මිය', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '878123247V', fullName: 'බී.යූ. නිසංසලා මිය', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '896032461V', fullName: 'එච්.එන්. පතිරත්න මිය', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '915310451V', fullName: 'එස්.එන්. වික්‍රමරත්න මිය', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },

  // Page 8
  { nic: '878662415V', fullName: 'එම්.පී. විදානාච්චි මිය', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '198814001029', fullName: 'කේ.එල්. දර්ෂික රොෂාන් මයා', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '865541015V', fullName: 'ඩිශාන්ති රණසිංහ මිය', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '198956604472', fullName: 'ඩබ්.එම්.එම්.පී.එස්. මදුෂානි මිය', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '198960101308', fullName: 'සී.කේ.ඒ. සිරිවර්ධන මිය', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '875750828V', fullName: 'පී.ජී.පී.ආර්. ගමගේ මිය', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '918011650V', fullName: 'එච්.පී.එච්.එස්. සෙනෙවිරත්න මිය', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '199150701597', fullName: 'එම්.එෆ්.ඒ. ෆාතිමා ෆස්නා මිය', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '199157103181', fullName: 'අයි.එච්.එම්.ආර්.කේ. කරුණාරත්න මිය', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '887523223V', fullName: 'වී.ජී.එස්. නදීශා මිය', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '198725103159', fullName: 'ඩී.එම්.ආර්.එස්. අමරසිංහ මයා', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '198512203924', fullName: 'කේ.එම්. රංගන මයා', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '728301970V', fullName: 'ජේ.පී. ජයසූරිය මිය', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '866361789V', fullName: 'ජී.ඩී.ඩී. දයාරත්න මිය', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '198764001169', fullName: 'ඩබ්.ඒ.ඒ. ප්‍රභාෂිණී මිය', designation: 'ග්‍රාම නිලධාරි', division: 'Grama Niladhari' },
  { nic: '683600911V', fullName: 'සරත් විතානගේ මයා', designation: 'සංවර්ධන සම්බන්ධීකාරක', division: 'Administration' },
  { nic: '717650662V', fullName: 'ප්‍රියන්ති දිසානායක මිය', designation: 'සංවර්ධන සම්බන්ධීකාරක', division: 'Administration' },
  { nic: '197800601588', fullName: 'එන්.සී. ලියනගේ මයා', designation: 'සැලසුම් ක්‍රියාත්මක කිරීමේ සහකාර', division: 'Development' },
  { nic: '748130624V', fullName: 'එච්.එච්. ක්‍රිෂාන්ති මිය', designation: 'සැලසුම් ක්‍රියාත්මක කිරීමේ සහකාර', division: 'Development' },
  { nic: '775181931V', fullName: 'එස්.පී. හේවාවිතාරණ මිය', designation: 'වැඩිහිටි හිමිකම් ප්‍රවර්ධන සහකාර', division: 'Social Services', extraSections: ['15'] },
  { nic: '197504400045', fullName: 'ඩබ්.ඒ. බිමල් කුෂාන්ත මයා', designation: 'ජනපද නිලධාරී', division: 'Land' },
  { nic: '755381950V', fullName: 'එස්.එස්. නිල්මිණී මිය', designation: 'ඉඩම් පරිහරණ සැලසුම් සහකාර', division: 'Land' },
  { nic: '777182897V', fullName: 'සී.එම්. ඉලේසිංහ මිය', designation: 'සංවර්ධන නිලධාරී (ඉඩම් අත්පත්)', division: 'Land' },
  { nic: '855082535V', fullName: 'ඩබ්.පී.එම්. හේමන්ති මිය', designation: 'සංවර්ධන නිලධාරී (ඉඩම් අත්පත්)', division: 'Land' },
  { nic: '197458103321', fullName: 'කේ.එච්. ඉන්ද්‍රානි මිය', designation: 'විමර්ශන සහකාර (ඉඩම් අත්පත්)', division: 'Land' },
  { nic: '857470834V', fullName: 'එම්.වයි.ඒ.අයි. හේමචන්ද්‍ර මිය', designation: 'සංවර්ධන නිලධාරී (ඉඩම් අත්පත්)', division: 'Land' },
  { nic: '805522631V', fullName: 'එස්.ආර්. තෂිකා ලුරානි මිය', designation: 'සංවර්ධන නිලධාරී (ද.ප. ඉ.කො. දෙපා)', division: 'Land' },
  { nic: '196762500565', fullName: 'එච්.පී. සමන්තා රංජනී මිය', designation: 'සංවර්ධන නිලධාරී (ද.ප. ඉ.කො. දෙපා)', division: 'Land' },
  { nic: '897024373V', fullName: 'පී.එච්. ජනිතා ශාමිකා කුමාරි මිය', designation: 'නිවාස නිලධාරී', division: 'Social Services', extraSections: ['14'] },
  { nic: '197130702427', fullName: 'එල්.ඩබ්.කේ. තිලකරත්න මයා', designation: 'සංවර්ධන සහකාර (සැලසුම්) - ද.ප.සභා', division: 'Development' },
  { nic: '807432664V', fullName: 'සී.පී.ජේ. විජේකෝන් මිය', designation: 'සංවර්ධන නිලධාරී (පරිසර)', division: 'Social Services', extraSections: ['01'] },
  { nic: '199121600270', fullName: 'ඒ.පී.ටී. සුමනපාල මයා', designation: 'සංවර්ධන නිලධාරී (ද.ප.ස.)', division: 'Accounts & Finance' },
  { nic: '198427400967', fullName: 'බී.ජී. අසංක කුමාර මයා', designation: 'සංවර්ධන නිලධාරී (අන්තරායකර ඖෂධ)', division: 'Social Services', extraSections: ['04'] },
  { nic: '833391798V', fullName: 'වී.පී.ඩී. අරුණ ශාන්ත මයා', designation: 'සංවර්ධන නිලධාරී (ආපදා සහන සේවා)', division: 'Social Services', extraSections: ['12'] },
  { nic: '762210207V', fullName: 'යු.ඒ.ජි.ඒ. උදයශාන්ත මයා', designation: 'සංවර්ධන නිලධාරී (ආපදා සහන සේවා)', division: 'Social Services', extraSections: ['12'] },
  { nic: '795452117V', fullName: 'පී.එම්. මේනකා සමන්ති මිය', designation: 'සංවර්ධන නිලධාරී (සමථ)', division: 'Social Services', extraSections: ['05'] },
  { nic: '700340090V', fullName: 'බන්දුල හපුවිතාරණ මයා', designation: 'නිපුණතා සංවර්ධන සහකාර', division: 'Social Services', extraSections: ['08'] },
  { nic: '797601586V', fullName: 'ආර්.එල්.එච්. නයනංගනී මිය', designation: 'තරුණ සේවා නිලධාරී', division: 'Social Services', extraSections: ['10'] },
  { nic: '198957200160', fullName: 'ඩී.බී. ඉරේෂා මිය', designation: 'ක්‍රීඩා නිලධාරී', division: 'Social Services', extraSections: ['06'] },

  // Page 9
  { nic: '197457702951', fullName: 'ඩබ්.ජී. රජිතා සුදර්ශනී මිය', designation: 'මැහුම් උපදේශීකා', division: 'Administration' },
  { nic: '197969800940', fullName: 'ආර්.ඩී.සී. සිරිවර්ධන මිය', designation: 'සංවර්ධන නිලධාරී (ඵලදායීතා)', division: 'Social Services', extraSections: ['02'] },
  { nic: '818143400V', fullName: 'එස්.පී.ඊ. නිරංජිකා මිය', designation: 'ග්‍රාම සංවර්ධන නිලධාරී', division: 'Administration' },
  { nic: '', needsNic: true, fullName: 'ඩී.ඩී.එම්. විජේසිංහ මයා', designation: 'සංවර්ධන නිලධාරී (විදේශ රැකියා)', division: 'Social Services', extraSections: ['07'] },
  { nic: '798473190V', fullName: 'එන්.ඒ.පී. සජීවනී මිය', designation: 'සංවර්ධන නිලධාරී (විදේශ රැකියා)', division: 'Social Services', extraSections: ['07'] },
  { nic: '800302919V', fullName: 'එච්.ඒ.එස්.එන්. හතරසිංහ මයා', designation: 'සංවර්ධන නිලධාරී (විදේශ රැකියා)', division: 'Social Services', extraSections: ['07'] },
  { nic: '796724013V', fullName: 'බී.එම්. සමරවික්‍රම මිය', designation: 'සංවර්ධන නිලධාරී (විදේශ රැකියා)', division: 'Social Services', extraSections: ['07'] },
  { nic: '198061803890', fullName: 'අයි.පී. අන්ද්‍රමාන මිය', designation: 'සංවර්ධන නිලධාරී (කුඩා ව්‍යාපාර)', division: 'Social Services', extraSections: ['08'] },
  { nic: '845541639V', fullName: 'එස්.ඒ.එස්. ලසන්ති මිය', designation: 'සංවර්ධන නිලධාරී (කුඩා ව්‍යාපාර)', division: 'Social Services', extraSections: ['08'] },
  { nic: '868363355V', fullName: 'ආර්.කේ. නිලංගිකා මිය', designation: 'සංවර්ධන නිලධාරි (කුඩා ව්‍යාපාර)', division: 'Social Services', extraSections: ['08'] },
  { nic: '198228001005', fullName: 'එම්.ජී.ඊ. ප්‍රසාද් මයා', designation: 'සංවර්ධන නිලධාරී (කුඩා ව්‍යාපාර)', division: 'Social Services', extraSections: ['08'] },
  { nic: '892542198V', fullName: 'ආර්.කේ.කේ.එල්. සම්පත් මයා', designation: 'සංවර්ධන නිලධාරී (කුඩා ව්‍යාපාර)', division: 'Social Services', extraSections: ['08'] },
  { nic: '838453090V', fullName: 'කේ.ඩී.ජී.ජී.එම්. ප්‍රියදර්ශනී මිය', designation: 'සංවර්ධන නිලධාරී (කර්මාන්ත ව්‍යවසාය)', division: 'Development' },
  { nic: '740403133V', fullName: 'ජේ.ඒ. ප්‍රේමලාල් මයා', designation: 'අතිරේක දිස්ත්‍රික් රෙජිස්ට්‍රාර්', division: 'Registrar' },
  { nic: '197955803670', fullName: 'ඒම්.ඒස්. අනුරාධි මිය', designation: 'අතිරේක දිස්ත්‍රික් රෙජිස්ට්‍රාර්', division: 'Registrar' },
  { nic: '757492210V', fullName: 'එච්.ඩබ්.සී. ඉන්දිකා මිය', designation: 'සංවර්ධන නිලධාරී (රෙජිස්ට්‍රාර්)', division: 'Registrar' },
  { nic: '888601899V', fullName: 'එල්.ජී.ඩී.කේ. ක්‍රිෂාන්ති මිය', designation: 'සංවර්ධන නිලධාරී (රෙජිස්ට්‍රාර්)', division: 'Registrar' },
  { nic: '797241385V', fullName: 'එන්. අමරකෝන් මිය', designation: 'සංවර්ධන නිලධාරී (රෙජිස්ට්‍රාර්)', division: 'Registrar' },
  { nic: '198476500397', fullName: 'සී.පී.ආර්. විජේසුන්දර මිය', designation: 'සංවර්ධන නිලධාරී (රෙජිස්ට්‍රාර්)', division: 'Registrar' },
  { nic: '917601305V', fullName: 'එච්.කේ.ඩී.ටී.එන්. ප්‍රියංගනී මිය', designation: 'සංවර්ධන නිලධාරී (රෙජිස්ට්‍රාර්)', division: 'Registrar' },
  { nic: '866102023V', fullName: 'ඒ.පී. ගුණවර්ධන මිය', designation: 'සංවර්ධන නිලධාරී (රෙජිස්ට්‍රාර්)', division: 'Registrar' },
  { nic: '857072251V', fullName: 'එච්.ජේ. බරණගේ මිය', designation: 'සංවර්ධන නිලධාරී (රෙජිස්ට්‍රාර්)', division: 'Registrar' },
  { nic: '897724022V', fullName: 'එච්.ඩබ්.එන්. චතුරංගිකා මිය', designation: 'සංවර්ධන නිලධාරී (රෙජිස්ට්‍රාර්)', division: 'Registrar' },
  { nic: '857472527V', fullName: 'එම්.ඩී.එස්. සංජීවනී මිය', designation: 'සංවර්ධන නිලධාරී (රෙජිස්ට්‍රාර්)', division: 'Registrar' },
  { nic: '806561045V', fullName: 'ඩබ්.අයි. ප්‍රියංගනී මිය', designation: 'සංවර්ධන නිලධාරී (කෘෂිකර්ම)', division: 'Development' },
  { nic: '937681011V', fullName: 'එස්.පී. සේනානායක මිය', designation: 'සංවර්ධන නිලධාරී (කෘෂිකර්ම)', division: 'Development' },
  { nic: '198077400598', fullName: 'එච්.පී.කේ. දීප්තිකා මිය', designation: 'සංවර්ධන නිලධාරී (කෘෂිකර්ම)', division: 'Development' },
  { nic: '855063212V', fullName: 'පී.එච්.එන්. ස්වර්ණමාලී මිය (දේශීය නිවාඩු)', designation: 'සංවර්ධන නිලධාරී (කෘෂිකර්ම)', division: 'Development' },
  { nic: '795570900V', fullName: 'කේ.වී. නෙලීෂා කස්තුරි මිය', designation: 'සංවර්ධන නිලධාරී (ග්‍රා.ආර්ථික)', division: 'Social Services', extraSections: ['14'] },
  { nic: '808562391V', fullName: 'කේ.ජී. අනෝජා මිය', designation: 'සංවර්ධන නිලධාරී (හැඳුනුම්පත්)', division: 'Establishment' },
  { nic: '873113308V', fullName: 'පී.එච්. දසුන් චාමර වීරරත්න මයා', designation: 'සංවර්ධන නිලධාරි (හැදුනුම්පත්)', division: 'Establishment' },
  { nic: '821391385V', fullName: 'ජී.ඒ.ඒස්.සී. පියදාස මයා', designation: 'සංවර්ධන නිලධාරී (හැඳුනුම්පත්)', division: 'Establishment' },
  { nic: '197112100873', fullName: 'ජී.එච්. සමන් කපිල මයා', designation: 'සමාජ සේවා නිලධාරී (දකුණු පළාත්)', division: 'Social Services', extraSections: ['14'] },
  { nic: '197562402229', fullName: 'අයි.එල්. විතානගේ මිය', designation: 'සමාජ සේවා නිලධාරී (මධ්‍ය රජය)', division: 'Social Services', extraSections: ['14'] },
  { nic: '197674304243', fullName: 'බී.එස්.කේ. සූරියබණ්ඩාර මයා', designation: 'සමාජ සේවා නිලධාරී', division: 'Social Services', extraSections: ['14'] },
  { nic: '836180305V', fullName: 'ජී.ඒ.ඩී. නයෝමි මිය', designation: 'සංවර්ධන නිලධාරී (උපදේශන)', division: 'Social Services', extraSections: ['09'] },
  { nic: '197975702594', fullName: 'එන්.එස්. අබේගුණසේකර මිය', designation: 'සංවර්ධන නිලධාරී (උපදේශන)', division: 'Social Services', extraSections: ['09'] },
  { nic: '756282069V', fullName: 'එන්.පී. සූරියආරච්චි මිය', designation: 'මානව සම්පත් සංවර්ධන සහකාර', division: 'Social Services', extraSections: ['09'] },
  { nic: '197476402931', fullName: 'ටී.ඩී. දළදාවත්ත මිය', designation: 'මානව සම්පත් සංවර්ධන නිලධාරී', division: 'Social Services', extraSections: ['09'] },

  // Page 10
  { nic: '888013059V', fullName: 'කේ.ජී. චංචලා දිලිනි ප්‍රේමරත්න මිය', designation: 'ප්‍රාදේශීය ළමා රක්ෂක නිලධාරී', division: 'Social Services', extraSections: ['14'] },
  { nic: '197183803960', fullName: 'ඩබ්.ඩබ්.එස්.පී. සෙනරත් මිය', designation: 'ළමා හිමිකම් ප්‍රවර්ධන නිලධාරී', division: 'Social Services', extraSections: ['14'] },
  { nic: '198284804850', fullName: 'ටී.එස්. චන්දනායක මිය', designation: 'ළමා හිමිකම් ප්‍රවර්ධන සහකාර', division: 'Social Services', extraSections: ['14'] },
  { nic: '776612200V', fullName: 'ඩබ්.කේ.ඒ.එච්. සංජීවනී මිය', designation: 'මුල් ළමාවිය සංවර්ධන සහකාර', division: 'Social Services', extraSections: ['14'] },
  { nic: '761421174V', fullName: 'බී.ජී. මහින්ද මයා', designation: 'මුල් ළමාවිය සංවර්ධන සහකාර', division: 'Social Services', extraSections: ['14'] },
  { nic: '907470504V', fullName: 'කේ.කේ. ගයනි ඉමේෂා මිය', designation: 'සංවර්ධන නිලධාරී (ද.ප. පරිවාස)', division: 'Social Services', extraSections: ['14'] },
  { nic: '755470473V', fullName: 'කේ.ඩී.කේ. මේධාවී මිය', designation: 'වනිතා සංවර්ධන නිලධාරී', division: 'Social Services', extraSections: ['14'] },
  { nic: '765162610V', fullName: 'එම්.කේ.අයි. සමන්මලී මිය', designation: 'වනිතා සංවර්ධන නිලධාරී', division: 'Social Services', extraSections: ['14'] },
  { nic: '816612578V', fullName: 'වී.එස්. වීරසිංහ මිය', designation: 'විශ්‍රාම වැටුප් නිලධාරී', division: 'Accounts & Finance' },
  { nic: '838653650V', fullName: 'අයි.එච්.එම්.එන්. ප්‍රියදර්ශනී මිය', designation: 'සංවර්ධන නිලධාරී (විශ්‍රාම වැටුප්)', division: 'Accounts & Finance' },
  { nic: '865713959V', fullName: 'ජී.ජී.ඩී.එම්. රණවීර මිය', designation: 'සංවර්ධන නිලධාරී (විශ්‍රාම වැටුප්)', division: 'Accounts & Finance' },
  { nic: '827100110V', fullName: 'යූ.කේ.ඒන්. අනුරංගනී මිය', designation: 'සංවර්ධන නිලධාරී (විශ්‍රාම වැටුප්)', division: 'Accounts & Finance' },
  { nic: '876592410V', fullName: 'එම්.ජී.එන්. චාන්දනී මිය', designation: 'කාර්යාල කාර්ය සහායක (විශ්‍රාම වැටුප්)', division: 'Accounts & Finance' },
  { nic: '718101670V', fullName: 'පී.පී.ජී. රංජිනී මිය', designation: 'ලේඛන සහකාර', division: 'Accounts & Finance' },
  { nic: '716980634V', fullName: 'ජී.එම්. කල්‍යාණි මිය', designation: 'ලේඛන සහකාර', division: 'Accounts & Finance' },
  { nic: '197882102089', fullName: 'එච්.ඒ.ඩි. ප්‍රියදර්ශනී මිය', designation: 'සංවර්ධන නිලධාරී (පූජා භූමි)', division: 'Social Services', extraSections: ['11'] },
  { nic: '197655902569', fullName: 'ටී.ඒ.එස්. ප්‍රදීපා දර්ශනී මිය', designation: 'සංවර්ධන නිලධාරී (බෞද්ධ කටයුතු)', division: 'Social Services', extraSections: ['11'] },
  { nic: '746574436V', fullName: 'එස්.පී. කමනී මල්කාන්ති මිය', designation: 'සංවර්ධන නිලධාරී (බෞද්ධ කටයුතු)', division: 'Social Services', extraSections: ['11'] },
  { nic: '717261763V', fullName: 'එච්.කේ.ඩී. මල්කාන්ති මිය', designation: 'ස්ථානභාර සංස්කෘතික නිලධාරී', division: 'Social Services', extraSections: ['13'] },
  { nic: '736321742V', fullName: 'අමිතා වෙදගේ මිය', designation: 'සංස්කෘතික සංවර්ධන සහකාර', division: 'Social Services', extraSections: ['13'] },
  { nic: '730153074V', fullName: 'එච්.එස්. අමරදේව මයා', designation: 'සංස්කෘතික සංවර්ධන සහකාර', division: 'Social Services', extraSections: ['13'] },
  { nic: '900683642V', fullName: 'ඊ.ඩබ්.ටී. කුමාර මයා', designation: 'සංවර්ධන නිලධාරී (ද.ප. සංස්කෘතික)', division: 'Social Services', extraSections: ['13'] },
  { nic: '738663004V', fullName: 'යූ.එම්.එන්. ශිරෝමනී මිය', designation: 'විද්‍යා හා තාක්ෂණ නිලධාරී', division: 'Administration' },
  { nic: '786421705V', fullName: 'අවන්ති තනුෂ්කා ගුණතුංග මිය', designation: 'තොරතුරු හා සන්නිවේදන තාක්ෂණ සහකාර (විදාතා)', division: 'Administration' },
  { nic: '198535502330', fullName: 'එල්.ඒ.පී. දසිත් ප්‍රබුද්ධ සිල්වා මයා', designation: 'ක්ෂේත්‍ර සම්බන්ධීකාරක (විදාතා)', division: 'Administration' },
  { nic: '198313104532', fullName: 'පී.එල්. නලීන් චම්පික මයා', designation: 'කාර්යාල කාර්ය සහායක (විදාතා)', division: 'Administration' },
  { nic: '791824532V', fullName: 'එච්.ජී. රනිල් ප්‍රසන්න මයා', designation: 'විදාතා කාර්යාල මුරකරු', division: 'Administration' },
  { nic: '713040045V', fullName: 'එස්.පී. සුමනසේකර මයා', designation: 'ඉංජිනේරු සහකාර', division: 'Development' },
  { nic: '670330710V', fullName: 'ඩබ්.ජී. සරත් කුමාර මයා', designation: 'තාක්ෂණ නිලධාරී (පළාත් සභා)', division: 'Development' },
  { nic: '806010111V', fullName: 'ඒ.එච්. තනූජා දිල්හානි මිය', designation: 'තාක්ෂණ නිලධාරී (පළාත් සභා)', division: 'Development' },
  { nic: '757522683V', fullName: 'නිසංසලා උබයසිරි මිය', designation: 'සැලසුම් ශිල්පී', division: 'Development' },
  { nic: '835944140V', fullName: 'එස්.ඒ. ක්‍රිස්කා ප්‍රසාදි මිය', designation: 'තාක්ෂණ සහකාර', division: 'Development' },
  { nic: '198069901210', fullName: 'ජේ.ඒ.එස්. සුභාෂිණී මිය', designation: 'කාර්මික සහකාර නිලධාරී', division: 'Development' },
  { nic: '198077100281', fullName: 'ඒ. කළුආරච්චි මිය', designation: 'කාර්මික නිලධාරී', division: 'Development' },
  { nic: '802654146V', fullName: 'වී.ඒ.සී. අසංක මයා', designation: 'කාර්මික නිලධාරි', division: 'Development' },
  { nic: '845631298V', fullName: 'ඩබ්.එස්.ආර්. කුමාරි මිය (විදේශීය නිවාඩු)', designation: 'කාර්මික නිලධාරී', division: 'Development' },
  { nic: '813420414V', fullName: 'සේනක රාජපක්ෂ මයා', designation: 'කාර්මික සහකාර (ජාතික නිවාස සං. අධි.)', division: 'Social Services', extraSections: ['14'] },
  { nic: '838215254V', fullName: 'ආර්.කේ. නිමාලි මිය', designation: 'සංවර්ධන නිලධාරී (ප්‍රජා විශෝධන)', division: 'Social Services', extraSections: ['16'] },
  { nic: '198559700228', fullName: 'සී. විජේසිංහ මිය', designation: 'සංවර්ධන නිලධාරී (ප්‍රජා විශෝධන)', division: 'Social Services', extraSections: ['16'] },

  // Page 11
  { nic: '858152992V', fullName: 'ඒ.ආර්.ඩී. ප්‍රියංගිකා මිය', designation: 'සංවර්ධන නිලධාරී (අපනයන සංවර්ධන)', division: 'Development' },
  { nic: '898640990V', fullName: 'වී.පී. චන්ද්‍රිකා මිය', designation: 'සංවර්ධන නිලධාරී (අපනයන සංවර්ධන)', division: 'Development' },
  { nic: '198285302960', fullName: 'එච්.වී.ජී.ඒ.පී. ජයවර්ධන මිය', designation: 'සංවර්ධන නිලධාරී (ආයුර්වේද)', division: 'Social Services', extraSections: ['03'] },
  { nic: '761690132V', fullName: 'එස්.ජේ. විදානපතිරණ මයා', designation: 'ජාතික ඒකාබද්ධතා ප්‍රවර්ධන සහායක', division: 'Social Services', extraSections: ['14'] },
  { nic: '197285801549', fullName: 'කේ.එච්. ප්‍රේමතුංග මිය', designation: 'සංවර්ධන නිලධාරී (වෙරළ)', division: 'Social Services', extraSections: ['14'] },
  { nic: '697692258V', fullName: 'ඩී.එස්. ලියනපතිරණ මිය', designation: 'සංඛ්‍යාලේඛණ නිලධාරී', division: 'Social Services', extraSections: ['14'] },
  { nic: '8227963984V', fullName: 'කේ.ටී.ඩී. ද සිල්වා මිය', designation: 'සංවර්ධන නිලධාරී (සමෘද්ධි)', division: 'Samurdhi' },
  { nic: '956114101V', fullName: 'චතුර්මා සත්සරී තිලකරත්න මිය', designation: 'සංවර්ධන නිලධාරී (සමෘද්ධි)', division: 'Samurdhi' },
  { nic: '865690835V', fullName: 'දීපිකා නිල්මිණී එදිරිසිංහ මිය', designation: 'සංවර්ධන නිලධාරී (සමෘද්ධි)', division: 'Samurdhi' },
  { nic: '876061201V', fullName: 'එච්.ටී. ඩයනා අමාලි මිය', designation: 'සංවර්ධන නිලධාරී (සමෘද්ධි)', division: 'Samurdhi' },
  { nic: '936383181V', fullName: 'දුෂානි අබේවික්‍රම මිය', designation: 'සංවර්ධන නිලධාරී (සමෘද්ධි)', division: 'Samurdhi' },
  { nic: '926281046V', fullName: 'සමිතා චතුරංගි සේදර මිය', designation: 'සංවර්ධන නිලධාරී (සමෘද්ධි)', division: 'Samurdhi' },
  { nic: '927161516V', fullName: 'කේ.එච්.යූ. කරන්නාගොඩ මිය', designation: 'සංවර්ධන නිලධාරී (සමෘද්ධි)', division: 'Samurdhi' },
  { nic: '198567700737', fullName: 'ගයනි කෞෂල්‍යා දිසානායක මිය', designation: 'සංවර්ධන නිලධාරී (සමෘද්ධි)', division: 'Samurdhi' },
  { nic: '798502255V', fullName: 'එච්.ඩී. ඉරේෂා මිය', designation: 'සංවර්ධන නිලධාරී (සමෘද්ධි)', division: 'Samurdhi' },
  { nic: '198975202888', fullName: 'ජී.එල්.ආර්. මධුෂානි මිය', designation: 'කළමනාකරණ සේවා නිලධාරි', division: 'Establishment' },
];

function buildDeduplicatedRoster(): PdfStaffSeedEntry[] {
  const byKey = new Map<string, PdfStaffSeedEntry>();
  let noNicCounter = 1;

  for (const row of RAW_PDF_ROWS) {
    const cleanNic = row.nic ? normalizeNic(row.nic) : '';
    const mapped = mapDivisionStringToBranchesAndSections(row.division, row.designation);
    const mergedSections = Array.from(
      new Set([...(mapped.sections || []), ...(row.extraSections || [])])
    );

    const key = cleanNic || `NO_NIC_${noNicCounter++}`;
    const existing = byKey.get(key);
    if (existing) {
      existing.branches = Array.from(new Set([...existing.branches, ...mapped.branches]));
      existing.sections = Array.from(new Set([...existing.sections, ...mergedSections]));
      existing.subSections = Array.from(new Set([...(existing.subSections || []), ...(mapped.subSections || [])]));
      if (!existing.division.includes(row.division)) {
        existing.division = `${existing.division} / ${row.division}`;
      }
      if (mapped.defaultSubjects.length > 0) {
        existing.defaultSubjects = Array.from(
          new Set([...(existing.defaultSubjects || []), ...mapped.defaultSubjects])
        );
      }
    } else {
      byKey.set(key, {
        nic: cleanNic,
        needsNic: row.needsNic,
        fullName: row.fullName,
        designation: row.designation,
        division: row.division,
        staffDivision: mapped.staffDivision,
        branches: mapped.branches,
        sections: mergedSections,
        subSections: mapped.subSections || [],
        role: mapped.role,
        defaultSubjects: mapped.defaultSubjects,
      });
    }
  }

  return Array.from(byKey.values());
}

export const DS_PDF_STAFF_ROSTER: PdfStaffSeedEntry[] = buildDeduplicatedRoster();
