import React, { useState } from 'react';
import { ChevronLeft, Home, Loader2 } from 'lucide-react';
import { useHando } from '../../context/HandoContext';
import { t } from '../../utils/i18n';

const DECLINE_REASONS = [
  'Details are wrong',
  'This is not my item',
  'I changed my mind',
  'Something else',
];

export const DeclinedScreen: React.FC = () => {
  const { items, selectedItemId, isSavingRecord, settings, goBack, goHome, declineHandover } = useHando();
  const isDark = settings.theme === 'dark';
  const lang = settings.screenLanguage;

  const [selectedReason, setSelectedReason] = useState(DECLINE_REASONS[0]);
  const item = items.find((it) => it.id === selectedItemId) ?? items[0];
  const tagCode = item?.tagCode ?? '#H-042';

  return (
    <div className="flex-1 flex flex-col gap-3.5 px-5 pt-7 pb-5 overflow-y-auto hando-scroll">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => goBack('handover')}
            aria-label="Back"
            className={`shrink-0 w-11 h-11 rounded-full flex items-center justify-center hando-tap cursor-pointer border ${
              isDark
                ? 'bg-white/8 border-white/20 text-white'
                : 'bg-white/75 border-black/15 text-[#141416]'
            }`}
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div className="font-doto font-black text-[28px]">{t(lang, 'declinedTitle')}</div>
        </div>
        <button
          type="button"
          onClick={goHome}
          aria-label={t(lang, 'home')}
          title={t(lang, 'home')}
          className={`shrink-0 w-11 h-11 rounded-full flex items-center justify-center hando-tap cursor-pointer border ${
            isDark
              ? 'bg-white/8 border-white/20 text-white'
              : 'bg-white/75 border-black/15 text-[#141416]'
          }`}
        >
          <Home className="w-4 h-4" />
        </button>
      </div>

      <div
        className={`flex gap-3 items-center rounded-[24px] px-4 py-3.5 ${
          isDark ? 'hando-card-dark' : 'hando-card-light'
        }`}
      >
        <div
          className={`shrink-0 w-11 h-11 rounded-full border-2 flex items-center justify-center text-xl font-bold ${
            isDark ? 'border-white text-white' : 'border-[#141416] text-[#141416]'
          }`}
        >
          ✕
        </div>
        <div className={`text-sm leading-snug ${isDark ? 'text-[#cfcfd5]' : 'text-[#3a3a40]'}`}>
          Entry <b className={isDark ? 'text-white' : 'text-[#141416]'}>{tagCode}</b> will stay on
          hold until you and the shop sort it out.
        </div>
      </div>

      <div className={`text-[13px] mt-1 ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
        {t(lang, 'whyDeclining')}
      </div>

      <div className="flex flex-col gap-2.5">
        {DECLINE_REASONS.map((reason) => {
          const isSelected = selectedReason === reason;
          return (
            <button
              key={reason}
              type="button"
              onClick={() => setSelectedReason(reason)}
              className={`h-[52px] px-5 rounded-full text-left text-[15px] font-medium flex items-center hando-tap cursor-pointer transition ${
                isSelected
                  ? 'bg-[#d71921] text-white border border-[#d71921]'
                  : isDark
                  ? 'bg-[#141417] border border-white/20 text-white'
                  : 'bg-white/75 border border-black/15 text-[#141416]'
              }`}
            >
              {reason}
            </button>
          );
        })}
      </div>

      <div className="mt-auto flex gap-2.5 pt-2">
        <button
          type="button"
          onClick={() => goBack('handover')}
          className={`flex-1 h-16 rounded-full flex items-center justify-center font-medium hando-tap cursor-pointer ${
            isDark
              ? 'bg-white/8 border border-white/20 text-white'
              : 'bg-white/80 border border-black/15 text-[#141416]'
          }`}
        >
          {t(lang, 'back')}
        </button>
        <button
          type="button"
          onClick={() => void declineHandover(selectedReason, item?.id)}
          disabled={isSavingRecord}
          className={`flex-[2] h-16 rounded-full flex items-center justify-center gap-2 font-bold text-[17px] hando-tap cursor-pointer border-0 disabled:opacity-60 ${
            isDark ? 'bg-white text-[#08080a]' : 'bg-[#141416] text-white'
          }`}
        >
          {isSavingRecord ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{t(lang, 'saving')}</span>
            </>
          ) : (
            <span>{t(lang, 'sendReason')}</span>
          )}
        </button>
      </div>
    </div>
  );
};
