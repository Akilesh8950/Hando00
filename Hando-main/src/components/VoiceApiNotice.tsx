import React, { useEffect, useState } from 'react';
import { useHando } from '../context/HandoContext';

type VoiceApiStatus = 'checking' | 'configured' | 'missing' | 'unavailable';

export const VoiceApiNotice: React.FC<{
  isDark: boolean;
  showSignIn?: boolean;
}> = ({ isDark, showSignIn = false }) => {
  const { isAuthenticated, navigate } = useHando();
  const [status, setStatus] = useState<VoiceApiStatus>('checking');

  useEffect(() => {
    let active = true;

    fetch('/api/health')
      .then(async (response) => {
        if (!response.ok) throw new Error(`Voice API health check failed (${response.status})`);
        const health = (await response.json()) as { voiceApiConfigured?: unknown };
        if (typeof health.voiceApiConfigured !== 'boolean') {
          throw new Error('Voice API health check returned an invalid response');
        }
        if (active) setStatus(health.voiceApiConfigured ? 'configured' : 'missing');
      })
      .catch((error: unknown) => {
        console.warn('[Voice API] Could not check API configuration:', error);
        if (active) setStatus('unavailable');
      });

    return () => {
      active = false;
    };
  }, []);

  if (status === 'configured' && isAuthenticated) return null;

  const noticeClass = isDark
    ? 'bg-amber-500/10 border-amber-400/25 text-amber-100'
    : 'bg-amber-50 border-amber-300 text-amber-950';

  return (
    <div
      role="status"
      className={`shrink-0 rounded-2xl border px-3 py-2.5 text-[11px] leading-snug ${noticeClass}`}
    >
      {!isAuthenticated && (
        <p className="m-0">
          Sign in with Google to sync your shop and use the authenticated Gemini voice API.
        </p>
      )}
      <p className={isAuthenticated ? 'm-0' : 'mt-1 mb-0'}>
        {status === 'missing'
          ? 'Gemini API key not set. AI transcription and field extraction need GEMINI_API_KEY configured on the server.'
          : status === 'unavailable'
            ? 'Could not check the Gemini API status. AI voice features need a running server and a configured API key.'
            : status === 'checking'
              ? 'Checking Gemini API status…'
              : 'Gemini API is configured, but sign-in is required before voice API use.'}
      </p>
      <p className="mt-1 mb-0">
        Without Gemini, browser speech recognition and read-back may still work on supported browsers;
        recognition can depend on the browser and internet connection. Typing and sample phrases remain available.
      </p>
      {showSignIn && !isAuthenticated && (
        <button
          type="button"
          onClick={() => navigate('login')}
          className={`mt-2 h-8 rounded-full px-3 text-[11px] font-bold border cursor-pointer ${
            isDark
              ? 'bg-white/10 border-white/20 text-white'
              : 'bg-white border-black/15 text-[#141416]'
          }`}
        >
          Sign in
        </button>
      )}
    </div>
  );
};
