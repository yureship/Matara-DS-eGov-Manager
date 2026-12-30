import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { QRCodeSVG } from 'qrcode.react';
import QRCode from 'qrcode';
import {
  Award,
  Camera,
  CheckCircle2,
  CreditCard,
  Download,
  IdCard,
  Printer,
  QrCode,
  Star,
  UserCircle2,
  X,
} from 'lucide-react';
import { AppLanguage } from '../types';
import { STATE_EMBLEM_URL } from '../utils/sriLankaUtils';
import {
  listServiceRatings,
  ServiceRatingRecord,
  submitServiceRating,
} from '../services/smartOpsService';

export interface OfficerCardProfile {
  uid?: string;
  nic: string;
  staffId?: string;
  fullNameSi: string;
  fullNameTa?: string;
  fullNameEn?: string;
  designationSi: string;
  designationTa?: string;
  designationEn?: string;
  division?: string;
  photoUrl?: string;
  officeId: string;
  districtId: string;
  officeNameSi: string;
  officeNameEn: string;
  officeNameTa: string;
  phone?: string;
  email?: string;
}

type LangOrderKey = 'si_ta_en' | 'si_en_ta' | 'en_si_ta' | 'ta_si_en';

const LANG_ORDER_OPTIONS: { key: LangOrderKey; label: string; order: ('si' | 'ta' | 'en')[] }[] = [
  { key: 'si_ta_en', label: 'Sinhala, Tamil, English', order: ['si', 'ta', 'en'] },
  { key: 'si_en_ta', label: 'Sinhala, English, Tamil', order: ['si', 'en', 'ta'] },
  { key: 'en_si_ta', label: 'English, Sinhala, Tamil', order: ['en', 'si', 'ta'] },
  { key: 'ta_si_en', label: 'Tamil, Sinhala, English', order: ['ta', 'si', 'en'] },
];

function buildRateUrl(profile: OfficerCardProfile): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const params = new URLSearchParams({
    rate: profile.nic || profile.staffId || profile.uid || 'OFFICER',
    name: profile.fullNameEn || profile.fullNameSi || 'Officer',
    desig: profile.designationEn || profile.designationSi || 'Officer',
    office: profile.officeId || 'MATARA_KS',
    district: profile.districtId || 'MATARA',
    officeLabel: profile.officeNameEn || 'Matara Divisional Secretariat',
  });
  if (profile.uid) params.set('uid', profile.uid);
  return `${origin}/?${params.toString()}`;
}

function buildIdVerifyUrl(profile: OfficerCardProfile): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const code = `ID-${(profile.nic || profile.staffId || 'STAFF').replace(/[^a-zA-Z0-9]/g, '')}`;
  const params = new URLSearchParams({
    verify: code,
    nic: profile.nic || '',
    name: profile.fullNameEn || profile.fullNameSi || '',
    office: profile.officeId || 'MATARA_KS',
  });
  return `${origin}/?${params.toString()}`;
}

export const OfficerNameBoardAndIdCardModal: React.FC<{
  profile: OfficerCardProfile;
  lang: AppLanguage;
  initialTab?: 'nameboard' | 'idcard';
  onClose: () => void;
}> = ({ profile, lang, initialTab = 'nameboard', onClose }) => {
  const [activeTab, setActiveTab] = useState<'nameboard' | 'idcard'>(initialTab);
  const [langOrder, setLangOrder] = useState<LangOrderKey>('si_ta_en');
  const [nameFontSize, setNameFontSize] = useState<number>(32);
  const [desigFontSize, setDesigFontSize] = useState<number>(14);
  const [customPhoto, setCustomPhoto] = useState<string>(profile.photoUrl || '');
  const [editSiName, setEditSiName] = useState(profile.fullNameSi || profile.fullNameEn || '');
  const [editTaName, setEditTaName] = useState(profile.fullNameTa || '');
  const [editEnName, setEditEnName] = useState(profile.fullNameEn || profile.fullNameSi || '');
  const [editSiDesig, setEditSiDesig] = useState(profile.designationSi || profile.designationEn || '');
  const [editTaDesig, setEditTaDesig] = useState(profile.designationTa || '');
  const [editEnDesig, setEditEnDesig] = useState(profile.designationEn || profile.designationSi || '');
  const [downloading, setDownloading] = useState(false);
  const [ratings, setRatings] = useState<ServiceRatingRecord[]>([]);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    document.body.classList.add('printing-podu190');
    return () => document.body.classList.remove('printing-podu190');
  }, []);

  useEffect(() => {
    listServiceRatings(profile.officeId || 'MATARA_KS')
      .then((all) => {
        const nicNorm = (profile.nic || '').trim().toUpperCase();
        const mine = all.filter(
          (r) =>
            (nicNorm && (r.officerNic || '').trim().toUpperCase() === nicNorm) ||
            (profile.uid && r.officerUid === profile.uid)
        );
        setRatings(mine);
      })
      .catch(() => setRatings([]));
  }, [profile.officeId, profile.nic, profile.uid]);

  const avgRating = useMemo(() => {
    if (ratings.length === 0) return 0;
    const total = ratings.reduce((s, r) => s + Number(r.rating || 0), 0);
    return Math.round((total / ratings.length) * 10) / 10;
  }, [ratings]);

  const orderArr = useMemo<('si' | 'ta' | 'en')[]>(
    () => LANG_ORDER_OPTIONS.find((o) => o.key === langOrder)?.order ?? ['si', 'ta', 'en'],
    [langOrder]
  );

  const orderedNameLines = useMemo(() => {
    const map: Record<'si' | 'ta' | 'en', string> = {
      si: editSiName.trim(),
      ta: editTaName.trim(),
      en: editEnName.trim(),
    };
    return orderArr.map((k) => map[k]).filter(Boolean);
  }, [orderArr, editSiName, editTaName, editEnName]);

  const orderedDesigLines = useMemo(() => {
    const map: Record<'si' | 'ta' | 'en', string> = {
      si: editSiDesig.trim(),
      ta: editTaDesig.trim(),
      en: editEnDesig.trim(),
    };
    return orderArr.map((k) => map[k]).filter(Boolean);
  }, [orderArr, editSiDesig, editTaDesig, editEnDesig]);

  const rateUrl = useMemo(() => buildRateUrl(profile), [profile]);
  const idVerifyUrl = useMemo(() => buildIdVerifyUrl(profile), [profile]);
  const displayProfileCode = profile.staffId || profile.nic || profile.uid?.slice(0, 6).toUpperCase() || '17870';

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setCustomPhoto(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const loadImageSafe = (src: string): Promise<HTMLImageElement | null> =>
    new Promise((resolve) => {
      if (!src) return resolve(null);
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });

  const handleDownloadNameBoardPng = async () => {
    setDownloading(true);
    try {
      const W = 1280;
      const H = 430;
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Maroon textured background
      const grad = ctx.createLinearGradient(0, 0, W, H);
      grad.addColorStop(0, '#5a1010');
      grad.addColorStop(0.5, '#430909');
      grad.addColorStop(1, '#2b0505');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(0, 0, W, H, 22);
      ctx.fill();

      // Gold double frame
      ctx.strokeStyle = '#d4a234';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(8, 8, W - 16, H - 16, 18);
      ctx.stroke();

      // Left Photo Box
      const photoX = 28;
      const photoY = 34;
      const photoSize = 188;
      ctx.fillStyle = '#f1f5f9';
      ctx.strokeStyle = '#d4a234';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(photoX, photoY, photoSize, photoSize, 12);
      ctx.fill();
      ctx.stroke();

      const photoImg = await loadImageSafe(customPhoto);
      if (photoImg) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(photoX + 2, photoY + 2, photoSize - 4, photoSize - 4, 10);
        ctx.clip();
        ctx.drawImage(photoImg, photoX + 2, photoY + 2, photoSize - 4, photoSize - 4);
        ctx.restore();
      } else {
        ctx.fillStyle = '#64748b';
        ctx.font = 'bold 54px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(
          (editEnName || editSiName || 'O').slice(0, 2).toUpperCase(),
          photoX + photoSize / 2,
          photoY + photoSize / 2 + 18
        );
      }

      // Gold Profile ID Pill below Photo
      ctx.fillStyle = '#f5c749';
      ctx.beginPath();
      ctx.roundRect(photoX + 10, photoY + photoSize + 14, photoSize - 20, 28, 14);
      ctx.fill();
      ctx.fillStyle = '#1e293b';
      ctx.font = 'bold 13px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`PROFILE ID : # ${displayProfileCode}`, photoX + photoSize / 2, photoY + photoSize + 33);

      // Center Cream Plate
      const plateX = 236;
      const plateY = 34;
      const plateW = 804;
      const plateH = 264;
      ctx.fillStyle = '#f8f4ef';
      ctx.beginPath();
      ctx.roundRect(plateX, plateY, plateW, plateH, 14);
      ctx.fill();

      // Sri Lanka Emblem Watermark in Center Plate
      const emblemImg = await loadImageSafe(STATE_EMBLEM_URL);
      if (emblemImg) {
        ctx.save();
        ctx.globalAlpha = 0.16;
        const ew = 190;
        const eh = 225;
        ctx.drawImage(emblemImg, plateX + plateW / 2 - ew / 2, plateY + plateH / 2 - eh / 2, ew, eh);
        ctx.restore();
      }

      // Center Text (Ordered Languages)
      ctx.textAlign = 'center';
      ctx.fillStyle = '#1e1b18';
      const centerX = plateX + plateW / 2;
      let cursorY = plateY + 62;
      orderedNameLines.forEach((line, idx) => {
        const fSize = Math.max(18, nameFontSize - idx * 5);
        ctx.font = `700 ${fSize}px "Noto Sans Sinhala", "Noto Sans Tamil", sans-serif`;
        ctx.fillText(line, centerX, cursorY, plateW - 40);
        cursorY += fSize + 10;
      });
      cursorY += 6;
      ctx.fillStyle = '#475569';
      orderedDesigLines.forEach((line) => {
        ctx.font = `600 ${desigFontSize}px "Noto Sans Sinhala", "Noto Sans Tamil", sans-serif`;
        ctx.fillText(line, centerX, cursorY, plateW - 48);
        cursorY += desigFontSize + 7;
      });

      // Right QR Box
      const qrSize = 180;
      const qrX = W - 28 - qrSize;
      const qrY = 34;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(qrX, qrY, qrSize, qrSize, 14);
      ctx.fill();

      const qrDataUrl = await QRCode.toDataURL(rateUrl, { width: 320, margin: 1 });
      const qrImg = await loadImageSafe(qrDataUrl);
      if (qrImg) {
        ctx.drawImage(qrImg, qrX + 10, qrY + 10, qrSize - 20, qrSize - 20);
      }

      // Gold Pill under QR
      ctx.fillStyle = '#f5c749';
      ctx.beginPath();
      ctx.roundRect(qrX + 2, qrY + qrSize + 14, qrSize - 4, 28, 14);
      ctx.fill();
      ctx.fillStyle = '#1e293b';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SCAN TO RATE SERVICE', qrX + qrSize / 2, qrY + qrSize + 32);

      // Bottom Cream Office Strip
      const stripY = 336;
      ctx.fillStyle = '#f8f4ef';
      ctx.beginPath();
      ctx.roundRect(28, stripY, W - 56, 48, 14);
      ctx.fill();
      ctx.fillStyle = '#430909';
      ctx.font = '700 17px "Noto Sans Sinhala", sans-serif';
      ctx.textAlign = 'center';
      const branchTxt = profile.division ? ` · ${profile.division}` : '';
      ctx.fillText(
        `${profile.officeNameSi} · ${profile.officeNameEn.toUpperCase()}${branchTxt}`,
        W / 2,
        stripY + 30,
        W - 96
      );

      const url = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `NameBoard_${(profile.nic || displayProfileCode).replace(/[^a-zA-Z0-9_-]/g, '_')}.png`;
      a.click();
    } finally {
      setDownloading(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[130] bg-slate-950/75 backdrop-blur-sm flex items-start justify-center p-3 sm:p-6 overflow-y-auto podu-print-portal">
      <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-6xl overflow-hidden my-4 podu-print-container">
        {/* Top Toolbar (No Print) */}
        <div className="no-print px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50 dark:bg-slate-900">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-rose-900 to-amber-600 text-white flex items-center justify-center shadow">
              <IdCard className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                {lang === 'si'
                  ? 'නිලධාරී මේස නාම පුවරුව සහ නිල හැඳුනුම්පත (QR සමඟ)'
                  : lang === 'ta'
                    ? 'உத்தியோகத்தர் பெயர்ப்பலகை & அடையாள அட்டை (QR)'
                    : 'Officer Desk Name Board & Official Staff ID Card (with QR)'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {profile.fullNameEn || profile.fullNameSi} · {profile.nic || displayProfileCode}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center p-1 bg-slate-200/80 dark:bg-slate-800 rounded-xl">
              <button
                type="button"
                onClick={() => setActiveTab('nameboard')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  activeTab === 'nameboard'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>{lang === 'si' ? 'නාම පුවරුව (Name Board)' : lang === 'ta' ? 'பெயர்ப்பலகை' : 'Desk Name Board'}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('idcard')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  activeTab === 'idcard'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <IdCard className="w-3.5 h-3.5" />
                <span>{lang === 'si' ? 'නිල හැඳුනුම්පත (ID Card)' : lang === 'ta' ? 'அடையாள அட்டை' : 'Official ID Card'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-indigo-700 hover:bg-indigo-800 rounded-xl shadow-sm"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{lang === 'si' ? 'මුද්‍රණය කරන්න' : lang === 'ta' ? 'அச்சிடு' : 'Print'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-500 hover:text-slate-900 dark:hover:text-white rounded-xl"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Main Studio Body */}
        <div className="p-4 sm:p-6 space-y-6 bg-[#0d223f] dark:bg-slate-950 print:bg-white print:p-2">
          {/* Quick Edit & Photo Upload Bar (No Print) */}
          <div className="no-print bg-slate-900/90 border border-slate-700/80 rounded-2xl p-4 space-y-3 text-xs text-slate-200">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-amber-300">
                <Award className="w-4 h-4" />
                <span>
                  {lang === 'si'
                    ? 'නම, තනතුර (භාෂා 3න්) සහ ඡායාරූපය සකසන්න'
                    : 'Customize Trilingual Names, Designations & Portrait Photo'}
                </span>
              </div>
              <div className="flex items-center gap-3">
                {ratings.length > 0 && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-300 font-semibold">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                    <span>{avgRating} / 5 ({ratings.length})</span>
                  </span>
                )}
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white font-medium"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{lang === 'si' ? 'ඡායාරූපය එක් / වෙනස් කරන්න' : 'Upload Photo'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={editSiName}
                onChange={(e) => setEditSiName(e.target.value)}
                placeholder="සිංහල නම (Sinhala Name)"
                className="px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-white"
              />
              <input
                type="text"
                value={editTaName}
                onChange={(e) => setEditTaName(e.target.value)}
                placeholder="தமிழ் பெயர் (Tamil Name)"
                className="px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-white"
              />
              <input
                type="text"
                value={editEnName}
                onChange={(e) => setEditEnName(e.target.value)}
                placeholder="English Full Name"
                className="px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-white"
              />
              <input
                type="text"
                value={editSiDesig}
                onChange={(e) => setEditSiDesig(e.target.value)}
                placeholder="තනතුර (සිංහල)"
                className="px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-white"
              />
              <input
                type="text"
                value={editTaDesig}
                onChange={(e) => setEditTaDesig(e.target.value)}
                placeholder="பதவி (தமிழ்)"
                className="px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-white"
              />
              <input
                type="text"
                value={editEnDesig}
                onChange={(e) => setEditEnDesig(e.target.value)}
                placeholder="Designation (English)"
                className="px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-white"
              />
            </div>
          </div>

          {/* TAB 1: DESK NAME BOARD (Matching attached maroon/gold/cream design) */}
          {activeTab === 'nameboard' && (
            <div className="space-y-6">
              <div className="overflow-x-auto pb-2 print:overflow-visible">
                <div
                  className="mx-auto w-[980px] rounded-2xl p-6 shadow-2xl border-2 border-[#d4a234] relative overflow-hidden"
                  style={{
                    background:
                      'radial-gradient(circle at 20% 20%, rgba(125,22,22,0.7), transparent 45%), radial-gradient(circle at 80% 75%, rgba(80,12,12,0.8), transparent 50%), linear-gradient(135deg, #561010 0%, #3d0808 55%, #270404 100%)',
                  }}
                >
                  <div className="flex items-stretch gap-5">
                    {/* Left Portrait + Profile ID Pill */}
                    <div className="w-[168px] shrink-0 flex flex-col items-center gap-2.5">
                      <div className="w-[154px] h-[160px] rounded-xl border-2 border-[#d4a234] bg-slate-100 overflow-hidden flex items-center justify-center shadow-lg">
                        {customPhoto ? (
                          <img
                            src={customPhoto}
                            alt={editEnName || editSiName}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <UserCircle2 className="w-20 h-20 text-slate-400" />
                        )}
                      </div>
                      <div className="px-3 py-1 rounded-full bg-gradient-to-r from-[#f6cf57] to-[#eab308] text-slate-950 font-mono font-bold text-[10px] tracking-wide shadow">
                        PROFILE ID : # {displayProfileCode}
                      </div>
                    </div>

                    {/* Center Cream Plate with Sri Lanka Emblem Watermark */}
                    <div className="flex-1 rounded-xl bg-[#f7f3ee] relative overflow-hidden flex flex-col items-center justify-center px-6 py-4 shadow-inner min-h-[194px]">
                      <img
                        src={STATE_EMBLEM_URL}
                        alt=""
                        aria-hidden="true"
                        className="absolute inset-0 m-auto h-[175px] w-auto object-contain opacity-[0.16] pointer-events-none select-none"
                      />
                      <div className="relative z-10 text-center space-y-1">
                        {orderedNameLines.map((line, idx) => (
                          <div
                            key={`${line}-${idx}`}
                            style={{
                              fontSize: `${Math.max(16, nameFontSize - idx * 5)}px`,
                              lineHeight: 1.2,
                            }}
                            className="font-bold text-slate-900 tracking-tight"
                          >
                            {line}
                          </div>
                        ))}
                        <div className="pt-1.5 space-y-0.5">
                          {orderedDesigLines.map((line, idx) => (
                            <div
                              key={`${line}-${idx}`}
                              style={{ fontSize: `${desigFontSize}px`, lineHeight: 1.25 }}
                              className="font-semibold text-slate-700"
                            >
                              {line}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Right QR Code + SCAN TO RATE SERVICE */}
                    <div className="w-[168px] shrink-0 flex flex-col items-center gap-2.5">
                      <div className="w-[154px] h-[160px] rounded-xl bg-white p-2.5 flex items-center justify-center shadow-lg">
                        <QRCodeSVG value={rateUrl} size={136} level="M" />
                      </div>
                      <div className="px-3 py-1 rounded-full bg-gradient-to-r from-[#f6cf57] to-[#eab308] text-slate-950 font-extrabold text-[9.5px] tracking-wider shadow whitespace-nowrap">
                        SCAN TO RATE SERVICE
                      </div>
                    </div>
                  </div>

                  {/* Bottom Office Cream Strip */}
                  <div className="mt-5 rounded-full bg-[#f7f3ee] py-2 px-6 text-center shadow-inner">
                    <span className="text-xs font-extrabold text-[#4b0c0c] tracking-wide">
                      {profile.officeNameSi} · {profile.officeNameEn.toUpperCase()}
                      {profile.division ? ` · ${profile.division}` : ''}
                    </span>
                  </div>
                </div>
              </div>

              {/* Board Font & Language Order Controls Bar (Matching image_520a2d86.png) */}
              <div className="no-print grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
                <div className="md:col-span-4 bg-slate-900/90 border border-slate-700 rounded-xl px-4 py-3 flex items-center justify-between gap-3">
                  <span className="text-xs font-medium text-slate-200 whitespace-nowrap">
                    Language Display Order:
                  </span>
                  <select
                    value={langOrder}
                    onChange={(e) => setLangOrder(e.target.value as LangOrderKey)}
                    className="px-2.5 py-1.5 rounded-lg bg-white text-slate-900 text-xs font-semibold"
                  >
                    {LANG_ORDER_OPTIONS.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-3 bg-slate-900/90 border border-slate-700 rounded-xl px-4 py-2.5 text-center">
                  <div className="text-xs text-slate-300 mb-1">Name Font Size:</div>
                  <input
                    type="range"
                    min={20}
                    max={44}
                    value={nameFontSize}
                    onChange={(e) => setNameFontSize(Number(e.target.value))}
                    className="w-full accent-blue-500"
                  />
                  <div className="text-xs font-mono text-white">{nameFontSize}px</div>
                </div>

                <div className="md:col-span-3 bg-slate-900/90 border border-slate-700 rounded-xl px-4 py-2.5 text-center">
                  <div className="text-xs text-slate-300 mb-1">Designation Font Size:</div>
                  <input
                    type="range"
                    min={10}
                    max={22}
                    value={desigFontSize}
                    onChange={(e) => setDesigFontSize(Number(e.target.value))}
                    className="w-full accent-blue-500"
                  />
                  <div className="text-xs font-mono text-white">{desigFontSize}px</div>
                </div>

                <div className="md:col-span-2 bg-slate-900/90 border border-slate-700 rounded-xl p-2.5 flex items-center justify-center">
                  <button
                    type="button"
                    disabled={downloading}
                    onClick={handleDownloadNameBoardPng}
                    className="w-full py-2.5 px-4 rounded-lg bg-[#d49b27] hover:bg-[#c0891c] text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 shadow"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{downloading ? 'Saving...' : 'Save as Image'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: OFFICIAL STAFF ID CARD (FRONT & BACK WITH QR) */}
          {activeTab === 'idcard' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl mx-auto py-2">
              {/* FRONT SIDE */}
              <div className="rounded-2xl overflow-hidden bg-white text-slate-900 border-2 border-[#d4a234] shadow-2xl flex flex-col">
                <div
                  className="px-4 py-3 text-white flex items-center gap-3"
                  style={{ background: 'linear-gradient(135deg, #561010 0%, #3d0808 100%)' }}
                >
                  <img
                    src={STATE_EMBLEM_URL}
                    alt="Sri Lanka Emblem"
                    className="w-10 h-10 object-contain bg-white/95 rounded-full p-1 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-amber-300 tracking-wide truncate">
                      {profile.officeNameSi}
                    </div>
                    <div className="text-[10px] font-semibold text-white/90 truncate">
                      {profile.officeNameEn.toUpperCase()}
                    </div>
                    <div className="text-[9px] text-amber-200/90">
                      OFFICIAL STAFF IDENTITY CARD
                    </div>
                  </div>
                </div>

                <div className="p-5 flex-1 flex flex-col items-center text-center space-y-3 bg-gradient-to-b from-[#fdfaf5] to-white">
                  <div className="w-28 h-32 rounded-xl border-2 border-[#d4a234] bg-slate-100 overflow-hidden flex items-center justify-center shadow">
                    {customPhoto ? (
                      <img src={customPhoto} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <UserCircle2 className="w-16 h-16 text-slate-400" />
                    )}
                  </div>

                  <div className="space-y-0.5">
                    <h3 className="text-sm font-extrabold text-slate-900">
                      {editSiName || editEnName}
                    </h3>
                    {editEnName && editSiName !== editEnName && (
                      <p className="text-xs font-bold text-slate-700">{editEnName}</p>
                    )}
                    <p className="text-xs font-semibold text-[#561010] pt-0.5">
                      {editSiDesig || editEnDesig}
                    </p>
                    {editEnDesig && editSiDesig !== editEnDesig && (
                      <p className="text-[11px] text-slate-600">{editEnDesig}</p>
                    )}
                  </div>

                  <div className="w-full rounded-xl bg-slate-50 border border-slate-200 p-2.5 text-left text-[11px] space-y-1 font-mono">
                    <div className="flex justify-between">
                      <span className="text-slate-500">STAFF ID:</span>
                      <strong className="text-slate-900">{displayProfileCode}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">NIC NO:</span>
                      <strong className="text-slate-900">{profile.nic || '—'}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">DIVISION:</span>
                      <strong className="text-slate-900 truncate max-w-[180px]">
                        {profile.division || profile.officeId}
                      </strong>
                    </div>
                  </div>
                </div>

                <div className="px-4 py-2 bg-[#561010] text-amber-300 text-[10px] font-bold text-center tracking-wider">
                  GOVERNMENT OF SRI LANKA · PUBLIC SERVICE
                </div>
              </div>

              {/* BACK SIDE (QR & Verification) */}
              <div className="rounded-2xl overflow-hidden bg-white text-slate-900 border-2 border-[#d4a234] shadow-2xl flex flex-col">
                <div className="px-4 py-2.5 bg-slate-900 text-white text-center text-xs font-bold tracking-wider">
                  DIGITAL QR VERIFICATION &amp; SERVICE RATING
                </div>

                <div className="p-5 flex-1 flex flex-col items-center justify-between space-y-4 bg-[#fdfaf5]">
                  <div className="grid grid-cols-2 gap-4 w-full">
                    <div className="p-2.5 bg-white rounded-xl border border-slate-200 flex flex-col items-center text-center shadow-sm">
                      <QRCodeSVG value={idVerifyUrl} size={104} level="M" />
                      <span className="mt-1.5 text-[10px] font-bold text-slate-800 inline-flex items-center gap-1">
                        <QrCode className="w-3 h-3 text-indigo-700" />
                        VERIFY STAFF ID
                      </span>
                    </div>
                    <div className="p-2.5 bg-white rounded-xl border border-slate-200 flex flex-col items-center text-center shadow-sm">
                      <QRCodeSVG value={rateUrl} size={104} level="M" />
                      <span className="mt-1.5 text-[10px] font-bold text-amber-700 inline-flex items-center gap-1">
                        <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                        RATE SERVICE
                      </span>
                    </div>
                  </div>

                  <div className="w-full text-[11px] text-slate-700 space-y-1.5 border-t border-b border-slate-200 py-3">
                    <p>
                      <strong>රාජකාරි දැන්වීම / Notice:</strong> මෙම හැඳුනුම්පත {profile.officeNameSi} රාජකාරි කටයුතු සඳහා වලංගු වේ. හමුවුවහොත් ආසන්නතම රජයේ කාර්යාලයට භාර දෙන්න.
                    </p>
                    <p className="text-[10px] text-slate-500">
                      This card certifies the holder is an authorized officer of {profile.officeNameEn}.
                    </p>
                  </div>

                  <div className="w-full flex items-end justify-between pt-2 text-[10px] text-slate-600">
                    <div>
                      <div className="w-32 border-t border-dotted border-slate-600 pt-1 text-center font-semibold">
                        Card Holder Signature
                      </div>
                    </div>
                    <div>
                      <div className="w-36 border-t border-dotted border-slate-600 pt-1 text-center font-semibold">
                        Divisional Secretary / Head
                      </div>
                    </div>
                  </div>
                </div>

                <div className="px-4 py-2 bg-slate-900 text-slate-200 text-[10px] font-mono text-center">
                  {profile.officeId} · ISSUED ELECTRONICALLY
                </div>
              </div>
            </div>
          )}

          {/* Citizen Ratings Summary (No Print) */}
          {ratings.length > 0 && (
            <div className="no-print bg-slate-900/80 border border-slate-700 rounded-2xl p-4 space-y-2 text-xs text-slate-200">
              <div className="font-bold text-amber-300 flex items-center gap-2">
                <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                <span>
                  {lang === 'si'
                    ? `මහජන සේවා ඇගයීම් (${ratings.length}) — සාමාන්‍යය: ${avgRating} / 5`
                    : `Citizen Service Ratings (${ratings.length}) — Avg: ${avgRating} / 5`}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-32 overflow-y-auto">
                {ratings.slice(0, 6).map((r) => (
                  <div key={r.id} className="p-2 rounded-lg bg-slate-800/70 border border-slate-700 flex items-start justify-between gap-2">
                    <div>
                      <div className="text-amber-400 font-bold">{'★'.repeat(r.rating)}{'☆'.repeat(Math.max(0, 5 - r.rating))}</div>
                      {r.comment && <p className="text-[11px] text-slate-300 mt-0.5">{r.comment}</p>}
                    </div>
                    <span className="text-[10px] font-mono text-slate-400">{r.createdDate}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

// ============================================================
// PUBLIC QR SERVICE RATING LANDING VIEW (?rate=...)
// ============================================================
export const PublicOfficerRatingPage: React.FC<{
  officerNic: string;
  officerName: string;
  officerDesignation: string;
  officeId: string;
  districtId: string;
  officeLabel: string;
  officerUid?: string;
  onBackToPortal: () => void;
}> = ({
  officerNic,
  officerName,
  officerDesignation,
  officeId,
  districtId,
  officeLabel,
  officerUid,
  onBackToPortal,
}) => {
  const [stars, setStars] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await submitServiceRating({
        officeId: officeId || 'MATARA_KS',
        districtId: districtId || 'MATARA',
        officerUid,
        officerNic,
        officerName,
        officerDesignation,
        rating: stars,
        comment: comment.trim() || undefined,
      });
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save rating.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-[#1E3A5F] to-slate-950 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="p-6 text-center bg-gradient-to-r from-[#561010] to-[#3d0808] text-white space-y-2">
          <img src={STATE_EMBLEM_URL} alt="Logo" className="w-12 h-12 mx-auto object-contain bg-white rounded-full p-1" />
          <h1 className="text-base font-bold">{officeLabel}</h1>
          <p className="text-xs text-amber-300">මහජන සේවා තත්ත්ව ඇගයීම · Citizen Service Rating</p>
        </div>

        <div className="p-6 space-y-5">
          <div className="text-center space-y-1">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">{officerName}</h2>
            <p className="text-xs font-medium text-teal-700 dark:text-teal-300">{officerDesignation}</p>
            <p className="text-[11px] font-mono text-slate-400">ID / NIC: {officerNic}</p>
          </div>

          {submitted ? (
            <div className="p-5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-center space-y-3">
              <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
              <p className="text-sm font-bold text-emerald-900 dark:text-emerald-200">
                ඔබේ ඇගයීම සාර්ථකව සටහන් විය! · Thank you for your feedback!
              </p>
              <button
                type="button"
                onClick={onBackToPortal}
                className="px-4 py-2 rounded-xl bg-teal-700 text-white text-xs font-semibold"
              >
                ප්‍රධාන පිවිසුම් පිටුවට / Back to Portal
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="p-3 rounded-xl bg-red-50 text-red-700 text-xs border border-red-200">{error}</div>
              )}

              <div className="text-center space-y-2">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  ලබාගත් සේවාව කෙසේද? / Rate Service Quality (1 – 5 Stars)
                </p>
                <div className="flex items-center justify-center gap-2">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setStars(s)}
                      className="p-1.5 transition-transform hover:scale-110"
                      aria-label={`${s} stars`}
                    >
                      <Star
                        className={`w-8 h-8 ${
                          s <= stars ? 'fill-amber-400 text-amber-400' : 'text-slate-300 dark:text-slate-700'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  අදහස් / යෝජනා (විකල්ප) / Feedback Comment (Optional)
                </label>
                <textarea
                  rows={3}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  maxLength={350}
                  placeholder="සේවාව පිළිබඳ ඔබේ අදහස ලියන්න..."
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-600 to-rose-700 hover:brightness-110 text-white text-sm font-bold shadow-md disabled:opacity-50"
              >
                {submitting ? 'සුරකිමින්...' : 'ඇගයීම යොමු කරන්න / Submit Rating'}
              </button>

              <button
                type="button"
                onClick={onBackToPortal}
                className="w-full py-2 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-white"
              >
                ප්‍රධාන e-Gov පෝටලයට යන්න / Go to e-Gov Portal
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
