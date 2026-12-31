import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { User } from 'firebase/auth';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  History,
  Landmark,
  LayoutGrid,
  Loader2,
  Lock,
  PackageCheck,
  PackagePlus,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { AppLanguage, OfficeBrandingConfig, StaffMember } from '../types';
import type { ResolvedIdentity } from '../services/firestoreService';
import {
  advanceStoreRequisitionApproval,
  APPROVAL_THRESHOLD_L1_MAX_LKR,
  APPROVAL_THRESHOLD_L2_MAX_LKR,
  batchImportStoreItems,
  confirmStoreReceiptWithOtp,
  createStoreRequisition,
  deleteStoreItem,
  deleteStoreVote,
  issueStoreRequisition,
  loadStoresBundle,
  recordStoreStockIn,
  saveStoreItem,
  saveStoreVote,
  type StoreAuditLogRecord,
  type StoreItemCategory,
  type StoreItemRecord,
  type StoreRequisitionRecord,
  type StoreRequisitionStatus,
  type StoreValuationMethod,
  type StoreVoteRecord,
  type VoteLockMode,
} from '../services/storesService';
import { exportRowsToExcelXlsx, exportRowsToWordDoc, parseUploadedExcelFile } from '../utils/exportAndExcelUtils';
import { extractPdfTextLines } from '../utils/pdfAutofill';
import { DS_BRANCH_AND_SOCIAL_OPTIONS } from '../utils/sriLankaUtils';
import { t } from '../utils/i18n';
import { SaveToMyDriveButton } from './SaveToMyDriveButton';
import { buildRowsWordDocBlob } from '../services/userDriveService';
import { ConfirmDialog } from './ConfirmDialog';

type StoresSubTab = 'overview' | 'items' | 'votes' | 'requisitions' | 'reports';

interface StoresWorkspaceProps {
  identity: ResolvedIdentity;
  user: User;
  staffMembers: StaffMember[];
  currentOfficerName: string;
  currentRoleLabel: string;
  officeConfig: OfficeBrandingConfig;
  lang: AppLanguage;
}

interface ParsedImportItem {
  itemCode: string;
  itemName: string;
  category: StoreItemCategory;
  unit: string;
  openingStock: number;
  stockIn: number;
  stockOut: number;
  unitPrice: number;
  reorderLevel: number;
  monthlyQuota: number;
  valuationMethod: StoreValuationMethod;
}

const CATEGORIES: StoreItemCategory[] = ['Stationery', 'Consumables', 'Toner', 'Other'];
const UNITS = ['Ream', 'Box', 'Nos', 'Bottle', 'Pack', 'Set', 'Roll', 'Kg', 'Litre', 'Pcs'];

const CATEGORY_LABEL: Record<StoreItemCategory, { si: string; en: string; ta: string }> = {
  Stationery: { si: 'ලිපිද්‍රව්‍ය (Stationery)', en: 'Stationery', ta: 'எழுதுபொருட்கள்' },
  Consumables: { si: 'පරිභෝජන ද්‍රව්‍ය (Consumables)', en: 'Consumables', ta: 'நுகர்பொருட்கள்' },
  Toner: { si: 'ටෝනර් / තීන්ත (Toner)', en: 'Toner', ta: 'டோனர் / மை' },
  Other: { si: 'වෙනත් (Other)', en: 'Other', ta: 'பிற' },
};

const UNIT_LABEL: Record<string, { si: string; en: string; ta: string }> = {
  Ream: { si: 'රීම් (Ream)', en: 'Ream', ta: 'ரீம் (Ream)' },
  Box: { si: 'පෙට්ටි (Box)', en: 'Box', ta: 'பெட்டி (Box)' },
  Nos: { si: 'සංඛ්‍යාව (Nos)', en: 'Nos', ta: 'எண்ணிக்கை (Nos)' },
  Bottle: { si: 'බෝතල් (Bottle)', en: 'Bottle', ta: 'பாட்டில் (Bottle)' },
  Pack: { si: 'පැකට් (Pack)', en: 'Pack', ta: 'பொதி (Pack)' },
  Set: { si: 'කට්ටල (Set)', en: 'Set', ta: 'தொகுப்பு (Set)' },
  Roll: { si: 'රෝල් (Roll)', en: 'Roll', ta: 'சுருள் (Roll)' },
  Kg: { si: 'කි.ග්‍රෑ. (Kg)', en: 'Kg', ta: 'கி.கி. (Kg)' },
  Litre: { si: 'ලීටර් (Litre)', en: 'Litre', ta: 'லிட்டர் (Litre)' },
  Pcs: { si: 'කෑලි (Pcs)', en: 'Pcs', ta: 'துண்டுகள் (Pcs)' },
};

const LOCK_MODE_LABEL: Record<VoteLockMode, { si: string; en: string; ta: string }> = {
  hard: {
    si: 'දැඩි අගුල (Hard Lock — ප්‍රා.ලේ. අවසරය නැතිව සීමාව ඉක්මවීම වළක්වයි)',
    en: 'Hard Lock (Blocks exceeding allocation unless DS override)',
    ta: 'கடுமையான பூட்டு (DS அனுமதியின்றி வரம்பை மீறத் தடை)',
  },
  soft: {
    si: 'මෘදු අගුල (Soft Lock — අවවාදය පමණයි, ගණකාධිකාරි/ප්‍රා.ලේ. වෙත යොමු කරයි)',
    en: 'Soft Lock (Warning only — routes to Accountant/DS)',
    ta: 'மென்மையான பூட்டு (எச்சரிக்கை மட்டும் — கணக்காளர்/DSக்கு அனுப்பும்)',
  },
};

const VALUATION_LABEL: Record<StoreValuationMethod, { si: string; en: string; ta: string }> = {
  FIFO: {
    si: 'FIFO (පළමුව ලැබුණු දේ පළමුව නිකුත් කිරීම)',
    en: 'FIFO (First-In First-Out)',
    ta: 'FIFO (முதலில் வந்தது முதலில் செல்லும்)',
  },
  'Weighted Average': {
    si: 'බරිත සාමාන්‍ය පිරිවැය (Weighted Average Cost)',
    en: 'Weighted Average Cost',
    ta: 'எடையிடப்பட்ட சராசரி செலவு',
  },
};

const REQ_STATUS_META: Record<
  StoreRequisitionStatus,
  { si: string; en: string; ta: string; badge: string }
> = {
  pending_section_head: {
    si: 'අංශ ප්‍රධානි අනුමැතියට (L1)',
    en: 'Pending Section Head (L1)',
    ta: 'பிரிவுத் தலைவர் (L1)',
    badge: 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-700',
  },
  pending_accountant: {
    si: 'ගණකාධිකාරි / AO අනුමැතියට (L2)',
    en: 'Pending Accountant / AO (L2)',
    ta: 'கணக்காளர் / AO (L2)',
    badge: 'bg-orange-100 text-orange-800 border-orange-300 dark:bg-orange-950/60 dark:text-orange-200 dark:border-orange-700',
  },
  pending_ds: {
    si: 'ප්‍රා.ලේ / සහ.ප්‍රා.ලේ අනුමැතියට (L3)',
    en: 'Pending DS / ADS (L3)',
    ta: 'DS / ADS (L3)',
    badge: 'bg-purple-100 text-purple-800 border-purple-300 dark:bg-purple-950/60 dark:text-purple-200 dark:border-purple-700',
  },
  approved: {
    si: 'අනුමතයි — නිකුත් කිරීමට සූදානම්',
    en: 'Approved — Ready to Issue',
    ta: 'அனுமதிக்கப்பட்டது',
    badge: 'bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-950/60 dark:text-sky-200 dark:border-sky-700',
  },
  issued: {
    si: 'SIV නිකුත් කළා (OTP තහවුරුවට)',
    en: 'Issued (Pending OTP Sign-off)',
    ta: 'வழங்கப்பட்டது (OTP)',
    badge: 'bg-indigo-100 text-indigo-800 border-indigo-300 dark:bg-indigo-950/60 dark:text-indigo-200 dark:border-indigo-700',
  },
  received: {
    si: 'භාරගත්තා (සම්පූර්ණයි)',
    en: 'Received & Signed',
    ta: 'பெறப்பட்டது',
    badge: 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-700',
  },
  rejected: {
    si: 'ප්‍රතික්ෂේප විය',
    en: 'Rejected',
    ta: 'நிராகரிக்கப்பட்டது',
    badge: 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-700',
  },
};

function fmtLkr(val: number): string {
  return (Number(val) || 0).toLocaleString('en-LK', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function normalizeCategory(raw: string): StoreItemCategory {
  const s = String(raw || '').toLowerCase();
  if (s.includes('toner') || s.includes('cartridge') || s.includes('ink')) return 'Toner';
  if (s.includes('consum')) return 'Consumables';
  if (s.includes('station')) return 'Stationery';
  return 'Other';
}

function parsePdfStoreItems(lines: string[]): ParsedImportItem[] {
  const parsed: ParsedImportItem[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!line || line.length < 5) continue;
    // Match code like ST-001 / CON-12 / TN-04 followed by item name and trailing numbers
    const m = line.match(/^([A-Z]{2,5}[-_/]?\d{1,5})\s+(.+)$/i);
    if (!m) continue;
    const itemCode = m[1].toUpperCase();
    const rest = m[2].trim();
    const numTokens = rest.match(/\d+(?:[.,]\d+)?/g) || [];
    const namePart = rest.replace(/\s+\d+(?:[.,]\d+)?(?:\s+\d+(?:[.,]\d+)?)*\s*$/, '').trim();
    if (!namePart || namePart.length < 2) continue;

    const unitMatch = namePart.match(/\b(Ream|Box|Nos|Bottle|Pack|Set|Roll|Kg|Litre|Pcs)\b/i);
    const unit = unitMatch ? unitMatch[1] : 'Nos';
    const opening = numTokens[0] ? Number(numTokens[0].replace(/,/g, '')) || 0 : 0;
    const lastToken = numTokens.length >= 2 ? numTokens[numTokens.length - 1] : undefined;
    const unitPrice = lastToken ? Number(lastToken.replace(/,/g, '')) || 0 : 0;
    const prevToken = numTokens.length >= 3 ? numTokens[numTokens.length - 2] : undefined;
    const reorder = prevToken ? Number(prevToken.replace(/,/g, '')) || 5 : 5;

    parsed.push({
      itemCode,
      itemName: namePart.slice(0, 140),
      category: normalizeCategory(line),
      unit,
      openingStock: opening,
      stockIn: 0,
      stockOut: 0,
      unitPrice,
      reorderLevel: reorder,
      monthlyQuota: 0,
      valuationMethod: 'FIFO',
    });
  }
  return parsed;
}

function mapSpreadsheetRowToStoreItem(headers: string[], row: Record<string, string>, idx: number): ParsedImportItem | null {
  const find = (...keys: string[]) => {
    for (const h of headers) {
      const hl = h.toLowerCase();
      if (keys.some((k) => hl.includes(k))) {
        return String(row[h] ?? '').trim();
      }
    }
    return '';
  };
  const itemName = find('item name', 'name', 'description', 'භාණ්ඩයේ නම', 'භාණ්ඩය');
  const itemCode = find('item code', 'code', 'කේතය') || `ST-${String(idx + 1).padStart(3, '0')}`;
  if (!itemName && !find('item code', 'code')) return null;

  const num = (v: string) => {
    const n = Number(String(v || '').replace(/[^\d.-]/g, ''));
    return Number.isFinite(n) ? Math.max(0, n) : 0;
  };

  return {
    itemCode: itemCode.toUpperCase().slice(0, 40),
    itemName: (itemName || itemCode).slice(0, 160),
    category: normalizeCategory(find('category', 'type', 'වර්ගය')),
    unit: find('unit', 'මිනුම්', 'ඒකකය') || 'Nos',
    openingStock: num(find('opening', 'ආරම්භක', 'stock', 'qty', 'balance')),
    stockIn: num(find('stock in', 'in', 'ලැබුණු', 'received')),
    stockOut: num(find('stock out', 'out', 'නිකුත්', 'issued')),
    unitPrice: num(find('unit price', 'price', 'cost', 'මිල', 'ඒකක')),
    reorderLevel: num(find('reorder', 'min', 'අවම')) || 5,
    monthlyQuota: num(find('quota', 'කෝටා')),
    valuationMethod: find('valuation', 'method').toLowerCase().includes('avg') ? 'Weighted Average' : 'FIFO',
  };
}

export const StoresWorkspace: React.FC<StoresWorkspaceProps> = ({
  identity,
  user,
  currentOfficerName,
  currentRoleLabel,
  officeConfig,
  lang,
}) => {
  const [subTab, setSubTab] = useState<StoresSubTab>('overview');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [items, setItems] = useState<StoreItemRecord[]>([]);
  const [votes, setVotes] = useState<StoreVoteRecord[]>([]);
  const [requisitions, setRequisitions] = useState<StoreRequisitionRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<StoreAuditLogRecord[]>([]);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'ALL' | StoreItemCategory>('ALL');

  // Role Flags (Sri Lanka FR Multi-level Approval Matrix)
  const role = identity.effectiveRole || 'officer';
  const isExecutive =
    identity.isSuperAdmin ||
    identity.isSystemAdmin ||
    ['divisional_secretary', 'assistant_ds', 'district_secretary', 'district_admin', 'system_admin'].includes(role);
  const isAccountantOrAo =
    isExecutive ||
    ['administrative_officer', 'branch_staff_officer'].includes(role) ||
    Boolean(identity.staffProfile?.canApproveMaintenancePayments);
  const isSectionHead = isAccountantOrAo || role === 'section_head';
  const isStorekeeper =
    isAccountantOrAo ||
    Boolean(identity.staffProfile?.canManageOfficeOps) ||
    ['records_officer'].includes(role);

  const actor = useMemo(
    () => ({ uid: user.uid, name: currentOfficerName, role: currentRoleLabel }),
    [user.uid, currentOfficerName, currentRoleLabel]
  );

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const bundle = await loadStoresBundle(identity.officeId);
      setItems(bundle.items);
      setVotes(bundle.votes);
      setRequisitions(bundle.requisitions);
      setAuditLogs(bundle.auditLogs);
    } finally {
      setLoading(false);
    }
  }, [identity.officeId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  // Item Modal
  const [showItemModal, setShowItemModal] = useState(false);
  const [editingItem, setEditingItem] = useState<StoreItemRecord | null>(null);
  const [fItemCode, setFItemCode] = useState('');
  const [fItemName, setFItemName] = useState('');
  const [fItemCat, setFItemCat] = useState<StoreItemCategory>('Stationery');
  const [fUnit, setFUnit] = useState('Ream');
  const [fOpening, setFOpening] = useState('0');
  const [fStockIn, setFStockIn] = useState('0');
  const [fStockOut, setFStockOut] = useState('0');
  const [fUnitPrice, setFUnitPrice] = useState('0');
  const [fReorder, setFReorder] = useState('5');
  const [fQuota, setFQuota] = useState('0');
  const [fValMethod, setFValMethod] = useState<StoreValuationMethod>('FIFO');

  // Stock-In GRN Modal
  const [grnItem, setGrnItem] = useState<StoreItemRecord | null>(null);
  const [grnQty, setGrnQty] = useState('10');
  const [grnPrice, setGrnPrice] = useState('');
  const [grnRef, setGrnRef] = useState('');

  // Vote Modal
  const [showVoteModal, setShowVoteModal] = useState(false);
  const [editingVote, setEditingVote] = useState<StoreVoteRecord | null>(null);
  const [fVoteCode, setFVoteCode] = useState('');
  const [fVoteDesc, setFVoteDesc] = useState('');
  const [fVoteSection, setFVoteSection] = useState(DS_BRANCH_AND_SOCIAL_OPTIONS[0].divisionName);
  const [fVoteAlloc, setFVoteAlloc] = useState('100000');
  const [fVoteLock, setFVoteLock] = useState<VoteLockMode>('hard');

  // Requisition Modal
  const [showReqModal, setShowReqModal] = useState(false);
  const [rItemId, setRItemId] = useState('');
  const [rVoteId, setRVoteId] = useState('');
  const [rQty, setRQty] = useState('1');
  const [rSection, setRSection] = useState(
    identity.staffProfile?.staffDivision || DS_BRANCH_AND_SOCIAL_OPTIONS[0].divisionName
  );
  const [rReason, setRReason] = useState('');
  const [rException, setRException] = useState('');
  const [rOverrideFlag, setROverrideFlag] = useState(false);

  // Action Modals (Issue SIV, OTP Receive, Printable SIV, Approval Note, Delete Confirm)
  const [issueTarget, setIssueTarget] = useState<StoreRequisitionRecord | null>(null);
  const [issueQtyInput, setIssueQtyInput] = useState('1');
  const [issueRemarks, setIssueRemarks] = useState('');

  const [receiveTarget, setReceiveTarget] = useState<StoreRequisitionRecord | null>(null);
  const [otpInput, setOtpInput] = useState('');
  const [receiverName, setReceiverName] = useState(currentOfficerName);

  const [voucherTarget, setVoucherTarget] = useState<StoreRequisitionRecord | null>(null);
  const [trailTarget, setTrailTarget] = useState<StoreRequisitionRecord | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<
    { type: 'item'; item: StoreItemRecord } | { type: 'vote'; vote: StoreVoteRecord } | null
  >(null);

  // Import Excel / PDF Modal
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importPreview, setImportPreview] = useState<ParsedImportItem[] | null>(null);
  const [importSourceName, setImportSourceName] = useState('');

  // Derived KPIs & Analytics
  const stats = useMemo(() => {
    const lowStock = items.filter((i) => i.currentBalance <= i.reorderLevel);
    const totalStockValue = items.reduce((sum, i) => sum + (Number(i.totalValue) || 0), 0);
    const totalAllocation = votes.reduce((sum, v) => sum + (Number(v.totalAllocation) || 0), 0);
    const totalSpent = votes.reduce((sum, v) => sum + (Number(v.totalSpent) || 0), 0);
    const totalBalance = votes.reduce((sum, v) => sum + (Number(v.balance) || 0), 0);
    const pendingReqs = requisitions.filter((r) =>
      ['pending_section_head', 'pending_accountant', 'pending_ds', 'approved'].includes(r.status)
    );
    const issuedCount = requisitions.filter((r) => r.status === 'issued' || r.status === 'received').length;
    return {
      totalItems: items.length,
      lowStockCount: lowStock.length,
      lowStockItems: lowStock,
      totalStockValue,
      totalAllocation,
      totalSpent,
      totalBalance,
      pendingReqsCount: pendingReqs.length,
      issuedCount,
    };
  }, [items, votes, requisitions]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((i) => {
      if (catFilter !== 'ALL' && i.category !== catFilter) return false;
      if (!q) return true;
      return (
        i.itemCode.toLowerCase().includes(q) ||
        i.itemName.toLowerCase().includes(q) ||
        i.category.toLowerCase().includes(q)
      );
    });
  }, [items, search, catFilter]);

  const selectedReqItem = useMemo(() => items.find((i) => i.id === rItemId) || null, [items, rItemId]);
  const selectedReqVote = useMemo(() => votes.find((v) => v.id === rVoteId) || null, [votes, rVoteId]);

  // Average monthly burn rate for selected item (based on issued/received reqs)
  const selectedItemBurnRate = useMemo(() => {
    if (!selectedReqItem) return 0;
    const issuedSum = requisitions
      .filter((r) => r.itemId === selectedReqItem.id && (r.status === 'issued' || r.status === 'received'))
      .reduce((acc, r) => acc + (Number(r.issuedQty) || 0), 0);
    return Math.round((issuedSum / 3) * 10) / 10;
  }, [selectedReqItem, requisitions]);

  const reqEstTotal = useMemo(() => {
    if (!selectedReqItem) return 0;
    return (Number(rQty) || 0) * (Number(selectedReqItem.unitPrice) || 0);
  }, [selectedReqItem, rQty]);

  const reqOverQuota = Boolean(
    selectedReqItem &&
      selectedReqItem.monthlyQuota > 0 &&
      (Number(rQty) || 0) > selectedReqItem.monthlyQuota
  );
  const reqExceedsVote = Boolean(selectedReqVote && reqEstTotal > selectedReqVote.balance);
  const reqBlockedByHardLock = Boolean(
    reqExceedsVote && selectedReqVote?.lockMode === 'hard' && !rOverrideFlag
  );

  // Reports aggregates
  const sectionUsageSummary = useMemo(() => {
    const map = new Map<string, { section: string; qty: number; totalLkr: number; vouchers: number }>();
    for (const r of requisitions) {
      if (r.status !== 'issued' && r.status !== 'received') continue;
      const key = r.section || 'Unspecified';
      const cur = map.get(key) || { section: key, qty: 0, totalLkr: 0, vouchers: 0 };
      cur.qty += Number(r.issuedQty) || 0;
      cur.totalLkr += Number(r.actualTotal) || 0;
      cur.vouchers += 1;
      map.set(key, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.totalLkr - a.totalLkr);
  }, [requisitions]);

  // Handlers
  const openCreateItem = () => {
    setEditingItem(null);
    setFItemCode(`ST-${String(items.length + 1).padStart(3, '0')}`);
    setFItemName('');
    setFItemCat('Stationery');
    setFUnit('Ream');
    setFOpening('0');
    setFStockIn('0');
    setFStockOut('0');
    setFUnitPrice('0');
    setFReorder('5');
    setFQuota('0');
    setFValMethod('FIFO');
    setShowItemModal(true);
  };

  const openEditItem = (item: StoreItemRecord) => {
    setEditingItem(item);
    setFItemCode(item.itemCode);
    setFItemName(item.itemName);
    setFItemCat(item.category);
    setFUnit(item.unit);
    setFOpening(String(item.openingStock));
    setFStockIn(String(item.stockIn));
    setFStockOut(String(item.stockOut));
    setFUnitPrice(String(item.unitPrice));
    setFReorder(String(item.reorderLevel));
    setFQuota(String(item.monthlyQuota || 0));
    setFValMethod(item.valuationMethod || 'FIFO');
    setShowItemModal(true);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fItemCode.trim() || !fItemName.trim()) return;
    setBusy(true);
    setToast(null);
    try {
      await saveStoreItem(
        {
          id: editingItem?.id,
          officeId: identity.officeId,
          districtId: identity.districtId,
          itemCode: fItemCode,
          itemName: fItemName,
          category: fItemCat,
          unit: fUnit,
          openingStock: Number(fOpening) || 0,
          stockIn: Number(fStockIn) || 0,
          stockOut: Number(fStockOut) || 0,
          unitPrice: Number(fUnitPrice) || 0,
          reorderLevel: Number(fReorder) || 0,
          monthlyQuota: Number(fQuota) || 0,
          valuationMethod: fValMethod,
        },
        actor
      );
      setShowItemModal(false);
      setToast({
        type: 'ok',
        text: t(lang, 'භාණ්ඩය ගබඩා ලේඛනයේ සුරකින ලදී.', 'Item saved to Stock Register.', 'பொருள் சேமிக்கப்பட்டது.'),
      });
      await reload();
    } catch (err) {
      setToast({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save item.' });
    } finally {
      setBusy(false);
    }
  };

  const handleRecordGrn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!grnItem) return;
    setBusy(true);
    setToast(null);
    try {
      await recordStoreStockIn(
        grnItem,
        Number(grnQty) || 0,
        Number(grnPrice) || grnItem.unitPrice,
        grnRef.trim(),
        actor
      );
      setGrnItem(null);
      setGrnRef('');
      setToast({
        type: 'ok',
        text: t(lang, 'GRN තොග ලැබීම යාවත්කාලීන කරන ලදී.', 'GRN stock-in recorded.', 'GRN இருப்பு சேர்க்கப்பட்டது.'),
      });
      await reload();
    } catch (err) {
      setToast({ type: 'err', text: err instanceof Error ? err.message : 'GRN failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setToast(null);
    try {
      const lower = file.name.toLowerCase();
      let parsed: ParsedImportItem[] = [];
      if (lower.endsWith('.pdf')) {
        const { lines } = await extractPdfTextLines(file, 10);
        parsed = parsePdfStoreItems(lines);
      } else {
        const wb = await parseUploadedExcelFile(file);
        parsed = wb.rows
          .map((row, idx) => mapSpreadsheetRowToStoreItem(wb.headers, row, idx))
          .filter((x): x is ParsedImportItem => Boolean(x));
      }

      if (parsed.length === 0) {
        setToast({
          type: 'err',
          text: t(
            lang,
            'ගොනුවෙන් භාණ්ඩ පේළි හඳුනාගත නොහැකි විය. Item Code / Item Name තීරු සහිත Excel (.xlsx/.csv) හෝ පැහැදිලි PDF එකක් යොදන්න.',
            'No item rows detected. Please upload an Excel (.xlsx/.csv) with Item Code & Item Name columns, or a text-based PDF.',
            'பொருள் வரிசைகளைக் கண்டறிய முடியவில்லை.'
          ),
        });
      } else {
        setImportSourceName(file.name);
        setImportPreview(parsed);
      }
    } catch (err) {
      setToast({ type: 'err', text: err instanceof Error ? err.message : 'Failed to parse file.' });
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!importPreview || importPreview.length === 0) return;
    setBusy(true);
    try {
      const count = await batchImportStoreItems(
        importPreview,
        identity.officeId,
        identity.districtId,
        importSourceName,
        actor
      );
      setImportPreview(null);
      setToast({
        type: 'ok',
        text: t(
          lang,
          `${importSourceName} වෙතින් භාණ්ඩ ${count}ක් ගබඩා ලේඛනයට එක් කරන ලදී.`,
          `Imported ${count} items from ${importSourceName}.`,
          `${count} பொருட்கள் இறக்குமதி செய்யப்பட்டன.`
        ),
      });
      await reload();
    } catch (err) {
      setToast({ type: 'err', text: err instanceof Error ? err.message : 'Import failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveVote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fVoteCode.trim() || !fVoteDesc.trim()) return;
    setBusy(true);
    try {
      await saveStoreVote(
        {
          id: editingVote?.id,
          officeId: identity.officeId,
          districtId: identity.districtId,
          fiscalYear: String(new Date().getFullYear()),
          voteCode: fVoteCode,
          description: fVoteDesc,
          sectionOrOfficer: fVoteSection,
          totalAllocation: Number(fVoteAlloc) || 0,
          committedAmount: editingVote?.committedAmount || 0,
          totalSpent: editingVote?.totalSpent || 0,
          lockMode: fVoteLock,
        },
        actor
      );
      setShowVoteModal(false);
      setToast({
        type: 'ok',
        text: t(lang, 'වැය ශීර්ෂය සුරකින ලදී.', 'Vote / Budget code saved.', 'வாக்குக் குறியீடு சேமிக்கப்பட்டது.'),
      });
      await reload();
    } catch (err) {
      setToast({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save vote.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitReq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReqItem || !selectedReqVote) return;
    const qty = Number(rQty) || 0;
    if (qty <= 0) return;
    if (reqOverQuota && !rException.trim()) {
      setToast({
        type: 'err',
        text: t(
          lang,
          'මාසික කෝටාව ඉක්මවන බැවින් විශේෂ හේතුව (Exception Reason) අනිවාර්යයි.',
          'Exception Reason is required when exceeding the monthly quota.',
          'ஒதுக்கீட்டை மீறுவதால் சிறப்புக் காரணம் அவசியம்.'
        ),
      });
      return;
    }
    if (reqBlockedByHardLock) {
      setToast({
        type: 'err',
        text: t(
          lang,
          'වැය ශීර්ෂයේ ප්‍රතිපාදන සීමාව ඉක්මවා ඇත (Hard Lock). ඉදිරියට යාමට ගණකාධිකාරි/ප්‍රා.ලේ විශේෂ අවසරය සලකුණු කරන්න.',
          'Vote balance exceeded (Hard Lock). Check executive override request to route to DS/Accountant.',
          'நிதி ஒதுக்கீடு போதாது (Hard Lock).'
        ),
      });
      return;
    }

    setBusy(true);
    try {
      await createStoreRequisition({
        officeId: identity.officeId,
        districtId: identity.districtId,
        item: selectedReqItem,
        vote: selectedReqVote,
        requestedQty: qty,
        section: rSection,
        designation: currentRoleLabel,
        reason: rReason,
        exceptionReason: rException,
        overQuota: reqOverQuota,
        exceedsVoteBalance: reqExceedsVote,
        actor,
      });
      setShowReqModal(false);
      setRReason('');
      setRException('');
      setROverrideFlag(false);
      setToast({
        type: 'ok',
        text: t(
          lang,
          'ඩිජිටල් භාණ්ඩ ඉල්ලීම ඉදිරිපත් කර වැය ශීර්ෂයේ ප්‍රතිපාදන වෙන් කරන ලදී.',
          'e-Requisition submitted and Vote allocation committed.',
          'கோரிக்கை சமர்ப்பிக்கப்பட்டது.'
        ),
      });
      await reload();
    } catch (err) {
      setToast({ type: 'err', text: err instanceof Error ? err.message : 'Requisition failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleApproveReject = async (req: StoreRequisitionRecord, decision: 'approve' | 'reject') => {
    setBusy(true);
    try {
      const next = await advanceStoreRequisitionApproval({
        req,
        decision,
        note: decision === 'approve' ? 'Approved via digital FR matrix' : 'Rejected during review',
        actor,
      });
      setToast({
        type: 'ok',
        text: `${req.reqNo} → ${REQ_STATUS_META[next][lang]}`,
      });
      await reload();
    } catch (err) {
      setToast({ type: 'err', text: err instanceof Error ? err.message : 'Action failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleIssueConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issueTarget) return;
    setBusy(true);
    try {
      const res = await issueStoreRequisition({
        req: issueTarget,
        issuedQty: Number(issueQtyInput) || 0,
        remarks: issueRemarks,
        actor,
      });
      setIssueTarget(null);
      setToast({
        type: 'ok',
        text: t(
          lang,
          `${res.sivNo} නිකුත් කළා! Stock & Vote Ledger ස්වයංක්‍රීයව යාවත්කාලීන විය. Receiver OTP: ${res.otp}`,
          `${res.sivNo} issued! Stock & Vote Ledger auto-posted. Receiver OTP: ${res.otp}`,
          `${res.sivNo} வழங்கப்பட்டது! OTP: ${res.otp}`
        ),
      });
      await reload();
    } catch (err) {
      setToast({ type: 'err', text: err instanceof Error ? err.message : 'Issuance failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleOtpConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receiveTarget) return;
    setBusy(true);
    try {
      await confirmStoreReceiptWithOtp({
        req: receiveTarget,
        otpInput,
        receiverName,
        actor,
      });
      setReceiveTarget(null);
      setOtpInput('');
      setToast({
        type: 'ok',
        text: t(
          lang,
          'OTP තහවුරු කර භාණ්ඩ භාරගැනීම සටහන් කරන ලදී.',
          'OTP verified and goods receipt digitally signed.',
          'OTP சரிபார்க்கப்பட்டு பெறப்பட்டது.'
        ),
      });
      await reload();
    } catch (err) {
      setToast({ type: 'err', text: err instanceof Error ? err.message : 'OTP verification failed.' });
    } finally {
      setBusy(false);
    }
  };

  const canApproveStage = (status: StoreRequisitionStatus) => {
    if (status === 'pending_section_head') return isSectionHead;
    if (status === 'pending_accountant') return isAccountantOrAo;
    if (status === 'pending_ds') return isExecutive;
    return false;
  };

  // Export helpers
  const exportItemMaster = (format: 'xlsx' | 'doc') => {
    const headers = [
      'Item Code',
      'Item Name',
      'Category',
      'Unit',
      'Opening Stock',
      'Stock In',
      'Stock Out',
      'Current Balance',
      'Unit Price (Rs.)',
      'Total Value (Rs.)',
      'Reorder Level',
      'Monthly Quota',
      'Valuation Method',
    ];
    const rows = items.map((i) => [
      i.itemCode,
      i.itemName,
      i.category,
      i.unit,
      i.openingStock,
      i.stockIn,
      i.stockOut,
      i.currentBalance,
      fmtLkr(i.unitPrice),
      fmtLkr(i.totalValue),
      i.reorderLevel,
      i.monthlyQuota || 0,
      i.valuationMethod,
    ]);
    if (format === 'xlsx') {
      exportRowsToExcelXlsx({
        filename: `STORES_ITEM_MASTER_${officeConfig.officeCode}.xlsx`,
        sheetName: 'Item Master',
        headers,
        rows,
      });
    } else {
      exportRowsToWordDoc({
        filename: `STORES_ITEM_MASTER_${officeConfig.officeCode}.doc`,
        officeTitle: `${officeConfig.officeNameSi} — Stores Item Master`,
        sectionTitle: 'භාණ්ඩ ලැයිස්තුව (Item Master / Stock Register)',
        subtitle: `Items: ${items.length} | Total Value: Rs. ${fmtLkr(stats.totalStockValue)}`,
        headers,
        rows,
      });
    }
  };

  const exportVoteSheet = (format: 'xlsx' | 'doc') => {
    const headers = [
      'Vote Code',
      'Description',
      'Section / Officer',
      'Total Allocation (Rs.)',
      'Committed (Rs.)',
      'Total Spent (Rs.)',
      'Balance (Rs.)',
      'Lock Mode',
    ];
    const rows = votes.map((v) => [
      v.voteCode,
      v.description,
      v.sectionOrOfficer,
      fmtLkr(v.totalAllocation),
      fmtLkr(v.committedAmount),
      fmtLkr(v.totalSpent),
      fmtLkr(v.balance),
      v.lockMode.toUpperCase(),
    ]);
    if (format === 'xlsx') {
      exportRowsToExcelXlsx({
        filename: `STORES_VOTE_CONTROL_${officeConfig.officeCode}.xlsx`,
        sheetName: 'Vote Ledger',
        headers,
        rows,
      });
    } else {
      exportRowsToWordDoc({
        filename: `STORES_VOTE_CONTROL_${officeConfig.officeCode}.doc`,
        officeTitle: `${officeConfig.officeNameSi} — Vote / Budget Control`,
        sectionTitle: 'වැය ශීර්ෂ පාලන ලේඛනය (Vote / Budget Control Sheet)',
        subtitle: `Allocated: Rs. ${fmtLkr(stats.totalAllocation)} | Balance: Rs. ${fmtLkr(stats.totalBalance)}`,
        headers,
        rows,
      });
    }
  };

  const exportRequisitionLog = (format: 'xlsx' | 'doc') => {
    const headers = [
      'Req ID',
      'SIV No',
      'Date',
      'Officer Name',
      'Designation / Section',
      'Vote Code',
      'Item Code',
      'Item Name',
      'Requested Qty',
      'Issued Qty',
      'Unit Price (Rs.)',
      'Total Cost (Rs.)',
      'Approval Status',
      'Approved By',
      'Issued By',
      'Received By',
      'Remarks',
    ];
    const rows = requisitions.map((r) => [
      r.reqNo,
      r.sivNo || '—',
      r.date,
      r.requesterName,
      `${r.designation} / ${r.section}`,
      r.voteCode,
      r.itemCode,
      r.itemName,
      r.requestedQty,
      r.issuedQty,
      fmtLkr(r.unitPrice),
      fmtLkr(r.actualTotal || r.estimatedTotal),
      REQ_STATUS_META[r.status]?.en || r.status,
      r.approvedByName || '—',
      r.issuedByName || '—',
      r.receivedByName || '—',
      r.exceptionReason || r.remarks || r.reason || '',
    ]);
    if (format === 'xlsx') {
      exportRowsToExcelXlsx({
        filename: `STORES_REQUISITION_SIV_LOG_${officeConfig.officeCode}.xlsx`,
        sheetName: 'Requisition & SIV',
        headers,
        rows,
      });
    } else {
      exportRowsToWordDoc({
        filename: `STORES_REQUISITION_SIV_LOG_${officeConfig.officeCode}.doc`,
        officeTitle: `${officeConfig.officeNameSi} — Requisition & SIV Log`,
        sectionTitle: 'භාණ්ඩ ඉල්ලීම්, අනුමැතිය හා නිකුත් කිරීමේ ලේඛනය',
        subtitle: `Records: ${requisitions.length}`,
        headers,
        rows,
      });
    }
  };

  const navButtons: Array<{
    key: StoresSubTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    activeCls: string;
    idleCls: string;
  }> = [
    {
      key: 'overview',
      label: t(lang, 'ගබඩා පුවරුව', 'Overview', 'முகப்பு'),
      icon: LayoutGrid,
      activeCls: 'bg-gradient-to-br from-indigo-500 to-blue-600 text-white shadow-md shadow-indigo-500/30',
      idleCls: 'bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-200 dark:border-indigo-800',
    },
    {
      key: 'items',
      label: t(lang, 'භාණ්ඩ ලැයිස්තුව', 'Item Master', 'பொருள் பட்டியல்'),
      icon: PackageCheck,
      activeCls: 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-md shadow-emerald-500/30',
      idleCls: 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800',
    },
    {
      key: 'votes',
      label: t(lang, 'වැය ශීර්ෂ පාලනය', 'Vote Ledger', 'வாக்கு கட்டுப்பாடு'),
      icon: Landmark,
      activeCls: 'bg-gradient-to-br from-violet-500 to-purple-600 text-white shadow-md shadow-violet-500/30',
      idleCls: 'bg-violet-50 text-violet-700 border border-violet-200 dark:bg-violet-950/60 dark:text-violet-200 dark:border-violet-800',
    },
    {
      key: 'requisitions',
      label: t(lang, 'ඉල්ලීම් සහ SIV', 'Requisitions & SIV', 'கோரிக்கை & SIV'),
      icon: ClipboardList,
      activeCls: 'bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-md shadow-amber-500/30',
      idleCls: 'bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800',
    },
    {
      key: 'reports',
      label: t(lang, 'වාර්තා සහ විගණනය', 'Reports & Audit', 'அறிக்கை & தணிக்கை'),
      icon: BarChart3,
      activeCls: 'bg-gradient-to-br from-rose-500 to-pink-600 text-white shadow-md shadow-rose-500/30',
      idleCls: 'bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-800',
    },
  ];

  return (
    <div className="space-y-5">
      {/* Hidden Excel / PDF Upload input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls,.csv,.pdf"
        className="hidden"
        onChange={handleUploadFile}
      />

      {/* Colorful Stores Sub-Navigation */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          {navButtons.map((btn) => {
            const Icon = btn.icon;
            const active = subTab === btn.key;
            return (
              <button
                key={btn.key}
                type="button"
                onClick={() => setSubTab(btn.key)}
                className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                  active ? btn.activeCls : `${btn.idleCls} hover:brightness-95`
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{btn.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shadow-sm cursor-pointer disabled:opacity-60"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{t(lang, 'PDF / Excel උඩුගත කරන්න', 'Upload PDF / Excel', 'PDF / Excel பதிவேற்று')}</span>
          </button>
          <button
            type="button"
            onClick={() => void reload()}
            className="p-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            title={t(lang, 'යාවත්කාලීන කරන්න', 'Refresh', 'புதுப்பி')}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {toast && (
        <div
          className={`no-print rounded-xl px-4 py-2.5 text-xs font-bold flex items-center justify-between gap-2 border ${
            toast.type === 'ok'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-900 dark:bg-emerald-950/60 dark:border-emerald-700 dark:text-emerald-100'
              : 'bg-rose-50 border-rose-300 text-rose-900 dark:bg-rose-950/60 dark:border-rose-700 dark:text-rose-100'
          }`}
        >
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* OVERVIEW */}
      {subTab === 'overview' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
            <button
              type="button"
              onClick={() => setSubTab('items')}
              className="rounded-2xl p-4 bg-gradient-to-br from-emerald-500 to-teal-600 text-white text-left shadow-sm hover:brightness-105 cursor-pointer"
            >
              <p className="text-[11px] font-bold opacity-90">{t(lang, 'භාණ්ඩ වර්ග', 'Active Items', 'பொருட்கள்')}</p>
              <p className="text-2xl font-extrabold font-mono mt-1">{stats.totalItems}</p>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('items')}
              className="rounded-2xl p-4 bg-gradient-to-br from-rose-500 to-orange-600 text-white text-left shadow-sm hover:brightness-105 cursor-pointer"
            >
              <p className="text-[11px] font-bold opacity-90">{t(lang, 'අවම තොග ඇඟවීම්', 'Low Stock Alerts', 'குறைந்த இருப்பு')}</p>
              <p className="text-2xl font-extrabold font-mono mt-1">{stats.lowStockCount}</p>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('requisitions')}
              className="rounded-2xl p-4 bg-gradient-to-br from-amber-500 to-yellow-600 text-white text-left shadow-sm hover:brightness-105 cursor-pointer"
            >
              <p className="text-[11px] font-bold opacity-90">{t(lang, 'පොරොත්තු ඉල්ලීම්', 'Pending Reqs', 'நிலுவை')}</p>
              <p className="text-2xl font-extrabold font-mono mt-1">{stats.pendingReqsCount}</p>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('requisitions')}
              className="rounded-2xl p-4 bg-gradient-to-br from-sky-500 to-blue-600 text-white text-left shadow-sm hover:brightness-105 cursor-pointer"
            >
              <p className="text-[11px] font-bold opacity-90">{t(lang, 'නිකුත් කළ SIV', 'SIVs Issued', 'வழங்கப்பட்ட SIV')}</p>
              <p className="text-2xl font-extrabold font-mono mt-1">{stats.issuedCount}</p>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('items')}
              className="rounded-2xl p-4 bg-gradient-to-br from-indigo-500 to-purple-600 text-white text-left shadow-sm hover:brightness-105 cursor-pointer"
            >
              <p className="text-[11px] font-bold opacity-90">{t(lang, 'මුළු තොග වටිනාකම', 'Stock Value (Rs.)', 'இருப்பு மதிப்பு')}</p>
              <p className="text-lg font-extrabold font-mono mt-1 truncate">{fmtLkr(stats.totalStockValue)}</p>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('votes')}
              className="rounded-2xl p-4 bg-gradient-to-br from-fuchsia-500 to-violet-600 text-white text-left shadow-sm hover:brightness-105 cursor-pointer"
            >
              <p className="text-[11px] font-bold opacity-90">{t(lang, 'වැය ශීර්ෂ ශේෂය', 'Vote Balance (Rs.)', 'நிதி மீதி')}</p>
              <p className="text-lg font-extrabold font-mono mt-1 truncate">{fmtLkr(stats.totalBalance)}</p>
            </button>
          </div>

          {/* 5-step Digital Stores Workflow Strip */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>
                {t(
                  lang,
                  'ශ්‍රී ලංකා රාජ්‍ය මූල්‍ය රෙගුලාසි (FR) අනුකූල ඩිජිටල් ගබඩා ක්‍රියාවලිය',
                  'Sri Lanka FR-Aligned 5-Step Digital Stores Workflow',
                  'இலங்கை FR டிஜிட்டல் களஞ்சிய செயல்முறை'
                )}
              </span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
              {[
                {
                  step: '01',
                  title: t(lang, 'ඉල්ලීම (e-Requisition)', 'Digital Requisition', 'டிஜிட்டல் கோரிக்கை'),
                  desc: t(lang, 'තොගය, Burn rate & කෝටා පරීක්ෂාව', 'Live stock, burn rate & quota check', 'இருப்பு & ஒதுக்கீடு சரிபார்ப்பு'),
                  color: 'border-blue-300 bg-blue-50/70 dark:bg-blue-950/30 dark:border-blue-800',
                },
                {
                  step: '02',
                  title: t(lang, 'වැය ශීර්ෂ සත්‍යාපනය', 'Vote & Budget Check', 'வாக்கு சரிபார்ப்பு'),
                  desc: t(lang, 'Soft/Hard Lock & Commitment', 'Soft/Hard Lock & encumbrance', 'Soft/Hard Lock கட்டுப்பாடு'),
                  color: 'border-violet-300 bg-violet-50/70 dark:bg-violet-950/30 dark:border-violet-800',
                },
                {
                  step: '03',
                  title: t(lang, 'ද්විත්ව සීමා අනුමැතිය', 'Multi-Level Approval', 'பல-நிலை அனுமதி'),
                  desc: `L1 ≤${APPROVAL_THRESHOLD_L1_MAX_LKR} | L2 ≤${APPROVAL_THRESHOLD_L2_MAX_LKR} | L3 DS`,
                  color: 'border-amber-300 bg-amber-50/70 dark:bg-amber-950/30 dark:border-amber-800',
                },
                {
                  step: '04',
                  title: t(lang, 'SIV + QR නිකුත් කිරීම', 'SIV, QR & OTP Issue', 'SIV & OTP வழங்கல்'),
                  desc: t(lang, 'Storekeeper නිකුතුව & OTP sign-off', 'Numbered SIV & receiver OTP', 'SIV & OTP கையொப்பம்'),
                  color: 'border-sky-300 bg-sky-50/70 dark:bg-sky-950/30 dark:border-sky-800',
                },
                {
                  step: '05',
                  title: t(lang, 'ස්වයංක්‍රීය ලෙජර්', 'Auto-Posting', 'தானியங்கி பதிவு'),
                  desc: t(lang, 'Bin Card & Vote Spent update', 'Stock & Vote balance auto-update', 'இருப்பு & செலவு தானியங்கி'),
                  color: 'border-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 dark:border-emerald-800',
                },
              ].map((s) => (
                <div key={s.step} className={`rounded-xl border p-3 ${s.color}`}>
                  <span className="font-mono text-[10px] font-extrabold opacity-70">STEP {s.step}</span>
                  <p className="font-extrabold text-slate-900 dark:text-white mt-0.5">{s.title}</p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1">{s.desc}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Low Stock Alerts */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-3">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" />
                <span>{t(lang, 'නැවත ඇණවුම් කළ යුතු භාණ්ඩ (Reorder Alerts)', 'Low Stock Reorder Alerts', 'குறைந்த இருப்பு எச்சரிக்கை')}</span>
              </h4>
              {stats.lowStockItems.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">
                  {t(lang, 'සියලුම භාණ්ඩ ප්‍රමාණවත් තොගයේ ඇත.', 'All items are above reorder level.', 'அனைத்துப் பொருட்களும் போதுமான அளவில் உள்ளன.')}
                </p>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {stats.lowStockItems.map((i) => (
                    <div
                      key={i.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 dark:text-white truncate">
                          {i.itemCode} — {i.itemName}
                        </p>
                        <p className="text-[11px] text-rose-700 dark:text-rose-300">
                          {t(lang, 'ශේෂය', 'Balance', 'மீதி')}: {i.currentBalance} {UNIT_LABEL[i.unit]?.[lang] || i.unit} ({t(lang, 'නැවත ඇණවුම් සීමාව', 'Reorder', 'மறுஆர்டர்')} ≤ {i.reorderLevel})
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setGrnItem(i);
                          setGrnPrice(String(i.unitPrice));
                          setGrnQty('10');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold cursor-pointer shrink-0"
                      >
                        + GRN
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Quick Actions */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-3">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                {t(lang, 'ඉක්මන් ක්‍රියාමාර්ග', 'Quick Actions', 'விரைவுச் செயல்கள்')}
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    if (items.length > 0 && !rItemId) setRItemId(items[0].id);
                    if (votes.length > 0 && !rVoteId) setRVoteId(votes[0].id);
                    setShowReqModal(true);
                  }}
                  className="p-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 text-white text-xs font-extrabold flex items-center gap-2 cursor-pointer"
                >
                  <ClipboardList className="w-4 h-4" />
                  <span>{t(lang, 'නව භාණ්ඩ ඉල්ලීමක් (e-Req)', 'New e-Requisition', 'புதிய கோரிக்கை')}</span>
                </button>
                <button
                  type="button"
                  onClick={openCreateItem}
                  className="p-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-xs font-extrabold flex items-center gap-2 cursor-pointer"
                >
                  <PackagePlus className="w-4 h-4" />
                  <span>{t(lang, 'භාණ්ඩයක් එක් කරන්න', 'Add Stock Item', 'பொருள் சேர்')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingVote(null);
                    setFVoteCode('');
                    setFVoteDesc('');
                    setFVoteAlloc('100000');
                    setFVoteLock('hard');
                    setShowVoteModal(true);
                  }}
                  className="p-3 rounded-xl bg-gradient-to-r from-violet-500 to-purple-600 text-white text-xs font-extrabold flex items-center gap-2 cursor-pointer"
                >
                  <Landmark className="w-4 h-4" />
                  <span>{t(lang, 'වැය ශීර්ෂයක් එක් කරන්න', 'Add Vote Code', 'வாக்குக் குறியீடு சேர்')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="p-3 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 text-white text-xs font-extrabold flex items-center gap-2 cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>{t(lang, 'Item Master PDF/Excel', 'Import PDF / Excel', 'PDF / Excel இறக்குமதி')}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ITEM MASTER / STOCK REGISTER */}
      {subTab === 'items' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              {t(lang, 'භාණ්ඩ ලැයිස්තුව (Item Master / Stock Register)', 'Item Master / Stock Register', 'பொருள் பட்டியல் / இருப்புப் பதிவேடு')}
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t(lang, 'සොයන්න...', 'Search...', 'தேடு...')}
                  className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                />
              </div>
              <select
                value={catFilter}
                onChange={(e) => setCatFilter(e.target.value as 'ALL' | StoreItemCategory)}
                className="px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-semibold"
              >
                <option value="ALL">{t(lang, 'සියලු වර්ග (All Categories)', 'All Categories', 'அனைத்து வகைகளும்')}</option>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{CATEGORY_LABEL[c][lang]}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => exportItemMaster('xlsx')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-700 text-xs font-bold cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Excel</span>
              </button>
              <button
                type="button"
                onClick={() => exportItemMaster('doc')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-blue-300 bg-blue-50 text-blue-800 dark:bg-blue-950/50 dark:text-blue-200 dark:border-blue-700 text-xs font-bold cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Word</span>
              </button>
              <SaveToMyDriveButton
                logicalKey={`stores_item_master_${officeConfig.officeCode}`}
                title="Stores Item Master / Stock Register"
                category="reports"
                lang={lang}
                compact
                getFile={() => ({
                  blob: buildRowsWordDocBlob(
                    'Stores Item Master / Stock Register',
                    `${officeConfig.officeNameSi} | Items: ${items.length} | Total Rs.${fmtLkr(stats.totalStockValue)}`,
                    ['Code', 'Name', 'Category', 'Unit', 'Opening', 'In', 'Out', 'Balance', 'Unit Price', 'Total Value', 'Reorder', 'Valuation'],
                    items.map((i) => [
                      i.itemCode, i.itemName, i.category, i.unit, i.openingStock, i.stockIn, i.stockOut,
                      i.currentBalance, fmtLkr(i.unitPrice), fmtLkr(i.totalValue), i.reorderLevel, i.valuationMethod,
                    ]),
                    'landscape'
                  ),
                  fileName: `Stores_Item_Master_${officeConfig.officeCode}.doc`,
                  mimeType: 'application/msword',
                })}
              />
              <button
                type="button"
                onClick={openCreateItem}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t(lang, 'නව භාණ්ඩය', 'New Item', 'புதிய பொருள்')}</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
            <table className="w-full text-xs border-collapse min-w-[1040px]">
              <thead className="bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100">
                <tr>
                  <th className="p-2.5 text-left border-b border-slate-200 dark:border-slate-700">{t(lang, 'භාණ්ඩ කේතය', 'Item Code', 'பொருள் குறியீடு')}</th>
                  <th className="p-2.5 text-left border-b border-slate-200 dark:border-slate-700">{t(lang, 'භාණ්ඩයේ නම', 'Item Name', 'பொருள் பெயர்')}</th>
                  <th className="p-2.5 text-left border-b border-slate-200 dark:border-slate-700">{t(lang, 'වර්ගය', 'Category', 'வகை')}</th>
                  <th className="p-2.5 text-center border-b border-slate-200 dark:border-slate-700">{t(lang, 'ඒකකය', 'Unit', 'அலகு')}</th>
                  <th className="p-2.5 text-right border-b border-slate-200 dark:border-slate-700">{t(lang, 'ආරම්භක තොගය', 'Opening', 'ஆரம்ப இருப்பு')}</th>
                  <th className="p-2.5 text-right border-b border-slate-200 dark:border-slate-700">{t(lang, 'ලැබුණු (GRN)', 'Stock In', 'பெறப்பட்டது')}</th>
                  <th className="p-2.5 text-right border-b border-slate-200 dark:border-slate-700">{t(lang, 'නිකුත් කළ', 'Stock Out', 'வழங்கப்பட்டது')}</th>
                  <th className="p-2.5 text-right border-b border-slate-200 dark:border-slate-700">{t(lang, 'ශේෂය', 'Balance', 'மீதி')}</th>
                  <th className="p-2.5 text-right border-b border-slate-200 dark:border-slate-700">{t(lang, 'ඒකක මිල', 'Unit Price', 'அலகு விலை')}</th>
                  <th className="p-2.5 text-right border-b border-slate-200 dark:border-slate-700">{t(lang, 'මුළු වටිනාකම', 'Total Value', 'மொத்த மதிப்பு')}</th>
                  <th className="p-2.5 text-center border-b border-slate-200 dark:border-slate-700">{t(lang, 'නැවත ඇණවුම් / කෝටාව', 'Reorder / Quota', 'மறுஆர்டர் / ஒதுக்கீடு')}</th>
                  <th className="p-2.5 text-center border-b border-slate-200 dark:border-slate-700">{t(lang, 'ක්‍රියා', 'Actions', 'செயல்கள்')}</th>
                </tr>
              </thead>
              <tbody>
                {filteredItems.length === 0 ? (
                  <tr>
                    <td colSpan={12} className="p-8 text-center text-slate-500">
                      {t(lang, 'තවම භාණ්ඩ ඇතුළත් කර නොමැත. "නව භාණ්ඩය" හෝ "PDF / Excel උඩුගත කරන්න" භාවිත කරන්න.', 'No store items yet. Click "New Item" or "Upload PDF / Excel".', 'பொருட்கள் எதுவும் இல்லை. "புதிய பொருள்" அல்லது "PDF / Excel பதிவேற்று" என்பதைப் பயன்படுத்தவும்.')}
                    </td>
                  </tr>
                ) : (
                  filteredItems.map((item) => {
                    const isLow = item.currentBalance <= item.reorderLevel;
                    return (
                      <tr key={item.id} className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="p-2.5 font-mono font-bold text-indigo-700 dark:text-indigo-300">{item.itemCode}</td>
                        <td className="p-2.5 font-semibold text-slate-900 dark:text-white">
                          {item.itemName}
                          <span className="ml-1.5 text-[10px] text-slate-400">({item.valuationMethod})</span>
                        </td>
                        <td className="p-2.5">{CATEGORY_LABEL[item.category]?.[lang] || item.category}</td>
                        <td className="p-2.5 text-center">{UNIT_LABEL[item.unit]?.[lang] || item.unit}</td>
                        <td className="p-2.5 text-right font-mono">{item.openingStock}</td>
                        <td className="p-2.5 text-right font-mono text-emerald-700 dark:text-emerald-300">+{item.stockIn}</td>
                        <td className="p-2.5 text-right font-mono text-rose-700 dark:text-rose-300">-{item.stockOut}</td>
                        <td className="p-2.5 text-right font-mono font-extrabold">
                          <span className={isLow ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-300'}>
                            {item.currentBalance}
                          </span>
                        </td>
                        <td className="p-2.5 text-right font-mono">{fmtLkr(item.unitPrice)}</td>
                        <td className="p-2.5 text-right font-mono font-bold">{fmtLkr(item.totalValue)}</td>
                        <td className="p-2.5 text-center font-mono text-[11px]">
                          {isLow ? (
                            <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-700 font-bold">≤{item.reorderLevel}</span>
                          ) : (
                            item.reorderLevel
                          )}
                          {item.monthlyQuota > 0 && <span className="ml-1 text-slate-500">/ Q:{item.monthlyQuota}</span>}
                        </td>
                        <td className="p-2.5">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setGrnItem(item);
                                setGrnPrice(String(item.unitPrice));
                                setGrnQty('10');
                              }}
                              className="px-2 py-1 rounded-lg bg-emerald-100 text-emerald-800 hover:bg-emerald-200 text-[10px] font-bold cursor-pointer"
                            >
                              +GRN
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditItem(item)}
                              className="p-1.5 rounded-lg bg-sky-50 text-sky-700 hover:bg-sky-100 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            {isStorekeeper && (
                              <button
                                type="button"
                                onClick={() => setConfirmDelete({ type: 'item', item })}
                                className="p-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VOTE / BUDGET CONTROL SHEET */}
      {subTab === 'votes' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              {t(lang, 'වැය ශීර්ෂ පාලන ලේඛනය (Vote / Budget Control Sheet)', 'Vote / Budget Control Sheet', 'வாக்கு / வரவு செலவு கட்டுப்பாடு')}
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => exportVoteSheet('xlsx')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-800 text-xs font-bold cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Excel</span>
              </button>
              <button
                type="button"
                onClick={() => exportVoteSheet('doc')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-blue-300 bg-blue-50 text-blue-800 text-xs font-bold cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Word</span>
              </button>
              <SaveToMyDriveButton
                logicalKey={`stores_vote_ledger_${officeConfig.officeCode}`}
                title="Stores Vote & Budget Control Sheet"
                category="reports"
                lang={lang}
                compact
                getFile={() => ({
                  blob: buildRowsWordDocBlob(
                    'Vote / Budget Control Sheet',
                    `${officeConfig.officeNameSi} | Allocated: Rs.${fmtLkr(stats.totalAllocation)}`,
                    ['Vote Code', 'Description', 'Section / Officer', 'Allocation', 'Committed', 'Spent', 'Balance', 'Lock'],
                    votes.map((v) => [
                      v.voteCode, v.description, v.sectionOrOfficer, fmtLkr(v.totalAllocation),
                      fmtLkr(v.committedAmount), fmtLkr(v.totalSpent), fmtLkr(v.balance), v.lockMode.toUpperCase(),
                    ]),
                    'landscape'
                  ),
                  fileName: `Stores_Vote_Ledger_${officeConfig.officeCode}.doc`,
                  mimeType: 'application/msword',
                })}
              />
              <button
                type="button"
                onClick={() => {
                  setEditingVote(null);
                  setFVoteCode('');
                  setFVoteDesc('');
                  setFVoteAlloc('100000');
                  setFVoteLock('hard');
                  setShowVoteModal(true);
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t(lang, 'නව වැය ශීර්ෂය', 'Add Vote Code', 'புதிய வாக்கு')}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {votes.length === 0 ? (
              <p className="md:col-span-2 text-center text-xs text-slate-500 py-8">
                {t(lang, 'වැය ශීර්ෂ තවම ඇතුළත් කර නොමැත.', 'No Vote Codes configured yet.', 'வாக்குக் குறியீடுகள் இல்லை.')}
              </p>
            ) : (
              votes.map((v) => {
                const usedPct =
                  v.totalAllocation > 0
                    ? Math.min(100, Math.round(((v.committedAmount + v.totalSpent) / v.totalAllocation) * 100))
                    : 0;
                return (
                  <div
                    key={v.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-3 bg-slate-50/70 dark:bg-slate-950/40"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-mono text-xs font-extrabold px-2 py-0.5 rounded-lg bg-violet-100 text-violet-800 dark:bg-violet-950/70 dark:text-violet-200">
                          {v.voteCode}
                        </span>
                        <h4 className="font-bold text-sm text-slate-900 dark:text-white mt-1.5">{v.description}</h4>
                        <p className="text-[11px] text-slate-500">{v.sectionOrOfficer}</p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold ${
                            v.lockMode === 'hard'
                              ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                          }`}
                        >
                          <Lock className="w-3 h-3" />
                          {v.lockMode === 'hard'
                            ? t(lang, 'දැඩි අගුල (Hard Lock)', 'Hard Lock', 'கடுமையான பூட்டு')
                            : t(lang, 'මෘදු අගුල (Soft Lock)', 'Soft Lock', 'மென்மையான பூட்டு')}
                        </span>
                        {isAccountantOrAo && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingVote(v);
                                setFVoteCode(v.voteCode);
                                setFVoteDesc(v.description);
                                setFVoteSection(v.sectionOrOfficer);
                                setFVoteAlloc(String(v.totalAllocation));
                                setFVoteLock(v.lockMode);
                                setShowVoteModal(true);
                              }}
                              className="p-1.5 rounded-lg bg-sky-50 text-sky-700 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDelete({ type: 'vote', vote: v })}
                              className="p-1.5 rounded-lg bg-rose-50 text-rose-700 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                      <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                        <p className="text-slate-500">{t(lang, 'ප්‍රතිපාදන', 'Allocation', 'ஒதுக்கீடு')}</p>
                        <p className="font-mono font-bold text-slate-900 dark:text-white">{fmtLkr(v.totalAllocation)}</p>
                      </div>
                      <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                        <p className="text-slate-500">{t(lang, 'වෙන් කළ', 'Committed', 'பொறுப்பு')}</p>
                        <p className="font-mono font-bold text-amber-700 dark:text-amber-300">{fmtLkr(v.committedAmount)}</p>
                      </div>
                      <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                        <p className="text-slate-500">{t(lang, 'වියදම්', 'Spent', 'செலவு')}</p>
                        <p className="font-mono font-bold text-rose-700 dark:text-rose-300">{fmtLkr(v.totalSpent)}</p>
                      </div>
                      <div className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                        <p className="text-slate-500">{t(lang, 'ශේෂය', 'Balance', 'மீதி')}</p>
                        <p className={`font-mono font-extrabold ${v.balance < 0 ? 'text-rose-600' : 'text-emerald-700 dark:text-emerald-300'}`}>
                          {fmtLkr(v.balance)}
                        </p>
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between text-[10px] font-bold text-slate-500 mb-1">
                        <span>{t(lang, 'භාවිතය (Utilization)', 'Utilization', 'பயன்பாடு')}</span>
                        <span>{usedPct}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full transition-all ${
                            usedPct >= 90 ? 'bg-rose-500' : usedPct >= 70 ? 'bg-amber-500' : 'bg-emerald-500'
                          }`}
                          style={{ width: `${usedPct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* REQUISITIONS, APPROVALS & SIV */}
      {subTab === 'requisitions' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              {t(lang, 'භාණ්ඩ ඉල්ලීම්, අනුමැතිය හා SIV නිකුත් කිරීමේ ලේඛනය', 'Requisition, Approval & SIV Issue Log', 'கோரிக்கை & SIV வழங்கல் பதிவேடு')}
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => exportRequisitionLog('xlsx')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-800 text-xs font-bold cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Excel</span>
              </button>
              <button
                type="button"
                onClick={() => exportRequisitionLog('doc')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-blue-300 bg-blue-50 text-blue-800 text-xs font-bold cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Word</span>
              </button>
              <SaveToMyDriveButton
                logicalKey={`stores_siv_log_${officeConfig.officeCode}`}
                title="Stores Requisition & SIV Issue Log"
                category="reports"
                lang={lang}
                compact
                getFile={() => ({
                  blob: buildRowsWordDocBlob(
                    'Requisition & Store Issue Voucher (SIV) Log',
                    `${officeConfig.officeNameSi} | Records: ${requisitions.length}`,
                    ['Req ID', 'SIV No', 'Date', 'Officer', 'Section', 'Vote', 'Item', 'Req Qty', 'Issued', 'Total Rs.', 'Status'],
                    requisitions.map((r) => [
                      r.reqNo, r.sivNo || '—', r.date, r.requesterName, r.section, r.voteCode,
                      `${r.itemCode} ${r.itemName}`, r.requestedQty, r.issuedQty,
                      fmtLkr(r.actualTotal || r.estimatedTotal), REQ_STATUS_META[r.status]?.en || r.status,
                    ]),
                    'landscape'
                  ),
                  fileName: `Stores_SIV_Log_${officeConfig.officeCode}.doc`,
                  mimeType: 'application/msword',
                })}
              />
              <button
                type="button"
                onClick={() => {
                  if (items.length > 0) setRItemId(items[0].id);
                  if (votes.length > 0) setRVoteId(votes[0].id);
                  setShowReqModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t(lang, 'නව ඉල්ලීමක් (e-Req)', 'New Requisition', 'புதிய கோரிக்கை')}</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
            <table className="w-full text-xs border-collapse min-w-[1060px]">
              <thead className="bg-slate-100 dark:bg-slate-800">
                <tr>
                  <th className="p-2.5 text-left border-b border-slate-200 dark:border-slate-700">{t(lang, 'ඉල්ලීම් / SIV අංකය', 'Req / SIV No', 'கோரிக்கை / SIV எண்')}</th>
                  <th className="p-2.5 text-left border-b border-slate-200 dark:border-slate-700">{t(lang, 'දිනය', 'Date', 'திகதி')}</th>
                  <th className="p-2.5 text-left border-b border-slate-200 dark:border-slate-700">{t(lang, 'නිලධාරි / අංශය', 'Officer / Section', 'அதிகாரி / பிரிவு')}</th>
                  <th className="p-2.5 text-left border-b border-slate-200 dark:border-slate-700">{t(lang, 'වැය ශීර්ෂය', 'Vote Code', 'வாக்குக் குறியீடு')}</th>
                  <th className="p-2.5 text-left border-b border-slate-200 dark:border-slate-700">{t(lang, 'භාණ්ඩය', 'Item', 'பொருள்')}</th>
                  <th className="p-2.5 text-right border-b border-slate-200 dark:border-slate-700">{t(lang, 'ප්‍රමාණය (ඉල්ලූ / නිකුත්)', 'Qty (Req/Iss)', 'அளவு (கோரியது/வழங்கியது)')}</th>
                  <th className="p-2.5 text-right border-b border-slate-200 dark:border-slate-700">{t(lang, 'වටිනාකම (රු.)', 'Value (Rs.)', 'மதிப்பு (ரூ.)')}</th>
                  <th className="p-2.5 text-center border-b border-slate-200 dark:border-slate-700">{t(lang, 'තත්ත්වය', 'Status', 'நிலை')}</th>
                  <th className="p-2.5 text-center border-b border-slate-200 dark:border-slate-700">{t(lang, 'ක්‍රියා', 'Actions', 'செயல்கள்')}</th>
                </tr>
              </thead>
              <tbody>
                {requisitions.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="p-8 text-center text-slate-500">
                      {t(lang, 'තවම ඉල්ලීම් නොමැත.', 'No requisitions submitted yet.', 'கோரிக்கைகள் எதுவும் இல்லை.')}
                    </td>
                  </tr>
                ) : (
                  requisitions.map((r) => {
                    const meta = REQ_STATUS_META[r.status];
                    return (
                      <tr key={r.id} className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="p-2.5 font-mono">
                          <div className="font-bold text-slate-900 dark:text-white">{r.reqNo}</div>
                          {r.sivNo && <div className="text-[10px] text-indigo-600 dark:text-indigo-300 font-bold">{r.sivNo}</div>}
                        </td>
                        <td className="p-2.5 font-mono">{r.date}</td>
                        <td className="p-2.5">
                          <div className="font-semibold text-slate-900 dark:text-white">{r.requesterName}</div>
                          <div className="text-[10px] text-slate-500">{r.section}</div>
                        </td>
                        <td className="p-2.5 font-mono font-bold text-violet-700 dark:text-violet-300">{r.voteCode}</td>
                        <td className="p-2.5">
                          <div className="font-semibold">{r.itemCode} — {r.itemName}</div>
                          {r.exceptionReason && (
                            <div className="text-[10px] text-amber-700 dark:text-amber-300">Exc: {r.exceptionReason}</div>
                          )}
                        </td>
                        <td className="p-2.5 text-right font-mono">
                          {r.requestedQty} / <span className="font-bold">{r.issuedQty || '—'}</span> {r.unit}
                        </td>
                        <td className="p-2.5 text-right font-mono font-bold">
                          {fmtLkr(r.actualTotal || r.estimatedTotal)}
                        </td>
                        <td className="p-2.5 text-center">
                          <span className={`inline-block px-2 py-1 rounded-lg border text-[10px] font-bold ${meta.badge}`}>
                            {meta[lang]}
                          </span>
                        </td>
                        <td className="p-2.5">
                          <div className="flex flex-wrap items-center justify-center gap-1">
                            {canApproveStage(r.status) && (
                              <>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleApproveReject(r, 'approve')}
                                  className="px-2 py-1 rounded-lg bg-emerald-600 text-white text-[10px] font-bold cursor-pointer"
                                >
                                  {t(lang, 'අනුමත', 'Approve', 'அனுமதி')}
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleApproveReject(r, 'reject')}
                                  className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                                >
                                  {t(lang, 'ප්‍රතික්ෂේප', 'Reject', 'நிராகரி')}
                                </button>
                              </>
                            )}
                            {r.status === 'approved' && isStorekeeper && (
                              <button
                                type="button"
                                onClick={() => {
                                  setIssueTarget(r);
                                  setIssueQtyInput(String(r.requestedQty));
                                  setIssueRemarks('');
                                }}
                                className="px-2 py-1 rounded-lg bg-indigo-600 text-white text-[10px] font-bold cursor-pointer"
                              >
                                {t(lang, 'SIV නිකුත්', 'Issue SIV', 'SIV வழங்கு')}
                              </button>
                            )}
                            {r.status === 'issued' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setReceiveTarget(r);
                                  setOtpInput('');
                                  setReceiverName(r.requesterName || currentOfficerName);
                                }}
                                className="px-2 py-1 rounded-lg bg-teal-600 text-white text-[10px] font-bold cursor-pointer"
                              >
                                OTP Sign
                              </button>
                            )}
                            {(r.status === 'issued' || r.status === 'received') && (
                              <button
                                type="button"
                                onClick={() => setVoucherTarget(r)}
                                className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                                title={t(lang, 'මුද්‍රණය කළ හැකි SIV + QR', 'Printable SIV + QR', 'அச்சிடக்கூடிய SIV + QR')}
                              >
                                <QrCode className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setTrailTarget(r)}
                              className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                              title={t(lang, 'විගණන සටහන්', 'Audit Trail', 'தணிக்கை பதிவு')}
                            >
                              <History className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* REPORTS & AUDIT */}
      {subTab === 'reports' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-3">
              <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                {t(lang, 'අංශ අනුව පරිභෝජන වාර්තාව', 'Usage by Section / Division', 'பிரிவு வாரியான நுகர்வு')}
              </h4>
              {sectionUsageSummary.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">{t(lang, 'තවම නිකුත් කළ වවුචර නොමැත.', 'No issued vouchers yet.', 'வழங்கப்பட்ட வவுச்சர்கள் இல்லை.')}</p>
              ) : (
                <div className="space-y-2">
                  {sectionUsageSummary.map((s) => (
                    <div key={s.section} className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs">
                      <span className="font-bold text-slate-800 dark:text-slate-100">{s.section}</span>
                      <span className="font-mono text-emerald-700 dark:text-emerald-300 font-bold">
                        {s.vouchers} SIV · {s.qty} {t(lang, 'ඒකක', 'units', 'அலகுகள்')} · {t(lang, 'රු.', 'Rs.', 'ரூ.')} {fmtLkr(s.totalLkr)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-3">
              <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                {t(lang, 'වැය ශීර්ෂ අනුව වියදම් සාරාංශය', 'Vote-Wise Consumption Summary', 'வாக்கு வாரியான செலவு')}
              </h4>
              {votes.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">{t(lang, 'තවම වැය ශීර්ෂ නොමැත.', 'No Vote Codes yet.', 'வாக்குக் குறியீடுகள் இல்லை.')}</p>
              ) : (
                <div className="space-y-2">
                  {votes.map((v) => (
                    <div key={v.id} className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs">
                      <span className="font-bold">{v.voteCode} — {v.description}</span>
                      <span className="font-mono font-bold text-violet-700 dark:text-violet-300">
                        {t(lang, 'වියදම් රු.', 'Spent Rs.', 'செலவு ரூ.')}{fmtLkr(v.totalSpent)} / {t(lang, 'ශේෂය රු.', 'Bal Rs.', 'மீதி ரூ.')}{fmtLkr(v.balance)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-3">
            <h4 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <History className="w-4 h-4 text-rose-600" />
              <span>{t(lang, 'වෙනස් කළ නොහැකි විගණන සටහන් (Immutable Audit Trail)', 'Immutable Stores Audit Trail', 'மாற்ற முடியாத தணிக்கை பதிவு')}</span>
            </h4>
            <div className="overflow-x-auto max-h-96 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700">
              <table className="w-full text-xs border-collapse">
                <thead className="bg-slate-100 dark:bg-slate-800 sticky top-0">
                  <tr>
                    <th className="p-2 text-left">{t(lang, 'වේලාව', 'Timestamp', 'நேர முத்திரை')}</th>
                    <th className="p-2 text-left">{t(lang, 'නිලධාරියා', 'Actor', 'நடவடிக்கையாளர்')}</th>
                    <th className="p-2 text-left">{t(lang, 'ක්‍රියාව', 'Action', 'செயல்')}</th>
                    <th className="p-2 text-left">{t(lang, 'විස්තරය', 'Details', 'விவரங்கள்')}</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLogs.map((l) => (
                    <tr key={l.id} className="border-b border-slate-100 dark:border-slate-800">
                      <td className="p-2 font-mono text-[11px] whitespace-nowrap">{l.timestampIso?.slice(0, 19).replace('T', ' ')}</td>
                      <td className="p-2 font-semibold">{l.actorName} <span className="text-slate-400">({l.actorRole})</span></td>
                      <td className="p-2 font-mono text-[10px] font-bold text-indigo-700 dark:text-indigo-300">{l.action}</td>
                      <td className="p-2">{l.details}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Add/Edit Store Item */}
      {showItemModal &&
        createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-3">
            <form
              onSubmit={handleSaveItem}
              className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 w-full max-w-2xl max-h-[90vh] overflow-y-auto p-5 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  {editingItem
                    ? t(lang, 'ගබඩා භාණ්ඩය සංස්කරණය කරන්න', 'Edit Store Item', 'களஞ்சியப் பொருளைத் திருத்து')
                    : t(lang, 'නව ගබඩා භාණ්ඩයක් එක් කරන්න (Item Master)', 'Add Store Item (Item Master)', 'புதிய பொருளைச் சேர் (பொருள் பட்டியல்)')}
                </h3>
                <button type="button" onClick={() => setShowItemModal(false)} className="cursor-pointer"><X className="w-5 h-5" /></button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="font-bold">{t(lang, 'භාණ්ඩ කේතය *', 'Item Code *', 'பொருள் குறியீடு *')}
                  <input required value={fItemCode} onChange={(e) => setFItemCode(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                </label>
                <label className="font-bold">{t(lang, 'භාණ්ඩයේ නම *', 'Item Name *', 'பொருள் பெயர் *')}
                  <input required value={fItemName} onChange={(e) => setFItemName(e.target.value)} placeholder={t(lang, 'උදා: A4 කඩදාසි 80gsm', 'e.g. A4 Paper 80gsm', 'எ.கா: A4 காகிதம் 80gsm')} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                </label>
                <label className="font-bold">{t(lang, 'වර්ගය', 'Category', 'வகை')}
                  <select value={fItemCat} onChange={(e) => setFItemCat(e.target.value as StoreItemCategory)} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                    {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c][lang]}</option>)}
                  </select>
                </label>
                <label className="font-bold">{t(lang, 'ඒකකය', 'Unit', 'அலகு')}
                  <select value={fUnit} onChange={(e) => setFUnit(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                    {UNITS.map((u) => <option key={u} value={u}>{UNIT_LABEL[u]?.[lang] || u}</option>)}
                  </select>
                </label>
                <label className="font-bold">{t(lang, 'ආරම්භක තොගය', 'Opening Stock', 'ஆரம்ப இருப்பு')}
                  <input type="number" min="0" step="any" value={fOpening} onChange={(e) => setFOpening(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                </label>
                <label className="font-bold">{t(lang, 'ලැබුණු තොගය (GRN)', 'Stock In (GRN)', 'பெறப்பட்ட இருப்பு (GRN)')}
                  <input type="number" min="0" step="any" value={fStockIn} onChange={(e) => setFStockIn(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                </label>
                <label className="font-bold">{t(lang, 'නිකුත් කළ තොගය', 'Stock Out (Issued)', 'வழங்கப்பட்ட இருப்பு')}
                  <input type="number" min="0" step="any" value={fStockOut} onChange={(e) => setFStockOut(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                </label>
                <label className="font-bold">{t(lang, 'ඒකක මිල (රු.)', 'Unit Price (Rs.)', 'அலகு விலை (ரூ.)')}
                  <input type="number" min="0" step="0.01" value={fUnitPrice} onChange={(e) => setFUnitPrice(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                </label>
                <label className="font-bold">{t(lang, 'නැවත ඇණවුම් සීමාව', 'Reorder Level', 'மறுஆர்டர் நிலை')}
                  <input type="number" min="0" value={fReorder} onChange={(e) => setFReorder(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                </label>
                <label className="font-bold">{t(lang, 'මාසික කෝටාව (0 = සීමාවක් නැත)', 'Monthly Quota per Req (0 = No cap)', 'மாதாந்திர ஒதுக்கீடு (0 = வரம்பில்லை)')}
                  <input type="number" min="0" value={fQuota} onChange={(e) => setFQuota(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                </label>
                <label className="font-bold sm:col-span-2">{t(lang, 'තක්සේරු ක්‍රමය (Valuation Method)', 'Valuation Method', 'மதிப்பீட்டு முறை')}
                  <select value={fValMethod} onChange={(e) => setFValMethod(e.target.value as StoreValuationMethod)} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                    <option value="FIFO">{VALUATION_LABEL.FIFO[lang]}</option>
                    <option value="Weighted Average">{VALUATION_LABEL['Weighted Average'][lang]}</option>
                  </select>
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowItemModal(false)} className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer">
                  {t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து')}
                </button>
                <button type="submit" disabled={busy} className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer disabled:opacity-60">
                  {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : t(lang, 'භාණ්ඩය සුරකින්න', 'Save Item', 'பொருளைச் சேமி')}
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}

      {/* MODAL: GRN Stock-In */}
      {grnItem &&
        createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-3">
            <form onSubmit={handleRecordGrn} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 w-full max-w-md p-5 space-y-3 shadow-2xl text-xs">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold">{t(lang, 'GRN තොග ලැබීම', 'GRN Stock-In', 'GRN இருப்புப் பதிவு')}: {grnItem.itemCode}</h3>
                <button type="button" onClick={() => setGrnItem(null)} className="cursor-pointer"><X className="w-4 h-4" /></button>
              </div>
              <p className="text-slate-600 dark:text-slate-300">{grnItem.itemName} ({t(lang, 'පවතින ශේෂය', 'Current Bal', 'தற்போதைய மீதி')}: {grnItem.currentBalance} {UNIT_LABEL[grnItem.unit]?.[lang] || grnItem.unit})</p>
              <label className="block font-bold">{t(lang, 'ලැබුණු ප්‍රමාණය *', 'Quantity Received *', 'பெறப்பட்ட அளவு *')}
                <input type="number" min="0.01" step="any" required value={grnQty} onChange={(e) => setGrnQty(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              </label>
              <label className="block font-bold">{t(lang, 'ඒකක මිල (රු.) *', 'Unit Price (Rs.) *', 'அலகு விலை (ரூ.) *')}
                <input type="number" min="0" step="0.01" required value={grnPrice} onChange={(e) => setGrnPrice(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              </label>
              <label className="block font-bold">{t(lang, 'GRN යොමු අංකය', 'GRN Reference No', 'GRN குறிப்பு எண்')}
                <input value={grnRef} onChange={(e) => setGrnRef(e.target.value)} placeholder="GRN-2027-001" className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setGrnItem(null)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold cursor-pointer">{t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து')}</button>
                <button type="submit" disabled={busy} className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer">{t(lang, 'GRN තහවුරු කරන්න', 'Confirm GRN', 'GRN உறுதிப்படுத்து')}</button>
              </div>
            </form>
          </div>,
          document.body
        )}

      {/* MODAL: Add/Edit Vote Code */}
      {showVoteModal &&
        createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-3">
            <form onSubmit={handleSaveVote} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 w-full max-w-md p-5 space-y-3 shadow-2xl text-xs">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold">
                  {editingVote
                    ? t(lang, 'වැය ශීර්ෂය සංස්කරණය කරන්න', 'Edit Vote Code', 'வாக்குக் குறியீட்டைத் திருத்து')
                    : t(lang, 'වැය ශීර්ෂයක් / අයවැය කේතයක් එක් කරන්න', 'Add Vote / Budget Code', 'வாக்கு / வரவு செலவு குறியீட்டைச் சேர்')}
                </h3>
                <button type="button" onClick={() => setShowVoteModal(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
              </div>
              <label className="block font-bold">{t(lang, 'වැය ශීර්ෂ / විෂය කේතය *', 'Vote / Object Code *', 'வாக்கு / பொருள் குறியீடு *')}
                <input required value={fVoteCode} onChange={(e) => setFVoteCode(e.target.value)} placeholder="262-1-01-000-1201" className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              </label>
              <label className="block font-bold">{t(lang, 'විස්තරය *', 'Description *', 'விவரம் *')}
                <input required value={fVoteDesc} onChange={(e) => setFVoteDesc(e.target.value)} placeholder={t(lang, 'ලිපිද්‍රව්‍ය හා කාර්යාල උපකරණ', 'Stationery & Office Requisites', 'எழுதுபொருள் & அலுவலக தேவைகள்')} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </label>
              <label className="block font-bold">{t(lang, 'අංශය / නිලධාරියා', 'Section / Officer', 'பிரிவு / அதிகாரி')}
                <select value={fVoteSection} onChange={(e) => setFVoteSection(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option value="All Sections">{t(lang, 'සියලු අංශ (පොදු වැය ශීර්ෂය)', 'All Sections (General Vote)', 'அனைத்துப் பிரிவுகள் (பொது வாக்கு)')}</option>
                  {DS_BRANCH_AND_SOCIAL_OPTIONS.map((b) => (
                    <option key={b.key} value={b.divisionName}>{b.divisionName}</option>
                  ))}
                </select>
              </label>
              <label className="block font-bold">{t(lang, 'මුළු ප්‍රතිපාදනය (රු.) *', 'Total Allocation (Rs.) *', 'மொத்த ஒதுக்கீடு (ரூ.) *')}
                <input type="number" min="0" step="0.01" required value={fVoteAlloc} onChange={(e) => setFVoteAlloc(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              </label>
              <label className="block font-bold">{t(lang, 'අයවැය අගුළු ක්‍රමය (Budget Lock Mode)', 'Budget Lock Mode', 'வரவு செலவு பூட்டு முறை')}
                <select value={fVoteLock} onChange={(e) => setFVoteLock(e.target.value as VoteLockMode)} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option value="hard">{LOCK_MODE_LABEL.hard[lang]}</option>
                  <option value="soft">{LOCK_MODE_LABEL.soft[lang]}</option>
                </select>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowVoteModal(false)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold cursor-pointer">
                  {t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து')}
                </button>
                <button type="submit" disabled={busy} className="px-4 py-2 rounded-xl bg-violet-600 text-white text-xs font-bold cursor-pointer">
                  {t(lang, 'වැය ශීර්ෂය සුරකින්න', 'Save Vote', 'வாக்கைச் சேமி')}
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}

      {/* MODAL: New e-Requisition */}
      {showReqModal &&
        createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-3">
            <form onSubmit={handleSubmitReq} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 w-full max-w-lg max-h-[90vh] overflow-y-auto p-5 space-y-3 shadow-2xl text-xs">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                <h3 className="text-sm font-extrabold">{t(lang, 'නව ඩිජිටල් භාණ්ඩ ඉල්ලීම (e-Requisition)', 'New Digital Requisition (e-Requisition)', 'புதிய டிஜிட்டல் கோரிக்கை (e-Requisition)')}</h3>
                <button type="button" onClick={() => setShowReqModal(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
              </div>

              <label className="block font-bold">{t(lang, 'අංශය / ඒකකය *', 'Section / Division *', 'பிரிவு / துறை *')}
                <select value={rSection} onChange={(e) => setRSection(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  {DS_BRANCH_AND_SOCIAL_OPTIONS.map((b) => (
                    <option key={b.key} value={b.divisionName}>{b.divisionName}</option>
                  ))}
                </select>
              </label>

              <label className="block font-bold">{t(lang, 'භාණ්ඩය (Item Master තුළින්) *', 'Item (from Item Master) *', 'பொருள் (பட்டியலிலிருந்து) *')}
                <select required value={rItemId} onChange={(e) => setRItemId(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option value="">— {t(lang, 'භාණ්ඩයක් තෝරන්න', 'Select Item', 'பொருளைத் தேர்ந்தெடு')} —</option>
                  {items.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.itemCode} — {i.itemName} ({t(lang, 'තොගය', 'Stock', 'இருப்பு')}: {i.currentBalance} {UNIT_LABEL[i.unit]?.[lang] || i.unit} · {t(lang, 'රු.', 'Rs.', 'ரூ.')}{fmtLkr(i.unitPrice)})
                    </option>
                  ))}
                </select>
              </label>

              {selectedReqItem && (
                <div className="p-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 flex flex-wrap justify-between gap-2 text-[11px]">
                  <span>{t(lang, 'පවතින තොගය', 'Available Stock', 'கிடைக்கும் இருப்பு')}: <strong>{selectedReqItem.currentBalance} {UNIT_LABEL[selectedReqItem.unit]?.[lang] || selectedReqItem.unit}</strong></span>
                  <span>{t(lang, 'මාසික සාමාන්‍ය භාවිතය', 'Avg Monthly Burn', 'மாதாந்திர சராசரி')}: <strong>{selectedItemBurnRate}</strong></span>
                  {selectedReqItem.monthlyQuota > 0 && <span>{t(lang, 'කෝටාව', 'Quota', 'ஒதுக்கீடு')}: <strong>{selectedReqItem.monthlyQuota}</strong></span>}
                </div>
              )}

              <label className="block font-bold">{t(lang, 'වැය ශීර්ෂ / විෂය කේතය *', 'Vote / Object Code *', 'வாக்கு / பொருள் குறியீடு *')}
                <select required value={rVoteId} onChange={(e) => setRVoteId(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option value="">— {t(lang, 'වැය ශීර්ෂයක් තෝරන්න', 'Select Vote Code', 'வாக்குக் குறியீட்டைத் தேர்ந்தெடு')} —</option>
                  {votes.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.voteCode} — {v.description} ({t(lang, 'ශේෂය රු.', 'Bal Rs.', 'மீதி ரூ.')}{fmtLkr(v.balance)} · {v.lockMode.toUpperCase()})
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block font-bold">{t(lang, 'ඉල්ලන ප්‍රමාණය *', 'Requested Qty *', 'கோரிய அளவு *')}
                  <input type="number" min="1" step="any" required value={rQty} onChange={(e) => setRQty(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
                </label>
                <div className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 flex flex-col justify-center">
                  <span className="text-[10px] text-slate-500">{t(lang, 'ඇස්තමේන්තු වියදම', 'Estimated Cost', 'மதிப்பிடப்பட்ட செலவு')}</span>
                  <span className="font-mono font-extrabold text-sm">{t(lang, 'රු.', 'Rs.', 'ரூ.')} {fmtLkr(reqEstTotal)}</span>
                </div>
              </div>

              {reqExceedsVote && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-700 text-rose-800 dark:text-rose-200 space-y-2">
                  <p className="font-bold">⚠️ {t(lang, `වැය ශීර්ෂයේ පවතින ශේෂය (රු.${fmtLkr(selectedReqVote?.balance || 0)}) ඉක්මවා ඇත!`, `Exceeds available Vote Balance (Rs.${fmtLkr(selectedReqVote?.balance || 0)})!`, `வாக்கு மீதி (ரூ.${fmtLkr(selectedReqVote?.balance || 0)}) போதாது!`)}</p>
                  {selectedReqVote?.lockMode === 'hard' && (
                    <label className="flex items-center gap-2 font-semibold cursor-pointer">
                      <input type="checkbox" checked={rOverrideFlag} onChange={(e) => setROverrideFlag(e.target.checked)} />
                      <span>{t(lang, 'ප්‍රා.ලේ. / ගණකාධිකාරි විශේෂ අනුමැතිය ඉල්ලන්න (Level 3)', 'Request Executive / DS Budget Override (Routes to Level 3)', 'DS சிறப்பு அனுமதியை கோரு (நிலை 3)')}</span>
                    </label>
                  )}
                </div>
              )}

              {reqOverQuota && (
                <label className="block font-bold text-amber-800 dark:text-amber-200">
                  {t(lang, 'විශේෂ හේතුව (කෝටාව ඉක්මවීම නිසා අනිවාර්යයි) *', 'Exception Reason (Required — exceeds quota) *', 'சிறப்புக் காரணம் (ஒதுக்கீட்டை மீறியதால் அவசியம்) *')}
                  <textarea required rows={2} value={rException} onChange={(e) => setRException(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-xl border border-amber-400 bg-amber-50/50 dark:bg-slate-950 text-slate-900 dark:text-white" />
                </label>
              )}

              <label className="block font-bold">{t(lang, 'අරමුණ / හේතුව', 'Purpose / Reason', 'நோக்கம் / காரணம்')}
                <textarea rows={2} value={rReason} onChange={(e) => setRReason(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowReqModal(false)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold cursor-pointer">
                  {t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து')}
                </button>
                <button type="submit" disabled={busy || reqBlockedByHardLock || !selectedReqItem || !selectedReqVote} className="px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold cursor-pointer disabled:opacity-50">
                  {t(lang, 'ඉල්ලීම ඉදිරිපත් කරන්න', 'Submit e-Requisition', 'கோரிக்கையைச் சமர்ப்பி')}
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}

      {/* MODAL: Storekeeper Issue (SIV) */}
      {issueTarget &&
        createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-3">
            <form onSubmit={handleIssueConfirm} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 w-full max-w-md p-5 space-y-3 shadow-2xl text-xs">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold">{t(lang, 'SIV නිකුත් කිරීම (Store Issue Voucher)', 'Issue Store Issue Voucher (SIV)', 'SIV வழங்கு (Store Issue Voucher)')}</h3>
                <button type="button" onClick={() => setIssueTarget(null)} className="cursor-pointer"><X className="w-4 h-4" /></button>
              </div>
              <p><strong>{issueTarget.reqNo}</strong> — {issueTarget.itemCode} {issueTarget.itemName}</p>
              <p className="text-slate-500">{t(lang, 'වැය ශීර්ෂය', 'Vote', 'வாக்கு')}: {issueTarget.voteCode} · {t(lang, 'ඉල්ලූ ප්‍රමාණය', 'Requested', 'கோரியது')}: {issueTarget.requestedQty} {UNIT_LABEL[issueTarget.unit]?.[lang] || issueTarget.unit}</p>
              <label className="block font-bold">{t(lang, 'නිකුත් කරන සත්‍ය ප්‍රමාණය *', 'Actual Issued Qty *', 'வழங்கும் அளவு *')}
                <input type="number" min="0.01" step="any" required value={issueQtyInput} onChange={(e) => setIssueQtyInput(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono" />
              </label>
              <label className="block font-bold">{t(lang, 'නිකුත් කිරීමේ සටහන්', 'Dispatch Remarks', 'வழங்கல் குறிப்புகள்')}
                <input value={issueRemarks} onChange={(e) => setIssueRemarks(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setIssueTarget(null)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold cursor-pointer">{t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து')}</button>
                <button type="submit" disabled={busy} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold cursor-pointer">{t(lang, 'SIV නිකුත් කර සටහන් කරන්න', 'Issue SIV & Auto-Post', 'SIV வழங்கி பதிவு செய்')}</button>
              </div>
            </form>
          </div>,
          document.body
        )}

      {/* MODAL: Receiver OTP Sign-off */}
      {receiveTarget &&
        createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-3">
            <form onSubmit={handleOtpConfirm} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 w-full max-w-md p-5 space-y-3 shadow-2xl text-xs">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold">{t(lang, 'භාරගැනීමේ ඩිජිටල් OTP තහවුරුව', 'Receiver Digital OTP Sign-Off', 'பெறுநர் டிஜிட்டல் OTP உறுதி')}</h3>
                <button type="button" onClick={() => setReceiveTarget(null)} className="cursor-pointer"><X className="w-4 h-4" /></button>
              </div>
              <p><strong>{receiveTarget.sivNo}</strong> — {receiveTarget.itemName} ({receiveTarget.issuedQty} {UNIT_LABEL[receiveTarget.unit]?.[lang] || receiveTarget.unit})</p>
              <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-700 text-indigo-800 dark:text-indigo-200 font-mono">
                {t(lang, 'වවුචර් OTP අංකය', 'Voucher OTP', 'வவுச்சர் OTP')}: <strong>{receiveTarget.receiverOtp}</strong>
              </div>
              <label className="block font-bold">{t(lang, 'ඉලක්කම් 6ක OTP අංකය ඇතුළත් කරන්න *', 'Enter 6-digit OTP *', '6-இலக்க OTP எண்ணை உள்ளிடவும் *')}
                <input required value={otpInput} onChange={(e) => setOtpInput(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-center tracking-widest text-base" />
              </label>
              <label className="block font-bold">{t(lang, 'භාරගත් නිලධාරියාගේ නම *', 'Received By Name *', 'பெற்றவரின் பெயர் *')}
                <input required value={receiverName} onChange={(e) => setReceiverName(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setReceiveTarget(null)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold cursor-pointer">{t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து')}</button>
                <button type="submit" disabled={busy} className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer">{t(lang, 'භාරගැනීම තහවුරු කරන්න', 'Confirm Receipt', 'பெற்றதை உறுதிப்படுத்து')}</button>
              </div>
            </form>
          </div>,
          document.body
        )}

      {/* MODAL: Printable SIV + QR Stamp */}
      {voucherTarget &&
        createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-3">
            <div className="bg-white text-slate-900 rounded-2xl w-full max-w-xl p-6 space-y-4 shadow-2xl border border-slate-300">
              <div className="flex items-start justify-between gap-4 border-b border-slate-300 pb-3">
                <div>
                  <h3 className="text-base font-extrabold">{officeConfig.officeNameSi}</h3>
                  <p className="text-xs text-slate-600">{t(lang, 'ගබඩා නිකුත් කිරීමේ වවුචරය (SIV)', 'STORE ISSUE VOUCHER (SIV)', 'களஞ்சிய வழங்கல் வவுச்சர் (SIV)')} — {voucherTarget.sivNo}</p>
                </div>
                <QRCodeSVG value={voucherTarget.qrVerifyCode || voucherTarget.sivNo} size={64} />
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div><strong>{t(lang, 'ඉල්ලීම් අංකය', 'Req ID', 'கோரிக்கை எண்')}:</strong> {voucherTarget.reqNo}</div>
                <div><strong>{t(lang, 'දිනය', 'Date', 'திகதி')}:</strong> {voucherTarget.date}</div>
                <div><strong>{t(lang, 'නිලධාරියා', 'Officer', 'அதிகாரி')}:</strong> {voucherTarget.requesterName}</div>
                <div><strong>{t(lang, 'අංශය', 'Section', 'பிரிவு')}:</strong> {voucherTarget.section}</div>
                <div><strong>{t(lang, 'වැය ශීර්ෂය', 'Vote Code', 'வாக்குக் குறியீடு')}:</strong> <span className="font-mono">{voucherTarget.voteCode}</span></div>
                <div><strong>{t(lang, 'භාණ්ඩය', 'Item', 'பொருள்')}:</strong> {voucherTarget.itemCode} — {voucherTarget.itemName}</div>
                <div><strong>{t(lang, 'නිකුත් කළ ප්‍රමාණය', 'Issued Qty', 'வழங்கிய அளவு')}:</strong> {voucherTarget.issuedQty} {UNIT_LABEL[voucherTarget.unit]?.[lang] || voucherTarget.unit}</div>
                <div><strong>{t(lang, 'මුළු වටිනාකම', 'Total Value', 'மொத்த மதிப்பு')}:</strong> {t(lang, 'රු.', 'Rs.', 'ரூ.')} {fmtLkr(voucherTarget.actualTotal)}</div>
                <div><strong>{t(lang, 'අනුමත කළේ', 'Approved By', 'அனுமதித்தவர்')}:</strong> {voucherTarget.approvedByName || '—'}</div>
                <div><strong>{t(lang, 'නිකුත් කළේ', 'Issued By', 'வழங்கியவர்')}:</strong> {voucherTarget.issuedByName || '—'}</div>
                <div className="col-span-2"><strong>{t(lang, 'භාරගත්තේ', 'Received By', 'பெற்றவர்')}:</strong> {voucherTarget.receivedByName || t(lang, 'තහවුරු කිරීමට පොරොත්තු', 'Pending Sign-off', 'உறுதிப்படுத்தல் நிலுவையில்')}</div>
              </div>
              <div className="flex flex-wrap justify-end gap-2 pt-2 print:hidden">
                <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 text-white text-xs font-bold cursor-pointer">
                  <Printer className="w-3.5 h-3.5" />
                  <span>{t(lang, 'SIV මුද්‍රණය කරන්න', 'Print SIV', 'SIV அச்சிடு')}</span>
                </button>
                <button type="button" onClick={() => setVoucherTarget(null)} className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold cursor-pointer">
                  {t(lang, 'වසන්න', 'Close', 'மூடு')}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* MODAL: Requisition Audit Trail */}
      {trailTarget &&
        createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-3">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 w-full max-w-md p-5 space-y-3 shadow-2xl text-xs">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold">{t(lang, 'විගණන සටහන්', 'Audit Trail', 'தணிக்கை பதிவு')} — {trailTarget.reqNo}</h3>
                <button type="button" onClick={() => setTrailTarget(null)} className="cursor-pointer"><X className="w-4 h-4" /></button>
              </div>
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {(trailTarget.approvalTrail || []).map((step, i) => (
                  <div key={i} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    <div className="flex justify-between font-bold">
                      <span>{step.level} — {step.action.toUpperCase()}</span>
                      <span className="font-mono text-[10px] text-slate-500">{step.timestampIso?.slice(0, 16).replace('T', ' ')}</span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">{step.actorName} ({step.actorRole})</p>
                    {step.note && <p className="text-[11px] italic mt-0.5">{step.note}</p>}
                  </div>
                ))}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* MODAL: Import Excel / PDF Preview */}
      {importPreview &&
        createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-3">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 w-full max-w-4xl max-h-[88vh] flex flex-col p-5 space-y-3 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                <div>
                  <h3 className="text-sm font-extrabold">{t(lang, `ආයාත කළ භාණ්ඩ ලැයිස්තු පෙරදසුන (${importPreview.length} පේළි)`, `Preview Imported Item Master (${importPreview.length} rows)`, `இறக்குமதி செய்யப்பட்ட பொருட்களின் முன்னோட்டம் (${importPreview.length} வரிசைகள்)`)}</h3>
                  <p className="text-[11px] text-slate-500">{importSourceName}</p>
                </div>
                <button type="button" onClick={() => setImportPreview(null)} className="cursor-pointer"><X className="w-5 h-5" /></button>
              </div>
              <div className="flex-1 overflow-auto rounded-xl border border-slate-200 dark:border-slate-700">
                <table className="w-full text-xs border-collapse">
                  <thead className="bg-slate-100 dark:bg-slate-800 sticky top-0">
                    <tr>
                      <th className="p-2 text-left">{t(lang, 'කේතය', 'Code', 'குறியீடு')}</th>
                      <th className="p-2 text-left">{t(lang, 'නම', 'Name', 'பெயர்')}</th>
                      <th className="p-2 text-left">{t(lang, 'වර්ගය', 'Category', 'வகை')}</th>
                      <th className="p-2 text-center">{t(lang, 'ඒකකය', 'Unit', 'அலகு')}</th>
                      <th className="p-2 text-right">{t(lang, 'ආරම්භක තොගය', 'Opening', 'ஆரம்பம்')}</th>
                      <th className="p-2 text-right">{t(lang, 'ඒකක මිල', 'Unit Price', 'அலகு விலை')}</th>
                      <th className="p-2 text-right">{t(lang, 'නැවත ඇණවුම්', 'Reorder', 'மறுஆர்டர்')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {importPreview.map((r, i) => (
                      <tr key={i} className="border-b border-slate-100 dark:border-slate-800">
                        <td className="p-2 font-mono font-bold">{r.itemCode}</td>
                        <td className="p-2">{r.itemName}</td>
                        <td className="p-2">{CATEGORY_LABEL[r.category]?.[lang] || r.category}</td>
                        <td className="p-2 text-center">{UNIT_LABEL[r.unit]?.[lang] || r.unit}</td>
                        <td className="p-2 text-right font-mono">{r.openingStock}</td>
                        <td className="p-2 text-right font-mono">{fmtLkr(r.unitPrice)}</td>
                        <td className="p-2 text-right font-mono">{r.reorderLevel}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setImportPreview(null)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold cursor-pointer">{t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து')}</button>
                <button type="button" disabled={busy} onClick={() => void handleConfirmImport()} className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{t(lang, `සියල්ල ආයාත කරන්න (${importPreview.length})`, `Import All (${importPreview.length})`, `அனைத்தையும் இறக்குமதி செய் (${importPreview.length})`)}</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Confirm Delete */}
      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title={
          confirmDelete?.type === 'vote'
            ? t(lang, 'වැය ශීර්ෂය මකන්නද?', 'Delete Vote Code?', 'வாக்குக் குறியீட்டை நீக்கவா?')
            : t(lang, 'ගබඩා භාණ්ඩය මකන්නද?', 'Delete Store Item?', 'களஞ்சியப் பொருளை நீக்கவா?')
        }
        description={
          confirmDelete?.type === 'vote'
            ? t(
                lang,
                `${confirmDelete.vote.voteCode} — ${confirmDelete.vote.description} ඉවත් කරන්නද?`,
                `Remove ${confirmDelete.vote.voteCode} — ${confirmDelete.vote.description}?`,
                `${confirmDelete.vote.voteCode} — ${confirmDelete.vote.description} நீக்கவா?`
              )
            : confirmDelete?.type === 'item'
              ? t(
                  lang,
                  `${confirmDelete.item.itemCode} — ${confirmDelete.item.itemName} ඉවත් කරන්නද?`,
                  `Remove ${confirmDelete.item.itemCode} — ${confirmDelete.item.itemName}?`,
                  `${confirmDelete.item.itemCode} — ${confirmDelete.item.itemName} நீக்கவா?`
                )
              : ''
        }
        confirmLabel={t(lang, 'මකන්න', 'Delete', 'நீக்கு')}
        cancelLabel={t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து')}
        onCancel={() => setConfirmDelete(null)}
        onConfirm={async () => {
          if (!confirmDelete) return;
          setBusy(true);
          try {
            if (confirmDelete.type === 'item') await deleteStoreItem(confirmDelete.item, actor);
            else await deleteStoreVote(confirmDelete.vote, actor);
            setConfirmDelete(null);
            await reload();
          } finally {
            setBusy(false);
          }
        }}
      />
    </div>
  );
};
