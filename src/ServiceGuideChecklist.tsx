import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CheckSquare,
  FileCheck2,
  Printer,
  Search,
  ShieldCheck,
  Sparkles,
  Square,
  Star,
} from 'lucide-react';
import type { AppLanguage } from '../types';
import {
  CANONICAL_BRANCHES_10,
  type CanonicalBranchKey,
  getCanonicalBranchLabel,
} from '../utils/canonicalBranches';

const tr = (lang: AppLanguage, si: string, en: string, ta: string) =>
  lang === 'si' ? si : lang === 'ta' ? ta : en;

interface ChecklistDoc {
  id: string;
  si: string;
  en: string;
  ta: string;
}

const BRANCH_DOCUMENT_CHECKLISTS: Record<CanonicalBranchKey, ChecklistDoc[]> = {
  B01: [
    { id: 'b01_d1', si: 'ජාතික හැඳුනුම්පත (NIC) — මුල් පිටපත හා ඡායා පිටපතක්', en: 'National Identity Card (NIC) — original & photocopy', ta: 'தேசிய அடையாள அட்டை (மூலப் பிரதி & நகல்)' },
    { id: 'b01_d2', si: 'ලිඛිත ඉල්ලීම් ලිපිය / RTI ඉල්ලුම්පත', en: 'Written request letter / RTI application form', ta: 'எழுத்துப்பூர்வ கோரிக்கை கடிதம் / RTI படிவம்' },
    { id: 'b01_d3', si: 'අදාළ රාජකාරි හෝ පත්වීම් ලිපි (නිලධාරීන් සඳහා)', en: 'Relevant duty or appointment letters (for officers)', ta: 'தொடர்புடைய நியமனக் கடிதங்கள்' },
  ],
  B02: [
    { id: 'b02_d1', si: 'ජාතික හැඳුනුම්පත (NIC) හා පිටපතක්', en: 'National Identity Card (NIC) & photocopy', ta: 'தேசிய அடையாள அட்டை & நகல்' },
    { id: 'b02_d2', si: 'ග්‍රාම නිලධාරී නිර්දේශ සහතිකය', en: 'Grama Niladhari recommendation letter', ta: 'கிராம உத்தியோகத்தர் பரிந்துரைக் கடிதம்' },
    { id: 'b02_d3', si: 'ව්‍යාපාර ලියාපදිංචිය: බදු / ඔප්පු පිටපත සහ ව්‍යාපාර ස්ථාන අනුමැතිය', en: 'Business reg: deed/lease copy & premises approval', ta: 'வணிகப் பதிவு: உறுதி/குத்தகை நகல்' },
    { id: 'b02_d4', si: 'දැව/පස් බලපත්‍ර: ඉඩම් ඔප්පුව, මැනුම් පිඹුර සහ ප්‍රා.ස. අනුමැතිය', en: 'Timber/soil permit: land deed, survey plan & local approval', ta: 'மரம்/மண் அனுமதி: காணி உறுதி & வரைபடம்' },
    { id: 'b02_d5', si: 'ආදායම්/තක්සේරු සහතික: වැටුප් පත්‍රිකා හෝ බැංකු ප්‍රකාශ', en: 'Income/valuation: salary slips or bank statements', ta: 'வருமானச் சான்றிதழ்: சம்பளப் பட்டியல் / வங்கி அறிக்கை' },
  ],
  B03: [
    { id: 'b03_d1', si: 'ජාතික හැඳුනුම්පත (NIC)', en: 'National Identity Card (NIC)', ta: 'தேசிய அடையாள அட்டை' },
    { id: 'b03_d2', si: 'වාහන ආදායම් බලපත්‍රය: වාහන ලියාපදිංචි සහතිකය (CR), රක්ෂණ සහතිකය, දුම් පරීක්ෂණ වාර්තාව', en: 'Revenue license: Registration Certificate (CR), Insurance, Emission Test', ta: 'வாகன அனுமதிப்பத்திரம்: CR, காப்பீடு, புகைச் சோதனை' },
    { id: 'b03_d3', si: 'ගෙවීම් / වවුචර්: බැංකු ගිණුම් තොරතුරු සහ ඉන්වොයිසි', en: 'Payments/vouchers: bank passbook details & invoices', ta: 'கொடுப்பனவு: வங்கி விவரங்கள் & ரசீதுகள்' },
  ],
  B04: [
    { id: 'b04_d1', si: 'අයදුම්කරුගේ ජාතික හැඳුනුම්පත (NIC)', en: 'Applicant National Identity Card (NIC)', ta: 'விண்ணப்பதாரர் தேசிய அடையாள அட்டை' },
    { id: 'b04_d2', si: 'පැරණි උප්පැන්න / විවාහ / මරණ සහතිකයේ පිටපත හෝ ලියාපදිංචි අංකය', en: 'Previous Birth / Marriage / Death certificate copy or entry no.', ta: 'முந்தைய சான்றிதழ் நகல் அல்லது பதிவு எண்' },
    { id: 'b04_d3', si: 'සංශෝධන සඳහා: දිවුරුම් ප්‍රකාශය සහ සනාථ කරන ලේඛන', en: 'For amendments: affidavit & supporting documents', ta: 'திருத்தங்களுக்கு: சத்தியக் கடதாசி & ஆதாரங்கள்' },
    { id: 'b04_d4', si: 'රෝහල් දැනුම්දීම / ග්‍රාම නිලධාරී වාර්තාව (අවශ්‍ය පරිදි)', en: 'Hospital notice / GN report (if applicable)', ta: 'மருத்துவமனை அறிவிப்பு / GN அறிக்கை' },
  ],
  B05: [
    { id: 'b05_d1', si: 'පවුලේ ජාතික හැඳුනුම්පත් (NIC) පිටපත්', en: 'Household National Identity Card (NIC) copies', ta: 'குடும்ப உறுப்பினர்களின் NIC நகல்கள்' },
    { id: 'b05_d2', si: 'සමෘද්ධි / අස්වැසුම පොත හෝ හිමිකම් අංකය', en: 'Samurdhi / Aswesuma book or beneficiary reference no.', ta: 'சமுர்த்தி / அஸ்வெசும புத்தகம் அல்லது எண்' },
    { id: 'b05_d3', si: 'බැංකු පොතේ මුල් පිටුවේ ඡායා පිටපත', en: 'Photocopy of bank passbook front page', ta: 'வங்கிப் புத்தக முதல் பக்க நகல்' },
    { id: 'b05_d4', si: 'සමෘද්ධි සංවර්ධන නිලධාරී / ග්‍රා.නි. නිර්දේශය', en: 'Samurdhi Development Officer / GN recommendation', ta: 'சமுர்த்தி அபிவிருத்தி அதிகாரி / GN பரிந்துரை' },
  ],
  B06: [
    { id: 'b06_d1', si: 'ජාතික හැඳුනුම්පත (NIC) — මුල් පිටපත හා පිටපතක්', en: 'National Identity Card (NIC) — original & copy', ta: 'தேசிய அடையாள அட்டை (மூலம் & நகல்)' },
    { id: 'b06_d2', si: 'ඉඩම් ඔප්පුව / දීමනාපත්‍රය / බලපත්‍රය (LDO / ජයභූමි / ස්වර්ණභූමි)', en: 'Land deed / grant / permit (LDO / Jayabhoomi / Swarnabhoomi)', ta: 'காணி உறுதி / மானியப் பத்திரம் / அனுமதிப்பத்திரம்' },
    { id: 'b06_d3', si: 'මැනුම් පිඹුර (Survey Plan) පිටපත', en: 'Copy of Survey Plan', ta: 'நில அளவை வரைபட நகல்' },
    { id: 'b06_d4', si: 'අනුප්‍රාප්ති කටයුතු: මරණ සහතිකය හා පවුල් පෙළපත් විස්තරය', en: 'Successions: death certificate & family genealogy details', ta: 'வாரிசுரிமை: இறப்புச் சான்றிதழ் & குடும்ப விபரம்' },
  ],
  B07: [
    { id: 'b07_d1', si: 'ව්‍යාපෘති යෝජනාව හා අයවැය ඇස්තමේන්තුව', en: 'Project proposal & cost estimate', ta: 'திட்ட முன்மொழிவு & செலவு மதிப்பீடு' },
    { id: 'b07_d2', si: 'ප්‍රජා / සමිති කමිටු වාර්තාව සහ අනුමැතිය', en: 'Community / society committee minutes & endorsement', ta: 'சமூகக் குழுக் கூட்டம் & ஒப்புதல்' },
    { id: 'b07_d3', si: 'ජාතික හැඳුනුම්පත (NIC) — ඉල්ලුම්කරු / සභාපති', en: 'NIC of applicant / organization president', ta: 'விண்ணப்பதாரர் / தலைவர் NIC' },
  ],
  B08: [
    { id: 'b08_d1', si: 'ජාතික හැඳුනුම්පත (NIC)', en: 'National Identity Card (NIC)', ta: 'தேசிய அடையாள அட்டை' },
    { id: 'b08_d2', si: 'පදිංචිය සනාථ කිරීමට විදුලි/ජල බිල්පතක් හෝ ඡන්ද නාමලේඛන උපුටනය', en: 'Utility bill or electoral register extract (proof of residence)', ta: 'மின்/நீர் கட்டண ரசீது அல்லது வாக்காளர் பட்டியல்' },
    { id: 'b08_d3', si: 'උප්පැන්න සහතිකය (NIC අයදුම්පත් / චරිත සහතික සඳහා)', en: 'Birth certificate (for NIC applications / certificates)', ta: 'பிறப்புச் சான்றிதழ்' },
    { id: 'b08_d4', si: 'පසුබිම් සුදු පැහැති NIC ප්‍රමාණයේ ඡායාරූප / රිසිට්පත (අවශ්‍ය නම්)', en: 'Studio NIC photo receipt (when applying for NIC)', ta: 'புகைப்பட ரசீது (NIC விண்ணப்பத்திற்கு)' },
  ],
  SOCIAL: [
    { id: 'soc_d1', si: 'ජාතික හැඳුනුම්පත (NIC) සහ පිටපතක්', en: 'National Identity Card (NIC) & photocopy', ta: 'தேசிய அடையாள அட்டை & நகல்' },
    { id: 'soc_d2', si: 'උප්පැන්න සහතිකය (වැඩිහිටි දීමනා / හැඳුනුම්පත් සඳහා)', en: 'Birth certificate (for elderly allowances / ID)', ta: 'பிறப்புச் சான்றிதழ்' },
    { id: 'soc_d3', si: 'රජයේ වෛද්‍ය නිර්දේශ වාර්තාව (ආබාධිත / වකුගඩු ආධාර සඳහා)', en: 'Government medical report (disability / kidney allowance)', ta: 'அரச மருத்துவ அறிக்கை' },
    { id: 'soc_d4', si: 'බැංකු ගිණුම් පොතේ මුල් පිටුවේ පිටපත', en: 'Photocopy of bank passbook front page', ta: 'வங்கிப் புத்தக முதல் பக்க நகல்' },
    { id: 'soc_d5', si: 'ග්‍රාම නිලධාරී ආදායම් හා පදිංචි සහතිකය', en: 'Grama Niladhari income & residence certificate', ta: 'கிராம உத்தியோகத்தர் வருமானச் சான்றிதழ்' },
  ],
  B09: [
    { id: 'b09_d1', si: 'ජාතික හැඳුනුම්පත (NIC) සහ විශ්‍රාම වැටුප් අංකය', en: 'National Identity Card (NIC) & Pension Number', ta: 'தேசிய அடையாள அட்டை & ஓய்வூதிய எண்' },
    { id: 'b09_d2', si: 'බැංකු පොතේ මුල් පිටුවේ පිටපත (තොරතුරු වෙනස් කිරීමට)', en: 'Bank passbook copy (for bank updates)', ta: 'வங்கிப் புத்தக நகல்' },
    { id: 'b09_d3', si: 'වාර්ෂික ජීවිත සහතිකය (ග්‍රා.නි. / සමාදාන විනිසුරු සහතික කළ)', en: 'Certified annual Life Certificate (GN / JP)', ta: 'வருடாந்த வாழ்வுச் சான்றிதழ்' },
    { id: 'b09_d4', si: 'W&OP සඳහා: මරණ සහතිකය සහ විවාහ සහතිකය', en: 'For W&OP: death certificate & marriage certificate', ta: 'W&OP: இறப்பு & திருமணச் சான்றிதழ்கள்' },
  ],
};

export interface ServiceGuideChecklistProps {
  lang: AppLanguage;
  onNavigateTab: (tab: 'appointment' | 'feedback' | 'iau' | 'track') => void;
}

export const ServiceGuideChecklist: React.FC<ServiceGuideChecklistProps> = ({
  lang,
  onNavigateTab,
}) => {
  const [selectedBranch, setSelectedBranch] = useState<CanonicalBranchKey>('B02');
  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>({});
  const [search, setSearch] = useState('');

  const activeBranchObj = useMemo(
    () => CANONICAL_BRANCHES_10.find((b) => b.key === selectedBranch) || CANONICAL_BRANCHES_10[0],
    [selectedBranch]
  );

  const docs = useMemo(() => {
    const list = BRANCH_DOCUMENT_CHECKLISTS[selectedBranch] || [];
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (d) =>
        d.si.toLowerCase().includes(q) ||
        d.en.toLowerCase().includes(q) ||
        d.ta.toLowerCase().includes(q)
    );
  }, [selectedBranch, search]);

  const toggleDoc = (id: string) => {
    setCheckedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const completedCount = docs.filter((d) => checkedIds[d.id]).length;

  return (
    <div className="space-y-5">
      {/* Friendly Coming-Soon Notice */}
      <div className="rounded-3xl border border-amber-300/80 bg-gradient-to-r from-amber-50 via-white to-emerald-50 p-5 sm:p-6 dark:border-amber-700/60 dark:from-amber-950/40 dark:via-slate-900 dark:to-emerald-950/30 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-200/80 px-3 py-0.5 text-[11px] font-extrabold text-amber-950 dark:bg-amber-900/60 dark:text-amber-200">
              <Sparkles className="h-3.5 w-3.5" />
              {tr(lang, 'මාර්ගගත අයදුම් කිරීම ළඟදීම', 'Full Online Applications Coming Soon', 'இணைய விண்ணப்பம் விரைவில்')}
            </span>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <FileCheck2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
              {tr(lang, 'සේවා මාර්ගෝපදේශය සහ ලේඛන පිරික්සුම් ලැයිස්තුව', 'Service Guide & Document Checklist', 'சேவை வழிகாட்டி & ஆவணப் பட்டியல்')}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-3xl leading-relaxed">
              {tr(
                lang,
                'ඍජු මාර්ගගත අයදුම්පත් භාරගැනීම දැනට සූදානම් වෙමින් පවතී. කාර්යාලයට පැමිණීමට පෙර අවශ්‍ය ලේඛන මෙතැනින් පරීක්ෂා කර, සලකුණු කර, මුද්‍රණය කරගෙන හෝ වේලාවක් වෙන්කරගෙන පැමිණෙන්න.',
                'Direct online submissions are currently being prepared. Use this checklist to review required documents for all 10 branches, print your slip, and book an appointment before visiting.',
                'நேரடி இணைய விண்ணப்பங்கள் தயாராகி வருகின்றன. வருகைக்கு முன் தேவையான ஆவணங்களைச் சரிபார்த்து அச்சிட்டுக் கொள்ளுங்கள்.'
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="no-print inline-flex items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2.5 text-xs sm:text-sm font-bold text-white shadow cursor-pointer shrink-0"
          >
            <Printer className="h-4 w-4" />
            <span>{tr(lang, 'ලැයිස්තුව මුද්‍රණය', 'Print Checklist', 'பட்டியலை அச்சிடு')}</span>
          </button>
        </div>
      </div>

      {/* Quick Branch Selector */}
      <div className="glass-surface rounded-3xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 no-print">
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
            {tr(lang, 'අදාළ අංශය තෝරන්න (අංශ 10)', 'Select Branch (10 Branches)', 'பிரிவைத் தேர்ந்தெடுக்கவும் (10 பிரிவுகள்)')}
          </h3>
          <div className="relative min-w-[200px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tr(lang, 'ලේඛන සොයන්න...', 'Filter documents...', 'தேடுக...')}
              className="w-full rounded-xl border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 no-print">
          {CANONICAL_BRANCHES_10.map((b) => {
            const active = selectedBranch === b.key;
            return (
              <button
                key={b.key}
                type="button"
                onClick={() => setSelectedBranch(b.key)}
                className={`rounded-2xl border px-3 py-2.5 text-left text-xs font-bold transition-all cursor-pointer ${
                  active
                    ? 'border-emerald-600 bg-emerald-600 text-white shadow'
                    : 'border-slate-200 bg-white/80 text-slate-700 hover:border-emerald-400 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-200'
                }`}
              >
                <div className="text-[10px] opacity-80 font-mono">{b.code}</div>
                <div className="truncate">{lang === 'si' ? b.shortSi : lang === 'ta' ? b.shortTa : b.shortEn}</div>
              </button>
            );
          })}
        </div>

        {/* Checklist Panel */}
        <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 dark:border-slate-800 dark:bg-slate-950/70 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div>
              <h4 className="text-base font-extrabold text-slate-900 dark:text-white">
                {getCanonicalBranchLabel(activeBranchObj, lang)}
              </h4>
              <p className="text-xs text-slate-500">
                {tr(lang, 'කාර්යාලයට පැමිණීමේදී රැගෙන ආ යුතු මූලික ලේඛන:', 'Required documents to bring with you:', 'கொண்டு வர வேண்டிய அடிப்படை ஆவணங்கள்:')}
              </p>
            </div>
            <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-extrabold text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200">
              {completedCount} / {docs.length} {tr(lang, 'සූදානම්', 'Ready', 'தயார்')}
            </span>
          </div>

          <ul className="space-y-2.5">
            {docs.map((docItem) => {
              const checked = Boolean(checkedIds[docItem.id]);
              return (
                <li key={docItem.id}>
                  <button
                    type="button"
                    onClick={() => toggleDoc(docItem.id)}
                    className={`w-full flex items-start gap-3 rounded-xl border p-3 text-left transition-all cursor-pointer ${
                      checked
                        ? 'border-emerald-400 bg-emerald-50/70 dark:border-emerald-700 dark:bg-emerald-950/30'
                        : 'border-slate-200 hover:border-slate-300 dark:border-slate-800'
                    }`}
                  >
                    {checked ? (
                      <CheckSquare className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <Square className="h-5 w-5 text-slate-400 shrink-0 mt-0.5" />
                    )}
                    <span className={`text-xs sm:text-sm font-semibold ${checked ? 'text-emerald-900 dark:text-emerald-100 line-through decoration-emerald-500/60' : 'text-slate-800 dark:text-slate-200'}`}>
                      {tr(lang, docItem.si, docItem.en, docItem.ta)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      {/* Quick Links */}
      <div className="no-print grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => onNavigateTab('appointment')}
          className="glass-surface rounded-2xl p-4 text-left hover:border-cyan-400 transition-all flex items-center gap-3 cursor-pointer"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 shrink-0">
            <Calendar className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
              {tr(lang, 'හමුවීම් වේලාවක් වෙන්කරන්න', 'Book an Appointment', 'சந்திப்பை முன்பதிவு செய்க')}
            </p>
            <p className="text-[11px] text-slate-500">{tr(lang, 'පෝලිම් රහිත සේවාව', 'Skip the queue', 'வரிசையைத் தவிர்க்க')}</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('feedback')}
          className="glass-surface rounded-2xl p-4 text-left hover:border-indigo-400 transition-all flex items-center gap-3 cursor-pointer"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 shrink-0">
            <Star className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
              {tr(lang, 'FOS / සේවාව ඇගයීම', 'Rate My Service (FOS)', 'சேவையை மதிப்பிடுக')}
            </p>
            <p className="text-[11px] text-slate-500">{tr(lang, 'ඔබගේ අදහස් ලබා දෙන්න', 'Share feedback', 'கருத்து தெரிவிக்க')}</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('iau')}
          className="glass-surface rounded-2xl p-4 text-left hover:border-sky-400 transition-all flex items-center gap-3 cursor-pointer"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/15 text-sky-700 dark:text-sky-300 shrink-0">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
              {tr(lang, 'අභ්‍යන්තර කටයුතු / සහාය', 'Contact / Internal Affairs', 'தொடர்பு / IAU')}
            </p>
            <p className="text-[11px] text-slate-500">0703734663 · CIABOC 1954</p>
          </div>
        </button>
      </div>
    </div>
  );
};
