import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpenCheck,
  Building2,
  CalendarCheck,
  Clock,
  ExternalLink,
  FileCheck2,
  FileSpreadsheet,
  FolderKanban,
  Globe,
  IdCard,
  KeyRound,
  MailCheck,
  Moon,
  Phone,
  QrCode,
  Search,
  ShieldAlert,
  Star,
  Sun,
  Users,
} from 'lucide-react';
import { AppLanguage, StaffMember, ThemeMode } from '../types';
import { APP_STRINGS, t } from '../utils/i18n';
import { SriLankaEmblem, StateEmblemWatermark } from './SriLankaEmblem';
import { AccessibilityToolbar } from './AccessibilityToolbar';
import { GovPayLogo } from './GovPayLogo';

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
  onOpenCitizenPortal?: (tab?: 'apply' | 'track' | 'appointment' | 'iau' | 'hall_reservation' | 'feedback') => void;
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
  const [localMsg, setLocalMsg] = useState<{
    type: 'ok' | 'err';
    text: string;
    suggestAlt?: boolean;
  } | null>(null);
  const [busyAuth, setBusyAuth] = useState(false);

  const handleNicSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawId = nic.trim();
    if (!rawId || !password) return;
    setBusyAuth(true);
    setLocalMsg(null);
    try {
      if (rawId.includes('@')) {
        await onEmailSignIn(rawId, password);
      } else {
        await onNicSignIn(rawId, password);
      }
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : '';
      const isCredErr =
        rawMsg.includes('invalid-credential') ||
        rawMsg.includes('wrong-password') ||
        rawMsg.includes('user-not-found') ||
        rawMsg.includes('invalid-login-credentials');
      setLocalMsg({
        type: 'err',
        suggestAlt: isCredErr,
        text: rawMsg.includes('auth/network-request-failed')
          ? t(
              lang,
              'අන්තර්ජාල සම්බන්ධතාව හෝ Firewall / Ad-Blocker / VPN එකක් මගින් Google පිවිසුම් සේවාව අවහිර වී ඇත (auth/network-request-failed). කරුණාකර අන්තර්ජාලය, පරිගණකයේ දිනය/වේලාව පරීක්ෂා කර Incognito window එකකින් හෝ වෙනත් network එකකින් (උදා: Hotspot) උත්සාහ කරන්න.',
              'Network blocked while reaching Google sign-in (auth/network-request-failed). Check internet, Windows date/time, disable ad-blockers/VPN/firewall, or try an Incognito window / Mobile Hotspot.',
              'இணைய இணைப்பு அல்லது Firewall/Ad-Blocker காரணமாக உள்நுழைவு தடுக்கப்பட்டுள்ளது (auth/network-request-failed). Incognito சாளரம் அல்லது வேறு இணைய இணைப்பில் முயற்சிக்கவும்.'
            )
          : isCredErr
            ? t(
                lang,
                'NIC අංකය හෝ මුරපදය නොගැලපේ. ඔබගේ ගිණුම Gmail / Google හරහා ලියාපදිංචි වී ඇත්නම් NIC වෙනුවට "Google" හෝ "Email" tab එකෙන් පිවිසෙන්න (නැතිනම් පද්ධති පරිපාලක ලවා NIC + මුරපද පිවිසුම සක්‍රීය කරගන්න).',
                'NIC / Username or password did not match. If your account is registered with a Gmail / Email address, sign in using the Google or Email tab above (or ask System Admin to enable NIC + Password login for your profile).',
                'NIC அல்லது கடவுச்சொல் பொருந்தவில்லை. உங்கள் கணக்கு Google / மின்னஞ்சல் மூலம் பதிவு செய்யப்பட்டிருந்தால் Google அல்லது Email தாவல் வழியாக உள்நுழையவும்.'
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
      const isCredErr =
        rawMsg.includes('invalid-credential') ||
        rawMsg.includes('wrong-password') ||
        rawMsg.includes('user-not-found') ||
        rawMsg.includes('invalid-login-credentials');
      setLocalMsg({
        type: 'err',
        suggestAlt: isCredErr,
        text: rawMsg.includes('auth/network-request-failed')
          ? t(
              lang,
              'අන්තර්ජාල සම්බන්ධතාව හෝ Firewall / Ad-Blocker / VPN එකක් මගින් Google පිවිසුම් සේවාව අවහිර වී ඇත (auth/network-request-failed). කරුණාකර Incognito window එකකින් හෝ වෙනත් network එකකින් (උදා: Hotspot) උත්සාහ කරන්න.',
              'Network blocked while reaching Google sign-in (auth/network-request-failed). Check internet, date/time, disable ad-blockers/VPN, or try Incognito / Hotspot.',
              'இணைய இணைப்பு தடுக்கப்பட்டுள்ளது (auth/network-request-failed). Incognito அல்லது வேறு இணையத்தில் முயற்சிக்கவும்.'
            )
          : isCredErr
            ? t(
                lang,
                'Email ලිපිනය හෝ මුරපදය වැරදිය — ඔබ Google ගිණුමෙන් පමණක් ලියාපදිංචි වී ඇත්නම් "Google" tab එක භාවිතා කරන්න, නැතිනම් පහත "මුරපදය අමතකද?" මගින් නව මුරපදයක් සකසන්න.',
                'Email or password is incorrect. If you originally registered with Google, use the Google tab or click "Forgot password?" below to set a password.',
                'மின்னஞ்சல் அல்லது கடவுச்சொல் தவறானது. Google மூலம் பதிவு செய்திருந்தால் Google தாவலைப் பயன்படுத்தவும்.'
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

  const openPortal = (tab: 'apply' | 'track' | 'appointment' | 'iau' | 'hall_reservation' | 'feedback') => {
    if (onOpenCitizenPortal) onOpenCitizenPortal(tab);
  };

  const citizenServices: Array<{
    tab: 'apply' | 'track' | 'appointment' | 'iau' | 'hall_reservation' | 'feedback';
    title: string;
    desc: string;
    meta: string;
    icon: React.ReactNode;
    accentClass: string;
    spanClass?: string;
  }> = [
    {
      tab: 'apply',
      title: t(lang, 'සේවා මාර්ගෝපදේශය සහ ලේඛන පිරික්සුම් ලැයිස්තුව', 'Service Guide & Document Checklist', 'சேவை வழிகாட்டி & ஆவணப் பட்டியல்'),
      desc: t(
        lang,
        'මාර්ගගත අයදුම් කිරීම ළඟදීම — කාර්යාලයට පැමිණීමට පෙර අංශ 10 සේවා සහ රැගෙන ආ යුතු ලේඛන මෙතැනින් පරීක්ෂා කර මුද්‍රණය කරගන්න.',
        'Online applications coming soon — browse all 10 branches, check required documents before visiting, and print your checklist.',
        'இணைய விண்ணப்பம் விரைவில் — 10 பிரிவுகளின் தேவையான ஆவணங்களை முன்னதாகப் பார்த்து அச்சிடுங்கள்.'
      ),
      meta: t(lang, '01. අංශ 10 මාර්ගෝපදේශය · පිවිසුම අවශ්‍ය නැත', '01. Coming Soon Online · Checklist Ready', '01. விரைவில் · ஆவணப் பட்டியல்'),
      icon: <FileCheck2 className="w-5 h-5" />,
      accentClass: 'bg-emerald-500/15 text-emerald-700 dark:bg-emerald-400/20 dark:text-emerald-300',
    },
    {
      tab: 'track',
      title: t(lang, 'තත්ත්වය සහ QR පරීක්ෂාව', 'Track Status & QR Verify', 'நிலை & QR சரிபார்ப்பு'),
      desc: t(
        lang,
        'ලැබුණු යොමු අංකය (MDS-...) මගින් අයදුම්පත් ප්‍රගතිය බලා නිල QR ලේඛන සත්‍යාපනය කරන්න.',
        'Check application progress using your reference code and verify official QR documents.',
        'Ref Code மூலம் விண்ணப்ப நிலையையும் QR ஆவணங்களையும் சரிபார்க்கவும்.'
      ),
      meta: t(lang, '02. ක්ෂණික පරීක්ෂාව', '02. Instant lookup', '02. உடனடி சரிபார்ப்பு'),
      icon: <Search className="w-5 h-5" />,
      accentClass: 'bg-violet-500/15 text-violet-700 dark:bg-violet-400/20 dark:text-violet-300',
    },
    {
      tab: 'appointment',
      title: t(lang, 'මාර්ගගත හමුවීම් (අංශ 10)', 'Online Appointments (10 Branches)', 'சந்திப்புகள் (10 பிரிவுகள்)'),
      desc: t(
        lang,
        'ප්‍රධාන අංශ 10න් අදාළ අංශය වෙනම තෝරා වේලාවක් වෙන්කර SMS / WhatsApp දැනුම්දීම් ලබාගන්න.',
        'Book time slots across all 10 branches individually and receive SMS / WhatsApp updates.',
        '10 பிரிவுகளில் நேரத்தைப் பதிவு செய்து SMS / WhatsApp அறிவிப்பைப் பெறுங்கள்.'
      ),
      meta: t(lang, '03. පෝලිම් රහිත සේවාව', '03. Queue-free booking', '03. வரிசையற்ற சேவை'),
      icon: <CalendarCheck className="w-5 h-5" />,
      accentClass: 'bg-cyan-500/15 text-cyan-700 dark:bg-cyan-400/20 dark:text-cyan-300',
    },
    {
      tab: 'iau',
      title: t(lang, 'අභ්‍යන්තර කටයුතු ඒකකය (IAU)', 'Internal Affairs Unit (IAU)', 'உள் விவகார அலகு (IAU)'),
      desc: t(
        lang,
        'අල්ලස්/දූෂණ රහස්‍ය පැමිණිලි · Call / WhatsApp 0703734663 · Email · CIABOC 1954 · QR පෝරමය.',
        'Confidential complaints · Call / WhatsApp 0703734663 · Email · CIABOC 1954 · QR Form.',
        'ரகசிய புகார்கள் · 0703734663 · WhatsApp · Email · CIABOC 1954 · QR.'
      ),
      meta: t(lang, '04. රහස්‍යභාවය සුරැකේ', '04. Strictly confidential', '04. இரகசியம் காக்கப்படும்'),
      icon: <ShieldAlert className="w-5 h-5" />,
      accentClass: 'bg-sky-500/15 text-sky-700 dark:bg-sky-400/20 dark:text-sky-300',
    },
    {
      tab: 'hall_reservation',
      title: t(
        lang,
        'ශාලා වෙන්කිරීම (ශ්‍රවණාගාර හා රැස්වීම් ශාලා)',
        'Hall Reservation (District & DS Auditoriums)',
        'மண்டப முன்பதிவு (கேட்போர் கூடம் & மண்டபங்கள்)'
      ),
      desc: t(
        lang,
        'සියලුම දිස්ත්‍රික් හා ප්‍රාදේශීය ලේකම් කාර්යාල ශාලා Live Calendar මගින් පරීක්ෂා කර වෙන්කරවා GovPay හෝ බැංකු රිසිට්පත් මගින් ගෙවීම් සිදු කරන්න.',
        'Browse halls across all District & Divisional Secretariats, check live calendar availability, reserve online, and pay via GovPay or Bank Deposit Slip.',
        'அனைத்து மாவட்ட/பிரதேச செயலக மண்டபங்களின் நேரடி நாட்காட்டியைப் பார்த்து முன்பதிவு செய்து GovPay / வங்கி ரசீது மூலம் செலுத்துங்கள்.'
      ),
      meta: t(
        lang,
        '05. සජීවී දින දර්ශනය · GovPay මාර්ගගත ගෙවීම්',
        '05. Live Calendar · GovPay & Bank Slip',
        '05. நேரடி நாட்காட்டி · GovPay'
      ),
      icon: <Building2 className="w-5 h-5" />,
      accentClass: 'bg-teal-500/15 text-teal-700 dark:bg-teal-400/20 dark:text-teal-300',
    },
    {
      tab: 'feedback',
      title: t(
        lang,
        'මහජන ප්‍රතිවාර — FOS / සේවාව ඇගයීම',
        'Citizen Feedback — FOS / Rate My Service',
        'மக்கள் கருத்து — FOS / சேவை மதிப்பீடு'
      ),
      desc: t(
        lang,
        'අංශ 10 සේවා ගුණාත්මකභාවය සහ කාර්ය මණ්ඩල හැසිරීම පිළිබඳ ඔබගේ අවංක අදහස් පිවිසුමකින් තොරව ලබා දෙන්න (Tablet Kiosk / QR).',
        'Rate service quality and staff support across all 10 branches with no login required (supports Tablet Kiosk & QR).',
        '10 பிரிவுகளின் சேவைத் தரம் மற்றும் பணியாளர் நடத்தை பற்றி உள்நுழையாமல் கருத்து தெரிவிக்கவும்.'
      ),
      meta: t(
        lang,
        '06. FOS / සේවා ඇගයීම · ටැබ්ලට් කියොස්ක් / QR',
        '06. FOS / Rate My Service · Kiosk & QR',
        '06. FOS / மதிப்பீடு · கியோஸ்க் / QR'
      ),
      icon: <Star className="w-5 h-5" />,
      accentClass: 'bg-indigo-500/15 text-indigo-700 dark:bg-indigo-400/20 dark:text-indigo-300',
    },
  ];

  return (
    <div className="relative min-h-screen flex flex-col justify-between">
      {ambientBackdrop}

      {/* Top Bar — z-50 ensures Accessibility popover always renders cleanly above main content */}
      <header className="relative z-50 w-full max-w-7xl mx-auto px-4 sm:px-6 pt-4 pb-2 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <SriLankaEmblem className="w-10 h-10 shrink-0" />
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-slate-950 dark:text-white whitespace-nowrap truncate">
              {APP_STRINGS.brandMain}
            </h1>
            <p className="text-[11px] font-medium text-slate-800/85 dark:text-cyan-200/85 truncate">
              {APP_STRINGS.officeFull[lang]}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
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
                className={`px-2.5 sm:px-3 py-1 rounded-full text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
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
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full glass-card-subtle text-xs font-semibold text-slate-900 dark:text-slate-100 hover:bg-white/80 dark:hover:bg-white/15 transition-colors whitespace-nowrap cursor-pointer"
            aria-label="Toggle Light/Dark Theme"
          >
            {theme === 'dark' ? (
              <Sun className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            ) : (
              <Moon className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
            )}
            <span className="hidden sm:inline">
              {theme === 'dark' ? APP_STRINGS.actions.lightMode[lang] : APP_STRINGS.actions.darkMode[lang]}
            </span>
          </button>
        </div>
      </header>

      {/* Main Split Layout: LEFT / TOP ON MOBILE = Public Citizen e-Service Portal + GovPay, RIGHT / BELOW ON MOBILE = Officer Sign-In */}
      <main
        id="main-content"
        className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 py-5 lg:py-7 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-7 items-stretch"
      >
        {/* LEFT COLUMN (FIRST ON MOBILE): Public Citizen e-Service Portal + GovPay */}
        <section
          aria-label={t(lang, 'මහජන e-සේවා පෝටලය', 'Public Citizen e-Service Portal', 'பொது e-சேவை இணையதளம்')}
          className="lg:col-span-7 xl:col-span-8 flex flex-col gap-5"
        >
          {/* Main Citizen Portal Hero Panel */}
          <div className="glass-surface rounded-3xl p-6 sm:p-7 flex-1 flex flex-col justify-between gap-6 shadow-xl">
            <div className="space-y-4">
              <div className="space-y-2">
                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 tracking-wide">
                  {t(
                    lang,
                    'මාතර කඩවත්සතර ප්‍රාදේශීය ලේකම් කාර්යාලය · මහජන සේවා ද්වාරය',
                    'Matara Kadawathsathara Divisional Secretariat · Public Access',
                    'மாத்தறை கடவத் சதர பிரதேச செயலகம் · பொது அணுகல்'
                  )}
                </p>
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div className="space-y-2 max-w-2xl">
                    <h2 className="text-2xl sm:text-3xl lg:text-[2.15rem] font-extrabold text-slate-950 dark:text-white leading-tight text-balance tracking-tight">
                      {t(
                        lang,
                        'මහජන e-සේවා පෝටලය',
                        'Public Citizen e-Service Portal',
                        'பொது e-சேவை இணையதளம்'
                      )}
                    </h2>
                    <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                      {t(
                        lang,
                        'කිසිදු පිවිසුමක් (Login) නොමැතිවම කාර්යාලයට පැමිණීමෙන් තොරව ඔබගේ රාජ්‍ය සේවා ඉල්ලීම්, තත්ත්ව පරීක්ෂාව, හමුවීම් වෙන්කිරීම සහ රහස්‍ය පැමිණිලි සිදු කරන්න.',
                        'Access government services online without logging in or visiting in person — apply, track QR receipts, book appointments across 10 branches, or contact IAU confidentially.',
                        'உள்நுழையாமல் மற்றும் அலுவலகத்திற்கு நேரில் வராமல் பொதுச் சேவைகள், QR சரிபார்ப்பு, 10 பிரிவு சந்திப்புகள் மற்றும் IAU புகார்களைப் பெறுங்கள்.'
                      )}
                    </p>
                  </div>

                  {onOpenCitizenPortal && (
                    <button
                      type="button"
                      onClick={() => openPortal('apply')}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-3 text-sm font-bold shadow-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Globe className="w-4 h-4 shrink-0" />
                      <span>
                        {t(lang, 'e-සේවා පෝටලයට පිවිසෙන්න', 'Open e-Service Portal', 'e-சேவை தளத்தைத் திற')}
                      </span>
                      <ArrowRight className="w-4 h-4 shrink-0" />
                    </button>
                  )}
                </div>
              </div>

              {/* 2x2 Interactive Service Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2">
                {citizenServices.map((svc) => (
                  <button
                    key={svc.tab}
                    type="button"
                    onClick={() => openPortal(svc.tab)}
                    className={`group text-left rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white/80 dark:bg-slate-900/55 hover:bg-white dark:hover:bg-slate-800/80 hover:border-emerald-400/70 dark:hover:border-emerald-400/50 p-4 transition-all duration-150 hover:-translate-y-0.5 flex flex-col justify-between gap-2.5 cursor-pointer ${svc.spanClass || ''}`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${svc.accentClass}`}>
                          {svc.icon}
                        </div>
                        <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 dark:group-hover:text-emerald-300 transition-transform group-hover:translate-x-0.5 shrink-0" />
                      </div>
                      <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        {svc.meta}
                      </p>
                      <h3 className="text-sm font-bold text-slate-950 dark:text-white leading-snug">
                        {svc.title}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {svc.desc}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Quiet direct contact strip for citizens */}
            <div className="pt-3 border-t border-slate-200/80 dark:border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-300">
              <span>
                {t(lang, 'ස්ථානය: Kotuwa, Matara · අංශ 10 සේවා', 'Location: Kotuwa, Matara · 10 Secretariat Branches', 'முகவரி: Kotuwa, Matara · 10 பிரிவுகள்')}
              </span>
              <div className="flex flex-wrap items-center gap-4 font-semibold">
                <a
                  href="tel:+94703734663"
                  className="inline-flex items-center gap-1.5 text-sky-700 dark:text-sky-300 hover:underline whitespace-nowrap"
                >
                  <Phone className="w-3.5 h-3.5 shrink-0" />
                  <span>IAU: 0703734663</span>
                </a>
                <a
                  href="tel:1954"
                  className="inline-flex items-center gap-1.5 text-rose-700 dark:text-rose-300 hover:underline whitespace-nowrap"
                >
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                  <span>CIABOC: 1954</span>
                </a>
              </div>
            </div>
          </div>

          {/* Prominent GovPay Official Payment Card with Logo & Future QR Slot */}
          <div className="glass-surface rounded-3xl p-5 sm:p-6 shadow-xl border border-emerald-500/25 dark:border-emerald-400/25">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
              <div className="space-y-3 flex-1 min-w-0">
                <GovPayLogo />
                <div className="space-y-1">
                  <h3 className="text-base font-bold text-slate-950 dark:text-white">
                    {t(
                      lang,
                      'රජයේ නිල මාර්ගගත ගෙවීම් ද්වාරය (GovPay)',
                      'Official Government Digital Payment Portal (GovPay)',
                      'அதிகாரப்பூர்வ அரசு டிஜිටல் கட்டண தளம் (GovPay)'
                    )}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                    {t(
                      lang,
                      'සේවා ගාස්තු, බලපත්‍ර සහ අනෙකුත් රාජ්‍ය ගෙවීම් ආරක්ෂිතව govpay.lk හරහා සිදු කර ලැබෙන රිසිට්පත් අංකය සුරැකිව තබාගන්න.',
                      'Pay official government fees securely online via govpay.lk and retain your transaction reference receipt.',
                      'அரசு சேவைக் கட்டணங்களை govpay.lk மூலம் பாதுகாப்பாகச் செலுத்தி ரசீது எண்ணைப் பாதுகாக்கவும்.'
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 pt-0.5">
                  <a
                    href="https://govpay.lk"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white px-5 py-2.5 text-sm font-bold shadow-md transition-all whitespace-nowrap"
                  >
                    <span>
                      {t(lang, 'GovPay වෙත පිවිසෙන්න (govpay.lk)', 'Pay Now on govpay.lk', 'govpay.lk திறக்கவும்')}
                    </span>
                    <ExternalLink className="w-4 h-4 shrink-0" />
                  </a>
                </div>
              </div>

              {/* Dedicated reserved slot for the official office GovPay QR */}
              <div className="shrink-0 self-start sm:self-center w-full sm:w-36 rounded-2xl border border-dashed border-emerald-500/45 bg-emerald-50/70 dark:bg-emerald-950/30 p-3 flex sm:flex-col items-center gap-3 sm:gap-1.5 text-left sm:text-center">
                <div className="w-14 h-14 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/10 flex items-center justify-center text-emerald-700 dark:text-emerald-300 shrink-0">
                  <QrCode className="w-8 h-8 opacity-80" />
                </div>
                <div className="space-y-0.5">
                  <p className="text-[11px] font-bold text-slate-900 dark:text-white leading-tight">
                    GovPay QR
                  </p>
                  <p className="text-[10px] text-slate-600 dark:text-slate-300 leading-tight">
                    {t(lang, 'ඉදිරියේදී එක් කරනු ලැබේ', 'Coming soon', 'விரைவில் சேர்க்கப்படும்')}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* RIGHT COLUMN (BELOW ON MOBILE): Officer Sign-In */}
        <section
          aria-label={t(lang, 'නිලධාරී පිවිසුම', 'Officer Sign-In', 'உத்தியோகத்தர் உள்நுழைவு')}
          className="lg:col-span-5 xl:col-span-4 flex"
        >
          <div className="glass-surface rounded-3xl p-6 sm:p-7 w-full flex flex-col justify-between gap-5 shadow-xl">
            <div className="space-y-5">
              <div className="text-center space-y-2">
                <div className="flex justify-center">
                  <SriLankaEmblem className="w-14 h-14" />
                </div>
                <h2 className="text-xl font-extrabold text-slate-950 dark:text-white tracking-tight">
                  {t(lang, 'නිලධාරී පිවිසුම', 'Officer Workspace Sign-In', 'உத்தியோகத்தர் உள்நுழைவு')}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {t(
                    lang,
                    'කාර්යාල නිලධාරීන් සඳහා NIC / Username, Google හෝ Email මගින් පිවිසෙන්න.',
                    'For Secretariat officers — sign in with NIC, Username, Email, or Google.',
                    'அலுவலக உத்தியோகத்தர்கள் NIC, Email அல்லது Google மூலம் உள்நுழையவும்.'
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
                  className={`py-2 rounded-xl transition-all whitespace-nowrap cursor-pointer ${
                    authMode === 'nic'
                      ? 'glass-cta shadow-sm'
                      : 'text-slate-700 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  {t(lang, 'NIC / පරිශීලක', 'NIC / User', 'NIC / பயனர்')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('google');
                    setLocalMsg(null);
                  }}
                  className={`py-2 rounded-xl transition-all whitespace-nowrap cursor-pointer ${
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
                  className={`py-2 rounded-xl transition-all whitespace-nowrap cursor-pointer ${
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
                  className={`rounded-2xl px-4 py-3 text-xs leading-relaxed border space-y-2 ${
                    localMsg?.type === 'ok'
                      ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-950 dark:text-emerald-100'
                      : 'bg-amber-500/15 border-amber-500/35 text-amber-950 dark:text-amber-100'
                  }`}
                >
                  <p>{localMsg ? localMsg.text : notice}</p>
                  {localMsg?.suggestAlt && (
                    <div className="flex flex-wrap gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setAuthMode('google');
                          setLocalMsg(null);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-white/80 dark:bg-slate-900/70 border border-slate-300/70 dark:border-white/20 text-[11px] font-bold hover:bg-white cursor-pointer"
                      >
                        {t(lang, 'Google tab වෙත යන්න', 'Switch to Google tab', 'Google தாவலுக்கு செல்')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAuthMode(authMode === 'email' ? 'reset' : 'email');
                          setLocalMsg(null);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-white/80 dark:bg-slate-900/70 border border-slate-300/70 dark:border-white/20 text-[11px] font-bold hover:bg-white cursor-pointer"
                      >
                        {authMode === 'email'
                          ? t(lang, 'Reset Password වෙත යන්න', 'Reset Password', 'கடவுச்சொல் மீட்டமை')
                          : t(lang, 'Email tab වෙත යන්න', 'Switch to Email tab', 'Email தாவலுக்கு செல்')}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {authMode === 'nic' && (
                <form onSubmit={handleNicSubmit} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                      {t(
                        lang,
                        'ජා.හැ.අංකය (NIC) හෝ පරිශීලක නාමය',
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
                    className="w-full py-2.5 rounded-full glass-cta text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                  >
                    <IdCard className="w-4 h-4 shrink-0" />
                    <span className="whitespace-nowrap">
                      {busyAuth
                        ? t(lang, 'පිවිසෙමින්...', 'Signing in...', 'உள்நுழைகிறது...')
                        : t(lang, 'NIC / Username මගින් පිවිසෙන්න', 'Sign In with NIC / Username', 'NIC / பயனர் மூலம் உள்நுழையவும்')}
                    </span>
                  </button>
                </form>
              )}

              {authMode === 'google' && (
                <div className="space-y-3 pt-2">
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
                    className="w-full py-2.5 rounded-full glass-cta text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                  >
                    <KeyRound className="w-4 h-4 shrink-0" />
                    <span className="whitespace-nowrap">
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
                      className="text-xs font-semibold text-cyan-800 dark:text-cyan-300 underline cursor-pointer"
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
                    className="w-full py-2.5 rounded-full glass-cta text-sm font-semibold disabled:opacity-60 cursor-pointer"
                  >
                    {t(lang, 'Reset සබැඳිය යවන්න', 'Send Password Reset Link', 'மீட்டமைப்பு இணைப்பை அனுப்பு')}
                  </button>
                </form>
              )}
            </div>

            {/* Officer Portal Capabilities — fills empty vertical balance cleanly */}
            <div className="pt-4 border-t border-slate-200/80 dark:border-white/10 space-y-3">
              <p className="text-[11px] font-bold tracking-wide text-slate-500 dark:text-slate-400">
                {t(
                  lang,
                  'නිලධාරී පෝටලය තුළින් කළ හැකි ප්‍රධාන කාර්යයන්',
                  'Inside the Officer Workspace',
                  'உத்தியோகத்தர் தளத்தின் முக்கிய அம்சங்கள்'
                )}
              </p>

              <ul className="space-y-2.5 text-left">
                <li className="flex items-start gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-violet-500/12 text-violet-700 dark:bg-violet-400/20 dark:text-violet-300 flex items-center justify-center shrink-0 mt-0.5">
                    <BookOpenCheck className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                      {t(lang, 'සම්පත් පැතිකඩ හා පාලන වාර්තා', 'Resource Profile & Admin Reports', 'வள விவரம் & நிர்வாக அறிக்கை')}
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                      {t(
                        lang,
                        'වසර අනුව පරිච්ඡේද 16 යාවත්කාලීන කර PDF / Word ග්‍රන්ථ මුද්‍රණය.',
                        'Compile 16 yearly chapters and export printable PDF / Word books.',
                        '16 அத்தியாயங்களைத் தொகுத்து PDF / Word ஆக அச்சிடல்.'
                      )}
                    </p>
                  </div>
                </li>

                <li className="flex items-start gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-cyan-500/12 text-cyan-700 dark:bg-cyan-400/20 dark:text-cyan-300 flex items-center justify-center shrink-0 mt-0.5">
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                      {t(lang, 'HR, උපාය මාර්ගික හා ප්‍රසම්පාදන සැලසුම්', 'HR, Strategic & Procurement Plans', 'HR, மூலோபாய & கொள்வனவு திட்டம்')}
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                      {t(
                        lang,
                        'Excel / Word වගු ආනයනය, ක්‍රියාකාරී සැලසුම් හා කාර්තු ප්‍රගතිය.',
                        'Excel / Word table imports, activity schedules & quarterly progress.',
                        'Excel / Word இறக்குமதி மற்றும் காலாண்டு முன்னேற்றம்.'
                      )}
                    </p>
                  </div>
                </li>

                <li className="flex items-start gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-emerald-500/12 text-emerald-700 dark:bg-emerald-400/20 dark:text-emerald-300 flex items-center justify-center shrink-0 mt-0.5">
                    <Users className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                      {t(lang, 'නිවාඩු (Leave) සහ පුද්ගලික ලිපිගොනු', 'Leave (177) & Personal Files', 'விடுமுறை & தனிப்பட்ட கோப்புகள்')}
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                      {t(
                        lang,
                        'විශ්‍රාම වැටුප් ඇතුළු අංශ 10 සඳහා නිවාඩු අනුමැතිය, HR ඇඟවීම් හා ලිපිගොනු.',
                        '10-branch leave routing, HR alerts & officer dossier records.',
                        '10 பிரிவு விடுமுறை அனுமதி மற்றும் HR கோப்புகள்.'
                      )}
                    </p>
                  </div>
                </li>

                <li className="flex items-start gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-amber-500/12 text-amber-700 dark:bg-amber-400/20 dark:text-amber-300 flex items-center justify-center shrink-0 mt-0.5">
                    <FolderKanban className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                      {t(lang, 'කාර්යාල මෙහෙයුම් සහ මහජන DTU', 'Office Ops & Citizen DTU Desk', 'அலுவலக செயற்பாடு & DTU')}
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                      {t(
                        lang,
                        'තැපැල්, බඩු බාහිරාදිය, හමුවීම් SMS/WhatsApp දැනුම්දීම් හා GovPay සැසඳුම්.',
                        'Mail tracking, assets, appointment SMS/WhatsApp & GovPay reconciliation.',
                        'தபால், சொத்துக்கள், SMS/WhatsApp & GovPay சமன்.'
                      )}
                    </p>
                  </div>
                </li>
              </ul>
            </div>

            <div className="pt-3 border-t border-slate-200/80 dark:border-white/10 space-y-1 text-center">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                {t(
                  lang,
                  'පළමු වරට Google මගින් පිවිසෙන නිලධාරීන්ට System Admin අනුමැතිය අවශ්‍ය වේ.',
                  'First-time Google users require System Admin approval.',
                  'முதல் முறை Google பயனர்களுக்கு நிர்வாகி அனுமதி தேவை.'
                )}
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 py-4 text-xs text-slate-800/80 dark:text-slate-300/75 flex flex-wrap items-center justify-between gap-2 border-t border-white/25 dark:border-white/10">
        <span>{APP_STRINGS.officeFull[lang]} · Kotuwa, Matara</span>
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
    <div className="relative min-h-screen flex items-center justify-center p-6 overflow-x-hidden">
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
            className="px-5 py-2 rounded-full text-xs font-semibold glass-cta cursor-pointer"
          >
            {t(lang, 'තත්ත්වය පරීක්ෂා කරන්න', 'Check Approval Status', 'நிலையைச் சரிபார்க்கவும்')}
          </button>
          <button
            type="button"
            onClick={onSwitchAccount}
            disabled={switchBusy}
            className="px-4 py-2 rounded-full text-xs font-semibold glass-card-subtle text-slate-900 dark:text-white hover:bg-white/70 dark:hover:bg-white/15 transition-colors cursor-pointer"
          >
            {switchBusy
              ? t(lang, 'මාරු වෙමින්...', 'Switching...', 'மாறுகிறது...')
              : t(lang, 'වෙනත් Google ගිණුමකින් පිවිසෙන්න', 'Switch Google Account', 'கணக்கை மாற்றுக')}
          </button>
          <button
            type="button"
            onClick={onSignOut}
            disabled={switchBusy}
            className="px-4 py-2 rounded-full text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-white/30 dark:hover:bg-white/10 transition-colors cursor-pointer"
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
    <div className="relative min-h-screen flex items-center justify-center p-6 overflow-x-hidden">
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
            className="px-5 py-2 rounded-full text-xs font-semibold glass-cta cursor-pointer"
          >
            {t(lang, 'තහවුරු කළ බව පරීක්ෂා කරන්න', 'I Verified My Email', 'சரிபார்த்ததை உறுதி செய்')}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleResend}
            className="px-4 py-2 rounded-full text-xs font-semibold glass-card-subtle text-slate-900 dark:text-white cursor-pointer"
          >
            {t(lang, 'Email නැවත යවන්න', 'Resend Email', 'மீண்டும் அனுப்பு')}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onSignOut}
            className="px-4 py-2 rounded-full text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-white/25 dark:hover:bg-white/10 cursor-pointer"
          >
            {APP_STRINGS.actions.signOut[lang]}
          </button>
        </div>
      </div>
    </div>
  );
};
