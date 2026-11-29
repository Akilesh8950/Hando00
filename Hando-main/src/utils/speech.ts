import { getFirebaseIdToken } from '../lib/firebase';
import { ScreenLanguageCode, VoiceLanguageCode } from '../types/hando';
import { filterProfanity } from './profanityFilter';

export interface SpeechRecognitionResultItem {
  transcript: string;
  confidence?: number;
}

export interface SpeechRecognitionResultEntry {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionResultItem;
}

export interface SpeechRecognitionEventLike {
  resultIndex?: number;
  results: ArrayLike<SpeechRecognitionResultEntry>;
}

export interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives?: number;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string; message?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

let currentAudio: HTMLAudioElement | null = null;
let activeSpeakId = 0;
let fallbackEndTimer: number | null = null;

export function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function isSpeechRecognitionSupported(): boolean {
  return Boolean(getSpeechRecognitionCtor());
}

export function resolveRecognitionLocale(
  screenLang: ScreenLanguageCode | string,
  voiceLanguages?: VoiceLanguageCode[]
): string {
  if (screenLang === 'ta-IN' || screenLang === 'hi-IN' || screenLang === 'en-IN') {
    return screenLang;
  }
  if (voiceLanguages && voiceLanguages.length > 0) {
    const hasHi = voiceLanguages.includes('hi') || voiceLanguages.includes('hinglish');
    const hasTa = voiceLanguages.includes('ta') || voiceLanguages.includes('tanglish');
    const hasEn = voiceLanguages.includes('en');
    // Prefer exact single-script language when user picked Hindi or Tamil without pure English, or matches screen language
    if (screenLang === 'ta' && hasTa) return 'ta-IN';
    if (screenLang === 'hi' && hasHi) return 'hi-IN';
    if (hasTa && !hasHi && !hasEn) return 'ta-IN';
    if (hasHi && !hasTa && !hasEn) return 'hi-IN';
    if (voiceLanguages[0] === 'ta') return 'ta-IN';
    if (voiceLanguages[0] === 'hi') return 'hi-IN';
    if (voiceLanguages[0] === 'tanglish' && !hasEn) return 'ta-IN';
    if (voiceLanguages[0] === 'hinglish' && !hasEn) return 'hi-IN';
  }
  return screenLang === 'ta' ? 'ta-IN' : screenLang === 'hi' ? 'hi-IN' : 'en-IN';
}

export function startSpeechRecognition(
  lang: ScreenLanguageCode | string,
  onTranscript: (text: string, isFinal: boolean) => void,
  onError: (reason: string) => void,
  onEnd: () => void,
  voiceLanguages?: VoiceLanguageCode[]
): () => void {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) {
    onError('Browser speech recognition not available');
    return () => {};
  }

  try {
    const rec = new Ctor();
    rec.lang = resolveRecognitionLocale(lang, voiceLanguages);
    rec.interimResults = true;
    rec.continuous = true;

    rec.onresult = (event) => {
      let full = '';
      let isFinal = false;
      for (let i = 0; i < event.results.length; i++) {
        const res = event.results[i];
        if (res && res[0]) {
          full += res[0].transcript + ' ';
        }
        if (res?.isFinal) {
          isFinal = true;
        }
      }
      onTranscript(full.trim(), isFinal);
    };

    rec.onerror = (ev) => {
      onError(ev?.error || 'mic_blocked');
    };

    rec.onend = () => {
      onEnd();
    };

    rec.start();
    return () => {
      try {
        rec.stop();
      } catch {
        // ignore
      }
    };
  } catch {
    onError('Microphone permission blocked');
    return () => {};
  }
}

export function stopSpeaking(): void {
  activeSpeakId += 1;
  if (fallbackEndTimer) {
    window.clearTimeout(fallbackEndTimer);
    fallbackEndTimer = null;
  }
  if (currentAudio) {
    try {
      currentAudio.onended = null;
      currentAudio.onerror = null;
      currentAudio.pause();
      currentAudio.currentTime = 0;
    } catch {
      // ignore
    }
    currentAudio = null;
  }
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}

function pickBestVoice(langCode: string): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const exact = voices.find((v) => v.lang.toLowerCase() === langCode.toLowerCase());
  if (exact) return exact;

  const base = langCode.split('-')[0].toLowerCase();
  const indianFallback = voices.find(
    (v) => v.lang.toLowerCase().startsWith(base) || v.lang.toLowerCase().includes('-in')
  );
  return indianFallback ?? null;
}

export interface SpeakCallbacks {
  onStart?: () => void;
  onEnd?: () => void;
  onError?: () => void;
}

function detectTtsLocale(text: string, lang: ScreenLanguageCode): string {
  if (/[\u0B80-\u0BFF]/.test(text)) return 'ta-IN';
  if (/[\u0900-\u097F]/.test(text)) return 'hi-IN';
  return lang === 'ta' ? 'ta-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN';
}

function speakWithBrowserFallback(
  text: string,
  lang: ScreenLanguageCode,
  speakId: number,
  callbacks?: SpeakCallbacks
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    callbacks?.onEnd?.();
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const cleanText = filterProfanity(text).cleaned;
    const utter = new SpeechSynthesisUtterance(cleanText);
    const targetLang = detectTtsLocale(cleanText, lang);
    utter.lang = targetLang;
    utter.rate = 0.98;
    utter.pitch = 1.0;

    const voice = pickBestVoice(targetLang);
    if (voice) utter.voice = voice;

    const finish = () => {
      if (fallbackEndTimer) {
        window.clearTimeout(fallbackEndTimer);
        fallbackEndTimer = null;
      }
      if (speakId === activeSpeakId) callbacks?.onEnd?.();
    };

    utter.onstart = () => {
      if (speakId === activeSpeakId) callbacks?.onStart?.();
    };
    utter.onend = finish;
    utter.onerror = finish;

    // Safety guard against Chrome speechSynthesis stalled onend
    const estMs = Math.max(4000, Math.min(18000, cleanText.length * 110));
    fallbackEndTimer = window.setTimeout(finish, estMs);

    callbacks?.onStart?.();
    window.speechSynthesis.speak(utter);
  } catch {
    callbacks?.onError?.();
    callbacks?.onEnd?.();
  }
}

export function speakBrowserVoice(
  text: string,
  lang: ScreenLanguageCode | string = 'en',
  callbacks?: SpeakCallbacks
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text.trim()) {
    callbacks?.onEnd?.();
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const cleanText = filterProfanity(text.trim()).cleaned;
    const utter = new SpeechSynthesisUtterance(cleanText);
    const targetLang =
      lang === 'ta' || lang.startsWith('ta') ? 'ta-IN' :
      lang === 'hi' || lang.startsWith('hi') ? 'hi-IN' : 'en-IN';

    utter.lang = targetLang;
    utter.rate = 0.98;
    utter.pitch = 1.0;

    const voices = window.speechSynthesis.getVoices();
    const voice = voices.find(v => v.lang.toLowerCase() === targetLang.toLowerCase())
      || voices.find(v => v.lang.toLowerCase().includes(targetLang.split('-')[0]))
      || voices[0];
    if (voice) utter.voice = voice;

    let ended = false;
    const finish = () => {
      if (ended) return;
      ended = true;
      callbacks?.onEnd?.();
    };

    utter.onstart = () => {
      callbacks?.onStart?.();
    };
    utter.onend = finish;
    utter.onerror = finish;

    const estMs = Math.max(3000, Math.min(15000, cleanText.length * 100));
    window.setTimeout(finish, estMs);

    callbacks?.onStart?.();
    window.speechSynthesis.speak(utter);
  } catch {
    callbacks?.onError?.();
    callbacks?.onEnd?.();
  }
}

export function speakText(
  text: string,
  lang: ScreenLanguageCode = 'en',
  enabled = true,
  callbacks?: SpeakCallbacks
): void {
  if (!enabled || !text.trim() || typeof window === 'undefined') {
    callbacks?.onEnd?.();
    return;
  }
  stopSpeaking();
  const speakId = activeSpeakId;
  const safeText = filterProfanity(text.slice(0, 400)).cleaned;

  getFirebaseIdToken()
    .then((token) => {
      if (speakId !== activeSpeakId) return null;
      if (!token) {
        speakWithBrowserFallback(safeText, lang, speakId, callbacks);
        return null;
      }
      return fetch('/api/voice/tts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ text: safeText, language: lang }),
      });
    })
    .then(async (res) => {
      if (!res || speakId !== activeSpeakId) return;
      if (!res.ok) throw new Error('TTS unavailable');
      const data = (await res.json()) as { audioBase64?: string; mimeType?: string };
      if (!data.audioBase64) throw new Error('Empty audio');
      if (speakId !== activeSpeakId) return;

      const audio = new Audio(`data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`);
      currentAudio = audio;
      audio.onplay = () => {
        if (speakId === activeSpeakId) callbacks?.onStart?.();
      };
      audio.onended = () => {
        if (currentAudio === audio) currentAudio = null;
        if (speakId === activeSpeakId) callbacks?.onEnd?.();
      };
      audio.onerror = () => {
        if (currentAudio === audio) currentAudio = null;
        if (speakId === activeSpeakId) {
          speakWithBrowserFallback(text, lang, speakId, callbacks);
        }
      };
      callbacks?.onStart?.();
      await audio.play();
    })
    .catch(() => {
      if (speakId === activeSpeakId) {
        speakWithBrowserFallback(text, lang, speakId, callbacks);
      }
    });
}
