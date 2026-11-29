import React, { useMemo, useState } from 'react';
import { ChevronLeft, Home, Loader2 } from 'lucide-react';
import { useHando } from '../../context/HandoContext';
import { t } from '../../utils/i18n';

export const DeliverScreen: React.FC = () => {
  const { items, isSavingRecord, settings, goBack, goHome, deliverItem, navigate } = useHando();
  const isDark = settings.theme === 'dark';
  const lang = settings.screenLanguage;

  const readyItems = useMemo(() => items.filter((it) => it.status === 'ready'), [items]);
  const [selectedId, setSelectedId] = useState<string>(readyItems[0]?.id ?? '');
  const [receivedChecked, setReceivedChecked] = useState(false);

  const activeSelectedId = readyItems.some((it) => it.id === selectedId)
    ? selectedId
    : readyItems[0]?.id ?? '';

  return (
    <div className="flex-1 flex flex-col gap-3.5 px-5 pt-7 pb-5 overflow-hidden">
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
          <div className="font-doto font-black text-[28px]">{t(lang, 'deliverTitle')}</div>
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
        {t(lang, 'deliverSubtitle')}
      </div>

      <div className="hando-screen-flow flex flex-col gap-2.5 pr-0.5">
        {readyItems.length === 0 ? (
          <div
            className={`rounded-[24px] p-6 text-center flex flex-col gap-3 ${
              isDark ? 'hando-card-dark text-[#b9b9c0]' : 'hando-card-light text-[#5f5f67]'
            }`}
          >
            <div className="text-sm">{t(lang, 'noReadyItems')}</div>
            <button
              type="button"
              onClick={() => navigate('lookup')}
              className="h-11 px-5 rounded-full bg-[#d71921] text-white font-bold text-sm self-center cursor-pointer hando-tap"
            >
              {t(lang, 'markReadyInAsk')}
            </button>
          </div>
        ) : (
          readyItems.map((item) => {
            const isSelected = activeSelectedId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedId(item.id)}
                className={`w-full text-left rounded-[24px] px-4 py-3.5 hando-tap cursor-pointer transition ${
                  isDark ? 'hando-card-dark text-white' : 'hando-card-light text-[#141416]'
                } ${isSelected ? '!border-[#d71921] ring-2 ring-[#d71921]' : ''}`}
              >
                <span
                  className={`flex justify-between text-xs ${
                    isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'
                  }`}
                >
                  <span>{item.tagCode}</span>
                  <span className={isDark ? 'text-white font-semibold' : 'text-[#141416] font-semibold'}>
                    {item.charge ? `◉ Ready · ₹${item.charge.toLocaleString('en-IN')}` : '◉ Ready'}
                  </span>
                </span>
                <span className="block text-[18px] font-bold mt-1">{item.product}</span>
                <span
                  className={`block text-sm ${
                    isDark ? 'text-[#cfcfd5]' : 'text-[#3a3a40]'
                  }`}
                >
                  {item.customerName} · {item.reason}
                </span>
              </button>
            );
          })
        )}
      </div>

      {readyItems.length > 0 && (
        <>
          <label
            className={`flex items-center gap-3.5 rounded-[24px] p-4 cursor-pointer min-h-[44px] ${
              isDark ? 'hando-card-dark' : 'hando-card-light'
            }`}
          >
            <input
              type="checkbox"
              checked={receivedChecked}
              onChange={(e) => setReceivedChecked(e.target.checked)}
              className="sr-only"
              aria-label="Customer has received the item"
            />
            <span
              aria-hidden="true"
              className={`shrink-0 w-8 h-8 rounded-[10px] border-2 flex items-center justify-center font-bold text-lg transition-transform ${
                receivedChecked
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
            {t(lang, 'customerReceivedCheck')}
          </span>
          <span
            className={`block text-xs mt-0.5 ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}
          >
            {t(lang, 'customerReceivedSub')}
          </span>
        </span>
      </label>

      {!receivedChecked && (
        <div
          className={`text-xs text-center ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}
        >
          {t(lang, 'tickToEnable')}
        </div>
      )}
    </>
  )}

      <div className="flex gap-2.5 pt-1">
        <button
          type="button"
          onClick={() => goBack('main')}
          className={`flex-1 h-16 rounded-full flex items-center justify-center font-medium hando-tap cursor-pointer ${
            isDark
              ? 'bg-white/8 border border-white/20 text-white'
              : 'bg-white/80 border border-black/15 text-[#141416]'
          }`}
        >
          {t(lang, 'notNow')}
        </button>

        {receivedChecked && activeSelectedId ? (
          <button
            type="button"
            onClick={() => void deliverItem(activeSelectedId)}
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
              <span>{t(lang, 'confirmDelivery')} ✓</span>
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
            {t(lang, 'confirmDelivery')}
          </button>
        )}
      </div>
    </div>
  );
};
