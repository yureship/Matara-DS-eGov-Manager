import React from 'react';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import { AppLanguage } from '../types';
import { t } from '../utils/i18n';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  lang?: AppLanguage;
  variant?: 'primary' | 'danger';
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel,
  lang = 'si',
  variant = 'primary',
  loading = false,
  onConfirm,
  onCancel,
}) => {
  if (!open) return null;

  const resolvedCancel =
    cancelLabel || t(lang, 'අවලංගු කරන්න', 'Cancel', 'ரத்து செய்');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-emerald-950/50 dark:bg-black/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="glass-surface max-w-md w-full rounded-2xl p-6 space-y-5 shadow-2xl border border-emerald-900/15 dark:border-emerald-700/35">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                variant === 'danger'
                  ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                  : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200'
              }`}
            >
              {variant === 'danger' ? (
                <AlertTriangle className="w-5 h-5" />
              ) : (
                <CheckCircle2 className="w-5 h-5" />
              )}
            </div>
            <h3 className="text-base font-bold text-emerald-950 dark:text-emerald-50 leading-snug">
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="p-1.5 rounded-lg text-emerald-900/50 dark:text-emerald-200/60 hover:text-emerald-950 dark:hover:text-emerald-50 hover:bg-emerald-900/5 dark:hover:bg-emerald-800/30 transition-colors"
            aria-label="Close confirmation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-emerald-900/80 dark:text-emerald-200/85 leading-relaxed whitespace-pre-line">
          {description}
        </p>

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-emerald-900 dark:text-emerald-100 bg-emerald-900/5 dark:bg-emerald-900/40 hover:bg-emerald-900/10 dark:hover:bg-emerald-800/60 transition-colors whitespace-nowrap"
          >
            {resolvedCancel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={`px-4 py-2 rounded-xl text-xs font-semibold text-white transition-colors whitespace-nowrap disabled:opacity-60 ${
              variant === 'danger'
                ? 'bg-rose-700 hover:bg-rose-800'
                : 'bg-emerald-900 hover:bg-emerald-800 dark:bg-emerald-700 dark:hover:bg-emerald-600'
            }`}
          >
            {loading ? t(lang, 'සකසමින්...', 'Processing...', 'செயலாக்குகிறது...') : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
