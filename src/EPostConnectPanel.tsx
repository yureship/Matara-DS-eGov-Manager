import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowRightCircle,
  Building2,
  CheckCircle2,
  ExternalLink,
  FileText,
  Loader2,
  Megaphone,
  MessageSquare,
  Plus,
  Send,
  Trash2,
  Users,
} from 'lucide-react';
import { AppLanguage, StaffMember } from '../types';
import { ResolvedIdentity } from '../services/firestoreService';
import {
  ConnectChannelType,
  ConnectMessageRecord,
  createEPostItem,
  deleteEPostItem,
  EPostCategory,
  EPostItemRecord,
  listConnectMessages,
  listEPostItems,
  sendConnectMessage,
} from '../services/smartOpsService';
import { DS_BRANCH_AND_SOCIAL_OPTIONS } from '../utils/sriLankaUtils';
import { getBranchLabel } from '../utils/officeOpsCatalog';
import { t } from '../utils/i18n';
import { SaveToMyDriveButton } from './SaveToMyDriveButton';
import { buildKeyValueWordDocBlob } from '../services/userDriveService';

interface EPostConnectPanelProps {
  mode: 'epost' | 'connect';
  user: User;
  identity: ResolvedIdentity;
  staffMembers: StaffMember[];
  currentOfficerName: string;
  currentRoleLabel: string;
  officeName: string;
  lang: AppLanguage;
  onConvertToInward: (item: EPostItemRecord) => Promise<{ inwardNo: string; letterId: string }>;
}

const EPOST_CATEGORIES: { value: EPostCategory; si: string; en: string; ta: string }[] = [
  { value: 'circular', si: 'චක්‍රලේඛ (Circular)', en: 'Circular', ta: 'சுற்றறிக்கை' },
  { value: 'memo', si: 'අභ්‍යන්තර මතක සටහන් (Memo)', en: 'Internal Memo', ta: 'உள் குறிப்பாணை' },
  { value: 'pdf_exchange', si: 'PDF ලේඛන හුවමාරුව', en: 'PDF Document Exchange', ta: 'PDF ஆவணப் பரிமாற்றம்' },
  { value: 'notice', si: 'කාර්යාලීය දැන්වීම් (Notice)', en: 'Office Notice', ta: 'அலுவலக அறிவிப்பு' },
];

export const EPostConnectPanel: React.FC<EPostConnectPanelProps> = ({
  mode,
  user,
  identity,
  staffMembers,
  currentOfficerName,
  currentRoleLabel,
  officeName,
  lang,
  onConvertToInward,
}) => {
  const [epostItems, setEpostItems] = useState<EPostItemRecord[]>([]);
  const [messages, setMessages] = useState<ConnectMessageRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [convertingId, setConvertingId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // e-Post Composer
  const [showNewEpost, setShowNewEpost] = useState(false);
  const [epCategory, setEpCategory] = useState<EPostCategory>('circular');
  const [epTitle, setEpTitle] = useState('');
  const [epBody, setEpBody] = useState('');
  const [epAttachmentUrl, setEpAttachmentUrl] = useState('');
  const [epAttachmentName, setEpAttachmentName] = useState('');
  const [epTargets, setEpTargets] = useState<string[]>(['ALL']);
  const [epSearch, setEpSearch] = useState('');

  // Connect Channel State
  const [channelType, setChannelType] = useState<ConnectChannelType>('office');
  const [branchKey, setBranchKey] = useState<string>(DS_BRANCH_AND_SOCIAL_OPTIONS[0].key);
  const [directOfficerUid, setDirectOfficerUid] = useState<string>('');
  const [msgText, setMsgText] = useState('');
  const [msgAttachUrl, setMsgAttachUrl] = useState('');

  const officeId = identity.officeId || 'MATARA_KS';
  const districtId = identity.districtId || 'MATARA';

  const loadAll = async () => {
    setLoading(true);
    try {
      const [ep, msgs] = await Promise.all([
        listEPostItems(officeId),
        listConnectMessages(officeId),
      ]);
      setEpostItems(ep);
      setMessages(msgs);
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to load e-Post & Connect data.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, [officeId]);

  useEffect(() => {
    if (!directOfficerUid && staffMembers.length > 0) {
      const other = staffMembers.find((s) => s.uid !== user.uid) || staffMembers[0];
      if (other) setDirectOfficerUid(other.uid);
    }
  }, [staffMembers, directOfficerUid, user.uid]);

  const canDeleteItem = (item: EPostItemRecord) =>
    identity.isSuperAdmin ||
    identity.effectiveRole === 'system_admin' ||
    identity.effectiveRole === 'divisional_secretary' ||
    identity.effectiveRole === 'administrative_officer' ||
    item.createdByUid === user.uid;

  const filteredEpost = useMemo(() => {
    const q = epSearch.trim().toLowerCase();
    if (!q) return epostItems;
    return epostItems.filter(
      (i) =>
        i.title.toLowerCase().includes(q) ||
        i.postNo.toLowerCase().includes(q) ||
        i.senderName.toLowerCase().includes(q) ||
        i.body.toLowerCase().includes(q)
    );
  }, [epostItems, epSearch]);

  const handlePublishEPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!epTitle.trim()) return;
    setBusy(true);
    setBanner(null);
    try {
      const postNo = `EP/${new Date().getFullYear()}/${String(epostItems.length + 1).padStart(4, '0')}`;
      await createEPostItem({
        officeId,
        districtId,
        postNo,
        category: epCategory,
        title: epTitle.trim(),
        senderName: currentOfficerName,
        senderBranch: identity.staffProfile?.staffDivision || officeName,
        targetBranches: epTargets.length > 0 ? epTargets : ['ALL'],
        body: epBody.trim() || epTitle.trim(),
        attachmentUrl: epAttachmentUrl.trim() || undefined,
        attachmentName: epAttachmentName.trim() || undefined,
        createdByUid: user.uid,
        createdByName: currentOfficerName,
        createdDate: new Date().toISOString().slice(0, 10),
      });
      setEpTitle('');
      setEpBody('');
      setEpAttachmentUrl('');
      setEpAttachmentName('');
      setShowNewEpost(false);
      await loadAll();
      setBanner({
        type: 'ok',
        text: t(lang, 'e-Post ලේඛනය සියලු අංශ වෙත නිකුත් කරන ලදී.', 'e-Post item published to office.', 'e-Post வெளியிடப்பட்டது.'),
      });
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Failed to publish e-Post.' });
    } finally {
      setBusy(false);
    }
  };

  const handleConvert = async (item: EPostItemRecord) => {
    setConvertingId(item.id);
    setBanner(null);
    try {
      const res = await onConvertToInward(item);
      await loadAll();
      setBanner({
        type: 'ok',
        text: t(
          lang,
          `"${item.title}" ලැබෙන ලිපියක් ලෙස (${res.inwardNo}) ලියාපදිංචි කරන ලදී.`,
          `Converted to Inward Letter (${res.inwardNo}).`,
          `உள்வரும் கடிதமாக (${res.inwardNo}) மாற்றப்பட்டது.`
        ),
      });
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Conversion failed.' });
    } finally {
      setConvertingId(null);
    }
  };

  // Connect computed channel key & label
  const activeChannel = useMemo(() => {
    if (channelType === 'office') {
      return {
        key: 'office',
        label: t(lang, 'සියලු කාර්යාල පොදු නාලිකාව', 'All Office Notice Channel', 'அலுவலகப் பொது அலைவரிசை'),
      };
    }
    if (channelType === 'branch') {
      const b = DS_BRANCH_AND_SOCIAL_OPTIONS.find((x) => x.key === branchKey);
      return {
        key: `branch_${branchKey}`,
        label: b ? getBranchLabel(b.divisionName, lang) : branchKey,
      };
    }
    const target = staffMembers.find((s) => s.uid === directOfficerUid);
    const pair = [user.uid, directOfficerUid].sort().join('_');
    return {
      key: `dm_${pair}`,
      label: target ? target.displayName : 'Direct Officer',
      recipientUid: target?.uid,
      recipientName: target?.displayName,
    };
  }, [channelType, branchKey, directOfficerUid, staffMembers, user.uid, lang]);

  const channelMessages = useMemo(
    () => messages.filter((m) => m.channelKey === activeChannel.key),
    [messages, activeChannel.key]
  );

  const handleSendConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgText.trim()) return;
    setBusy(true);
    setBanner(null);
    try {
      await sendConnectMessage({
        officeId,
        districtId,
        channelType,
        channelKey: activeChannel.key,
        channelLabel: activeChannel.label,
        senderUid: user.uid,
        senderName: currentOfficerName,
        senderRoleLabel: currentRoleLabel,
        recipientUid: activeChannel.recipientUid,
        recipientName: activeChannel.recipientName,
        body: msgText.trim(),
        attachmentUrl: msgAttachUrl.trim() || undefined,
      });
      setMsgText('');
      setMsgAttachUrl('');
      await loadAll();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Message send failed.' });
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-10 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>{t(lang, 'පූරණය වෙමින්...', 'Loading...', 'ஏற்றப்படுகிறது...')}</span>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {banner && (
        <div
          className={`rounded-xl px-4 py-2.5 text-xs font-semibold flex items-center justify-between ${
            banner.type === 'ok'
              ? 'bg-emerald-50 border border-emerald-300 text-emerald-900 dark:bg-emerald-950/60 dark:border-emerald-700 dark:text-emerald-100'
              : 'bg-rose-50 border border-rose-300 text-rose-900 dark:bg-rose-950/60 dark:border-rose-700 dark:text-rose-100'
          }`}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} className="cursor-pointer font-bold">
            ✕
          </button>
        </div>
      )}

      {mode === 'epost' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold text-slate-950 dark:text-white flex items-center gap-2">
                <Megaphone className="w-5 h-5 text-indigo-600" />
                <span>
                  {t(
                    lang,
                    'කඩදාසි රහිත විද්‍යුත් තැපෑල (e-Post — චක්‍රලේඛ, මතක සටහන් සහ PDF හුවමාරු)',
                    'Paperless e-Post (Circulars, Memos & PDF Exchange)',
                    'காகிதமில்லா e-Post (சுற்றறிக்கைகள் & PDF)'
                  )}
                </span>
              </h3>
              <p className="text-xs text-slate-500">
                {t(
                  lang,
                  'සියලු චක්‍රලේඛ හා PDF ලේඛන ක්ෂණිකව බෙදා හරින්න; අවශ්‍ය විට 1-Click මගින් ලැබෙන ලිපියක් (Inward Letter) බවට හරවන්න.',
                  'Publish office-wide circulars, memos & PDFs and convert any item to a formal Inward Letter with 1 click.',
                  'சுற்றறிக்கைகள் & PDF களை வெளியிட்டு ஒரே கிளிக்கில் உள்வரும் கடிதமாக மாற்றவும்.'
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={epSearch}
                onChange={(e) => setEpSearch(e.target.value)}
                placeholder={t(lang, 'e-Post සොයන්න...', 'Search e-Post...', 'தேடுக...')}
                className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
              <button
                type="button"
                onClick={() => setShowNewEpost((v) => !v)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{t(lang, 'නව e-Post යවන්න', 'New e-Post', 'புதிய e-Post')}</span>
              </button>
            </div>
          </div>

          {showNewEpost && (
            <form
              onSubmit={handlePublishEPost}
              className="rounded-2xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/60 dark:bg-indigo-950/30 p-4 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">
                    {t(lang, 'වර්ගය', 'Category', 'வகை')}
                  </label>
                  <select
                    value={epCategory}
                    onChange={(e) => setEpCategory(e.target.value as EPostCategory)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  >
                    {EPOST_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c[lang] || c.en}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold mb-1">
                    {t(lang, 'මාතෘකාව / විෂය *', 'Title / Subject *', 'தலைப்பு *')}
                  </label>
                  <input
                    type="text"
                    required
                    value={epTitle}
                    onChange={(e) => setEpTitle(e.target.value)}
                    placeholder={t(lang, 'උදා: 2027 රාජ්‍ය පරිපාලන චක්‍රලේඛ අංක...', 'e.g. Public Admin Circular No...', 'எ.கா: சுற்றறிக்கை...')}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">
                  {t(lang, 'විස්තරය / පණිවිඩය', 'Message / Summary', 'விவரம்')}
                </label>
                <textarea
                  rows={2}
                  value={epBody}
                  onChange={(e) => setEpBody(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">
                    {t(lang, 'PDF / Google Drive සබැඳිය (විකල්ප)', 'PDF / Google Drive Attachment URL', 'PDF / Drive இணைப்பு')}
                  </label>
                  <input
                    type="url"
                    value={epAttachmentUrl}
                    onChange={(e) => setEpAttachmentUrl(e.target.value)}
                    placeholder="https://drive.google.com/..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">
                    {t(lang, 'ගොනු නාමය (විකල්ප)', 'Attachment Title', 'ஆவணப் பெயர்')}
                  </label>
                  <input
                    type="text"
                    value={epAttachmentName}
                    onChange={(e) => setEpAttachmentName(e.target.value)}
                    placeholder="Circular_2027_01.pdf"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">
                  {t(lang, 'ලැබිය යුතු අංශ', 'Target Branches', 'பெறும் பிரிவுகள்')}
                </label>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEpTargets(['ALL'])}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                      epTargets.includes('ALL')
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    {t(lang, 'සියලුම අංශ', 'All Branches', 'அனைத்து பிரிவுகள்')}
                  </button>
                  {DS_BRANCH_AND_SOCIAL_OPTIONS.map((b) => {
                    const checked = epTargets.includes(b.key);
                    return (
                      <button
                        key={b.key}
                        type="button"
                        onClick={() =>
                          setEpTargets((prev) => {
                            const cleaned = prev.filter((x) => x !== 'ALL');
                            return checked
                              ? cleaned.filter((x) => x !== b.key)
                              : [...cleaned, b.key];
                          })
                        }
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                          checked
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {getBranchLabel(b.divisionName, lang)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewEpost(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                >
                  {t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து')}
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                >
                  {busy ? t(lang, 'යවමින්...', 'Publishing...', 'அனுப்புகிறது...') : t(lang, 'e-Post නිකුත් කරන්න', 'Publish e-Post', 'வெளியிடு')}
                </button>
              </div>
            </form>
          )}

          {filteredEpost.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">
              {t(lang, 'තවම e-Post චක්‍රලේඛ හෝ ලේඛන නොමැත.', 'No e-Post circulars or PDFs published yet.', 'e-Post பதிவுகள் எதுவும் இல்லை.')}
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden">
              {filteredEpost.map((item) => {
                const catMeta = EPOST_CATEGORIES.find((c) => c.value === item.category);
                return (
                  <div key={item.id} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="font-mono font-bold text-indigo-700 dark:text-indigo-300">
                          {item.postNo}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-700 text-indigo-800 dark:text-indigo-200 font-semibold">
                          {catMeta?.[lang] || catMeta?.en || item.category}
                        </span>
                        <span className="font-mono text-slate-500">{item.createdDate}</span>
                        <span className="text-slate-600 dark:text-slate-300">
                          · {item.senderName}
                        </span>
                      </div>
                      <h4 className="text-sm font-extrabold text-slate-950 dark:text-white">
                        {item.title}
                      </h4>
                      {item.body && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 whitespace-pre-wrap">
                          {item.body}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                        <span className="text-slate-500">
                          {t(lang, 'ඉලක්ක අංශ:', 'Targets:', 'இலக்கு:')} {item.targetBranches.join(', ')}
                        </span>
                        {item.attachmentUrl && (
                          <a
                            href={item.attachmentUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-blue-600 dark:text-cyan-300 font-bold hover:underline"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>{item.attachmentName || 'Open PDF / Attachment'}</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {item.convertedInwardNo ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200 text-xs font-bold">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>
                            {t(lang, 'ලැබෙන ලිපියක් විය:', 'Inward:', 'மாற்றப்பட்டது:')} {item.convertedInwardNo}
                          </span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={convertingId === item.id}
                          onClick={() => void handleConvert(item)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                        >
                          <ArrowRightCircle className="w-4 h-4" />
                          <span>
                            {convertingId === item.id
                              ? t(lang, 'පරිවර්තනය වෙමින්...', 'Converting...', 'மாற்றுகிறது...')
                              : t(lang, 'ලැබෙන ලිපියක් බවට හරවන්න', 'Convert to Inward Letter', 'உள்வரும் கடிதமாக மாற்று')}
                          </span>
                        </button>
                      )}

                      <SaveToMyDriveButton
                        logicalKey={`epost_${item.id}`}
                        title={item.title}
                        category="letters"
                        lang={lang}
                        compact
                        getFile={() => {
                          const blob = buildKeyValueWordDocBlob(
                            item.title,
                            `e-Post Circular / Memo | ${item.category}`,
                            [
                              [t(lang, 'මාතෘකාව', 'Title', 'தலைப்பு'), item.title],
                              [t(lang, 'වර්ගය', 'Category', 'வகை'), item.category],
                              [t(lang, 'යවන්නා', 'Sender', 'அனுப்புநர்'), item.senderName],
                              [t(lang, 'ඉලක්ක අංශ', 'Target Branches', 'இலக்கு பிரிவுகள்'), item.targetBranches.join(', ')],
                              [t(lang, 'ලැබෙන ලිපි අංකය', 'Converted Inward No', 'உள்வரும் எண்'), item.convertedInwardNo || '—'],
                              [t(lang, 'විස්තරය', 'Content', 'விவரம்'), item.body || '—'],
                              [t(lang, 'ඇමුණුම් සබැඳිය', 'Attachment URL', 'இணைப்பு'), item.attachmentUrl || '—'],
                            ]
                          );
                          const safeName = item.title.replace(/[^a-zA-Z0-9\u0D80-\u0DFF_-]+/g, '_').slice(0, 60) || item.id;
                          return {
                            blob,
                            fileName: `ePost_${safeName}.doc`,
                            mimeType: 'application/msword',
                          };
                        }}
                      />

                      {canDeleteItem(item) && (
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteEPostItem(item.id);
                            await loadAll();
                          }}
                          className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                          title={t(lang, 'මකන්න', 'Delete', 'நீக்கு')}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {mode === 'connect' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[500px]">
          {/* Channel Switcher Left Pane */}
          <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-700 p-4 space-y-4 bg-slate-50/70 dark:bg-slate-950/40">
            <div>
              <h3 className="text-sm font-extrabold text-slate-950 dark:text-white flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-blue-600" />
                <span>{t(lang, 'Connect — අභ්‍යන්තර සන්නිවේදන ජාලය', 'Connect — Internal Office Messaging', 'Connect — உள் செய்தி அமைப்பு')}</span>
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {t(lang, 'කාර්යාල පොදු, අංශ මට්ටමේ හෝ සෘජු නිලධාරී පණිවිඩ හුවමාරුව.', 'Office-wide, branch channels, and 1-to-1 staff messaging.', 'அலுவலகம், பிரிவு மற்றும் நேரடி செய்திகள்.')}
              </p>
            </div>

            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => setChannelType('office')}
                className={`w-full flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs font-bold cursor-pointer ${
                  channelType === 'office'
                    ? 'bg-blue-600 text-white'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700'
                }`}
              >
                <Users className="w-4 h-4 shrink-0" />
                <span>{t(lang, 'සියලු කාර්යාල පොදු නාලිකාව', 'All Office Channel', 'அலுவலகப் பொது அலைவரிசை')}</span>
              </button>
              <button
                type="button"
                onClick={() => setChannelType('branch')}
                className={`w-full flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs font-bold cursor-pointer ${
                  channelType === 'branch'
                    ? 'bg-blue-600 text-white'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700'
                }`}
              >
                <Building2 className="w-4 h-4 shrink-0" />
                <span>{t(lang, 'අංශ නාලිකා (Branch Channels)', 'Branch Channels', 'பிரிவு அலைவரிசைகள்')}</span>
              </button>
              <button
                type="button"
                onClick={() => setChannelType('direct')}
                className={`w-full flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs font-bold cursor-pointer ${
                  channelType === 'direct'
                    ? 'bg-blue-600 text-white'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700'
                }`}
              >
                <Send className="w-4 h-4 shrink-0" />
                <span>{t(lang, 'සෘජු නිලධාරී පණිවිඩ (1-to-1)', 'Direct Officer Message', 'நேரடி அதிகாரி செய்தி')}</span>
              </button>
            </div>

            {channelType === 'branch' && (
              <div>
                <label className="block text-[11px] font-bold mb-1">
                  {t(lang, 'අංශය තෝරන්න', 'Select Branch', 'பிரிவைத் தேர்ந்தெடுக்கவும்')}
                </label>
                <select
                  value={branchKey}
                  onChange={(e) => setBranchKey(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                >
                  {DS_BRANCH_AND_SOCIAL_OPTIONS.map((b) => (
                    <option key={b.key} value={b.key}>
                      {getBranchLabel(b.divisionName, lang)}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {channelType === 'direct' && (
              <div>
                <label className="block text-[11px] font-bold mb-1">
                  {t(lang, 'නිලධාරියා තෝරන්න', 'Select Officer', 'அதிகாரியைத் தேர்ந்தெடுக்கவும்')}
                </label>
                <select
                  value={directOfficerUid}
                  onChange={(e) => setDirectOfficerUid(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                >
                  {staffMembers
                    .filter((s) => s.uid !== user.uid)
                    .map((s) => (
                      <option key={s.uid} value={s.uid}>
                        {s.displayName} ({s.designation || s.role})
                      </option>
                    ))}
                </select>
              </div>
            )}
          </div>

          {/* Message Feed Right Pane */}
          <div className="lg:col-span-8 flex flex-col justify-between">
            <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <div className="font-bold text-sm text-slate-950 dark:text-white">
                {activeChannel.label}
              </div>
              <span className="text-[11px] font-mono text-slate-500">
                {channelMessages.length} {t(lang, 'පණිවිඩ', 'messages', 'செய்திகள்')}
              </span>
            </div>

            <div className="flex-1 p-4 space-y-3 overflow-y-auto max-h-[380px]">
              {channelMessages.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-500">
                  {t(lang, 'මෙම නාලිකාවේ තවම පණිවිඩ නොමැත. පළමු පණිවිඩය යවන්න.', 'No messages in this channel yet. Start the conversation below.', 'இந்த அலைவரிசையில் இன்னும் செய்திகள் இல்லை.')}
                </div>
              ) : (
                channelMessages.map((m) => {
                  const mine = m.senderUid === user.uid;
                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-xs space-y-1 ${
                          mine
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <div className={`text-[10px] font-bold ${mine ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'}`}>
                          {m.senderName} {m.senderRoleLabel ? `· ${m.senderRoleLabel}` : ''} ·{' '}
                          {m.sentAtIso.slice(0, 16).replace('T', ' ')}
                        </div>
                        <p className="whitespace-pre-wrap leading-relaxed">{m.body}</p>
                        {m.attachmentUrl && (
                          <a
                            href={m.attachmentUrl}
                            target="_blank"
                            rel="noreferrer"
                            className={`inline-flex items-center gap-1 text-[11px] font-bold underline ${
                              mine ? 'text-amber-200' : 'text-blue-600 dark:text-cyan-300'
                            }`}
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>{m.attachmentName || 'Attachment'}</span>
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <form
              onSubmit={handleSendConnect}
              className="p-3.5 border-t border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/40 space-y-2"
            >
              <div className="flex flex-wrap sm:flex-nowrap gap-2">
                <input
                  type="text"
                  required
                  value={msgText}
                  onChange={(e) => setMsgText(e.target.value)}
                  placeholder={t(lang, 'පණිවිඩය මෙහි ලියන්න...', 'Write a message...', 'செய்தியை உள்ளிடவும்...')}
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
                <input
                  type="url"
                  value={msgAttachUrl}
                  onChange={(e) => setMsgAttachUrl(e.target.value)}
                  placeholder={t(lang, 'සබැඳිය (විකල්ප)', 'Attachment URL (optional)', 'இணைப்பு (விருப்பம்)')}
                  className="sm:w-48 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{t(lang, 'යවන්න', 'Send', 'அனுப்பு')}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
