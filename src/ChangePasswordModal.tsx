import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { KeyRound, ShieldAlert, X } from 'lucide-react';
import { pfmsApi } from '../services/apiClient';
import { AuthSession, TrilingualLang } from '../types/staff';
import { getUi } from '../utils/i18n';

interface ChangePasswordModalProps {
  session: AuthSession;
  lang: TrilingualLang;
  forced: boolean;
  onSuccess: () => void;
  onClose?: () => void;
}

export const ChangePasswordModal: React.FC<ChangePasswordModalProps> = ({
  session,
  lang,
  forced,
  onSuccess,
  onClose,
}) => {
  const ui = getUi(lang);
  const t = ui.changePass;
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (newPassword.length < 6) {
      setError('නව මුරපදය අවම වශයෙන් අකුරු 6ක් විය යුතුය.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('නව මුරපද දෙක සමාන නොවේ.');
      return;
    }
    setLoading(true);
    try {
      const res = await pfmsApi.changePassword(session, oldPassword, newPassword);
      if (!res.ok) {
        setError(res.message || 'මුරපදය යාවත්කාලීන කිරීමට නොහැකි විය.');
      } else {
        onSuccess();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error updating password.');
    } finally {
      setLoading(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[120] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md glass-modal rounded-2xl overflow-hidden shadow-2xl">
        <div className="px-6 py-4 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <KeyRound className="w-5 h-5 text-teal-800 dark:text-teal-300" />
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              {forced ? t.forcedTitle : t.normalTitle}
            </h3>
          </div>
          {!forced && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label={ui.common.close}
              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {forced && (
            <div className="p-3 bg-amber-50/85 dark:bg-amber-950/50 border border-amber-200/80 dark:border-amber-700/40 rounded-xl flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
              <ShieldAlert className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
              <span>{t.forcedBanner}</span>
            </div>
          )}

          {error && (
            <div className="p-3 bg-red-50/85 dark:bg-red-950/50 border border-red-200/80 dark:border-red-700/40 rounded-xl text-xs text-red-800 dark:text-red-200">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t.currentPassLabel}
            </label>
            <input
              type="password"
              required
              value={oldPassword}
              onChange={(e) => setOldPassword(e.target.value)}
              className="w-full px-3 py-2 text-sm glass-input rounded-xl"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t.newPassLabel}
            </label>
            <input
              type="password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full px-3 py-2 text-sm glass-input rounded-xl"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t.confirmPassLabel}
            </label>
            <input
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full px-3 py-2 text-sm glass-input rounded-xl"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2">
            {!forced && onClose && (
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              >
                {ui.common.cancel}
              </button>
            )}
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 text-xs font-semibold text-white bg-teal-800 dark:bg-teal-600 rounded-xl hover:bg-teal-900 dark:hover:bg-teal-500 transition-colors"
            >
              {loading ? t.savingBtn : t.saveBtn}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
