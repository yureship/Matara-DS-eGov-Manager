import React, { useState } from 'react';
import { Check, Cloud, Copy, Lightbulb, Link2 } from 'lucide-react';
import { GAS_SCRIPT_SOURCE } from '../data/gasScriptSource';
import {
  getConfiguredGasUrl,
  isValidGasUrl,
  setConfiguredGasUrl,
} from '../services/apiClient';
import { AuthSession, TrilingualLang } from '../types/staff';
import { getUi } from '../utils/i18n';

interface DeploymentAndIdeasViewProps {
  session: AuthSession;
  lang: TrilingualLang;
  onReconnect: () => Promise<void>;
}

export const DeploymentAndIdeasView: React.FC<DeploymentAndIdeasViewProps> = ({
  session,
  lang,
  onReconnect,
}) => {
  const ui = getUi(lang);
  const t = ui.deploy;
  const [gasUrl, setGasUrl] = useState(getConfiguredGasUrl());
  const [copiedCode, setCopiedCode] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  const handleCopyCode = async () => {
    await navigator.clipboard.writeText(GAS_SCRIPT_SOURCE);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleSaveConnection = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg('');
    const trimmed = gasUrl.trim();
    if (trimmed && !isValidGasUrl(trimmed)) {
      setStatusMsg('කරුණාකර වලංගු https://script.google.com/macros/s/.../exec URL එකක් ඇතුළත් කරන්න.');
      return;
    }
    setConfiguredGasUrl(trimmed);
    await onReconnect();
    setStatusMsg(trimmed ? 'සජීවී Google Apps Script හා සම්බන්ධ විය.' : 'Sandbox පෙරදසුන් ප්‍රකාරයට මාරු විය.');
  };

  const smartIdeas = [
    {
      title: '01. QR ඩිජිටල් හැඳුනුම්පත හා ක්ෂණික සත්‍යාපනය',
      si: 'සෑම නිලධාරියෙකුගේම Personal File Dossier මුද්‍රණයේ QR කේතයක් ඇතුළත් කිරීමෙන් ස්ථාන මාරු හෝ විශ්‍රාම ලිපිගොනු පරීක්ෂාවේදී නිවැරදිභාවය ක්ෂණිකව තහවුරු කළ හැක.',
    },
    {
      title: '02. වැටුප් වර්ධක හා විශ්‍රාම ඇඟවීම් රේඩාරය',
      si: 'LAST_INCREMENT_DATE සහ DATE_OF_BIRTH ඇසුරෙන් මාස 12 සම්පූර්ණ වන වැටුප් වර්ධක, වයස අවුරුදු 60 විශ්‍රාම දින, සහ පරිවාස කාල අවසන් වීම් ස්වයංක්‍රීයව Alert Dashboard එකේ පෙන්වයි.',
    },
    {
      title: '03. Google Drive ස්කෑන් කළ ලිපිගොනු සබැඳි',
      si: 'පුද්ගලික ලිපිගොනුවේ ඇති පත්වීම් ලිපි, EB සහතික, සහ උප්පැන්න සහතික PDF Google Drive ෆෝල්ඩරයක තබා එහි Link එක පමණක් Google Sheet එකට සම්බන්ධ කළ හැක.',
    },
    {
      title: '04. සතිපතා ස්වයංක්‍රීය Email හා WhatsApp සාරාංශ',
      si: 'Google Apps Script Time-Driven Trigger එකක් මගින් සෑම සඳුදා උදෑසනකම එම සතියේ වැටුප් වර්ධක හිමි නිලධාරීන්ගේ ලැයිස්තුව ආයතන අංශයට Email හෝ WhatsApp හරහා යැවිය හැක.',
    },
    {
      title: '05. ත්‍රෛභාෂික නිල වාර්තා (සිංහල · தமிழ் · English)',
      si: 'ඔබේ Google Sheet හි ඇති _TAMIL සහ _ENGLISH තීරු භාවිතයෙන් රාජ්‍ය භාෂා ප්‍රතිපත්තියට අනුකූලව භාෂා තුනෙන්ම නිල වාර්තා Print කිරීමේ හැකියාව.',
    },
    {
      title: '06. Server-රහිත Cloudflare + Google Sheets ආරක්ෂාව',
      si: 'Node server එකක් නොමැතිව Cloudflare මත 100% නොමිලේ Host වන අතර, මුරපද Hash සහ HMAC Session ආරක්ෂාව Google Apps Script හි සැඟවුණු Sheet තුළ ආරක්ෂිතව පවතී.',
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{t.title}</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{t.subtitle}</p>
      </div>

      {/* GAS URL Connector */}
      <form onSubmit={handleSaveConnection} className="glass-panel rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <Link2 className="w-4 h-4 text-teal-800 dark:text-teal-300" />
            <span>{t.connectionTitle}</span>
          </div>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
            {t.activeMode}{' '}
            {session.mode === 'gas'
              ? ui.liveGoogleSheets
              : session.mode === 'firestore'
                ? 'Unified Cloud (Firestore)'
                : ui.sandboxPreview}
          </span>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="url"
            value={gasUrl}
            onChange={(e) => setGasUrl(e.target.value)}
            placeholder="https://script.google.com/macros/s/AKfycb.../exec"
            className="flex-1 px-3 py-2 text-xs font-mono glass-input rounded-xl"
          />
          <button
            type="submit"
            className="px-4 py-2 text-xs font-semibold text-white bg-teal-800 dark:bg-teal-600 rounded-xl hover:bg-teal-900 dark:hover:bg-teal-500 whitespace-nowrap shrink-0 transition-colors"
          >
            {t.saveConnectBtn}
          </button>
        </div>

        {statusMsg && <p className="text-xs text-teal-800 dark:text-teal-300 font-medium">{statusMsg}</p>}
      </form>

      {/* Deployment Guide */}
      <div className="glass-panel rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
          <Cloud className="w-4 h-4 text-teal-800 dark:text-teal-300" />
          <span>{t.guideTitle}</span>
        </div>

        <ol className="list-decimal list-inside space-y-2 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
          <li>
            ඔබේ Google Sheet එකේ <span className="font-mono font-semibold">staff Registar</span> tab එක විවෘත කර <span className="font-semibold">Extensions → Apps Script</span> වෙත යන්න.
          </li>
          <li>
            පහත ඇති <span className="font-mono font-semibold">Code.gs</span> කේතය Copy කර Apps Script editor එකේ Paste කර Save කරන්න.
          </li>
          <li>
            <span className="font-semibold">Deploy → Manage deployments → Edit → Version: New version → Deploy</span> තෝරා Web App URL එක යාවත්කාලීන කරන්න.
          </li>
          <li>
            AI Studio වෙතින් නව කේතය (Code/Zip) බාගත කර හෝ GitHub වෙත Push කර <span className="font-semibold">npm run build</span> මගින් සැකසෙන <span className="font-mono">dist</span> folder එක Cloudflare වෙත upload කරන්න.
          </li>
        </ol>

        <div className="pt-2">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">google-apps-script/Code.gs</span>
            <button
              type="button"
              onClick={handleCopyCode}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 glass-subtle rounded-lg hover:bg-white dark:hover:bg-white/15"
            >
              {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedCode ? t.copiedCodeBtn : t.copyCodeBtn}
            </button>
          </div>
          <pre className="p-4 bg-slate-900/95 dark:bg-slate-950/90 text-slate-100 border border-slate-800 dark:border-white/10 rounded-xl text-[11px] font-mono overflow-x-auto max-h-80 leading-relaxed">
            {GAS_SCRIPT_SOURCE}
          </pre>
        </div>
      </div>

      {/* Modern System Ideas */}
      <div className="glass-panel rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
          <Lightbulb className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          <span>{t.ideasTitle}</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {smartIdeas.map((idea) => (
            <div key={idea.title} className="p-4 glass-subtle rounded-xl space-y-1.5">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-white">{idea.title}</h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{idea.si}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
