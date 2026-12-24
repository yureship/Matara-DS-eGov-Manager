import React, { useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowRightLeft,
  Building2,
  CalendarCheck,
  Check,
  Download,
  FileSpreadsheet,
  FileText,
  Landmark,
  Printer,
  QrCode,
  RotateCcw,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  actionInterOfficeTransfer,
  createAppNotification,
  createDistrictSubmission,
  createInterOfficeTransfer,
  createLeaveEscalation,
  generateStampVerifyCode,
  issueQrVerification,
  logAuditAction,
  ResolvedIdentity,
  reviewDistrictSubmission,
  reviewLeaveEscalation,
} from '../services/firestoreService';
import {
  AdminReportChapter,
  AppLanguage,
  DistrictSubmissionRecord,
  DistrictSubmissionStatus,
  DistrictSubmissionType,
  GovernancePlanRecord,
  InterOfficeTransferCategory,
  InterOfficeTransferRecord,
  LeaveEscalationRecord,
  OfficeDirectoryEntry,
  StaffMember,
} from '../types';
import { StaffUpdatePayload } from './BranchAccessManager';
import { DigitalQrApprovalStamp } from './DigitalQrApprovalStamp';
import { getDistrictInfo, SRI_LANKA_DISTRICTS_25 } from '../utils/sriLankaDistrictsData';
import { exportRowsToExcelXlsx, exportRowsToWordDoc } from '../utils/exportAndExcelUtils';
import { t } from '../utils/i18n';

export type DistrictHubTab = 'consolidated' | 'submissions' | 'leave_escalations' | 'transfers';

interface DistrictConsolidationWorkspaceProps {
  identity: ResolvedIdentity;
  user: User;
  lang: AppLanguage;
  officeDirectory: OfficeDirectoryEntry[];
  districtSubmissions: DistrictSubmissionRecord[];
  leaveEscalations: LeaveEscalationRecord[];
  interOfficeTransfers: InterOfficeTransferRecord[];
  staffMembers: StaffMember[];
  adminReportChapters: AdminReportChapter[];
  governancePlans: GovernancePlanRecord[];
  currentOfficeName: string;
  onRefresh: () => Promise<void>;
  onUpdateStaff?: (uid: string, updates: StaffUpdatePayload) => Promise<void>;
  initialTab?: DistrictHubTab;
}

const SUB_STATUS_META: Record<DistrictSubmissionStatus, { si: string; en: string; cls: string }> = {
  submitted_to_district: {
    si: 'දිස්ත්‍රික් කාර්යාලයට යොමු කළා',
    en: 'Submitted to District',
    cls: 'text-sky-800 dark:text-sky-200 bg-sky-50 dark:bg-sky-950/60 border-sky-200 dark:border-sky-700',
  },
  under_district_review: {
    si: 'දිස්ත්‍රික් සමාලෝචනයේ පවතී',
    en: 'Under District Review',
    cls: 'text-indigo-800 dark:text-indigo-200 bg-indigo-50 dark:bg-indigo-950/60 border-indigo-200 dark:border-indigo-700',
  },
  district_accepted: {
    si: 'දිස්ත්‍රික් අනුමතයි',
    en: 'District Accepted',
    cls: 'text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-700',
  },
  returned_for_revision: {
    si: 'සංශෝධනය සඳහා ආපසු එවන ලදී',
    en: 'Returned for Revision',
    cls: 'text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-700',
  },
};

export const DistrictConsolidationWorkspace: React.FC<DistrictConsolidationWorkspaceProps> = ({
  identity,
  user,
  lang,
  officeDirectory,
  districtSubmissions,
  leaveEscalations,
  interOfficeTransfers,
  staffMembers,
  adminReportChapters,
  governancePlans,
  currentOfficeName,
  onRefresh,
  onUpdateStaff,
  initialTab,
}) => {
  const isDistrictLevel = identity.isDistrictOversight || identity.isSuperAdmin;
  const [activeTab, setActiveTab] = useState<DistrictHubTab>(
    initialTab || (isDistrictLevel ? 'consolidated' : 'submissions')
  );
  const [selectedDistrictFilter, setSelectedDistrictFilter] = useState<string>(identity.districtId || 'MATARA');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Submission Composer State (DS -> District)
  const [subType, setSubType] = useState<DistrictSubmissionType>('admin_report');
  const [subSourceKey, setSubSourceKey] = useState('');
  const [subTitle, setSubTitle] = useState('');
  const [subYear, setSubYear] = useState(String(new Date().getFullYear()));
  const [subPeriod, setSubPeriod] = useState('ANNUAL');
  const [subSummary, setSubSummary] = useState('');

  // Leave Escalation Composer State
  const [escOfficerUid, setEscOfficerUid] = useState(identity.staffProfile?.uid || '');
  const [escOfficerName, setEscOfficerName] = useState(identity.staffProfile?.displayName || '');
  const [escOfficerNic, setEscOfficerNic] = useState(identity.staffProfile?.nic || '');
  const [escOfficerDesig, setEscOfficerDesig] = useState(identity.staffProfile?.designation || 'Staff Officer');
  const [escLeaveType, setEscLeaveType] = useState('EXECUTIVE_SPECIAL');
  const [escStartDate, setEscStartDate] = useState('');
  const [escEndDate, setEscEndDate] = useState('');
  const [escDays, setEscDays] = useState('1');
  const [escReason, setEscReason] = useState('');
  const [escDsNote, setEscDsNote] = useState('Recommended & forwarded to District Secretary for formal approval.');

  // Transfer Composer State
  const [trfCategory, setTrfCategory] = useState<InterOfficeTransferCategory>('staff');
  const [trfTargetOfficeId, setTrfTargetOfficeId] = useState('');
  const [trfStaffUid, setTrfStaffUid] = useState('');
  const [trfSubjectName, setTrfSubjectName] = useState('');
  const [trfRefCode, setTrfRefCode] = useState('');
  const [trfDetails, setTrfDetails] = useState('');

  // Review / Inspection Modal State
  const [reviewSubTarget, setReviewSubTarget] = useState<DistrictSubmissionRecord | null>(null);
  const [reviewRemarks, setReviewRemarks] = useState('');
  const [reviewLeaveTarget, setReviewLeaveTarget] = useState<LeaveEscalationRecord | null>(null);
  const [reviewLeaveRemarks, setReviewLeaveRemarks] = useState('');
  const [stampPreview, setStampPreview] = useState<{
    verifyCode: string;
    officeName: string;
    officeId: string;
    districtId: string;
    docType: 'district_submission' | 'leave_escalation' | 'inter_office_transfer';
    docRef: string;
    docTitle: string;
    subjectName: string;
    approvedByName: string;
    approvedByDesignation: string;
    summaryNote?: string;
  } | null>(null);

  const actorName = identity.staffProfile?.displayName || user.displayName || 'Authorized Officer';
  const actorDesig = identity.staffProfile?.designation || (identity.isDistrictOversight ? 'District Secretariat Officer' : 'Divisional Secretariat Officer');

  const activeDistrictInfo = useMemo(
    () => getDistrictInfo(selectedDistrictFilter || identity.districtId),
    [selectedDistrictFilter, identity.districtId]
  );

  // Offices in active district
  const districtDsOffices = useMemo(() => {
    const inDist = officeDirectory.filter(
      (o) => o.districtId === activeDistrictInfo.id && o.officeType === 'divisional'
    );
    if (inDist.length === 0 && activeDistrictInfo.id === 'MATARA') {
      return [
        {
          id: 'MATARA_KS',
          officeCode: '18/6',
          officeType: 'divisional' as const,
          districtId: 'MATARA',
          provinceName: 'Southern Province',
          nameSi: 'මාතර කඩවත්සතර ප්‍රාදේශීය ලේකම් කාර්යාලය',
          nameEn: 'Matara Kadawathsathara Divisional Secretariat',
          nameTa: '',
          parentDistrictOfficeId: 'DIST_MATARA',
          gnDivisions: [],
          defaultTempPassword: 'DsUser@2026',
          status: 'active' as const,
          createdByUid: 'system',
        },
      ];
    }
    return inDist;
  }, [officeDirectory, activeDistrictInfo.id]);

  // Consolidated stats per DS Office
  const dsConsolidationRows = useMemo(() => {
    return districtDsOffices.map((ds) => {
      const subs = districtSubmissions.filter((s) => s.officeId === ds.id);
      const accepted = subs.filter((s) => s.status === 'district_accepted').length;
      const pending = subs.filter((s) => s.status === 'submitted_to_district').length;
      const returned = subs.filter((s) => s.status === 'returned_for_revision').length;
      const totalRows = subs.reduce((acc, s) => acc + (s.rowCount || 0), 0);
      const escPending = leaveEscalations.filter(
        (l) => l.officeId === ds.id && l.status === 'forwarded_to_district'
      ).length;
      return {
        office: ds,
        totalSubs: subs.length,
        accepted,
        pending,
        returned,
        totalRows,
        escPending,
      };
    });
  }, [districtDsOffices, districtSubmissions, leaveEscalations]);

  const handleSelectSubSource = (val: string) => {
    setSubSourceKey(val);
    if (!val) return;
    if (subType === 'admin_report') {
      const ch = adminReportChapters.find((c) => c.id === val || c.chapterNo === val);
      if (ch) {
        setSubTitle(`Ch ${ch.chapterNo}: ${ch.chapterTitle}`);
        setSubYear(ch.reportYear);
        setSubSummary(
          ch.narrativeText ||
            `${ch.divisionName} · ${ch.rows?.length || 0} rows compiled.`
        );
      }
    } else if (subType === 'governance_plan') {
      const modPlans = governancePlans.filter((p) => p.moduleId === val && p.planYear === subYear);
      setSubTitle(`${val.replace(/_/g, ' ').toUpperCase()} (${subYear})`);
      setSubSummary(
        `Compiled ${modPlans.length} plan rows for ${currentOfficeName}: ${modPlans
          .slice(0, 4)
          .map((p) => p.titleOrItem)
          .join('; ')}`
      );
    }
  };

  const handleSubmitToDistrict = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subTitle.trim()) return;
    setBusy(true);
    setToast(null);
    try {
      const verifyCode = generateStampVerifyCode('DSUB');
      let rowCount = 1;
      let payloadItems: Array<Record<string, string>> = [];
      let divName = 'All Divisions';

      if (subType === 'admin_report' && subSourceKey) {
        const ch = adminReportChapters.find((c) => c.id === subSourceKey || c.chapterNo === subSourceKey);
        if (ch) {
          rowCount = ch.rows?.length || 1;
          payloadItems = (ch.rows || []).slice(0, 60);
          divName = ch.divisionName || 'All Divisions';
        }
      } else if (subType === 'governance_plan' && subSourceKey) {
        const modPlans = governancePlans.filter((p) => p.moduleId === subSourceKey && p.planYear === subYear);
        rowCount = modPlans.length || 1;
        payloadItems = modPlans.slice(0, 60).map((p) => ({
          title: p.titleOrItem,
          division: p.divisionName,
          status: p.status,
          ...p.fields,
        }));
      }

      const subId = await createDistrictSubmission(
        {
          officeId: identity.officeId,
          officeName: currentOfficeName,
          districtId: identity.districtId,
          parentDistrictOfficeId: identity.parentDistrictOfficeId,
          submissionType: subType,
          referenceTitle: subTitle.trim(),
          reportYear: subYear,
          periodScope: subPeriod,
          divisionName: divName,
          payloadSummary: subSummary.trim() || subTitle.trim(),
          rowCount,
          payloadItems,
          qrVerifyCode: verifyCode,
        },
        user,
        actorName,
        actorDesig
      );

      await issueQrVerification(
        {
          verifyCode,
          officeId: identity.officeId,
          officeName: currentOfficeName,
          districtId: identity.districtId,
          docType: 'district_submission',
          docRef: subId,
          docTitle: subTitle.trim(),
          subjectName: currentOfficeName,
          approvedByDesignation: actorDesig,
          summaryNote: `Submitted to ${activeDistrictInfo.districtSecretariatEn} (${subYear})`,
        },
        user,
        actorName
      );

      await createAppNotification(
        {
          targetOfficeId: identity.parentDistrictOfficeId,
          targetDistrictId: identity.districtId,
          targetRole: 'district_secretary',
          category: 'district_submission',
          titleSi: `${currentOfficeName} වෙතින් නව වාර්තාවක් ලැබුණි`,
          titleEn: `New Report Submission from ${currentOfficeName}`,
          messageSi: `${subTitle.trim()} (${subYear}) — QR කේතය: ${verifyCode}`,
          messageEn: `${subTitle.trim()} (${subYear}) — QR Code: ${verifyCode}`,
          linkView: 'district_hub',
          refId: subId,
        },
        user,
        actorName
      );

      await logAuditAction({
        user,
        identity,
        action: 'SUBMIT_TO_DISTRICT',
        targetType: 'district_submissions',
        targetId: subId,
        details: `Submitted "${subTitle.trim()}" (${subYear}) to ${identity.parentDistrictOfficeId} · QR ${verifyCode}`,
      });

      setSubTitle('');
      setSubSummary('');
      setSubSourceKey('');
      setToast({
        type: 'ok',
        text: t(
          lang,
          `දිස්ත්‍රික් ලේකම් කාර්යාලයට සාර්ථකව යොමු කර QR මුද්‍රාව (${verifyCode}) නිකුත් කරන ලදී.`,
          `Submitted to District Secretariat with QR Seal (${verifyCode}).`,
          `மாவட்ட செயலகத்திற்கு அனுப்பப்பட்டது (${verifyCode}).`
        ),
      });
      await onRefresh();
    } catch (err) {
      setToast({ type: 'err', text: err instanceof Error ? err.message : 'Submission failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleReviewSubmission = async (status: DistrictSubmissionStatus) => {
    if (!reviewSubTarget) return;
    setBusy(true);
    try {
      const nextCode =
        status === 'district_accepted'
          ? generateStampVerifyCode('DISTOK')
          : reviewSubTarget.qrVerifyCode || generateStampVerifyCode('DSUB');

      await reviewDistrictSubmission(
        reviewSubTarget.id,
        status,
        reviewRemarks.trim(),
        nextCode,
        user,
        actorName
      );

      if (status === 'district_accepted') {
        await issueQrVerification(
          {
            verifyCode: nextCode,
            officeId: identity.officeId,
            officeName: currentOfficeName,
            districtId: reviewSubTarget.districtId,
            docType: 'district_submission',
            docRef: reviewSubTarget.id,
            docTitle: `District Accepted: ${reviewSubTarget.referenceTitle}`,
            subjectName: reviewSubTarget.officeName,
            approvedByDesignation: actorDesig,
            summaryNote: reviewRemarks.trim() || 'Accepted by District Secretariat',
          },
          user,
          actorName
        );
      }

      await createAppNotification(
        {
          targetOfficeId: reviewSubTarget.officeId,
          targetDistrictId: reviewSubTarget.districtId,
          category: 'district_submission',
          titleSi:
            status === 'district_accepted'
              ? `දිස්ත්‍රික් කාර්යාලය වාර්තාව අනුමත කළේය`
              : `වාර්තාව සංශෝධනය සඳහා ආපසු එවන ලදී`,
          titleEn:
            status === 'district_accepted'
              ? `District Secretariat Accepted Submission`
              : `Submission Returned for Revision`,
          messageSi: `${reviewSubTarget.referenceTitle} — ${reviewRemarks.trim() || nextCode}`,
          messageEn: `${reviewSubTarget.referenceTitle} — ${reviewRemarks.trim() || nextCode}`,
          linkView: 'district_hub',
          refId: reviewSubTarget.id,
        },
        user,
        actorName
      );

      await logAuditAction({
        user,
        identity,
        action: status === 'district_accepted' ? 'DISTRICT_ACCEPT_SUBMISSION' : 'DISTRICT_RETURN_SUBMISSION',
        targetType: 'district_submissions',
        targetId: reviewSubTarget.id,
        details: `${status} · ${reviewSubTarget.referenceTitle} · ${reviewRemarks.trim()}`,
      });

      setReviewSubTarget(null);
      setReviewRemarks('');
      setToast({
        type: 'ok',
        text: t(lang, 'දිස්ත්‍රික් සමාලෝචන තීරණය සටහන් කරන ලදී.', 'District review recorded.', 'பதிவு செய்யப்பட்டது.'),
      });
      await onRefresh();
    } catch (err) {
      setToast({ type: 'err', text: err instanceof Error ? err.message : 'Review failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitLeaveEscalation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!escOfficerName.trim() || !escStartDate || !escEndDate) return;
    setBusy(true);
    setToast(null);
    try {
      const verifyCode = generateStampVerifyCode('LVDS');
      const id = await createLeaveEscalation(
        {
          officeId: identity.officeId,
          officeName: currentOfficeName,
          districtId: identity.districtId,
          parentDistrictOfficeId: identity.parentDistrictOfficeId,
          officerUid: escOfficerUid || undefined,
          officerName: escOfficerName.trim(),
          officerNic: escOfficerNic.trim(),
          officerDesignation: escOfficerDesig.trim(),
          leaveType: escLeaveType,
          startDate: escStartDate,
          endDate: escEndDate,
          workingDays: Number(escDays) || 1,
          reason: escReason.trim(),
          dsRecommendationNote: escDsNote.trim(),
          qrVerifyCode: verifyCode,
        },
        user,
        actorName
      );

      await issueQrVerification(
        {
          verifyCode,
          officeId: identity.officeId,
          officeName: currentOfficeName,
          districtId: identity.districtId,
          docType: 'leave_escalation',
          docRef: id,
          docTitle: `Leave Forwarding (${escLeaveType})`,
          subjectName: escOfficerName.trim(),
          approvedByDesignation: actorDesig,
          summaryNote: `${escStartDate} to ${escEndDate} (${escDays}d) — ${escDsNote.trim()}`,
        },
        user,
        actorName
      );

      await createAppNotification(
        {
          targetOfficeId: identity.parentDistrictOfficeId,
          targetDistrictId: identity.districtId,
          targetRole: 'district_secretary',
          category: 'leave_escalation',
          titleSi: `${currentOfficeName} — නිවාඩු අනුමැතිය සඳහා යොමු කිරීමකි`,
          titleEn: `Leave Escalation from ${currentOfficeName}`,
          messageSi: `${escOfficerName.trim()} (${escLeaveType}, ${escStartDate} – ${escEndDate})`,
          messageEn: `${escOfficerName.trim()} (${escLeaveType}, ${escStartDate} – ${escEndDate})`,
          linkView: 'district_hub',
          refId: id,
        },
        user,
        actorName
      );

      setEscReason('');
      setToast({
        type: 'ok',
        text: t(
          lang,
          `නිවාඩු ඉල්ලීම දිස්ත්‍රික් ලේකම් කාර්යාලයට යොමු කළේය (QR: ${verifyCode}).`,
          `Leave escalated to District Secretariat (QR: ${verifyCode}).`,
          `விடுமுறை மாவட்ட செயலகத்திற்கு அனுப்பப்பட்டது (${verifyCode}).`
        ),
      });
      await onRefresh();
    } catch (err) {
      setToast({ type: 'err', text: err instanceof Error ? err.message : 'Leave forwarding failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleReviewLeaveEscalation = async (status: 'district_approved' | 'district_returned' | 'district_rejected') => {
    if (!reviewLeaveTarget) return;
    setBusy(true);
    try {
      const nextCode =
        status === 'district_approved'
          ? generateStampVerifyCode('LVOK')
          : reviewLeaveTarget.qrVerifyCode || generateStampVerifyCode('LVDS');

      await reviewLeaveEscalation(
        reviewLeaveTarget.id,
        status,
        reviewLeaveRemarks.trim(),
        nextCode,
        user,
        actorName
      );

      if (status === 'district_approved') {
        await issueQrVerification(
          {
            verifyCode: nextCode,
            officeId: identity.officeId,
            officeName: currentOfficeName,
            districtId: reviewLeaveTarget.districtId,
            docType: 'leave_escalation',
            docRef: reviewLeaveTarget.id,
            docTitle: `District Approved Leave (${reviewLeaveTarget.leaveType})`,
            subjectName: reviewLeaveTarget.officerName,
            approvedByDesignation: actorDesig,
            summaryNote: `${reviewLeaveTarget.startDate} to ${reviewLeaveTarget.endDate} · ${reviewLeaveRemarks.trim()}`,
          },
          user,
          actorName
        );
      }

      await createAppNotification(
        {
          targetOfficeId: reviewLeaveTarget.officeId,
          targetDistrictId: reviewLeaveTarget.districtId,
          category: 'leave_escalation',
          titleSi:
            status === 'district_approved'
              ? `දිස්ත්‍රික් ලේකම් නිවාඩුව අනුමත කළේය`
              : `නිවාඩු ඉල්ලීම පිළිබඳ දිස්ත්‍රික් තීරණය`,
          titleEn:
            status === 'district_approved'
              ? `District Approved Leave Escalation`
              : `District Leave Decision Updated`,
          messageSi: `${reviewLeaveTarget.officerName} (${reviewLeaveTarget.startDate} – ${reviewLeaveTarget.endDate})`,
          messageEn: `${reviewLeaveTarget.officerName} (${reviewLeaveTarget.startDate} – ${reviewLeaveTarget.endDate})`,
          linkView: 'district_hub',
          refId: reviewLeaveTarget.id,
        },
        user,
        actorName
      );

      setReviewLeaveTarget(null);
      setReviewLeaveRemarks('');
      setToast({
        type: 'ok',
        text: t(lang, 'දිස්ත්‍රික් නිවාඩු තීරණය සුරකින ලදී.', 'District leave decision saved.', 'விடுமுறை முடிவு சேமிக்கப்பட்டது.'),
      });
      await onRefresh();
    } catch (err) {
      setToast({ type: 'err', text: err instanceof Error ? err.message : 'Decision failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trfTargetOfficeId || !trfSubjectName.trim()) return;
    setBusy(true);
    setToast(null);
    try {
      const targetEntry = officeDirectory.find((o) => o.id === trfTargetOfficeId);
      const targetName = targetEntry
        ? lang === 'si'
          ? targetEntry.nameSi
          : targetEntry.nameEn
        : trfTargetOfficeId;
      const verifyCode = generateStampVerifyCode('TRF');

      const trfId = await createInterOfficeTransfer(
        {
          transferCategory: trfCategory,
          sourceOfficeId: identity.officeId,
          sourceOfficeName: currentOfficeName,
          targetOfficeId: trfTargetOfficeId,
          targetOfficeName: targetName,
          districtId: targetEntry?.districtId || identity.districtId,
          subjectName: trfSubjectName.trim(),
          referenceCode: trfRefCode.trim() || verifyCode,
          details: `${trfStaffUid ? `[UID:${trfStaffUid}] ` : ''}${trfDetails.trim()}`,
          qrVerifyCode: verifyCode,
        },
        user,
        actorName
      );

      await issueQrVerification(
        {
          verifyCode,
          officeId: identity.officeId,
          officeName: currentOfficeName,
          districtId: identity.districtId,
          docType: 'inter_office_transfer',
          docRef: trfId,
          docTitle: `Inter-Office Transfer (${trfCategory})`,
          subjectName: trfSubjectName.trim(),
          approvedByDesignation: actorDesig,
          summaryNote: `${currentOfficeName} → ${targetName}`,
        },
        user,
        actorName
      );

      await createAppNotification(
        {
          targetOfficeId: trfTargetOfficeId,
          targetDistrictId: targetEntry?.districtId || identity.districtId,
          category: 'transfer',
          titleSi: `${currentOfficeName} වෙතින් කාර්යාල මාරුවීමක් ලැබුණි`,
          titleEn: `Incoming Transfer from ${currentOfficeName}`,
          messageSi: `${trfSubjectName.trim()} · ${verifyCode}`,
          messageEn: `${trfSubjectName.trim()} · ${verifyCode}`,
          linkView: 'district_hub',
          refId: trfId,
        },
        user,
        actorName
      );

      setTrfSubjectName('');
      setTrfRefCode('');
      setTrfDetails('');
      setTrfStaffUid('');
      setToast({
        type: 'ok',
        text: t(
          lang,
          `කාර්යාල මාරු ලේඛනය (${verifyCode}) යොමු කරන ලදී.`,
          `Inter-office transfer issued (${verifyCode}).`,
          `இடமாற்றம் அனுப்பப்பட்டது (${verifyCode}).`
        ),
      });
      await onRefresh();
    } catch (err) {
      setToast({ type: 'err', text: err instanceof Error ? err.message : 'Transfer failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleActionTransfer = async (trf: InterOfficeTransferRecord, nextStatus: 'accepted' | 'rejected') => {
    setBusy(true);
    try {
      await actionInterOfficeTransfer(trf.id, nextStatus, user, actorName);
      if (nextStatus === 'accepted' && trf.transferCategory === 'staff' && onUpdateStaff) {
        const uidMatch = /\[UID:([^\]]+)\]/.exec(trf.details || '');
        const staffUid = uidMatch?.[1];
        if (staffUid && (identity.isSuperAdmin || identity.isSystemAdmin || identity.isDistrictOversight)) {
          await onUpdateStaff(staffUid, {
            officeId: trf.targetOfficeId,
            districtId: trf.districtId,
          });
        }
      }
      await createAppNotification(
        {
          targetOfficeId: trf.sourceOfficeId,
          targetDistrictId: trf.districtId,
          category: 'transfer',
          titleSi:
            nextStatus === 'accepted'
              ? `${trf.targetOfficeName} මාරුවීම භාරගත්තේය`
              : `${trf.targetOfficeName} මාරුවීම ප්‍රතික්ෂේප කළේය`,
          titleEn: `Transfer ${nextStatus.toUpperCase()} by ${trf.targetOfficeName}`,
          messageSi: `${trf.subjectName} (${trf.referenceCode})`,
          messageEn: `${trf.subjectName} (${trf.referenceCode})`,
          linkView: 'district_hub',
          refId: trf.id,
        },
        user,
        actorName
      );
      await onRefresh();
    } catch (err) {
      setToast({ type: 'err', text: err instanceof Error ? err.message : 'Transfer action failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleExportConsolidatedExcel = () => {
    exportRowsToExcelXlsx({
      filename: `District_Consolidation_${activeDistrictInfo.id}_${new Date().toISOString().slice(0, 10)}`,
      sheetName: 'District Matrix',
      headers: [
        'Office Code',
        'Divisional Secretariat (SI)',
        'Divisional Secretariat (EN)',
        'Submitted Reports',
        'District Accepted',
        'Pending Review',
        'Returned',
        'Compiled Rows',
        'Pending Leave Escalations',
      ],
      rows: dsConsolidationRows.map((r) => [
        r.office.officeCode,
        r.office.nameSi,
        r.office.nameEn,
        r.totalSubs,
        r.accepted,
        r.pending,
        r.returned,
        r.totalRows,
        r.escPending,
      ]),
    });
  };

  const handleExportConsolidatedWord = () => {
    exportRowsToWordDoc({
      filename: `District_Consolidated_Report_${activeDistrictInfo.id}`,
      officeTitle: activeDistrictInfo.districtSecretariatSi,
      sectionTitle: `${activeDistrictInfo.nameSi} දිස්ත්‍රික් සංයුක්ත ප්‍රගති වාර්තාව (District Consolidation)`,
      subtitle: `${activeDistrictInfo.provinceEn} · ${dsConsolidationRows.length} Divisional Secretariats`,
      headers: [
        'Code',
        'Divisional Secretariat',
        'Submitted',
        'Accepted',
        'Pending',
        'Returned',
        'Total Rows',
      ],
      rows: dsConsolidationRows.map((r) => [
        r.office.officeCode,
        `${r.office.nameSi} (${r.office.nameEn})`,
        r.totalSubs,
        r.accepted,
        r.pending,
        r.returned,
        r.totalRows,
      ]),
    });
  };

  const targetTransferOffices = useMemo(() => {
    if (officeDirectory.length > 0) {
      return officeDirectory.filter((o) => o.id !== identity.officeId);
    }
    return SRI_LANKA_DISTRICTS_25.map((d) => ({
      id: d.districtSecretariatId,
      nameSi: d.districtSecretariatSi,
      nameEn: d.districtSecretariatEn,
      districtId: d.id,
      officeCode: d.codePrefix,
    }));
  }, [officeDirectory, identity.officeId]);

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="glass-surface rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-900/10 dark:bg-emerald-400/15 text-emerald-800 dark:text-emerald-200 shrink-0">
            <Landmark className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-extrabold text-slate-950 dark:text-white">
              {t(
                lang,
                'දිස්ත්‍රික් හා කාර්යාල අතර සම්බන්ධීකරණ මධ්‍යස්ථානය (District & Inter-Office Hub)',
                'Island-Wide District Secretariat & Inter-Office Hub',
                'மாவட்ட செயலக மற்றும் அலுவலகங்களுக்கு இடையிலான மையம்'
              )}
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              {currentOfficeName} ·{' '}
              <span className="font-mono font-semibold text-emerald-800 dark:text-emerald-300">
                {identity.officeId}
              </span>{' '}
              →{' '}
              <span>
                {lang === 'si' ? activeDistrictInfo.districtSecretariatSi : activeDistrictInfo.districtSecretariatEn}
              </span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {identity.isSuperAdmin && (
            <select
              value={selectedDistrictFilter}
              onChange={(e) => setSelectedDistrictFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
            >
              {SRI_LANKA_DISTRICTS_25.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.nameSi} ({d.nameEn})
                </option>
              ))}
            </select>
          )}
          <div className="inline-flex flex-wrap gap-1.5">
            {(
              [
                ['consolidated', Landmark, t(lang, 'දිස්ත්‍රික් ඒකාබද්ධ ප්‍රගතිය', 'District Matrix', 'மாவட்ட சுருக்கம்')],
                ['submissions', Send, t(lang, `වාර්තා යැවීම (${districtSubmissions.length})`, `Reports (${districtSubmissions.length})`, 'அறிக்கைகள்')],
                ['leave_escalations', CalendarCheck, t(lang, `දිස්ත්‍රික් නිවාඩු (${leaveEscalations.length})`, `Leave Forwarding (${leaveEscalations.length})`, 'விடுமுறை')],
                ['transfers', ArrowRightLeft, t(lang, `කාර්යාල මාරුවීම් (${interOfficeTransfers.length})`, `Transfers (${interOfficeTransfers.length})`, 'இடமாற்றங்கள்')],
              ] as Array<[DistrictHubTab, React.FC<{ className?: string }>, string]>
            ).map(([tabKey, IconComp, label]) => (
              <button
                key={tabKey}
                type="button"
                onClick={() => setActiveTab(tabKey)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  activeTab === tabKey
                    ? 'bg-emerald-900 dark:bg-emerald-600 text-white shadow-sm'
                    : 'bg-white/75 dark:bg-slate-900/75 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700'
                }`}
              >
                <IconComp className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {toast && (
        <div
          className={`rounded-2xl px-4 py-3 text-xs font-medium flex items-center justify-between gap-2 ${
            toast.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-700 text-emerald-900 dark:text-emerald-100'
              : 'bg-rose-50 dark:bg-rose-950/70 border border-rose-200 dark:border-rose-700 text-rose-900 dark:text-rose-200'
          }`}
        >
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* TAB 1: CONSOLIDATED DISTRICT MATRIX */}
      {activeTab === 'consolidated' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="glass-surface rounded-2xl p-4">
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {t(lang, 'දිස්ත්‍රික් ප්‍රාදේශීය ලේකම් කාර්යාල', 'DS Offices in District', 'பிரதேச செயலகங்கள்')}
              </p>
              <p className="text-2xl font-extrabold text-slate-950 dark:text-white mt-1 tabular-nums">
                {districtDsOffices.length}
              </p>
            </div>
            <div className="glass-surface rounded-2xl p-4">
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {t(lang, 'ලැබුණු මුළු වාර්තා', 'District Submissions', 'அறிக்கைகள்')}
              </p>
              <p className="text-2xl font-extrabold text-sky-700 dark:text-sky-300 mt-1 tabular-nums">
                {districtSubmissions.length}
              </p>
            </div>
            <div className="glass-surface rounded-2xl p-4">
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {t(lang, 'අනුමැතියට ඇති නිවාඩු', 'Pending Leave Escalations', 'நிலுவை விடுமுறைகள்')}
              </p>
              <p className="text-2xl font-extrabold text-amber-700 dark:text-amber-300 mt-1 tabular-nums">
                {leaveEscalations.filter((l) => l.status === 'forwarded_to_district').length}
              </p>
            </div>
            <div className="glass-surface rounded-2xl p-4">
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {t(lang, 'ක්‍රියාත්මක කාර්යාල මාරුවීම්', 'Pending Transfers', 'நிலுவை இடமாற்றங்கள்')}
              </p>
              <p className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-300 mt-1 tabular-nums">
                {interOfficeTransfers.filter((tr) => tr.status === 'pending_acceptance').length}
              </p>
            </div>
          </div>

          <div className="glass-surface rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-950 dark:text-white">
                  {activeDistrictInfo.districtSecretariatSi} · {t(lang, 'ප්‍රාදේශීය ලේකම් කාර්යාල ප්‍රගති වගුව', 'Divisional Secretariat Consolidation Matrix', 'மாவட்ட ஒருங்கிணைப்பு')}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {t(
                    lang,
                    'සෑම ප්‍රාදේශීය ලේකම් කාර්යාලයකම ඉදිරිපත් කිරීම් හා නිවාඩු තත්ත්වය එක් වගුවකින් පරීක්ෂා කර සංයුක්ත වාර්තා බාගත කරන්න.',
                    'Inspect submission progress per Divisional Secretariat and export consolidated district reports.',
                    'அனைத்து பிரதேச செயலகங்களின் அறிக்கைகளையும் ஒரே இடத்தில் பார்க்கலாம்.'
                  )}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportConsolidatedExcel}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Excel (.xlsx)</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportConsolidatedWord}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Word (.doc)</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-900/90 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-200">
                    <th className="p-3">කේතය / Code</th>
                    <th className="p-3">ප්‍රාදේශීය ලේකම් කාර්යාලය (Divisional Secretariat)</th>
                    <th className="p-3 text-right">වාර්තා (Subs)</th>
                    <th className="p-3 text-right">අනුමත (Accepted)</th>
                    <th className="p-3 text-right">පොරොත්තු (Pending)</th>
                    <th className="p-3 text-right">පේළි (Rows)</th>
                    <th className="p-3 text-right">නිවාඩු (Leave)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {dsConsolidationRows.map((row) => (
                    <tr key={row.office.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/50">
                      <td className="p-3 font-mono font-bold tabular-nums text-emerald-800 dark:text-emerald-300">
                        {row.office.officeCode}
                      </td>
                      <td className="p-3">
                        <div className="font-semibold text-slate-900 dark:text-white">{row.office.nameSi}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">{row.office.nameEn}</div>
                      </td>
                      <td className="p-3 text-right font-mono tabular-nums font-bold">{row.totalSubs}</td>
                      <td className="p-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-300 font-bold">{row.accepted}</td>
                      <td className="p-3 text-right font-mono tabular-nums text-amber-700 dark:text-amber-300 font-bold">{row.pending}</td>
                      <td className="p-3 text-right font-mono tabular-nums">{row.totalRows}</td>
                      <td className="p-3 text-right font-mono tabular-nums">{row.escPending}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: REPORT & PLAN SUBMISSIONS */}
      {activeTab === 'submissions' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <form onSubmit={handleSubmitToDistrict} className="glass-surface rounded-2xl p-5 space-y-3.5 h-fit">
            <h2 className="text-sm font-bold text-slate-950 dark:text-white flex items-center gap-2">
              <Send className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              <span>{t(lang, 'දිස්ත්‍රික් ලේකම් කාර්යාලයට වාර්තා යවන්න', 'Submit Report / Plan to District', 'மாவட்டத்திற்கு அறிக்கை அனுப்பு')}</span>
            </h2>
            <p className="text-[11px] text-slate-600 dark:text-slate-300">
              {t(
                lang,
                'වාර්ෂික පාලන වාර්තා පරිච්ඡේද, ක්‍රියාකාරී සැලසුම් හෝ ප්‍රගති වාර්තා QR මුද්‍රාවක් සමඟ දිස්ත්‍රික් ලේකම් කාර්යාලයට යොමු කරන්න.',
                'Send compiled Admin Report chapters or Governance Plans to your parent District Secretariat with an automatic QR seal.',
                'அறிக்கைகள் மற்றும் திட்டங்களை QR முத்திரையுடன் மாவட்ட செயலகத்திற்கு அனுப்பவும்.'
              )}
            </p>

            <div>
              <label className="block text-[11px] font-semibold mb-1">{t(lang, 'වාර්තා වර්ගය', 'Submission Type', 'வகை')}</label>
              <select
                value={subType}
                onChange={(e) => {
                  setSubType(e.target.value as DistrictSubmissionType);
                  setSubSourceKey('');
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              >
                <option value="admin_report">{t(lang, 'වාර්ෂික පාලන වාර්තා පරිච්ඡේදය (Admin Report)', 'Annual Admin Report Chapter', 'நிர்வாக அறிக்கை')}</option>
                <option value="governance_plan">{t(lang, 'පාලන හා මානව සම්පත් සැලැස්ම (Governance/HR Plan)', 'Governance / HR Plan Module', 'ஆளுமைத் திட்டம்')}</option>
                <option value="progress_summary">{t(lang, 'මාසික / කාර්තු ප්‍රගති සාරාංශය (Progress Summary)', 'Progress Summary Report', 'முன்னேற்ற அறிக்கை')}</option>
              </select>
            </div>

            {subType === 'admin_report' && adminReportChapters.length > 0 && (
              <div>
                <label className="block text-[11px] font-semibold mb-1">{t(lang, 'සුරැකි පරිච්ඡේදයක් තෝරන්න', 'Load Saved Chapter (Optional)', 'அத்தியாயம்')}</label>
                <select
                  value={subSourceKey}
                  onChange={(e) => handleSelectSubSource(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                >
                  <option value="">-- Manual / Custom --</option>
                  {adminReportChapters.map((ch) => (
                    <option key={ch.id} value={ch.id}>
                      Ch {ch.chapterNo} ({ch.reportYear}) · {ch.chapterTitle}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {subType === 'governance_plan' && (
              <div>
                <label className="block text-[11px] font-semibold mb-1">{t(lang, 'සැලසුම් මොඩියුලය තෝරන්න', 'Select Plan Module (Optional)', 'திட்ட தொகுதி')}</label>
                <select
                  value={subSourceKey}
                  onChange={(e) => handleSelectSubSource(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                >
                  <option value="">-- Manual / Custom --</option>
                  <option value="action_plan">Action Plan</option>
                  <option value="strategic_plan">Strategic Plan</option>
                  <option value="activity_plan">Activity Plan</option>
                  <option value="procurement_plan">Procurement Plan</option>
                  <option value="hr_plan_cadre">HR Plan Form 1 (Cadre)</option>
                  <option value="hr_plan_3d_gap">HR Plan Form 2 (3D Gap)</option>
                  <option value="hr_plan_priority">HR Plan Form 3 (Priority)</option>
                </select>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-semibold mb-1">{t(lang, 'මාතෘකාව (Reference Title) *', 'Reference Title *', 'தலைப்பு *')}</label>
              <input
                type="text"
                required
                value={subTitle}
                onChange={(e) => setSubTitle(e.target.value)}
                placeholder="e.g. 2026 Q2 Progress & Admin Report Ch 01"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold mb-1">{t(lang, 'වර්ෂය', 'Year', 'ஆண்டு')}</label>
                <input
                  type="text"
                  required
                  value={subYear}
                  onChange={(e) => setSubYear(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">{t(lang, 'කාලසීමාව', 'Period', 'காலம்')}</label>
                <select
                  value={subPeriod}
                  onChange={(e) => setSubPeriod(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                >
                  <option value="ANNUAL">Annual</option>
                  <option value="Q1">Q1</option>
                  <option value="Q2">Q2</option>
                  <option value="Q3">Q3</option>
                  <option value="Q4">Q4</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold mb-1">{t(lang, 'සාරාංශය / විස්තරය', 'Executive Summary', 'சுருக்கம்')}</label>
              <textarea
                rows={3}
                value={subSummary}
                onChange={(e) => setSubSummary(e.target.value)}
                placeholder={t(lang, 'දිස්ත්‍රික් ලේකම් කාර්යාලයට දැනුම් දෙන ප්‍රධාන කරුණු...', 'Key summary notes for District Secretariat...', 'சுருக்கம்...')}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              <QrCode className="w-4 h-4" />
              <span>{busy ? t(lang, 'යොමු කරමින්...', 'Submitting...', 'அனுப்புகிறது...') : t(lang, 'QR මුද්‍රාව සමඟ දිස්ත්‍රික්කයට යොමු කරන්න', 'Submit with QR Stamp', 'QR உடன் அனுப்பு')}</span>
            </button>
          </form>

          <div className="lg:col-span-2 glass-surface rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-950 dark:text-white">
              {t(lang, 'දිස්ත්‍රික් වාර්තා ඉදිරිපත් කිරීම් ලේඛනය', 'District Report & Plan Queue', 'அறிக்கை வரிசை')}
            </h3>

            {districtSubmissions.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">
                {t(lang, 'තවමත් දිස්ත්‍රික් වාර්තා ඉදිරිපත් කර නොමැත.', 'No district submissions recorded yet.', 'அறிக்கைகள் இல்லை.')}
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
                {districtSubmissions.map((sub) => {
                  const meta = SUB_STATUS_META[sub.status] || SUB_STATUS_META.submitted_to_district;
                  return (
                    <div key={sub.id} className="p-4 space-y-2">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-xs text-slate-950 dark:text-white">
                              {sub.referenceTitle}
                            </span>
                            <span className={`px-2 py-0.5 text-[10px] font-bold rounded border ${meta.cls}`}>
                              {lang === 'si' ? meta.si : meta.en}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                            {sub.officeName} · {sub.reportYear} ({sub.periodScope}) · {sub.rowCount} rows ·{' '}
                            <span className="font-mono font-semibold tabular-nums">QR: {sub.qrVerifyCode || '—'}</span>
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          {sub.qrVerifyCode && (
                            <button
                              type="button"
                              onClick={() =>
                                setStampPreview({
                                  verifyCode: sub.qrVerifyCode || '',
                                  officeName: sub.officeName,
                                  officeId: sub.officeId,
                                  districtId: sub.districtId,
                                  docType: 'district_submission',
                                  docRef: sub.id,
                                  docTitle: sub.referenceTitle,
                                  subjectName: sub.officeName,
                                  approvedByName: sub.reviewedByName || sub.submittedByName,
                                  approvedByDesignation: sub.reviewedByName ? 'District Secretariat' : sub.submittedByDesignation,
                                  summaryNote: sub.reviewRemarks || sub.payloadSummary,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-[11px] font-semibold cursor-pointer"
                            >
                              <QrCode className="w-3.5 h-3.5" />
                              <span>QR</span>
                            </button>
                          )}
                          {isDistrictLevel && sub.status === 'submitted_to_district' && (
                            <button
                              type="button"
                              onClick={() => {
                                setReviewSubTarget(sub);
                                setReviewRemarks('');
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-[11px] font-bold cursor-pointer"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" />
                              <span>{t(lang, 'සමාලෝචනය / අනුමත කරන්න', 'Review', 'பரிசீலி')}</span>
                            </button>
                          )}
                        </div>
                      </div>
                      {sub.payloadSummary && (
                        <p className="text-xs text-slate-700 dark:text-slate-300 line-clamp-2">{sub.payloadSummary}</p>
                      )}
                      {sub.reviewRemarks && (
                        <p className="text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
                          {t(lang, 'දිස්ත්‍රික් සටහන:', 'District Note:', 'குறிப்பு:')} {sub.reviewRemarks} ({sub.reviewedByName})
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: LEAVE FORWARDING (DS -> DISTRICT) */}
      {activeTab === 'leave_escalations' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <form onSubmit={handleSubmitLeaveEscalation} className="glass-surface rounded-2xl p-5 space-y-3 h-fit">
            <h2 className="text-sm font-bold text-slate-950 dark:text-white flex items-center gap-2">
              <CalendarCheck className="w-4 h-4 text-sky-700 dark:text-sky-400" />
              <span>{t(lang, 'දිස්ත්‍රික් ලේකම් වෙත නිවාඩු යොමු කිරීම', 'Forward Leave to District Secretary', 'மாவட்ட செயலாளருக்கு விடுமுறை அனுப்பு')}</span>
            </h2>
            <p className="text-[11px] text-slate-600 dark:text-slate-300">
              {t(
                lang,
                'මාණ්ඩලික නිලධාරීන්ගේ, විශේෂ, විදේශ හෝ අධ්‍යයන නිවාඩු ප්‍රාදේශීය ලේකම් නිර්දේශය සමඟ දිස්ත්‍රික් ලේකම් කාර්යාලයේ අනුමැතියට යවන්න.',
                'Escalate Executive, Special, Foreign, Study, or Long Medical leave to District Secretary / GA via unified Firestore.',
                'விசேட மற்றும் நிறைவேற்று விடுமுறைகளை மாவட்ட செயலாளருக்கு அனுப்பவும்.'
              )}
            </p>

            {staffMembers.length > 0 && (
              <div>
                <label className="block text-[11px] font-semibold mb-1">{t(lang, 'නිලධාරියා තෝරන්න', 'Select Staff Officer', 'அதிகாரி')}</label>
                <select
                  value={escOfficerUid}
                  onChange={(e) => {
                    const uid = e.target.value;
                    setEscOfficerUid(uid);
                    const st = staffMembers.find((m) => m.uid === uid);
                    if (st) {
                      setEscOfficerName(st.displayName);
                      setEscOfficerNic(st.nic || '');
                      setEscOfficerDesig(st.designation || '');
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                >
                  <option value="">-- Enter Manually --</option>
                  {staffMembers.map((m) => (
                    <option key={m.uid} value={m.uid}>
                      {m.displayName} ({m.nic || m.designation})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold mb-1">{t(lang, 'නම *', 'Officer Name *', 'பெயர் *')}</label>
                <input
                  type="text"
                  required
                  value={escOfficerName}
                  onChange={(e) => setEscOfficerName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">NIC *</label>
                <input
                  type="text"
                  required
                  value={escOfficerNic}
                  onChange={(e) => setEscOfficerNic(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold mb-1">{t(lang, 'තනතුර', 'Designation', 'பதவி')}</label>
                <input
                  type="text"
                  required
                  value={escOfficerDesig}
                  onChange={(e) => setEscOfficerDesig(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">{t(lang, 'නිවාඩු වර්ගය', 'Leave Category', 'விடுமுறை வகை')}</label>
                <select
                  value={escLeaveType}
                  onChange={(e) => setEscLeaveType(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                >
                  <option value="EXECUTIVE_SPECIAL">Executive / DS Leave</option>
                  <option value="FOREIGN_LEAVE">Foreign Leave (විදේශ නිවාඩු)</option>
                  <option value="STUDY_LEAVE">Study Leave (අධ්‍යයන නිවාඩු)</option>
                  <option value="SPECIAL_MEDICAL">Special Medical / Accident Leave</option>
                  <option value="NO_PAY">No-Pay Leave (වැටුප් රහිත)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] font-semibold mb-1">{t(lang, 'ආරම්භ දිනය *', 'From *', 'தொடக்கம் *')}</label>
                <input
                  type="date"
                  required
                  value={escStartDate}
                  onChange={(e) => setEscStartDate(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">{t(lang, 'අවසන් දිනය *', 'To *', 'முடிவு *')}</label>
                <input
                  type="date"
                  required
                  value={escEndDate}
                  onChange={(e) => setEscEndDate(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">{t(lang, 'දින ගණන', 'Days', 'நாட்கள்')}</label>
                <input
                  type="text"
                  required
                  value={escDays}
                  onChange={(e) => setEscDays(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold mb-1">{t(lang, 'හේතුව', 'Reason', 'காரணம்')}</label>
              <textarea
                rows={2}
                required
                value={escReason}
                onChange={(e) => setEscReason(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold mb-1">{t(lang, 'ප්‍රාදේශීය ලේකම් නිර්දේශය', 'DS Recommendation Note', 'பரிந்துரை')}</label>
              <input
                type="text"
                value={escDsNote}
                onChange={(e) => setEscDsNote(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              <Send className="w-4 h-4" />
              <span>{busy ? t(lang, 'යොමු කරමින්...', 'Sending...', 'அனுப்புகிறது...') : t(lang, 'දිස්ත්‍රික් ලේකම් වෙත යොමු කරන්න', 'Forward to District', 'மாவட்டத்திற்கு அனுப்பு')}</span>
            </button>
          </form>

          <div className="lg:col-span-2 glass-surface rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-950 dark:text-white">
              {t(lang, 'දිස්ත්‍රික් නිවාඩු යොමු කිරීම් (Leave Escalations)', 'District Leave Escalation Register', 'மாவட்ட விடுமுறை பதிவேடு')}
            </h3>

            {leaveEscalations.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">
                {t(lang, 'දිස්ත්‍රික් නිවාඩු යොමු කිරීම් තවම නොමැත.', 'No escalated leave records yet.', 'பதிவுகள் இல்லை.')}
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
                {leaveEscalations.map((lv) => (
                  <div key={lv.id} className="p-4 space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-slate-950 dark:text-white">
                          {lv.officerName} <span className="font-mono text-slate-500">({lv.officerNic})</span> · {lv.officerDesignation}
                        </p>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                          {lv.officeName} · <strong>{lv.leaveType}</strong> ·{' '}
                          <span className="font-mono tabular-nums">{lv.startDate} → {lv.endDate} ({lv.workingDays}d)</span> ·{' '}
                          <span className="font-mono font-semibold">QR: {lv.qrVerifyCode || '—'}</span>
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded border text-[10px] font-bold uppercase bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700">
                          {lv.status.replace(/_/g, ' ')}
                        </span>
                        {lv.qrVerifyCode && (
                          <button
                            type="button"
                            onClick={() =>
                              setStampPreview({
                                verifyCode: lv.qrVerifyCode || '',
                                officeName: lv.officeName,
                                officeId: lv.officeId,
                                districtId: lv.districtId,
                                docType: 'leave_escalation',
                                docRef: lv.id,
                                docTitle: `District Leave (${lv.leaveType})`,
                                subjectName: lv.officerName,
                                approvedByName: lv.reviewedByName || lv.recommendedByName,
                                approvedByDesignation: lv.reviewedByName ? 'District Secretary / GA' : 'Divisional Secretary',
                                summaryNote: `${lv.startDate} to ${lv.endDate} (${lv.workingDays}d) · ${lv.districtRemarks || lv.dsRecommendationNote}`,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold cursor-pointer"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                            <span>QR</span>
                          </button>
                        )}
                        {isDistrictLevel && lv.status === 'forwarded_to_district' && (
                          <button
                            type="button"
                            onClick={() => {
                              setReviewLeaveTarget(lv);
                              setReviewLeaveRemarks('');
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-[11px] font-bold cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{t(lang, 'තීරණය දෙන්න', 'Approve / Action', 'முடிவு')}</span>
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-300">
                      {lv.reason} {lv.dsRecommendationNote ? `— [${lv.dsRecommendationNote}]` : ''}
                    </p>
                    {lv.districtRemarks && (
                      <p className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                        {t(lang, 'දිස්ත්‍රික් තීරණ සටහන:', 'District Remarks:', 'குறிப்பு:')} {lv.districtRemarks} ({lv.reviewedByName})
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: INTER-OFFICE TRANSFERS */}
      {activeTab === 'transfers' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <form onSubmit={handleCreateTransfer} className="glass-surface rounded-2xl p-5 space-y-3 h-fit">
            <h2 className="text-sm font-bold text-slate-950 dark:text-white flex items-center gap-2">
              <ArrowRightLeft className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
              <span>{t(lang, 'කාර්යාල අතර මාරුවීමක් ආරම්භ කරන්න', 'Initiate Inter-Office Transfer', 'அலுவலக இடமாற்றம்')}</span>
            </h2>

            <div>
              <label className="block text-[11px] font-semibold mb-1">{t(lang, 'මාරු වර්ගය', 'Transfer Category', 'வகை')}</label>
              <select
                value={trfCategory}
                onChange={(e) => setTrfCategory(e.target.value as InterOfficeTransferCategory)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
              >
                <option value="staff">{t(lang, 'නිලධාරී ස්ථාන මාරුව (Staff Transfer)', 'Staff Transfer', 'ஊழியர் இடமாற்றம்')}</option>
                <option value="official_file">{t(lang, 'නිල ලිපිගොනු මාරුව (Official File)', 'Official File Transfer', 'கோப்பு இடமாற்றம்')}</option>
                <option value="leave_balance">{t(lang, 'නිවාඩු ශේෂ මාරුව (Leave Balance)', 'Leave Balance Transfer', 'விடுமுறை இருப்பு')}</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold mb-1">{t(lang, 'ලබන කාර්යාලය (Destination Office) *', 'Target Office *', 'இலக்கு அலுவலகம் *')}</label>
              <select
                required
                value={trfTargetOfficeId}
                onChange={(e) => setTrfTargetOfficeId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              >
                <option value="">-- Select Destination DS / District --</option>
                {targetTransferOffices.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.officeCode} · {lang === 'si' ? o.nameSi : o.nameEn}
                  </option>
                ))}
              </select>
            </div>

            {trfCategory === 'staff' && staffMembers.length > 0 && (
              <div>
                <label className="block text-[11px] font-semibold mb-1">{t(lang, 'මාරු වන නිලධාරියා', 'Select Staff Officer', 'அதிகாரி')}</label>
                <select
                  value={trfStaffUid}
                  onChange={(e) => {
                    const uid = e.target.value;
                    setTrfStaffUid(uid);
                    const st = staffMembers.find((m) => m.uid === uid);
                    if (st) {
                      setTrfSubjectName(st.displayName);
                      setTrfRefCode(st.nic || '');
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                >
                  <option value="">-- Manual Name --</option>
                  {staffMembers.map((m) => (
                    <option key={m.uid} value={m.uid}>
                      {m.displayName} ({m.nic || m.designation})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-semibold mb-1">{t(lang, 'විෂය / නිලධාරී නම *', 'Subject / Officer Name *', 'பெயர் *')}</label>
              <input
                type="text"
                required
                value={trfSubjectName}
                onChange={(e) => setTrfSubjectName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold mb-1">{t(lang, 'යොමු අංකය (NIC / File No)', 'Reference / File / NIC No', 'குறிப்பு எண்')}</label>
              <input
                type="text"
                value={trfRefCode}
                onChange={(e) => setTrfRefCode(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold mb-1">{t(lang, 'මාරු විස්තර / නිවාඩු ශේෂ සටහන', 'Transfer Details', 'விவரங்கள்')}</label>
              <textarea
                rows={2}
                value={trfDetails}
                onChange={(e) => setTrfDetails(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              <Building2 className="w-4 h-4" />
              <span>{busy ? t(lang, 'යවමින්...', 'Dispatching...', 'அனுப்புகிறது...') : t(lang, 'මාරු ලේඛනය නිකුත් කරන්න', 'Issue Transfer with QR', 'QR உடன் இடமாற்று')}</span>
            </button>
          </form>

          <div className="lg:col-span-2 glass-surface rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-950 dark:text-white">
              {t(lang, 'කාර්යාල අතර මාරු ලේඛනය (Inter-Office Transfer Log)', 'Inter-Office Transfer Register', 'இடமாற்றப் பதிவேடு')}
            </h3>

            {interOfficeTransfers.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">
                {t(lang, 'කාර්යාල අතර මාරුවීම් තවම නොමැත.', 'No inter-office transfers yet.', 'இடமாற்றங்கள் இல்லை.')}
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
                {interOfficeTransfers.map((tr) => {
                  const canAction =
                    tr.status === 'pending_acceptance' &&
                    (tr.targetOfficeId === identity.officeId || identity.isSuperAdmin || identity.isDistrictOversight);
                  return (
                    <div key={tr.id} className="p-4 space-y-2">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-bold text-slate-950 dark:text-white">
                            {tr.subjectName} <span className="font-mono text-slate-500">({tr.referenceCode})</span>
                          </p>
                          <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                            {tr.sourceOfficeName} → <strong>{tr.targetOfficeName}</strong> · {tr.transferCategory.replace(/_/g, ' ')} ·{' '}
                            <span className="font-mono font-semibold">QR: {tr.qrVerifyCode || '—'}</span>
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded border text-[10px] font-bold uppercase bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700">
                            {tr.status.replace(/_/g, ' ')}
                          </span>
                          {tr.qrVerifyCode && (
                            <button
                              type="button"
                              onClick={() =>
                                setStampPreview({
                                  verifyCode: tr.qrVerifyCode || '',
                                  officeName: tr.sourceOfficeName,
                                  officeId: tr.sourceOfficeId,
                                  districtId: tr.districtId,
                                  docType: 'inter_office_transfer',
                                  docRef: tr.id,
                                  docTitle: `Inter-Office Transfer (${tr.transferCategory})`,
                                  subjectName: tr.subjectName,
                                  approvedByName: tr.actionedByName || tr.initiatedByName,
                                  approvedByDesignation: tr.actionedByName ? 'Receiving Office' : 'Sending Office',
                                  summaryNote: `${tr.sourceOfficeName} → ${tr.targetOfficeName}`,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold cursor-pointer"
                            >
                              <QrCode className="w-3.5 h-3.5" />
                              <span>QR</span>
                            </button>
                          )}
                          {canAction && (
                            <>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleActionTransfer(tr, 'accepted')}
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                              >
                                {t(lang, 'භාරගන්න', 'Accept', 'ஏற்கவும்')}
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleActionTransfer(tr, 'rejected')}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-200 text-[11px] font-bold cursor-pointer"
                              >
                                {t(lang, 'ප්‍රතික්ෂේප', 'Reject', 'நிராகரி')}
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                      {tr.details && <p className="text-xs text-slate-600 dark:text-slate-300">{tr.details}</p>}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* District Submission Review Modal */}
      {reviewSubTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 no-print">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl max-w-lg w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-950 dark:text-white">{reviewSubTarget.referenceTitle}</h3>
                <p className="text-xs text-slate-500">{reviewSubTarget.officeName} · {reviewSubTarget.reportYear}</p>
              </div>
              <button type="button" onClick={() => setReviewSubTarget(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-950/60 p-3 rounded-xl max-h-40 overflow-y-auto">
              {reviewSubTarget.payloadSummary}
            </div>

            <div>
              <label className="block text-[11px] font-semibold mb-1">{t(lang, 'දිස්ත්‍රික් සමාලෝචන සටහන', 'District Review Remarks', 'குறிப்பு')}</label>
              <textarea
                rows={3}
                value={reviewRemarks}
                onChange={(e) => setReviewRemarks(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleReviewSubmission('returned_for_revision')}
                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 text-xs font-bold cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t(lang, 'සංශෝධනයට ආපසු යවන්න', 'Return for Revision', 'திருப்பியனுப்பு')}</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleReviewSubmission('district_accepted')}
                className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{t(lang, 'QR මුද්‍රාවෙන් අනුමත කරන්න', 'Accept with QR Seal', 'QR உடன் அங்கீகரி')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* District Leave Decision Modal */}
      {reviewLeaveTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 no-print">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl max-w-lg w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-950 dark:text-white">
                  {reviewLeaveTarget.officerName} · {reviewLeaveTarget.leaveType}
                </h3>
                <p className="text-xs text-slate-500">
                  {reviewLeaveTarget.officeName} · {reviewLeaveTarget.startDate} to {reviewLeaveTarget.endDate} ({reviewLeaveTarget.workingDays}d)
                </p>
              </div>
              <button type="button" onClick={() => setReviewLeaveTarget(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-700 dark:text-slate-300">{reviewLeaveTarget.reason}</p>

            <div>
              <label className="block text-[11px] font-semibold mb-1">{t(lang, 'දිස්ත්‍රික් ලේකම් තීරණ සටහන', 'District Secretary Remarks', 'குறிப்பு')}</label>
              <textarea
                rows={2}
                value={reviewLeaveRemarks}
                onChange={(e) => setReviewLeaveRemarks(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleReviewLeaveEscalation('district_rejected')}
                className="px-3 py-2 rounded-xl bg-rose-100 text-rose-800 text-xs font-bold cursor-pointer"
              >
                {t(lang, 'ප්‍රතික්ෂේප', 'Reject', 'நிராகரி')}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleReviewLeaveEscalation('district_returned')}
                className="px-3 py-2 rounded-xl bg-amber-100 text-amber-900 text-xs font-bold cursor-pointer"
              >
                {t(lang, 'ආපසු යවන්න', 'Return', 'திருப்பி')}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleReviewLeaveEscalation('district_approved')}
                className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-emerald-800 text-white text-xs font-bold cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{t(lang, 'අනුමත කර QR මුද්‍රාව දෙන්න', 'Approve with QR', 'QR உடன் அனுமதி')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Printable QR Stamp Preview Modal */}
      {stampPreview && (
        <div className="fixed inset-0 z-[60] bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 no-print">
              <span className="text-sm font-bold text-slate-900">
                {t(lang, 'ඩිජිටල් QR සත්‍යාපන පත්‍රය', 'Digital QR Verification Certificate', 'டிஜிட்டல் QR சான்றிதழ்')}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>
                <button type="button" onClick={() => setStampPreview(null)} className="p-1.5 text-slate-500">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <DigitalQrApprovalStamp
              verifyCode={stampPreview.verifyCode}
              officeName={stampPreview.officeName}
              officeId={stampPreview.officeId}
              districtId={stampPreview.districtId}
              docType={stampPreview.docType}
              docRef={stampPreview.docRef}
              docTitle={stampPreview.docTitle}
              subjectName={stampPreview.subjectName}
              approvedByName={stampPreview.approvedByName}
              approvedByDesignation={stampPreview.approvedByDesignation}
              summaryNote={stampPreview.summaryNote}
              lang={lang}
            />
          </div>
        </div>
      )}
    </div>
  );
};
