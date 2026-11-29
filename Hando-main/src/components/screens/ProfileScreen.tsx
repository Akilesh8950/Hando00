import React, { useMemo, useState } from 'react';
import { Home, Loader2, Pencil, X } from 'lucide-react';
import { useHando } from '../../context/HandoContext';
import { t } from '../../utils/i18n';

export const ProfileScreen: React.FC = () => {
  const {
    customers,
    items,
    selectedCustomerId,
    settings,
    goBack,
    goHome,
    navigate,
    openCallSheet,
    openLookup,
    openHandoverForItem,
    startListening,
    updateCustomer,
    showToast,
  } = useHando();

  const isDark = settings.theme === 'dark';
  const lang = settings.screenLanguage;
  const customer = customers.find((c) => c.id === selectedCustomerId) ?? customers[0];

  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editLandmark, setEditLandmark] = useState('');
  const [editNote, setEditNote] = useState('');

  const handleStartEdit = () => {
    if (!customer) return;
    setEditName(customer.name);
    setEditPhone(customer.phone);
    setEditLandmark(customer.landmark || customer.area || '');
    setEditNote(customer.note || '');
    setIsEditing(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer) return;
    const cleanName = editName.trim();
    if (!cleanName) {
      showToast('Enter customer name');
      return;
    }
    setIsSaving(true);
    try {
      await updateCustomer(customer.id, {
        name: cleanName,
        phone: editPhone.trim() || customer.phone,
        area: editLandmark.trim() || customer.area,
        landmark: editLandmark.trim(),
        note: editNote.trim(),
      });
      setIsEditing(false);
    } finally {
      setIsSaving(false);
    }
  };

  const customerItems = useMemo(() => {
    if (!customer) return [];
    return items.filter(
      (it) =>
        it.customerId === customer.id ||
        it.customerName.toLowerCase() === customer.name.toLowerCase()
    );
  }, [customer, items]);

  if (!customer) {
    return (
      <div className="flex-1 flex flex-col gap-3.5 px-5 pt-7 pb-5">
        <div className="flex justify-between items-center shrink-0 gap-2">
          <div className="font-doto font-black text-[28px]">{t(lang, 'profileTitle')}</div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={goHome}
              aria-label={t(lang, 'home')}
              title={t(lang, 'home')}
              className={`w-10 h-10 rounded-full flex items-center justify-center hando-tap cursor-pointer border ${
                isDark
                  ? 'bg-white/8 border-white/20 text-white'
                  : 'bg-white/75 border-black/15 text-[#141416]'
              }`}
            >
              <Home className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => goBack('customers')}
              className="h-10 px-2 flex items-center text-sm font-medium cursor-pointer bg-transparent border-0 text-inherit"
            >
              {t(lang, 'back')}
            </button>
          </div>
        </div>
        <div
          className={`rounded-[24px] p-6 text-center flex flex-col items-center gap-3 ${
            isDark ? 'hando-card-dark text-[#b9b9c0]' : 'hando-card-light text-[#5f5f67]'
          }`}
        >
          <div className="text-sm">{t(lang, 'noCustomerSelected')}</div>
          <button
            type="button"
            onClick={() => navigate('new_customer')}
            className="h-11 px-5 rounded-full bg-[#d71921] text-white font-bold text-xs cursor-pointer hando-tap border-0"
          >
            {t(lang, 'addNewCustomer')}
          </button>
        </div>
      </div>
    );
  }

  const formatItemSubline = (item: typeof customerItems[number]) => {
    if (item.status === 'delivered') {
      return `#${item.tagNumber} · ${item.returnedLabel || 'Returned'}`;
    }
    if (item.status === 'ready') {
      return `#${item.tagNumber} · ${t(lang, 'readyTab')}${item.charge ? ` · ₹${item.charge}` : ''}`;
    }
    if (item.status === 'on_hold') {
      return `#${item.tagNumber} · ${t(lang, 'onHold')}`;
    }
    return `#${item.tagNumber} · ${item.status === 'in_repair' ? 'In repair' : 'Received'}`;
  };

  return (
    <div className="flex-1 flex flex-col gap-3.5 px-5 pt-7 pb-5 overflow-hidden">
      <div className="flex justify-between items-center shrink-0 gap-2">
        <div className="font-doto font-black text-[28px]">{t(lang, 'profileTitle')}</div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={goHome}
            aria-label={t(lang, 'home')}
            title={t(lang, 'home')}
            className={`w-10 h-10 rounded-full flex items-center justify-center hando-tap cursor-pointer border ${
              isDark
                ? 'bg-white/8 border-white/20 text-white'
                : 'bg-white/75 border-black/15 text-[#141416]'
            }`}
          >
            <Home className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => goBack('customers')}
            className="h-10 px-2 flex items-center text-sm font-medium cursor-pointer bg-transparent border-0 text-inherit"
          >
            {t(lang, 'back')}
          </button>
        </div>
      </div>

      {/* Avatar + Name */}
      <div className="flex flex-col items-center gap-2 py-1 shrink-0">
        <span className="w-24 h-24 rounded-full bg-[#d71921] text-white flex items-center justify-center font-doto font-black text-[36px]">
          {customer.initials}
        </span>
        <div className="text-2xl font-bold text-center">{customer.name}</div>
        <div className={`text-[13px] ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
          {customer.maskedPhone} · {customer.area}
        </div>
        {customer.note && (
          <div className={`text-xs text-center ${isDark ? 'text-[#cfcfd5]' : 'text-[#3a3a40]'}`}>
            {customer.note}
          </div>
        )}
      </div>

      {/* Call / Message / Edit buttons */}
      <div className="flex gap-2 shrink-0">
        <button
          type="button"
          onClick={() =>
            openCallSheet({
              name: customer.name,
              phone: customer.phone,
              mode: 'call',
            })
          }
          className={`flex-1 h-[48px] rounded-full font-medium text-sm cursor-pointer hando-tap ${
            isDark ? 'hando-card-dark text-white' : 'hando-card-light text-[#141416]'
          }`}
        >
          {t(lang, 'callBtn')}
        </button>
        <button
          type="button"
          onClick={() =>
            openCallSheet({
              name: customer.name,
              phone: customer.phone,
              mode: 'message',
            })
          }
          className={`flex-1 h-[48px] rounded-full font-medium text-sm cursor-pointer hando-tap ${
            isDark ? 'hando-card-dark text-white' : 'hando-card-light text-[#141416]'
          }`}
        >
          {t(lang, 'messageBtn')}
        </button>
        <button
          type="button"
          onClick={handleStartEdit}
          className={`px-3.5 h-[48px] rounded-full font-medium text-sm cursor-pointer hando-tap flex items-center gap-1.5 ${
            isDark ? 'hando-card-dark text-white' : 'hando-card-light text-[#141416]'
          }`}
        >
          <Pencil className="w-3.5 h-3.5" />
          <span>{t(lang, 'editProfileBtn')}</span>
        </button>
      </div>

      <div className={`text-[13px] shrink-0 ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
        {t(lang, 'itemsFromCustomer')}
      </div>

      {/* Customer's Items */}
      <div className="hando-screen-flow flex flex-col gap-2.5 pr-0.5">
        {customerItems.length === 0 ? (
          <div
            className={`rounded-[22px] px-[18px] py-4 text-sm text-center ${
              isDark ? 'hando-card-dark text-[#b9b9c0]' : 'hando-card-light text-[#5f5f67]'
            }`}
          >
            {t(lang, 'noItemsYet')}
          </div>
        ) : (
          customerItems.map((item) => {
            const isActive = item.status !== 'delivered';
            return (
              <button
                key={item.id}
                type="button"
                onClick={() =>
                  item.status === 'on_hold' || item.status === 'pending_handover'
                    ? openHandoverForItem(item.id)
                    : openLookup(item.id)
                }
                className={`w-full text-left rounded-[22px] px-[18px] py-3.5 hando-tap cursor-pointer shrink-0 ${
                  isDark ? 'hando-card-dark text-white' : 'hando-card-light text-[#141416]'
                }`}
              >
                <div className="font-bold text-base">{item.product}</div>
                <div
                  className={`text-[13px] mt-0.5 ${
                    isActive
                      ? isDark
                        ? 'text-[#ff8a84]'
                        : 'text-[#c0141c]'
                      : isDark
                      ? 'text-[#b9b9c0]'
                      : 'text-[#5f5f67]'
                  }`}
                >
                  {formatItemSubline(item)}
                </div>
              </button>
            );
          })
        )}
      </div>

      <button
        type="button"
        onClick={() => startListening(customer)}
        className="mt-auto h-16 flex-none rounded-full bg-[#d71921] text-white flex items-center justify-center font-bold text-[17px] hando-tap cursor-pointer border-0"
      >
        {t(lang, 'addItemByVoice')}
      </button>

      {/* Edit Customer Profile Modal */}
      {isEditing && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end p-4"
          onClick={() => !isSaving && setIsEditing(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-h-[90%] rounded-[28px] p-5 flex flex-col gap-3 shadow-2xl overflow-hidden ${
              isDark
                ? 'bg-[#141418] border border-white/20 text-white'
                : 'bg-white border border-black/15 text-[#141416]'
            }`}
          >
            <div className="flex items-center justify-between shrink-0">
              <div className="font-doto font-black text-xl">{t(lang, 'editProfileTitle')}</div>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => setIsEditing(false)}
                aria-label="Close edit profile modal"
                className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer ${
                  isDark ? 'bg-white/10 text-white' : 'bg-black/8 text-[#141416]'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="flex-1 min-h-0 overflow-y-auto hando-scroll flex flex-col gap-3 pr-0.5">
              <div className="flex flex-col gap-1.5">
                <label className={`text-[13px] ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
                  {t(lang, 'nameLabel')}
                </label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder={t(lang, 'customerFullName')}
                  className={`h-11 rounded-xl px-3.5 text-sm outline-none focus:ring-2 focus:ring-[#d71921] ${
                    isDark ? 'bg-white/8 border border-white/18 text-white' : 'bg-[#f4f4f0] border border-black/12 text-[#141416]'
                  }`}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className={`text-[13px] ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
                  {t(lang, 'mobileNumber')}
                </label>
                <input
                  type="tel"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  placeholder={t(lang, 'tenDigitNumber')}
                  className={`h-11 rounded-xl px-3.5 text-sm outline-none focus:ring-2 focus:ring-[#d71921] ${
                    isDark ? 'bg-white/8 border border-white/18 text-white' : 'bg-[#f4f4f0] border border-black/12 text-[#141416]'
                  }`}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className={`text-[13px] ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
                  {t(lang, 'landmarkLabel')} ({t(lang, 'areaLandmark')})
                </label>
                <input
                  type="text"
                  value={editLandmark}
                  onChange={(e) => setEditLandmark(e.target.value)}
                  placeholder="Landmark (e.g. Near bus stand, Clock Tower)"
                  className={`h-11 rounded-xl px-3.5 text-sm outline-none focus:ring-2 focus:ring-[#d71921] ${
                    isDark ? 'bg-white/8 border border-white/18 text-white' : 'bg-[#f4f4f0] border border-black/12 text-[#141416]'
                  }`}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className={`text-[13px] ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
                  {t(lang, 'noteLabel')}
                </label>
                <input
                  type="text"
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                  placeholder="Profile note or preferences"
                  className={`h-11 rounded-xl px-3.5 text-sm outline-none focus:ring-2 focus:ring-[#d71921] ${
                    isDark ? 'bg-white/8 border border-white/18 text-white' : 'bg-[#f4f4f0] border border-black/12 text-[#141416]'
                  }`}
                />
              </div>

              <div className="flex gap-2 pt-2 mt-auto">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => setIsEditing(false)}
                  className={`flex-1 h-12 rounded-xl text-sm font-medium cursor-pointer border ${
                    isDark ? 'bg-white/8 border-white/20 text-white' : 'bg-[#f4f4f0] border-black/15 text-[#141416]'
                  }`}
                >
                  {t(lang, 'cancel')}
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="flex-1 h-12 rounded-xl bg-[#d71921] text-white font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer hando-tap border-0"
                >
                  {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <span>{t(lang, 'saveChanges')}</span>}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
