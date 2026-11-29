import React, { useEffect, useState } from 'react';
import { AlertCircle, Clock, Loader2 } from 'lucide-react';
import { VoiceApiNotice } from '../VoiceApiNotice';
import { useHando } from '../../context/HandoContext';
import { t } from '../../utils/i18n';

export const LoginScreen: React.FC = () => {
  const {
    settings,
    isAuthBusy,
    authError,
    clearAuthError,
    navigate,
    signInWithGoogle,
    setTermsOrigin,
    setLanguageOrigin,
    showToast,
  } = useHando();
  const isDark = settings.theme === 'dark';
  const lang = settings.screenLanguage;

  const [agreed, setAgreed] = useState(true);

  useEffect(() => {
    clearAuthError();
  }, [clearAuthError]);

  const handleGoogleSignIn = async () => {
    if (!agreed) {
      showToast(t(lang, 'acceptTermsToast'));
      return;
    }
    await signInWithGoogle();
  };

  return (
    <div className="flex-1 flex flex-col gap-3.5 px-5 pt-7 pb-5 overflow-y-auto hando-scroll">
      <div className="flex items-center justify-between mt-2">
        <img
          src={
            isDark
              ? '/assets/aistudio/7167f546b0c8abb1cbfd90c962cc1b60_ce6fa362.png'
              : '/assets/aistudio/08b701fcf6f475e2a3600da5782c7f08_569d0c24.png'
          }
          alt="Hando"
          className="w-[204px] h-[48px] object-contain object-left"
        />
        <button
          type="button"
          onClick={() => {
            setLanguageOrigin('signup');
            navigate('language');
          }}
          aria-label="Choose language"
          className={`h-11 px-4 rounded-full text-sm font-medium border flex items-center justify-center hando-tap cursor-pointer ${
            isDark
              ? 'border-white/25 text-white bg-white/6'
              : 'border-black/20 text-[#141416] bg-white/70'
          }`}
        >
          अ / A
        </button>
      </div>

      <h1 className="text-[22px] font-bold leading-snug mt-1">
        {t(lang, 'loginTitle')}
      </h1>
      <p className={`text-[13px] leading-snug ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
        {t(lang, 'loginSubtitle')}
      </p>

      <VoiceApiNotice isDark={isDark} />

      {/* Live Google Sign-In */}
      <button
        type="button"
        onClick={handleGoogleSignIn}
        disabled={isAuthBusy}
        className="h-[56px] rounded-full bg-[#d71921] text-white font-bold text-base flex items-center justify-center gap-2.5 hando-tap cursor-pointer shadow-lg border-0 disabled:opacity-60"
      >
        {isAuthBusy ? (
          <>
            <Loader2 className="w-5 h-5 animate-spin" />
            <span>{t(lang, 'signingIn')}</span>
          </>
        ) : (
          <span>{t(lang, 'continueWithGoogle')}</span>
        )}
      </button>

      {authError && (
        <div className="rounded-2xl p-3 bg-[#d71921]/15 border border-[#d71921]/40 text-xs leading-relaxed flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-[#ff5a52] shrink-0 mt-0.5" />
          <div>{authError}</div>
        </div>
      )}

      {/* Mobile Login Coming Soon Card */}
      <div
        className={`rounded-[28px] p-[18px] flex flex-col gap-3 opacity-80 ${
          isDark ? 'hando-card-dark' : 'hando-card-light'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-bold flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-[#ff5a52]" />
            <span>{t(lang, 'mobileComingSoonTitle')}</span>
          </span>
          <span
            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
              isDark ? 'bg-white/12 text-white' : 'bg-black/10 text-[#141416]'
            }`}
          >
            {t(lang, 'mobileComingSoonBadge')}
          </span>
        </div>

        <p className={`text-xs leading-relaxed m-0 ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
          {t(lang, 'mobileComingSoonDesc')}
        </p>

        <div className="flex flex-col gap-1.5 pointer-events-none select-none opacity-55">
          <label
            htmlFor="login-mobile-disabled"
            className={`text-[12px] ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}
          >
            {t(lang, 'mobileNumber')}
          </label>
          <input
            id="login-mobile-disabled"
            type="tel"
            disabled
            value=""
            placeholder="+91 · Mobile login is coming soon"
            className={`h-[44px] rounded-[16px] px-4 text-sm font-medium outline-none ${
              isDark
                ? 'bg-white/6 border border-white/14 text-white placeholder:text-white/45'
                : 'bg-white/70 border border-black/12 text-[#141416] placeholder:text-black/45'
            }`}
          />
        </div>
      </div>

      {/* Terms and Services */}
      <div className="mt-auto flex flex-col gap-2 pt-2">
        <div className="flex items-center gap-2 text-[13px] flex-wrap">
          <input
            id="login-terms"
            type="checkbox"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
            className="w-[22px] h-[22px] accent-[#d71921] cursor-pointer"
          />
          <label htmlFor="login-terms" className="cursor-pointer">
            {t(lang, 'agreeTo')}
          </label>
          <button
            type="button"
            onClick={() => {
              setTermsOrigin('login');
              navigate('terms');
            }}
            className="underline font-bold cursor-pointer bg-transparent border-0 text-inherit p-0 h-11 flex items-center"
          >
            {t(lang, 'termsAndConditions')}
          </button>
        </div>

        <button
          type="button"
          onClick={() => navigate('signup')}
          className={`text-[13px] text-center py-1 cursor-pointer bg-transparent border-0 ${
            isDark ? 'text-[#b9b9c0] hover:text-white' : 'text-[#5f5f67] hover:text-black'
          }`}
        >
          {t(lang, 'newHereCreate')}
        </button>
      </div>
    </div>
  );
};
