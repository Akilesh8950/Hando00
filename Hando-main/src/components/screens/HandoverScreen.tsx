import React, { useState } from 'react';
import { ChevronLeft, Home, Loader2 } from 'lucide-react';
import { useHando } from '../../context/HandoContext';
import { t } from '../../utils/i18n';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CU';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function maskIndiaPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return `+91 ${phone}`;
  return `+91 ${digits.slice(0, 2)}•••••${digits.slice(-3)}`;
}

export const HandoverScreen: React.FC = () => {
  const {
    items,
    selectedItemId,
    isSavingRecord,
    settings,
    goBack,
    goHome,
    navigate,
    acceptHandover,
    startListening,
  } = useHando();
  const isDark = settings.theme === 'dark';
  const lang = settings.screenLanguage;
  const [checked, setChecked] = useState(false);

  const item =
    items.find((it) => it.id === selectedItemId) ??
    items.find((it) => it.status === 'pending_handover' || it.status === 'on_hold') ??
    items[0];

  if (!item) {
    return (
      <div className="flex-1 flex flex-col gap-4 px-5 pt-7 pb-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => goBack('main')}
              aria-label="Back"
              className={`shrink-0 w-11 h-11 rounded-full flex items-center justify-center hando-tap cursor-pointer border ${
                isDark
                  ? 'bg-white/8 border-white/20 text-white'
                  : 'bg-white/75 border-black/15 text-[#141416]'
              }`}
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <div className="font-doto font-black text-[28px]">{t(lang, 'handover')}</div>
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
          className={`rounded-[28px] p-6 text-center flex flex-col items-center gap-3.5 ${
            isDark ? 'hando-card-dark text-[#b9b9c0]' : 'hando-card-light text-[#5f5f67]'
          }`}
        >
          <div className="text-sm">{t(lang, 'handoverEmpty')}</div>
          <button
            type="button"
            onClick={() => startListening(null)}
            className="h-11 px-5 rounded-full bg-[#d71921] text-white font-bold text-xs cursor-pointer hando-tap border-0"
          >
            {t(lang, 'receiveByVoice')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col gap-3.5 px-5 pt-7 pb-5 overflow-y-auto hando-scroll">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => goBack('main')}
            aria-label="Back"
            className={`shrink-0 w-11 h-11 rounded-full flex items-center justify-center hando-tap cursor-pointer border ${
              isDark
                ? 'bg-white/8 border-white/20 text-white'
                : 'bg-white/75 border-black/15 text-[#141416]'
            }`}
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div className="font-doto font-black text-[28px]">{t(lang, 'handover')}</div>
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

      <div className={`text-[13px] -mt-1 ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
        {t(lang, 'handoverSubtitle')}
      </div>

      {/* Customer + Tag card */}
      <div
        className={`flex items-center gap-3 rounded-[24px] px-4 py-3.5 ${
          isDark ? 'hando-card-dark' : 'hando-card-light'
        }`}
      >
        <div className="shrink-0 w-12 h-12 rounded-full bg-[#d71921] text-white flex items-center justify-center font-bold">
          {getInitials(item.customerName)}
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[17px] font-bold truncate">{item.customerName}</div>
          <div className={`text-[13px] ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
            {maskIndiaPhone(item.customerPhone)}
          </div>
        </div>
        <div className="font-doto font-black text-[36px] leading-none">{item.tagNumber}</div>
      </div>

      {/* Item Details Card */}
      <div
        className={`rounded-[28px] px-[18px] py-1 flex flex-col ${
          isDark ? 'hando-card-dark' : 'hando-card-light'
        }`}
      >
        <div
          className={`min-h-[58px] flex flex-col justify-center border-b border-dotted ${
            isDark ? 'border-white/25' : 'border-black/20'
          }`}
        >
          <span className={`text-xs ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>{t(lang, 'itemLabel')}</span>
          <span className="text-[18px] font-bold">{item.product}</span>
        </div>
        <div
          className={`min-h-[58px] flex flex-col justify-center border-b border-dotted ${
            isDark ? 'border-white/25' : 'border-black/20'
          }`}
        >
          <span className={`text-xs ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>{t(lang, 'reasonLabel')}</span>
          <span className="text-[18px] font-bold">{item.reason}</span>
        </div>
        <div className="min-h-[58px] flex flex-col justify-center">
          <span className={`text-xs ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
            {t(lang, 'fieldUpdateBy')}
          </span>
          <span className="text-[18px] font-bold">{item.updateBy}</span>
        </div>
      </div>

      {/* Confirmation Checkbox */}
      <label
        className={`flex items-center gap-3.5 rounded-[24px] p-4 cursor-pointer min-h-[44px] ${
          isDark ? 'hando-card-dark' : 'hando-card-light'
        }`}
      >
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => setChecked(e.target.checked)}
          className="sr-only"
          aria-label={t(lang, 'handedOverCheck')}
        />
        <span
          aria-hidden="true"
          className={`shrink-0 w-8 h-8 rounded-[10px] border-2 flex items-center justify-center font-bold text-lg transition-transform ${
            checked
              ? 'bg-[#d71921] border-[#d71921] text-white scale-105'
              : isDark
              ? 'border-white/55 text-transparent'
              : 'border-black/45 text-transparent'
          }`}
        >
          ✓
        </span>
        <span>
          <span className="block text-base font-bold leading-snug">
            {t(lang, 'handedOverCheck')}
          </span>
          <span className={`block text-xs mt-0.5 ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
            {t(lang, 'handedOverSub')}
          </span>
        </span>
      </label>

      {!checked && (
        <div className={`text-xs text-center ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
          {t(lang, 'tickToEnable')}
        </div>
      )}

      {/* Action Buttons */}
      <div className="mt-auto flex gap-2.5 pt-1">
        <button
          type="button"
          onClick={() => navigate('declined')}
          className={`flex-1 h-16 rounded-full flex items-center justify-center font-medium hando-tap cursor-pointer ${
            isDark
              ? 'bg-white/8 border border-white/20 text-white'
              : 'bg-white/80 border border-black/15 text-[#141416]'
          }`}
        >
          {t(lang, 'decline')}
        </button>

        {checked ? (
          <button
            type="button"
            onClick={() => void acceptHandover(item.id)}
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
              <span>{t(lang, 'accept')} ✓</span>
            )}
          </button>
        ) : (
          <button
            type="button"
            disabled
            className={`flex-[2] h-16 rounded-full border-0 font-bold text-[17px] cursor-not-allowed ${
              isDark ? 'bg-white/12 text-white/40' : 'bg-black/10 text-black/35'
            }`}
          >
            {t(lang, 'accept')}
          </button>
        )}
      </div>
    </div>
  );
};
