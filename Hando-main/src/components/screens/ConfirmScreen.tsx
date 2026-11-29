import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Home, Loader2, Mic, Play, Redo2, Square, Undo2, X } from 'lucide-react';
import { useHando } from '../../context/HandoContext';
import { I18nKey, t } from '../../utils/i18n';
import { filterProfanity } from '../../utils/profanityFilter';
import { speakBrowserVoice, speakText, stopSpeaking } from '../../utils/speech';
import { parseTextWithGemini, startRealVoiceCapture, VoiceCaptureSession } from '../../utils/voiceEngine';

type EditableField = 'customerName' | 'product' | 'reason' | 'updateBy';

const FIELD_META: Record<
  EditableField,
  { labelKey: I18nKey; suggestions: string[] }
> = {
  customerName: {
    labelKey: 'fieldCustomer',
    suggestions: ['Ramesh Kumar', 'Farhan Ali', 'Lakshmi N.', 'Sunita Devi', 'Karthik Raja'],
  },
  product: {
    labelKey: 'fieldProduct',
    suggestions: ['Mixer grinder', 'Ceiling fan', 'Redmi phone', 'Iron box', 'Prestige cooker'],
  },
  reason: {
    labelKey: 'fieldWhy',
    suggestions: ['Motor not starting', 'Speed very slow', 'Screen replacement', 'Water leakage', 'Power cord issue'],
  },
  updateBy: {
    labelKey: 'fieldUpdateBy',
    suggestions: ['Today, 6:00 PM', 'Today, 7:00 PM', 'Tomorrow, 11:00 AM', 'Tomorrow, 5:00 PM'],
  },
};

export const ConfirmScreen: React.FC = () => {
  const {
    customers,
    draftItem,
    canUndoDraft,
    canRedoDraft,
    isSavingRecord,
    settings,
    navigate,
    goHome,
    startListening,
    updateDraftField,
    undoDraft,
    redoDraft,
    confirmDraftToHandover,
    showToast,
  } = useHando();

  const isDark = settings.theme === 'dark';
  const lang = settings.screenLanguage;
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [editingField, setEditingField] = useState<EditableField | null>(null);
  const [fieldValue, setFieldValue] = useState('');
  const [isListeningCorrection, setIsListeningCorrection] = useState(false);
  const [isTranscribingCorrection, setIsTranscribingCorrection] = useState(false);
  const correctionSessionRef = useRef<VoiceCaptureSession | null>(null);

  const item = draftItem ?? {
    tagNumber: '042',
    tagCode: '#H-042',
    customerName: 'Ramesh Kumar',
    customerPhone: '98112 34521',
    product: 'Mixer grinder',
    reason: 'Motor not starting',
    updateBy: 'Today, 6:00 PM',
    dueToday: true,
    transcript: '',
  };

  const matchingCustomer = useMemo(() => {
    if (!item.customerName) return null;
    return customers.find(
      (c) =>
        c.name.toLowerCase() === item.customerName.toLowerCase() ||
        c.name.toLowerCase().includes(item.customerName.toLowerCase()) ||
        item.customerName.toLowerCase().includes(c.name.toLowerCase())
    );
  }, [customers, item.customerName]);

  const [isSamePersonConfirmed, setIsSamePersonConfirmed] = useState<boolean | null>(null);

  const detectedLang = useMemo(() => {
    if (/[\u0B80-\u0BFF]/.test(item.customerName) || /[\u0B80-\u0BFF]/.test(item.product)) return 'ta' as const;
    if (/[\u0900-\u097F]/.test(item.customerName) || /[\u0900-\u097F]/.test(item.product)) return 'hi' as const;
    return settings.screenLanguage;
  }, [item.customerName, item.product, settings.screenLanguage]);

  const spokenConfirmationText = `${item.customerName}, ${item.product}, ${item.reason}. Update ${item.updateBy}. Write tag ${item.tagNumber}. Sahi hai?`;
  const readBackQuote = `“${item.customerName}, ${item.product.toLowerCase()}, ${item.reason.toLowerCase()}. Update ${item.updateBy.toLowerCase()}. Sahi hai?”`;

  const playReadBack = useCallback(() => {
    speakBrowserVoice(spokenConfirmationText, detectedLang, {
      onStart: () => setIsSpeaking(true),
      onEnd: () => setIsSpeaking(false),
      onError: () => setIsSpeaking(false),
    });
  }, [detectedLang, spokenConfirmationText]);

  useEffect(() => {
    if (settings.spokenReadBack) {
      playReadBack();
    }
    return () => {
      stopSpeaking();
      correctionSessionRef.current?.cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleTogglePlay = () => {
    if (isSpeaking) {
      stopSpeaking();
      setIsSpeaking(false);
      return;
    }
    playReadBack();
  };

  const openEditor = (field: EditableField) => {
    stopSpeaking();
    setIsSpeaking(false);
    correctionSessionRef.current?.cancel();
    setIsListeningCorrection(false);
    setIsTranscribingCorrection(false);
    setEditingField(field);
    setFieldValue(item[field]);
  };

  const closeEditor = () => {
    correctionSessionRef.current?.cancel();
    correctionSessionRef.current = null;
    setIsListeningCorrection(false);
    setIsTranscribingCorrection(false);
    setEditingField(null);
  };

  const saveEditor = () => {
    if (!editingField) return;
    const filtered = filterProfanity(fieldValue.trim());
    if (filtered.hasProfanity) showToast('Inappropriate words were filtered');
    const clean = filtered.cleaned;
    if (clean) {
      updateDraftField(editingField, clean);
      if (settings.spokenReadBack) {
        speakText(`Updated ${t(lang, FIELD_META[editingField].labelKey)} to ${clean}`, settings.screenLanguage, true, {
          onStart: () => setIsSpeaking(true),
          onEnd: () => setIsSpeaking(false),
        });
      }
    }
    closeEditor();
  };

  const stripFieldPrefix = (raw: string): string =>
    raw
      .replace(
        /^(?:customer(?:\s+name)?|product|item|why|problem|issue|reason|update(?:\s+by)?|नाम|सामान|समस्या|பெயர்|பொருள்|காரணம்)\s*(?:is|:|=|-)?\s*/iu,
        ''
      )
      .trim();

  const handleVoiceCorrection = async () => {
    if (!editingField || isTranscribingCorrection) return;

    if (isListeningCorrection && correctionSessionRef.current) {
      const session = correctionSessionRef.current;
      correctionSessionRef.current = null;
      setIsListeningCorrection(false);
      setIsTranscribingCorrection(true);
      try {
        const res = await session.stop();
        let extracted = res.extracted;
        if (!extracted && res.transcript.trim()) {
          extracted = await parseTextWithGemini(
            res.transcript,
            'field',
            editingField,
            settings.voiceLanguages,
            settings.screenLanguage
          );
        }
        const cleanedRaw =
          (typeof extracted?.value === 'string' && extracted.value.trim()) ||
          stripFieldPrefix(res.transcript);
        const cleaned = filterProfanity(cleanedRaw).cleaned;
        if (cleaned) setFieldValue(cleaned);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Voice correction failed');
      } finally {
        setIsTranscribingCorrection(false);
      }
      return;
    }

    try {
      const session = await startRealVoiceCapture({
        mode: 'field',
        field: editingField,
        screenLanguage: settings.screenLanguage,
        voiceLanguages: settings.voiceLanguages,
        onInterimText: (txt) => {
          const clean = filterProfanity(stripFieldPrefix(txt)).cleaned;
          if (clean) setFieldValue(clean);
        },
      });
      correctionSessionRef.current = session;
      setIsListeningCorrection(true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Mic unavailable — type or pick a suggestion');
    }
  };

  if (!draftItem) {
    return (
      <div className="flex-1 flex flex-col gap-4 px-5 pt-7 pb-5">
        <div className="flex items-center justify-between gap-2">
          <div className="font-doto font-black text-[26px] leading-tight">
            {t(lang, 'savedPrefix')}
          </div>
          <button
            type="button"
            onClick={goHome}
            aria-label={t(lang, 'home')}
            title={t(lang, 'home')}
            className={`w-10 h-10 rounded-full flex items-center justify-center border cursor-pointer hando-tap ${
              isDark ? 'bg-white/8 border-white/20 text-white' : 'bg-white/75 border-black/15 text-[#141416]'
            }`}
          >
            <Home className="w-4 h-4" />
          </button>
        </div>
        <div
          className={`rounded-[28px] p-6 text-center flex flex-col items-center gap-3.5 ${
            isDark ? 'hando-card-dark text-[#b9b9c0]' : 'hando-card-light text-[#5f5f67]'
          }`}
        >
          <div className="text-sm">{t(lang, 'emptyCounterHint')}</div>
          <button
            type="button"
            onClick={() => startListening(null)}
            className="h-11 px-5 rounded-full bg-[#d71921] text-white font-bold text-xs cursor-pointer hando-tap border-0"
          >
            {t(lang, 'receiveByVoice')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex-1 flex flex-col gap-3 px-5 pt-7 pb-5 overflow-hidden">
      {/* Header with Undo / Redo / Home controls */}
      <div className="flex items-center justify-between gap-2">
        <div className="font-doto font-black text-[26px] leading-tight">
          {t(lang, 'savedPrefix')} {item.tagCode}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={undoDraft}
            disabled={!canUndoDraft}
            aria-label="Undo last field edit"
            title="Undo"
            className={`w-10 h-10 rounded-full flex items-center justify-center border cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
              isDark ? 'bg-white/8 border-white/20 text-white' : 'bg-white/75 border-black/15 text-[#141416]'
            }`}
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={redoDraft}
            disabled={!canRedoDraft}
            aria-label="Redo field edit"
            title="Redo"
            className={`w-10 h-10 rounded-full flex items-center justify-center border cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
              isDark ? 'bg-white/8 border-white/20 text-white' : 'bg-white/75 border-black/15 text-[#141416]'
            }`}
          >
            <Redo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              closeEditor();
              goHome();
            }}
            aria-label={t(lang, 'home')}
            title={t(lang, 'home')}
            className={`w-10 h-10 rounded-full flex items-center justify-center border cursor-pointer hando-tap ${
              isDark ? 'bg-white/8 border-white/20 text-white' : 'bg-white/75 border-black/15 text-[#141416]'
            }`}
          >
            <Home className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Spoken read-back banner */}
      <div className="flex gap-3 items-center rounded-[24px] p-3.5 bg-[#d71921] text-white shadow-md">
        <button
          type="button"
          onClick={handleTogglePlay}
          aria-label={isSpeaking ? 'Stop spoken confirmation' : 'Replay spoken confirmation'}
          className="shrink-0 w-12 h-12 rounded-full bg-white text-[#08080a] flex items-center justify-center hando-tap cursor-pointer border-0"
        >
          {isSpeaking ? <Square className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
        </button>
          <div className="flex-1 text-sm leading-[1.38] font-medium">
            <div>{readBackQuote}</div>
            {isSpeaking && (
              <div className="text-[11px] text-white/80 mt-0.5 font-semibold">{t(lang, 'speakingAloud')}</div>
            )}
          </div>
      </div>

      <div className={`text-[13px] ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
        {t(lang, 'tapFieldHint')}
      </div>

      {matchingCustomer && (!item.customerId || item.customerId !== matchingCustomer.id) && isSamePersonConfirmed === null && (
        <div className={`rounded-[20px] p-3.5 border border-dashed flex flex-col gap-2 ${
          isDark ? 'bg-white/6 border-white/25 text-white' : 'bg-white border-black/20 text-[#141416]'
        }`}>
          <div className="text-xs font-medium">
            Existing customer found: <b>{matchingCustomer.name}</b> ({matchingCustomer.phone}). Is this the same person?
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setIsSamePersonConfirmed(true);
                updateDraftField('customerName', matchingCustomer.name);
              }}
              className="flex-1 h-9 rounded-full bg-[#d71921] text-white font-bold text-xs cursor-pointer hando-tap border-0"
            >
              Yes, same person ✓
            </button>
            <button
              type="button"
              onClick={() => {
                setIsSamePersonConfirmed(false);
                updateDraftField('customerName', `${item.customerName} (New)`);
              }}
              className={`flex-1 h-9 rounded-full font-medium text-xs cursor-pointer border ${
                isDark ? 'bg-white/10 border-white/20 text-white' : 'bg-black/8 border-black/15 text-[#141416]'
              }`}
            >
              No, different person
            </button>
          </div>
        </div>
      )}

      {/* Editable Field Card */}
      <div
        className={`rounded-[28px] px-[18px] py-1 flex flex-col ${
          isDark ? 'hando-card-dark' : 'hando-card-light'
        }`}
      >
        {(
          [
            { key: 'customerName', label: t(lang, 'fieldCustomer'), val: item.customerName },
            { key: 'product', label: t(lang, 'fieldProduct'), val: item.product },
            { key: 'reason', label: t(lang, 'fieldWhy'), val: item.reason },
            { key: 'updateBy', label: t(lang, 'fieldUpdateBy'), val: item.updateBy },
          ] as Array<{ key: EditableField; label: string; val: string }>
        ).map((row, idx) => (
          <button
            key={row.key}
            type="button"
            onClick={() => openEditor(row.key)}
            className={`min-h-[66px] w-full text-left bg-transparent border-0 py-2 cursor-pointer text-inherit hando-tap ${
              idx < 3
                ? isDark
                  ? 'border-b border-dotted border-[#66666e]'
                  : 'border-b border-dotted border-[#b3b3ba]'
                : ''
            }`}
          >
            <span className={`block text-xs ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
              {row.label}
            </span>
            <span className="block text-[18px] font-bold leading-snug">{row.val}</span>
          </button>
        ))}
      </div>

      {/* Physical Tag Box */}
      <div
        className={`rounded-[24px] px-[18px] py-3 border border-dashed flex justify-between items-center ${
          isDark
            ? 'border-[#8a8a92] bg-[#101013] text-white'
            : 'border-[#7a7a82] bg-white/75 text-[#141416]'
        }`}
      >
        <div className={`text-[13px] leading-snug ${isDark ? 'text-[#cfcfd5]' : 'text-[#3a3a40]'}`}>
          {t(lang, 'writeTagLine1')}
          <br />
          {t(lang, 'writeTagLine2')}
        </div>
        <div className="font-doto font-black text-[42px] leading-none">{item.tagNumber}</div>
      </div>

      {/* Bottom Actions */}
      <div className="mt-auto flex gap-2.5 pt-1">
        <button
          type="button"
          onClick={() => {
            stopSpeaking();
            navigate('listening');
          }}
          className={`flex-1 h-16 rounded-full flex items-center justify-center font-medium hando-tap cursor-pointer ${
            isDark
              ? 'bg-white/10 border border-white/25 text-white'
              : 'bg-white/80 border border-black/15 text-[#141416]'
          }`}
        >
          {t(lang, 'redo')}
        </button>
        <button
          type="button"
          onClick={() => void confirmDraftToHandover()}
          disabled={isSavingRecord}
          className={`flex-[2] h-16 rounded-full flex items-center justify-center gap-2 font-bold text-[17px] hando-tap cursor-pointer border-0 disabled:opacity-60 ${
            isDark ? 'bg-white text-[#08080a]' : 'bg-[#141416] text-white'
          }`}
        >
          {isSavingRecord ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{t(lang, 'saving')}</span>
            </>
          ) : (
            <span>{t(lang, 'sahiHai')}</span>
          )}
        </button>
      </div>

      {/* In-frame Field Correction Sheet */}
      {editingField && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs flex items-end p-4"
          onClick={closeEditor}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full rounded-[28px] p-5 flex flex-col gap-3.5 shadow-2xl ${
              isDark
                ? 'bg-[#141418] border border-white/20 text-white'
                : 'bg-white border border-black/15 text-[#141416]'
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="font-bold text-base">
                {t(lang, 'correctPrefix')} {t(lang, FIELD_META[editingField].labelKey)}
              </div>
              <button
                type="button"
                onClick={closeEditor}
                aria-label="Close editor"
                className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer ${
                  isDark ? 'bg-white/10 text-white' : 'bg-black/8 text-[#141416]'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                autoFocus
                value={fieldValue}
                onChange={(e) => setFieldValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') saveEditor();
                }}
                className={`flex-1 h-12 rounded-2xl px-4 text-base font-medium outline-none focus:ring-2 focus:ring-[#d71921] ${
                  isDark
                    ? 'bg-white/8 border border-white/20 text-white'
                    : 'bg-[#f4f4f0] border border-black/15 text-[#141416]'
                }`}
              />
              <button
                type="button"
                onClick={handleVoiceCorrection}
                disabled={isTranscribingCorrection}
                aria-label={isListeningCorrection ? 'Stop speaking correction' : 'Speak correction'}
                className={`w-12 h-12 rounded-2xl bg-[#d71921] text-white flex items-center justify-center cursor-pointer hando-tap ${
                  isListeningCorrection ? 'animate-pulse ring-2 ring-white' : ''
                }`}
              >
                {isTranscribingCorrection ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <Mic className="w-5 h-5" />
                )}
              </button>
            </div>

            {isListeningCorrection && (
              <div className="text-xs text-[#ff8a84] font-medium">
                {t(lang, 'listeningToApply')}
              </div>
            )}

            <div className="flex flex-wrap gap-1.5">
              {(editingField === 'customerName' && customers.length > 0
                ? customers.slice(0, 5).map((c) => c.name)
                : FIELD_META[editingField].suggestions
              ).map((sug) => (
                <button
                  key={sug}
                  type="button"
                  onClick={() => {
                    updateDraftField(editingField, sug);
                    closeEditor();
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer border ${
                    isDark
                      ? 'bg-white/8 border-white/16 text-white hover:bg-white/15'
                      : 'bg-[#f4f4f0] border-black/12 text-[#141416] hover:bg-[#e8e8e2]'
                  }`}
                >
                  {sug}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={saveEditor}
              className="h-12 rounded-full bg-[#d71921] text-white font-bold text-sm cursor-pointer hando-tap"
            >
              {t(lang, 'updateBtnPrefix')} {t(lang, FIELD_META[editingField].labelKey)}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
