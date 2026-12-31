import { AppLanguage, StaffMember } from '../types';
import { DS_BRANCH_AND_SOCIAL_OPTIONS } from './sriLankaUtils';

export interface TrilingualOption<T extends string = string> {
  value: T;
  si: string;
  en: string;
  ta: string;
}

export const STATIONERY_CATEGORY_VALUE = 'Stationery & Consumables' as const;

export const INVENTORY_CATEGORY_CATALOG: TrilingualOption[] = [
  {
    value: 'Buildings',
    si: 'ගොඩනැගිලි සහ ව්‍යුහයන්',
    en: 'Buildings',
    ta: 'கட்டிடங்கள்',
  },
  {
    value: 'IT & Computers',
    si: 'පරිගණක හා තොරතුරු තාක්ෂණ',
    en: 'IT & Computers',
    ta: 'கணினி மற்றும் தகவல் தொழில்நுட்பம்',
  },
  {
    value: 'Office Furniture',
    si: 'කාර්යාල ගෘහභාණ්ඩ',
    en: 'Office Furniture',
    ta: 'அலுவலக தளபாடங்கள்',
  },
  {
    value: 'Electrical & AC',
    si: 'විදුලි හා වායු සමීකරණ',
    en: 'Electrical & AC',
    ta: 'மின்சாரம் மற்றும் குளிரூட்டி',
  },
  {
    value: 'Printers & Scanners',
    si: 'මුද්‍රණ යන්ත්‍ර හා ස්කෑනර්',
    en: 'Printers & Scanners',
    ta: 'அச்சுப்பொறிகள் மற்றும் ஸ்கேனர்கள்',
  },
  {
    value: 'Vehicles & Fleet',
    si: 'වාහන හා ප්‍රවාහන',
    en: 'Vehicles & Fleet',
    ta: 'வாகனங்கள் மற்றும் போக்குவரத்து',
  },
  {
    value: 'Machinery & Tools',
    si: 'යන්ත්‍රෝපකරණ හා මෙවලම්',
    en: 'Machinery & Tools',
    ta: 'இயந்திரங்கள் மற்றும் கருவிகள்',
  },
  {
    value: 'Stationery & Consumables',
    si: 'ලිපිද්‍රව්‍ය හා පරිභෝජන ද්‍රව්‍ය',
    en: 'Stationery & Consumables',
    ta: 'எழுதுபொருள் மற்றும் நுகர்பொருட்கள்',
  },
  {
    value: 'Audio / Visual',
    si: 'ශ්‍රව්‍ය / දෘශ්‍ය උපකරණ',
    en: 'Audio / Visual',
    ta: 'ஒலி / ஒளி உபகரணங்கள்',
  },
  {
    value: 'Safety & Security',
    si: 'ආරක්ෂණ හා සුරක්ෂිතතා',
    en: 'Safety & Security',
    ta: 'பாதுகாப்பு உபகரணங்கள்',
  },
  {
    value: 'Other Assets',
    si: 'වෙනත් වත්කම්',
    en: 'Other Assets',
    ta: 'ஏனைய சொத்துக்கள்',
  },
];

export const INVENTORY_CATEGORIES: string[] = INVENTORY_CATEGORY_CATALOG.map((c) => c.value);

export type InventoryTypeValue = 'Fixed Asset' | 'Consumable' | 'Equipment' | 'Furniture' | 'IT';

export const INVENTORY_TYPE_CATALOG: TrilingualOption<InventoryTypeValue>[] = [
  { value: 'Fixed Asset', si: 'ස්ථාවර වත්කම්', en: 'Fixed Asset', ta: 'நிலையான சொத்து' },
  { value: 'Consumable', si: 'පරිභෝජන ද්‍රව්‍ය', en: 'Consumable', ta: 'நுகர்பொருள்' },
  { value: 'Equipment', si: 'උපකරණ', en: 'Equipment', ta: 'உபகரணம்' },
  { value: 'Furniture', si: 'ගෘහභාණ්ඩ', en: 'Furniture', ta: 'தளபாடம்' },
  { value: 'IT', si: 'තොරතුරු තාක්ෂණ', en: 'IT', ta: 'தகவல் தொழில்நுட்பம்' },
];

export type InventoryStatusValue =
  | 'In Store'
  | 'In Use'
  | 'Damaged'
  | 'Pending Verif.'
  | 'Pending Transfer';

export const INVENTORY_STATUS_CATALOG: TrilingualOption<InventoryStatusValue>[] = [
  { value: 'In Store', si: 'ගබඩාවේ ඇත', en: 'In Store', ta: 'களஞ்சியத்தில் உள்ளது' },
  { value: 'In Use', si: 'භාවිතයේ පවතී', en: 'In Use', ta: 'பயன்பாட்டில் உள்ளது' },
  { value: 'Damaged', si: 'හානි වී / අලුත්වැඩියා', en: 'Damaged', ta: 'சேதமடைந்துள்ளது' },
  {
    value: 'Pending Verif.',
    si: 'සත්‍යාපනය අපේක්ෂිතයි',
    en: 'Pending Verif.',
    ta: 'சரிபார்ப்பு நிலுவை',
  },
  {
    value: 'Pending Transfer',
    si: 'මාරු කිරීම අපේක්ෂිතයි',
    en: 'Pending Transfer',
    ta: 'இடமாற்றம் நிலுவை',
  },
];

export type MaintenanceStatusValue =
  | 'Pending'
  | 'In Progress'
  | 'Sent to Accounts'
  | 'Pending Accountant Approval'
  | 'Payment Approved'
  | 'Completed'
  | 'Returned';

export const MAINTENANCE_STATUS_CATALOG: TrilingualOption<MaintenanceStatusValue>[] = [
  { value: 'Pending', si: 'පොරොත්තු / ලැබුණු', en: 'Pending', ta: 'நிலுவையில்' },
  { value: 'In Progress', si: 'නඩත්තුව සිදුවෙමින්', en: 'In Progress', ta: 'நடைபெறுகிறது' },
  {
    value: 'Sent to Accounts',
    si: 'ගිණුම් අංශයට යොමු කළා',
    en: 'Sent to Accounts',
    ta: 'கணக்குப் பிரிவுக்கு அனுப்பப்பட்டது',
  },
  {
    value: 'Pending Accountant Approval',
    si: 'ගණකාධිකාරී අනුමැතිය අපේක්ෂිතයි',
    en: 'Pending Accountant Approval',
    ta: 'கணக்காளர் அனுமதி நிலுவை',
  },
  {
    value: 'Payment Approved',
    si: 'ගෙවීම අනුමත කළා',
    en: 'Payment Approved',
    ta: 'கொடுப்பனவு அனுமதிக்கப்பட்டது',
  },
  { value: 'Completed', si: 'සම්පූර්ණ කළා', en: 'Completed', ta: 'நிறைவடைந்தது' },
  { value: 'Returned', si: 'ආපසු හරවා ඇත', en: 'Returned', ta: 'திருப்பி அனுப்பப்பட்டது' },
];

export type MaintenancePriorityValue = 'Normal' | 'Urgent' | 'Emergency';

export const MAINTENANCE_PRIORITY_CATALOG: TrilingualOption<MaintenancePriorityValue>[] = [
  { value: 'Normal', si: 'සාමාන්‍ය', en: 'Normal', ta: 'சாதாரண' },
  { value: 'Urgent', si: 'හදිසි', en: 'Urgent', ta: 'அவசர' },
  { value: 'Emergency', si: 'අති හදිසි', en: 'Emergency', ta: 'மிக அவசர' },
];

export const PAYMENT_METHOD_CATALOG: TrilingualOption[] = [
  { value: 'Cheque', si: 'චෙක්පත් මගින්', en: 'Cheque', ta: 'காசோலை' },
  { value: 'Bank Transfer', si: 'බැංකු හුවමාරු', en: 'Bank Transfer', ta: 'வங்கிப் பரிமாற்றம்' },
  { value: 'GovPay', si: 'GovPay මාර්ගගත ගෙවීම', en: 'GovPay Online', ta: 'GovPay' },
  { value: 'Petty Cash', si: 'සුළු මුදල්', en: 'Petty Cash', ta: 'சிறு ரொக்கம்' },
];

export function pickOptionLabel(
  catalog: TrilingualOption<string>[],
  value: string,
  lang: AppLanguage
): string {
  const clean = (value || '').trim();
  const found = catalog.find(
    (c) =>
      c.value === clean ||
      c.value.toLowerCase() === clean.toLowerCase() ||
      c.si === clean ||
      c.en === clean ||
      c.ta === clean
  );
  if (!found) return clean || '—';
  return found[lang] || found.en;
}

export function getInventoryCategoryLabel(cat: string, lang: AppLanguage): string {
  return pickOptionLabel(INVENTORY_CATEGORY_CATALOG, cat, lang);
}

export function getInventoryTypeLabel(val: string, lang: AppLanguage): string {
  return pickOptionLabel(INVENTORY_TYPE_CATALOG, val, lang);
}

export function getInventoryStatusLabel(val: string, lang: AppLanguage): string {
  return pickOptionLabel(INVENTORY_STATUS_CATALOG, val, lang);
}

export function getMaintenanceStatusLabel(val: string, lang: AppLanguage): string {
  return pickOptionLabel(MAINTENANCE_STATUS_CATALOG, val, lang);
}

export function getMaintenancePriorityLabel(val: string, lang: AppLanguage): string {
  return pickOptionLabel(MAINTENANCE_PRIORITY_CATALOG, val, lang);
}

export function getPaymentMethodLabel(val: string, lang: AppLanguage): string {
  return pickOptionLabel(PAYMENT_METHOD_CATALOG, val, lang);
}

const BRANCH_TA_LABELS: Record<string, string> = {
  B01: '01. நிறுவனப் பிரிவு',
  B02: '02. நிருவாகப் பிரிவு',
  B03: '03. கணக்குப் பிரிவு',
  B04: '04. பதிவாளர் பிரிவு',
  B05: '05. சமுர்த்தி பிரிவு',
  B06: '06. காணிப் பிரிவு',
  B07: '07. அபிவிருத்திப் பிரிவு',
  B08: '08. கிராம உத்தியோகத்தர் பிரிவு',
  SOCIAL: '09. சமூக சேவைப் பிரிவு',
  B10: '10. ஓய்வூதியப் பிரிவு',
};

export function getBranchLabel(divisionNameOrId: string, lang: AppLanguage): string {
  const raw = (divisionNameOrId || '').trim();
  if (!raw) return '—';
  const match = DS_BRANCH_AND_SOCIAL_OPTIONS.find(
    (b) =>
      b.key === raw ||
      b.divisionName === raw ||
      b.labelSi === raw ||
      b.labelEn === raw ||
      raw.includes(b.labelSi) ||
      raw.includes(b.labelEn)
  );
  if (!match) return raw;
  if (lang === 'si') return match.labelSi;
  if (lang === 'ta') return BRANCH_TA_LABELS[match.key] || match.labelEn;
  return match.labelEn;
}

/**
 * Only Stationery & Consumables may be assigned to and actioned by an individual subject officer.
 * All other inventory/asset maintenance categories require a Branch/Section Head OR a category-nominated officer.
 */
export function isOfficerAssignableMaintenanceCategory(category: string): boolean {
  return (category || '').trim() === STATIONERY_CATEGORY_VALUE;
}

export function isAccountsBranchStaff(staff?: Partial<StaffMember> | null): boolean {
  if (!staff) return false;
  if (Array.isArray(staff.assignedBranches) && staff.assignedBranches.includes('B03')) {
    return true;
  }
  const hay = `${staff.staffDivision || ''} ${staff.designation || ''}`.toLowerCase();
  return (
    hay.includes('ගිණුම්') ||
    hay.includes('account') ||
    hay.includes('கணக்கு') ||
    hay.includes('b03')
  );
}

export function canOfficerActionMaintenanceCategory(params: {
  staff?: Partial<StaffMember> | null;
  effectiveRole?: string;
  isExecutiveOversight?: boolean;
  isSuperAdmin?: boolean;
  category: string;
  assignedOfficerUid?: string;
  currentUid?: string;
}): boolean {
  const {
    staff,
    effectiveRole,
    isExecutiveOversight,
    isSuperAdmin,
    category,
    assignedOfficerUid,
    currentUid,
  } = params;
  if (isSuperAdmin || isExecutiveOversight) return true;
  if (staff?.canManageOfficeOps) return true;
  if (effectiveRole === 'section_head' || effectiveRole === 'branch_staff_officer') {
    return true;
  }
  const cats = Array.isArray(staff?.maintenanceCategories) ? staff!.maintenanceCategories : [];
  if (cats.includes(category)) return true;
  if (
    isOfficerAssignableMaintenanceCategory(category) &&
    currentUid &&
    assignedOfficerUid === currentUid
  ) {
    return true;
  }
  return false;
}

export function canOfficerHandleMaintenancePayments(params: {
  staff?: Partial<StaffMember> | null;
  isExecutiveOversight?: boolean;
  isSuperAdmin?: boolean;
}): boolean {
  const { staff, isExecutiveOversight, isSuperAdmin } = params;
  if (isSuperAdmin || isExecutiveOversight) return true;
  return Boolean(staff?.canHandleMaintenancePayments);
}

export function canOfficerApproveMaintenancePayments(params: {
  staff?: Partial<StaffMember> | null;
  effectiveRole?: string;
  isExecutiveOversight?: boolean;
  isSuperAdmin?: boolean;
}): boolean {
  const { staff, effectiveRole, isExecutiveOversight, isSuperAdmin } = params;
  if (isSuperAdmin || isExecutiveOversight) return true;
  if (staff?.canApproveMaintenancePayments) return true;
  // Section Head / Branch Staff Officer in Accounts Branch (B03) or designated Accountant acts as Accountant approver
  if (
    isAccountsBranchStaff(staff) &&
    (effectiveRole === 'section_head' ||
      effectiveRole === 'branch_staff_officer' ||
      (staff?.designation || '').toLowerCase().includes('accountant') ||
      (staff?.designation || '').includes('ගණකාධිකාරී'))
  ) {
    return true;
  }
  return false;
}

/**
 * Only Accounts Branch staff, designated Maintenance Payment Officers / Accountants,
 * or Executive/Admin oversight may enter or edit Maintenance Estimated Costs.
 */
export function canOfficerEnterMaintenanceEstCost(params: {
  staff?: Partial<StaffMember> | null;
  effectiveRole?: string;
  isExecutiveOversight?: boolean;
  isSuperAdmin?: boolean;
  isSystemAdmin?: boolean;
}): boolean {
  const { staff, effectiveRole, isExecutiveOversight, isSuperAdmin, isSystemAdmin } = params;
  if (isSuperAdmin || isSystemAdmin || isExecutiveOversight) return true;
  if (isAccountsBranchStaff(staff)) return true;
  if (canOfficerHandleMaintenancePayments({ staff, isExecutiveOversight, isSuperAdmin })) {
    return true;
  }
  if (
    canOfficerApproveMaintenancePayments({
      staff,
      effectiveRole,
      isExecutiveOversight,
      isSuperAdmin,
    })
  ) {
    return true;
  }
  return false;
}

/**
 * Determines which branch/division names a logged-in officer can pick Inventory items / Maintenance branches for.
 * Executives, Office Ops Managers, and Accounts Branch staff can access all branches.
 */
export function getOfficerMaintenanceBranchScope(params: {
  staff?: Partial<StaffMember> | null;
  assignedBranches?: string[];
  assignedSections?: string[];
  isExecutiveOversight?: boolean;
  isSuperAdmin?: boolean;
  isSystemAdmin?: boolean;
  isDistrictOversight?: boolean;
}): { allBranches: boolean; allowedDivisions: string[] } {
  const {
    staff,
    assignedBranches = [],
    assignedSections = [],
    isExecutiveOversight,
    isSuperAdmin,
    isSystemAdmin,
    isDistrictOversight,
  } = params;

  if (
    isSuperAdmin ||
    isSystemAdmin ||
    isExecutiveOversight ||
    isDistrictOversight ||
    Boolean(staff?.canManageOfficeOps) ||
    isAccountsBranchStaff(staff) ||
    Boolean(staff?.canHandleMaintenancePayments) ||
    Boolean(staff?.canApproveMaintenancePayments)
  ) {
    return {
      allBranches: true,
      allowedDivisions: DS_BRANCH_AND_SOCIAL_OPTIONS.map((b) => b.divisionName),
    };
  }

  const matched = new Set<string>();

  for (const key of assignedBranches) {
    const found = DS_BRANCH_AND_SOCIAL_OPTIONS.find((b) => b.key === key);
    if (found) matched.add(found.divisionName);
  }

  if (assignedSections.includes('SOCIAL')) {
    const social = DS_BRANCH_AND_SOCIAL_OPTIONS.find((b) => b.key === 'SOCIAL');
    if (social) matched.add(social.divisionName);
  }

  const div = (staff?.staffDivision || '').trim();
  if (div) {
    const foundByDiv = DS_BRANCH_AND_SOCIAL_OPTIONS.find(
      (b) =>
        b.divisionName === div ||
        b.key === div ||
        div.includes(b.labelSi) ||
        div.includes(b.labelEn) ||
        div.includes(b.divisionName.split('(')[0].trim())
    );
    if (foundByDiv) {
      matched.add(foundByDiv.divisionName);
    } else if (
      div.toLowerCase().includes('all branch') ||
      div.includes('සියලුම අංශ')
    ) {
      return {
        allBranches: true,
        allowedDivisions: DS_BRANCH_AND_SOCIAL_OPTIONS.map((b) => b.divisionName),
      };
    }
  }

  if (matched.size === 0) {
    return {
      allBranches: true,
      allowedDivisions: DS_BRANCH_AND_SOCIAL_OPTIONS.map((b) => b.divisionName),
    };
  }

  return {
    allBranches: false,
    allowedDivisions: Array.from(matched),
  };
}

export interface MaintenanceCategoryFormSpec {
  faultSubTypeOptions: TrilingualOption[];
  showLocationRoom: boolean;
  locationLabel: { si: string; en: string; ta: string };
  locationPlaceholder: { si: string; en: string; ta: string };
  showBrandModel: boolean;
  brandModelLabel: { si: string; en: string; ta: string };
  brandModelPlaceholder: { si: string; en: string; ta: string };
  showSerialNo: boolean;
  showVehicleFields: boolean;
  showAffectedQty: boolean;
}

export const MAINTENANCE_FAULT_SUBTYPE_MAP: Record<string, TrilingualOption[]> = {
  Buildings: [
    { value: 'Roof & Ceiling Leak', si: 'වහලය හා සිවිලිම ජල කාන්දු / අලුත්වැඩියා', en: 'Roof & Ceiling Leak / Repair', ta: 'கூரை & உட்சுவர் பழுது' },
    { value: 'Plumbing & Washrooms', si: 'ජල නල හා වැසිකිළි පද්ධති', en: 'Plumbing & Washrooms', ta: 'குழாய் & கழிவறை பராமரிப்பு' },
    { value: 'Doors, Windows & Locks', si: 'දොරවල්, ජනෙල් සහ අගුළු', en: 'Doors, Windows & Locks', ta: 'கதவு, ஜன்னல் & பூட்டுகள்' },
    { value: 'Masonry, Floor & Walls', si: 'බිත්ති, බිම් ඇතුරුම් සහ බදාම', en: 'Masonry, Floor & Walls', ta: 'சுவர் & தரை பழுது' },
    { value: 'Painting & Renovation', si: 'තීන්ත ආලේප සහ නවීකරණ', en: 'Painting & Renovation', ta: 'வர்ணம் பூசுதல் & புனரமைப்பு' },
    { value: 'Drainage & Premises', si: 'කාණු පද්ධතිය සහ ගෙවතු පරිශ්‍රය', en: 'Drainage & Premises', ta: 'வடிகால் & வளாகம்' },
  ],
  'Vehicles & Fleet': [
    { value: 'Engine & Mechanical', si: 'එන්ජින් සහ යාන්ත්‍රික දෝෂ', en: 'Engine & Mechanical Fault', ta: 'இயந்திரக் கோளாறு' },
    { value: 'Periodic Service & Oil', si: 'නිතිපතා සේවා සහ තෙල් මාරු (Service)', en: 'Periodic Service & Oil Change', ta: 'வழக்கமான சேவை & எண்ணெய் மாற்றம்' },
    { value: 'Tyres, Brakes & Suspension', si: 'ටයර්, තිරිංග සහ සස්පෙන්ෂන්', en: 'Tyres, Brakes & Suspension', ta: 'டயர், பிரேக் & சஸ்பென்ஷன்' },
    { value: 'Auto Electrical & Battery', si: 'වාහන විදුලි පද්ධතිය සහ බැටරි', en: 'Auto Electrical & Battery', ta: 'மின்சாரம் & பேட்டரி' },
    { value: 'Bodywork & AC Repair', si: 'බඳ අලුත්වැඩියා සහ වාහන A/C', en: 'Bodywork & Vehicle A/C', ta: 'உடல் & ஏசி பழுது' },
    { value: 'Fitness / Emission / Insurance', si: 'යෝග්‍යතා සහතික / දුම් පරීක්ෂණ / රක්ෂණ', en: 'Fitness / Emission / Insurance Check', ta: 'தகுதிச் சான்றிதழ் / காப்பீடு' },
  ],
  'IT & Computers': [
    { value: 'Hardware / Motherboard / RAM', si: 'දෘඩාංග (Hardware / Motherboard / RAM)', en: 'Hardware / Component Fault', ta: 'வன்பொருள் கோளாறு' },
    { value: 'OS, Software & Antivirus', si: 'මෙහෙයුම් පද්ධති, මෘදුකාංග හා වෛරස් ආරක්ෂණ', en: 'OS, Software & Security Update', ta: 'மென்பொருள் & வைரஸ் பாதுகாப்பு' },
    { value: 'Display / Keyboard / Battery', si: 'තිරය, යතුරුපුවරුව හා බැටරි', en: 'Display / Keyboard / Battery', ta: 'திரை / விசைப்பலகை / பேட்டரி' },
    { value: 'Network, LAN & Wi-Fi', si: 'ජාල සම්බන්ධතා (LAN / Wi-Fi / Server)', en: 'Network, LAN & Wi-Fi', ta: 'நெட்வொர்க் / LAN / Wi-Fi' },
  ],
  'Printers & Scanners': [
    { value: 'Toner / Drum / Cartridge', si: 'ටෝනර් / ඩ්‍රම් / කාට්රිජ් (Toner / Drum)', en: 'Toner / Drum / Cartridge Replacement', ta: 'டோனர் / கார்ட்ரிட்ஜ் மாற்றம்' },
    { value: 'Paper Jam & Roller', si: 'කඩදාසි සිරවීම් හා රෝලර් දෝෂ', en: 'Paper Jam & Roller Service', ta: 'காகிதச் சிக்கல் & ரோலர்' },
    { value: 'Fuser / Scanner Head / Board', si: 'ෆියුසර් / ස්කෑනර් හෙඩ් / පුවරු', en: 'Fuser / Scanner Unit / Logic Board', ta: 'பியூசர் / ஸ்கேனர் அலகு' },
  ],
  'Electrical & AC': [
    { value: 'AC Gas Refill & Service', si: 'A/C පිරිසිදු කිරීම හා ගෑස් පිරවීම', en: 'A/C Service & Gas Refill', ta: 'ஏசி சேவை & எரிவாயு நிரப்பல்' },
    { value: 'AC Compressor / PCB', si: 'A/C කොම්ප්‍රෙසර් / පාලන පුවරු', en: 'A/C Compressor / PCB Repair', ta: 'ஏசி கம்ப்ரசர் / PCB' },
    { value: 'Main Wiring / Breaker / Lights', si: 'විදුලි රැහැන්, බ්‍රේකර් සහ විදුලි පහන්', en: 'Wiring, Breakers & Lighting', ta: 'மின்வயர், பிரேக்கர் & விளக்குகள்' },
    { value: 'Generator & UPS Backup', si: 'ජෙනරේටර් සහ UPS පද්ධති', en: 'Generator & UPS Maintenance', ta: 'ஜெனரேட்டர் & UPS' },
  ],
  'Office Furniture': [
    { value: 'Chair Hydraulics & Castors', si: 'පුටු රෝද, හයිඩ්‍රොලික් සහ ඇඳි', en: 'Chair Hydraulics & Castors', ta: 'நாற்காலி ஹைட்ராலிக் & சக்கரங்கள்' },
    { value: 'Desk, Cupboard & Drawer Locks', si: 'මේස, අල්මාරි සහ ලාච්චු අගුළු', en: 'Desk, Cupboard & Drawer Locks', ta: 'மேசை & அலமாரி பூட்டுகள்' },
    { value: 'Welding, Joinery & Cushioning', si: 'වෑද්දුම්, ලී වැඩ හා කුෂන්', en: 'Welding, Carpentry & Cushioning', ta: 'வெல்டிங் & தச்சு வேலை' },
  ],
  'Machinery & Tools': [
    { value: 'Motor / Mechanical Calibration', si: 'මෝටර් හා යාන්ත්‍රික ක්‍රමාංකන', en: 'Motor / Mechanical Calibration', ta: 'மோட்டார் & இயந்திரப் பழுது' },
    { value: 'Parts Replacement & Service', si: 'අමතර කොටස් හා නඩත්තුව', en: 'Spare Parts & Service', ta: 'உதிரி பாகம் & சேவை' },
  ],
  'Stationery & Consumables': [
    { value: 'Replenishment / Refill', si: 'තොග නැවත පිරවීම (Stock Replenishment)', en: 'Stock Replenishment / Supply', ta: 'பங்கு நிரப்பல்' },
    { value: 'Defective / Damaged Batch', si: 'දෝෂ සහිත / හානි වූ ද්‍රව්‍ය මාරුව', en: 'Defective / Damaged Batch Exchange', ta: 'சேதமடைந்த பொருள் மாற்றம்' },
    { value: 'Urgent Section Consumables', si: 'හදිසි අංශ පරිභෝජන ද්‍රව්‍ය අවශ්‍යතාව', en: 'Urgent Branch Consumable Issue', ta: 'அவசர நுகர்பொருள் தேவை' },
  ],
  'Audio / Visual': [
    { value: 'Projector / Smart Display', si: 'ප්‍රොජෙක්ටර් / ඩිජිටල් තිර දෝෂ', en: 'Projector / Smart Display Fault', ta: 'புரொஜெக்டர் / திரை கோளாறு' },
    { value: 'Sound System / Mic / PA', si: 'ශබ්ද විකාශන හා මයික්‍රෆෝන පද්ධති', en: 'Sound System / Microphone / PA', ta: 'ஒலிபெருக்கி & மைக்ரோபோன்' },
  ],
  'Safety & Security': [
    { value: 'CCTV Camera / NVR Recording', si: 'CCTV කැමරා සහ NVR පටිගත කිරීම', en: 'CCTV Camera / NVR Repair', ta: 'CCTV கேமரா / NVR' },
    { value: 'Fire Extinguisher Refill', si: 'ගිනි නිවන උපකරණ පිරවීම (Refill)', en: 'Fire Extinguisher Refill / Inspection', ta: 'தீயணைப்பான் நிரப்பல்' },
    { value: 'Access Control / Intercom', si: 'ප්‍රවේශ පාලන / ඉන්ටර්කොම්', en: 'Access Control / Intercom', ta: 'அணுகல் கட்டுப்பாடு' },
  ],
  'Other Assets': [
    { value: 'General Repair', si: 'සාමාන්‍ය අලුත්වැඩියා', en: 'General Repair', ta: 'பொதுப் பழுது' },
    { value: 'Replacement / Condemnation', si: 'ආදේශ කිරීම / නිර්දේශ කිරීම', en: 'Replacement / Inspection', ta: 'மாற்றீடு / ஆய்வு' },
  ],
};

export function getMaintenanceCategorySpec(category: string): MaintenanceCategoryFormSpec {
  const cat = (category || '').trim();
  const subOpts = MAINTENANCE_FAULT_SUBTYPE_MAP[cat] || MAINTENANCE_FAULT_SUBTYPE_MAP['Other Assets'];

  if (cat === 'Buildings') {
    return {
      faultSubTypeOptions: subOpts,
      showLocationRoom: true,
      locationLabel: {
        si: 'ගොඩනැගිල්ල / මහල / කාමරය *',
        en: 'Building Wing / Floor / Room *',
        ta: 'கட்டிடம் / தளம் / அறை *',
      },
      locationPlaceholder: {
        si: 'උදා: ප්‍රධාන ගොඩනැගිල්ල - 2 වන මහල / ශ්‍රවණාගාරය',
        en: 'e.g. Main Building - 2nd Floor / Hall',
        ta: 'எ.கா: பிரதான கட்டிடம் - 2வது தளம்',
      },
      showBrandModel: false,
      brandModelLabel: { si: '', en: '', ta: '' },
      brandModelPlaceholder: { si: '', en: '', ta: '' },
      showSerialNo: false,
      showVehicleFields: false,
      showAffectedQty: false,
    };
  }

  if (cat === 'Vehicles & Fleet') {
    return {
      faultSubTypeOptions: subOpts,
      showLocationRoom: false,
      locationLabel: { si: '', en: '', ta: '' },
      locationPlaceholder: { si: '', en: '', ta: '' },
      showBrandModel: true,
      brandModelLabel: {
        si: 'වාහන වර්ගය හා මාදිලිය',
        en: 'Vehicle Make & Model',
        ta: 'வாகன வகை & மாதிரி',
      },
      brandModelPlaceholder: {
        si: 'උදා: Toyota Hilux Double Cab / Mitsubishi Rosa',
        en: 'e.g. Toyota Hilux / Nissan Caravan',
        ta: 'எ.கா: Toyota Hilux',
      },
      showSerialNo: true,
      showVehicleFields: true,
      showAffectedQty: false,
    };
  }

  if (cat === 'Stationery & Consumables') {
    return {
      faultSubTypeOptions: subOpts,
      showLocationRoom: true,
      locationLabel: {
        si: 'භාවිතා කරන ස්ථානය / ගබඩාව',
        en: 'Section Desk / Store Location',
        ta: 'பிரிவு / களஞ்சிய இடம்',
      },
      locationPlaceholder: {
        si: 'උදා: ගබඩා කාමරය / පාලන අංශ මේසය',
        en: 'e.g. Stationery Store / Admin Desk',
        ta: 'எ.கா: களஞ்சியம்',
      },
      showBrandModel: true,
      brandModelLabel: {
        si: 'ප්‍රභේදය / පිරිවිතර (Variant / Size)',
        en: 'Specification / Variant',
        ta: 'வகை / அளவு',
      },
      brandModelPlaceholder: {
        si: 'උදා: A4 80gsm / HP 85A Toner',
        en: 'e.g. A4 80gsm / HP 85A Toner',
        ta: 'எ.கா: A4 80gsm',
      },
      showSerialNo: false,
      showVehicleFields: false,
      showAffectedQty: true,
    };
  }

  if (cat === 'Office Furniture' || cat === 'Other Assets') {
    return {
      faultSubTypeOptions: subOpts,
      showLocationRoom: true,
      locationLabel: {
        si: 'කාමරය / ශාලාව / ස්ථානය',
        en: 'Room / Hall / Location',
        ta: 'அறை / இடம்',
      },
      locationPlaceholder: {
        si: 'උදා: ඉඩම් අංශ කාමරය - 01',
        en: 'e.g. Lands Division Room 01',
        ta: 'எ.கா: காணி பிரிவு அறை',
      },
      showBrandModel: true,
      brandModelLabel: {
        si: 'ද්‍රව්‍ය / වෙළඳ නාමය',
        en: 'Material / Make',
        ta: 'பொருள் / பிராண்ட்',
      },
      brandModelPlaceholder: {
        si: 'උදා: Damro High-Back / Steel 4-Drawer',
        en: 'e.g. Damro Ergonomic / Steel Cabinet',
        ta: 'எ.கா: எஃகு அலமாரி',
      },
      showSerialNo: cat === 'Other Assets',
      showVehicleFields: false,
      showAffectedQty: true,
    };
  }

  // IT & Computers, Printers & Scanners, Electrical & AC, Machinery & Tools, Audio / Visual, Safety & Security
  return {
    faultSubTypeOptions: subOpts,
    showLocationRoom: true,
    locationLabel: {
      si: 'ස්ථාපිත කාමරය / මේසය',
      en: 'Installed Room / Desk',
      ta: 'அறை / இடம்',
    },
    locationPlaceholder: {
      si: 'උදා: සේවා පියස කවුළු 03 / මහජන ශාලාව',
      en: 'e.g. Front Counter 03 / Server Room',
      ta: 'எ.கா: முகப்பு கவுண்டர் 03',
    },
    showBrandModel: true,
    brandModelLabel: {
      si: 'වෙළඳ නාමය හා මාදිලිය (Brand & Model)',
      en: 'Brand & Model',
      ta: 'பிராண்ட் & மாதிரி',
    },
    brandModelPlaceholder: {
      si: 'උදා: HP ProBook 450 / Canon LBP2900 / Singer 18000 BTU',
      en: 'e.g. HP ProBook / Canon LBP / 18000 BTU',
      ta: 'எ.கா: HP / Canon / 18000 BTU',
    },
    showSerialNo: true,
    showVehicleFields: false,
    showAffectedQty: false,
  };
}

export function canSyncLinkedInventoryItem(params: {
  staff?: Partial<StaffMember> | null;
  effectiveRole?: string;
  isExecutiveOversight?: boolean;
  isSuperAdmin?: boolean;
  isSystemAdmin?: boolean;
  submittedByUid?: string;
  currentUid?: string;
}): boolean {
  const {
    staff,
    effectiveRole,
    isExecutiveOversight,
    isSuperAdmin,
    isSystemAdmin,
    submittedByUid,
    currentUid,
  } = params;
  if (isSuperAdmin || isSystemAdmin || isExecutiveOversight) return true;
  if (staff?.canManageOfficeOps) return true;
  if (
    effectiveRole === 'section_head' ||
    effectiveRole === 'branch_staff_officer' ||
    effectiveRole === 'records_officer'
  ) {
    return true;
  }
  if (currentUid && submittedByUid && submittedByUid === currentUid) return true;
  return false;
}


