import React, { useEffect } from 'react';
import { useHando } from '../../context/HandoContext';
import { t } from '../../utils/i18n';

export const LoadingScreen: React.FC = () => {
  const { authReady, isAuthenticated, settings, navigate } = useHando();
  const isDark = settings.theme === 'dark';
  const lang = settings.screenLanguage;

  useEffect(() => {
    if (!authReady) return;
    const timer = window.setTimeout(() => {
      navigate(isAuthenticated ? 'main' : 'login', { replace: true });
    }, 850);
    return () => window.clearTimeout(timer);
  }, [authReady, isAuthenticated, navigate]);

  const handleContinue = () => {
    if (!authReady) return;
    navigate(isAuthenticated ? 'main' : 'login', { replace: true });
  };

  return (
    <button
      type="button"
      onClick={handleContinue}
      aria-label="Loading. Tap to continue"
      className="flex-1 w-full flex flex-col items-center justify-center gap-7 px-5 py-7 cursor-pointer bg-transparent border-0 text-inherit"
    >
      <img
        src={
          isDark
            ? '/assets/aistudio/ea15e6599af2a70c35e22e0188bb83ed_a614474e.png'
            : '/assets/aistudio/976d5d1a66327d88502dca8968a74796_d275cd44.png'
        }
        alt="Hando"
        className="w-[149px] h-[144px] object-contain"
      />
      <span aria-hidden="true" className="flex gap-2.5">
        {[0, 0.15, 0.3, 0.45, 0.6].map((delay, idx) => (
          <span
            key={idx}
            className="w-3 h-3 rounded-full bg-[#d71921] hando-dot-blink"
            style={{ animationDelay: `${delay}s` }}
          />
        ))}
      </span>
      <span role="status" className="font-doto font-black text-2xl tracking-wider">
        {t(lang, 'loading')}
      </span>
    </button>
  );
};
