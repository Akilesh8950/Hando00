import React, { useMemo, useState } from 'react';
import { Home, Plus } from 'lucide-react';
import { useHando } from '../../context/HandoContext';
import { matchCustomerFuzzy } from '../../utils/fuzzyMatch';
import { t } from '../../utils/i18n';

export const CustomersScreen: React.FC = () => {
  const { customers, items, settings, navigate, goHome, openCustomerProfile } = useHando();
  const isDark = settings.theme === 'dark';
  const lang = settings.screenLanguage;
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    if (!search.trim()) return customers;
    return customers
      .map((c) => ({ c, score: matchCustomerFuzzy(c, search) }))
      .filter((x) => x.score > 0.5)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.c);
  }, [customers, search]);

  const getCustomerSummary = (customerId: string) => {
    const custItems = items.filter((it) => it.customerId === customerId && it.status !== 'delivered');
    const readyCount = custItems.filter((it) => it.status === 'ready').length;
    const openCount = custItems.length - readyCount;

    if (readyCount > 0 && openCount > 0) {
      return `${readyCount} ready · ${openCount} open`;
    }
    if (readyCount > 0) {
      return `${readyCount} ready`;
    }
    if (openCount > 0) {
      return openCount === 1 ? '1 item open' : `${openCount} items open`;
    }
    return 'no open items';
  };

  return (
    <div className="relative flex-1 flex flex-col gap-3.5 px-5 pt-7 overflow-hidden">
      <div className="flex justify-between items-center shrink-0 gap-2">
        <div className="font-doto font-black text-[28px]">{t(lang, 'customers')}</div>
        <button
          type="button"
          onClick={goHome}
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

      <input
        aria-label="Search customers"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder={t(lang, 'searchCustomersPlaceholder')}
        className={`h-[52px] shrink-0 rounded-full px-5 text-[15px] outline-none focus:ring-2 focus:ring-[#d71921] ${
          isDark
            ? 'hando-card-dark text-white placeholder:text-white/45'
            : 'hando-card-light text-[#141416] placeholder:text-black/45'
        }`}
      />

      <div className="hando-screen-flow flex flex-col gap-3 pb-28">
        {filtered.length === 0 ? (
          <div
            className={`rounded-[24px] p-6 text-center text-sm ${
              isDark ? 'hando-card-dark text-[#b9b9c0]' : 'hando-card-light text-[#5f5f67]'
            }`}
          >
            {customers.length === 0
              ? t(lang, 'noCustomersYet')
              : t(lang, 'noMatchingCustomers')}
          </div>
        ) : (
          filtered.map((c) => {
            const summary = getCustomerSummary(c.id);
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => openCustomerProfile(c.id)}
                className={`w-full text-left flex items-center gap-3 rounded-[24px] p-3.5 hando-tap cursor-pointer shrink-0 ${
                  isDark ? 'hando-card-dark text-white' : 'hando-card-light text-[#141416]'
                }`}
              >
                <span
                  className={`shrink-0 w-[46px] h-[46px] rounded-full border border-dashed flex items-center justify-center font-doto font-black ${
                    isDark ? 'border-[#8a8a92]' : 'border-[#7a7a82]'
                  }`}
                >
                  {c.initials}
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block font-bold text-base truncate">{c.name}</span>
                  <span
                    className={`block text-[13px] truncate ${
                      isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'
                    }`}
                  >
                    {c.maskedPhone} · {summary}
                  </span>
                </span>
                {c.isNew && (
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-xl bg-[#d71921] text-white shrink-0">
                    NEW
                  </span>
                )}
              </button>
            );
          })
        )}
      </div>

      {/* Add New Customer FAB */}
      <button
        type="button"
        onClick={() => navigate('new_customer')}
        aria-label="Add new customer"
        className="fixed right-6 bottom-7 w-[72px] h-[72px] rounded-full bg-[#d71921] text-white flex items-center justify-center shadow-[0_10px_24px_rgba(0,0,0,0.35)] hando-tap cursor-pointer border-0"
      >
        <Plus className="w-8 h-8 stroke-[2.4]" />
      </button>
    </div>
  );
};
