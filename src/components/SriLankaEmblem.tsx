import React, { useState } from 'react';
import { STATE_EMBLEM_URL } from '../utils/sriLankaUtils';

interface SriLankaEmblemProps {
  className?: string;
}

export const SriLankaEmblem: React.FC<SriLankaEmblemProps> = ({ className = 'w-10 h-10' }) => {
  const [imgError, setImgError] = useState(false);

  if (imgError) {
    return (
      <div
        className={`${className} rounded-full bg-emerald-900 border-2 border-amber-400 flex items-center justify-center text-amber-300 font-bold text-xs shrink-0`}
        aria-label="Emblem of Sri Lanka"
      >
        SL
      </div>
    );
  }

  return (
    <img
      src={STATE_EMBLEM_URL}
      alt="State Emblem of the Democratic Socialist Republic of Sri Lanka"
      referrerPolicy="no-referrer"
      onError={() => setImgError(true)}
      className={`${className} object-contain shrink-0 drop-shadow-sm`}
    />
  );
};

export const StateEmblemWatermark: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none select-none z-0 flex items-center justify-center overflow-hidden no-print"
    >
      <img
        src={STATE_EMBLEM_URL}
        alt=""
        referrerPolicy="no-referrer"
        className="w-[340px] sm:w-[440px] lg:w-[520px] max-w-[78vw] object-contain opacity-[0.055] dark:opacity-[0.065] transition-opacity duration-300"
      />
    </div>
  );
};
