import React, { useState } from 'react';
import { Home } from 'lucide-react';
import { useHando } from '../../context/HandoContext';
import { t } from '../../utils/i18n';

export const EditProfileScreen: React.FC = () => {
  const { shopProfile, settings, updateShopProfile, goBack, goHome, showToast } = useHando();
  const isDark = settings.theme === 'dark';
  const lang = settings.screenLanguage;

  const [ownerName, setOwnerName] = useState(shopProfile.ownerName);
  const [shopName, setShopName] = useState(shopProfile.shopName);
  const [phone, setPhone] = useState(shopProfile.phone);
  const [address, setAddress] = useState(shopProfile.address);
  const [landmark, setLandmark] = useState(shopProfile.landmark || '');
  const [note, setNote] = useState(shopProfile.note || '');

  const previewInitials = (() => {
    const parts = ownerName.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return shopProfile.initials;
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  })();

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateShopProfile({
      ownerName: ownerName.trim() || shopProfile.ownerName,
      shopName: shopName.trim() || shopProfile.shopName,
      phone: phone.trim() || shopProfile.phone,
      address: address.trim() || shopProfile.address,
      landmark: landmark.trim(),
      note: note.trim(),
      initials: previewInitials,
    });
    showToast('Shop profile updated');
    goBack('settings');
  };

  const inputClass = `h-[50px] rounded-[18px] px-[18px] text-base font-medium outline-none focus:ring-2 focus:ring-[#d71921] ${
    isDark
      ? 'bg-white/8 border border-white/18 text-white'
      : 'bg-white/80 border border-black/14 text-[#141416]'
  }`;

  return (
    <form
      onSubmit={handleSave}
      className="flex-1 flex flex-col gap-3 px-5 pt-7 pb-5 overflow-y-auto hando-scroll"
    >
      <div className="flex justify-between items-center gap-2">
        <div className="font-doto font-black text-[28px]">{t(lang, 'editProfileTitle')}</div>
        <div className="flex items-center gap-1.5 shrink-0">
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
            onClick={() => goBack('settings')}
            className="h-10 px-2 flex items-center text-sm font-medium cursor-pointer bg-transparent border-0 text-inherit"
          >
            {t(lang, 'cancel')}
          </button>
        </div>
      </div>

      <div className="flex flex-col items-center gap-1">
        <span className="w-[88px] h-[88px] rounded-full bg-[#d71921] text-white flex items-center justify-center font-doto font-black text-[34px]">
          {previewInitials}
        </span>
        <button
          type="button"
          onClick={() => showToast('Initials badge updates automatically from your name')}
          className="h-11 bg-transparent border-0 text-sm font-medium cursor-pointer text-inherit"
        >
          {t(lang, 'changePhoto')}
        </button>
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="ep-name" className={`text-[13px] ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
          {t(lang, 'yourName')}
        </label>
        <input
          id="ep-name"
          value={ownerName}
          onChange={(e) => setOwnerName(e.target.value)}
          className={inputClass}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="ep-mobile" className={`text-[13px] ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
          {t(lang, 'mobileUsedLogin')}
        </label>
        <input
          id="ep-mobile"
          type="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className={inputClass}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="ep-landmark" className={`text-[13px] ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
          {t(lang, 'landmarkLabel')}
        </label>
        <input
          id="ep-landmark"
          value={landmark}
          onChange={(e) => setLandmark(e.target.value)}
          placeholder="Near landmark, bus stop, market"
          className={inputClass}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="ep-note" className={`text-[13px] ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
          {t(lang, 'noteLabel')}
        </label>
        <input
          id="ep-note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Profile notes or instructions"
          className={inputClass}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="ep-shop" className={`text-[13px] ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
          {t(lang, 'shopName')}
        </label>
        <input
          id="ep-shop"
          value={shopName}
          onChange={(e) => setShopName(e.target.value)}
          className={inputClass}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="ep-addr" className={`text-[13px] ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
          {t(lang, 'shopAddress')}
        </label>
        <input
          id="ep-addr"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          className={inputClass}
        />
      </div>

      <button
        type="submit"
        className="mt-auto h-16 flex-none rounded-full bg-[#d71921] text-white flex items-center justify-center font-bold text-[17px] hando-tap cursor-pointer border-0"
      >
        {t(lang, 'saveChanges')}
      </button>
    </form>
  );
};
