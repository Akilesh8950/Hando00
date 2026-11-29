import React, { useEffect, useRef, useState } from 'react';
import { Home, Loader2, Mic, Square } from 'lucide-react';
import { useHando } from '../../context/HandoContext';
import { parseNewCustomerUtterance } from '../../utils/fuzzyMatch';
import { t } from '../../utils/i18n';
import { filterProfanity } from '../../utils/profanityFilter';
import { parseTextWithGemini, startRealVoiceCapture, VoiceCaptureSession } from '../../utils/voiceEngine';

export const NewCustomerScreen: React.FC = () => {
  const { settings, goBack, goHome, addCustomer, openCustomerProfile, showToast } = useHando();
  const [isSaving, setIsSaving] = useState(false);
  const isDark = settings.theme === 'dark';
  const lang = settings.screenLanguage;

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [area, setArea] = useState('');
  const [note, setNote] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const sessionRef = useRef<VoiceCaptureSession | null>(null);

  useEffect(() => {
    return () => {
      sessionRef.current?.cancel();
    };
  }, []);

  const handleVoiceFill = async () => {
    if (isTranscribing) return;

    if (isRecording && sessionRef.current) {
      const session = sessionRef.current;
      sessionRef.current = null;
      setIsRecording(false);
      setIsTranscribing(true);
      try {
        const res = await session.stop();
        const fallback = parseNewCustomerUtterance(res.transcript);
        let extracted = res.extracted;
        if (!extracted && res.transcript.trim()) {
          extracted = await parseTextWithGemini(
            res.transcript,
            'customer',
            undefined,
            settings.voiceLanguages
          );
        }
        const aiName = typeof extracted?.name === 'string' ? filterProfanity(extracted.name.trim()).cleaned : '';
        const aiPhone = typeof extracted?.phone === 'string' ? extracted.phone.replace(/\D/g, '').slice(-10) : '';
        const aiArea = typeof extracted?.area === 'string' ? filterProfanity(extracted.area.trim()).cleaned : '';
        const aiNote = typeof extracted?.note === 'string' ? filterProfanity(extracted.note.trim()).cleaned : '';

        if (aiName || fallback.name) setName(aiName || fallback.name);
        if (aiPhone || fallback.phone) setPhone(aiPhone || fallback.phone);
        if (aiArea || fallback.area) setArea(aiArea || fallback.area);
        if (aiNote || fallback.note) setNote(aiNote || fallback.note);
        showToast('Customer details filled from voice');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Voice transcription failed');
      } finally {
        setIsTranscribing(false);
      }
      return;
    }

    try {
      const session = await startRealVoiceCapture({
        mode: 'customer',
        screenLanguage: settings.screenLanguage,
        voiceLanguages: settings.voiceLanguages,
        onInterimText: (txt) => {
          const parsed = parseNewCustomerUtterance(txt);
          if (parsed.name) setName(parsed.name);
          if (parsed.phone) setPhone(parsed.phone);
          if (parsed.area) setArea(parsed.area);
          if (parsed.note) setNote(parsed.note);
        },
      });
      sessionRef.current = session;
      setIsRecording(true);
      showToast('Speak name, mobile number & area… tap mic to stop');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Mic unavailable — type customer details');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    const cleanName = filterProfanity(name).cleaned.trim();
    if (!cleanName) {
      showToast('Enter customer name');
      return;
    }
    setIsSaving(true);
    try {
      const created = await addCustomer({
        name: cleanName,
        phone: phone.trim() || '98450 11223',
        area: filterProfanity(area).cleaned,
        landmark: filterProfanity(area).cleaned,
        note: filterProfanity(note).cleaned,
      });
      openCustomerProfile(created.id);
    } finally {
      setIsSaving(false);
    }
  };

  const inputClass = `h-[50px] rounded-[18px] px-[18px] text-base font-medium outline-none focus:ring-2 focus:ring-[#d71921] ${
    isDark
      ? 'bg-white/8 border border-white/18 text-white placeholder:text-white/40'
      : 'bg-white/80 border border-black/14 text-[#141416] placeholder:text-black/40'
  }`;

  return (
    <form
      onSubmit={handleSave}
      className="flex-1 flex flex-col gap-3 px-5 pt-7 pb-5 overflow-y-auto hando-scroll"
    >
      <div className="flex justify-between items-center gap-2">
        <div className="font-doto font-black text-[28px]">{t(lang, 'newCustomerTitle')}</div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              sessionRef.current?.cancel();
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
              goBack('customers');
            }}
            className="h-10 px-2 flex items-center text-sm font-medium cursor-pointer bg-transparent border-0 text-inherit"
          >
            {t(lang, 'cancel')}
          </button>
        </div>
      </div>

      {/* Speak details banner */}
      <div
        className={`flex items-center gap-3.5 rounded-[28px] p-3.5 ${
          isDark ? 'hando-card-dark' : 'hando-card-light'
        }`}
      >
        <button
          type="button"
          onClick={handleVoiceFill}
          disabled={isTranscribing}
          aria-label={isRecording ? 'Stop recording customer details' : 'Speak customer details'}
          className={`shrink-0 w-[60px] h-[60px] rounded-full bg-[#d71921] text-white flex items-center justify-center hando-pulse-ring hando-tap cursor-pointer border-0 ${
            isRecording ? 'animate-pulse ring-2 ring-white' : ''
          }`}
        >
          {isTranscribing ? (
            <Loader2 className="w-6 h-6 animate-spin" />
          ) : isRecording ? (
            <Square className="w-5 h-5 fill-current" />
          ) : (
            <Mic className="w-[26px] h-[26px]" />
          )}
        </button>
        <div>
          <div className="font-bold text-base">
            {isRecording
              ? t(lang, 'recordingTapStop')
              : isTranscribing
              ? t(lang, 'transcribing')
              : t(lang, 'speakDetails')}
          </div>
          <div className={`text-[13px] ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
            e.g. “Sunita Devi, 98450..., near bus stand”
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="nc-name" className={`text-[13px] ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
          {t(lang, 'nameLabel')}
        </label>
        <input
          id="nc-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t(lang, 'customerFullName')}
          className={inputClass}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="nc-phone" className={`text-[13px] ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
          {t(lang, 'mobileNumber')}
        </label>
        <input
          id="nc-phone"
          type="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder={t(lang, 'tenDigitNumber')}
          className={inputClass}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="nc-area" className={`text-[13px] ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
          {t(lang, 'landmarkLabel')} ({t(lang, 'areaLandmark')})
        </label>
        <input
          id="nc-area"
          value={area}
          onChange={(e) => setArea(e.target.value)}
          placeholder="Landmark (e.g. Near bus stand, Clock Tower)"
          className={inputClass}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="nc-note" className={`text-[13px] ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
          {t(lang, 'noteLabel')}
        </label>
        <input
          id="nc-note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Profile note or preferences (optional)"
          className={inputClass}
        />
      </div>

      <div className={`text-[13px] ${isDark ? 'text-[#b9b9c0]' : 'text-[#5f5f67]'}`}>
        {t(lang, 'numberPrivacyNote')}
      </div>

      <button
        type="submit"
        disabled={isSaving}
        className={`mt-auto h-16 flex-none rounded-full flex items-center justify-center gap-2 font-bold text-[17px] hando-tap cursor-pointer border-0 disabled:opacity-60 ${
          isDark ? 'bg-white text-[#08080a]' : 'bg-[#141416] text-white'
        }`}
      >
        {isSaving ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>{t(lang, 'saving')}</span>
          </>
        ) : (
          <span>{t(lang, 'saveCustomer')}</span>
        )}
      </button>
    </form>
  );
};
