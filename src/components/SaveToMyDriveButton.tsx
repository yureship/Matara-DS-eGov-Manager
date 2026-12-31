import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Loader2,
  RefreshCw,
  X,
} from 'lucide-react';
import type { AppLanguage } from '../types';
import { auth, connectGoogleDriveWithPopup, getGoogleDriveToken } from '../services/firebase';
import {
  DriveAuthExpiredError,
  extractDriveFolderId,
  getUserSavedDriveDoc,
  loadUserDriveConfig,
  normalizeDriveFolderUrl,
  saveOrReplaceUserDriveDoc,
  saveUserDriveConfig,
  verifyDriveFolderAccess,
  type DriveFolderCategory,
  type LinkedDriveFolder,
  type UserDriveSavedDoc,
} from '../services/userDriveService';

export interface SaveToDriveFilePayload {
  blob: Blob;
  fileName: string;
  mimeType: string;
}

export interface SaveToMyDriveButtonProps {
  logicalKey: string;
  title: string;
  category?: DriveFolderCategory;
  getFile: () => Promise<SaveToDriveFilePayload> | SaveToDriveFilePayload;
  lang?: AppLanguage;
  label?: string;
  compact?: boolean;
  className?: string;
  disabled?: boolean;
  onSaved?: (saved: UserDriveSavedDoc) => void;
}

function tr(lang: AppLanguage, si: string, en: string, ta: string): string {
  if (lang === 'en') return en;
  if (lang === 'ta') return ta;
  return si;
}

export const SaveToMyDriveButton: React.FC<SaveToMyDriveButtonProps> = ({
  logicalKey,
  title,
  category = 'general',
  getFile,
  lang = 'si',
  label,
  compact = false,
  className = '',
  disabled = false,
  onSaved,
}) => {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [connecting, setConnecting] = useState(false);

  const [hasToken, setHasToken] = useState(Boolean(getGoogleDriveToken()));
  const [folders, setFolders] = useState<LinkedDriveFolder[]>([]);
  const [selectedFolderId, setSelectedFolderId] = useState('');
  const [existingDoc, setExistingDoc] = useState<UserDriveSavedDoc | null>(null);

  const [showAddFolder, setShowAddFolder] = useState(false);
  const [newFolderUrl, setNewFolderUrl] = useState('');
  const [newFolderName, setNewFolderName] = useState('');
  const [addingFolder, setAddingFolder] = useState(false);

  const [errorMsg, setErrorMsg] = useState('');
  const [successDoc, setSuccessDoc] = useState<{ saved: UserDriveSavedDoc; previousDeleted: boolean } | null>(
    null
  );

  const uid = auth.currentUser?.uid || '';
  const userEmail = auth.currentUser?.email || '';

  const loadModalState = useCallback(async () => {
    if (!uid) {
      setErrorMsg(tr(lang, 'කරුණාකර පළමුව පද්ධතියට පිවිසෙන්න.', 'Please sign in first.', 'முதலில் உள்நுழையவும்.'));
      return;
    }
    setLoading(true);
    setErrorMsg('');
    setSuccessDoc(null);
    setHasToken(Boolean(getGoogleDriveToken()));
    try {
      const [cfg, prev] = await Promise.all([
        loadUserDriveConfig(uid),
        getUserSavedDriveDoc(uid, logicalKey),
      ]);
      setFolders(cfg.folders);
      setExistingDoc(prev);
      setShowAddFolder(cfg.folders.length === 0);

      if (prev?.folderId && cfg.folders.some((f) => f.id === prev.folderId)) {
        setSelectedFolderId(prev.folderId);
      } else {
        const byCat = cfg.folders.find((f) => f.category === category);
        const byDef = cfg.folders.find((f) => f.isDefault);
        setSelectedFolderId(byCat?.id || byDef?.id || cfg.folders[0]?.id || '');
      }
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Failed to load Google Drive folders.');
    } finally {
      setLoading(false);
    }
  }, [uid, logicalKey, category, lang]);

  useEffect(() => {
    if (open) {
      void loadModalState();
    }
  }, [open, loadModalState]);

  const handleConnectDrive = async () => {
    setConnecting(true);
    setErrorMsg('');
    try {
      await connectGoogleDriveWithPopup(userEmail);
      setHasToken(true);
    } catch (e) {
      setErrorMsg(
        e instanceof Error
          ? e.message
          : tr(lang, 'Google Drive සම්බන්ධ කිරීම අසාර්ථක විය.', 'Could not connect Google Drive.', 'இணைப்பு தோல்வி.')
      );
    } finally {
      setConnecting(false);
    }
  };

  const handleAddFolderInline = async () => {
    if (!uid) return;
    const folderId = extractDriveFolderId(newFolderUrl);
    if (!folderId) {
      setErrorMsg(
        tr(
          lang,
          'කරුණාකර වලංගු Google Drive folder link එකක් හෝ Folder ID එකක් ඇතුළත් කරන්න.',
          'Please paste a valid Google Drive folder URL or ID.',
          'சரியான Google Drive கோப்புறை இணைப்பை உள்ளிடவும்.'
        )
      );
      return;
    }

    setAddingFolder(true);
    setErrorMsg('');
    try {
      let token = getGoogleDriveToken();
      if (!token) {
        token = await connectGoogleDriveWithPopup(userEmail);
        setHasToken(true);
      }
      const verified = await verifyDriveFolderAccess(folderId, token);
      const entry: LinkedDriveFolder = {
        id: verified.id,
        name: newFolderName.trim() || verified.name || 'My Drive Folder',
        url: normalizeDriveFolderUrl(verified.id),
        category,
        isDefault: folders.length === 0,
        addedAt: new Date().toISOString(),
      };
      const next = [...folders.filter((f) => f.id !== verified.id), entry];
      await saveUserDriveConfig(uid, next);
      setFolders(next);
      setSelectedFolderId(verified.id);
      setNewFolderUrl('');
      setNewFolderName('');
      setShowAddFolder(false);
    } catch (e) {
      if (e instanceof DriveAuthExpiredError) setHasToken(false);
      setErrorMsg(e instanceof Error ? e.message : 'Failed to link Google Drive folder.');
    } finally {
      setAddingFolder(false);
    }
  };

  const handleConfirmSave = async () => {
    if (!uid) return;
    const targetFolder = folders.find((f) => f.id === selectedFolderId);
    if (!targetFolder) {
      setErrorMsg(
        tr(lang, 'කරුණාකර සුරැකිය යුතු Drive folder එක තෝරන්න.', 'Please select a linked Drive folder.', 'கோப்புறையைத் தேர்ந்தெடுக்கவும்.')
      );
      return;
    }

    setSaving(true);
    setErrorMsg('');
    try {
      let token = getGoogleDriveToken();
      if (!token) {
        token = await connectGoogleDriveWithPopup(userEmail);
        setHasToken(true);
      }

      const payload = await getFile();
      const result = await saveOrReplaceUserDriveDoc({
        uid,
        logicalKey,
        title,
        category,
        folder: targetFolder,
        blob: payload.blob,
        fileName: payload.fileName,
        mimeType: payload.mimeType,
        existingDoc,
        token,
      });

      setExistingDoc(result.saved);
      setSuccessDoc(result);
      onSaved?.(result.saved);
    } catch (e) {
      if (e instanceof DriveAuthExpiredError) setHasToken(false);
      setErrorMsg(e instanceof Error ? e.message : 'Google Drive save failed.');
    } finally {
      setSaving(false);
    }
  };

  const defaultLabel = compact
    ? tr(lang, 'Drive Save', 'Save to Drive', 'Drive சேமி')
    : tr(lang, 'Store to My Google Drive', 'Store to My Google Drive', 'எனது Drive இல் சேமி');

  return (
    <>
      <button
        type="button"
        disabled={disabled || !uid}
        onClick={() => setOpen(true)}
        title={tr(
          lang,
          'ඔබගේ Google Drive ෆෝල්ඩරයේ සුරකින්න (පැරණි පිටපත ස්වයංක්‍රීයව මකා නව පිටපත සුරකී)',
          'Store to your linked Google Drive folder (auto-deletes previous copy when replaced)',
          'உங்கள் Google Drive கோப்புறையில் சேமிக்கவும்'
        )}
        className={
          className ||
          `inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 font-semibold transition disabled:opacity-50 ${
            compact ? 'px-2 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
          }`
        }
      >
        <HardDrive className={compact ? 'w-3 h-3 text-emerald-600' : 'w-3.5 h-3.5 text-emerald-600'} />
        <span>{label || defaultLabel}</span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[120] bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving) setOpen(false);
          }}
        >
          <div className="bg-white text-slate-900 rounded-xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden">
            {/* Header */}
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-emerald-50/70">
              <div className="flex items-center gap-2 min-w-0">
                <HardDrive className="w-5 h-5 text-emerald-600 shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900 truncate">
                    {tr(lang, 'Store to My Google Drive', 'Store to My Google Drive', 'எனது Google Drive இல் சேமி')}
                  </h3>
                  <p className="text-[11px] text-slate-600 truncate">{title}</p>
                </div>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => setOpen(false)}
                className="p-1 rounded hover:bg-slate-200/70 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3.5 text-xs">
              {loading ? (
                <div className="py-8 flex items-center justify-center gap-2 text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{tr(lang, 'ඔබගේ Google Drive ෆෝල්ඩර පූරණය වෙමින්...', 'Loading your linked folders...', 'ஏற்றுகிறது...')}</span>
                </div>
              ) : successDoc ? (
                <div className="space-y-3">
                  <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 flex items-start gap-2.5">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <div className="font-bold">
                        {tr(lang, 'ඔබගේ Google Drive හි සාර්ථකව සුරකින ලදී!', 'Saved to your Google Drive!', 'வெற்றிகரமாக சேமிக்கப்பட்டது!')}
                      </div>
                      <div>
                        <b>{tr(lang, 'ගොනුව:', 'File:', 'கோப்பு:')}</b> {successDoc.saved.fileName} (v{successDoc.saved.version})
                      </div>
                      <div>
                        <b>{tr(lang, 'ෆෝල්ඩරය:', 'Folder:', 'கோப்புறை:')}</b> {successDoc.saved.folderName}
                      </div>
                      {successDoc.previousDeleted && (
                        <div className="text-[11px] text-emerald-800 font-medium">
                          {tr(
                            lang,
                            '✓ පැරණි පිටපත ස්වයංක්‍රීයව Google Drive වෙතින් මකා දමන ලදී.',
                            '✓ Previous copy was automatically deleted from Google Drive.',
                            '✓ பழைய நகல் தானாகவே நீக்கப்பட்டது.'
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <a
                      href={successDoc.saved.driveWebViewLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-700"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      {tr(lang, 'Google Drive හි විවෘත කරන්න', 'Open in Drive', 'Drive இல் திற')}
                    </a>
                    <button
                      type="button"
                      onClick={() => setOpen(false)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50"
                    >
                      {tr(lang, 'වසන්න', 'Close', 'மூடு')}
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {/* Auth Connect Bar */}
                  {!hasToken && (
                    <div className="p-3 rounded-lg border border-blue-200 bg-blue-50 text-blue-900 flex flex-wrap items-center justify-between gap-2">
                      <div className="text-[11px] leading-snug max-w-[280px]">
                        {tr(
                          lang,
                          'ඔබගේ Google Drive වෙත ගොනු සුරැකීමට ඔබගේ Google ගිණුම සම්බන්ධ කරන්න.',
                          'Connect your Google account to save files into your Google Drive.',
                          'உங்கள் Google கணக்கை இணைக்கவும்.'
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={connecting}
                        onClick={() => void handleConnectDrive()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700 disabled:opacity-50"
                      >
                        {connecting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                        {tr(lang, 'Connect Google Drive', 'Connect Google Drive', 'Drive இணை')}
                      </button>
                    </div>
                  )}

                  {/* Overwrite Warning Banner (Mandatory Confirmation per Workspace rules) */}
                  {existingDoc && (
                    <div className="p-3 rounded-lg border border-amber-300 bg-amber-50 text-amber-950 flex items-start gap-2.5">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div className="text-[11px] leading-relaxed">
                        <div className="font-bold">
                          {tr(
                            lang,
                            'පෙර පිටපතක් දැනටමත් Google Drive හි පවතී — නැවත සුරැකීමේදී පැරණි පිටපත ස්වයංක්‍රීයව මකා දැමේ',
                            'Previous copy exists — re-saving will automatically delete the old copy and save this new copy',
                            'பழைய நகல் உள்ளது — மீண்டும் சேமித்தால் பழைய நகல் தானாக நீக்கப்படும்'
                          )}
                        </div>
                        <div className="mt-1">
                          {existingDoc.fileName} (v{existingDoc.version}) · {existingDoc.folderName} ·{' '}
                          {existingDoc.savedAtIso.slice(0, 10)}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Linked Folder Picker */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="font-semibold text-slate-800 flex items-center gap-1.5">
                        <FolderOpen className="w-3.5 h-3.5 text-emerald-600" />
                        {tr(lang, 'සුරැකිය යුතු Google Drive ෆෝල්ඩරය තෝරන්න', 'Select Linked Google Drive Folder', 'சேமிக்க வேண்டிய கோப்புறையைத் தேர்ந்தெடுக்கவும்')}
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowAddFolder((v) => !v)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:underline"
                      >
                        <FolderPlus className="w-3 h-3" />
                        {tr(lang, '+ නව folder link', '+ Link folder', '+ இணை')}
                      </button>
                    </div>

                    {folders.length > 0 && (
                      <select
                        value={selectedFolderId}
                        onChange={(e) => setSelectedFolderId(e.target.value)}
                        className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs bg-white"
                      >
                        {folders.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.name} ({f.category}){f.isDefault ? ' ★' : ''}
                          </option>
                        ))}
                      </select>
                    )}

                    {showAddFolder && (
                      <div className="p-3 rounded-lg border border-dashed border-emerald-300 bg-emerald-50/40 space-y-2 mt-2">
                        <p className="text-[11px] text-slate-700">
                          {tr(
                            lang,
                            'ඔබගේ Google Drive හි කලින් සෑදූ Folder එකක Link එක පහතින් අලවන්න:',
                            'Paste the URL link of a folder you created in your Google Drive:',
                            'நீங்கள் Google Drive இல் உருவாக்கிய கோப்புறை இணைப்பை ஒட்டவும்:'
                          )}
                        </p>
                        <input
                          type="text"
                          value={newFolderUrl}
                          onChange={(e) => setNewFolderUrl(e.target.value)}
                          placeholder="https://drive.google.com/drive/folders/..."
                          className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white"
                        />
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={newFolderName}
                            onChange={(e) => setNewFolderName(e.target.value)}
                            placeholder={tr(lang, 'ෆෝල්ඩරයේ නම (විකල්ප)', 'Label (optional)', 'பெயர் (விருப்பம்)')}
                            className="flex-1 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white"
                          />
                          <button
                            type="button"
                            disabled={addingFolder}
                            onClick={() => void handleAddFolderInline()}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-700 disabled:opacity-50"
                          >
                            {addingFolder && <Loader2 className="w-3 h-3 animate-spin" />}
                            {tr(lang, 'Link කරන්න', 'Link Folder', 'இணை')}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {errorMsg && (
                    <div className="p-2.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-800 text-[11px]">
                      {errorMsg}
                    </div>
                  )}

                  {/* Confirm / Cancel Footer */}
                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setOpen(false)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50"
                    >
                      {tr(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து')}
                    </button>
                    <button
                      type="button"
                      disabled={saving || !selectedFolderId}
                      onClick={() => void handleConfirmSave()}
                      className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-white font-semibold disabled:opacity-50 ${
                        existingDoc
                          ? 'bg-amber-600 hover:bg-amber-700'
                          : 'bg-emerald-600 hover:bg-emerald-700'
                      }`}
                    >
                      {saving ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <HardDrive className="w-3.5 h-3.5" />
                      )}
                      {existingDoc
                        ? tr(lang, 'පැරණි පිටපත මකා නව පිටපත සුරකින්න', 'Replace Old Copy & Save', 'பழையதை நீக்கி சேமி')
                        : tr(lang, 'තහවුරු කර Drive හි සුරකින්න', 'Confirm & Save to Drive', 'உறுதிப்படுத்தி சேமி')}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
