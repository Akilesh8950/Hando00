import { getFirebaseIdToken } from '../lib/firebase';
import { ScreenLanguageCode, VoiceLanguageCode } from '../types/hando';
import { filterProfanity, sanitizeExtractedProfanity } from './profanityFilter';
import { isSpeechRecognitionSupported, startSpeechRecognition } from './speech';

export type VoiceCaptureMode = 'receive' | 'ask' | 'update' | 'customer' | 'field';

export interface VoiceTranscriptionResult {
  transcript: string;
  extracted: Record<string, unknown> | null;
  source: 'gemini' | 'webspeech';
}

export interface VoiceCaptureSession {
  stop: () => Promise<VoiceTranscriptionResult>;
  cancel: () => void;
}

function pickSupportedMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read recorded audio'));
    reader.readAsDataURL(blob);
  });
}

export async function startRealVoiceCapture(options: {
  mode: VoiceCaptureMode;
  field?: string;
  screenLanguage: ScreenLanguageCode;
  voiceLanguages: VoiceLanguageCode[];
  onLevel?: (level: number) => void;
  onInterimText?: (text: string) => void;
}): Promise<VoiceCaptureSession> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    !navigator.mediaDevices.getUserMedia
  ) {
    throw new Error('Microphone recording is not supported in this browser.');
  }

  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
  });

  const mimeType = pickSupportedMimeType();
  const recorder = mimeType
    ? new MediaRecorder(stream, { mimeType })
    : new MediaRecorder(stream);

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) {
      chunks.push(ev.data);
    }
  };

  // Real-time audio level meter via AudioContext
  let audioCtx: AudioContext | null = null;
  let rafId = 0;
  if (options.onLevel && typeof AudioContext !== 'undefined') {
    try {
      audioCtx = new AudioContext();
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);

      const tick = () => {
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const avg = sum / data.length;
        const normalized = Math.min(1, avg / 55);
        options.onLevel?.(normalized);
        rafId = window.requestAnimationFrame(tick);
      };
      rafId = window.requestAnimationFrame(tick);
    } catch {
      // ignore analyser errors
    }
  }

  // Optional parallel live captions via browser SpeechRecognition (honors configured voiceLanguages)
  let liveTranscript = '';
  let stopWebSpeech: (() => void) | null = null;
  if (isSpeechRecognitionSupported()) {
    stopWebSpeech = startSpeechRecognition(
      options.screenLanguage,
      (txt) => {
        const clean = filterProfanity(txt).cleaned;
        liveTranscript = clean;
        options.onInterimText?.(clean);
      },
      () => {
        // Ignore interim speech recognition error because Gemini audio transcription handles the full recording
      },
      () => {},
      options.voiceLanguages
    );
  }

  const cleanupMedia = () => {
    if (rafId) window.cancelAnimationFrame(rafId);
    options.onLevel?.(0);
    stopWebSpeech?.();
    stopWebSpeech = null;
    stream.getTracks().forEach((track) => track.stop());
    if (audioCtx && audioCtx.state !== 'closed') {
      audioCtx.close().catch(() => {});
    }
  };

  recorder.start(250);

  return {
    cancel: () => {
      try {
        if (recorder.state !== 'inactive') recorder.stop();
      } catch {
        // ignore
      }
      cleanupMedia();
    },
    stop: async () => {
      const blob: Blob = await new Promise((resolve) => {
        if (recorder.state === 'inactive') {
          resolve(new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }));
          return;
        }
        recorder.onstop = () => {
          resolve(new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }));
        };
        recorder.stop();
      });

      cleanupMedia();

      if (blob.size < 400 && liveTranscript.trim()) {
        return {
          transcript: liveTranscript.trim(),
          extracted: null,
          source: 'webspeech',
        };
      }

      const audioBase64 = await blobToBase64(blob);
      const token = await getFirebaseIdToken();
      if (!token && liveTranscript.trim()) {
        return {
          transcript: liveTranscript.trim(),
          extracted: null,
          source: 'webspeech',
        };
      }

      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 14000);
      let res: Response;
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (token) headers.Authorization = `Bearer ${token}`;
        res = await fetch('/api/voice/transcribe', {
          method: 'POST',
          headers,
          signal: controller.signal,
          body: JSON.stringify({
            audioBase64,
            mimeType: blob.type || mimeType || 'audio/webm',
            mode: options.mode,
            field: options.field,
            voiceLanguages: options.voiceLanguages,
            screenLanguage: options.screenLanguage,
          }),
        });
      } catch (err) {
        if (liveTranscript.trim()) {
          return {
            transcript: liveTranscript.trim(),
            extracted: null,
            source: 'webspeech',
          };
        }
        if (err instanceof Error && err.name === 'AbortError') {
          throw new Error('Voice transcription timed out — please try a shorter clip');
        }
        throw err;
      } finally {
        window.clearTimeout(timeoutId);
      }

      const data = (await res.json().catch(() => ({}))) as {
        transcript?: string;
        extracted?: Record<string, unknown>;
        error?: string;
      };

      if (!res.ok) {
        if (liveTranscript.trim()) {
          return {
            transcript: liveTranscript.trim(),
            extracted: null,
            source: 'webspeech',
          };
        }
        throw new Error(data.error || `Voice recognition failed (${res.status})`);
      }

      return {
        transcript: filterProfanity((data.transcript || liveTranscript).trim()).cleaned,
        extracted: sanitizeExtractedProfanity(data.extracted ?? null).cleaned,
        source: 'gemini',
      };
    },
  };
}

export async function parseTextWithGemini(
  text: string,
  mode: VoiceCaptureMode,
  field?: string,
  voiceLanguages?: VoiceLanguageCode[],
  screenLanguage?: ScreenLanguageCode
): Promise<Record<string, unknown> | null> {
  const token = await getFirebaseIdToken();
  if (!token) return null;

  const cleanText = filterProfanity(text).cleaned;
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch('/api/voice/parse', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      signal: controller.signal,
      body: JSON.stringify({ text: cleanText, mode, field, voiceLanguages, screenLanguage }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { extracted?: Record<string, unknown> };
    return sanitizeExtractedProfanity(data.extracted ?? null).cleaned;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeoutId);
  }
}
