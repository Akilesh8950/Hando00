import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Home, Loader2, Mic, MicOff, Volume2 } from 'lucide-react';
import { VoiceApiNotice } from '../VoiceApiNotice';
import { useHando } from '../../context/HandoContext';
import { parseReceiveUtterance, ParsedVoiceEntry } from '../../utils/fuzzyMatch';
import { t } from '../../utils/i18n';
import { filterProfanity } from '../../utils/profanityFilter';
import {
  getSpeechRecognitionCtor,
  resolveRecognitionLocale,
  speakText,
  SpeechRecognitionEventLike,
  SpeechRecognitionInstance,
  stopSpeaking,
} from '../../utils/speech';
import {
  parseTextWithGemini,
  startRealVoiceCapture,
  VoiceCaptureSession,
} from '../../utils/voiceEngine';

const ALL_SAMPLE_UTTERANCES = [
  {
    lang: 'hinglish',
    label: 'Hinglish',
    text: 'Ramesh Kumar ka mixer grinder, motor start nahi ho raha, aaj shaam 6 baje update dena',
  },
  {
    lang: 'hi',
    label: 'हिन्दी',
    text: 'सुनीता देवी का आयरन बॉक्स गरम नहीं हो रहा आज शाम 5 बजे',
  },
  {
    lang: 'tanglish',
    label: 'Tanglish',
    text: 'Karthik oda ceiling fan, speed slow aagiduchu, innikku 7 mani update',
  },
  {
    lang: 'ta',
    label: 'தமிழ்',
    text: 'கார்த்திக் சீலிங் ஃபேன் வேகம் குறைவு இன்று மாலை 7 மணி',
  },
  {
    lang: 'en',
    label: 'English',
    text: 'Anita Kaur prestige cooker water leakage tomorrow 11 am',
  },
];

const VOICE_LOCALES = [
  { code: 'en-IN', label: 'Eng / Mix' },
  { code: 'hi-IN', label: 'हिन्दी' },
  { code: 'ta-IN', label: 'தமிழ்' },
];

function mergeParsedWithAi(
  base: ParsedVoiceEntry,
  ai: Record<string, unknown> | null,
  prefillName?: string
): ParsedVoiceEntry {
  if (!ai) {
    if (prefillName && !base.customerName) {
      return { ...base, customerName: prefillName, hasWho: true };
    }
    return base;
  }
  const customerName =
    (typeof ai.customerName === 'string' && ai.customerName.trim()) ||
    base.customerName ||
    prefillName ||
    '';
  const product = (typeof ai.product === 'string' && ai.product.trim()) || base.product;
  const reason = (typeof ai.reason === 'string' && ai.reason.trim()) || base.reason;
  const updateBy = (typeof ai.updateBy === 'string' && ai.updateBy.trim()) || base.updateBy;
  const dueToday = typeof ai.dueToday === 'boolean' ? ai.dueToday : base.dueToday;

  return {
    customerName,
    product,
    reason,
    updateBy,
    dueToday,
    hasWho: Boolean(customerName),
    hasProduct: Boolean(product),
    hasProblem: Boolean(reason),
    hasTime: Boolean(updateBy),
  };
}

export const ListeningScreen: React.FC = () => {
  const {
    settings,
    preselectedCustomerForVoice,
    createDraftFromVoice,
    goBack,
    goHome,
    showToast,
  } = useHando();

  const isDark = settings.theme === 'dark';
  const lang = settings.screenLanguage;
  const speechSupported = useMemo(() => Boolean(getSpeechRecognitionCtor()), []);

  const defaultLocale = resolveRecognitionLocale(settings.screenLanguage, settings.voiceLanguages);

  const sampleUtterances = useMemo(() => {
    const active = ALL_SAMPLE_UTTERANCES.filter((s) =>
      settings.voiceLanguages.includes(s.lang as never)
    );
    return active.length > 0 ? active : ALL_SAMPLE_UTTERANCES.slice(0, 3);
  }, [settings.voiceLanguages]);

  const [voiceLocale, setVoiceLocale] = useState<string>(defaultLocale);
  const [captureEngine, setCaptureEngine] = useState<'webspeech' | 'gemini'>(
    speechSupported ? 'webspeech' : 'gemini'
  );
  const [handsFreeAutoSave, setHandsFreeAutoSave] = useState<boolean>(true);
  const [transcript, setTranscript] = useState<string>(
    preselectedCustomerForVoice ? `${preselectedCustomerForVoice.name} ka ` : ''
  );
  const [interimText, setInterimText] = useState<string>('');
  const [aiExtracted, setAiExtracted] = useState<Record<string, unknown> | null>(null);
  const [isWebSpeechListening, setIsWebSpeechListening] = useState<boolean>(false);
  const [isAudioRecording, setIsAudioRecording] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [audioLevel, setAudioLevel] = useState<number>(0);
  const [autoAdvanceCountdown, setAutoAdvanceCountdown] = useState<number | null>(null);
  const [micNote, setMicNote] = useState<string>(
    speechSupported
      ? 'Hands-free Web Speech active — speak naturally'
      : 'Tap red orb to record audio with Gemini Voice'
  );

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const shouldKeepListeningRef = useRef<boolean>(false);
  const webSpeechBrokenRef = useRef<boolean>(!speechSupported);
  const audioSessionRef = useRef<VoiceCaptureSession | null>(null);
  const committedTextRef = useRef<string>(
    preselectedCustomerForVoice ? `${preselectedCustomerForVoice.name} ka ` : ''
  );
  const silenceTimerRef = useRef<number | null>(null);
  const countdownIntervalRef = useRef<number | null>(null);
  const isSubmittingRef = useRef<boolean>(false);
  const voiceLocaleRef = useRef<string>(defaultLocale);

  useEffect(() => {
    voiceLocaleRef.current = voiceLocale;
  }, [voiceLocale]);

  const clearTimers = useCallback(() => {
    if (silenceTimerRef.current) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (countdownIntervalRef.current) {
      window.clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
    setAutoAdvanceCountdown(null);
  }, []);

  const stopWebSpeech = useCallback(() => {
    shouldKeepListeningRef.current = false;
    clearTimers();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    setIsWebSpeechListening(false);
    setInterimText('');
  }, [clearTimers]);

  const combinedText = useMemo(
    () => filterProfanity(`${transcript}${interimText ? ` ${interimText}` : ''}`.trim()).cleaned,
    [interimText, transcript]
  );

  // Debounced Gemini column extraction when speech/typing pauses so all 4 columns populate automatically
  useEffect(() => {
    const text = combinedText.trim();
    if (text.length < 8 || isAudioRecording) return;
    const local = parseReceiveUtterance(text);
    const complete =
      (local.hasWho || Boolean(preselectedCustomerForVoice)) &&
      local.hasProduct &&
      local.hasProblem &&
      local.hasTime;
    if (complete) return;

    const timer = window.setTimeout(() => {
      void parseTextWithGemini(text, 'receive', undefined, settings.voiceLanguages).then((res) => {
        if (res) setAiExtracted(res);
      });
    }, 700);
    return () => window.clearTimeout(timer);
  }, [combinedText, isAudioRecording, preselectedCustomerForVoice, settings.voiceLanguages]);

  const parsed = useMemo(
    () =>
      mergeParsedWithAi(
        parseReceiveUtterance(combinedText),
        aiExtracted,
        preselectedCustomerForVoice?.name
      ),
    [aiExtracted, combinedText, preselectedCustomerForVoice?.name]
  );

  const finishAndSave = useCallback(
    async (textOverride?: string) => {
      if (isSubmittingRef.current) return;
      isSubmittingRef.current = true;
      stopWebSpeech();

      if (audioSessionRef.current) {
        const session = audioSessionRef.current;
        audioSessionRef.current = null;
        setIsAudioRecording(false);
        setIsProcessing(true);
        try {
          const res = await session.stop();
          const prefix =
            preselectedCustomerForVoice &&
            !res.transcript.toLowerCase().includes(preselectedCustomerForVoice.name.toLowerCase())
              ? `${preselectedCustomerForVoice.name} ka `
              : '';
          const full = `${prefix}${res.transcript}`.trim();
          const finalParsed = mergeParsedWithAi(
            parseReceiveUtterance(full),
            res.extracted,
            preselectedCustomerForVoice?.name
          );
          navigator.vibrate?.([40, 50, 40]);
          createDraftFromVoice(full, finalParsed);
          return;
        } catch (err) {
          navigator.vibrate?.([100, 50, 100]);
          isSubmittingRef.current = false;
          setIsProcessing(false);
          const msg = err instanceof Error ? err.message : 'Voice recognition failed';
          setMicNote(msg);
          showToast(msg);
          return;
        }
      }

      const raw = filterProfanity((textOverride ?? combinedText).trim()).cleaned;
      const effective =
        raw ||
        (preselectedCustomerForVoice
          ? `${preselectedCustomerForVoice.name} ka mixer grinder, motor not starting, today 6 pm`
          : sampleUtterances[0].text);

      const cleaned =
        effective.replace(/\b(done|save entry|sahi hai|bas ho gaya)\b[.!?]*$/i, '').trim() || effective;

      const localParsed = parseReceiveUtterance(cleaned);
      let extracted = aiExtracted;
      const alreadyComplete =
        (localParsed.hasWho || Boolean(preselectedCustomerForVoice)) &&
        localParsed.hasProduct &&
        localParsed.hasProblem &&
        localParsed.hasTime;

      if (!extracted && raw && !alreadyComplete) {
        setIsProcessing(true);
        extracted = await parseTextWithGemini(cleaned, 'receive', undefined, settings.voiceLanguages);
        setIsProcessing(false);
      }

      const parsedFinal = mergeParsedWithAi(
        localParsed,
        extracted,
        preselectedCustomerForVoice?.name
      );
      navigator.vibrate?.([40, 50, 40]);
      createDraftFromVoice(cleaned, parsedFinal);
    },
    [
      aiExtracted,
      combinedText,
      createDraftFromVoice,
      preselectedCustomerForVoice,
      sampleUtterances,
      settings.voiceLanguages,
      showToast,
      stopWebSpeech,
    ]
  );

  const scheduleHandsFreeAdvance = useCallback(
    (candidateText: string) => {
      clearTimers();
      if (!handsFreeAutoSave || !candidateText.trim()) return;

      const lower = candidateText.toLowerCase();
      const hasVoiceCue = /\b(done|save entry|sahi hai|ho gaya)\b/i.test(lower);
      const localParsed = parseReceiveUtterance(candidateText);
      const readyToAdvance =
        hasVoiceCue ||
        ((localParsed.hasWho || Boolean(preselectedCustomerForVoice)) &&
          localParsed.hasProduct &&
          (localParsed.hasProblem || localParsed.hasTime));

      if (!readyToAdvance) return;

      if (hasVoiceCue) {
        void finishAndSave(candidateText);
        return;
      }

      let remaining = 2;
      setAutoAdvanceCountdown(remaining);
      countdownIntervalRef.current = window.setInterval(() => {
        remaining -= 1;
        if (remaining > 0) {
          setAutoAdvanceCountdown(remaining);
        } else if (countdownIntervalRef.current) {
          window.clearInterval(countdownIntervalRef.current);
          countdownIntervalRef.current = null;
        }
      }, 1000);

      silenceTimerRef.current = window.setTimeout(() => {
        void finishAndSave(candidateText);
      }, 2200);
    },
    [clearTimers, finishAndSave, handsFreeAutoSave, preselectedCustomerForVoice]
  );

  const startGeminiRecorder = useCallback(async () => {
    stopWebSpeech();
    try {
      setMicNote('Starting microphone recorder…');
      const session = await startRealVoiceCapture({
        mode: 'receive',
        screenLanguage: settings.screenLanguage,
        voiceLanguages: settings.voiceLanguages,
        onLevel: setAudioLevel,
        onInterimText: (interim) => {
          setInterimText(interim);
        },
      });
      audioSessionRef.current = session;
      setCaptureEngine('gemini');
      setIsAudioRecording(true);
      setMicNote('Recording audio… tap red orb or Done to transcribe');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Microphone permission denied — tap a sample or type below';
      setMicNote(msg);
      showToast(msg);
    }
  }, [settings.screenLanguage, settings.voiceLanguages, showToast, stopWebSpeech]);

  const startWebSpeech = useCallback(
    (localeOverride?: string): boolean => {
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) return false;

      stopWebSpeech();
      audioSessionRef.current?.cancel();
      audioSessionRef.current = null;
      setIsAudioRecording(false);

      const spawn = () => {
        if (!shouldKeepListeningRef.current || isSubmittingRef.current) return;
        try {
          const rec = new Ctor();
          rec.lang = localeOverride ?? voiceLocaleRef.current;
          rec.continuous = true;
          rec.interimResults = true;
          rec.maxAlternatives = 1;
          recognitionRef.current = rec;

          rec.onstart = () => {
            webSpeechBrokenRef.current = false;
            setCaptureEngine('webspeech');
            setIsWebSpeechListening(true);
            setMicNote('Hands-free listening… speak item, customer & issue');
          };

          rec.onresult = (event: SpeechRecognitionEventLike) => {
            clearTimers();
            let sessionFinal = '';
            let sessionInterim = '';
            for (let i = 0; i < event.results.length; i++) {
              const res = event.results[i];
              const piece = res?.[0]?.transcript ?? '';
              if (res?.isFinal) {
                sessionFinal += piece + ' ';
              } else {
                sessionInterim += piece + ' ';
              }
            }

            const basePrefix = committedTextRef.current;
            const rawNextFinal = `${basePrefix} ${sessionFinal}`.replace(/\s+/g, ' ').trim();
            const filteredFinal = filterProfanity(rawNextFinal);
            if (filteredFinal.hasProfanity) {
              showToast('Inappropriate words were filtered');
            }
            const nextFinal = filteredFinal.cleaned;
            const cleanInterim = filterProfanity(sessionInterim.trim()).cleaned;

            if (sessionFinal.trim()) {
              setTranscript(nextFinal);
              setAiExtracted(null);
            }
            setInterimText(cleanInterim);

            const fullLive = `${nextFinal}${cleanInterim ? ` ${cleanInterim}` : ''}`.trim();
            if (sessionFinal.trim() && !cleanInterim) {
              scheduleHandsFreeAdvance(fullLive);
            }
          };

          rec.onerror = (ev) => {
            const err = ev?.error || 'unknown';
            if (err === 'no-speech') {
              return;
            }
            shouldKeepListeningRef.current = false;
            setIsWebSpeechListening(false);
            if (err === 'not-allowed' || err === 'service-not-allowed' || err === 'audio-capture') {
              webSpeechBrokenRef.current = true;
              setCaptureEngine('gemini');
              setMicNote('Tap red orb to allow mic or pick a quick sample');
              return;
            }
            if (err === 'network' || err === 'aborted') {
              webSpeechBrokenRef.current = true;
              setCaptureEngine('gemini');
              setMicNote('Switched to Gemini Mic — tap red orb to record');
            }
          };

          rec.onend = () => {
            if (shouldKeepListeningRef.current && !isSubmittingRef.current) {
              setTranscript((curr) => {
                committedTextRef.current = curr;
                return curr;
              });
              setInterimText('');
              // Spawn fresh SpeechRecognition instance to avoid browser InvalidStateError
              window.setTimeout(spawn, 120);
            } else {
              setIsWebSpeechListening(false);
            }
          };

          rec.start();
        } catch {
          shouldKeepListeningRef.current = false;
          setIsWebSpeechListening(false);
          webSpeechBrokenRef.current = true;
          setCaptureEngine('gemini');
          setMicNote('Tap red orb to record with Gemini Mic');
        }
      };

      shouldKeepListeningRef.current = true;
      spawn();
      return true;
    },
    [clearTimers, scheduleHandsFreeAdvance, stopWebSpeech]
  );

  // Auto-start hands-free Web Speech Recognition on mount when supported
  useEffect(() => {
    isSubmittingRef.current = false;
    if (speechSupported) {
      startWebSpeech(defaultLocale);
    }
    return () => {
      stopWebSpeech();
      audioSessionRef.current?.cancel();
      audioSessionRef.current = null;
      stopSpeaking();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleMic = async () => {
    if (isProcessing) return;
    clearTimers();

    if (isWebSpeechListening) {
      committedTextRef.current = combinedText;
      setTranscript(combinedText);
      stopWebSpeech();
      setMicNote('Paused · tap orb to resume');
      return;
    }

    if (isAudioRecording && audioSessionRef.current) {
      const session = audioSessionRef.current;
      audioSessionRef.current = null;
      setIsAudioRecording(false);
      setAudioLevel(0);
      setIsProcessing(true);
      setMicNote('Transcribing audio with Gemini Voice…');
      try {
        const result = await session.stop();
        const prefix =
          preselectedCustomerForVoice &&
          !result.transcript.toLowerCase().includes(preselectedCustomerForVoice.name.toLowerCase())
            ? `${preselectedCustomerForVoice.name} ka `
            : '';
        const fullText = `${prefix}${result.transcript}`.trim();
        committedTextRef.current = fullText;
        setTranscript(fullText);
        setAiExtracted(result.extracted);
        navigator.vibrate?.(40);
        setMicNote('Transcribed · tap Done or speak again');
      } catch (err) {
        navigator.vibrate?.([100, 50, 100]);
        const msg = err instanceof Error ? err.message : 'Voice recognition failed';
        setMicNote(msg);
        showToast(msg);
      } finally {
        setIsProcessing(false);
      }
      return;
    }

    if (captureEngine === 'webspeech' && speechSupported && !webSpeechBrokenRef.current) {
      committedTextRef.current = transcript;
      const started = startWebSpeech(voiceLocale);
      if (started) return;
    }

    await startGeminiRecorder();
  };

  const applySample = (text: string) => {
    stopWebSpeech();
    audioSessionRef.current?.cancel();
    audioSessionRef.current = null;
    setIsAudioRecording(false);
    setAiExtracted(null);
    const val = preselectedCustomerForVoice
      ? `${preselectedCustomerForVoice.name} ka ${text.replace(/^[^,]+?(?:ka|oda|,)\s+/i, '')}`
      : text;
    committedTextRef.current = val;
    setTranscript(val);
    setInterimText('');
    setMicNote('Sample loaded · tap Done or edit');
  };

  const handleLocaleSwitch = (nextLocale: string) => {
    setVoiceLocale(nextLocale);
    if (isWebSpeechListening) {
      committedTextRef.current = combinedText;
      setTranscript(combinedText);
      startWebSpeech(nextLocale);
    }
  };

  const isListeningAny = isWebSpeechListening || isAudioRecording;
  const orbScale = isAudioRecording ? 1 + audioLevel * 0.14 : isWebSpeechListening ? 1.04 : 1;

  const statusChips = [
    { key: t(lang, 'chipWho'), ok: parsed.hasWho },
    { key: t(lang, 'chipProduct'), ok: parsed.hasProduct },
    { key: t(lang, 'chipProblem'), ok: parsed.hasProblem },
    { key: t(lang, 'chipUpdateTime'), ok: parsed.hasTime },
  ];

  return (
    <div className="flex-1 flex flex-col gap-2.5 px-5 pt-7 pb-5 overflow-y-auto hando-scroll">
      {/* Header */}
      <div className="flex justify-between items-center gap-2">
        <div className="font-doto font-black text-[22px] flex items-center gap-2 min-w-0">
          <span className="text-[#ff5a52]">{isListeningAny ? '●' : '○'}</span>
          <span className="truncate">
            {isListeningAny
              ? t(lang, 'listening')
              : isProcessing
              ? t(lang, 'processing')
              : t(lang, 'readyToListen')}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              stopWebSpeech();
              audioSessionRef.current?.cancel();
              audioSessionRef.current = null;
              goHome();
            }}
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
            onClick={() => {
              stopWebSpeech();
              audioSessionRef.current?.cancel();
              audioSessionRef.current = null;
              goBack('main');
            }}
            className="h-10 px-2 flex items-center text-sm font-medium cursor-pointer bg-transparent border-0 text-inherit"
          >
            {t(lang, 'cancel')}
          </button>
        </div>
      </div>

      <VoiceApiNotice isDark={isDark} showSignIn />

      {/* Speech Language, Mode & Hands-free Toggle Bar */}
      <div className="flex items-center justify-between gap-1.5 flex-wrap">
        <div className="flex gap-1">
          {VOICE_LOCALES.map((loc) => (
            <button
              key={loc.code}
              type="button"
              onClick={() => handleLocaleSwitch(loc.code)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer border transition ${
                voiceLocale === loc.code
                  ? 'bg-[#d71921] text-white border-[#d71921]'
                  : isDark
                  ? 'bg-white/6 border-white/15 text-[#cfcfd5]'
                  : 'bg-white/75 border-black/15 text-[#3a3a40]'
              }`}
            >
              {loc.label}
            </button>
          ))}
        </div>

        <div className="flex gap-1">
          {speechSupported && (
            <button
              type="button"
              onClick={() => {
                const next = captureEngine === 'webspeech' ? 'gemini' : 'webspeech';
                webSpeechBrokenRef.current = false;
                setCaptureEngine(next);
                stopWebSpeech();
                audioSessionRef.current?.cancel();
                audioSessionRef.current = null;
                setIsAudioRecording(false);
                setMicNote(
                  next === 'gemini'
                    ? 'Gemini Mic selected · tap red orb to record'
                    : 'Live Web Speech selected · tap red orb'
                );
              }}
              className={`px-2 py-1 rounded-full text-[11px] font-bold cursor-pointer border transition ${
                isDark
                  ? 'bg-white/6 border-white/15 text-[#cfcfd5]'
                  : 'bg-white/75 border-black/15 text-[#3a3a40]'
              }`}
            >
              {captureEngine === 'webspeech' ? t(lang, 'liveSpeech') : t(lang, 'geminiMic')}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              clearTimers();
              setHandsFreeAutoSave((v) => !v);
            }}
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer border transition ${
              handsFreeAutoSave
                ? isDark
                  ? 'bg-white text-[#08080a] border-white'
                  : 'bg-[#141416] text-white border-[#141416]'
                : isDark
                ? 'bg-white/6 border-white/15 text-[#b9b9c0]'
                : 'bg-white/75 border-black/15 text-[#5f5f67]'
            }`}
          >
            {handsFreeAutoSave ? t(lang, 'autoSaveOn') : t(lang, 'autoSaveOff')}
          </button>
        </div>
      </div>

      {/* Preselected customer pill if launched from Profile */}
      {preselectedCustomerForVoice && (
        <div
          className={`self-start px-3.5 py-1 rounded-full text-xs font-medium ${
            isDark ? 'bg-white/10 text-white' : 'bg-black/8 text-[#141416]'
          }`}
        >
          {t(lang, 'customerPrefix')} <b>{preselectedCustomerForVoice.name}</b>
        </div>
      )}

      {/* Concentric Voice Visualizer */}
      <div className="flex flex-col items-center justify-center py-0.5">
        <button
          type="button"
          onClick={toggleMic}
          disabled={isProcessing}
          aria-label={isListeningAny ? 'Stop voice recognition' : 'Start voice recognition'}
          className="relative w-[166px] h-[166px] flex items-center justify-center bg-transparent border-0 cursor-pointer hando-tap disabled:opacity-70"
        >
          <svg
            role="img"
            aria-label="Voice level"
            width="166"
            height="166"
            viewBox="0 0 240 240"
            fill="none"
            className={isWebSpeechListening ? 'animate-pulse' : ''}
            style={{
              transform: `scale(${orbScale})`,
              transition: 'transform 100ms ease-out',
            }}
          >
            <circle
              cx="120"
              cy="120"
              r="112"
              stroke={isListeningAny ? '#d71921' : isDark ? '#fff' : '#141416'}
              strokeOpacity={isListeningAny ? 0.55 + audioLevel * 0.4 : 0.25}
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray="0 16"
            />
            <circle
              cx="120"
              cy="120"
              r="88"
              stroke={isListeningAny ? '#ff5a52' : isDark ? '#fff' : '#141416'}
              strokeOpacity={isListeningAny ? 0.78 : 0.55}
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray="0 14"
            />
            <circle cx="120" cy="120" r="60" fill="#d71921" />
            {!isProcessing && (
              <path
                d={
                  isListeningAny
                    ? `M92 ${112 - audioLevel * 10}v${16 + audioLevel * 20}M106 ${98 - audioLevel * 12}v${44 + audioLevel * 24}M120 ${86 - audioLevel * 14}v${68 + audioLevel * 28}M134 ${102 - audioLevel * 10}v${36 + audioLevel * 20}M148 ${114 - audioLevel * 8}v${12 + audioLevel * 16}`
                    : 'M92 112v16M106 98v44M120 86v68M134 102v36M148 114v12'
                }
                stroke="#fff"
                strokeWidth="6"
                strokeLinecap="round"
              />
            )}
          </svg>
          {isProcessing && <Loader2 className="absolute w-10 h-10 text-white animate-spin" />}
        </button>

        {autoAdvanceCountdown !== null ? (
          <button
            type="button"
            onClick={() => clearTimers()}
            className="mt-1 px-3 py-1 rounded-full bg-[#d71921] text-white text-[11px] font-bold cursor-pointer border-0"
          >
            Saving in {autoAdvanceCountdown}s… tap to keep speaking
          </button>
        ) : (
          <div className="flex items-center gap-1.5 mt-0.5">
            {isListeningAny ? (
              <Mic className="w-3.5 h-3.5 text-[#ff5a52] shrink-0" />
            ) : (
              <MicOff className="w-3.5 h-3.5 opacity-60 shrink-0" />
            )}
            <span className={`text-[11px] text-center ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
              {micNote}
            </span>
          </div>
        )}
      </div>

      {/* Live Streaming Transcript Card */}
      <div
        className={`rounded-[24px] p-4 flex flex-col gap-1.5 ${
          isDark ? 'hando-card-dark' : 'hando-card-light'
        }`}
      >
        <textarea
          aria-label="Voice transcript"
          rows={3}
          value={combinedText}
          onChange={(e) => {
            clearTimers();
            const filtered = filterProfanity(e.target.value);
            if (filtered.hasProfanity) {
              showToast('Inappropriate words were filtered');
            }
            committedTextRef.current = filtered.cleaned;
            setTranscript(filtered.cleaned);
            setInterimText('');
            setAiExtracted(null);
          }}
          placeholder={t(lang, 'voicePlaceholder')}
          className={`w-full resize-none bg-transparent border-0 outline-none text-[17px] leading-[1.4] font-medium ${
            isDark ? 'text-white placeholder:text-white/35' : 'text-[#141416] placeholder:text-black/35'
          }`}
        />
        {combinedText && (
          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={() =>
                speakText(
                  combinedText,
                  voiceLocale.startsWith('ta')
                    ? 'ta'
                    : voiceLocale.startsWith('hi')
                    ? 'hi'
                    : settings.screenLanguage,
                  true
                )
              }
              className={`inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer bg-transparent border-0 p-0 ${
                isDark ? 'text-[#cfcfd5]' : 'text-[#3a3a40]'
              }`}
            >
              <Volume2 className="w-3.5 h-3.5 text-[#d71921]" />
              <span>{t(lang, 'readAloud')}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                clearTimers();
                committedTextRef.current = '';
                setTranscript('');
                setInterimText('');
                setAiExtracted(null);
              }}
              className={`text-[11px] cursor-pointer bg-transparent border-0 p-0 ${
                isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'
              }`}
            >
              {t(lang, 'clear')}
            </button>
          </div>
        )}
      </div>

      {/* Extraction Status Chips */}
      <div className="flex flex-wrap gap-2 text-[13px]">
        {statusChips.map((chip) => (
          <span
            key={chip.key}
            className={`px-3.5 py-1.5 rounded-full font-medium transition ${
              chip.ok
                ? isDark
                  ? 'bg-white text-[#08080a]'
                  : 'bg-[#141416] text-white'
                : isDark
                ? 'border border-dashed border-[#8a8a92] text-[#cfcfd5]'
                : 'border border-dashed border-[#7a7a82] text-[#3a3a40]'
            }`}
          >
            {chip.ok ? `✓ ${chip.key}` : `… ${chip.key}`}
          </span>
        ))}
      </div>

      {/* Live 4-Column Recognized Preview */}
      {combinedText && (
        <div
          className={`rounded-[20px] px-3.5 py-2.5 grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs ${
            isDark ? 'bg-white/6 border border-white/12' : 'bg-white/75 border border-black/10'
          }`}
        >
          <div className="min-w-0">
            <span className={`block text-[10px] uppercase tracking-wide ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
              {t(lang, 'fieldCustomer')}
            </span>
            <span className="block font-bold truncate">{parsed.customerName || '—'}</span>
          </div>
          <div className="min-w-0">
            <span className={`block text-[10px] uppercase tracking-wide ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
              {t(lang, 'fieldProduct')}
            </span>
            <span className="block font-bold truncate">{parsed.product || '—'}</span>
          </div>
          <div className="min-w-0">
            <span className={`block text-[10px] uppercase tracking-wide ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
              {t(lang, 'fieldWhy')}
            </span>
            <span className="block font-bold truncate">{parsed.reason || '—'}</span>
          </div>
          <div className="min-w-0">
            <span className={`block text-[10px] uppercase tracking-wide ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
              {t(lang, 'fieldUpdateBy')}
            </span>
            <span className="block font-bold truncate">{parsed.updateBy || '—'}</span>
          </div>
        </div>
      )}

      {/* Sample Utterances */}
      <div className="flex flex-col gap-1.5">
        <div className={`text-[11px] uppercase tracking-wider ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
          {t(lang, 'quickSamples')}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {sampleUtterances.map((s) => (
            <button
              key={s.label}
              type="button"
              onClick={() => applySample(s.text)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer hando-tap border ${
                isDark
                  ? 'bg-white/6 border-white/16 text-[#cfcfd5] hover:bg-white/12'
                  : 'bg-white/75 border-black/14 text-[#141416] hover:bg-white'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* Done CTA */}
      <div className="mt-auto flex flex-col gap-1.5 items-center pt-1">
        <button
          type="button"
          onClick={() => void finishAndSave()}
          disabled={isProcessing}
          className={`w-full h-[60px] rounded-full flex items-center justify-center gap-2 text-[18px] font-bold hando-tap cursor-pointer disabled:opacity-60 ${
            isDark
              ? 'bg-white/14 border border-white/30 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.45)]'
              : 'bg-[#d71921] text-white border-0 shadow-md'
          }`}
        >
          {isProcessing ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>{t(lang, 'extracting')}</span>
            </>
          ) : (
            <span>{t(lang, 'done')}</span>
          )}
        </button>
        <div className={`text-[12px] text-center ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
          {t(lang, 'speakHint')}
        </div>
      </div>
    </div>
  );
};
