import React, { useState } from 'react';
import {
  ShieldCheck,
  Lock,
  KeyRound,
  Building2,
  ArrowRight,
  Globe,
  Sun,
  Moon,
  Eye,
  EyeOff,
  Link2,
  Copy,
  Check,
  Download,
} from 'lucide-react';
const civicBgImage = '/assets/aistudio/matara_civic_secretariat_1795863225616_3d55409f.jpg';
import { apiRequest, setAuthToken } from '../lib/api.ts';
import { APPS_SCRIPT_CODE_GS } from '../lib/appsScriptTemplate.ts';
import type { Lang } from '../lib/i18n.ts';
import { LANG_OPTIONS, t } from '../lib/i18n.ts';
import type { StaffUser } from '../types/leave.ts';

interface AuthPortalProps {
  initialized: boolean;
  hasEnvPasscode: boolean;
  lang: Lang;
  theme: 'light' | 'dark';
  sessionNotice?: string;
  needsServerlessConnect?: boolean;
  serverlessUrl?: string | null;
  serverlessError?: string;
  isEnvLocked?: boolean;
  prefillIdentifier?: string;
  onConnectServerless?: (url: string) => Promise<void>;
  onDisconnectServerless?: () => void;
  onSelectLang: (lang: Lang) => void;
  onToggleTheme: () => void;
  onAuthenticated: (user: StaffUser) => Promise<void> | void;
}

export const AuthPortal: React.FC<AuthPortalProps> = ({
  initialized,
  hasEnvPasscode,
  lang,
  theme,
  sessionNotice,
  needsServerlessConnect = false,
  serverlessUrl = null,
  serverlessError = '',
  isEnvLocked = false,
  prefillIdentifier = '',
  onConnectServerless,
  onDisconnectServerless,
  onSelectLang,
  onToggleTheme,
  onAuthenticated,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  // Serverless Web App URL setup
  const [scriptUrlInput, setScriptUrlInput] = useState(serverlessUrl || '');
  const [showScriptHelp, setShowScriptHelp] = useState(false);
  const [copiedGs, setCopiedGs] = useState(false);

  // Login fields
  const [identifier, setIdentifier] = useState(prefillIdentifier);
  const [password, setPassword] = useState('');

  // First-run Super Admin bootstrap fields
  const [email, setEmail] = useState('pmatarads@gmail.com');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('ds_matara');
  const [designation, setDesignation] = useState('Divisional Secretary — Matara');
  const [setupPassword, setSetupPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [envPasscode, setEnvPasscode] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const handleConnectSheet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onConnectServerless) return;
    setError('');
    setLoading(true);
    try {
      await onConnectServerless((isEnvLocked && serverlessUrl ? serverlessUrl : scriptUrlInput).trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to connect to Google Apps Script Web App');
    } finally {
      setLoading(false);
    }
  };

  const handleCopyCodeGs = async () => {
    await navigator.clipboard.writeText(APPS_SCRIPT_CODE_GS);
    setCopiedGs(true);
    setTimeout(() => setCopiedGs(false), 2000);
  };

  const handleDownloadCodeGs = () => {
    const blob = new Blob([APPS_SCRIPT_CODE_GS], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Code.gs';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiRequest<{ token: string; user: StaffUser }>('/api/auth/login', {
        method: 'POST',
        body: { identifier: identifier.trim(), password },
      });
      setAuthToken(data.token);
      await onAuthenticated(data.user);
    } catch (err) {
      setAuthToken(null);
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  const handleBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (username.trim().length < 3) {
      setError('Super Admin username must be at least 3 characters.');
      return;
    }
    if (setupPassword.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (setupPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const data = await apiRequest<{ token: string; user: StaffUser }>('/api/auth/bootstrap', {
        method: 'POST',
        body: {
          email,
          fullName,
          username,
          designation,
          password: setupPassword,
          envPasscode: hasEnvPasscode ? envPasscode : undefined,
        },
      });
      setAuthToken(data.token);
      await onAuthenticated(data.user);
    } catch (err) {
      setAuthToken(null);
      setError(err instanceof Error ? err.message : 'Initialization failed');
    } finally {
      setLoading(false);
    }
  };

  const activeError = error || serverlessError;

  return (
    <div className="relative min-h-screen flex flex-col overflow-hidden glass-canvas">
      {/* Full-bleed Architectural Backdrop with Theme-Adaptive Mesh Refraction */}
      <div className="fixed inset-0 z-0 pointer-events-none">
        {!imgFailed ? (
          <img
            src={civicBgImage}
            alt="Matara Divisional Secretariat administrative complex"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className={`w-full h-full object-cover scale-105 transition-opacity duration-300 ${
              theme === 'dark' ? 'opacity-30' : 'opacity-35'
            }`}
          />
        ) : null}
        <div
          className={`absolute inset-0 transition-colors duration-300 ${
            theme === 'dark'
              ? 'bg-gradient-to-br from-[#040713]/90 via-[#0a132b]/80 to-[#061829]/90'
              : 'bg-gradient-to-br from-sky-100/80 via-white/55 to-indigo-100/80'
          }`}
        />
        {/* Ambient Accent Orbs behind Glass */}
        <div
          className={`absolute -top-24 -left-24 w-96 h-96 rounded-full blur-3xl ${
            theme === 'dark' ? 'bg-cyan-500/20' : 'bg-sky-400/30'
          }`}
        />
        <div
          className={`absolute -bottom-24 -right-24 w-[28rem] h-[28rem] rounded-full blur-3xl ${
            theme === 'dark' ? 'bg-indigo-500/25' : 'bg-violet-400/25'
          }`}
        />
      </div>

      {/* Specular Frosted Top Navigation */}
      <header className="relative z-10 px-6 py-4 flex items-center justify-between gap-8 border-b border-white/60 dark:border-cyan-400/20 bg-white/65 dark:bg-slate-950/60 backdrop-blur-xl">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-[#1E3A5F] dark:bg-cyan-500/20 dark:border dark:border-cyan-400/40 text-white dark:text-cyan-200 flex items-center justify-center shrink-0 shadow-sm">
            <Building2 className="w-5 h-5" />
          </div>
          <span className="font-display font-semibold text-base text-slate-900 dark:text-white truncate whitespace-nowrap">
            {t(lang, 'officeTitle')}
          </span>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {/* Specular Theme Toggle Switch */}
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label="Toggle light or dark mode"
            className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg bg-white/80 dark:bg-slate-900/80 text-slate-800 dark:text-cyan-100 border border-white/90 dark:border-cyan-400/30 shadow-sm hover:bg-white dark:hover:bg-slate-800 transition-all whitespace-nowrap shrink-0"
          >
            {theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-amber-300" /> : <Moon className="w-3.5 h-3.5 text-[#1E3A5F]" />}
            <span>{theme === 'dark' ? 'Light Glass' : 'Dark Neon'}</span>
          </button>

          <div
            role="group"
            aria-label="Select language"
            className="inline-flex items-center gap-0.5 p-1 rounded-lg bg-white/80 dark:bg-slate-900/80 border border-white/90 dark:border-white/15 shadow-sm shrink-0"
          >
            <Globe className="w-3.5 h-3.5 text-slate-600 dark:text-cyan-300 mx-1.5 shrink-0" />
            {LANG_OPTIONS.map((opt) => (
              <button
                key={opt.code}
                type="button"
                onClick={() => onSelectLang(opt.code)}
                className={`px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  lang === opt.code
                    ? 'bg-[#1E3A5F] dark:bg-cyan-500/25 text-white dark:text-cyan-100'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Clean Centered Official Portal Login */}
      <main className="relative z-10 flex-1 w-full max-w-xl mx-auto px-6 py-10 flex flex-col justify-center">
        <div className="text-center space-y-2 mb-6">
          <p className="text-xs font-semibold text-sky-800 dark:text-cyan-300 tracking-wide">
            {lang === 'si'
              ? 'ශ්‍රී ලංකා ප්‍රජාතාන්ත්‍රික සමාජවාදී ජනරජය · දකුණු පළාත'
              : lang === 'ta'
                ? 'இலங்கை சனநாயக சோசலிசக் குடியரசு · தென் மாகாணம்'
                : 'Democratic Socialist Republic of Sri Lanka · Southern Province'}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white text-balance leading-tight">
            {t(lang, 'officeTitle')}
          </h1>
          <p className="text-sm text-slate-700 dark:text-slate-300">
            {t(lang, 'systemSubtitle')}
          </p>
        </div>

        {/* Specular Auth Card */}
        <section className="glass-surface rounded-2xl p-8 shadow-xl">
          {needsServerlessConnect ? (
            <div>
              <div className="flex items-center gap-2 text-sky-700 dark:text-cyan-300 mb-3">
                <Link2 className="w-5 h-5" />
                <span className="text-xs font-semibold tracking-wide">
                  {lang === 'si' ? '100% Serverless Google Sheet සම්බන්ධතාව' : '100% Serverless Google Sheet Connection'}
                </span>
              </div>
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                {lang === 'si' ? 'Google Apps Script URL සම්බන්ධ කරන්න' : 'Connect Your Google Sheet'}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-1.5 mb-5">
                {lang === 'si'
                  ? 'Node server එකක් නොමැතිව සෘජුවම Google Sheet සමඟ ක්‍රියාත්මක වීමට, ඔබ Deploy කළ Google Apps Script Web App URL එක පහතින් ඇතුළත් කරන්න.'
                  : 'Paste your deployed Google Apps Script Web App URL (/exec) to connect directly to your Google Sheet database with no Node server required.'}
              </p>

              {activeError && (
                <div className="mb-4 p-3 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-500/40 text-xs font-medium text-red-700 dark:text-red-200">
                  {activeError}
                </div>
              )}

              <form onSubmit={handleConnectSheet} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                    Google Apps Script Web App URL
                  </label>
                  <input
                    type="url"
                    required
                    disabled={isEnvLocked && Boolean(serverlessUrl)}
                    placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                    value={isEnvLocked && serverlessUrl ? serverlessUrl : scriptUrlInput}
                    onChange={(e) => setScriptUrlInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm font-mono rounded-lg glass-input disabled:opacity-70"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-[#1E3A5F] to-sky-700 dark:from-cyan-600 dark:to-indigo-600 hover:brightness-110 border border-white/25 rounded-lg transition-all disabled:opacity-60 shadow-md"
                >
                  <Link2 className="w-4 h-4" />
                  <span>
                    {loading
                      ? (lang === 'si' ? 'පරීක්ෂා කරමින්...' : 'Connecting...')
                      : (lang === 'si' ? 'පරීක්ෂා කර සම්බන්ධ වන්න' : 'Verify & Connect Google Sheet')}
                  </span>
                </button>
              </form>

              <div className="mt-5 pt-4 border-t border-slate-200/70 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => setShowScriptHelp((prev) => !prev)}
                  className="text-xs font-semibold text-sky-800 dark:text-cyan-300 hover:underline"
                >
                  {showScriptHelp
                    ? (lang === 'si' ? 'Code.gs උපදෙස් සඟවන්න ▲' : 'Hide Code.gs Setup ▲')
                    : (lang === 'si' ? 'තවම Code.gs Deploy කර නැද්ද? මෙතනින් ලබාගන්න ▼' : 'Need Code.gs first? Copy / Download here ▼')}
                </button>

                {showScriptHelp && (
                  <div className="mt-3 p-3.5 rounded-xl bg-white/60 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/15 space-y-3 text-xs text-slate-700 dark:text-slate-300">
                    <ol className="list-decimal list-inside space-y-1">
                      <li>Google Sheet එකක් සාදා Extensions → Apps Script විවෘත කරන්න.</li>
                      <li>පහතින් Code.gs පිටපත් කර paste කර Save කරන්න.</li>
                      <li>Toolbar එකෙන් <code>initializeSpreadsheet</code> තෝරා Run කරන්න.</li>
                      <li>Deploy → New deployment → Web app → Execute as: Me → Who has access: Anyone.</li>
                    </ol>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCopyCodeGs}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white dark:bg-white/10 border border-slate-300 dark:border-white/15 text-slate-800 dark:text-slate-100"
                      >
                        {copiedGs ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedGs ? 'Copied Code.gs' : 'Copy Code.gs'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadCodeGs}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#1E3A5F] text-white"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download Code.gs</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : !initialized ? (
            <div>
              <div className="flex items-center gap-2 text-sky-700 dark:text-cyan-300 mb-3">
                <ShieldCheck className="w-5 h-5" />
                <span className="text-xs font-semibold tracking-wide">
                  {lang === 'si' ? 'ප්‍රථම වරට පද්ධතිය ස්ථාපනය' : 'First-Run System Initialization'}
                </span>
              </div>
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                {lang === 'si' ? 'Super Admin ගිණුම සකසන්න' : 'Claim Super Admin Account'}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-1.5 mb-6">
                {lang === 'si'
                  ? 'Super Admin ගිණුම සඳහා NIC හෝ Staff ID අවශ්‍ය නොවේ. පරිශීලක නාමය (Username) සහ මුරපදය මගින් පිවිසීමට ගිණුම සකසන්න.'
                  : 'Create the initial Super Admin credential using Username & Password (no NIC or Staff ID required). This setup locks permanently once claimed.'}
              </p>

              {error && (
                <div className="mb-4 p-3 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-500/40 text-xs font-medium text-red-700 dark:text-red-200">
                  {error}
                </div>
              )}

              <form onSubmit={handleBootstrap} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                    Official Email (Optional / අනිවාර්ය නොවේ)
                  </label>
                  <input
                    type="email"
                    placeholder="Optional"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">Full Name</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. K.A. Perera"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                      Super Admin Username
                    </label>
                    <input
                      type="text"
                      required
                      minLength={3}
                      placeholder="e.g. ds_matara"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono rounded-lg glass-input"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">Designation</label>
                  <input
                    type="text"
                    required
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">Password (min 8 chars)</label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={setupPassword}
                      onChange={(e) => setSetupPassword(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">Confirm Password</label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                    />
                  </div>
                </div>
                {hasEnvPasscode && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">Server Initialization Passcode</label>
                    <input
                      type="password"
                      required
                      value={envPasscode}
                      onChange={(e) => setEnvPasscode(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg glass-input"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-[#1E3A5F] to-sky-700 dark:from-cyan-600 dark:to-indigo-600 hover:brightness-110 border border-white/25 rounded-lg transition-all disabled:opacity-60 shadow-md dark:shadow-[0_0_24px_-4px_rgba(34,211,238,0.45)]"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>{loading ? 'Initializing...' : 'Initialize & Sign In'}</span>
                </button>
              </form>
            </div>
          ) : (
            <div>
              <div className="flex items-center gap-2 text-sky-700 dark:text-cyan-300 mb-3">
                <Lock className="w-4 h-4" />
                <span className="text-xs font-semibold">
                  {lang === 'si'
                    ? 'ආරක්ෂිත කාර්යාල පිවිසුම'
                    : lang === 'ta'
                      ? 'பாதுகாப்பான அலுவலக உள்நுழைவு'
                      : 'Authorized Staff Sign-In'}
                </span>
              </div>
              <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                {lang === 'si'
                  ? 'පද්ධතියට පිවිසෙන්න'
                  : lang === 'ta'
                    ? 'விடுமுறை இணையதளத்தில் உள்நுழையவும்'
                    : 'Sign in to Leave Portal'}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-1.5 mb-6">
                {lang === 'si'
                  ? 'නිලධාරීන් තම NIC අංකය සහ මුරපදය (හෝ Username) භාවිතයෙන් පිවිසෙන්න.'
                  : lang === 'ta'
                    ? 'உங்கள் NIC இலக்கம் அல்லது பயனர்பெயர் (Username) மற்றும் கடவுச்சொல்லை உள்ளிடவும்.'
                    : 'Sign in with your NIC Number (or Username / Staff ID) and password.'}
              </p>

              {sessionNotice && !error && (
                <div className="mb-4 p-3 rounded-lg bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-400/40 text-xs font-medium text-amber-900 dark:text-amber-200">
                  {sessionNotice}
                </div>
              )}

              {error && (
                <div className="mb-4 p-3 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-500/40 text-xs font-medium text-red-700 dark:text-red-200">
                  {error}
                </div>
              )}

              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                    {lang === 'si'
                      ? 'NIC අංකය / පරිශීලක නාමය (Username)'
                      : lang === 'ta'
                        ? 'NIC இலக்கம் / பயனர்பெயர்'
                        : 'NIC Number or Username'}
                  </label>
                  <input
                    type="text"
                    required
                    autoComplete="username"
                    placeholder="NIC Number or Username"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg glass-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1">
                    {lang === 'si' ? 'මුරපදය' : lang === 'ta' ? 'கடவுச்சொல்' : 'Password'}
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full pl-3.5 pr-10 py-2.5 text-sm rounded-lg glass-input"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-cyan-200 transition-colors"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-[#1E3A5F] to-sky-700 dark:from-cyan-600 dark:to-indigo-600 hover:brightness-110 border border-white/25 rounded-lg transition-all disabled:opacity-60 shadow-md dark:shadow-[0_0_24px_-4px_rgba(34,211,238,0.45)]"
                >
                  <span>
                    {loading
                      ? '...'
                      : lang === 'si'
                        ? 'පිවිසෙන්න'
                        : lang === 'ta'
                          ? 'உள்நுழைக'
                          : 'Sign In'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            </div>
          )}

          {!needsServerlessConnect && serverlessUrl && !isEnvLocked && onDisconnectServerless && (
            <div className="mt-5 pt-4 border-t border-slate-200/60 dark:border-white/10 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
              <span>{lang === 'si' ? 'Google Sheet (Serverless) සම්බන්ධිතයි' : 'Connected to Google Sheet (Serverless)'}</span>
              <button
                type="button"
                onClick={onDisconnectServerless}
                className="font-medium text-sky-700 dark:text-cyan-300 hover:underline"
              >
                {lang === 'si' ? 'වෙනත් Sheet එකක් සම්බන්ධ කරන්න' : 'Change Sheet URL'}
              </button>
            </div>
          )}
        </section>
      </main>
    </div>
  );
};
