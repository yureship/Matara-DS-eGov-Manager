import React, { useEffect, useRef, useState } from 'react';
import {
  CalendarCheck,
  ExternalLink,
  FileText,
  HelpCircle,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';

const CHATBOT_AVATAR_URL = '/assets/aistudio/image_8f803b40.png';

type HelpLang = 'si' | 'en' | 'ta';
type CitizenTab = 'apply' | 'track' | 'appointment' | 'iau' | 'hall_reservation';

interface HelpChatbotWidgetProps {
  lang: HelpLang;
  mode?: 'staff' | 'citizen';
  activeView: string;
  roleLabel: string;
  officeName: string;
  onOpenCitizenPortal?: (tab: CitizenTab) => void;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  source?: 'guide' | 'ai';
  actionTab?: CitizenTab;
  actionUrl?: string;
  actionLabel?: string;
}

interface QuickFaqItem {
  id: string;
  keywords: RegExp;
  question: Record<HelpLang, string>;
  answer: Record<HelpLang, string>;
  actionTab?: CitizenTab;
  actionUrl?: string;
  actionLabel?: Record<HelpLang, string>;
}

const STAFF_FAQS: QuickFaqItem[] = [
  {
    id: 'login',
    keywords: /(login|sign\s*in|password|nic|reset|pivis|murapad)/i,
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
    keywords: /(leave|niwad|niwaad|177|casual|sick|vacation|field\s*duty|விடுமுறை)/i,
    question: {
      si: 'නිවාඩු (Leave) අයදුම් කිරීම හා අනුමැතිය',
      en: 'Leave Application & Approvals',
      ta: 'விடுமுறை விண்ணப்பம் & அனுமதி',
    },
    answer: {
      si: '• Leave Portal තුළින් අනියම්, අසනීප, වාර්ෂික සහ ක්ෂේත්‍ර රාජකාරි (පොදු 177) නිවාඩු අයදුම් කළ හැක.\n• විශ්‍රාම වැටුප් අංශය (Pensions) ඇතුළු ප්‍රධාන අංශ 10 සඳහාම නිවාඩු සැකසිය හැක.\n• "මගේ නිවාඩු ඉතිහාසය" හරහා Pending / Recommended / Approved තත්ත්වය බලන්න.',
      en: '• Use the Leave Portal to apply for Casual, Sick, Vacation, Duty, and Field Duty (General 177) leaves.\n• Supports all 10 branches including Pensions.\n• Check "My Leave History" to track Pending, Recommended, or Approved status.',
      ta: '• Leave Portal மூலம் சாதாரண, சுகவீன, வருடாந்த மற்றும் களக் கடமை (பொது 177) விடுமுறைகளுக்கு விண்ணப்பிக்கலாம்.\n• ஓய்வூதியப் பிரிவு உட்பட 10 பிரிவுகளுக்கும் ஆதரவு உள்ளது.\n• "எனது விடுமுறை வரலாறு" பகுதியில் நிலையைப் பார்க்கலாம்.',
    },
  },
  {
    id: 'pfms',
    keywords: /(personal\s*file|pfms|pudgalika|lipigonu|dossier|pension|branch\s*head|தனிப்பட்ட)/i,
    question: {
      si: 'පුද්ගලික ලිපිගොනු (Personal Files) පෙනෙන ආකාරය',
      en: 'Personal Files Role Access',
      ta: 'தனிப்பட்ட கோப்பு அணுகல்',
    },
    answer: {
      si: '• සාමාන්‍ය නිලධාරීන්ට: තමන්ගේ පුද්ගලික ලිපිගොනුව සහ HR ඇඟවීම් පමණක් පෙනේ.\n• අංශ ප්‍රධානීන්ට (Branch Heads): තමන්ගේ අංශයේ නිලධාරීන් (අංශ 10 — විශ්‍රාම වැටුප් ඇතුළුව) සහ තමන්ගේ ලිපිගොනුව පමණක් පෙනේ.\n• DS / Asst. DS / AO: සමස්ත කාර්යාලයේම දත්ත නැරඹිය හැක (Read-only).\n• System Admin / Super Admin: පද්ධති සහ භූමිකා සැකසුම් කළමනාකරණය කරයි.',
      en: '• Officers: See only their own Personal File and HR Alerts.\n• Branch Heads: See only officers in their assigned branch (across all 10 branches including Pensions) plus their own file.\n• DS / Asst. DS / AO: Whole-office read-only overview.\n• System Admin / Super Admin: Manage roles, data sync, and system settings.',
      ta: '• உத்தியோகத்தர்கள்: தங்களது தனிப்பட்ட கோப்பும் HR அறிவிப்புகளும் மட்டும் தெரியும்.\n• பிரிவுத் தலைவர்கள்: தமது பிரிவின் உத்தியோகத்தர்கள் மட்டும் தெரிவர் (10 பிரிவுகள்).\n• DS / Asst. DS / AO: முழு அலுவலகப் பார்வை (Read-only).\n• System Admin / Super Admin: பங்கு மற்றும் அமைப்பு நிர்வாகம்.',
    },
  },
  {
    id: 'errors',
    keywords: /(error|network|permission|offline|urlfetch|dosa|wadakaranne|not\s*working|பிழை)/i,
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

const CITIZEN_FAQS: QuickFaqItem[] = [
  {
    id: 'permit-business',
    keywords: /(permit|licen[cs]e|business|vyapara|balapathra|awasara|liyapadin|regis|බලපත්|අවසර|ව්‍යාපාර|அனுமதி|வணிக)/i,
    question: {
      si: 'බලපත්‍ර, අවසර පත්‍ර සහ ව්‍යාපාර ලියාපදිංචිය',
      en: 'Permits, Licenses & Business Registration',
      ta: 'அனுமதிப்பத்திரம் & வணிகப் பதிவு',
    },
    answer: {
      si: '• බලපත්‍ර, අවසර පත්‍ර සහ ව්‍යාපාර ලියාපදිංචි අයදුම්පත් 02. පාලන අංශය (Administration Branch) මගින් සිදු කෙරේ.\n• මහජන e-සේවා පෝටලයේ "මාර්ගගත සේවා අයදුම්පත" වෙත ගොස් අදාළ සේවා වර්ගය තෝරන්න — අංශය ස්වයංක්‍රීයව තේරෙනු ඇත.\n• අයදුම් කළ පසු ඔබට යොමු අංකයක් (Ref Code) සහ QR රිසිට්පතක් ලැබේ.',
      en: '• Permits, licenses, and business registrations are handled by 02. Administration Branch.\n• Open "Online Service Application" in the Public e-Service Portal and choose the service type — the correct branch is selected automatically.\n• After submitting, save your Reference Code and QR receipt to track status.',
      ta: '• அனுமதிப்பத்திரங்கள் மற்றும் வணிகப் பதிவுகள் 02. நிருவாகப் பிரிவினால் மேற்கொள்ளப்படும்.\n• பொது e-சேவை தளத்தில் விண்ணப்பப் படிவத்தைத் திறந்து சேவை வகையைத் தேர்ந்தெடுக்கவும்.\n• சமர்ப்பித்த பின் கிடைக்கும் Ref Code / QR ரசீதைப் பாதுகாக்கவும்.',
    },
    actionTab: 'apply',
    actionLabel: { si: 'අයදුම්පත විවෘත කරන්න', en: 'Open Application', ta: 'விண்ணப்பத்தைத் திற' },
  },
  {
    id: 'social-welfare',
    keywords: /(disab|elder|welfare|social|samaja|abhaditha|wadihita|aid|adhara|සමාජ|ආබාධිත|වැඩිහිටි|ஆதரவு|சமூக|முதியோர்)/i,
    question: {
      si: 'ආබාධිත, වැඩිහිටි සහ සමාජ සේවා ආධාර',
      en: 'Disability, Elderly & Social Welfare Services',
      ta: 'மாற்றுத்திறனாளி, முதியோர் & சமூக சேவைகள்',
    },
    answer: {
      si: '• ආබාධිත, වැඩිහිටි සහ සමාජ සේවා ඉල්ලීම් 09. සමාජ සේවා අංශය (Social Services Branch) මගින් සිදු කෙරේ.\n• මහජන e-සේවා පෝටලයෙන් Login නොමැතිවම මාර්ගගතව අයදුම් කළ හැක.\n• හමුවීමක් අවශ්‍ය නම් "මාර්ගගත හමුවීම්" තුළින් 09. සමාජ සේවා අංශය තෝරා වේලාවක් වෙන් කරන්න.',
      en: '• Disability, elderly, and social welfare requests are handled by 09. Social Services Branch.\n• You can apply online without logging in via the Public e-Service Portal.\n• To meet an officer, book a slot under 09. Social Services in Online Appointments.',
      ta: '• மாற்றுத்திறனாளி, முதியோர் மற்றும் சமூக சேவைக் கோரிக்கைகள் 09. சமூக சேவைப் பிரிவினால் மேற்கொள்ளப்படும்.\n• உள்நுழையாமல் இணையவழி விண்ணப்பிக்கலாம்.\n• சந்திப்புக்கு 09. சமூக சேவைப் பிரிவைத் தேர்ந்தெடுத்து நேரத்தைப் பதிவு செய்யவும்.',
    },
    actionTab: 'apply',
    actionLabel: { si: 'සමාජ සේවා අයදුම්පත', en: 'Apply Online', ta: 'இணையவழி விண்ணப்பி' },
  },
  {
    id: 'certificates-lands-pension',
    keywords: /(cert|birth|marriage|death|land|idam|deed|pension|vishrama|watup|samurdhi|grama|sahathika|සහතික|ඉඩම්|විශ්‍රාම|සමෘද්ධි|ග්‍රාම|சான்றிதழ்|காணி|ஓய்வூதிய)/i,
    question: {
      si: 'සහතික, ඉඩම්, සමෘද්ධි සහ විශ්‍රාම වැටුප්',
      en: 'Certificates, Lands, Samurdhi & Pensions',
      ta: 'சான்றிதழ், காணி, சமுர்த்தி & ஓய்வூதியம்',
    },
    answer: {
      si: '• උප්පැන්න/විවාහ/මරණ සහතික: 04. රෙජිස්ට්‍රාර් අංශය\n• ඉඩම් සහ ඔප්පු කටයුතු: 06. ඉඩම් අංශය\n• සමෘද්ධි සේවා: 05. සමෘද්ධි අංශය\n• විශ්‍රාම වැටුප්: 10. විශ්‍රාම වැටුප් අංශය (මණ්ඩලීක නිලධාරි: ගණකාධිකාරී)\n• ග්‍රාම නිලධාරී සේවා: 08. ග්‍රාම නිලධාරී අංශය',
      en: '• Certificates: 04. Registrar Branch\n• Land & deed matters: 06. Lands Branch\n• Samurdhi services: 05. Samurdhi Branch\n• Pensions: 10. Pensions Branch (Staff Officer: Accountant)\n• Grama Niladhari services: 08. Grama Niladhari Branch',
      ta: '• சான்றிதழ்கள்: 04. பதிவாளர் பிரிவு\n• காணி விவகாரங்கள்: 06. காணிப் பிரிவு\n• சமுர்த்தி: 05. சமுர்த்திப் பிரிவு\n• ஓய்வூதியம்: 10. ஓய்வூதியப் பிரிவு (கணக்காளர்)\n• கிராம உத்தியோகத்தர்: 08. GN பிரிவு',
    },
    actionTab: 'apply',
    actionLabel: { si: 'සේවා අයදුම් කරන්න', en: 'Apply for a Service', ta: 'சேவைக்கு விண்ணப்பி' },
  },
  {
    id: 'appointment',
    keywords: /(appoint|book|time|slot|visit|hamuweem|wela|meeting|sms|whatsapp|හමුවී|වේලාව|වෙන්කර|சந்திப்பு|நேரம்)/i,
    question: {
      si: 'මාර්ගගත හමුවීමක් වෙන්කර ගන්නේ කෙසේද?',
      en: 'How to Book an Online Appointment',
      ta: 'சந்திப்பு நேரத்தைப் பதிவு செய்வது எப்படி?',
    },
    answer: {
      si: '• "මාර්ගගත හමුවීම්" tab එකට ගොස් ප්‍රධාන අංශ 10න් අදාළ අංශය (විශ්‍රාම වැටුප් / සමාජ සේවා / පාලන ඇතුළුව) වෙන වෙනම තෝරා දිනය සහ වේලාව වෙන් කරන්න.\n• හමුවීම අනුමත (Approve), අවලංගු (Cancel) හෝ වේලාව වෙනස් වූ විට ඔබේ දුරකථනයට SMS / WhatsApp හෝ ඇමතුමක් මගින් දැනුම් දෙනු ඇත.',
      en: '• Open "Online Appointments", choose any of the 10 branches individually (including Pensions, Social Services & Administration), and pick a date & time slot.\n• Updates for approval, cancellation, or rescheduling are sent via SMS / WhatsApp / Phone to your number.',
      ta: '• "சந்திப்புகள்" பிரிவில் 10 பிரிவுகளில் தேவையானதைத் தனித்தனியாகத் தேர்ந்தெடுத்து நேரத்தைப் பதிவு செய்யவும்.\n• அனுமதி, ரத்து அல்லது நேர மாற்றம் குறித்து SMS / WhatsApp மூலம் அறிவிக்கப்படும்.',
    },
    actionTab: 'appointment',
    actionLabel: { si: 'වේලාවක් වෙන්කරන්න', en: 'Book Appointment', ta: 'நேரம் பதிவு செய்' },
  },
  {
    id: 'track-qr',
    keywords: /(track|status|qr|ref|code|check|thathwa|pariksha|තත්ත්ව|පරීක්ෂ|யோமு|நிலை|சரிபார்)/i,
    question: {
      si: 'අයදුම්පතක තත්ත්වය / QR පරීක්ෂා කිරීම',
      en: 'Track Application Status / Verify QR',
      ta: 'விண்ணப்ப நிலை / QR சரிபார்ப்பு',
    },
    answer: {
      si: '• අයදුම් කිරීමෙන් පසු ලැබුණු යොමු අංකය (උදා: MDS-...) "තත්ත්වය / QR පරීක්ෂාව" කොටසේ ඇතුළත් කර එහි වත්මන් ප්‍රගතිය බලාගත හැක.\n• කාර්යාලයෙන් නිකුත් කරන QR කේතවල සත්‍යතාවද එතැනින් පරීක්ෂා කළ හැක.',
      en: '• Enter your Reference Code (e.g. MDS-...) in "Track Status / QR Verify" to check real-time progress.\n• You can also verify official QR reference codes issued by the office there.',
      ta: '• விண்ணப்பித்த பின் கிடைத்த Reference Code (உதா: MDS-...) எண்ணை உள்ளிட்டு நிலையைப் பார்க்கலாம்.\n• QR குறியீட்டின் உண்மைத்தன்மையையும் சரிபார்க்கலாம்.',
    },
    actionTab: 'track',
    actionLabel: { si: 'තත්ත්වය පරීක්ෂා කරන්න', en: 'Track Status', ta: 'நிலையைப் பார்' },
  },
  {
    id: 'govpay',
    keywords: /(govpay|pay|fee|money|bill|payment|lankaqr|geweem|gewim|ගෙවීම්|ගාස්තු|கட்டணம்)/i,
    question: {
      si: 'GovPay මාර්ගගත ගෙවීම් සිදු කරන ආකාරය',
      en: 'How to Pay Online via GovPay',
      ta: 'GovPay வழியாகக் கட்டணம் செலுத்துவது எப்படி?',
    },
    answer: {
      si: '• රජයේ නිල ඩිජිටල් ගෙවීම් ද්වාරය (https://govpay.lk) හරහා ආරක්ෂිතව ගාස්තු ගෙවිය හැක.\n• ගෙවීම සිදු කළ පසු ලැබෙන ගනුදෙනු / රිසිට්පත් අංකය සුරැකිව තබා අදාළ අයදුම්පත සමඟ ඉදිරිපත් කරන්න.\n• කාර්යාලීය GovPay QR කේතය ඉදිරියේදී මෙහි එක් කරනු ලැබේ.',
      en: '• Pay government fees securely through the official GovPay portal (https://govpay.lk).\n• Keep your transaction / receipt reference number to present with your application.\n• Our office GovPay QR code will be added here soon.',
      ta: '• அதிகாரப்பூர்வ GovPay (https://govpay.lk) மூலம் பாதுகாப்பாகக் கட்டணம் செலுத்தலாம்.\n• கட்டண ரசீது எண்ணைப் பாதுகாத்து விண்ணப்பத்துடன் வழங்கவும்.\n• அலுவலக GovPay QR குறியீடு விரைவில் சேர்க்கப்படும்.',
    },
    actionUrl: 'https://govpay.lk',
    actionLabel: { si: 'GovPay විවෘත කරන්න', en: 'Open govpay.lk', ta: 'govpay.lk திற' },
  },
  {
    id: 'iau',
    keywords: /(iau|brib|corrupt|complaint|allasa|dushana|1954|ciaboc|internal|abhyanthara|paminili|අල්ලස්|දූෂණ|පැමිණිලි|අභ්‍යන්තර|இலஞ்சம்|ஊழல்|புகார்)/i,
    question: {
      si: 'අභ්‍යන්තර කටයුතු ඒකකය (IAU / රහස්‍ය පැමිණිලි)',
      en: 'Internal Affairs Unit (IAU / Complaints)',
      ta: 'உள் விவகார அலகு (IAU / புகார்கள்)',
    },
    answer: {
      si: '• අල්ලස්, දූෂණ හෝ වෙනත් අක්‍රමිකතා පිළිබඳව රහසිගතව දැනුම් දීමට IAU වෙත පිවිසෙන්න.\n• දුරකථන / WhatsApp: 0703734663\n• Email: iau.divsmatara@gmail.com\n• CIABOC Hotline: 1954\n• ලිපිනය: Kotuwa, Matara\n• IAU tab එකෙන් කෙලින්ම Call, WhatsApp, Email, QR Scan හෝ මාර්ගගත පෝරමය භාවිතා කළ හැක.',
      en: '• Report bribery, corruption, or misconduct confidentially to our Internal Affairs Unit (IAU).\n• Phone / WhatsApp: 0703734663\n• Email: iau.divsmatara@gmail.com\n• CIABOC Hotline: 1954\n• Location: Kotuwa, Matara\n• Open the IAU tab for 1-click Call, WhatsApp, Email, scannable QR, and the online form.',
      ta: '• இலஞ்சம், ஊழல் அல்லது முறைகேடுகளை ரகசியமாகப் புகாரளிக்கலாம்.\n• தொலைபேசி / WhatsApp: 0703734663\n• மின்னஞ்சல்: iau.divsmatara@gmail.com\n• CIABOC Hotline: 1954\n• முகவரி: Kotuwa, Matara',
    },
    actionTab: 'iau',
    actionLabel: { si: 'IAU පිටුව විවෘත කරන්න', en: 'Open IAU Unit', ta: 'IAU திற' },
  },
  {
    id: 'hall-reservation',
    keywords: /(hall|auditorium|venue|shala|shrawanagara|ශාලා|ශ්‍රවණාගාර|රැස්වීම්|மண்டபம்|கேட்போர்)/i,
    question: {
      si: 'ශාලා වෙන්කිරීම (Auditoriums & GovPay)',
      en: 'Hall Reservation (Auditoriums & GovPay)',
      ta: 'மண்டப முன்பதிவு & GovPay',
    },
    answer: {
      si: '• දිස්ත්‍රික් සහ ප්‍රාදේශීය ලේකම් කාර්යාල ශ්‍රවණාගාර හා රැස්වීම් ශාලාවල Live Calendar දින පරීක්ෂා කර අන්තර්ජාලයෙන් වෙන් කළ හැක.\n• අනුමැතිය ලැබුණු පසු ඔබගේ HB-... යොමු අංකයෙන් GovPay (govpay.lk) හෝ බැංකු තැන්පතු රිසිට්පත ඉදිරිපත් කර වෙන්කිරීම තහවුරු කරගන්න.',
      en: '• Check real-time availability calendars across District & Divisional Secretariat halls and submit reservation requests online.\n• Once approved, use your HB-... Reference Code to pay via GovPay (govpay.lk) or Bank Deposit Slip.',
      ta: '• மாவட்ட/பிரதேச செயலக மண்டபங்களின் நேரடி நாட்காட்டியைப் பார்த்து இணையத்தில் முன்பதிவு செய்யலாம்.\n• ஒப்புதலுக்குப் பின் HB-... எண்ணுடன் GovPay அல்லது வங்கி ரசீது மூலம் செலுத்தவும்.',
    },
    actionTab: 'hall_reservation',
    actionLabel: { si: 'ශාලා වෙන්කිරීම විවෘත කරන්න', en: 'Open Hall Reservation', ta: 'மண்டப முன்பதிவு திற' },
  },
];

const UI_TEXT = {
  staff: {
    si: {
      openLabel: 'උදව් සහයකයා',
      fabLabel: 'උදව් සහාය',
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
      guideBadge: 'ක්ෂණික මාර්ගෝපදේශය (නොමිලේ)',
      aiBadge: 'AI සහාය',
      privacyNote: 'මුරපද, NIC හෝ රහසිගත දත්ත මෙහි ඇතුළත් නොකරන්න.',
      fallbackNote:
        'කරුණාකර ඉහත ක්ෂණික මාර්ගෝපදේශ බොත්තම් භාවිතා කරන්න, නැතහොත් System Admin අමතන්න. (නිතර අසන ප්‍රශ්න සඳහා API සීමාව වැය නොවේ.)',
    },
    en: {
      openLabel: 'Help Assistant',
      fabLabel: 'Staff Help',
      title: 'Help & Troubleshooting',
      subtitle: 'Quick guide and portal support',
      quickTitle: 'Quick Guide Topics (Instant · Free)',
      welcome:
        'Welcome! Pick a topic below or type a question about how to use the portal or troubleshoot an issue. (Do not share passwords or NIC numbers.)',
      placeholder: 'Ask a question about the portal...',
      send: 'Send',
      thinking: 'Thinking...',
      clear: 'Clear',
      close: 'Close',
      guideBadge: 'Instant Guide (Free)',
      aiBadge: 'AI Help',
      privacyNote: 'Do not enter passwords, NIC numbers, or confidential data.',
      fallbackNote:
        'Please use the quick topic buttons above or contact your System Admin. (Built-in guide answers use zero API quota.)',
    },
    ta: {
      openLabel: 'உதவி உதவியாளர்',
      fabLabel: 'உதவி',
      title: 'உதவி மற்றும் பிழை தீர்வு',
      subtitle: 'விரைவு வழிகாட்டி மற்றும் ஆதரவு',
      quickTitle: 'பொதுவான கேள்விகள் (இலவசம்)',
      welcome:
        'வணக்கம்! இந்தத் தளத்தின் பயன்பாடு அல்லது பிழைகள் குறித்து கீழே உள்ள பொத்தான்கள் மூலமாகவோ அல்லது தட்டச்சு செய்தோ கேட்கவும்.',
      placeholder: 'உங்கள் கேள்வியை இங்கே எழுதவும்...',
      send: 'அனுப்பு',
      thinking: 'பதில் தயாராகிறது...',
      clear: 'அழி',
      close: 'மூடு',
      guideBadge: 'விரைவு வழிகாட்டி',
      aiBadge: 'AI உதவி',
      privacyNote: 'கடவுச்சொற்கள் அல்லது NIC எண்களை உள்ளிட வேண்டாம்.',
      fallbackNote:
        'மேலே உள்ள விரைவு வழிகாட்டி பொத்தான்களைப் பயன்படுத்தவும் அல்லது System Admin ஐத் தொடர்பு கொள்ளவும்.',
    },
  },
  citizen: {
    si: {
      openLabel: 'මහජන සේවා සහායකයා',
      fabLabel: 'සේවා සහාය',
      title: 'මහජන සේවා සහායකයා',
      subtitle: 'අයදුම්පත් · හමුවීම් · GovPay · IAU මාර්ගෝපදේශ',
      quickTitle: 'ක්ෂණිකව විමසිය හැකි සේවා (නොමිලේ)',
      welcome:
        'ආයුබෝවන්! මාතර කඩවත්සතර ප්‍රාදේශීය ලේකම් කාර්යාලයේ මහජන e-සේවා, බලපත්‍ර, සමාජ සේවා, හමුවීම්, GovPay හෝ IAU පිළිබඳව මෙහි විමසන්න.',
      placeholder: 'ඔබට අවශ්‍ය සේවාව මෙහි ලියන්න...',
      send: 'යවන්න',
      thinking: 'පිළිතුර සකසමින් පවතී...',
      clear: 'මකන්න',
      close: 'වසන්න',
      guideBadge: 'ක්ෂණික මාර්ගෝපදේශය',
      aiBadge: 'AI සහාය',
      privacyNote: 'මුරපද, සම්පූර්ණ NIC හෝ බැංකු කාඩ් විස්තර මෙහි ඇතුළත් නොකරන්න.',
      fallbackNote:
        'සේවා සඳහා ඉහත බොත්තම් භාවිතා කරන්න, නැතහොත් දකුණු පස e-සේවා පෝටලයට පිවිසෙන්න. විමසීම් / IAU: 0703734663.',
    },
    en: {
      openLabel: 'Citizen Services Assistant',
      fabLabel: 'Service Help',
      title: 'Citizen Services Assistant',
      subtitle: 'Applications · Appointments · GovPay · IAU',
      quickTitle: 'Quick Service Help (Instant · Free)',
      welcome:
        'Welcome! Ask about public services at Matara Kadawathsathara DS — permits, business registration, social welfare, appointments, GovPay, or IAU complaints.',
      placeholder: 'Ask about a public service...',
      send: 'Send',
      thinking: 'Thinking...',
      clear: 'Clear',
      close: 'Close',
      guideBadge: 'Instant Guide',
      aiBadge: 'AI Help',
      privacyNote: 'Do not enter passwords, full NIC numbers, or bank card details.',
      fallbackNote:
        'Use the quick service buttons above or explore the Public e-Service Portal. IAU Hotline: 0703734663.',
    },
    ta: {
      openLabel: 'பொதுச் சேவை உதவியாளர்',
      fabLabel: 'சேவை உதவி',
      title: 'பொதுச் சேவை உதவியாளர்',
      subtitle: 'விண்ணப்பம் · சந்திப்பு · GovPay · IAU',
      quickTitle: 'விரைவு சேவை உதவி (இலவசம்)',
      welcome:
        'வணக்கம்! மாத்தறை கடவத் சதர பிரதேச செயலகத்தின் பொதுச் சேவைகள், அனுமதிப்பத்திரங்கள், சமூக சேவை, சந்திப்புகள், GovPay அல்லது IAU பற்றி இங்கே கேட்கவும்.',
      placeholder: 'உங்களுக்குத் தேவையான சேவையை எழுதவும்...',
      send: 'அனுப்பு',
      thinking: 'பதில் தயாராகிறது...',
      clear: 'அழி',
      close: 'மூடு',
      guideBadge: 'விரைவு வழிகாட்டி',
      aiBadge: 'AI உதவி',
      privacyNote: 'கடவுச்சொற்கள், NIC அல்லது வங்கி விவரங்களை உள்ளிட வேண்டாம்.',
      fallbackNote:
        'மேலே உள்ள சேவைப் பொத்தான்களைப் பயன்படுத்தவும் அல்லது IAU ஐத் தொடர்பு கொள்ளவும்: 0703734663.',
    },
  },
} as const;

export function HelpChatbotWidget({
  lang,
  mode,
  activeView,
  roleLabel,
  officeName,
  onOpenCitizenPortal,
}: HelpChatbotWidgetProps) {
  const effectiveMode: 'staff' | 'citizen' =
    mode === 'citizen' ||
    mode === 'staff'
      ? mode
      : activeView === 'login' ||
          activeView.startsWith('citizen') ||
          roleLabel === 'Citizen' ||
          roleLabel === 'Guest / Sign-In'
        ? 'citizen'
        : 'staff';

  const isCitizen = effectiveMode === 'citizen';
  const t = UI_TEXT[effectiveMode][lang] || UI_TEXT[effectiveMode].si;
  const faqs = isCitizen ? CITIZEN_FAQS : STAFF_FAQS;

  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const listEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setMessages([]);
  }, [effectiveMode]);

  useEffect(() => {
    if (isOpen) {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      const timer = window.setTimeout(() => inputRef.current?.focus(), 80);
      return () => window.clearTimeout(timer);
    }
  }, [isOpen, messages, sending]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  // Zero-quota instant matcher for common Sinhala / Singlish / English / Tamil queries
  const matchLocalFaq = (query: string): QuickFaqItem | null => {
    for (const item of faqs) {
      if (item.keywords.test(query)) return item;
    }
    return null;
  };

  const getTabIcon = (tab?: CitizenTab) => {
    if (tab === 'track') return <Search className="w-3.5 h-3.5 shrink-0" />;
    if (tab === 'appointment') return <CalendarCheck className="w-3.5 h-3.5 shrink-0" />;
    if (tab === 'iau') return <ShieldAlert className="w-3.5 h-3.5 shrink-0" />;
    return <FileText className="w-3.5 h-3.5 shrink-0" />;
  };

  const handleQuickFaq = (item: QuickFaqItem) => {
    const now = Date.now();
    setMessages((prev) => [
      ...prev,
      { id: `u-${now}`, role: 'user', text: item.question[lang] || item.question.si },
      {
        id: `a-${now + 1}`,
        role: 'assistant',
        text: item.answer[lang] || item.answer.si,
        source: 'guide',
        actionTab: item.actionTab,
        actionUrl: item.actionUrl,
        actionLabel: item.actionLabel?.[lang] || item.actionLabel?.si,
      },
    ]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || sending) return;

    const now = Date.now();
    setInput('');

    // First check built-in zero-quota knowledge base so free API tier is preserved
    const matched = matchLocalFaq(trimmed);
    if (matched) {
      setMessages((prev) => [
        ...prev,
        { id: `u-${now}`, role: 'user', text: trimmed },
        {
          id: `a-${now + 1}`,
          role: 'assistant',
          text: matched.answer[lang] || matched.answer.si,
          source: 'guide',
          actionTab: matched.actionTab,
          actionUrl: matched.actionUrl,
          actionLabel: matched.actionLabel?.[lang] || matched.actionLabel?.si,
        },
      ]);
      return;
    }

    const historySnapshot = messages
      .slice(-6)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, { id: `u-${now}`, role: 'user', text: trimmed }]);
    setSending(true);

    try {
      const res = await fetch('/api/ai/help-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          lang,
          mode: effectiveMode,
          activeView,
          roleLabel,
          officeName,
          history: historySnapshot,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { reply?: string; error?: string };
      if (!res.ok || !data.reply) {
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            text: data.error ? `${data.error}\n\n${t.fallbackNote}` : t.fallbackNote,
            source: 'guide',
          },
        ]);
        return;
      }
      setMessages((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, role: 'assistant', text: data.reply || '', source: 'ai' },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: t.fallbackNote,
          source: 'guide',
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-[90] no-print">
      {isOpen && (
        <div
          role="dialog"
          aria-label={t.title}
          className={`mb-3 w-[calc(100vw-2rem)] sm:w-[400px] max-h-[75vh] flex flex-col rounded-2xl border bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl shadow-2xl overflow-hidden ${
            isCitizen
              ? 'border-emerald-200/90 dark:border-emerald-500/35'
              : 'border-purple-200/80 dark:border-purple-500/35'
          }`}
        >
          {/* Header */}
          <div
            className={`px-4 py-3 text-white flex items-center justify-between gap-2 shrink-0 ${
              isCitizen
                ? 'bg-gradient-to-r from-emerald-700 via-teal-700 to-cyan-700'
                : 'bg-gradient-to-r from-purple-800 via-indigo-700 to-teal-700'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-full overflow-hidden border border-white/50 bg-cyan-400 shadow-sm shrink-0">
                <img
                  src={CHATBOT_AVATAR_URL}
                  alt={t.title}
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
                  onClick={() => setMessages([])}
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
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-slate-50/75 dark:bg-slate-950/60">
            <div className="p-3 rounded-xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-white/10 text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
              {t.welcome}
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <HelpCircle className="w-3 h-3" />
                <span>{t.quickTitle}</span>
              </p>
              <div className="grid grid-cols-1 gap-1.5">
                {faqs.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleQuickFaq(item)}
                    className={`text-left px-3 py-2 rounded-xl text-xs font-medium bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-white/10 text-slate-800 dark:text-slate-100 transition-colors cursor-pointer ${
                      isCitizen
                        ? 'hover:bg-emerald-50 dark:hover:bg-emerald-900/30 hover:border-emerald-300 dark:hover:border-emerald-500/40'
                        : 'hover:bg-purple-50 dark:hover:bg-purple-900/30 hover:border-purple-300 dark:hover:border-purple-500/40'
                    }`}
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
                  className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                    m.role === 'user'
                      ? isCitizen
                        ? 'bg-emerald-700 text-white rounded-br-sm'
                        : 'bg-purple-700 text-white rounded-br-sm'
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

                  {m.role === 'assistant' && m.actionTab && onOpenCitizenPortal && (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenCitizenPortal(m.actionTab!);
                        setIsOpen(false);
                      }}
                      className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700 transition-colors cursor-pointer"
                    >
                      {getTabIcon(m.actionTab)}
                      <span>{m.actionLabel}</span>
                    </button>
                  )}

                  {m.role === 'assistant' && m.actionUrl && (
                    <a
                      href={m.actionUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700 transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      <span>{m.actionLabel}</span>
                    </a>
                  )}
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
                className={`flex-1 min-w-0 px-3 py-2 rounded-xl text-xs bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                  isCitizen ? 'focus:ring-emerald-500/50' : 'focus:ring-purple-500/50'
                }`}
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                aria-label={t.send}
                className={`p-2 rounded-xl disabled:opacity-50 text-white transition-colors shrink-0 cursor-pointer ${
                  isCitizen
                    ? 'bg-emerald-700 hover:bg-emerald-800'
                    : 'bg-purple-700 hover:bg-purple-800'
                }`}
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
          aria-label={t.openLabel}
          className="group flex flex-col items-center gap-1 cursor-pointer focus:outline-none"
        >
          <span
            className={`relative w-14 h-14 sm:w-16 sm:h-16 rounded-full overflow-hidden border-2 border-white shadow-xl flex items-center justify-center transition-transform duration-150 group-hover:scale-105 ${
              isCitizen
                ? 'dark:border-emerald-300/80 ring-2 ring-emerald-400/70 bg-emerald-500 group-focus-visible:ring-4 group-focus-visible:ring-emerald-500/60'
                : 'dark:border-cyan-300/80 ring-2 ring-cyan-400/60 bg-cyan-400 group-focus-visible:ring-4 group-focus-visible:ring-purple-500/60'
            }`}
          >
            <img
              src={CHATBOT_AVATAR_URL}
              alt={t.openLabel}
              className="w-full h-full object-cover"
            />
            {isOpen && (
              <span className="absolute inset-0 bg-slate-950/60 flex items-center justify-center">
                <X className="w-6 h-6 text-white" />
              </span>
            )}
          </span>
          <span
            className={`px-2.5 py-0.5 rounded-full text-white text-[11px] font-bold leading-tight shadow-md border border-white/20 whitespace-nowrap ${
              isCitizen ? 'bg-emerald-900/95' : 'bg-slate-900/90 dark:bg-white/95 dark:text-slate-900'
            }`}
          >
            {t.fabLabel}
          </span>
        </button>
      </div>
    </div>
  );
}
