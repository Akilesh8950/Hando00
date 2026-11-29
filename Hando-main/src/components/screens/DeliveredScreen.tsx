import React, { useEffect } from 'react';
import { Check, Home, Volume2 } from 'lucide-react';
import { useHando } from '../../context/HandoContext';
import { t } from '../../utils/i18n';
import { speakText, stopSpeaking } from '../../utils/speech';

export const DeliveredScreen: React.FC = () => {
  const { lastDeliveredItem, settings, goHome, navigate } = useHando();
  const isDark = settings.theme === 'dark';
  const lang = settings.screenLanguage;

  const product = lastDeliveredItem?.product ?? 'Redmi phone';
  const customerFirst = lastDeliveredItem?.customerName.split(' ')[0] ?? 'Farhan';
  const tagNumber = lastDeliveredItem?.tagNumber ?? '040';
  const spokenSummary = `${product} delivered to ${customerFirst}. Tag ${tagNumber}.`;

  useEffect(() => {
    if (settings.spokenReadBack) {
      speakText(spokenSummary, settings.screenLanguage, true);
    }
    return () => stopSpeaking();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex-1 flex flex-col gap-3.5 px-5 pt-7 pb-5">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={goHome}
          aria-label={t(lang, 'home')}
          title={t(lang, 'home')}
          className={`h-10 px-3 rounded-full flex items-center gap-1.5 text-xs font-medium hando-tap cursor-pointer border ${
            isDark
              ? 'bg-white/8 border-white/20 text-white'
              : 'bg-white/75 border-black/15 text-[#141416]'
          }`}
        >
          <Home className="w-3.5 h-3.5" />
          <span>{t(lang, 'home')}</span>
        </button>
      </div>
      <div className="mt-auto flex flex-col items-center gap-3.5 text-center">
        <div className="hando-pop w-28 h-28 rounded-full bg-[#d71921] text-white flex items-center justify-center shadow-[inset_0_2px_0_rgba(255,255,255,0.35)]">
          <Check className="w-14 h-14 stroke-[2.6]" />
        </div>
        <div className="font-doto font-black text-[40px] leading-none mt-2">{t(lang, 'deliveredTitle')}</div>
        <div
          className={`text-[15px] leading-[1.45] max-w-[280px] ${
            isDark ? 'text-[#cfcfd5]' : 'text-[#3a3a40]'
          }`}
        >
          {product} handed back to {customerFirst}.
          {lastDeliveredItem?.charge ? ` (₹${lastDeliveredItem.charge.toLocaleString('en-IN')})` : ''}
        </div>
        <button
          type="button"
          onClick={() => speakText(spokenSummary, settings.screenLanguage, true)}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium cursor-pointer border ${
            isDark
              ? 'bg-white/8 border-white/15 text-[#cfcfd5]'
              : 'bg-white/80 border-black/15 text-[#3a3a40]'
          }`}
        >
          <Volume2 className="w-3.5 h-3.5 text-[#d71921]" />
          <span>{t(lang, 'speakConfirmation')}</span>
        </button>
      </div>

      <div
        className={`rounded-[24px] px-[18px] py-3.5 border border-dashed flex justify-between items-center mt-4 ${
          isDark ? 'border-white/40' : 'border-black/35 bg-white/60'
        }`}
      >
        <div className={`text-[13px] ${isDark ? 'text-[#cfcfd5]' : 'text-[#3a3a40]'}`}>
          {t(lang, 'tagOnLine1')}
          <br />
          {t(lang, 'tagOnLine2')}
        </div>
        <div className="font-doto font-black text-[44px] leading-none">{tagNumber}</div>
      </div>

      <div className="mt-auto flex">
        <button
          type="button"
          onClick={() => navigate('main', { replace: true })}
          className={`flex-1 h-16 rounded-full flex items-center justify-center font-bold text-[17px] hando-tap cursor-pointer border-0 ${
            isDark ? 'bg-white text-[#08080a]' : 'bg-[#141416] text-white'
          }`}
        >
          {t(lang, 'done')}
        </button>
      </div>
    </div>
  );
};
