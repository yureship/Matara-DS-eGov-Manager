import React, { useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { trText, type Lang } from '../lib/i18n.ts';
import type { StaffDirectoryEntry } from '../types/leave.ts';
import { StaffAvatar } from './StaffAvatar.tsx';

export interface SpecialRoutingOption {
  id: string;
  label: string;
  subtitle: string;
}

interface OfficerAutocompleteProps {
  label: string;
  placeholder: string;
  options: StaffDirectoryEntry[];
  selectedId: string;
  onSelect: (id: string) => void;
  optionalNote?: string;
  specialOption?: SpecialRoutingOption;
  required?: boolean;
  lang?: Lang;
}

export const OfficerAutocomplete: React.FC<OfficerAutocompleteProps> = ({
  label,
  placeholder,
  options,
  selectedId,
  onSelect,
  optionalNote,
  specialOption,
  required = false,
  lang = 'en',
}) => {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedOfficer = useMemo(
    () => options.find((o) => o.id === selectedId),
    [options, selectedId]
  );
  const isSpecialSelected = specialOption && selectedId === specialOption.id;

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const pool = q
      ? options.filter(
          (o) =>
            o.fullName.toLowerCase().includes(q) ||
            o.employeeCode.toLowerCase().includes(q) ||
            (o.nic || '').toLowerCase().includes(q) ||
            o.designation.toLowerCase().includes(q) ||
            trText(o.designation, lang).toLowerCase().includes(q) ||
            o.division.toLowerCase().includes(q) ||
            trText(o.division, lang).toLowerCase().includes(q) ||
            (o.gnDivision || '').toLowerCase().includes(q)
        )
      : options;
    return pool.slice(0, 8);
  }, [options, query, lang]);

  const showSpecialInDropdown = useMemo(() => {
    if (!specialOption) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      specialOption.label.toLowerCase().includes(q) ||
      specialOption.subtitle.toLowerCase().includes(q)
    );
  }, [specialOption, query]);

  return (
    <div
      ref={containerRef}
      className="relative"
      onBlur={(e) => {
        if (!containerRef.current?.contains(e.relatedTarget as Node)) {
          setOpen(false);
        }
      }}
    >
      <div className="flex items-center justify-between gap-2 mb-1">
        <label className="block text-xs font-medium text-slate-700 dark:text-slate-200">
          {label}
        </label>
        {optionalNote && (
          <span className="text-[11px] text-slate-500 dark:text-slate-400">{optionalNote}</span>
        )}
      </div>

      {selectedOfficer || isSpecialSelected ? (
        <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg glass-input">
          <div className="flex items-center gap-2.5 min-w-0">
            <StaffAvatar
              name={selectedOfficer ? selectedOfficer.fullName : specialOption!.label}
              avatarUrl={selectedOfficer?.avatarUrl}
              size="sm"
            />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                {selectedOfficer ? selectedOfficer.fullName : specialOption!.label}
              </div>
              <div className="text-[11px] font-mono text-slate-500 dark:text-cyan-300 truncate">
                {selectedOfficer
                  ? `${selectedOfficer.employeeCode}${selectedOfficer.nic ? ` · ${selectedOfficer.nic}` : ''} · ${trText(selectedOfficer.designation, lang)}${selectedOfficer.gnDivision ? ` · GN: ${selectedOfficer.gnDivision}` : ''}`
                  : specialOption!.subtitle}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              onSelect('');
              setQuery('');
              setOpen(true);
            }}
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-red-700 dark:hover:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-md shrink-0 transition-colors"
            title="Remove / Change officer"
            aria-label={`Clear ${label}`}
          >
            <X className="w-3.5 h-3.5" />
            <span>{lang === 'si' ? 'ඉවත්' : lang === 'ta' ? 'நீக்கு' : 'Remove'}</span>
          </button>
        </div>
      ) : (
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            required={required && !selectedId}
            value={query}
            placeholder={placeholder}
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            className="w-full pl-8 pr-3 py-2 text-sm rounded-lg glass-input"
          />

          {open && (
            <div className="absolute left-0 right-0 mt-1.5 max-h-60 overflow-y-auto rounded-xl bg-white/96 dark:bg-slate-900/96 backdrop-blur-2xl border border-slate-200 dark:border-cyan-400/30 shadow-xl z-40 divide-y divide-slate-200/60 dark:divide-white/10">
              {showSpecialInDropdown && specialOption && (
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    onSelect(specialOption.id);
                    setQuery('');
                    setOpen(false);
                  }}
                  className="w-full text-left px-3 py-2.5 flex items-center gap-2.5 hover:bg-sky-50 dark:hover:bg-cyan-500/15 transition-colors"
                >
                  <StaffAvatar name="DS" size="sm" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {specialOption.label}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-cyan-300 truncate">
                      {specialOption.subtitle}
                    </div>
                  </div>
                </button>
              )}

              {matches.length === 0 && !showSpecialInDropdown ? (
                <div className="px-3 py-3 text-xs text-slate-500 dark:text-slate-400 text-center">
                  No matching officer found for "{query}".
                </div>
              ) : (
                matches.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      onSelect(o.id);
                      setQuery('');
                      setOpen(false);
                    }}
                    className="w-full text-left px-3 py-2.5 flex items-center gap-2.5 hover:bg-sky-50 dark:hover:bg-cyan-500/15 transition-colors"
                  >
                    <StaffAvatar name={o.fullName} avatarUrl={o.avatarUrl} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {o.fullName}
                        </span>
                        <span className="text-[10px] font-mono text-slate-500 dark:text-cyan-300 shrink-0">
                          {o.role === 'USER' ? trText(o.division, lang).split(' ')[0] : o.role}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-slate-600 dark:text-slate-300 truncate">
                        {o.employeeCode}
                        {o.nic ? ` · NIC: ${o.nic}` : ''} · {trText(o.designation, lang)}
                        {o.gnDivision ? ` · GN: ${o.gnDivision}` : ''}
                      </div>
                    </div>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
