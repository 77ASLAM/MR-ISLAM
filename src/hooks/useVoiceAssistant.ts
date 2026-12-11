import { useCallback, useEffect, useRef, useState } from 'react';
import type { AssistantState, MemoryCategory, MemoryItem, VoiceOption } from '../types/assistant';
import { apiUrl, wsUrl } from '../utils/api';
import { extractWakeWordCommand } from '../utils/storage';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: Event & { error?: string }) => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function pcm16ToBase64(float32: Float32Array): string {
  const buf = new ArrayBuffer(float32.length * 2);
  const view = new DataView(buf);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToFloat32Pcm(base64: string): Float32Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const count = Math.floor(bytes.byteLength / 2);
  const out = new Float32Array(new ArrayBuffer(count * 4));
  for (let i = 0; i < count; i++) {
    out[i] = view.getInt16(i * 2, true) / 32768;
  }
  return out;
}

function safeCloseAudioContext(ctx: AudioContext | null | undefined): void {
  if (!ctx || ctx.state === 'closed') return;
  try {
    void ctx.close().catch(() => {
      // ignore already-closed race conditions
    });
  } catch {
    // ignore synchronous InvalidStateError
  }
}

interface UseVoiceAssistantOptions {
  voiceName: VoiceOption;
  wakeWordEnabled: boolean;
  assistantState: AssistantState;
  setAssistantState: (state: AssistantState) => void;
  memories: MemoryItem[];
  allowMemorySuggestions: boolean;
  incognitoMode: boolean;
  onTranscriptReady: (text: string, fromVoice: boolean) => void;
  onLiveTranscript: (role: 'user' | 'assistant', text: string) => void;
  onLiveMemoryProposal: (proposal: {
    category: MemoryCategory;
    title: string;
    content: string;
  }) => void;
  onError: (message: string) => void;
}

export function useVoiceAssistant(options: UseVoiceAssistantOptions) {
  const {
    voiceName,
    wakeWordEnabled,
    assistantState,
    setAssistantState,
    memories,
    allowMemorySuggestions,
    incognitoMode,
    onTranscriptReady,
    onLiveTranscript,
    onLiveMemoryProposal,
    onError,
  } = options;

  const audioLevelRef = useRef<number>(0);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [wakeStatus, setWakeStatus] = useState<'off' | 'standby' | 'unsupported'>('off');
  const [isRecordingMic, setIsRecordingMic] = useState(false);
  const [isLiveActive, setIsLiveActive] = useState(false);

  const ttsContextRef = useRef<AudioContext | null>(null);
  const ttsSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const meterRafRef = useRef<number>(0);

  const micStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const activeRecogRef = useRef<SpeechRecognitionLike | null>(null);
  const wakeRecogRef = useRef<SpeechRecognitionLike | null>(null);
  const isRecordingRef = useRef(false);
  const isLiveRef = useRef(false);
  const stateRef = useRef(assistantState);

  // Live WebSocket refs
  const liveWsRef = useRef<WebSocket | null>(null);
  const liveInCtxRef = useRef<AudioContext | null>(null);
  const liveOutCtxRef = useRef<AudioContext | null>(null);
  const liveNextTimeRef = useRef<number>(0);
  const liveSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());

  const callbacksRef = useRef({
    onTranscriptReady,
    onLiveTranscript,
    onLiveMemoryProposal,
    onError,
    setAssistantState,
  });
  callbacksRef.current = {
    onTranscriptReady,
    onLiveTranscript,
    onLiveMemoryProposal,
    onError,
    setAssistantState,
  };

  useEffect(() => {
    stateRef.current = assistantState;
  }, [assistantState]);

  const playWakeChime = useCallback(() => {
    try {
      const ctx = new AudioContext();
      const now = ctx.currentTime;
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();

      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(523.25, now);
      osc1.frequency.exponentialRampToValueAtTime(783.99, now + 0.16);

      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(659.25, now + 0.08);
      osc2.frequency.exponentialRampToValueAtTime(1046.5, now + 0.24);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.14, now + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);

      osc1.start(now);
      osc2.start(now + 0.08);
      osc1.stop(now + 0.36);
      osc2.stop(now + 0.38);
      window.setTimeout(() => safeCloseAudioContext(ctx), 500);
    } catch {
      // ignore audio context restrictions
    }
  }, []);

  const stopSpeaking = useCallback(() => {
    cancelAnimationFrame(meterRafRef.current);
    if (ttsSourceRef.current) {
      try {
        ttsSourceRef.current.stop();
        ttsSourceRef.current.disconnect();
      } catch {
        // ignore
      }
      ttsSourceRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    audioLevelRef.current = 0;
    if (stateRef.current === 'speaking') {
      callbacksRef.current.setAssistantState('idle');
    }
  }, []);

  const speakArabic = useCallback(
    async (text: string) => {
      if (!text.trim()) return;
      stopSpeaking();
      callbacksRef.current.setAssistantState('speaking');

      try {
        const res = await fetch(apiUrl('/api/tts'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, voiceName }),
        });

        if (!res.ok) {
          throw new Error('TTS API failed');
        }

        const data = (await res.json()) as { audioBase64?: string };
        if (!data.audioBase64) {
          throw new Error('Empty audio payload');
        }

        const binary = atob(data.audioBase64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }

        if (!ttsContextRef.current || ttsContextRef.current.state === 'closed') {
          ttsContextRef.current = new AudioContext();
        }
        const ctx = ttsContextRef.current;
        if (ctx.state === 'suspended') {
          await ctx.resume();
        }

        const audioBuffer = await ctx.decodeAudioData(bytes.buffer.slice(0));
        const source = ctx.createBufferSource();
        source.buffer = audioBuffer;

        const analyser = ctx.createAnalyser();
        analyser.fftSize = 128;
        const freqData = new Uint8Array(analyser.frequencyBinCount);

        source.connect(analyser);
        analyser.connect(ctx.destination);
        ttsSourceRef.current = source;

        const updateMeter = () => {
          if (ttsSourceRef.current !== source) return;
          analyser.getByteFrequencyData(freqData);
          let sum = 0;
          for (let i = 0; i < freqData.length; i++) sum += freqData[i];
          audioLevelRef.current = Math.min(1, sum / (freqData.length * 110));
          meterRafRef.current = requestAnimationFrame(updateMeter);
        };
        updateMeter();

        source.onended = () => {
          cancelAnimationFrame(meterRafRef.current);
          if (ttsSourceRef.current === source) {
            ttsSourceRef.current = null;
          }
          audioLevelRef.current = 0;
          if (!isLiveRef.current && !isRecordingRef.current) {
            callbacksRef.current.setAssistantState('idle');
          }
        };

        source.start(0);
      } catch {
        // Fallback to native browser Arabic TTS if offline or TTS error
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          const utter = new SpeechSynthesisUtterance(text);
          utter.lang = 'ar-SA';
          utter.rate = 1.0;
          utter.onend = () => {
            audioLevelRef.current = 0;
            callbacksRef.current.setAssistantState('idle');
          };
          utter.onerror = () => {
            audioLevelRef.current = 0;
            callbacksRef.current.setAssistantState('idle');
          };
          window.speechSynthesis.speak(utter);
        } else {
          callbacksRef.current.setAssistantState('idle');
        }
      }
    },
    [stopSpeaking, voiceName]
  );

  const stopMicCapture = useCallback(() => {
    isRecordingRef.current = false;
    setIsRecordingMic(false);
    setInterimTranscript('');
    audioLevelRef.current = 0;

    if (activeRecogRef.current) {
      try {
        activeRecogRef.current.stop();
      } catch {
        // ignore
      }
      activeRecogRef.current = null;
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }

    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
  }, []);

  const startMicCapture = useCallback(async () => {
    if (isLiveRef.current) return;
    if (isRecordingRef.current) {
      stopMicCapture();
      if (stateRef.current === 'listening') {
        callbacksRef.current.setAssistantState('idle');
      }
      return;
    }

    stopSpeaking();

    // Pause wake-word recognizer while active mic capture is running
    if (wakeRecogRef.current) {
      try {
        wakeRecogRef.current.abort();
      } catch {
        // ignore
      }
      wakeRecogRef.current = null;
    }

    isRecordingRef.current = true;
    setIsRecordingMic(true);
    callbacksRef.current.setAssistantState('listening');

    const SpeechCtor = getSpeechRecognitionCtor();
    if (SpeechCtor) {
      let finalCaptured = '';
      let meterCtx: AudioContext | null = null;
      let stream: MediaStream | null = null;

      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        micStreamRef.current = stream;
        meterCtx = new AudioContext();
        const src = meterCtx.createMediaStreamSource(stream);
        const analyser = meterCtx.createAnalyser();
        analyser.fftSize = 128;
        src.connect(analyser);
        const buf = new Uint8Array(analyser.frequencyBinCount);
        const tickMeter = () => {
          if (!isRecordingRef.current) {
            safeCloseAudioContext(meterCtx);
            return;
          }
          analyser.getByteFrequencyData(buf);
          let sum = 0;
          for (let i = 0; i < buf.length; i++) sum += buf[i];
          audioLevelRef.current = Math.min(1, sum / (buf.length * 90));
          requestAnimationFrame(tickMeter);
        };
        tickMeter();
      } catch {
        // SpeechRecognition can still attempt its own permission prompt
      }

      const recog = new SpeechCtor();
      recog.lang = 'ar-SA';
      recog.continuous = false;
      recog.interimResults = true;
      activeRecogRef.current = recog;

      recog.onresult = (ev) => {
        let interim = '';
        let finalStr = '';
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const piece = ev.results[i][0].transcript;
          if (ev.results[i].isFinal) {
            finalStr += piece + ' ';
          } else {
            interim += piece;
          }
        }
        if (finalStr) finalCaptured += finalStr;
        setInterimTranscript((finalCaptured + interim).trim());
      };

      recog.onerror = () => {
        stopMicCapture();
        safeCloseAudioContext(meterCtx);
        callbacksRef.current.setAssistantState('idle');
        callbacksRef.current.onError('تعذر سماع الصوت بوضوح. تأكد من صلاحية الميكروفون أو جرّب التحدث مرة أخرى.');
      };

      recog.onend = () => {
        const resultText = finalCaptured.trim();
        stopMicCapture();
        safeCloseAudioContext(meterCtx);
        if (resultText) {
          callbacksRef.current.onTranscriptReady(resultText, true);
        } else {
          callbacksRef.current.setAssistantState('idle');
        }
      };

      try {
        recog.start();
        return;
      } catch {
        // Fall through to MediaRecorder + Gemini transcription
        stopMicCapture();
        safeCloseAudioContext(meterCtx);
      }
    }

    // Fallback: Record audio and transcribe via /api/transcribe (gemini-3.5-transcribe)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      isRecordingRef.current = true;
      setIsRecordingMic(true);
      callbacksRef.current.setAssistantState('listening');

      const chunks: BlobPart[] = [];
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
      const recorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = recorder;

      const meterCtx = new AudioContext();
      const src = meterCtx.createMediaStreamSource(stream);
      const analyser = meterCtx.createAnalyser();
      analyser.fftSize = 128;
      src.connect(analyser);
      const buf = new Uint8Array(analyser.frequencyBinCount);
      const tickMeter = () => {
        if (!isRecordingRef.current) {
          safeCloseAudioContext(meterCtx);
          return;
        }
        analyser.getByteFrequencyData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i];
        audioLevelRef.current = Math.min(1, sum / (buf.length * 90));
        requestAnimationFrame(tickMeter);
      };
      tickMeter();

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      recorder.onstop = async () => {
        safeCloseAudioContext(meterCtx);
        const blob = new Blob(chunks, { type: mimeType });
        if (blob.size < 400) {
          callbacksRef.current.setAssistantState('idle');
          return;
        }
        callbacksRef.current.setAssistantState('thinking');
        try {
          const arrayBuf = await blob.arrayBuffer();
          const bytes = new Uint8Array(arrayBuf);
          let binary = '';
          for (let i = 0; i < bytes.length; i++) {
            binary += String.fromCharCode(bytes[i]);
          }
          const audioBase64 = btoa(binary);
          const res = await fetch(apiUrl('/api/transcribe'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ audioBase64, mimeType }),
          });
          const data = (await res.json()) as { text?: string; error?: string };
          if (!res.ok) throw new Error(data.error || 'فشل النسخ الصوتي');
          if (data.text?.trim()) {
            callbacksRef.current.onTranscriptReady(data.text.trim(), true);
          } else {
            callbacksRef.current.setAssistantState('idle');
          }
        } catch (err) {
          callbacksRef.current.setAssistantState('idle');
          callbacksRef.current.onError(
            err instanceof Error ? err.message : 'تعذر تحويل الصوت إلى نص.'
          );
        }
      };

      recorder.start();
    } catch {
      isRecordingRef.current = false;
      setIsRecordingMic(false);
      callbacksRef.current.setAssistantState('idle');
      callbacksRef.current.onError('يرجى السماح بالوصول إلى الميكروفون من إعدادات المتصفح أو الهاتف.');
    }
  }, [stopMicCapture, stopSpeaking]);

  // Continuous "يا مستر إسلام" wake-word listener
  useEffect(() => {
    if (!wakeWordEnabled) {
      setWakeStatus('off');
      if (wakeRecogRef.current) {
        try {
          wakeRecogRef.current.abort();
        } catch {
          // ignore
        }
        wakeRecogRef.current = null;
      }
      return;
    }

    const SpeechCtor = getSpeechRecognitionCtor();
    if (!SpeechCtor) {
      setWakeStatus('unsupported');
      return;
    }

    if (isRecordingMic || isLiveActive || assistantState === 'speaking') {
      return;
    }

    let cancelled = false;

    const startWakeListener = () => {
      if (cancelled || isRecordingRef.current || isLiveRef.current) return;
      const recog = new SpeechCtor();
      recog.lang = 'ar-SA';
      recog.continuous = true;
      recog.interimResults = true;
      wakeRecogRef.current = recog;

      recog.onresult = (ev) => {
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const text = ev.results[i][0].transcript;
          const { triggered, command } = extractWakeWordCommand(text);
          if (triggered) {
            if (ev.results[i].isFinal && command.length >= 2) {
              try {
                recog.abort();
              } catch {
                // ignore
              }
              playWakeChime();
              callbacksRef.current.onTranscriptReady(command, true);
              return;
            } else if (ev.results[i].isFinal || !command) {
              try {
                recog.abort();
              } catch {
                // ignore
              }
              playWakeChime();
              void startMicCapture();
              return;
            }
          }
        }
      };

      recog.onerror = () => {
        // Quietly recover on no-speech timeouts
      };

      recog.onend = () => {
        if (!cancelled && !isRecordingRef.current && !isLiveRef.current && stateRef.current === 'idle') {
          window.setTimeout(startWakeListener, 450);
        }
      };

      try {
        recog.start();
        setWakeStatus('standby');
      } catch {
        setWakeStatus('unsupported');
      }
    };

    startWakeListener();

    return () => {
      cancelled = true;
      if (wakeRecogRef.current) {
        try {
          wakeRecogRef.current.abort();
        } catch {
          // ignore
        }
        wakeRecogRef.current = null;
      }
    };
  }, [wakeWordEnabled, isRecordingMic, isLiveActive, assistantState, playWakeChime, startMicCapture]);

  // Real-time Gemini Live Voice Session
  const stopLiveSession = useCallback(() => {
    isLiveRef.current = false;
    setIsLiveActive(false);
    audioLevelRef.current = 0;

    liveSourcesRef.current.forEach((src) => {
      try {
        src.stop();
      } catch {
        // ignore
      }
    });
    liveSourcesRef.current.clear();

    if (liveWsRef.current) {
      try {
        liveWsRef.current.close();
      } catch {
        // ignore
      }
      liveWsRef.current = null;
    }

    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }

    if (liveInCtxRef.current) {
      safeCloseAudioContext(liveInCtxRef.current);
      liveInCtxRef.current = null;
    }

    if (liveOutCtxRef.current) {
      safeCloseAudioContext(liveOutCtxRef.current);
      liveOutCtxRef.current = null;
    }

    callbacksRef.current.setAssistantState('idle');
  }, []);

  const startLiveSession = useCallback(async () => {
    if (isLiveRef.current) {
      stopLiveSession();
      return;
    }

    stopMicCapture();
    stopSpeaking();

    if (wakeRecogRef.current) {
      try {
        wakeRecogRef.current.abort();
      } catch {
        // ignore
      }
      wakeRecogRef.current = null;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;

      const inCtx = new AudioContext({ sampleRate: 16000 });
      const outCtx = new AudioContext({ sampleRate: 24000 });
      liveInCtxRef.current = inCtx;
      liveOutCtxRef.current = outCtx;
      liveNextTimeRef.current = outCtx.currentTime;

      const ws = new WebSocket(wsUrl('/ws/live'));
      liveWsRef.current = ws;
      isLiveRef.current = true;
      setIsLiveActive(true);
      callbacksRef.current.setAssistantState('live');

      let inputBufferText = '';
      let outputBufferText = '';

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: 'init',
            voiceName,
            memories: memories.map((m) => ({
              category: m.category,
              title: m.title,
              content: m.content,
              completed: m.completed,
            })),
            allowMemorySuggestions,
            incognitoMode,
          })
        );
      };

      ws.onmessage = (event) => {
        const msg = JSON.parse(event.data as string) as {
          type: string;
          data?: string;
          text?: string;
          error?: string;
          proposal?: { category: MemoryCategory; title: string; content: string };
        };

        if (msg.type === 'ready') {
          const source = inCtx.createMediaStreamSource(stream);
          const processor = inCtx.createScriptProcessor(4096, 1, 1);
          source.connect(processor);
          processor.connect(inCtx.destination);

          processor.onaudioprocess = (ev) => {
            if (!isLiveRef.current || ws.readyState !== WebSocket.OPEN) return;
            const channel = ev.inputBuffer.getChannelData(0);
            let sum = 0;
            for (let i = 0; i < channel.length; i++) sum += Math.abs(channel[i]);
            const level = Math.min(1, (sum / channel.length) * 6);
            if (level > audioLevelRef.current * 0.8) {
              audioLevelRef.current = level;
            }
            ws.send(JSON.stringify({ type: 'audio', data: pcm16ToBase64(channel) }));
          };
        } else if (msg.type === 'audio' && msg.data && liveOutCtxRef.current) {
          const pcm = base64ToFloat32Pcm(msg.data);
          const buffer = outCtx.createBuffer(1, pcm.length, 24000);
          buffer.copyToChannel(pcm, 0);

          const src = outCtx.createBufferSource();
          src.buffer = buffer;
          src.connect(outCtx.destination);

          const startAt = Math.max(outCtx.currentTime, liveNextTimeRef.current);
          src.start(startAt);
          liveNextTimeRef.current = startAt + buffer.duration;
          liveSourcesRef.current.add(src);

          let peak = 0;
          for (let i = 0; i < pcm.length; i += 8) {
            const abs = Math.abs(pcm[i]);
            if (abs > peak) peak = abs;
          }
          audioLevelRef.current = Math.min(1, peak * 1.8);

          src.onended = () => {
            liveSourcesRef.current.delete(src);
            if (liveSourcesRef.current.size === 0) {
              audioLevelRef.current = 0.08;
            }
          };
        } else if (msg.type === 'interrupted') {
          liveSourcesRef.current.forEach((s) => {
            try {
              s.stop();
            } catch {
              // ignore
            }
          });
          liveSourcesRef.current.clear();
          liveNextTimeRef.current = outCtx.currentTime;
        } else if (msg.type === 'inputTranscript' && msg.text) {
          inputBufferText += msg.text;
        } else if (msg.type === 'outputTranscript' && msg.text) {
          if (inputBufferText.trim()) {
            callbacksRef.current.onLiveTranscript('user', inputBufferText.trim());
            inputBufferText = '';
          }
          outputBufferText += msg.text;
        } else if (msg.type === 'turnComplete') {
          if (inputBufferText.trim()) {
            callbacksRef.current.onLiveTranscript('user', inputBufferText.trim());
            inputBufferText = '';
          }
          if (outputBufferText.trim()) {
            callbacksRef.current.onLiveTranscript('assistant', outputBufferText.trim());
            outputBufferText = '';
          }
        } else if (msg.type === 'memoryProposal' && msg.proposal) {
          callbacksRef.current.onLiveMemoryProposal(msg.proposal);
        } else if (msg.type === 'error') {
          callbacksRef.current.onError(msg.error || 'تعذر تشغيل المحادثة الحية.');
          stopLiveSession();
        }
      };

      ws.onerror = () => {
        callbacksRef.current.onError('فشل الاتصال بالمحادثة الصوتية الحية.');
        stopLiveSession();
      };

      ws.onclose = () => {
        if (isLiveRef.current) {
          stopLiveSession();
        }
      };
    } catch {
      callbacksRef.current.onError('يرجى السماح بصلاحية الميكروفون لبدء المحادثة الصوتية الحية.');
      stopLiveSession();
    }
  }, [
    allowMemorySuggestions,
    incognitoMode,
    memories,
    stopLiveSession,
    stopMicCapture,
    stopSpeaking,
    voiceName,
  ]);

  useEffect(() => {
    return () => {
      stopMicCapture();
      stopSpeaking();
      stopLiveSession();
      safeCloseAudioContext(ttsContextRef.current);
      ttsContextRef.current = null;
    };
  }, [stopLiveSession, stopMicCapture, stopSpeaking]);

  return {
    audioLevelRef,
    interimTranscript,
    wakeStatus,
    isRecordingMic,
    isLiveActive,
    startMicCapture,
    stopMicCapture,
    speakArabic,
    stopSpeaking,
    startLiveSession,
    stopLiveSession,
  };
}
