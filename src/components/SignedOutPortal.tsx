import React, { useState } from 'react';
import {
  Clock,
  FileSpreadsheet,
  Globe,
  IdCard,
  KeyRound,
  MailCheck,
  Moon,
  ShieldCheck,
  Sun,
  Users,
} from 'lucide-react';
import { AppLanguage, StaffMember, ThemeMode } from '../types';
import { APP_STRINGS, t } from '../utils/i18n';
import { SriLankaEmblem, StateEmblemWatermark } from './SriLankaEmblem';
import { AccessibilityToolbar } from './AccessibilityToolbar';

interface SignedOutPortalProps {
  onSignIn: () => void;
  onNicSignIn: (nic: string, password: string) => Promise<void>;
  onEmailSignIn: (email: string, password: string) => Promise<void>;
  onSendResetEmail: (email: string) => Promise<void>;
  isSigningIn: boolean;
  notice: string | null;
  lang: AppLanguage;
  onSetLang: (lang: AppLanguage) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenCitizenPortal?: (tab?: 'apply' | 'track' | 'appointment' | 'iau') => void;
}

export const SignedOutPortal: React.FC<SignedOutPortalProps> = ({
  onSignIn,
  onNicSignIn,
  onEmailSignIn,
  onSendResetEmail,
  isSigningIn,
  notice,
  lang,
  onSetLang,
  theme,
  onToggleTheme,
  onOpenCitizenPortal,
}) => {
  const [authMode, setAuthMode] = useState<'nic' | 'google' | 'email' | 'reset'>('nic');
  const [nic, setNic] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [localMsg, setLocalMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busyAuth, setBusyAuth] = useState(false);

  const handleNicSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nic.trim() || !password) return;
    setBusyAuth(true);
    setLocalMsg(null);
    try {
      await onNicSignIn(nic.trim(), password);
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : '';
      setLocalMsg({
        type: 'err',
        text: rawMsg.includes('auth/network-request-failed')
          ? t(
              lang,
              'අන්තර්ජාල සම්බන්ධතාව හෝ Firewall / Ad-Blocker / VPN එකක් මගින් Google පිවිසුම් සේවාව අවහිර වී ඇත (auth/network-request-failed). කරුණාකර අන්තර්ජාලය, පරිගණකයේ දිනය/වේලාව පරීක්ෂා කර Incognito window එකකින් හෝ වෙනත් network එකකින් (උදා: Hotspot) උත්සාහ කරන්න.',
              'Network blocked while reaching Google sign-in (auth/network-request-failed). Check internet, Windows date/time, disable ad-blockers/VPN/firewall, or try an Incognito window / Mobile Hotspot.',
              'இணைய இணைப்பு அல்லது Firewall/Ad-Blocker காரணமாக உள்நுழைவு தடுக்கப்பட்டுள்ளது (auth/network-request-failed). Incognito சாளரம் அல்லது வேறு இணைய இணைப்பில் முயற்சிக்கவும்.'
            )
          : rawMsg.includes('invalid-credential') || rawMsg.includes('wrong-password')
            ? t(
                lang,
                'NIC / පරිශීලක නාමය හෝ මුරපදය වැරදිය. කරුණාකර නැවත පරීක්ෂා කරන්න.',
                'Invalid NIC / Username or password. Please check and try again.',
                'தவறான NIC / பயனர் பெயர் அல்லது கடவுச்சொல்.'
              )
            : rawMsg || 'NIC / Username sign-in failed.',
      });
    } finally {
      setBusyAuth(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    setBusyAuth(true);
    setLocalMsg(null);
    try {
      await onEmailSignIn(email.trim(), password);
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : '';
      setLocalMsg({
        type: 'err',
        text: rawMsg.includes('auth/network-request-failed')
          ? t(
              lang,
              'අන්තර්ජාල සම්බන්ධතාව හෝ Firewall / Ad-Blocker / VPN එකක් මගින් Google පිවිසුම් සේවාව අවහිර වී ඇත (auth/network-request-failed). කරුණාකර Incognito window එකකින් හෝ වෙනත් network එකකින් (උදා: Hotspot) උත්සාහ කරන්න.',
              'Network blocked while reaching Google sign-in (auth/network-request-failed). Check internet, date/time, disable ad-blockers/VPN, or try Incognito / Hotspot.',
              'இணைய இணைப்பு தடுக்கப்பட்டுள்ளது (auth/network-request-failed). Incognito அல்லது வேறு இணையத்தில் முயற்சிக்கவும்.'
            )
          : rawMsg || 'Email sign-in failed.',
      });
    } finally {
      setBusyAuth(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setBusyAuth(true);
    setLocalMsg(null);
    try {
      await onSendResetEmail(email.trim());
      setLocalMsg({
        type: 'ok',
        text: t(
          lang,
          `${email.trim()} වෙත මුරපදය වෙනස් කිරීමේ සබැඳිය (Password Reset Link) යවන ලදී.`,
          `Password reset link sent to ${email.trim()}. Check your inbox.`,
          `${email.trim()} என்ற மின்னஞ்சலுக்கு கடவுச்சொல் மீட்டமைப்பு இணைப்பு அனுப்பப்பட்டது.`
        ),
      });
    } catch (err) {
      setLocalMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to send reset link.',
      });
    } finally {
      setBusyAuth(false);
    }
  };

  const ambientBackdrop = (
    <>
      <div className="ds-ambient-orbs" aria-hidden="true">
        <div className="ds-orb ds-orb-1" />
        <div className="ds-orb ds-orb-2" />
        <div className="ds-orb ds-orb-3" />
        <div className="ds-orb ds-orb-4" />
        <div className="ds-ring ds-ring-1" />
        <div className="ds-ring ds-ring-2" />
      </div>
      <StateEmblemWatermark />
    </>
  );

  return (
    <div className="relative min-h-screen flex flex-col justify-between overflow-hidden">
      {ambientBackdrop}

      {/* Top Bar */}
      <header className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <SriLankaEmblem className="w-11 h-11" />
          <div>
            <p className="text-[11px] font-semibold tracking-wide text-slate-800 dark:text-cyan-300">
              {APP_STRINGS.officeFull[lang]}
            </p>
            <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-slate-950 dark:text-white">
              {APP_STRINGS.brandMain}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="inline-flex rounded-full glass-card-subtle p-1">
            {(
              [
                ['si', 'සිංහල'],
                ['en', 'EN'],
                ['ta', 'தமிழ்'],
              ] as [AppLanguage, string][]
            ).map(([code, label]) => (
              <button
                key={code}
                type="button"
                onClick={() => onSetLang(code)}
                className={`px-3 py-1 rounded-full text-xs font-semibold transition-all ${
                  lang === code
                    ? 'glass-cta shadow-sm'
                    : 'text-slate-700 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <AccessibilityToolbar lang={lang} compact />

          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full glass-card-subtle text-xs font-semibold text-slate-900 dark:text-slate-100 hover:bg-white/75 dark:hover:bg-white/15 transition-colors"
            aria-label="Toggle Light/Dark Theme"
          >
            {theme === 'dark' ? (
              <Sun className="w-3.5 h-3.5 text-amber-300" />
            ) : (
              <Moon className="w-3.5 h-3.5 text-indigo-700" />
            )}
            <span>{theme === 'dark' ? APP_STRINGS.actions.lightMode[lang] : APP_STRINGS.actions.darkMode[lang]}</span>
          </button>
        </div>
      </header>

      {/* Main Split Card */}
      <main className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-7 space-y-6">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full glass-card-subtle text-xs font-semibold text-slate-800 dark:text-cyan-200">
            <ShieldCheck className="w-4 h-4 shrink-0 text-cyan-600 dark:text-cyan-300" />
            <span>
              {t(
                lang,
                'මාතර කඩවත්සතර ප්‍රාදේශීය ලේකම් කාර්යාලයේ ඒකාබද්ධ ඩිජිටල් පාලන හා ආයතනික කළමනාකරණ පද්ධතිය',
                'Digital Governance & Institutional Management System · Matara Kadawathsathara DS',
                'மாத்தறை கடவத் சதர பிரதேச செயலகத்தின் ஒருங்கிணைந்த டிஜிட்டல் நிர்வாக அமைப்பு'
              )}
            </span>
          </div>

          <h2 className="text-3xl sm:text-5xl font-extrabold text-slate-950 dark:text-white leading-tight text-balance tracking-tight">
            {APP_STRINGS.brandMain}
          </h2>

          <p className="text-sm sm:text-base text-slate-800/90 dark:text-slate-200/85 leading-relaxed max-w-2xl">
            {t(
              lang,
              'සම්පත් පැතිකඩ, වාර්ෂික පාලන වාර්තාව, අංශ 8 සහ සමාජ සේවා විෂය කොටස් 16 සඳහා ඒකාබද්ධ ඩිජිටල් පාලන පද්ධතිය — මානව සම්පත්, ක්‍රියාකාරී, වසර 5 උපාය මාර්ගික හා ප්‍රසම්පාදන සැලසුම් සහ කාර්යාල මෙහෙයුම්.',
              'Integrated DS governance workspace for all 8 Secretariat Branches, 16 Social Services modules, Resource Profile, Annual Administration Report compilation, HR Plans (3D Gap & Cadre), Strategic & Procurement Plans, and Office Ops.',
              '8 பிரதான பிரிவுகள், 16 சமூக சேவைப் பிரிவுகள், வள விவரக்குறிப்பு, வருடாந்த நிர்வாக அறிக்கை, மனித வளத் திட்டம், செயற்றிட்டம் மற்றும் அலுவலக முகாமைத்துவத்திற்கான ஒருங்கிணைந்த தளம்.'
            )}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            <div className="glass-surface rounded-2xl p-4 space-y-2 transition-transform hover:-translate-y-0.5">
              <div className="w-9 h-9 rounded-xl bg-cyan-500/15 dark:bg-cyan-400/20 flex items-center justify-center text-cyan-700 dark:text-cyan-300">
                <IdCard className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-sm text-slate-950 dark:text-white">
                {t(lang, 'සම්පත් පැතිකඩ හා පාලන වාර්තා', 'Resource Profile & Admin Report', 'வள விவரம் & அறிக்கை')}
              </h3>
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                {t(
                  lang,
                  'වසර අනුව පරිච්ඡේද 16 යාවත්කාලීන කිරීම, සම්පූර්ණ ග්‍රන්ථය සකසා PDF/Word මුද්‍රණය.',
                  'Year-wise chapter compilation and full PDF/Word book printing for all officers.',
                  'அத்தியாயம் வாரியான வருடாந்த அறிக்கை தொகுப்பு மற்றும் PDF அச்சிடல்.'
                )}
              </p>
            </div>
            <div className="glass-surface rounded-2xl p-4 space-y-2 transition-transform hover:-translate-y-0.5">
              <div className="w-9 h-9 rounded-xl bg-violet-500/15 dark:bg-violet-400/20 flex items-center justify-center text-violet-700 dark:text-violet-300">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-sm text-slate-950 dark:text-white">
                {t(lang, 'Excel / Word සහ HR සැලසුම්', 'Excel / Word & HR Plans', 'Excel / Word & HR திட்டம்')}
              </h3>
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                {t(
                  lang,
                  'Excel හා Word වගු කෙලින්ම උඩුගත කර Fields වෙනස් කිරීම, HR 3D පරතර, ක්‍රියාකාරී හා ප්‍රසම්පාදන සැලසුම්.',
                  'Import Word/Excel templates into HR, Strategic, Activity & Procurement plans.',
                  'Excel/Word பதிவேற்றம் மற்றும் மனிதவள/செயற்றிட்ட முகாமைத்துவம்.'
                )}
              </p>
            </div>
            <div className="glass-surface rounded-2xl p-4 space-y-2 transition-transform hover:-translate-y-0.5">
              <div className="w-9 h-9 rounded-xl bg-pink-500/15 dark:bg-pink-400/20 flex items-center justify-center text-pink-700 dark:text-pink-300">
                <Users className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-sm text-slate-950 dark:text-white">
                {t(lang, 'ප්‍රධාන අංශ 10 සහ සමාජ සේවා 16', '10 Main Branches & Social Services 16', '10 பிரிவுகள் & சமூக சேவை 16')}
              </h3>
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                {t(
                  lang,
                  'ආයතන, පාලන, ගිණුම්, රෙජිස්ට්‍රාර්, සමෘද්ධි, ඉඩම්, සංවර්ධන, ග්‍රාම නිලධාරී, සමාජ සේවා සහ විශ්‍රාම වැටුප් අංශ.',
                  'Establishments, Admin, Accounts, Registrar, Samurdhi, Lands, Development, GN, Social Services & Pensions.',
                  'நிறுவனம், நிருவாகம், கணக்கு, பதிவாளர், சமுர்த்தி, காணி, அபிவிருத்தி, GN, சமூக சேவை & ஓய்வூதியம்.'
                )}
              </p>
            </div>
          </div>

          {onOpenCitizenPortal && (
            <div className="pt-1 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => onOpenCitizenPortal('apply')}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl border border-emerald-400/60 bg-emerald-600/95 px-5 py-3 text-sm font-bold text-white shadow-lg hover:bg-emerald-700 transition cursor-pointer"
              >
                <Globe className="w-4 h-4 shrink-0" />
                <span>
                  {t(
                    lang,
                    'මහජන e-සේවා පෝටලය (අයදුම් / QR / හමුවීම්)',
                    'Public Citizen e-Service Portal',
                    'பொது e-சேவை இணையதளம்'
                  )}
                </span>
              </button>
              <button
                type="button"
                onClick={() => onOpenCitizenPortal('iau')}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl border border-sky-400/60 bg-sky-700/95 px-5 py-3 text-sm font-bold text-white shadow-lg hover:bg-sky-800 transition cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>
                  {t(
                    lang,
                    'අභ්‍යන්තර කටයුතු ඒකකය (IAU / රහස්‍ය පැමිණිලි)',
                    'Internal Affairs Unit (IAU / Confidential)',
                    'உள் விவகார அலகு (IAU)'
                  )}
                </span>
              </button>
            </div>
          )}
        </div>

        {/* Sign-in Card */}
        <div className="lg:col-span-5">
          <div className="glass-surface rounded-3xl p-7 sm:p-8 space-y-5">
            <div className="text-center space-y-2.5">
              <div className="flex justify-center">
                <SriLankaEmblem className="w-16 h-16" />
              </div>
              <h3 className="text-lg font-bold text-slate-950 dark:text-white">
                {t(lang, 'නිලධාරී පිවිසුම', 'Officer Workspace Sign-In', 'உத்தியோகத்தர் உள்நுழைவு')}
              </h3>
              <p className="text-xs text-slate-700 dark:text-slate-300">
                {t(
                  lang,
                  'ඔබගේ ජාතික හැඳුනුම්පත් අංකය (NIC) සහ මුරපදය, හෝ Google ගිණුම භාවිතයෙන් පිවිසෙන්න.',
                  'Sign in using your Officer NIC & Password, Email, or Google Account.',
                  'உங்கள் NIC மற்றும் கடவுச்சொல் அல்லது Google கணக்கு மூலம் உள்நுழையவும்.'
                )}
              </p>
            </div>

            {/* Auth Mode Switcher */}
            <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl glass-card-subtle text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('nic');
                  setLocalMsg(null);
                }}
                className={`py-2 rounded-xl transition-all ${
                  authMode === 'nic'
                    ? 'glass-cta shadow-sm'
                    : 'text-slate-700 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                {t(lang, 'NIC / පරිශීලක', 'NIC / Username', 'NIC / பயனர்')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('google');
                  setLocalMsg(null);
                }}
                className={`py-2 rounded-xl transition-all ${
                  authMode === 'google'
                    ? 'glass-cta shadow-sm'
                    : 'text-slate-700 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                Google
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode(authMode === 'email' ? 'reset' : 'email');
                  setLocalMsg(null);
                }}
                className={`py-2 rounded-xl transition-all ${
                  authMode === 'email' || authMode === 'reset'
                    ? 'glass-cta shadow-sm'
                    : 'text-slate-700 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                Email
              </button>
            </div>

            {(notice || localMsg) && (
              <div
                className={`rounded-2xl px-4 py-3 text-xs leading-relaxed border ${
                  localMsg?.type === 'ok'
                    ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-950 dark:text-emerald-100'
                    : 'bg-amber-500/15 border-amber-500/35 text-amber-950 dark:text-amber-100'
                }`}
              >
                {localMsg ? localMsg.text : notice}
              </div>
            )}

            {authMode === 'nic' && (
              <form onSubmit={handleNicSubmit} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                    {t(
                      lang,
                      'ජා.හැ.අංකය (NIC) හෝ පරිශීලක නාමය (Username)',
                      'NIC Number or Username',
                      'தேசிய அடையாள அட்டை எண் / பயனர் பெயர்'
                    )}
                  </label>
                  <input
                    type="text"
                    required
                    value={nic}
                    onChange={(e) => setNic(e.target.value)}
                    placeholder="199512345678 / Super_Admin"
                    className="w-full px-3.5 py-2.5 rounded-xl glass-input text-sm font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                    {t(lang, 'මුරපදය (Password)', 'Password', 'கடவுச்சொல்')}
                  </label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-2.5 rounded-xl glass-input text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busyAuth || isSigningIn}
                  className="w-full py-2.5 rounded-full glass-cta text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <IdCard className="w-4 h-4" />
                  <span>
                    {busyAuth
                      ? t(lang, 'පිවිසෙමින්...', 'Signing in...', 'உள்நுழைகிறது...')
                      : t(lang, 'NIC / Username මගින් පිවිසෙන්න', 'Sign In with NIC / Username', 'NIC / பயனர் மூலம் உள்நுழையவும்')}
                  </span>
                </button>
                <p className="text-[11px] text-slate-700 dark:text-slate-300 text-center">
                  {t(
                    lang,
                    'ලබා දී ඇති NIC අංකය (හෝ Super_Admin වැනි Username) සහ මුරපදය ඇතුළත් කරන්න.',
                    'Enter the NIC number (or Username such as Super_Admin) and password issued by Admin.',
                    'வழங்கப்பட்ட NIC அல்லது பயனர் பெயர் மற்றும் கடவுச்சொல்லை உள்ளிடவும்.'
                  )}
                </p>
              </form>
            )}

            {authMode === 'google' && (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={onSignIn}
                  disabled={isSigningIn}
                  className="gsi-material-button w-full"
                >
                  <svg className="gsi-material-button-icon" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
                    />
                  </svg>
                  <span>
                    {isSigningIn
                      ? t(lang, 'පිවිසෙමින් පවතී...', 'Signing in...', 'உள்நுழைகிறது...')
                      : t(lang, 'Google ගිණුමෙන් පිවිසෙන්න', 'Sign in with Google', 'Google மூலம் உள்நுழையவும்')}
                  </span>
                </button>
              </div>
            )}

            {authMode === 'email' && (
              <form onSubmit={handleEmailSubmit} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                    {t(lang, 'විද්‍යුත් තැපෑල (Email)', 'Official Email', 'மின்னஞ்சல்')}
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="officer@gmail.com"
                    className="w-full px-3.5 py-2.5 rounded-xl glass-input text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                    {t(lang, 'මුරපදය (Password)', 'Password', 'கடவுச்சொல்')}
                  </label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-2.5 rounded-xl glass-input text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busyAuth || isSigningIn}
                  className="w-full py-2.5 rounded-full glass-cta text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>
                    {busyAuth
                      ? t(lang, 'පිවිසෙමින්...', 'Signing in...', 'உள்நுழைகிறது...')
                      : t(lang, 'Email මගින් පිවිසෙන්න', 'Sign In with Email', 'மின்னஞ்சல் மூலம் உள்நுழையவும்')}
                  </span>
                </button>
                <div className="text-right">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('reset');
                      setLocalMsg(null);
                    }}
                    className="text-xs font-semibold text-cyan-800 dark:text-cyan-300 underline"
                  >
                    {t(lang, 'මුරපදය අමතකද?', 'Forgot password?', 'கடவுச்சொல் மறந்ததா?')}
                  </button>
                </div>
              </form>
            )}

            {authMode === 'reset' && (
              <form onSubmit={handleResetSubmit} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                    {t(lang, 'ලියාපදිංචි Email ලිපිනය', 'Registered Officer Email', 'பதிவு செய்யப்பட்ட மின்னஞ்சல்')}
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="officer@gmail.com"
                    className="w-full px-3.5 py-2.5 rounded-xl glass-input text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busyAuth}
                  className="w-full py-2.5 rounded-full glass-cta text-sm font-semibold disabled:opacity-60"
                >
                  {t(lang, 'Reset සබැඳිය යවන්න', 'Send Password Reset Link', 'மீட்டமைப்பு இணைப்பை அனுப்பு')}
                </button>
              </form>
            )}

            <p className="text-[11px] text-slate-700/85 dark:text-slate-300/80 text-center leading-relaxed pt-1">
              {t(
                lang,
                'පළමු වරට Google මගින් පිවිසෙන නිලධාරීන් සඳහා System Admin අනුමැතිය අවශ්‍ය වේ.',
                'First-time Google users require System Admin approval and section assignment.',
                'முதல் முறை Google பயனர்களுக்கு நிர்வாகி அனுமதி தேவை.'
              )}
            </p>
          </div>
        </div>
      </main>

      <footer className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 py-4 text-xs text-slate-800/80 dark:text-slate-300/75 flex flex-wrap items-center justify-between gap-2 border-t border-white/25 dark:border-white/10">
        <span>{APP_STRINGS.officeFull[lang]}</span>
        <span>
          {APP_STRINGS.brandMain} · {APP_STRINGS.brandSubtitle[lang]}
        </span>
      </footer>
    </div>
  );
};

interface PendingAccessScreenProps {
  staffProfile: StaffMember | null;
  lang: AppLanguage;
  onSignOut: () => void;
  onRefresh: () => void;
  onSwitchAccount: () => void;
  switchBusy?: boolean;
  switchNotice?: string | null;
}

export const PendingAccessScreen: React.FC<PendingAccessScreenProps> = ({
  staffProfile,
  lang,
  onSignOut,
  onRefresh,
  onSwitchAccount,
  switchBusy,
  switchNotice,
}) => {
  const isSuspended = staffProfile?.status === 'suspended';

  return (
    <div className="relative min-h-screen flex items-center justify-center p-6 overflow-hidden">
      <div className="ds-ambient-orbs" aria-hidden="true">
        <div className="ds-orb ds-orb-1" />
        <div className="ds-orb ds-orb-2" />
        <div className="ds-orb ds-orb-3" />
        <div className="ds-orb ds-orb-4" />
        <div className="ds-ring ds-ring-1" />
        <div className="ds-ring ds-ring-2" />
      </div>
      <StateEmblemWatermark />
      <div className="relative z-10 glass-surface max-w-lg w-full rounded-3xl p-8 text-center space-y-6">
        <div className="flex justify-center">
          <SriLankaEmblem className="w-16 h-16" />
        </div>
        <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-700 dark:text-amber-300 flex items-center justify-center mx-auto">
          <Clock className="w-6 h-6" />
        </div>
        <div className="space-y-2">
          <h2 className="text-xl font-bold text-slate-950 dark:text-white">
            {isSuspended
              ? t(lang, 'ගිණුම තාවකාලිකව අත්හිටුවා ඇත', 'Account Access Suspended', 'கணக்கு அணுகல் இடைநிறுத்தப்பட்டது')
              : t(lang, 'පරිපාලක අනුමැතිය අපේක්ෂිතයි', 'Pending System Admin Approval', 'நிர்வாகி அனுமதி நிலுவையில் உள்ளது')}
          </h2>
          <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
            {isSuspended
              ? t(
                  lang,
                  `(${staffProfile?.email}) ගිණුම අත්හිටුවා ඇත. කරුණාකර System Admin අමතන්න.`,
                  `Your account (${staffProfile?.email}) is suspended. Please contact your System Administrator.`,
                  `உங்கள் கணக்கு (${staffProfile?.email}) இடைநிறுத்தப்பட்டுள்ளது.`
                )
              : t(
                  lang,
                  `(${staffProfile?.email || ''}) ගිණුම ලියාපදිංචි වී ඇත. System Admin විසින් ඔබට අදාළ විෂය කොටස් සහ ප්‍රවේශය ලබා දෙන තෙක් රැඳී සිටින්න.`,
                  `Your profile (${staffProfile?.email || ''}) is registered. Wait for System Admin approval and section assignment.`,
                  `உங்கள் கணக்கு (${staffProfile?.email || ''}) பதிவு செய்யப்பட்டுள்ளது. நிர்வாகி அனுமதி வழங்கும் வரை காத்திருக்கவும்.`
                )}
          </p>
        </div>

        {switchNotice && (
          <div className="rounded-2xl bg-amber-500/15 border border-amber-500/35 px-4 py-2.5 text-xs text-amber-950 dark:text-amber-100">
            {switchNotice}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onRefresh}
            disabled={switchBusy}
            className="px-5 py-2 rounded-full text-xs font-semibold glass-cta"
          >
            {t(lang, 'තත්ත්වය පරීක්ෂා කරන්න', 'Check Approval Status', 'நிலையைச் சரிபார்க்கவும்')}
          </button>
          <button
            type="button"
            onClick={onSwitchAccount}
            disabled={switchBusy}
            className="px-4 py-2 rounded-full text-xs font-semibold glass-card-subtle text-slate-900 dark:text-white hover:bg-white/70 dark:hover:bg-white/15 transition-colors"
          >
            {switchBusy
              ? t(lang, 'මාරු වෙමින්...', 'Switching...', 'மாறுகிறது...')
              : t(lang, 'වෙනත් Google ගිණුමකින් පිවිසෙන්න', 'Switch Google Account', 'கணக்கை மாற்றுக')}
          </button>
          <button
            type="button"
            onClick={onSignOut}
            disabled={switchBusy}
            className="px-4 py-2 rounded-full text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-white/30 dark:hover:bg-white/10 transition-colors"
          >
            {APP_STRINGS.actions.signOut[lang]}
          </button>
        </div>
      </div>
    </div>
  );
};

interface UnverifiedEmailScreenProps {
  email: string;
  lang: AppLanguage;
  onResendVerification: () => Promise<void>;
  onCheckVerified: () => Promise<void>;
  onSignOut: () => void;
}

export const UnverifiedEmailScreen: React.FC<UnverifiedEmailScreenProps> = ({
  email,
  lang,
  onResendVerification,
  onCheckVerified,
  onSignOut,
}) => {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const handleResend = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await onResendVerification();
      setMsg(
        t(
          lang,
          'තහවුරු කිරීමේ Email පණිවිඩය නැවත යවන ලදී. කරුණාකර Inbox / Spam පරීක්ෂා කරන්න.',
          'Verification email sent! Please check your inbox or spam folder.',
          'சரிபார்ப்பு மின்னஞ்சல் அனுப்பப்பட்டது!'
        )
      );
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Failed to send verification email.');
    } finally {
      setBusy(false);
    }
  };

  const handleCheck = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await onCheckVerified();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Could not verify status.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative min-h-screen flex items-center justify-center p-6 overflow-hidden">
      <div className="ds-ambient-orbs" aria-hidden="true">
        <div className="ds-orb ds-orb-1" />
        <div className="ds-orb ds-orb-2" />
        <div className="ds-orb ds-orb-3" />
        <div className="ds-orb ds-orb-4" />
        <div className="ds-ring ds-ring-1" />
        <div className="ds-ring ds-ring-2" />
      </div>
      <StateEmblemWatermark />
      <div className="relative z-10 glass-surface max-w-lg w-full rounded-3xl p-8 text-center space-y-6">
        <div className="flex justify-center">
          <SriLankaEmblem className="w-16 h-16" />
        </div>
        <div className="w-12 h-12 rounded-2xl bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 flex items-center justify-center mx-auto">
          <MailCheck className="w-6 h-6" />
        </div>
        <div className="space-y-2">
          <h2 className="text-xl font-bold text-slate-950 dark:text-white">
            {t(lang, 'ඔබගේ Email ගිණුම තහවුරු කරන්න', 'Verify Your Email Address', 'மின்னஞ்சலைச் சரிபார்க்கவும்')}
          </h2>
          <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
            {t(
              lang,
              `දත්ත ආරක්ෂාව සඳහා (${email}) වෙත ලැබී ඇති Email තහවුරු කිරීමේ සබැඳිය ක්ලික් කර, ඉන්පසු පහත "තහවුරු කළ බව පරීක්ෂා කරන්න" බොත්තම ඔබන්න.`,
              `Please click the verification link sent to (${email}), then click "I Verified My Email" below.`,
              `(${email}) க்கு அனுப்பப்பட்ட சரிபார்ப்பு இணைப்பை அழுத்தி, கீழே உள்ள பொத்தானை அழுத்தவும்.`
            )}
          </p>
        </div>

        {msg && (
          <div className="rounded-2xl bg-cyan-500/15 border border-cyan-500/35 px-4 py-2.5 text-xs text-slate-900 dark:text-cyan-100">
            {msg}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={handleCheck}
            className="px-5 py-2 rounded-full text-xs font-semibold glass-cta"
          >
            {t(lang, 'තහවුරු කළ බව පරීක්ෂා කරන්න', 'I Verified My Email', 'சரிபார்த்ததை உறுதி செய்')}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleResend}
            className="px-4 py-2 rounded-full text-xs font-semibold glass-card-subtle text-slate-900 dark:text-white"
          >
            {t(lang, 'Email නැවත යවන්න', 'Resend Email', 'மீண்டும் அனுப்பு')}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onSignOut}
            className="px-4 py-2 rounded-full text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-white/25 dark:hover:bg-white/10"
          >
            {APP_STRINGS.actions.signOut[lang]}
          </button>
        </div>
      </div>
    </div>
  );
};
