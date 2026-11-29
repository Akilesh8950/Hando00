import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDownToLine, ArrowUpFromLine, Mic, Wifi, WifiOff } from 'lucide-react';
import { VoiceApiNotice } from '../VoiceApiNotice';
import { useHando } from '../../context/HandoContext';
import { t } from '../../utils/i18n';

type FilterTab = 'all' | 'due_today' | 'ready';

export const MainScreen: React.FC = () => {
  const {
    items,
    shopProfile,
    settings,
    navigate,
    startListening,
    openLookup,
    openHandoverForItem,
    showToast,
  } = useHando();

  const isDark = settings.theme === 'dark';
  const lang = settings.screenLanguage;
  const [filter, setFilter] = useState<FilterTab>('all');

  const [isOnline, setIsOnline] = useState<boolean>(() => {
    return typeof navigator !== 'undefined' ? navigator.onLine : true;
  });
  const [justReconnected, setJustReconnected] = useState<boolean>(false);

  useEffect(() => {
    let timer: number | undefined;

    const handleOnline = () => {
      setIsOnline(true);
      setJustReconnected(true);
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        setJustReconnected(false);
      }, 3500);
    };

    const handleOffline = () => {
      setIsOnline(false);
      setJustReconnected(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    if (typeof navigator !== 'undefined') {
      setIsOnline(navigator.onLine);
    }

    return () => {
      if (timer) window.clearTimeout(timer);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const activeItems = useMemo(
    () => items.filter((it) => it.status !== 'delivered'),
    [items]
  );

  const dueTodayCount = useMemo(
    () => activeItems.filter((it) => it.dueToday && it.status !== 'ready').length,
    [activeItems]
  );

  const filteredItems = useMemo(() => {
    if (filter === 'due_today') {
      return activeItems.filter((it) => it.dueToday && it.status !== 'ready');
    }
    if (filter === 'ready') {
      return activeItems.filter((it) => it.status === 'ready');
    }
    return activeItems;
  }, [activeItems, filter]);

  const formatTwoDigits = (n: number) => String(n).padStart(2, '0');

  const getStatusDisplay = (item: typeof activeItems[number]) => {
    if (item.status === 'pending_handover') {
      return {
        text: `⏳ ${t(lang, 'pendingHandover')}`,
        colorClass: isDark ? 'text-[#ff8a84] font-semibold' : 'text-[#c0141c] font-semibold',
      };
    }
    if (item.status === 'on_hold') {
      return {
        text: `✕ ${t(lang, 'onHold')} · ${item.declineReason || 'Review'}`,
        colorClass: isDark ? 'text-[#ff8a84]' : 'text-[#b51219]',
      };
    }
    if (item.status === 'ready') {
      return {
        text: item.charge
          ? `◉ ${t(lang, 'readyTab')} · ₹${item.charge.toLocaleString('en-IN')}`
          : `◉ ${t(lang, 'readyForPickup')}`,
        colorClass: isDark ? 'text-white font-semibold' : 'text-[#141416] font-semibold',
      };
    }
    if (item.dueToday) {
      return {
        text: `● ${item.updateBy}`,
        colorClass: isDark ? 'text-[#ff8a84]' : 'text-[#c0141c]',
      };
    }
    return {
      text: `○ ${item.updateBy}`,
      colorClass: isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]',
    };
  };

  return (
    <div className="relative flex-1 flex flex-col gap-3.5 px-5 pt-7 overflow-hidden">
      {/* Header */}
      <div className="flex justify-between items-center shrink-0">
        <img
          src={
            isDark
              ? '/assets/aistudio/7167f546b0c8abb1cbfd90c962cc1b60_ce6fa362.png'
              : '/assets/aistudio/08b701fcf6f475e2a3600da5782c7f08_569d0c24.png'
          }
          alt="Hando"
          className="w-[170px] h-[40px] object-contain object-left"
        />

        <div className="flex items-center gap-2">
          {/* Subtle Online/Offline Status Indicator */}
          {!isOnline ? (
            <button
              type="button"
              onClick={() => showToast(t(lang, 'offlineModeDesc'))}
              aria-label="Offline status"
              title="You are currently offline. Changes are saved locally and will sync when reconnected."
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border shadow-xs transition-all duration-200 cursor-pointer hando-tap ${
                isDark
                  ? 'bg-amber-500/15 border-amber-500/35 text-amber-300 hover:bg-amber-500/25'
                  : 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
              }`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse shrink-0" />
              <WifiOff className="w-3.5 h-3.5 shrink-0 text-amber-500" />
              <span className="text-[11px] font-bold tracking-wide uppercase">
                {t(lang, 'offline')}
              </span>
            </button>
          ) : justReconnected ? (
            <button
              type="button"
              onClick={() => showToast(t(lang, 'onlineModeDesc'))}
              aria-label="Back online status"
              title="Back online. Records are synchronizing with the cloud."
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border shadow-xs transition-all duration-200 cursor-pointer hando-tap ${
                isDark
                  ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300 hover:bg-emerald-500/25'
                  : 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
              }`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
              <Wifi className="w-3.5 h-3.5 shrink-0 text-emerald-500" />
              <span className="text-[11px] font-bold tracking-wide uppercase">
                {t(lang, 'online')}
              </span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => navigate('settings')}
            aria-label="Settings"
            className={`w-11 h-11 rounded-full font-bold text-sm flex items-center justify-center hando-tap cursor-pointer border ${
              isDark
                ? 'border-white/20 bg-white/8 text-white'
                : 'border-black/15 bg-white/75 text-[#141416]'
            }`}
          >
            {shopProfile.initials}
          </button>
        </div>
      </div>

      <VoiceApiNotice isDark={isDark} showSignIn />

      {/* KPI Summary Cards */}
      <div className="flex gap-2.5 shrink-0">
        <button
          type="button"
          onClick={() => setFilter('all')}
          className={`flex-1 rounded-[24px] px-4 py-3.5 text-left hando-tap cursor-pointer ${
            isDark ? 'hando-card-dark text-white' : 'hando-card-light text-[#141416]'
          }`}
        >
          <div className="font-doto font-black text-[44px] leading-none">
            {formatTwoDigits(activeItems.length)}
          </div>
          <div className={`text-[13px] mt-1 ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
            {t(lang, 'itemsAtCounter')}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFilter('due_today')}
          className="flex-1 rounded-[24px] px-4 py-3.5 text-left bg-[#d71921] text-white hando-tap cursor-pointer shadow-md"
        >
          <div className="font-doto font-black text-[44px] leading-none">
            {formatTwoDigits(dueTodayCount)}
          </div>
          <div className="text-[13px] mt-1 text-white/95">{t(lang, 'dueToday')}</div>
        </button>
      </div>

      {/* Primary Action Triggers */}
      <div className="flex gap-2.5 shrink-0">
        <button
          type="button"
          onClick={() => startListening(null)}
          className={`flex-1 h-16 rounded-[32px] px-3.5 flex items-center gap-2.5 text-left hando-tap cursor-pointer ${
            isDark ? 'hando-card-dark text-white' : 'hando-card-light text-[#141416]'
          }`}
        >
          <span className="shrink-0 w-[38px] h-[38px] rounded-full bg-[#d71921] text-white flex items-center justify-center">
            <ArrowDownToLine className="w-5 h-5" />
          </span>
          <span className="leading-[1.15] min-w-0">
            <span className="block text-[15px] font-bold truncate">{t(lang, 'receive')}</span>
            <span
              className={`block text-[11px] truncate ${
                isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'
              }`}
            >
              {t(lang, 'fromCustomer')}
            </span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => navigate('deliver')}
          className={`flex-1 h-16 rounded-[32px] px-3.5 flex items-center gap-2.5 text-left hando-tap cursor-pointer ${
            isDark ? 'hando-card-dark text-white' : 'hando-card-light text-[#141416]'
          }`}
        >
          <span
            className={`shrink-0 w-[38px] h-[38px] rounded-full flex items-center justify-center ${
              isDark ? 'bg-white text-[#08080a]' : 'bg-[#141416] text-white'
            }`}
          >
            <ArrowUpFromLine className="w-5 h-5" />
          </span>
          <span className="leading-[1.15] min-w-0">
            <span className="block text-[15px] font-bold truncate">{t(lang, 'deliver')}</span>
            <span
              className={`block text-[11px] truncate ${
                isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'
              }`}
            >
              {t(lang, 'backToCustomer')}
            </span>
          </span>
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex gap-2 text-[13px] shrink-0">
        {(
          [
            { id: 'all', label: t(lang, 'all') },
            { id: 'due_today', label: t(lang, 'dueTodayTab') },
            { id: 'ready', label: t(lang, 'readyTab') },
          ] as Array<{ id: FilterTab; label: string }>
        ).map((tab) => {
          const isActive = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`h-11 rounded-full px-[18px] cursor-pointer hando-tap transition ${
                isActive
                  ? isDark
                    ? 'bg-white text-[#08080a] font-bold border-0'
                    : 'bg-[#141416] text-white font-bold border-0'
                  : isDark
                  ? 'bg-[#141417] border border-white/20 text-white font-medium'
                  : 'bg-white/75 border border-black/15 text-[#141416] font-medium'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Item Cards List */}
      <div className="hando-screen-flow flex flex-col gap-3 pb-[126px]">
        {filteredItems.length === 0 ? (
          <div
            className={`rounded-[24px] p-6 text-center text-sm flex flex-col items-center gap-3 ${
              isDark ? 'hando-card-dark text-[#b9b9c0]' : 'hando-card-light text-[#5f5f67]'
            }`}
          >
            <div>
              {activeItems.length === 0
                ? t(lang, 'emptyCounterHint')
                : t(lang, 'emptyFilterHint')}
            </div>
            <button
              type="button"
              onClick={() => startListening(null)}
              className="h-11 px-5 rounded-full bg-[#d71921] text-white font-bold text-xs flex items-center gap-2 hando-tap cursor-pointer border-0"
            >
              <Mic className="w-4 h-4" />
              <span>{t(lang, 'receiveByVoice')}</span>
            </button>
          </div>
        ) : (
          filteredItems.map((item) => {
            const st = getStatusDisplay(item);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() =>
                  item.status === 'on_hold' || item.status === 'pending_handover'
                    ? openHandoverForItem(item.id)
                    : openLookup(item.id)
                }
                className={`w-full text-left rounded-[24px] p-4 hando-tap cursor-pointer shrink-0 ${
                  isDark ? 'hando-card-dark text-white' : 'hando-card-light text-[#141416]'
                }`}
              >
                <div className="flex justify-between items-center text-xs">
                  <span className={isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}>
                    {item.tagCode}
                  </span>
                  <span className={st.colorClass}>{st.text}</span>
                </div>
                <div className="text-[18px] font-bold mt-1.5 leading-snug">{item.product}</div>
                <div
                  className={`text-sm mt-0.5 truncate ${
                    isDark ? 'text-[#cfcfd5]' : 'text-[#3a3a40]'
                  }`}
                >
                  {item.customerName} · {item.reason}
                </div>
              </button>
            );
          })
        )}
      </div>

      {/* Floating Glassmorphic Bottom Dock */}
      <div
        className={`fixed left-5 right-5 bottom-[22px] h-[92px] rounded-[46px] px-3.5 flex items-center justify-between z-20 ${
          isDark ? 'hando-dock-dark' : 'hando-dock-light'
        }`}
      >
        <button
          type="button"
          onClick={() => openLookup()}
          className="w-[76px] h-14 flex items-center justify-center text-sm font-medium cursor-pointer bg-transparent border-0 text-inherit hando-tap"
        >
          {t(lang, 'ask')}
        </button>

        <button
          type="button"
          onClick={() => startListening(null)}
          aria-label="Add item by voice"
          className="w-[72px] h-[72px] rounded-full bg-[#d71921] text-white flex items-center justify-center hando-pulse-ring hando-tap cursor-pointer shadow-[inset_0_2px_0_rgba(255,255,255,0.35)] border-0"
        >
          <Mic className="w-[30px] h-[30px]" />
        </button>

        <button
          type="button"
          onClick={() => navigate('customers')}
          className="w-[76px] h-14 flex items-center justify-center text-sm font-medium cursor-pointer bg-transparent border-0 text-inherit hando-tap"
        >
          {t(lang, 'people')}
        </button>
      </div>
    </div>
  );
};
