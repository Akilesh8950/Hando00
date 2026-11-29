import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Home, Loader2, Mic, Send, Square, Volume2 } from 'lucide-react';
import { useHando } from '../../context/HandoContext';
import { buildSpokenReply, findBestItemMatch } from '../../utils/fuzzyMatch';
import { t } from '../../utils/i18n';
import { filterProfanity } from '../../utils/profanityFilter';
import { speakBrowserVoice, stopSpeaking } from '../../utils/speech';
import { parseTextWithGemini, startRealVoiceCapture, VoiceCaptureSession } from '../../utils/voiceEngine';

const QUICK_UPDATES = [
  'Ready ho gaya, ₹450',
  'Sent to technician',
  'On hold, waiting for part',
];

export const LookupScreen: React.FC = () => {
  const {
    items,
    selectedItemId,
    settings,
    goBack,
    goHome,
    openCallSheet,
    updateItemFromVoice,
    startListening,
    showToast,
  } = useHando();

  const isDark = settings.theme === 'dark';
  const lang = settings.screenLanguage;

  const initialItem = items.find((it) => it.id === selectedItemId) ?? items[0];
  const [query, setQuery] = useState<string>(
    initialItem
      ? `${initialItem.customerName.split(' ')[0]} ka ${initialItem.product.toLowerCase()} ready hai kya?`
      : ''
  );
  const [updateText, setUpdateText] = useState<string>('');
  const [activeMicMode, setActiveMicMode] = useState<'query' | 'update' | null>(null);
  const [isProcessingVoice, setIsProcessingVoice] = useState(false);
  const [isSpeakingReply, setIsSpeakingReply] = useState(false);
  const sessionRef = useRef<VoiceCaptureSession | null>(null);

  useEffect(() => {
    return () => {
      sessionRef.current?.cancel();
      stopSpeaking();
    };
  }, []);

  const quickQueries = useMemo(() => {
    if (items.length === 0) return [];
    const chips: string[] = [];
    for (const it of items.slice(0, 3)) {
      chips.push(`${it.customerName.split(' ')[0]} ${it.product.split(' ')[0].toLowerCase()}`);
    }
    if (items[0]) chips.push(items[0].tagNumber);
    return Array.from(new Set(chips));
  }, [items]);

  const matchedItem = useMemo(() => {
    if (items.length === 0) return null;
    const found = findBestItemMatch(items, query);
    return found ?? initialItem ?? items[0] ?? null;
  }, [initialItem, items, query]);

  const detectedLang = useMemo(() => {
    if (/[\u0B80-\u0BFF]/.test(query) || /[\u0B80-\u0BFF]/.test(matchedItem?.customerName || '')) return 'ta' as const;
    if (/[\u0900-\u097F]/.test(query) || /[\u0900-\u097F]/.test(matchedItem?.customerName || '')) return 'hi' as const;
    if (/ka\b|hain\b|hai\b|baje\b|aaj\b|kal\b|ready\b|nahi\b/i.test(query)) return 'hi' as const;
    if (/oda\b|aagiduchu\b|mani\b|innikku\b|ready\b/i.test(query)) return 'ta' as const;
    return settings.screenLanguage;
  }, [query, matchedItem, settings.screenLanguage]);

  const spokenReply = useMemo(() => {
    if (!matchedItem) return 'No matching item found on counter.';
    return buildSpokenReply(matchedItem, detectedLang);
  }, [matchedItem, detectedLang]);

  const playReply = (textToSpeak: string) => {
    speakBrowserVoice(textToSpeak, detectedLang, {
      onStart: () => setIsSpeakingReply(true),
      onEnd: () => setIsSpeakingReply(false),
      onError: () => setIsSpeakingReply(false),
    });
  };

  const startVoiceFor = async (mode: 'query' | 'update') => {
    if (isProcessingVoice) return;

    if (activeMicMode === mode && sessionRef.current) {
      const session = sessionRef.current;
      sessionRef.current = null;
      setActiveMicMode(null);
      setIsProcessingVoice(true);
      try {
        const res = await session.stop();
        if (mode === 'query') {
          const rawQ =
            (typeof res.extracted?.searchQuery === 'string' && res.extracted.searchQuery.trim()) ||
            res.transcript;
          const q = filterProfanity(rawQ).cleaned;
          if (q) {
            setQuery(q);
            const found = findBestItemMatch(items, q);
            if (found && settings.spokenReadBack) {
              playReply(buildSpokenReply(found, settings.screenLanguage));
            }
          }
        } else if (matchedItem) {
          const textToApply = filterProfanity(res.transcript.trim()).cleaned;
          if (textToApply) {
            let extracted = res.extracted;
            if (!extracted) {
              extracted = await parseTextWithGemini(
                textToApply,
                'update',
                undefined,
                settings.voiceLanguages
              );
            }
            updateItemFromVoice(matchedItem.id, textToApply, extracted);
            setUpdateText('');
          }
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Voice recognition failed');
      } finally {
        setIsProcessingVoice(false);
      }
      return;
    }

    sessionRef.current?.cancel();
    sessionRef.current = null;

    try {
      const session = await startRealVoiceCapture({
        mode: mode === 'query' ? 'ask' : 'update',
        screenLanguage: settings.screenLanguage,
        voiceLanguages: settings.voiceLanguages,
        onInterimText: (txt) => {
          const clean = filterProfanity(txt).cleaned;
          if (mode === 'query') setQuery(clean);
          else setUpdateText(clean);
        },
      });
      sessionRef.current = session;
      setActiveMicMode(mode);
      showToast(
        mode === 'query'
          ? 'Listening for item question… tap mic to stop'
          : 'Listening for status update… tap mic to stop'
      );
    } catch (err) {
      setActiveMicMode(null);
      showToast(err instanceof Error ? err.message : 'Mic unavailable — type or tap a chip');
    }
  };

  const applyStatusUpdate = (textToApply: string) => {
    const filtered = filterProfanity(textToApply.trim());
    if (filtered.hasProfanity) showToast('Inappropriate words were filtered');
    const clean = filtered.cleaned;
    if (!clean || !matchedItem) return;
    updateItemFromVoice(matchedItem.id, clean);
    setUpdateText('');
  };

  const statusBadge = (() => {
    if (!matchedItem) return { text: '', cls: '' };
    switch (matchedItem.status) {
      case 'ready':
        return {
          text: matchedItem.charge ? `◉ Ready · ₹${matchedItem.charge.toLocaleString('en-IN')}` : '◉ Ready',
          cls: isDark ? 'text-white font-semibold' : 'text-[#141416] font-semibold',
        };
      case 'delivered':
        return { text: '✓ Delivered', cls: isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]' };
      case 'on_hold':
        return { text: '✕ On hold', cls: isDark ? 'text-[#ff8a84]' : 'text-[#b51219]' };
      case 'in_repair':
        return { text: '● In repair', cls: isDark ? 'text-[#ff8a84]' : 'text-[#c0141c]' };
      default:
        return { text: '● Received', cls: isDark ? 'text-[#ff8a84]' : 'text-[#c0141c]' };
    }
  })();

  return (
    <div className="flex-1 flex flex-col gap-3 px-5 pt-7 pb-5 overflow-hidden">
      {/* Header */}
      <div className="flex justify-between items-center shrink-0 gap-2">
        <div className="font-doto font-black text-[28px] uppercase">{t(lang, 'ask')}</div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              sessionRef.current?.cancel();
              stopSpeaking();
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
              sessionRef.current?.cancel();
              stopSpeaking();
              goBack('main');
            }}
            className="h-10 px-2 flex items-center text-sm font-medium cursor-pointer bg-transparent border-0 text-inherit"
          >
            {t(lang, 'close')}
          </button>
        </div>
      </div>

      {/* Interactive Fuzzy Voice/Text Query Bubble */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => startVoiceFor('query')}
          disabled={isProcessingVoice}
          aria-label={activeMicMode === 'query' ? 'Stop and search' : 'Speak search query'}
          className={`shrink-0 w-11 h-11 rounded-full flex items-center justify-center cursor-pointer hando-tap ${
            activeMicMode === 'query'
              ? 'bg-[#d71921] text-white animate-pulse'
              : isDark
              ? 'bg-white/10 border border-white/20 text-white'
              : 'bg-white border border-black/15 text-[#141416]'
          }`}
        >
          {isProcessingVoice && activeMicMode === null ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : activeMicMode === 'query' ? (
            <Square className="w-4 h-4 fill-current" />
          ) : (
            <Mic className="w-4 h-4" />
          )}
        </button>

        <input
          type="text"
          aria-label="Ask about an item"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t(lang, 'askPlaceholder')}
          className={`flex-1 h-12 rounded-[22px] rounded-br-[6px] px-4 text-[15px] font-medium outline-none shadow-xs ${
            isDark
              ? 'bg-white text-[#08080a] placeholder:text-black/45'
              : 'bg-[#141416] text-white placeholder:text-white/45'
          }`}
        />
      </div>

      {/* Quick Fuzzy Search Samples (only shown when counter has items) */}
      {quickQueries.length > 0 && (
        <div className="flex gap-1.5 overflow-x-auto hando-scroll pb-0.5 shrink-0">
          {quickQueries.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => {
                setQuery(q);
                const found = findBestItemMatch(items, q);
                if (found && settings.spokenReadBack) {
                  playReply(buildSpokenReply(found, settings.screenLanguage));
                }
              }}
              className={`shrink-0 px-3 py-1 rounded-full text-[11px] font-medium cursor-pointer border ${
                isDark
                  ? 'bg-white/6 border-white/15 text-[#cfcfd5] hover:bg-white/12'
                  : 'bg-white/75 border-black/12 text-[#3a3a40] hover:bg-white'
              }`}
            >
              {q}
            </button>
          ))}
        </div>
      )}

      {/* Scrollable Body */}
      <div className="hando-screen-flow flex flex-col gap-3 pr-0.5">
        {!matchedItem && (
          <div
            className={`rounded-[28px] p-6 flex flex-col items-center text-center gap-3.5 ${
              isDark ? 'hando-card-dark' : 'hando-card-light'
            }`}
          >
            <div className="font-doto font-black text-2xl">{t(lang, 'noItemsYet')}</div>
            <div className={`text-sm leading-relaxed ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
              {t(lang, 'noItemsLookupDesc')}
            </div>
            <button
              type="button"
              onClick={() => startListening(null)}
              className="h-12 px-6 rounded-full bg-[#d71921] text-white font-bold text-sm flex items-center gap-2 hando-tap cursor-pointer border-0"
            >
              <Mic className="w-4 h-4" />
              <span>{t(lang, 'receiveByVoice')}</span>
            </button>
          </div>
        )}

        {matchedItem && (
          <div
            className={`rounded-[28px] p-5 flex flex-col gap-3.5 ${
              isDark ? 'hando-card-dark' : 'hando-card-light'
            }`}
          >
            <div className="flex justify-between items-baseline">
              <span className="font-doto font-black text-[40px] leading-none">
                {matchedItem.tagNumber}
              </span>
              <span className={`text-[13px] ${statusBadge.cls}`}>{statusBadge.text}</span>
            </div>

            <div>
              <div className="text-[20px] font-bold leading-snug">{matchedItem.product}</div>
              <div className={`text-sm ${isDark ? 'text-[#cfcfd5]' : 'text-[#3a3a40]'}`}>
                {matchedItem.customerName} · {matchedItem.reason}
              </div>
            </div>

            <div
              className={`border-t border-dotted pt-3 flex flex-col gap-2 text-sm ${
                isDark ? 'border-[#77777f]' : 'border-[#b2b2ba]'
              }`}
            >
              {matchedItem.timeline.map((step, i) => (
                <div
                  key={`${step.label}-${i}`}
                  className={`flex justify-between gap-2 ${
                    step.done
                      ? ''
                      : isDark
                      ? 'text-[#b9b9c0]'
                      : 'text-[#5f5f67]'
                  }`}
                >
                  <span>
                    {step.done ? '●' : '○'} {step.label}
                  </span>
                  <span className={isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}>{step.time}</span>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() =>
                openCallSheet({
                  name: matchedItem.customerName,
                  phone: matchedItem.customerPhone,
                  mode: 'call',
                  itemTag: matchedItem.tagCode,
                })
              }
              className={`h-12 rounded-full font-medium text-[15px] cursor-pointer hando-tap border ${
                isDark
                  ? 'bg-white/8 border-white/30 text-white'
                  : 'bg-white border-black/20 text-[#141416]'
              }`}
            >
              {t(lang, 'callPrefix')} {matchedItem.customerName.split(' ')[0]}
            </button>
          </div>
        )}

        {/* Spoken Reply Line with Play/Stop TTS */}
        {matchedItem && (
          <button
            type="button"
            onClick={() => {
              if (isSpeakingReply) {
                stopSpeaking();
                setIsSpeakingReply(false);
              } else {
                playReply(spokenReply);
              }
            }}
            className={`text-left rounded-2xl px-3.5 py-2.5 flex items-start gap-2.5 cursor-pointer bg-transparent border ${
              isDark
                ? 'border-white/10 text-[#cfcfd5] hover:bg-white/5'
                : 'border-black/10 text-[#3a3a40] hover:bg-black/4'
            }`}
          >
            {isSpeakingReply ? (
              <Square className="w-4 h-4 shrink-0 mt-0.5 text-[#d71921] fill-current" />
            ) : (
              <Volume2 className="w-4 h-4 shrink-0 mt-0.5 text-[#d71921]" />
            )}
            <span className="text-[14px] leading-[1.45]">
              {isSpeakingReply ? `${t(lang, 'speakingLabel')} ` : `${t(lang, 'spokenReplyLabel')} `}“{spokenReply}”
            </span>
          </button>
        )}

        {/* Quick Update Pills */}
        {matchedItem && (
          <div className="flex flex-wrap gap-1.5">
            {QUICK_UPDATES.map((upd) => (
              <button
                key={upd}
                type="button"
                onClick={() => applyStatusUpdate(upd)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer hando-tap border ${
                  isDark
                    ? 'bg-white/8 border-white/18 text-white hover:bg-white/14'
                    : 'bg-white/80 border-black/15 text-[#141416] hover:bg-white'
                }`}
              >
                + “{upd}”
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Bottom Speak an Update Bar */}
      {matchedItem && (
        <div
          className={`mt-auto rounded-[32px] p-3.5 flex gap-3 items-center shrink-0 ${
            isDark ? 'hando-dock-dark' : 'hando-dock-light'
          }`}
        >
        <button
          type="button"
          onClick={() => startVoiceFor('update')}
          disabled={isProcessingVoice}
          aria-label={activeMicMode === 'update' ? 'Stop and apply update' : 'Speak an update'}
          className={`shrink-0 w-14 h-14 rounded-full bg-[#d71921] text-white flex items-center justify-center hando-pulse-ring hando-tap cursor-pointer border-0 ${
            activeMicMode === 'update' ? 'animate-pulse ring-2 ring-white' : ''
          }`}
        >
          {isProcessingVoice ? (
            <Loader2 className="w-6 h-6 animate-spin" />
          ) : activeMicMode === 'update' ? (
            <Square className="w-5 h-5 fill-current" />
          ) : (
            <Mic className="w-6 h-6" />
          )}
        </button>
        <div className="flex-1 min-w-0 flex flex-col gap-1">
          <div className="font-bold text-sm leading-tight">
            {activeMicMode === 'update' ? t(lang, 'listeningToApply') : t(lang, 'speakAnUpdate')}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              applyStatusUpdate(updateText || 'Ready ho gaya, ₹450');
            }}
            className="flex items-center gap-1.5"
          >
            <input
              type="text"
              value={updateText}
              onChange={(e) => setUpdateText(e.target.value)}
              placeholder="“Ready ho gaya, ₹450”"
              className={`flex-1 min-w-0 h-8 px-2.5 rounded-full text-xs outline-none ${
                isDark
                  ? 'bg-white/10 text-white placeholder:text-white/50'
                  : 'bg-black/6 text-[#141416] placeholder:text-black/45'
              }`}
            />
            <button
              type="submit"
              aria-label="Apply update"
              className="w-8 h-8 rounded-full bg-[#d71921] text-white flex items-center justify-center shrink-0 cursor-pointer hando-tap border-0"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      </div>
      )}
    </div>
  );
};
