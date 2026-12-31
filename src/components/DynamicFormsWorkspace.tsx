import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { QRCodeSVG } from 'qrcode.react';
import * as XLSX from 'xlsx';
import {
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  Download,
  ExternalLink,
  FilePlus2,
  Globe,
  Lock,
  MessageCircle,
  Plus,
  Printer,
  RefreshCw,
  Send,
  Share2,
  Table2,
  ToggleLeft,
  ToggleRight,
  Trash2,
  X,
} from 'lucide-react';
import type { AppLanguage } from '../types';
import { CANONICAL_BRANCHES_10, getCanonicalBranchLabel } from '../utils/canonicalBranches';
import {
  createDynamicForm,
  deleteDynamicForm,
  deleteDynamicFormSubmission,
  listDynamicForms,
  listDynamicFormSubmissions,
  submitDynamicFormResponse,
  updateDynamicFormStatus,
  type DynamicFieldType,
  type DynamicFormDefinition,
  type DynamicFormField,
  type DynamicFormSubmission,
} from '../services/dynamicFormsService';
import { DEFAULT_DISTRICT_ID, DEFAULT_OFFICE_ID } from '../services/digitalGovernanceService';

const tr = (lang: AppLanguage, si: string, en: string, ta: string) =>
  lang === 'si' ? si : lang === 'ta' ? ta : en;

export interface DynamicFormsWorkspaceProps {
  mode?: 'staff' | 'public';
  includeInternal?: boolean;
  initialFormId?: string;
  lang: AppLanguage;
  officeId?: string;
  districtId?: string;
  currentUserUid?: string;
  currentUserName?: string;
  canManage?: boolean;
}

export const DynamicFormsWorkspace: React.FC<DynamicFormsWorkspaceProps> = ({
  mode = 'staff',
  includeInternal = false,
  initialFormId,
  lang,
  officeId = DEFAULT_OFFICE_ID,
  districtId = DEFAULT_DISTRICT_ID,
  currentUserUid,
  currentUserName,
  canManage = false,
}) => {
  const isPublic = mode === 'public';
  const [tab, setTab] = useState<'forms' | 'fill' | 'builder' | 'submissions'>('forms');
  const [forms, setForms] = useState<DynamicFormDefinition[]>([]);
  const [submissions, setSubmissions] = useState<DynamicFormSubmission[]>([]);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Active form for filling
  const [activeForm, setActiveForm] = useState<DynamicFormDefinition | null>(null);
  const [submitterName, setSubmitterName] = useState(currentUserName || '');
  const [submitterPhone, setSubmitterPhone] = useState('');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submittedOk, setSubmittedOk] = useState(false);

  // Builder state
  const [formTitle, setFormTitle] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formBranch, setFormBranch] = useState('B01');
  const [allowPublic, setAllowPublic] = useState(true);
  const [fields, setFields] = useState<DynamicFormField[]>([
    { id: 'field_1', label: 'Details / විස්තරය', type: 'textarea', required: true, placeholder: '' },
  ]);
  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [newFieldType, setNewFieldType] = useState<DynamicFieldType>('text');
  const [newFieldRequired, setNewFieldRequired] = useState(false);
  const [newFieldOptions, setNewFieldOptions] = useState('');
  const [creating, setCreating] = useState(false);

  // Share / Publish modal state
  const [shareForm, setShareForm] = useState<DynamicFormDefinition | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [autoOpenedInitial, setAutoOpenedInitial] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);

  // Submissions filter
  const [selectedSubFormId, setSelectedSubFormId] = useState<string>('all');

  const buildShareUrl = useCallback(
    (form: DynamicFormDefinition) => {
      if (typeof window === 'undefined') return '';
      const url = new URL(window.location.href);
      url.search = '';
      url.hash = '';
      url.searchParams.set('portal', 'form');
      url.searchParams.set('formId', form.id);
      url.searchParams.set('office', form.officeId || officeId);
      return url.toString();
    },
    [officeId]
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const fList = await listDynamicForms(officeId, { publicOnly: isPublic && !includeInternal });
      setForms(fList);
      if (!isPublic) {
        const sList = await listDynamicFormSubmissions(officeId);
        setSubmissions(sList);
      }
      return fList;
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Failed to load forms.' });
      return [] as DynamicFormDefinition[];
    } finally {
      setLoading(false);
    }
  }, [officeId, isPublic, includeInternal]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!initialFormId || autoOpenedInitial || forms.length === 0) return;
    const match = forms.find((x) => x.id === initialFormId);
    if (match) {
      setActiveForm(match);
      setAnswers({});
      setSubmittedOk(false);
      setTab('fill');
      setAutoOpenedInitial(true);
    }
  }, [initialFormId, autoOpenedInitial, forms]);

  const submissionCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const s of submissions) {
      map[s.formId] = (map[s.formId] || 0) + 1;
    }
    return map;
  }, [submissions]);

  const filteredSubmissions = useMemo(() => {
    if (selectedSubFormId === 'all') return submissions;
    return submissions.filter((s) => s.formId === selectedSubFormId);
  }, [submissions, selectedSubFormId]);

  const handleAddField = () => {
    const lbl = newFieldLabel.trim();
    if (!lbl) return;
    const opts =
      newFieldType === 'select'
        ? newFieldOptions
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean)
        : undefined;
    setFields((prev) => [
      ...prev,
      {
        id: `field_${Date.now().toString(36).slice(-5)}_${prev.length + 1}`,
        label: lbl,
        type: newFieldType,
        required: newFieldRequired,
        options: opts,
      },
    ]);
    setNewFieldLabel('');
    setNewFieldOptions('');
    setNewFieldRequired(false);
  };

  const handleCreateForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim() || fields.length === 0) {
      setNotice({
        type: 'err',
        text: tr(lang, 'පෝරමයේ නම සහ අවම වශයෙන් එක් ක්ෂේත්‍රයක්වත් අවශ්‍යයි.', 'Form title and at least one field are required.', 'படிவத் தலைப்பு மற்றும் ஒரு புலம் தேவை.'),
      });
      return;
    }
    setCreating(true);
    setNotice(null);
    try {
      const created = await createDynamicForm({
        officeId,
        districtId,
        title: formTitle.trim(),
        description: formDesc.trim(),
        branchId: formBranch,
        allowPublic,
        fields,
        createdByUid: currentUserUid,
        createdByName: currentUserName,
      });
      setFormTitle('');
      setFormDesc('');
      setFields([{ id: 'field_1', label: 'Details / විස්තරය', type: 'textarea', required: true }]);
      setNotice({
        type: 'ok',
        text: tr(
          lang,
          'නව පෝරමය සාර්ථකව සාදන ලදී! පහත සබැඳිය හෝ QR කේතය මගින් බෙදාගන්න.',
          'Dynamic form published! Share the link or QR code below.',
          'படிவம் வெளியிடப்பட்டது! கீழே உள்ள இணைப்பு அல்லது QR ஐப் பகிரவும்.'
        ),
      });
      setTab('forms');
      const updatedList = await loadData();
      const createdForm = updatedList.find((x) => x.id === created.id);
      if (createdForm) {
        setShareForm(createdForm);
        setCopiedLink(false);
      }
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Failed to create form.' });
    } finally {
      setCreating(false);
    }
  };

  const handleOpenFill = (form: DynamicFormDefinition) => {
    setActiveForm(form);
    setAnswers({});
    setSubmittedOk(false);
    if (!isPublic && currentUserName) {
      setSubmitterName(currentUserName);
    }
    setTab('fill');
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeForm) return;
    if (!submitterName.trim()) {
      setNotice({ type: 'err', text: tr(lang, 'කරුණාකර ඔබගේ නම ඇතුළත් කරන්න.', 'Please enter your name.', 'பெயரை உள்ளிடவும்.') });
      return;
    }
    for (const f of activeForm.fields) {
      if (f.required && !String(answers[f.id] || '').trim()) {
        setNotice({
          type: 'err',
          text: tr(lang, `කරුණාකර "${f.label}" සම්පූර්ණ කරන්න.`, `Please fill out "${f.label}".`, `"${f.label}" புலத்தை நிரப்பவும்.`),
        });
        return;
      }
    }
    setSubmitting(true);
    setNotice(null);
    try {
      await submitDynamicFormResponse({
        formId: activeForm.id,
        formTitle: activeForm.title,
        officeId,
        districtId,
        submittedByName: submitterName.trim(),
        submittedByPhone: submitterPhone.trim(),
        submittedByUid: currentUserUid,
        isPublic,
        answers,
      });
      setSubmittedOk(true);
      setAnswers({});
      if (!isPublic) await loadData();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Submission failed.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleExportSubmissions = () => {
    const formMap = new Map(forms.map((f) => [f.id, f]));
    const rows = filteredSubmissions.map((s, idx) => {
      const def = formMap.get(s.formId);
      const base: Record<string, string | number> = {
        '#': idx + 1,
        Date: s.createdDate,
        Form: s.formTitle,
        SubmittedBy: s.submittedByName,
        Phone: s.submittedByPhone || '',
        Type: s.isPublic ? 'Public' : 'Staff',
      };
      if (def) {
        for (const f of def.fields) {
          base[f.label] = s.answers[f.id] || '';
        }
      } else {
        for (const [k, v] of Object.entries(s.answers)) {
          base[k] = v;
        }
      }
      return base;
    });
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Submissions');
    XLSX.writeFile(wb, `Dynamic_Forms_${officeId}_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="glass-surface rounded-3xl p-5 sm:p-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2.5">
            <ClipboardList className="h-6 w-6 text-blue-600 dark:text-sky-400" />
            {tr(lang, 'විශේෂිත පෝරම සැකසීම (Dynamic Forms)', 'Dynamic Forms & Surveys', 'தனிப்பயன் படிவங்கள் (Dynamic Forms)')}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {tr(
              lang,
              'කාර්යාලයේ අවශ්‍යතාව අනුව නව සමීක්ෂණ, අයදුම්පත් හා දත්ත එකතු කිරීමේ පෝරම සාදා Excel වාර්තා බාගන්න.',
              'Create custom internal or public forms, collect structured responses, and export submissions to Excel.',
              'அலுவலகத் தேவைக்கேற்ப தனிப்பயன் படிவங்களை உருவாக்கி பதில்களை Excel ஆகப் பதிவிறக்கவும்.'
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer self-start"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          <span>{tr(lang, 'යාවත්කාලීන', 'Refresh', 'புதுப்பி')}</span>
        </button>
      </div>

      {notice && (
        <div
          className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-sm font-semibold ${
            notice.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-100'
              : 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-100'
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss" className="cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Icon-Tile Nav */}
      <div className="flex items-start gap-2.5 overflow-x-auto pb-1 no-print">
        {[
          { id: 'forms' as const, label: tr(lang, 'පෝරම ලැයිස්තුව', 'Forms', 'படிவங்கள்'), Icon: ClipboardList },
          ...(activeForm ? [{ id: 'fill' as const, label: tr(lang, 'පෝරමය පුරවන්න', 'Fill Form', 'படிவம் நிரப்பு'), Icon: Send }] : []),
          ...(!isPublic && canManage
            ? [{ id: 'builder' as const, label: tr(lang, 'නව පෝරමයක් සාදන්න', 'Form Builder', 'புதிய படிவம்'), Icon: FilePlus2 }]
            : []),
          ...(!isPublic
            ? [{ id: 'submissions' as const, label: tr(lang, 'ලැබුණු දත්ත', 'Submissions', 'பதில்கள்'), Icon: Table2 }]
            : []),
        ].map((item) => {
          const isAct = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className="group flex flex-col items-center gap-1.5 min-w-[78px] px-1 cursor-pointer shrink-0"
            >
              <div
                className={`w-11 h-11 rounded-2xl flex items-center justify-center transition-all ${
                  isAct
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30 ring-2 ring-blue-400/40'
                    : 'bg-white/90 dark:bg-slate-800/90 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700'
                }`}
              >
                <item.Icon className="h-5 w-5" />
              </div>
              <span
                className={`text-[11px] font-bold whitespace-nowrap ${
                  isAct ? 'text-blue-600 dark:text-sky-400' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* FORMS LIST */}
      {tab === 'forms' && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {forms.map((f) => (
            <div key={f.id} className="glass-surface rounded-3xl p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white leading-snug">
                    {f.title}
                  </h3>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold shrink-0 ${
                      f.isActive
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200'
                        : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                    }`}
                  >
                    {f.isActive ? tr(lang, 'සක්‍රීය', 'Active', 'செயலில்') : tr(lang, 'අක්‍රීය', 'Inactive', 'நிறுத்தம்')}
                  </span>
                </div>
                {f.description && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">{f.description}</p>
                )}
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <span>{f.fields.length} {tr(lang, 'ක්ෂේත්‍ර', 'fields', 'புலங்கள்')}</span>
                  {!isPublic && <span>· {submissionCounts[f.id] || 0} {tr(lang, 'පිළිතුරු', 'responses', 'பதில்கள்')}</span>}
                  {f.allowPublic && (
                    <span className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400">
                      <Globe className="h-3 w-3" /> Public
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                <button
                  type="button"
                  disabled={!f.isActive}
                  onClick={() => handleOpenFill(f)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{tr(lang, 'පුරවන්න', 'Fill Form', 'நிரப்பு')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShareForm(f);
                    setCopiedLink(false);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3 py-2 text-xs font-bold text-white cursor-pointer"
                  title={tr(lang, 'Link සහ QR බෙදාගන්න', 'Publish & Share Link / QR', 'இணைப்பு & QR பகிர்')}
                >
                  <Share2 className="h-3.5 w-3.5" />
                  <span>{tr(lang, 'බෙදාගන්න / QR', 'Share / QR', 'பகிர் / QR')}</span>
                </button>
                {!isPublic && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSubFormId(f.id);
                      setTab('submissions');
                    }}
                    className="rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
                  >
                    {tr(lang, 'දත්ත බලන්න', 'Responses', 'பதில்கள்')}
                  </button>
                )}
                {!isPublic && canManage && (
                  <>
                    <button
                      type="button"
                      title="Toggle Active"
                      onClick={async () => {
                        await updateDynamicFormStatus(f.id, { isActive: !f.isActive });
                        await loadData();
                      }}
                      className="rounded-xl border border-slate-300 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 cursor-pointer ml-auto"
                    >
                      {f.isActive ? <ToggleRight className="h-4 w-4 text-emerald-600" /> : <ToggleLeft className="h-4 w-4" />}
                    </button>
                    <button
                      type="button"
                      title="Delete Form"
                      onClick={async () => {
                        await deleteDynamicForm(f.id);
                        setForms((prev) => prev.filter((x) => x.id !== f.id));
                      }}
                      className="rounded-xl border border-rose-200 p-2 text-rose-600 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
          {forms.length === 0 && (
            <div className="md:col-span-2 lg:col-span-3 glass-surface rounded-3xl p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              {tr(
                lang,
                'තවමත් විශේෂිත පෝරම සාදා නොමැත. පරිපාලකවරුන්ට "නව පෝරමයක් සාදන්න" වෙතින් පෝරම එක් කළ හැක.',
                'No dynamic forms available yet. Admins can create one using Form Builder.',
                'தனிப்பயன் படிவங்கள் எதுவும் இல்லை.'
              )}
            </div>
          )}
        </div>
      )}

      {/* FILL FORM */}
      {tab === 'fill' && activeForm && (
        <div className="glass-surface rounded-3xl p-6 max-w-3xl space-y-5">
          {submittedOk ? (
            <div className="py-8 text-center space-y-4">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-600 dark:bg-emerald-900/50 dark:text-emerald-300">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
                {tr(lang, 'ඔබගේ දත්ත සාර්ථකව යොමු කරන ලදී!', 'Response Submitted Successfully!', 'பதில் வெற்றிகரமாக அனுப்பப்பட்டது!')}
              </h2>
              <button
                type="button"
                onClick={() => setTab('forms')}
                className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white cursor-pointer"
              >
                {tr(lang, 'පෝරම ලැයිස්තුවට යන්න', 'Back to Forms', 'படிவங்களுக்குத் திரும்பு')}
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmitForm} className="space-y-4">
              <div className="border-b border-slate-200 dark:border-slate-800 pb-3">
                <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">{activeForm.title}</h2>
                {activeForm.description && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{activeForm.description}</p>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    {tr(lang, 'සම්පූර්ණ නම *', 'Your Name *', 'பெயர் *')}
                  </span>
                  <input
                    required
                    value={submitterName}
                    onChange={(e) => setSubmitterName(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    {tr(lang, 'දුරකථන අංකය', 'Phone Number', 'தொலைபேசி எண்')}
                  </span>
                  <input
                    value={submitterPhone}
                    onChange={(e) => setSubmitterPhone(e.target.value)}
                    placeholder="07X XXX XXXX"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-mono dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </label>
              </div>

              {activeForm.fields.map((f) => (
                <label key={f.id} className="block space-y-1">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    {f.label} {f.required ? '*' : ''}
                  </span>
                  {f.type === 'textarea' ? (
                    <textarea
                      required={f.required}
                      rows={3}
                      value={answers[f.id] || ''}
                      onChange={(e) => setAnswers((p) => ({ ...p, [f.id]: e.target.value }))}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  ) : f.type === 'select' ? (
                    <select
                      required={f.required}
                      value={answers[f.id] || ''}
                      onChange={(e) => setAnswers((p) => ({ ...p, [f.id]: e.target.value }))}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    >
                      <option value="">-- Select --</option>
                      {(f.options || []).map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : f.type === 'checkbox' ? (
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="checkbox"
                        checked={answers[f.id] === 'Yes'}
                        onChange={(e) => setAnswers((p) => ({ ...p, [f.id]: e.target.checked ? 'Yes' : 'No' }))}
                        className="h-4 w-4 accent-blue-600"
                      />
                      <span className="text-xs text-slate-600 dark:text-slate-300">
                        {tr(lang, 'ඔව් / තහවුරු කරමි', 'Yes / Confirmed', 'ஆம்')}
                      </span>
                    </div>
                  ) : (
                    <input
                      type={f.type}
                      required={f.required}
                      value={answers[f.id] || ''}
                      onChange={(e) => setAnswers((p) => ({ ...p, [f.id]: e.target.value }))}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  )}
                </label>
              ))}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTab('forms')}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 dark:border-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  {tr(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து')}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 px-5 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{submitting ? '...' : tr(lang, 'යොමු කරන්න', 'Submit', 'சமர்ப்பி')}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* FORM BUILDER */}
      {tab === 'builder' && !isPublic && canManage && (
        <form onSubmit={handleCreateForm} className="glass-surface rounded-3xl p-6 max-w-4xl space-y-5">
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
            {tr(lang, 'නව විශේෂිත පෝරමයක් සාදන්න', 'Create New Dynamic Form', 'புதிய படிவம் உருவாக்கு')}
          </h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                {tr(lang, 'පෝරමයේ නම *', 'Form Title *', 'படிவத்தின் பெயர் *')}
              </span>
              <input
                required
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder={tr(lang, 'උදා: ප්‍රජා සමීක්ෂණය 2026', 'e.g., Community Survey 2026', 'எ.கா: சமூக ஆய்வு')}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                {tr(lang, 'අදාළ අංශය', 'Branch', 'பிரிவு')}
              </span>
              <select
                value={formBranch}
                onChange={(e) => setFormBranch(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                {CANONICAL_BRANCHES_10.map((b) => (
                  <option key={b.key} value={b.key}>
                    {getCanonicalBranchLabel(b, lang)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
              {tr(lang, 'කෙටි විස්තරය', 'Description', 'விளக்கம்')}
            </span>
            <textarea
              rows={2}
              value={formDesc}
              onChange={(e) => setFormDesc(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </label>

          <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={allowPublic}
              onChange={(e) => setAllowPublic(e.target.checked)}
              className="h-4 w-4 accent-blue-600"
            />
            <span>{tr(lang, 'මහජනතාවට (Login නොමැතිව) පිරවීමට ඉඩ දෙන්න', 'Allow public citizens to submit without login', 'பொதுமக்களும் சமர்ப்பிக்க அனுமதி')}</span>
          </label>

          {/* Existing Fields */}
          <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-4">
            <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              {tr(lang, 'පෝරමයේ ක්ෂේත්‍ර', 'Form Fields', 'படிவப் புலங்கள்')} ({fields.length})
            </h3>
            <div className="space-y-2">
              {fields.map((f, idx) => (
                <div
                  key={f.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white/80 px-3.5 py-2 text-xs dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="min-w-0">
                    <span className="font-bold text-slate-900 dark:text-white">{idx + 1}. {f.label}</span>
                    <span className="ml-2 rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {f.type}
                    </span>
                    {f.required && <span className="ml-1.5 text-rose-600 font-bold">*</span>}
                    {f.options && f.options.length > 0 && (
                      <p className="text-[10px] text-slate-500 mt-0.5 truncate">Options: {f.options.join(', ')}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setFields((p) => p.filter((x) => x.id !== f.id))}
                    className="rounded-lg p-1 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            {/* Add field row */}
            <div className="grid gap-2 sm:grid-cols-12 rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-900/50">
              <input
                value={newFieldLabel}
                onChange={(e) => setNewFieldLabel(e.target.value)}
                placeholder={tr(lang, 'නව ක්ෂේත්‍රයේ නම...', 'New field label...', 'புதிய புலப் பெயர்...')}
                className="sm:col-span-4 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              <select
                value={newFieldType}
                onChange={(e) => setNewFieldType(e.target.value as DynamicFieldType)}
                className="sm:col-span-2 rounded-xl border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                <option value="text">Text</option>
                <option value="textarea">Long Text</option>
                <option value="number">Number</option>
                <option value="date">Date</option>
                <option value="select">Dropdown</option>
                <option value="checkbox">Checkbox</option>
              </select>
              {newFieldType === 'select' ? (
                <input
                  value={newFieldOptions}
                  onChange={(e) => setNewFieldOptions(e.target.value)}
                  placeholder="Opt 1, Opt 2, Opt 3"
                  className="sm:col-span-3 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              ) : (
                <label className="sm:col-span-3 flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 px-1">
                  <input
                    type="checkbox"
                    checked={newFieldRequired}
                    onChange={(e) => setNewFieldRequired(e.target.checked)}
                    className="h-3.5 w-3.5 accent-blue-600"
                  />
                  Required
                </label>
              )}
              <button
                type="button"
                onClick={handleAddField}
                className="sm:col-span-3 inline-flex items-center justify-center gap-1 rounded-xl bg-slate-800 hover:bg-slate-900 dark:bg-sky-600 dark:hover:bg-sky-500 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{tr(lang, 'ක්ෂේත්‍රය එක් කරන්න', 'Add Field', 'புலம் சேர்')}</span>
              </button>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="submit"
              disabled={creating}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 px-5 py-2.5 text-sm font-bold text-white cursor-pointer"
            >
              <FilePlus2 className="h-4 w-4" />
              <span>{creating ? '...' : tr(lang, 'පෝරමය ප්‍රකාශයට පත් කරන්න', 'Publish Form', 'படிவத்தை வெளியிடு')}</span>
            </button>
          </div>
        </form>
      )}

      {/* SUBMISSIONS TABLE */}
      {tab === 'submissions' && !isPublic && (
        <div className="glass-surface rounded-3xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <select
              value={selectedSubFormId}
              onChange={(e) => setSelectedSubFormId(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <option value="all">{tr(lang, 'සියලුම පෝරම', 'All Forms', 'அனைத்துப் படிவங்கள்')} ({submissions.length})</option>
              {forms.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.title} ({submissionCounts[f.id] || 0})
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!filteredSubmissions.length}
              onClick={handleExportSubmissions}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{tr(lang, 'Excel බාගන්න', 'Export Excel', 'Excel பதிவிறக்கு')}</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase text-slate-500">
                  <th className="py-2 pr-3">{tr(lang, 'දිනය', 'Date', 'தேதி')}</th>
                  <th className="py-2 pr-3">{tr(lang, 'පෝරමය', 'Form', 'படிவம்')}</th>
                  <th className="py-2 pr-3">{tr(lang, 'ඉදිරිපත් කළේ', 'Submitted By', 'அனுப்பியவர்')}</th>
                  <th className="py-2 pr-3">{tr(lang, 'පිළිතුරු', 'Answers', 'பதில்கள்')}</th>
                  {canManage && <th className="py-2 text-right">{tr(lang, 'ඉවත්', 'Del', 'நீக்கு')}</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredSubmissions.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2.5 pr-3 whitespace-nowrap font-mono">{s.createdDate}</td>
                    <td className="py-2.5 pr-3 font-bold text-slate-900 dark:text-white">{s.formTitle}</td>
                    <td className="py-2.5 pr-3">
                      <div className="font-semibold">{s.submittedByName}</div>
                      {s.submittedByPhone && <div className="text-[10px] text-slate-500 font-mono">{s.submittedByPhone}</div>}
                    </td>
                    <td className="py-2.5 pr-3 max-w-md">
                      <div className="space-y-0.5 text-[11px] text-slate-700 dark:text-slate-300">
                        {Object.entries(s.answers).map(([k, v]) => (
                          <div key={k}>
                            <span className="font-semibold text-slate-500">{k}:</span> {v || '—'}
                          </div>
                        ))}
                      </div>
                    </td>
                    {canManage && (
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteDynamicFormSubmission(s.id);
                            setSubmissions((p) => p.filter((x) => x.id !== s.id));
                          }}
                          className="rounded-lg border border-rose-200 p-1 text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
                {filteredSubmissions.length === 0 && (
                  <tr>
                    <td colSpan={canManage ? 5 : 4} className="py-8 text-center text-slate-500">
                      {tr(lang, 'තවමත් දත්ත ලැබී නොමැත.', 'No submissions yet.', 'பதில்கள் எதுவும் இல்லை.')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* PUBLISH & SHARE / QR MODAL */}
      {shareForm &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4"
            onClick={() => setShareForm(null)}
          >
            <div
              className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900 space-y-5"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                    <Share2 className="h-5 w-5 text-emerald-600" />
                    <span>{tr(lang, 'පෝරමය Publish කර බෙදාගන්න', 'Publish & Share Form', 'படிவத்தை வெளியிட்டு பகிர்')}</span>
                  </h3>
                  <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 mt-0.5">{shareForm.title}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShareForm(null)}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Publish Status & Quick Toggles for Managers */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-3 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                      {tr(lang, 'තත්ත්වය (Active)', 'Form Status', 'படிவ நிலை')}
                    </p>
                    <p className={`text-[11px] font-semibold ${shareForm.isActive ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600'}`}>
                      {shareForm.isActive ? tr(lang, 'සක්‍රීයයි (Published)', 'Live / Active', 'செயலில்') : tr(lang, 'අක්‍රීයයි (Paused)', 'Inactive / Closed', 'நிறுத்தம்')}
                    </p>
                  </div>
                  {!isPublic && canManage && (
                    <button
                      type="button"
                      disabled={shareBusy}
                      onClick={async () => {
                        setShareBusy(true);
                        try {
                          const next = !shareForm.isActive;
                          await updateDynamicFormStatus(shareForm.id, { isActive: next });
                          setShareForm({ ...shareForm, isActive: next });
                          await loadData();
                        } finally {
                          setShareBusy(false);
                        }
                      }}
                      className="cursor-pointer disabled:opacity-50"
                      title="Toggle Active"
                    >
                      {shareForm.isActive ? (
                        <ToggleRight className="h-7 w-7 text-emerald-600" />
                      ) : (
                        <ToggleLeft className="h-7 w-7 text-slate-400" />
                      )}
                    </button>
                  )}
                </div>

                <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-3 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                      {tr(lang, 'ප්‍රවේශය (Public)', 'Access Mode', 'அணுகல்')}
                    </p>
                    <p className={`text-[11px] font-semibold flex items-center gap-1 ${shareForm.allowPublic ? 'text-sky-600 dark:text-sky-400' : 'text-amber-600'}`}>
                      {shareForm.allowPublic ? <Globe className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                      {shareForm.allowPublic
                        ? tr(lang, 'මහජන (Login නැත)', 'Public (No Login)', 'பொது (Login இல்லை)')
                        : tr(lang, 'නිලධාරීන්ට පමණයි', 'Staff Only', 'அலுவலர்களுக்கு மட்டும்')}
                    </p>
                  </div>
                  {!isPublic && canManage && (
                    <button
                      type="button"
                      disabled={shareBusy}
                      onClick={async () => {
                        setShareBusy(true);
                        try {
                          const next = !shareForm.allowPublic;
                          await updateDynamicFormStatus(shareForm.id, { allowPublic: next });
                          setShareForm({ ...shareForm, allowPublic: next });
                          await loadData();
                        } finally {
                          setShareBusy(false);
                        }
                      }}
                      className="cursor-pointer disabled:opacity-50"
                      title="Toggle Public Access"
                    >
                      {shareForm.allowPublic ? (
                        <ToggleRight className="h-7 w-7 text-sky-600" />
                      ) : (
                        <ToggleLeft className="h-7 w-7 text-slate-400" />
                      )}
                    </button>
                  )}
                </div>
              </div>

              {(!shareForm.isActive || !shareForm.allowPublic) && (
                <div className="rounded-2xl border border-amber-300 bg-amber-50 dark:border-amber-700 dark:bg-amber-950/50 px-3.5 py-2.5 text-xs font-semibold text-amber-900 dark:text-amber-200">
                  {tr(
                    lang,
                    'සැලකිය යුතුයි: බාහිර මහජනතාවට Login එකක් නැතිව පිරවීමට නම් ඉහත "Active" සහ "Public" යන දෙකම ON කළ යුතුය.',
                    'Note: Turn ON both "Active" and "Public" above so citizens can fill this form without signing in.',
                    'குறிப்பு: பொதுமக்கள் உள்நுழையாமல் நிரப்ப "Active" மற்றும் "Public" இரண்டையும் ON செய்யவும்.'
                  )}
                </div>
              )}

              {/* Direct Share Link */}
              {(() => {
                const shareUrl = buildShareUrl(shareForm);
                const waText = encodeURIComponent(
                  `${shareForm.title}\n${shareForm.description ? shareForm.description + '\n' : ''}${shareUrl}`
                );
                return (
                  <>
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                        {tr(lang, 'සෘජු බෙදාගැනීමේ සබැඳිය (Direct Share Link)', 'Direct Shareable Link', 'நேரடி பகிர்வு இணைப்பு')}
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          readOnly
                          value={shareUrl}
                          onFocus={(e) => e.currentTarget.select()}
                          className="flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-mono text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(shareUrl);
                              setCopiedLink(true);
                              setTimeout(() => setCopiedLink(false), 2500);
                            } catch {
                              setCopiedLink(false);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 px-3.5 py-2 text-xs font-bold text-white shrink-0 cursor-pointer"
                        >
                          {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                          <span>{copiedLink ? tr(lang, 'Copy විය!', 'Copied!', 'நகலெடுக்கப்பட்டது') : tr(lang, 'Copy', 'Copy', 'Copy')}</span>
                        </button>
                      </div>
                    </div>

                    {/* Printable QR Code Card */}
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-gradient-to-br from-slate-50 to-emerald-50/50 dark:from-slate-800/80 dark:to-slate-900 p-4 flex flex-col sm:flex-row items-center gap-4">
                      <div className="rounded-2xl bg-white p-3 shadow-sm border border-slate-200 shrink-0">
                        <QRCodeSVG value={shareUrl} size={132} includeMargin />
                      </div>
                      <div className="space-y-2 text-center sm:text-left">
                        <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                          {tr(lang, 'QR කේතය ස්කෑන් කර පෝරමය විවෘත කරන්න', 'Scan QR Code to Open Form', 'QR ஐ ஸ்கேன் செய்து படிவத்தைத் திறக்கவும்')}
                        </p>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                          {tr(
                            lang,
                            'මෙම QR කේතය මුද්‍රණය කර දැන්වීම් පුවරුවේ / කවුන්ටරයේ ප්‍රදර්ශනය කරන්න. නැතහොත් WhatsApp හරහා කෙලින්ම යවන්න.',
                            'Print this QR for notice boards or counters, or share the direct link via WhatsApp / SMS / Email.',
                            'இந்த QR குறியீட்டை அச்சிட்டு அறிவிப்பு பலகையில் ஒட்டலாம் அல்லது WhatsApp வழியாகப் பகிரலாம்.'
                          )}
                        </p>
                        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                          <a
                            href={`https://wa.me/?text=${waText}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            <span>WhatsApp</span>
                          </a>
                          <a
                            href={shareUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            <span>{tr(lang, 'විවෘත කරන්න', 'Preview', 'முன்னோட்டம்')}</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => window.print()}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            <span>{tr(lang, 'Print', 'Print', 'அச்சிடு')}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </>
                );
              })()}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
