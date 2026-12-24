import React, { useEffect, useRef, useState } from 'react';
import {
  HelpCircle,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';

const CHATBOT_AVATAR_URL = '/assets/aistudio/image_8f803b40.png';

type HelpLang = 'si' | 'en' | 'ta';

interface HelpChatbotWidgetProps {
  lang: HelpLang;
  activeView: string;
  roleLabel: string;
  officeName: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  source?: 'guide' | 'ai';
}

interface QuickFaqItem {
  id: string;
  question: Record<HelpLang, string>;
  answer: Record<HelpLang, string>;
}

const QUICK_FAQS: QuickFaqItem[] = [
  {
    id: 'login',
    question: {
      si: 'පිවිසීම / මුරපදය වෙනස් කිරීම',
      en: 'Sign-In & Password Help',
      ta: 'உள்நுழைவு / கடவுச்சொல் உதவி',
    },
    answer: {
      si: '• NIC/Username + Password, Google ගිණුම හෝ Email මගින් පිවිසිය හැක.\n• පළමු වරට Google මගින් පිවිසෙන විට System Admin අනුමැතිය අවශ්‍ය වේ.\n• මුරපදය වෙනස් කිරීමට වම් පැත්තේ පැතිකඩ / මුරපදය කොටස ක්ලික් කරන්න.\n• මුරපදය අමතක නම් System Admin අමතන්න.',
      en: '• Sign in using NIC/Username + Password, Google Sign-In, or Email.\n• First-time Google sign-ins require System Admin approval.\n• Change your password from your Profile button in the left sidebar.\n• If you forgot your password, ask your System Admin to reset it.',
      ta: '• NIC/பயனர் பெயர் + கடவுச்சொல், Google அல்லது Email மூலம் உள்நுழையலாம்.\n• முதல் முறை Google உள்நுழைவுக்கு System Admin அனுமதி தேவை.\n• கடவுச்சொல்லை மாற்ற இடதுபுற சுயவிவரப் பகுதியைக் கிளிக் செய்யவும்.\n• கடவுச்சொல் மறந்தால் System Admin ஐத் தொடர்பு கொள்ளவும்.',
    },
  },
  {
    id: 'leave',
    question: {
      si: 'නිවාඩු (Leave) අයදුම් කිරීම හා අනුමැතිය',
      en: 'Leave Application & Approvals',
      ta: 'விடுமுறை விண்ணப்பம் & அனுமதி',
    },
    answer: {
      si: '• Leave Portal තුළින් අනියම්, අසනීප, වාර්ෂික සහ ක්ෂේත්‍ර රාජකාරි (පොදු 177) නිවාඩු අයදුම් කළ හැක.\n• "මගේ නිවාඩු ඉතිහාසය" හරහා ඔබේ නිවාඩු තත්ත්වය (Pending / Recommended / Approved) පරීක්ෂා කළ හැක.\n• ගැටලුවක් ඇත්නම් අදාළ වැඩබලන / අංශ ප්‍රධානී නිලධාරියා අමතන්න.',
      en: '• Use the Leave Portal to apply for Casual, Sick, Vacation, Duty, and Field Duty (General 177) leaves.\n• Check "My Leave History" to track Pending, Recommended, or Approved status.\n• Contact your Acting Officer or Branch Head if an approval is delayed.',
      ta: '• Leave Portal மூலம் சாதாரண, சுகவீன, வருடாந்த மற்றும் களக் கடமை (பொது 177) விடுமுறைகளுக்கு விண்ணப்பிக்கலாம்.\n• "எனது விடுமுறை வரலாறு" பகுதியில் நிலையைப் பார்க்கலாம்.\n• தாமதம் ஏற்பட்டால் உங்கள் பிரிவுத் தலைவரைத் தொடர்பு கொள்ளவும்.',
    },
  },
  {
    id: 'pfms',
    question: {
      si: 'පුද්ගලික ලිපිගොනු (Personal Files) පෙනෙන ආකාරය',
      en: 'Personal Files Role Access',
      ta: 'தனிப்பட்ட கோப்பு அணுகல்',
    },
    answer: {
      si: '• සාමාන්‍ය නිලධාරීන්ට: තමන්ගේ පුද්ගලික ලිපිගොනුව සහ HR ඇඟවීම් පමණක් පෙනේ.\n• අංශ ප්‍රධානීන්ට (Branch Heads): තමන්ගේ අංශයේ නිලධාරීන් සහ තමන්ගේ ලිපිගොනුව පමණක් පෙනේ.\n• DS / Asst. DS / AO: සමස්ත කාර්යාලයේම දත්ත නැරඹිය හැක (Read-only).\n• System Admin / Super Admin: පද්ධති සහ භූමිකා සැකසුම් කළමනාකරණය කරයි.',
      en: '• Officers: See only their own Personal File and HR Alerts.\n• Branch Heads: See only officers in their assigned branch plus their own file.\n• DS / Asst. DS / AO: Whole-office read-only overview.\n• System Admin / Super Admin: Manage roles, data sync, and system settings.',
      ta: '• உத்தியோகத்தர்கள்: தங்களது தனிப்பட்ட கோப்பும் HR அறிவிப்புகளும் மட்டும் தெரியும்.\n• பிரிவுத் தலைவர்கள்: தமது பிரிவின் உத்தியோகத்தர்கள் மட்டும் தெரிவர்.\n• DS / Asst. DS / AO: முழு அலுவலகப் பார்வை (Read-only).\n• System Admin / Super Admin: பங்கு மற்றும் அமைப்பு நிர்வாகம்.',
    },
  },
  {
    id: 'errors',
    question: {
      si: 'දෝෂ නිවැරදි කිරීම (Network / Permissions)',
      en: 'Fix Network or Permission Errors',
      ta: 'பிழை தீர்வு (Network / Permissions)',
    },
    answer: {
      si: '• auth/network-request-failed: අන්තර්ජාල සම්බන්ධතාව, VPN/Ad-blocker සහ පරිගණකයේ දිනය/වේලාව නිවැරදිදැයි පරීක්ෂා කරන්න.\n• Missing or insufficient permissions: Sign Out වී Ctrl + Shift + R මගින් නැවත පිවිස බලන්න; තවමත් එසේ නම් System Admin අමතන්න.\n• පැරණි තොරතුරු/role එකක් පෙනේ නම්: ඉවත් වී (Sign Out) නැවත පිවිසෙන්න.',
      en: '• auth/network-request-failed: Check internet, disable VPN/ad-blocker, and make sure device date/time are correct.\n• Missing or insufficient permissions: Sign out, press Ctrl + Shift + R, and sign back in. Contact System Admin if it persists.\n• Seeing outdated role or data: Sign out and sign back in to refresh your session.',
      ta: '• auth/network-request-failed: இணையம், VPN/Ad-blocker மற்றும் சாதனத்தின் தேதி/நேரத்தைச் சரிபார்க்கவும்.\n• Missing or insufficient permissions: வெளியேறி (Sign Out) Ctrl + Shift + R அழுத்தி மீண்டும் உள்நுழையவும்.\n• பழைய தரவு தெரிந்தால் மீண்டும் உள்நுழையவும்.',
    },
  },
];

const UI_TEXT = {
  si: {
    openLabel: 'උදව් සහයකයා',
    title: 'උදව් සහ දෝෂ නිවැරදි කිරීම',
    subtitle: 'පද්ධතිය පිළිබඳ ඉක්මන් මාර්ගෝපදේශය සහ සහාය',
    quickTitle: 'නිතර අසන ප්‍රශ්න (ක්ෂණික මාර්ගෝපදේශය)',
    welcome:
      'ආයුබෝවන්! මේ පද්ධතිය භාවිතය හෝ ඇතිවන ගැටලු පිළිබඳව පහත බොත්තම් වලින් හෝ ප්‍රශ්නය ටයිප් කර විමසන්න. (මුරපද හෝ NIC අංක මෙහි ඇතුළත් නොකරන්න.)',
    placeholder: 'ඔබේ ප්‍රශ්නය මෙහි ලියන්න...',
    send: 'යවන්න',
    thinking: 'පිළිතුර සකසමින් පවතී...',
    clear: 'මකන්න',
    close: 'වසන්න',
    guideBadge: 'මාර්ගෝපදේශය',
    aiBadge: 'AI සහාය',
    privacyNote: 'මුරපද, NIC හෝ රහසිගත දත්ත මෙහි ඇතුළත් නොකරන්න.',
    errorPrefix: 'සහායක සේවාවට සම්බන්ධ විය නොහැක:',
  },
  en: {
    openLabel: 'Help Assistant',
    title: 'Help & Troubleshooting',
    subtitle: 'Quick guide and portal support',
    quickTitle: 'Quick Guide Topics',
    welcome:
      'Welcome! Pick a topic below or type a question about how to use the portal or troubleshoot an issue. (Do not share passwords or NIC numbers.)',
    placeholder: 'Ask a question about the portal...',
    send: 'Send',
    thinking: 'Thinking...',
    clear: 'Clear',
    close: 'Close',
    guideBadge: 'Quick Guide',
    aiBadge: 'AI Help',
    privacyNote: 'Do not enter passwords, NIC numbers, or confidential data.',
    errorPrefix: 'Unable to reach assistant service:',
  },
  ta: {
    openLabel: 'உதவி உதவியாளர்',
    title: 'உதவி மற்றும் பிழை தீர்வு',
    subtitle: 'விரைவு வழிகாட்டி மற்றும் ஆதரவு',
    quickTitle: 'பொதுவான கேள்விகள் (விரைவு வழிகாட்டி)',
    welcome:
      'வணக்கம்! இந்தத் தளத்தின் பயன்பாடு அல்லது பிழைகள் குறித்து கீழே உள்ள பொத்தான்கள் மூலமாகவோ அல்லது தட்டச்சு செய்தோ கேட்கவும்.',
    placeholder: 'உங்கள் கேள்வியை இங்கே எழுதவும்...',
    send: 'அனுப்பு',
    thinking: 'பதில் தயாராகிறது...',
    clear: 'அழி',
    close: 'மூடு',
    guideBadge: 'வழிகாட்டி',
    aiBadge: 'AI உதவி',
    privacyNote: 'கடவுச்சொற்கள் அல்லது NIC எண்களை உள்ளிட வேண்டாம்.',
    errorPrefix: 'உதவி சேவையை அணுக முடியவில்லை:',
  },
} as const;

export function HelpChatbotWidget({
  lang,
  activeView,
  roleLabel,
  officeName,
}: HelpChatbotWidgetProps) {
  const t = UI_TEXT[lang] || UI_TEXT.si;
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const listEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      const timer = window.setTimeout(() => inputRef.current?.focus(), 80);
      return () => window.clearTimeout(timer);
    }
  }, [isOpen, messages, sending, errorMsg]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  const handleQuickFaq = (item: QuickFaqItem) => {
    setErrorMsg('');
    const now = Date.now();
    setMessages((prev) => [
      ...prev,
      { id: `u-${now}`, role: 'user', text: item.question[lang] || item.question.si },
      {
        id: `a-${now + 1}`,
        role: 'assistant',
        text: item.answer[lang] || item.answer.si,
        source: 'guide',
      },
    ]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || sending) return;

    const historySnapshot = messages
      .slice(-6)
      .map((m) => ({ role: m.role, text: m.text }));

    setInput('');
    setErrorMsg('');
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: trimmed }]);
    setSending(true);

    try {
      const res = await fetch('/api/ai/help-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          lang,
          activeView,
          roleLabel,
          officeName,
          history: historySnapshot,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { reply?: string; error?: string };
      if (!res.ok || !data.reply) {
        setErrorMsg(data.error || `HTTP ${res.status}`);
        return;
      }
      setMessages((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, role: 'assistant', text: data.reply || '', source: 'ai' },
      ]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Network error');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-40 no-print">
      {isOpen && (
        <div
          role="dialog"
          aria-label={t.title}
          className="mb-3 w-[calc(100vw-2rem)] sm:w-[390px] max-h-[75vh] flex flex-col rounded-2xl border border-purple-200/80 dark:border-purple-500/35 bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl shadow-2xl overflow-hidden"
        >
          {/* Header */}
          <div className="px-4 py-3 bg-gradient-to-r from-purple-800 via-indigo-700 to-teal-700 text-white flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-full overflow-hidden border border-white/50 bg-cyan-400 shadow-sm shrink-0">
                <img
                  src={CHATBOT_AVATAR_URL}
                  alt="AI Chatbot"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-bold truncate">{t.title}</p>
                <p className="text-[11px] text-white/85 truncate">{t.subtitle}</p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setMessages([]);
                    setErrorMsg('');
                  }}
                  title={t.clear}
                  aria-label={t.clear}
                  className="p-1.5 rounded-lg hover:bg-white/20 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title={t.close}
                aria-label={t.close}
                className="p-1.5 rounded-lg hover:bg-white/20 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-slate-50/70 dark:bg-slate-950/60">
            <div className="p-3 rounded-xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-white/10 text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
              {t.welcome}
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <HelpCircle className="w-3 h-3" />
                <span>{t.quickTitle}</span>
              </p>
              <div className="grid grid-cols-1 gap-1.5">
                {QUICK_FAQS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleQuickFaq(item)}
                    className="text-left px-3 py-2 rounded-xl text-xs font-medium bg-white dark:bg-slate-800/80 hover:bg-purple-50 dark:hover:bg-purple-900/30 border border-slate-200/80 dark:border-white/10 hover:border-purple-300 dark:hover:border-purple-500/40 text-slate-800 dark:text-slate-100 transition-colors cursor-pointer"
                  >
                    {item.question[lang] || item.question.si}
                  </button>
                ))}
              </div>
            </div>

            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'bg-purple-700 text-white rounded-br-sm'
                      : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200/80 dark:border-white/10 rounded-bl-sm'
                  }`}
                >
                  {m.role === 'assistant' && m.source && (
                    <span className="inline-flex items-center gap-1 mb-1 text-[10px] font-semibold text-teal-700 dark:text-teal-300">
                      {m.source === 'ai' ? (
                        <Sparkles className="w-3 h-3" />
                      ) : (
                        <HelpCircle className="w-3 h-3" />
                      )}
                      <span>{m.source === 'ai' ? t.aiBadge : t.guideBadge}</span>
                    </span>
                  )}
                  <div>{m.text}</div>
                </div>
              </div>
            ))}

            {sending && (
              <div className="flex justify-start">
                <div className="px-3.5 py-2 rounded-2xl rounded-bl-sm bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-white/10 text-xs text-slate-500 dark:text-slate-300">
                  {t.thinking}
                </div>
              </div>
            )}

            {errorMsg && (
              <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-700/50 text-[11px] text-amber-900 dark:text-amber-200 leading-relaxed">
                <span className="font-semibold">{t.errorPrefix}</span> {errorMsg}
              </div>
            )}
            <div ref={listEndRef} />
          </div>

          {/* Input Form */}
          <form
            onSubmit={handleSubmit}
            className="p-3 border-t border-slate-200/80 dark:border-white/10 bg-white dark:bg-slate-900 shrink-0 space-y-1.5"
          >
            <div className="flex items-center gap-2">
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={t.placeholder}
                maxLength={1000}
                className="flex-1 min-w-0 px-3 py-2 rounded-xl text-xs bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500/50"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                aria-label={t.send}
                className="p-2 rounded-xl bg-purple-700 hover:bg-purple-800 disabled:opacity-50 text-white transition-colors shrink-0 cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 px-0.5">
              {t.privacyNote}
            </p>
          </form>
        </div>
      )}

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          aria-label="AI Chatbot"
          className="group flex flex-col items-center gap-1 cursor-pointer focus:outline-none"
        >
          <span className="relative w-14 h-14 sm:w-16 sm:h-16 rounded-full overflow-hidden border-2 border-white dark:border-cyan-300/80 shadow-xl ring-2 ring-cyan-400/60 bg-cyan-400 flex items-center justify-center transition-transform duration-150 group-hover:scale-105 group-focus-visible:ring-4 group-focus-visible:ring-purple-500/60">
            <img
              src={CHATBOT_AVATAR_URL}
              alt="AI Chatbot"
              className="w-full h-full object-cover"
            />
            {isOpen && (
              <span className="absolute inset-0 bg-slate-950/60 flex items-center justify-center">
                <X className="w-6 h-6 text-white" />
              </span>
            )}
          </span>
          <span className="px-2.5 py-0.5 rounded-full bg-slate-900/90 dark:bg-white/95 text-white dark:text-slate-900 text-[11px] font-bold leading-tight shadow-md border border-white/20 whitespace-nowrap">
            AI Chatbot
          </span>
        </button>
      </div>
    </div>
  );
}
