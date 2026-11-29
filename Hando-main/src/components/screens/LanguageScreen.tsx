import React from 'react';
import { Home } from 'lucide-react';
import { useHando } from '../../context/HandoContext';
import { ScreenLanguageCode, VoiceLanguageCode } from '../../types/hando';
import { MORE_SOON_LANGUAGES, SCREEN_LANGUAGES, t } from '../../utils/i18n';

const LAUNCH_VOICE_OPTIONS: Array<{
  code: VoiceLanguageCode;
  label: string;
  sublabel: string;
}> = [
  { code: 'hi', label: 'Hindi', sublabel: 'हिन्दी' },
  { code: 'en', label: 'English', sublabel: 'Indian English' },
  { code: 'ta', label: 'Tamil', sublabel: 'தமிழ்' },
  { code: 'hinglish', label: 'Hinglish', sublabel: 'Mixed Hindi + Eng' },
  { code: 'tanglish', label: 'Tanglish', sublabel: 'Mixed Tamil + Eng' },
];

export const LanguageScreen: React.FC = () => {
  const {
    isAuthenticated,
    settings,
    languageOrigin,
    setScreenLanguage,
    toggleVoiceLanguage,
    navigate,
    goHome,
    showToast,
  } = useHando();
  const isDark = settings.theme === 'dark';
  const lang = settings.screenLanguage;

  const handleBack = () => {
    navigate(languageOrigin === 'signup' ? 'signup' : 'settings');
  };

  const handleSave = () => {
    showToast(t(lang, 'languageSavedToast'));
    handleBack();
  };

  return (
    <div className="flex-1 flex flex-col gap-3.5 px-5 pt-7 pb-5 overflow-hidden">
      <div className="flex justify-between items-center gap-2">
        <div className="font-doto font-black text-[28px]">{t(lang, 'language')}</div>
        <div className="flex items-center gap-1.5 shrink-0">
          {isAuthenticated && (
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
          )}
          <button
            type="button"
            onClick={handleBack}
            className="h-10 px-2 flex items-center text-sm font-medium cursor-pointer bg-transparent border-0 text-inherit"
          >
            {t(lang, 'back')}
          </button>
        </div>
      </div>

      <div className="hando-screen-flow flex flex-col gap-3.5 pr-0.5">
        <div className={`text-[13px] ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
          {t(lang, 'screenLangPrompt')}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {SCREEN_LANGUAGES.map((opt) => {
            const active = opt.supportedAtLaunch && settings.screenLanguage === opt.code;
            return (
              <button
                key={opt.code}
                type="button"
                onClick={() => {
                  if (!opt.supportedAtLaunch) {
                    showToast(`${opt.label} (${opt.nativeLabel}) will be available soon`);
                    return;
                  }
                  setScreenLanguage(opt.code as ScreenLanguageCode);
                }}
                className={`relative h-[52px] rounded-full px-3 flex flex-col items-center justify-center font-bold transition hando-tap cursor-pointer ${
                  active
                    ? 'bg-[#d71921] text-white border border-[#d71921]'
                    : opt.supportedAtLaunch
                    ? isDark
                      ? 'hando-card-dark text-white'
                      : 'hando-card-light text-[#141416]'
                    : isDark
                    ? 'bg-white/4 border border-dashed border-white/15 text-white/45'
                    : 'bg-black/4 border border-dashed border-black/15 text-black/45'
                }`}
              >
                <span className="text-[15px] leading-tight">{opt.nativeLabel}</span>
                {!opt.supportedAtLaunch && (
                  <span className="text-[10px] font-medium tracking-wide uppercase opacity-80">
                    {t(lang, 'availableSoon')}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className={`text-[13px] pt-1 ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
          {t(lang, 'iSpeakInPrompt')}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {LAUNCH_VOICE_OPTIONS.map((opt) => {
            const selected = settings.voiceLanguages.includes(opt.code);
            return (
              <button
                key={opt.code}
                type="button"
                onClick={() => toggleVoiceLanguage(opt.code)}
                className={`h-[52px] rounded-full px-3 flex flex-col items-center justify-center hando-tap cursor-pointer ${
                  selected
                    ? 'bg-[#d71921] text-white border border-[#d71921]'
                    : isDark
                    ? 'hando-card-dark text-white'
                    : 'hando-card-light text-[#141416]'
                }`}
              >
                <span className="text-[15px] font-bold leading-tight">{opt.label}</span>
                <span className="text-[10px] opacity-80 leading-tight">{opt.sublabel}</span>
              </button>
            );
          })}
        </div>

        <div
          className={`rounded-[22px] p-3.5 flex flex-col gap-2 ${
            isDark ? 'bg-white/5 border border-white/12' : 'bg-black/4 border border-black/10'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider">{t(lang, 'moreIndianLanguages')}</span>
            <span
              className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                isDark ? 'bg-white/10 text-[#cfcfd5]' : 'bg-black/10 text-[#3a3a40]'
              }`}
            >
              {t(lang, 'availableSoon')}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {MORE_SOON_LANGUAGES.map((item) => (
              <span
                key={item}
                className={`text-[11px] px-2.5 py-1 rounded-full ${
                  isDark ? 'bg-white/6 text-[#b9b9c0]' : 'bg-white text-[#5f5f67] border border-black/8'
                }`}
              >
                {item}
              </span>
            ))}
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={handleSave}
        className="h-16 flex-none rounded-full bg-[#d71921] text-white flex items-center justify-center font-bold text-[17px] hando-tap cursor-pointer"
      >
        {t(lang, 'saveLanguage')}
      </button>
    </div>
  );
};
