import React, { useEffect, useState } from 'react';
import { Cake, CheckCircle2, Heart, Sparkles } from 'lucide-react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db } from '../services/firebase';
import type { AppLanguage } from '../types';
import { t } from '../utils/i18n';

interface BirthdayWishCardProps {
  officeId: string;
  officeName: string;
  userUid: string;
  userNic?: string;
  userEmail?: string;
  officerName: string;
  lang: AppLanguage;
}

const LAUNCH_DATE_ISO = '2027-01-01';

function getTodayParts(): { iso: string; year: number; monthDay: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return { iso: `${y}-${m}-${d}`, year: y, monthDay: `${m}-${d}` };
}

function extractMonthDay(rawDob: string): string | null {
  const s = String(rawDob || '').trim();
  if (!s) return null;
  const iso = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (iso) {
    return `${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
  }
  const dmy = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (dmy) {
    const a = Number(dmy[1]);
    const b = Number(dmy[2]);
    const month = b > 12 ? a : b;
    const day = b > 12 ? b : a;
    return `${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    return `${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`;
  }
  return null;
}

function cleanId(raw: string): string {
  return String(raw || 'OFFICE').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 50);
}

export const BirthdayWishCard: React.FC<BirthdayWishCardProps> = ({
  officeId,
  officeName,
  userUid,
  userNic,
  userEmail,
  officerName,
  lang,
}) => {
  const [visible, setVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dobLabel, setDobLabel] = useState('');

  const { iso: todayIso, year, monthDay: todayMd } = getTodayParts();
  const safeOffice = cleanId(officeId);
  const ackDocId = `${safeOffice}_${cleanId(userUid)}_${year}`;
  const localKey = `ds_bday_seen_${ackDocId}`;

  useEffect(() => {
    let cancelled = false;
    async function checkBirthday() {
      // Feature activates from 2027/01/01 onward
      if (todayIso < LAUNCH_DATE_ISO) return;
      if (!userUid) return;

      try {
        if (localStorage.getItem(localKey) === '1') return;
      } catch {
        // ignore storage errors
      }

      try {
        const ackSnap = await getDoc(doc(db, 'birthday_wish_acks', ackDocId));
        if (ackSnap.exists()) {
          try {
            localStorage.setItem(localKey, '1');
          } catch {
            // ignore
          }
          return;
        }
      } catch {
        // Non-blocking: continue checking DOB
      }

      const normNic = String(userNic || '').trim().toUpperCase();
      const normEmail = String(userEmail || '').trim().toLowerCase();
      let matchedDob = '';

      try {
        if (normNic) {
          const directSnap = await getDoc(doc(db, 'pfms_records', `${safeOffice}_${cleanId(normNic)}`));
          if (directSnap.exists()) {
            const rec = (directSnap.data() as { record?: Record<string, string> }).record;
            if (rec?.DATE_OF_BIRTH) matchedDob = rec.DATE_OF_BIRTH;
          }
        }

        if (!matchedDob && (normNic || normEmail)) {
          const q = query(collection(db, 'pfms_records'), where('officeId', '==', safeOffice), limit(400));
          const snap = await getDocs(q);
          for (const d of snap.docs) {
            const rec = (d.data() as { record?: Record<string, string> }).record;
            if (!rec) continue;
            const rNic = String(rec.NIC_NO || '').trim().toUpperCase();
            const rEmail = String(rec.EMAIL || '').trim().toLowerCase();
            if ((normNic && rNic === normNic) || (normEmail && rEmail === normEmail)) {
              if (rec.DATE_OF_BIRTH) {
                matchedDob = rec.DATE_OF_BIRTH;
                break;
              }
            }
          }
        }
      } catch {
        return;
      }

      const bdayMd = extractMonthDay(matchedDob);
      if (!cancelled && bdayMd && bdayMd === todayMd) {
        setDobLabel(matchedDob);
        setVisible(true);
      }
    }

    checkBirthday();
    return () => {
      cancelled = true;
    };
  }, [ackDocId, localKey, safeOffice, todayIso, todayMd, userEmail, userNic, userUid]);

  const handleAcknowledge = async () => {
    setSaving(true);
    try {
      localStorage.setItem(localKey, '1');
    } catch {
      // ignore
    }
    try {
      await setDoc(doc(db, 'birthday_wish_acks', ackDocId), {
        officeId: safeOffice,
        userUid,
        year,
        dob: dobLabel.slice(0, 20),
        seenAt: serverTimestamp(),
      });
    } catch {
      // Keep dismissed locally even if network fails
    } finally {
      setSaving(false);
      setVisible(false);
    }
  };

  if (!visible) return null;

  return (
    <div className="relative overflow-hidden rounded-3xl border border-amber-300/80 dark:border-amber-500/40 bg-gradient-to-r from-amber-50 via-rose-50 to-purple-50 dark:from-amber-950/60 dark:via-rose-950/50 dark:to-purple-950/60 p-5 sm:p-6 shadow-lg">
      <div className="absolute -top-6 -right-6 opacity-15 pointer-events-none">
        <Cake className="w-36 h-36 text-rose-500" />
      </div>
      <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-400 via-rose-500 to-purple-600 text-white flex items-center justify-center shadow-md shrink-0">
            <Cake className="w-7 h-7" />
          </div>
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300">
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {t(
                  lang,
                  'සුබ උපන්දින සුභ පැතුම්!',
                  'Happy Birthday Wishes!',
                  'இனிய பிறந்தநாள் வாழ்த்துக்கள்!'
                )}
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-950 dark:text-white leading-tight">
              {t(
                lang,
                `සුබ උපන්දිනයක් වේවා, ${officerName}!`,
                `Happy Birthday, ${officerName}!`,
                `இனிய பிறந்தநாள் வாழ்த்துக்கள், ${officerName}!`
              )}
            </h2>
            <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 max-w-2xl leading-relaxed">
              {t(
                lang,
                `${officeName} හි ප්‍රාදේශීය ලේකම්තුමා ඇතුළු සමස්ත කාර්ය මණ්ඩලය ඔබට නිරෝගී සුවය, දීර්ඝායුෂ සහ සාර්ථක රාජකාරි ජීවිතයක් උදාවේවායි හෘදයාංගමව ප්‍රාර්ථනා කරමු.`,
                `The Divisional Secretary and the entire staff of ${officeName} warmly wish you good health, happiness, and continued success in the year ahead.`,
                `${officeName} பிரதேச செயலாளர் மற்றும் அனைத்து பணியாளர்களின் சார்பாக உங்களுக்கு ஆரோக்கியமும் வெற்றியும் நிறைந்த இனிய பிறந்தநாள் வாழ்த்துக்கள்.`
              )}
            </p>
            <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300 inline-flex items-center gap-1">
              <Heart className="w-3.5 h-3.5 fill-rose-500 text-rose-500" />
              <span>
                {t(
                  lang,
                  'ප්‍රාදේශීය ලේකම් හා සමස්ත කාර්ය මණ්ඩලය',
                  'Divisional Secretary & All Staff',
                  'பிரதேச செயலாளர் & அனைத்துப் பணியாளர்கள்'
                )}
              </span>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleAcknowledge}
          disabled={saving}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl bg-gradient-to-r from-rose-600 to-purple-700 hover:from-rose-700 hover:to-purple-800 text-white text-xs font-bold shadow-md cursor-pointer shrink-0 transition-all"
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>
            {t(
              lang,
              'ස්තූතියි / දැක්කා',
              'Thank You · Mark Seen',
              'நன்றி · பார்த்தேன்'
            )}
          </span>
        </button>
      </div>
    </div>
  );
};
