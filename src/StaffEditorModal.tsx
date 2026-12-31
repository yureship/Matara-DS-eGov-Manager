import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { FileUp, Loader2, Plus, Save, Trash2, X } from 'lucide-react';
import { extractPdfTextLines, parsePersonalFileFromText } from '../../../utils/pdfAutofill';
import {
  EducationQualificationItem,
  FamilyMemberItem,
  PreviousPostItem,
  PreviousWorkplaceItem,
  StaffColumnKey,
  StaffRecord,
  TrilingualLang,
  UserAccount,
} from '../types/staff';
import {
  CANONICAL_BRANCHES_10,
  matchCanonicalBranchFromText,
} from '../../../utils/canonicalBranches';
import { getFieldLabel, getUi } from '../utils/i18n';
import {
  createEmptyStaffRecord,
  getExtraSheetColumns,
  hasRole,
  isSecondLanguageExemptDesignation,
  isSecondLanguageNotApplicable,
  normalizeDateForInput,
  normalizeNic,
  parseEducation,
  parseFamily,
  parsePreviousPosts,
  parseWorkplaces,
} from '../utils/staffHelpers';

interface StaffEditorModalProps {
  initialRecord: StaffRecord | null;
  currentUser: UserAccount;
  lang: TrilingualLang;
  availableDesignations: string[];
  onSave: (record: StaffRecord) => Promise<void>;
  onClose: () => void;
}

type EditorTab = 'basic' | 'service' | 'trilingual' | 'career' | 'family' | 'extra';

export const StaffEditorModal: React.FC<StaffEditorModalProps> = ({
  initialRecord,
  currentUser,
  lang,
  availableDesignations,
  onSave,
  onClose,
}) => {
  const ui = getUi(lang);
  const t = ui.editor;
  const isNew = !initialRecord;
  const [form, setForm] = useState<StaffRecord>(() =>
    initialRecord ? { ...initialRecord } : createEmptyStaffRecord()
  );
  const [extraKeys] = useState<string[]>(() =>
    initialRecord ? getExtraSheetColumns(initialRecord).map((c) => c.key) : []
  );
  const [activeTab, setActiveTab] = useState<EditorTab>('basic');
  const [saving, setSaving] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfNotice, setPdfNotice] = useState('');
  const [error, setError] = useState('');

  const handlePdfAutofill = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setPdfNotice('');
    setPdfBusy(true);
    try {
      const { lines, fullText, pageCount } = await extractPdfTextLines(file);
      const parsed = parsePersonalFileFromText(lines, fullText, pageCount);
      let applied = 0;
      setForm((prev) => {
        const next = { ...prev };
        const applyField = (k: StaffColumnKey, v?: string) => {
          if (v && v.trim()) {
            next[k] = v.trim();
            applied += 1;
          }
        };
        applyField('NIC_NO', parsed.NIC_NO);
        applyField('STAFF_ID', parsed.STAFF_ID);
        applyField('PERSONAL_FILE_NO', parsed.PERSONAL_FILE_NO);
        applyField('FULL_NAME', parsed.FULL_NAME);
        applyField('FULL_NAME_ENGLISH', parsed.FULL_NAME_ENGLISH);
        applyField('DESIGNATION', parsed.DESIGNATION);
        applyField('DATE_OF_BIRTH', parsed.DATE_OF_BIRTH);
        applyField('APPOINTMENT_DATE', parsed.APPOINTMENT_DATE);
        applyField('APPOINTMENT_NO', parsed.APPOINTMENT_NO);
        applyField('OFFICE_JOIN_DATE', parsed.OFFICE_JOIN_DATE);
        applyField('PHONE_NO', parsed.PHONE_NO);
        applyField('ADDRESS', parsed.ADDRESS);
        if (parsed.WOP_NO) {
          next['වැන්දඹු හා අනත්දරු විශ්‍රාම වැටුප් අංකය'] = parsed.WOP_NO;
          applied += 1;
        }
        if (parsed.DIVISION) {
          const matched = matchCanonicalBranchFromText(parsed.DIVISION);
          next.DIVISION = matched ? matched.shortSi : parsed.DIVISION;
          if (matched) next.DIVISION_ENGLISH = matched.shortEn;
          applied += 1;
        }
        if (parsed.EMAIL) {
          (next as Record<string, string>).EMAIL = parsed.EMAIL;
          applied += 1;
        }
        return next;
      });
      setPdfNotice(
        applied > 0
          ? lang === 'si'
            ? `PDF පිටු ${pageCount} කින් ක්ෂේත්‍ර ${applied} ක් ස්වයංක්‍රීයව පුරවන ලදී. සුරැකීමට පෙර පරීක්ෂා කරන්න.`
            : lang === 'ta'
              ? `${pageCount} பக்கங்களில் இருந்து ${applied} புலங்கள் நிரப்பப்பட்டன. சேமிக்கும் முன் சரிபார்க்கவும்.`
              : `Autofilled ${applied} field(s) from ${pageCount} PDF page(s). Please review before saving.`
          : lang === 'si'
            ? 'PDF එකෙන් කියවිය හැකි පෙළ හමු නොවීය (Scanned image PDF එකක් විය හැක).'
            : 'No selectable text detected in this PDF (it may be a scanned image).'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PDF parsing failed.');
    } finally {
      setPdfBusy(false);
    }
  };

  const [posts, setPosts] = useState<PreviousPostItem[]>(() =>
    parsePreviousPosts(form.PREVIOUS_PUBLIC_SERVICE_POSTS_JSON)
  );
  const [eduList, setEduList] = useState<EducationQualificationItem[]>(() =>
    parseEducation(form.EDUCATION_QUALIFICATIONS_JSON)
  );
  const [workplaces, setWorkplaces] = useState<PreviousWorkplaceItem[]>(() =>
    parseWorkplaces(form.PREVIOUS_WORKPLACES_JSON)
  );
  const [family, setFamily] = useState<FamilyMemberItem[]>(() =>
    parseFamily(form.FAMILY_INFORMATION_JSON)
  );

  const isSubjectOnly =
    hasRole(currentUser, 'SUBJECT_OFFICER') &&
    !hasRole(currentUser, 'SYSTEM_ADMIN') &&
    !hasRole(currentUser, 'SUPER_ADMIN');
  const allowedSubjectDesigs = currentUser.assignedDesignations || [];
  const canPickAnyDesig =
    !isSubjectOnly || allowedSubjectDesigs.includes('*') || allowedSubjectDesigs.length === 0;

  const setField = (key: StaffColumnKey, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const nic = normalizeNic(form.NIC_NO);
    if (!nic) {
      setError('NIC_NO අනිවාර්ය වේ.');
      setActiveTab('basic');
      return;
    }
    if (!form.DESIGNATION.trim()) {
      setError('DESIGNATION (තනතුර) අනිවාර්ය වේ.');
      setActiveTab('basic');
      return;
    }

    const payload: StaffRecord = {
      ...form,
      NIC_NO: nic,
      PREVIOUS_PUBLIC_SERVICE_POSTS_JSON: JSON.stringify(posts),
      EDUCATION_QUALIFICATIONS_JSON: JSON.stringify(eduList),
      PREVIOUS_WORKPLACES_JSON: JSON.stringify(workplaces),
      FAMILY_INFORMATION_JSON: JSON.stringify(family),
    };

    setSaving(true);
    try {
      await onSave(payload);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const renderInput = (label: string, key: StaffColumnKey, type = 'text', placeholder = '') => {
    const rawVal = form[key] || '';
    if (type === 'date') {
      const { isoDate, isExactDateOrEmpty } = normalizeDateForInput(rawVal);
      return (
        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            {getFieldLabel(key, lang, label)}
          </label>
          <input
            type={isExactDateOrEmpty ? 'date' : 'text'}
            value={isExactDateOrEmpty ? isoDate : rawVal}
            onChange={(e) => setField(key, e.target.value)}
            placeholder={isExactDateOrEmpty ? '' : 'YYYY-MM-DD'}
            className="w-full px-3 py-2 text-xs sm:text-sm glass-input rounded-xl"
          />
        </div>
      );
    }

    return (
      <div>
        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
          {getFieldLabel(key, lang, label)}
        </label>
        <input
          type={type}
          value={rawVal}
          onChange={(e) => setField(key, e.target.value)}
          placeholder={placeholder}
          className="w-full px-3 py-2 text-xs sm:text-sm glass-input rounded-xl"
        />
      </div>
    );
  };

  const renderInlineDateInput = (
    rawVal: string,
    onChangeVal: (val: string) => void,
    placeholder: string
  ) => {
    const { isoDate, isExactDateOrEmpty } = normalizeDateForInput(rawVal);
    return (
      <input
        type={isExactDateOrEmpty ? 'date' : 'text'}
        value={isExactDateOrEmpty ? isoDate : rawVal}
        onChange={(e) => onChangeVal(e.target.value)}
        placeholder={placeholder}
        className="px-2.5 py-1.5 text-xs glass-input rounded-lg"
      />
    );
  };

  return createPortal(
    <div className="fixed inset-0 z-[120] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6">
      <div className="w-full max-w-4xl max-h-[92vh] glass-modal rounded-2xl flex flex-col overflow-hidden shadow-2xl">
        <div className="px-6 py-4 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between shrink-0">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              {isNew ? t.addTitle : t.editTitle(form.FULL_NAME || form.FULL_NAME_ENGLISH || form.NIC_NO)}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{t.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={ui.common.close}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Section Tabs */}
        <div className="px-6 pt-3 border-b border-slate-200/80 dark:border-white/10 flex items-center gap-1 overflow-x-auto shrink-0">
          {(
            [
              { id: 'basic', label: t.tabs.basic },
              { id: 'service', label: t.tabs.service },
              { id: 'trilingual', label: t.tabs.trilingual },
              { id: 'career', label: t.tabs.career },
              { id: 'family', label: t.tabs.family },
              ...(extraKeys.length > 0 ? [{ id: 'extra' as const, label: t.tabs.extra }] : []),
            ] as ReadonlyArray<{ id: EditorTab; label: string }>
          ).map((tabItem) => (
            <button
              key={tabItem.id}
              type="button"
              onClick={() => setActiveTab(tabItem.id)}
              className={`px-3.5 py-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === tabItem.id
                  ? 'border-teal-800 dark:border-teal-400 text-teal-800 dark:text-teal-300'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {tabItem.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
          {error && (
            <div className="p-3 bg-red-50/85 dark:bg-red-950/50 border border-red-200/80 dark:border-red-700/40 rounded-xl text-xs text-red-800 dark:text-red-200 space-y-1">
              <p className="font-medium">{error}</p>
              {/data validation/i.test(error) && (
                <p className="text-[11px] text-red-700 dark:text-red-300">
                  හේතුව: ඔබේ Google Sheet හි අදාළ cell එකට දමා ඇති Dropdown / Data Validation නීතිය (&quot;Reject input&quot;) මෙම අගයට ඉඩ නොදෙයි. Apps Script නව <span className="font-mono">Code.gs (v2.5)</span> deploy කරන්න, නැතහොත් Google Sheet හි Data → Data validation → &quot;Show a warning&quot; තෝරන්න.
                </p>
              )}
            </div>
          )}

          {pdfNotice && (
            <div className="p-3 bg-teal-50/90 dark:bg-teal-950/50 border border-teal-200/80 dark:border-teal-700/40 rounded-xl text-xs text-teal-900 dark:text-teal-200 font-medium">
              {pdfNotice}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-teal-50/60 dark:bg-teal-950/30 border border-teal-200/70 dark:border-teal-800/60">
            <div className="text-xs text-teal-950 dark:text-teal-100">
              <p className="font-semibold">
                {lang === 'si'
                  ? 'PDF ලිපිගොනු උඩුගත කර ස්වයංක්‍රීයව පුරවන්න'
                  : lang === 'ta'
                    ? 'PDF பதிவேற்றி தானாக நிரப்பவும்'
                    : 'Upload PDF & Autofill Fields'}
              </p>
              <p className="text-[11px] text-teal-800/80 dark:text-teal-300/80">
                {lang === 'si'
                  ? 'NIC, නම, ලිපිගොනු අංකය, උපන් දිනය, පත්වීම් දිනය ආදිය ස්වයංක්‍රීයව ලබාගනී.'
                  : 'Extracts NIC, Name, File No., DOB, Appointment Date, Phone & Address for review.'}
              </p>
            </div>
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer shrink-0 transition-colors">
              {pdfBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileUp className="w-3.5 h-3.5" />}
              <span>
                {pdfBusy
                  ? lang === 'si'
                    ? 'කියවමින්...'
                    : 'Reading...'
                  : lang === 'si'
                    ? 'PDF තෝරන්න'
                    : lang === 'ta'
                      ? 'PDF தேர்ந்தெடு'
                      : 'Choose PDF'}
              </span>
              <input type="file" accept="application/pdf,.pdf" className="hidden" onChange={handlePdfAutofill} disabled={pdfBusy} />
            </label>
          </div>

          {activeTab === 'basic' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {renderInput('STAFF_ID', 'STAFF_ID', 'text', 'MDS-045')}
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {getFieldLabel('DESIGNATION', lang, 'DESIGNATION (තනතුර) *')}
                </label>
                {canPickAnyDesig ? (
                  <>
                    <input
                      list="designation-options"
                      value={form.DESIGNATION}
                      onChange={(e) => setField('DESIGNATION', e.target.value)}
                      required
                      placeholder="Development Officer"
                      className="w-full px-3 py-2 text-xs sm:text-sm glass-input rounded-xl"
                    />
                    <datalist id="designation-options">
                      {availableDesignations.map((d) => (
                        <option key={d} value={d} />
                      ))}
                    </datalist>
                  </>
                ) : (
                  <select
                    value={form.DESIGNATION}
                    onChange={(e) => setField('DESIGNATION', e.target.value)}
                    required
                    className="w-full px-3 py-2 text-xs sm:text-sm glass-input rounded-xl"
                  >
                    <option value="">{t.selectAssignedDesig}</option>
                    {allowedSubjectDesigs.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              {renderInput('NIC_NO (Login Username) *', 'NIC_NO', 'text', '199332901142')}
              {renderInput('FULL_NAME (Sinhala)', 'FULL_NAME', 'text', 'නම සිංහලෙන්')}
              {renderInput('PERSONAL_FILE_NO', 'PERSONAL_FILE_NO', 'text', 'MDS/PF/045')}
              {renderInput('DATE_OF_BIRTH', 'DATE_OF_BIRTH', 'date')}
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  {lang === 'si' ? 'අංශය (ප්‍රධාන අංශ 10)' : lang === 'ta' ? 'பிரிவு (10 பிரிவுகள்)' : 'Division (10 Canonical Branches)'}
                </label>
                {(() => {
                  const matchedBranch = matchCanonicalBranchFromText(
                    form.DIVISION || form.DIVISION_ENGLISH || ''
                  );
                  const currentVal = matchedBranch ? matchedBranch.shortSi : form.DIVISION || '';
                  return (
                    <select
                      value={currentVal}
                      onChange={(e) => {
                        const val = e.target.value;
                        const found = CANONICAL_BRANCHES_10.find((b) => b.shortSi === val);
                        if (found) {
                          setForm((prev) => ({
                            ...prev,
                            DIVISION: found.shortSi,
                            DIVISION_ENGLISH: found.shortEn,
                            DIVISION_TAMIL: found.shortTa,
                          }));
                        } else {
                          setField('DIVISION', val);
                        }
                      }}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                    >
                      <option value="">
                        {lang === 'si'
                          ? '-- නොපවරන ලද / අංශ 10න් තෝරන්න --'
                          : lang === 'ta'
                            ? '-- ஒதுக்கப்படாதது / 10 பிரிவுகளில் தேர்வு செய்க --'
                            : '-- Unassigned / Select from 10 Branches --'}
                      </option>
                      {CANONICAL_BRANCHES_10.map((b) => (
                        <option key={b.key} value={b.shortSi}>
                          {lang === 'si' ? b.labelSi : lang === 'ta' ? b.labelTa : b.labelEn}
                        </option>
                      ))}
                      {currentVal && !matchedBranch && (
                        <option value={currentVal}>Legacy: {currentVal}</option>
                      )}
                    </select>
                  );
                })()}
              </div>
              {renderInput('EMPLOYMENT_STATUS', 'EMPLOYMENT_STATUS', 'text', 'ස්ථිර')}
              {renderInput('PHONE_NO', 'PHONE_NO', 'text', '071XXXXXXX')}
              {renderInput('WHATSAPP_NO', 'WHATSAPP_NO', 'text', '071XXXXXXX')}
              <div className="sm:col-span-2">{renderInput('ADDRESS (Sinhala)', 'ADDRESS', 'text')}</div>
              <div className="sm:col-span-3">{renderInput('REMARKS (Sinhala)', 'REMARKS', 'text')}</div>
            </div>
          )}

          {activeTab === 'service' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {renderInput('APPOINTMENT_NO', 'APPOINTMENT_NO')}
              {renderInput('APPOINTMENT_DATE', 'APPOINTMENT_DATE', 'date')}
              {renderInput('OFFICE_JOIN_DATE', 'OFFICE_JOIN_DATE', 'date')}
              {renderInput('LAST_INCREMENT_DATE', 'LAST_INCREMENT_DATE', 'date')}
              {renderInput('PROBATION_FROM', 'PROBATION_FROM', 'date')}
              {renderInput('PROBATION_TO', 'PROBATION_TO', 'date')}
              {renderInput('POST_CONFIRMATION_DATE', 'POST_CONFIRMATION_DATE', 'date')}
              {(() => {
                const rawSecondLang = form.SECOND_LANGUAGE_DATE || '';
                const isNaSelected = isSecondLanguageNotApplicable(rawSecondLang);
                const { isoDate, isExactDateOrEmpty } = normalizeDateForInput(
                  isNaSelected ? '' : rawSecondLang
                );
                const desigExempt = isSecondLanguageExemptDesignation(form.DESIGNATION);
                return (
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      {getFieldLabel('SECOND_LANGUAGE_DATE', lang, 'SECOND_LANGUAGE_DATE')}
                    </label>
                    <select
                      value={isNaSelected ? 'na' : 'date'}
                      onChange={(e) => {
                        if (e.target.value === 'na') {
                          setField('SECOND_LANGUAGE_DATE', 'අදාළ නොවේ');
                        } else {
                          setField('SECOND_LANGUAGE_DATE', '');
                        }
                      }}
                      className="w-full px-3 py-2 text-xs sm:text-sm glass-input rounded-xl"
                    >
                      <option value="date">{t.secondLangPassDateOption}</option>
                      <option value="na">{t.secondLangNotApplicable}</option>
                    </select>
                    {!isNaSelected ? (
                      <input
                        type={isExactDateOrEmpty ? 'date' : 'text'}
                        value={isExactDateOrEmpty ? isoDate : rawSecondLang}
                        onChange={(e) => setField('SECOND_LANGUAGE_DATE', e.target.value)}
                        placeholder={isExactDateOrEmpty ? '' : 'YYYY-MM-DD'}
                        className="w-full px-3 py-2 text-xs sm:text-sm glass-input rounded-xl"
                      />
                    ) : (
                      <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                        {t.secondLangExemptHint}
                      </p>
                    )}
                    {!isNaSelected && desigExempt && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {t.secondLangExemptHint}
                      </p>
                    )}
                  </div>
                );
              })()}
              {renderInput('සමත් වූ කඩඉම් විභාගය', 'සමත් වූ කඩඉම් විභාගය')}
              {renderInput('වැන්දඹු හා අනත්දරු විශ්‍රාම වැටුප් අංකය', 'වැන්දඹු හා අනත්දරු විශ්‍රාම වැටුප් අංකය')}
              {renderInput('GRADE_III_APPOINTMENT_DATE', 'GRADE_III_APPOINTMENT_DATE', 'date')}
              {renderInput('GRADE_III_EB_PASS_DATE', 'GRADE_III_EB_PASS_DATE', 'date')}
              {renderInput('GRADE_II_APPOINTMENT_DATE', 'GRADE_II_APPOINTMENT_DATE', 'date')}
              {renderInput('GRADE_II_EB_PASS_DATE', 'GRADE_II_EB_PASS_DATE', 'date')}
              {renderInput('GRADE_I_APPOINTMENT_DATE', 'GRADE_I_APPOINTMENT_DATE', 'date')}
              {renderInput('GRADE_I_EB_PASS_DATE', 'GRADE_I_EB_PASS_DATE', 'date')}
              {renderInput('SUPRA_GRADE_APPOINTMENT_DATE', 'SUPRA_GRADE_APPOINTMENT_DATE', 'date')}
            </div>
          )}

          {activeTab === 'trilingual' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {renderInput('FULL_NAME_ENGLISH', 'FULL_NAME_ENGLISH')}
              {renderInput('FULL_NAME_TAMIL', 'FULL_NAME_TAMIL')}
              {renderInput('ADDRESS_ENGLISH', 'ADDRESS_ENGLISH')}
              {renderInput('ADDRESS_TAMIL', 'ADDRESS_TAMIL')}
              {renderInput('DIVISION_ENGLISH', 'DIVISION_ENGLISH')}
              {renderInput('DIVISION_TAMIL', 'DIVISION_TAMIL')}
              {renderInput('EMPLOYMENT_STATUS_ENGLISH', 'EMPLOYMENT_STATUS_ENGLISH')}
              {renderInput('EMPLOYMENT_STATUS_TAMIL', 'EMPLOYMENT_STATUS_TAMIL')}
              {renderInput('EXAM_ENGLISH', 'EXAM_ENGLISH')}
              {renderInput('EXAM_TAMIL', 'EXAM_TAMIL')}
              {renderInput('REMARKS_ENGLISH', 'REMARKS_ENGLISH')}
              {renderInput('REMARKS_TAMIL', 'REMARKS_TAMIL')}
            </div>
          )}

          {activeTab === 'career' && (
            <div className="space-y-8">
              {/* Previous Posts */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {t.secPosts}
                  </h4>
                  <button
                    type="button"
                    onClick={() =>
                      setPosts([
                        ...posts,
                        { id: `p-${Date.now()}`, post: '', department: '', grade: '', fromDate: '', toDate: '', remarks: '' },
                      ])
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-teal-900 dark:text-teal-200 bg-teal-50/90 dark:bg-teal-900/40 rounded-lg hover:bg-teal-100"
                  >
                    <Plus className="w-3.5 h-3.5" /> {t.addPost}
                  </button>
                </div>
                {posts.map((item, idx) => (
                  <div key={item.id} className="grid grid-cols-2 sm:grid-cols-6 gap-2 p-3 glass-subtle rounded-xl items-center">
                    <input
                      placeholder="Post"
                      value={item.post}
                      onChange={(e) => {
                        const next = [...posts];
                        next[idx] = { ...item, post: e.target.value };
                        setPosts(next);
                      }}
                      className="px-2.5 py-1.5 text-xs glass-input rounded-lg"
                    />
                    <input
                      placeholder="Department"
                      value={item.department}
                      onChange={(e) => {
                        const next = [...posts];
                        next[idx] = { ...item, department: e.target.value };
                        setPosts(next);
                      }}
                      className="px-2.5 py-1.5 text-xs glass-input rounded-lg"
                    />
                    <input
                      placeholder="Grade"
                      value={item.grade}
                      onChange={(e) => {
                        const next = [...posts];
                        next[idx] = { ...item, grade: e.target.value };
                        setPosts(next);
                      }}
                      className="px-2.5 py-1.5 text-xs glass-input rounded-lg"
                    />
                    {renderInlineDateInput(
                      item.fromDate,
                      (val) => {
                        const next = [...posts];
                        next[idx] = { ...item, fromDate: val };
                        setPosts(next);
                      },
                      'From Date'
                    )}
                    {renderInlineDateInput(
                      item.toDate,
                      (val) => {
                        const next = [...posts];
                        next[idx] = { ...item, toDate: val };
                        setPosts(next);
                      },
                      'To Date'
                    )}
                    <div className="flex items-center gap-1">
                      <input
                        placeholder="Remarks"
                        value={item.remarks}
                        onChange={(e) => {
                          const next = [...posts];
                          next[idx] = { ...item, remarks: e.target.value };
                          setPosts(next);
                        }}
                        className="w-full px-2.5 py-1.5 text-xs glass-input rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() => setPosts(posts.filter((_, i) => i !== idx))}
                        className="p-1.5 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Educational Qualifications */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {t.secEdu}
                  </h4>
                  <button
                    type="button"
                    onClick={() =>
                      setEduList([
                        ...eduList,
                        { id: `e-${Date.now()}`, qualification: '', institution: '', year: '', gradeOrResult: '', stream: '' },
                      ])
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-teal-900 dark:text-teal-200 bg-teal-50/90 dark:bg-teal-900/40 rounded-lg hover:bg-teal-100"
                  >
                    <Plus className="w-3.5 h-3.5" /> {t.addQualification}
                  </button>
                </div>
                {eduList.map((item, idx) => (
                  <div key={item.id} className="grid grid-cols-2 sm:grid-cols-5 gap-2 p-3 glass-subtle rounded-xl items-center">
                    <input
                      placeholder="Degree / Exam"
                      value={item.qualification}
                      onChange={(e) => {
                        const next = [...eduList];
                        next[idx] = { ...item, qualification: e.target.value };
                        setEduList(next);
                      }}
                      className="px-2.5 py-1.5 text-xs glass-input rounded-lg"
                    />
                    <input
                      placeholder="University / School"
                      value={item.institution}
                      onChange={(e) => {
                        const next = [...eduList];
                        next[idx] = { ...item, institution: e.target.value };
                        setEduList(next);
                      }}
                      className="px-2.5 py-1.5 text-xs glass-input rounded-lg"
                    />
                    <input
                      placeholder="Stream"
                      value={item.stream}
                      onChange={(e) => {
                        const next = [...eduList];
                        next[idx] = { ...item, stream: e.target.value };
                        setEduList(next);
                      }}
                      className="px-2.5 py-1.5 text-xs glass-input rounded-lg"
                    />
                    <input
                      placeholder="Year"
                      value={item.year}
                      onChange={(e) => {
                        const next = [...eduList];
                        next[idx] = { ...item, year: e.target.value };
                        setEduList(next);
                      }}
                      className="px-2.5 py-1.5 text-xs glass-input rounded-lg"
                    />
                    <div className="flex items-center gap-1">
                      <input
                        placeholder="Grade / Result"
                        value={item.gradeOrResult}
                        onChange={(e) => {
                          const next = [...eduList];
                          next[idx] = { ...item, gradeOrResult: e.target.value };
                          setEduList(next);
                        }}
                        className="w-full px-2.5 py-1.5 text-xs glass-input rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() => setEduList(eduList.filter((_, i) => i !== idx))}
                        className="p-1.5 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Previous Workplaces */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {t.secWorkplaces}
                  </h4>
                  <button
                    type="button"
                    onClick={() =>
                      setWorkplaces([
                        ...workplaces,
                        { id: `w-${Date.now()}`, workplace: '', designation: '', fromDate: '', toDate: '', duration: '' },
                      ])
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-teal-900 dark:text-teal-200 bg-teal-50/90 dark:bg-teal-900/40 rounded-lg hover:bg-teal-100"
                  >
                    <Plus className="w-3.5 h-3.5" /> {t.addWorkplace}
                  </button>
                </div>
                {workplaces.map((item, idx) => (
                  <div key={item.id} className="grid grid-cols-2 sm:grid-cols-5 gap-2 p-3 glass-subtle rounded-xl items-center">
                    <input
                      placeholder="Workplace"
                      value={item.workplace}
                      onChange={(e) => {
                        const next = [...workplaces];
                        next[idx] = { ...item, workplace: e.target.value };
                        setWorkplaces(next);
                      }}
                      className="px-2.5 py-1.5 text-xs glass-input rounded-lg"
                    />
                    <input
                      placeholder="Designation"
                      value={item.designation}
                      onChange={(e) => {
                        const next = [...workplaces];
                        next[idx] = { ...item, designation: e.target.value };
                        setWorkplaces(next);
                      }}
                      className="px-2.5 py-1.5 text-xs glass-input rounded-lg"
                    />
                    {renderInlineDateInput(
                      item.fromDate,
                      (val) => {
                        const next = [...workplaces];
                        next[idx] = { ...item, fromDate: val };
                        setWorkplaces(next);
                      },
                      'From Date'
                    )}
                    {renderInlineDateInput(
                      item.toDate,
                      (val) => {
                        const next = [...workplaces];
                        next[idx] = { ...item, toDate: val };
                        setWorkplaces(next);
                      },
                      'To Date'
                    )}
                    <div className="flex items-center gap-1">
                      <input
                        placeholder="Duration"
                        value={item.duration}
                        onChange={(e) => {
                          const next = [...workplaces];
                          next[idx] = { ...item, duration: e.target.value };
                          setWorkplaces(next);
                        }}
                        className="w-full px-2.5 py-1.5 text-xs glass-input rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() => setWorkplaces(workplaces.filter((_, i) => i !== idx))}
                        className="p-1.5 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'family' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {t.secFamily}
                </h4>
                <button
                  type="button"
                  onClick={() =>
                    setFamily([
                      ...family,
                      { id: `f-${Date.now()}`, name: '', relationship: '', nicOrDob: '', occupation: '', contactNo: '', dependent: 'No' },
                    ])
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-teal-900 dark:text-teal-200 bg-teal-50/90 dark:bg-teal-900/40 rounded-lg hover:bg-teal-100"
                >
                  <Plus className="w-3.5 h-3.5" /> {t.addFamilyMember}
                </button>
              </div>
              {family.length === 0 && (
                <p className="text-xs text-slate-500 dark:text-slate-400">{t.familyHint}</p>
              )}
              {family.map((item, idx) => (
                <div key={item.id} className="grid grid-cols-2 sm:grid-cols-6 gap-2 p-3 glass-subtle rounded-xl items-center">
                  <input
                    placeholder="Full Name"
                    value={item.name}
                    onChange={(e) => {
                      const next = [...family];
                      next[idx] = { ...item, name: e.target.value };
                      setFamily(next);
                    }}
                    className="px-2.5 py-1.5 text-xs glass-input rounded-lg"
                  />
                  <input
                    placeholder="Relationship"
                    value={item.relationship}
                    onChange={(e) => {
                      const next = [...family];
                      next[idx] = { ...item, relationship: e.target.value };
                      setFamily(next);
                    }}
                    className="px-2.5 py-1.5 text-xs glass-input rounded-lg"
                  />
                  <input
                    placeholder="NIC / DOB"
                    value={item.nicOrDob}
                    onChange={(e) => {
                      const next = [...family];
                      next[idx] = { ...item, nicOrDob: e.target.value };
                      setFamily(next);
                    }}
                    className="px-2.5 py-1.5 text-xs glass-input rounded-lg"
                  />
                  <input
                    placeholder="Occupation"
                    value={item.occupation}
                    onChange={(e) => {
                      const next = [...family];
                      next[idx] = { ...item, occupation: e.target.value };
                      setFamily(next);
                    }}
                    className="px-2.5 py-1.5 text-xs glass-input rounded-lg"
                  />
                  <input
                    placeholder="Contact No"
                    value={item.contactNo}
                    onChange={(e) => {
                      const next = [...family];
                      next[idx] = { ...item, contactNo: e.target.value };
                      setFamily(next);
                    }}
                    className="px-2.5 py-1.5 text-xs glass-input rounded-lg"
                  />
                  <div className="flex items-center gap-1">
                    <select
                      value={item.dependent}
                      onChange={(e) => {
                        const next = [...family];
                        next[idx] = { ...item, dependent: e.target.value };
                        setFamily(next);
                      }}
                      className="w-full px-2 py-1.5 text-xs glass-input rounded-lg"
                    >
                      <option value="No">{t.notDependent}</option>
                      <option value="Yes">{t.dependent}</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => setFamily(family.filter((_, i) => i !== idx))}
                      className="p-1.5 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'extra' && extraKeys.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {extraKeys.map((colKey) => (
                <div key={colKey}>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1 break-words">
                    {colKey}
                  </label>
                  <input
                    type="text"
                    value={form[colKey] || ''}
                    onChange={(e) => setForm((prev) => ({ ...prev, [colKey]: e.target.value }))}
                    className="w-full px-3 py-2 text-xs sm:text-sm glass-input rounded-xl"
                  />
                </div>
              ))}
            </div>
          )}

          <div className="pt-4 border-t border-slate-200/80 dark:border-white/10 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            >
              {ui.common.cancel}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-teal-800 dark:bg-teal-600 rounded-xl hover:bg-teal-900 dark:hover:bg-teal-500 transition-colors"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? t.savingButton : t.saveButton}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
