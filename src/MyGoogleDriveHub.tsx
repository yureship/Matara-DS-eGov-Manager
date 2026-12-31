import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Loader2,
  RefreshCw,
  Star,
  Trash2,
  Upload,
  X,
  AlertTriangle,
} from 'lucide-react';
import type { AppLanguage } from '../types';
import { auth, connectGoogleDriveWithPopup, getGoogleDriveToken } from '../services/firebase';
import {
  deleteDriveFileById,
  DriveAuthExpiredError,
  extractDriveFolderId,
  getUserSavedDriveDoc,
  listUserSavedDriveDocs,
  loadUserDriveConfig,
  normalizeDriveFolderUrl,
  removeUserSavedDriveDocRecord,
  saveOrReplaceUserDriveDoc,
  saveUserDriveConfig,
  verifyDriveFolderAccess,
  type DriveFolderCategory,
  type LinkedDriveFolder,
  type UserDriveSavedDoc,
} from '../services/userDriveService';

interface MyGoogleDriveHubProps {
  lang: AppLanguage;
}

const CATEGORY_OPTIONS: Array<{ id: DriveFolderCategory; si: string; en: string; ta: string }> = [
  { id: 'reports', si: 'වාර්තා (Reports)', en: 'Reports', ta: 'அறிக்கைகள்' },
  { id: 'letters', si: 'ලිපි (Letters)', en: 'Letters', ta: 'கடிதங்கள்' },
  { id: 'plans', si: 'සැලසුම් (Plans)', en: 'Plans', ta: 'திட்டங்கள்' },
  { id: 'files', si: 'ලිපිගොනු (Files)', en: 'Files', ta: 'கோப்புகள்' },
  { id: 'general', si: 'පොදු (General)', en: 'General', ta: 'பொது' },
];

function tr(lang: AppLanguage, si: string, en: string, ta: string): string {
  if (lang === 'en') return en;
  if (lang === 'ta') return ta;
  return si;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const MyGoogleDriveHub: React.FC<MyGoogleDriveHubProps> = ({ lang }) => {
  const uid = auth.currentUser?.uid || '';
  const userEmail = auth.currentUser?.email || '';

  const [hasToken, setHasToken] = useState(Boolean(getGoogleDriveToken()));
  const [folders, setFolders] = useState<LinkedDriveFolder[]>([]);
  const [savedDocs, setSavedDocs] = useState<UserDriveSavedDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState(false);

  const [folderUrlInput, setFolderUrlInput] = useState('');
  const [folderNameInput, setFolderNameInput] = useState('');
  const [folderCatInput, setFolderCatInput] = useState<DriveFolderCategory>('reports');
  const [addingFolder, setAddingFolder] = useState(false);

  const [uploadFolderId, setUploadFolderId] = useState('');
  const [uploadCat, setUploadCat] = useState<DriveFolderCategory>('files');
  const [uploading, setUploading] = useState(false);
  const [pendingUploadFile, setPendingUploadFile] = useState<{
    file: File;
    logicalKey: string;
    existing: UserDriveSavedDoc | null;
  } | null>(null);

  const [confirmUnlinkFolder, setConfirmUnlinkFolder] = useState<LinkedDriveFolder | null>(null);
  const [confirmDeleteDoc, setConfirmDeleteDoc] = useState<UserDriveSavedDoc | null>(null);
  const [deletingDoc, setDeletingDoc] = useState(false);

  const [docSearch, setDocSearch] = useState('');
  const [docFilterCat, setDocFilterCat] = useState<string>('all');
  const [notice, setNotice] = useState<{ type: 'ok' | 'err' | 'info'; text: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const showNotice = useCallback((type: 'ok' | 'err' | 'info', text: string) => {
    setNotice({ type, text });
    window.setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 6000);
  }, []);

  const loadAll = useCallback(async () => {
    if (!uid) return;
    setLoading(true);
    setHasToken(Boolean(getGoogleDriveToken()));
    try {
      const [cfg, docs] = await Promise.all([
        loadUserDriveConfig(uid),
        listUserSavedDriveDocs(uid),
      ]);
      setFolders(cfg.folders);
      setSavedDocs(docs);
      setUploadFolderId((prev) => {
        if (prev && cfg.folders.some((f) => f.id === prev)) return prev;
        return cfg.folders.find((f) => f.isDefault)?.id || cfg.folders[0]?.id || '';
      });
    } catch (e) {
      showNotice('err', e instanceof Error ? e.message : 'Failed to load Drive configuration.');
    } finally {
      setLoading(false);
    }
  }, [uid, showNotice]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleConnect = async () => {
    setConnecting(true);
    try {
      await connectGoogleDriveWithPopup(userEmail);
      setHasToken(true);
      showNotice('ok', tr(lang, 'ඔබගේ Google Drive ගිණුම සාර්ථකව සම්බන්ධ විය.', 'Google Drive connected.', 'Google Drive இணைக்கப்பட்டது.'));
    } catch (e) {
      showNotice('err', e instanceof Error ? e.message : 'Google Drive connection failed.');
    } finally {
      setConnecting(false);
    }
  };

  const handleAddFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid) return;
    const folderId = extractDriveFolderId(folderUrlInput);
    if (!folderId) {
      showNotice(
        'info',
        tr(
          lang,
          'වලංගු Google Drive folder link එකක් (උදා: https://drive.google.com/drive/folders/...) ඇතුළත් කරන්න.',
          'Please paste a valid Google Drive folder URL or ID.',
          'சரியான கோப்புறை இணைப்பை உள்ளிடவும்.'
        )
      );
      return;
    }

    setAddingFolder(true);
    try {
      let token = getGoogleDriveToken();
      if (!token) {
        token = await connectGoogleDriveWithPopup(userEmail);
        setHasToken(true);
      }
      const verified = await verifyDriveFolderAccess(folderId, token);
      const isFirst = folders.length === 0;
      const newEntry: LinkedDriveFolder = {
        id: verified.id,
        name: folderNameInput.trim() || verified.name || 'Linked Folder',
        url: normalizeDriveFolderUrl(verified.id),
        category: folderCatInput,
        isDefault: isFirst,
        addedAt: new Date().toISOString(),
      };
      const next = [...folders.filter((f) => f.id !== verified.id), newEntry];
      await saveUserDriveConfig(uid, next);
      setFolders(next);
      setUploadFolderId(verified.id);
      setFolderUrlInput('');
      setFolderNameInput('');
      showNotice(
        'ok',
        tr(
          lang,
          `"${newEntry.name}" ෆෝල්ඩරය ඔබගේ ගිණුමට සාර්ථකව Link කරන ලදී.`,
          `Linked folder "${newEntry.name}".`,
          `"${newEntry.name}" இணைக்கப்பட்டது.`
        )
      );
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) setHasToken(false);
      showNotice('err', err instanceof Error ? err.message : 'Could not verify Drive folder.');
    } finally {
      setAddingFolder(false);
    }
  };

  const handleSetDefaultFolder = async (folderId: string) => {
    const next = folders.map((f) => ({ ...f, isDefault: f.id === folderId }));
    await saveUserDriveConfig(uid, next);
    setFolders(next);
    showNotice('ok', tr(lang, 'පෙරනිමි (Default) ෆෝල්ඩරය යාවත්කාලීන කරන ලදී.', 'Updated default folder.', 'இயல்புநிலை கோப்புறை புதுப்பிக்கப்பட்டது.'));
  };

  const handleUnlinkConfirmed = async () => {
    if (!confirmUnlinkFolder) return;
    const remaining = folders.filter((f) => f.id !== confirmUnlinkFolder.id);
    if (remaining.length > 0 && !remaining.some((f) => f.isDefault)) {
      remaining[0] = { ...remaining[0], isDefault: true };
    }
    await saveUserDriveConfig(uid, remaining);
    setFolders(remaining);
    setConfirmUnlinkFolder(null);
    showNotice('ok', tr(lang, 'ෆෝල්ඩර සබැඳිය ඉවත් කරන ලදී (Drive හි ගොනු මැකෙන්නේ නැත).', 'Folder unlinked (files in Drive are untouched).', 'இணைப்பு நீக்கப்பட்டது.'));
  };

  const handlePickFileForUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !uid) return;
    if (!uploadFolderId) {
      showNotice('info', tr(lang, 'කරුණාකර පළමුව Drive folder එකක් link කර තෝරන්න.', 'Please link and select a folder first.', 'முதலில் கோப்புறையைத் தேர்ந்தெடுக்கவும்.'));
      return;
    }
    const logicalKey = `manual_${file.name.toLowerCase().replace(/[^a-z0-9_-]+/g, '_')}`;
    const existing = await getUserSavedDriveDoc(uid, logicalKey);
    if (existing) {
      setPendingUploadFile({ file, logicalKey, existing });
    } else {
      await executeManualUpload(file, logicalKey, null);
    }
  };

  const executeManualUpload = async (
    file: File,
    logicalKey: string,
    existing: UserDriveSavedDoc | null
  ) => {
    const folder = folders.find((f) => f.id === uploadFolderId);
    if (!folder) return;
    setUploading(true);
    try {
      let token = getGoogleDriveToken();
      if (!token) {
        token = await connectGoogleDriveWithPopup(userEmail);
        setHasToken(true);
      }
      const res = await saveOrReplaceUserDriveDoc({
        uid,
        logicalKey,
        title: file.name,
        category: uploadCat,
        folder,
        blob: file,
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        existingDoc: existing,
        token,
      });
      await loadAll();
      showNotice(
        'ok',
        res.previousDeleted
          ? tr(lang, `"${file.name}" නව පිටපත සුරැකි අතර පැරණි පිටපත මකා දමන ලදී.`, `Replaced "${file.name}" and removed the old copy.`, 'புதிய நகல் சேமிக்கப்பட்டது.')
          : tr(lang, `"${file.name}" ඔබගේ Drive ෆෝල්ඩරයට උඩුගත විය.`, `Uploaded "${file.name}" to your Drive folder.`, 'பதிவேற்றப்பட்டது.')
      );
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) setHasToken(false);
      showNotice('err', err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
      setPendingUploadFile(null);
    }
  };

  const handleConfirmDeleteSavedDoc = async () => {
    if (!confirmDeleteDoc || !uid) return;
    setDeletingDoc(true);
    try {
      let token = getGoogleDriveToken();
      if (!token) {
        token = await connectGoogleDriveWithPopup(userEmail);
        setHasToken(true);
      }
      await deleteDriveFileById(confirmDeleteDoc.driveFileId, token);
      await removeUserSavedDriveDocRecord(uid, confirmDeleteDoc.id);
      setSavedDocs((prev) => prev.filter((d) => d.id !== confirmDeleteDoc.id));
      setConfirmDeleteDoc(null);
      showNotice('ok', tr(lang, 'ගොනුව Google Drive වෙතින් මකා දමන ලදී.', 'Deleted file from Google Drive.', 'கோப்பு நீக்கப்பட்டது.'));
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) setHasToken(false);
      showNotice('err', err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setDeletingDoc(false);
    }
  };

  const filteredDocs = useMemo(() => {
    const q = docSearch.trim().toLowerCase();
    return savedDocs.filter((d) => {
      if (docFilterCat !== 'all' && d.category !== docFilterCat) return false;
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        d.fileName.toLowerCase().includes(q) ||
        d.folderName.toLowerCase().includes(q)
      );
    });
  }, [savedDocs, docSearch, docFilterCat]);

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <HardDrive className="w-5 h-5 text-emerald-600" />
            {tr(lang, 'මගේ Google Drive ගබඩාව (My Google Drive)', 'My Personal Google Drive', 'எனது Google Drive சேமிப்பகம்')}
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            {tr(
              lang,
              'ඔබගේ Google Drive හි කලින් සෑදූ ෆෝල්ඩර Link කර, සියලුම වාර්තා, ලිපි, සැලසුම් හා ගොනු ඒවා තුළ සුරකින්න. එකම ගොනුව නැවත සුරැකීමේදී පැරණි පිටපත ස්වයංක්‍රීයව මකා දමා නව පිටපත සුරැකේ.',
              'Link folders from your own Google Drive to store reports, letters, plans, and files. Re-saving the same document automatically deletes the previous copy and saves the new version.',
              'உங்கள் Google Drive கோப்புறைகளை இணைத்து அறிக்கைகள் மற்றும் கடிதங்களைச் சேமிக்கவும்.'
            )}
          </p>
        </div>

        <button
          type="button"
          disabled={connecting}
          onClick={() => void handleConnect()}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold shrink-0 transition ${
            hasToken
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-300 hover:bg-emerald-100'
              : 'bg-blue-600 text-white hover:bg-blue-700'
          }`}
        >
          {connecting ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : hasToken ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          ) : (
            <RefreshCw className="w-4 h-4" />
          )}
          {hasToken
            ? tr(lang, 'Google Drive සම්බන්ධයි (නැවත සම්බන්ධ)', 'Drive Connected (Reconnect)', 'இணைக்கப்பட்டுள்ளது')
            : tr(lang, 'Connect Google Drive', 'Connect Google Drive', 'Google Drive இணை')}
        </button>
      </div>

      {notice && (
        <div
          className={`px-4 py-2.5 rounded-lg border text-xs font-medium flex items-center justify-between gap-2 ${
            notice.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : notice.type === 'err'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-blue-50 border-blue-200 text-blue-800'
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Link New Folder Form */}
        <form
          onSubmit={handleAddFolder}
          className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3"
        >
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <FolderPlus className="w-4 h-4 text-emerald-600" />
            {tr(lang, 'Google Drive Folder එකක් Link කරන්න', 'Link a Pre-Created Drive Folder', 'கோப்புறையை இணைக்கவும்')}
          </h3>

          <div className="space-y-2.5 text-xs">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                {tr(lang, 'Google Drive Folder Link / URL *', 'Google Drive Folder Link / URL *', 'கோப்புறை இணைப்பு *')}
              </label>
              <input
                type="text"
                required
                value={folderUrlInput}
                onChange={(e) => setFolderUrlInput(e.target.value)}
                placeholder="https://drive.google.com/drive/folders/1abc123..."
                className="w-full border border-slate-300 rounded-lg px-3 py-2"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  {tr(lang, 'හඳුනාගැනීමේ නම (විකල්ප)', 'Custom Label (Optional)', 'பெயர் (விருப்பம்)')}
                </label>
                <input
                  type="text"
                  value={folderNameInput}
                  onChange={(e) => setFolderNameInput(e.target.value)}
                  placeholder={tr(lang, 'උදා: 2027 වාර්තා', 'e.g. 2027 Reports', 'உம்: அறிக்கைகள்')}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  {tr(lang, 'ලේඛන වර්ගය (Category)', 'Category', 'வகை')}
                </label>
                <select
                  value={folderCatInput}
                  onChange={(e) => setFolderCatInput(e.target.value as DriveFolderCategory)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white"
                >
                  {CATEGORY_OPTIONS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {tr(lang, c.si, c.en, c.ta)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={addingFolder}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-700 disabled:opacity-50"
            >
              {addingFolder ? <Loader2 className="w-4 h-4 animate-spin" /> : <FolderPlus className="w-4 h-4" />}
              {tr(lang, 'Folder එක තහවුරු කර Link කරන්න', 'Verify & Link Folder', 'சரிபார்த்து இணை')}
            </button>
          </div>
        </form>

        {/* Quick Local File Upload */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Upload className="w-4 h-4 text-indigo-600" />
            {tr(lang, 'පරිගණකයේ ගොනුවක් Drive වෙත උඩුගත කරන්න', 'Upload Any File to a Linked Folder', 'கோப்பைப் பதிவேற்று')}
          </h3>

          <div className="space-y-2.5 text-xs">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                {tr(lang, 'සුරැකිය යුතු ෆෝල්ඩරය', 'Destination Folder', 'கோப்புறை')}
              </label>
              <select
                value={uploadFolderId}
                onChange={(e) => setUploadFolderId(e.target.value)}
                disabled={folders.length === 0}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white disabled:bg-slate-100"
              >
                {folders.length === 0 ? (
                  <option value="">{tr(lang, 'පළමුව folder එකක් link කරන්න', 'Link a folder first', 'முதலில் இணைக்கவும்')}</option>
                ) : (
                  folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.category})
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                {tr(lang, 'වර්ගය', 'Category', 'வகை')}
              </label>
              <select
                value={uploadCat}
                onChange={(e) => setUploadCat(e.target.value as DriveFolderCategory)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white"
              >
                {CATEGORY_OPTIONS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {tr(lang, c.si, c.en, c.ta)}
                  </option>
                ))}
              </select>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              onChange={(e) => void handlePickFileForUpload(e)}
            />
            <button
              type="button"
              disabled={uploading || folders.length === 0}
              onClick={() => fileInputRef.current?.click()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-700 disabled:opacity-50"
            >
              {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
              {tr(lang, 'ගොනුව තෝරා Store කරන්න', 'Choose File & Store in Drive', 'கோப்பைத் தேர்ந்தெடுத்து சேமி')}
            </button>
          </div>
        </div>
      </div>

      {/* Linked Folders List */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <FolderOpen className="w-4 h-4 text-emerald-600" />
          {tr(lang, `Link කළ Google Drive ෆෝල්ඩර (${folders.length})`, `Your Linked Folders (${folders.length})`, `இணைத்த கோப்புறைகள் (${folders.length})`)}
        </h3>

        {loading ? (
          <div className="py-6 text-center text-xs text-slate-500">{tr(lang, 'පූරණය වෙමින්...', 'Loading...', 'ஏற்றுகிறது...')}</div>
        ) : folders.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-500 border border-dashed border-slate-300 rounded-lg">
            {tr(
              lang,
              'තවමත් කිසිදු Google Drive ෆෝල්ඩරයක් link කර නොමැත. ඉහත ආකෘතියෙන් ඔබගේ folder link එකක් එක් කරන්න.',
              'No Google Drive folders linked yet. Paste a folder link above to get started.',
              'இதுவரை எந்தக் கோப்புறையும் இணைக்கப்படவில்லை.'
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {folders.map((f) => (
              <div
                key={f.id}
                className={`border rounded-lg p-3 space-y-2 ${
                  f.isDefault ? 'border-emerald-300 bg-emerald-50/40' : 'border-slate-200 bg-slate-50/50'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 truncate flex items-center gap-1.5">
                      <FolderOpen className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      {f.name}
                    </div>
                    <div className="text-[11px] text-slate-500 capitalize mt-0.5">{f.category}</div>
                  </div>
                  {f.isDefault && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-semibold">
                      <Star className="w-3 h-3" /> Default
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-200/70">
                  <a
                    href={f.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] border border-slate-300 bg-white hover:bg-slate-100 text-slate-700"
                  >
                    <ExternalLink className="w-3 h-3" />
                    {tr(lang, 'විවෘත', 'Open', 'திற')}
                  </a>
                  {!f.isDefault && (
                    <button
                      type="button"
                      onClick={() => void handleSetDefaultFolder(f.id)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] border border-emerald-300 bg-white hover:bg-emerald-50 text-emerald-700"
                    >
                      <Star className="w-3 h-3" />
                      {tr(lang, 'Default', 'Set Default', 'இயல்பு')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setConfirmUnlinkFolder(f)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] border border-rose-200 bg-white hover:bg-rose-50 text-rose-600 ml-auto"
                  >
                    <Trash2 className="w-3 h-3" />
                    {tr(lang, 'ඉවත් කරන්න', 'Unlink', 'நீக்கு')}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Saved Documents Registry */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900">
            {tr(lang, `ඔබ සුරැකි ගොනු, වාර්තා හා ලිපි (${filteredDocs.length})`, `Saved Documents (${filteredDocs.length})`, `சேமித்த ஆவணங்கள் (${filteredDocs.length})`)}
          </h3>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={docSearch}
              onChange={(e) => setDocSearch(e.target.value)}
              placeholder={tr(lang, 'ගොනුව හෝ ෆෝල්ඩරය සොයන්න...', 'Search file or folder...', 'தேடுக...')}
              className="text-xs border border-slate-300 rounded-lg px-2.5 py-1.5"
            />
            <select
              value={docFilterCat}
              onChange={(e) => setDocFilterCat(e.target.value)}
              className="text-xs border border-slate-300 rounded-lg px-2 py-1.5 bg-white"
            >
              <option value="all">{tr(lang, 'සියලු වර්ග', 'All', 'அனைத்தும்')}</option>
              {CATEGORY_OPTIONS.map((c) => (
                <option key={c.id} value={c.id}>
                  {tr(lang, c.si, c.en, c.ta)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-100 text-slate-700">
                <th className="px-3 py-2 text-left border-b border-slate-200">{tr(lang, 'ලේඛනය / ගොනුව', 'Document / File', 'ஆவணம்')}</th>
                <th className="px-3 py-2 text-left border-b border-slate-200">{tr(lang, 'ෆෝල්ඩරය', 'Folder', 'கோப்புறை')}</th>
                <th className="px-3 py-2 text-center border-b border-slate-200 w-16">{tr(lang, 'අනුවාදය', 'Ver.', 'பதி.')}</th>
                <th className="px-3 py-2 text-center border-b border-slate-200 w-24">{tr(lang, 'ප්‍රමාණය', 'Size', 'அளவு')}</th>
                <th className="px-3 py-2 text-center border-b border-slate-200 w-28">{tr(lang, 'දිනය', 'Saved', 'தேதி')}</th>
                <th className="px-3 py-2 text-right border-b border-slate-200 w-40">{tr(lang, 'ක්‍රියාමාර්ග', 'Actions', 'செயல்கள்')}</th>
              </tr>
            </thead>
            <tbody>
              {filteredDocs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    {tr(lang, 'තවමත් කිසිදු ගොනුවක් Google Drive වෙත සුරැක නොමැත.', 'No documents saved to Google Drive yet.', 'ஆவணங்கள் இல்லை.')}
                  </td>
                </tr>
              ) : (
                filteredDocs.map((d) => (
                  <tr key={d.id} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="px-3 py-2">
                      <div className="font-semibold text-slate-900">{d.title}</div>
                      <div className="text-[11px] text-slate-500">{d.fileName}</div>
                    </td>
                    <td className="px-3 py-2 text-slate-700">
                      <div className="font-medium">{d.folderName}</div>
                      <div className="text-[10px] text-slate-500 capitalize">{d.category}</div>
                    </td>
                    <td className="px-3 py-2 text-center font-semibold text-indigo-700">v{d.version}</td>
                    <td className="px-3 py-2 text-center text-slate-600">{formatBytes(d.fileSizeBytes)}</td>
                    <td className="px-3 py-2 text-center text-slate-600">{d.savedAtIso.slice(0, 10)}</td>
                    <td className="px-3 py-2 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <a
                          href={d.driveWebViewLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                        >
                          <ExternalLink className="w-3 h-3" />
                          {tr(lang, 'විවෘත', 'Open', 'திற')}
                        </a>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteDoc(d)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Confirm Overwrite on Manual File Upload */}
      {pendingUploadFile && (
        <div className="fixed inset-0 z-[130] bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-5 shadow-2xl space-y-3 text-xs">
            <div className="flex items-start gap-2.5 text-amber-900">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
              <div>
                <h4 className="font-bold text-sm">
                  {tr(lang, 'පැරණි පිටපත මකා නව පිටපත සුරකින්නද?', 'Replace existing file in Google Drive?', 'பழைய கோப்பை மாற்றவா?')}
                </h4>
                <p className="mt-1 text-slate-700">
                  {pendingUploadFile.file.name} (v{pendingUploadFile.existing?.version || 1}) —{' '}
                  {tr(
                    lang,
                    'පැරණි පිටපත Google Drive වෙතින් ස්වයංක්‍රීයව මකා දමා මෙම නව ගොනුව සුරකිනු ඇත.',
                    'The original copy will be automatically deleted from Google Drive and replaced with this new upload.',
                    'பழைய நகல் தானாகவே நீக்கப்படும்.'
                  )}
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPendingUploadFile(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700"
              >
                {tr(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து')}
              </button>
              <button
                type="button"
                disabled={uploading}
                onClick={() =>
                  void executeManualUpload(
                    pendingUploadFile.file,
                    pendingUploadFile.logicalKey,
                    pendingUploadFile.existing
                  )
                }
                className="px-4 py-1.5 rounded-lg bg-amber-600 text-white font-semibold hover:bg-amber-700 disabled:opacity-50"
              >
                {tr(lang, 'තහවුරු කර Replace කරන්න', 'Confirm Replace', 'மாற்று')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Unlink Folder */}
      {confirmUnlinkFolder && (
        <div className="fixed inset-0 z-[130] bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-5 shadow-2xl space-y-3 text-xs">
            <h4 className="font-bold text-sm text-slate-900">
              {tr(lang, 'Folder සබැඳිය ඉවත් කරන්නද?', 'Unlink this Google Drive folder?', 'இணைப்பை நீக்கவா?')}
            </h4>
            <p className="text-slate-600">
              <b>{confirmUnlinkFolder.name}</b> — {tr(lang, 'මෙමගින් ඔබගේ Google Drive හි ඇති ගොනු මැකෙන්නේ නැත. ගිණුමේ ලැයිස්තුවෙන් පමණක් ඉවත් වේ.', 'Your actual Drive files will remain intact.', 'கோப்புகள் நீக்கப்படாது.')}
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setConfirmUnlinkFolder(null)} className="px-3 py-1.5 rounded-lg border border-slate-300">
                {tr(lang, 'අවලංගු', 'Cancel', 'ரத்து')}
              </button>
              <button type="button" onClick={() => void handleUnlinkConfirmed()} className="px-4 py-1.5 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-700">
                {tr(lang, 'ඉවත් කරන්න', 'Unlink', 'நீக்கு')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete Document from Drive */}
      {confirmDeleteDoc && (
        <div className="fixed inset-0 z-[130] bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-5 shadow-2xl space-y-3 text-xs">
            <h4 className="font-bold text-sm text-rose-800">
              {tr(lang, 'Google Drive වෙතින් ගොනුව මකන්නද?', 'Delete file from Google Drive?', 'கோப்பை நீக்கவா?')}
            </h4>
            <p className="text-slate-700">
              <b>{confirmDeleteDoc.fileName}</b> ({confirmDeleteDoc.folderName}) —{' '}
              {tr(lang, 'මෙම ක්‍රියාව ආපසු හැරවිය නොහැක.', 'This permanently deletes the file from your Google Drive.', 'மீட்டெடுக்க முடியாது.')}
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setConfirmDeleteDoc(null)} className="px-3 py-1.5 rounded-lg border border-slate-300">
                {tr(lang, 'අවලංගු', 'Cancel', 'ரத்து')}
              </button>
              <button
                type="button"
                disabled={deletingDoc}
                onClick={() => void handleConfirmDeleteSavedDoc()}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-700 disabled:opacity-50"
              >
                {deletingDoc && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {tr(lang, 'මකා දමන්න', 'Delete', 'நீக்கு')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
