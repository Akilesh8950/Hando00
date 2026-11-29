import React from 'react';
import { useHando } from '../../context/HandoContext';
import { t } from '../../utils/i18n';

const TERMS_SECTIONS = [
  {
    title: '1. SERVICE',
    body: 'Hando records items handed over at your counter using voice and text.',
  },
  {
    title: '2. YOUR ACCOUNT',
    body: 'Your account is linked to your Google sign-in. Mobile OTP login is coming soon. Never share your session or account access.',
  },
  {
    title: '3. VOICE RECORDINGS',
    body: 'The app processes your speech to create entries. Check each entry before saving.',
  },
  {
    title: '4. CUSTOMER INFORMATION',
    body: 'Collect only the details needed for the work, and tell customers why you record them.',
  },
  {
    title: '5. BACKUP AND RESTORE',
    body: 'Entries backed up to your account can be restored after reinstalling. Entries not yet backed up may be lost.',
  },
  {
    title: '6. YOUR RESPONSIBILITY',
    body: 'Hando is a record-keeping aid. The shop remains responsible for items left in its care.',
  },
  {
    title: '7. DELETION',
    body: 'You may ask for your account and records to be deleted.',
  },
  {
    title: '8. CONTACT',
    body: 'Hando Counter Technologies, Bengaluru · support@hando.app',
  },
];

export const TermsScreen: React.FC = () => {
  const { settings, termsOrigin, navigate } = useHando();
  const isDark = settings.theme === 'dark';
  const lang = settings.screenLanguage;

  const handleBack = () => {
    navigate(termsOrigin === 'signup' ? 'signup' : 'login');
  };

  return (
    <div className="flex-1 flex flex-col gap-3.5 px-5 pt-7 pb-5 overflow-hidden">
      <div className="flex justify-between items-center">
        <div className="flex items-center gap-2.5">
          <img
            src={
              isDark
                ? '/assets/aistudio/ea15e6599af2a70c35e22e0188bb83ed_a614474e.png'
                : '/assets/aistudio/976d5d1a66327d88502dca8968a74796_d275cd44.png'
            }
            alt="Hando"
            className="w-[34px] h-[33px] object-contain"
          />
          <div className="font-doto font-black text-[28px]">{t(lang, 'termsHeader')}</div>
        </div>
        <button
          type="button"
          onClick={handleBack}
          className="h-11 px-2 flex items-center text-sm font-medium cursor-pointer bg-transparent border-0 text-inherit"
        >
          {t(lang, 'back')}
        </button>
      </div>

      <div
        tabIndex={0}
        className={`hando-screen-flow p-4 font-terms flex flex-col gap-1.5 border ${
          isDark
            ? 'border-[#8a8a92] bg-[#101013] text-white'
            : 'border-[#8a8a92] bg-white text-[#141416]'
        }`}
      >
        <h1 className="m-0 text-base font-bold text-center underline">{t(lang, 'termsDocTitle')}</h1>
        <div className="text-xs text-center mb-1.5 opacity-75">
          {t(lang, 'termsEffective')}
        </div>
        {TERMS_SECTIONS.map((sec) => (
          <div key={sec.title} className="mb-1.5">
            <h2 className="m-0 text-sm font-bold">{sec.title}</h2>
            <p className="m-0 text-[13px] leading-[1.45] opacity-90">{sec.body}</p>
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={handleBack}
        className="h-16 flex-none rounded-full bg-[#d71921] text-white flex items-center justify-center font-bold text-[17px] hando-tap cursor-pointer"
      >
        {termsOrigin === 'signup' ? t(lang, 'backToSignup') : t(lang, 'backToLogin')}
      </button>
    </div>
  );
};
