import React from 'react';

interface GovPayLogoProps {
  className?: string;
}

/**
 * Clean vector GovPay emblem + wordmark lockup for digital payment links.
 * Scales crisply in both light and dark modes with zero external image dependency.
 */
export const GovPayLogo: React.FC<GovPayLogoProps> = ({ className = '' }) => {
  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <svg
        width="44"
        height="44"
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="govpayBg" x1="0" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#047857" />
            <stop offset="55%" stopColor="#0d9488" />
            <stop offset="100%" stopColor="#0369a1" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="44" height="44" rx="12" fill="url(#govpayBg)" />
        <rect x="2.75" y="2.75" width="42.5" height="42.5" rx="11.25" stroke="rgba(255,255,255,0.28)" strokeWidth="1.5" />
        {/* Stylized civic shield + payment chevron */}
        <path
          d="M24 9.5L13 14.2V23.4C13 30.2 17.7 36.2 24 38.5C30.3 36.2 35 30.2 35 23.4V14.2L24 9.5Z"
          fill="rgba(255,255,255,0.16)"
          stroke="#FFFFFF"
          strokeWidth="1.9"
          strokeLinejoin="round"
        />
        <path
          d="M18.6 24.3L22.2 27.9L29.8 20.1"
          stroke="#FDE047"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <div className="flex flex-col leading-none">
        <span className="font-extrabold tracking-tight text-xl text-slate-900 dark:text-white">
          Gov<span className="text-emerald-600 dark:text-emerald-400">Pay</span>
        </span>
        <span className="mt-0.5 text-[10px] font-semibold tracking-wider text-slate-600 dark:text-slate-300">
          Sri Lanka Digital Pay
        </span>
      </div>
    </div>
  );
};
