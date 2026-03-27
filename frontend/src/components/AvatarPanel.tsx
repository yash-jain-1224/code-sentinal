/**
 * AvatarPanel — Real AI Avatar assistant (Lisa) powered by Azure AI Foundry.
 *
 * • Shows real Lisa video from Azure batch synthesis (VP9/WebM, transparent bg)
 * • Instant TTS audio playback while video loads in background (~15s)
 * • Mic / voice input via Azure Cognitive Services Speech SDK (no Google, no network errors)
 * • Live report updates via chat
 */
import { useState, useRef, useEffect, useCallback } from 'react';
import * as SpeechSDK from 'microsoft-cognitiveservices-speech-sdk';
import { motion, AnimatePresence } from 'framer-motion';
import {
  XMarkIcon,
  PaperAirplaneIcon,
  SparklesIcon,
  ArrowPathIcon,
  StopIcon,
  SpeakerWaveIcon,
  ShieldCheckIcon,
  CloudIcon,
  CpuChipIcon,
  BoltIcon,
  DocumentTextIcon,
  CheckCircleIcon,
} from '@heroicons/react/24/outline';
import { MicrophoneIcon as MicSolid } from '@heroicons/react/24/solid';
import type { ChatMessage, ChatResponse } from '@/types';
import { api } from '@/services/api';
import toast from 'react-hot-toast';

interface AvatarPanelProps {
  isOpen: boolean;
  onClose: () => void;
  reportId: string;
  onReportUpdated?: (sections: string[]) => void;
}

type VideoState = 'idle' | 'synthesizing' | 'ready' | 'playing';

const QUICK_ACTIONS = [
  { label: 'Explain overview',         icon: DocumentTextIcon, message: 'Explain the executive summary of this report' },
  { label: 'Security insights',        icon: ShieldCheckIcon,  message: 'What are the main security concerns in this codebase?' },
  { label: 'Improve architecture',     icon: CpuChipIcon,      message: 'Suggest architecture improvements for this project' },
  { label: 'Cloud optimization',       icon: CloudIcon,        message: 'How can I optimize this project for Azure deployment?' },
  { label: 'Performance tips',         icon: BoltIcon,         message: 'What performance bottlenecks should I address first?' },
  { label: 'Convert to microservices', icon: SparklesIcon,     message: 'Convert the architecture section to a microservices pattern' },
];

const SECTION_LABELS: Record<string, string> = {
  executive_summary:    'Executive Summary',
  tech_stack:           'Technology Stack',
  security_findings:    'Security Assessment',
  code_quality:         'Code Quality',
  cloud_readiness:      'Cloud Readiness',
  deployment_strategy:  'Deployment Strategy',
  recommendations:      'Recommendations',
  performance_analysis: 'Performance',
};

// (Azure Speech SDK imported above — no browser Web Speech API types needed)

// ── Module-level idle video cache (survives panel open/close) ─────────────
// So we only poll once per page load, not on every open.
const idleVideoCache: { url: string | null; status: 'idle' | 'polling' | 'ready' | 'failed' } = {
  url: null,
  status: 'idle',
};

export default function AvatarPanel({ isOpen, onClose, reportId, onReportUpdated }: AvatarPanelProps) {
  const [messages, setMessages]         = useState<ChatMessage[]>([]);
  const [input, setInput]               = useState('');
  const [isLoading, setIsLoading]       = useState(false);
  const [sessionId, setSessionId]       = useState<string | null>(null);
  const [videoState, setVideoState]     = useState<VideoState>('idle');
  const [idleVideoUrl, setIdleVideoUrl] = useState<string | null>(idleVideoCache.url);
  const [responseVideoUrl, setResponseVideoUrl] = useState<string | null>(null);
  const [isListening, setIsListening]   = useState(false);
  const [isSpeaking, setIsSpeaking]     = useState(false);

  const messagesEndRef  = useRef<HTMLDivElement>(null);
  const inputRef        = useRef<HTMLInputElement>(null);
  const videoRef        = useRef<HTMLVideoElement>(null);
  const audioRef        = useRef<HTMLAudioElement | null>(null);
  const recognitionRef  = useRef<SpeechSDK.SpeechRecognizer | null>(null);
  const pollTimerRef    = useRef<ReturnType<typeof setInterval> | null>(null);
  const revokeAudioUrl  = useRef<string | null>(null);
  // Always-current ref to sendMessage so mic closure never goes stale
  const sendMessageRef  = useRef<(text: string) => void>(() => {});
  // Ensure greeting only plays once across open/close cycles and strict-mode double mounts
  const hasGreetedRef   = useRef(false);

  // ── scroll ─────────────────────────────────────────────────────────────────
  useEffect(() => { messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  // ── Restart idle video when Lisa starts speaking ────────────────────────────
  // If the idle video ended (paused on last frame) and Lisa starts speaking,
  // restart it so she looks animated while audio plays. Stays still when thinking.
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || responseVideoUrl) return; // don't touch response video
    if (isSpeaking) {
      if (vid.paused || vid.ended) {
        vid.currentTime = 0;
        vid.play().catch(() => {});
      }
    }
  }, [isSpeaking, responseVideoUrl]);

  // ── open: welcome + start idle video ──────────────────────────────────────
  useEffect(() => {
    if (!isOpen) return;
    setTimeout(() => inputRef.current?.focus(), 300);
    
    // Start idle video polling immediately when panel opens
    startIdleVideoPolling();
    
    // Greet only once — never re-greet on re-open or React strict-mode double mount
    if (!hasGreetedRef.current && messages.length === 0) {
      hasGreetedRef.current = true;
      setMessages([{
        id: 'welcome',
        role: 'assistant',
        content: "Hi! I'm **Lisa**, your AI report assistant. I can help you understand your code analysis report, suggest improvements, and even update report sections in real-time.\n\nTry asking me something, or use a quick action below!",
        timestamp: new Date().toISOString(),
      }]);
      // Play greeting once, then stop — Lisa waits for user input
      speakText("Hi! I'm Lisa, your AI report assistant. How can I help you with your report today?");
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // ── cleanup ────────────────────────────────────────────────────────────────
  useEffect(() => () => {
    stopPolling();
    stopAudio();
    stopMic();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── TTS ────────────────────────────────────────────────────────────────────
  const stopAudio = useCallback(() => {
    audioRef.current?.pause();
    audioRef.current = null;
    if (revokeAudioUrl.current) { URL.revokeObjectURL(revokeAudioUrl.current); revokeAudioUrl.current = null; }
    setIsSpeaking(false);
  }, []);

  const speakText = useCallback(async (text: string) => {
    stopAudio();
    try {
      const url = await api.synthesizeSpeech(text, 'en-US-JennyNeural');
      revokeAudioUrl.current = url;
      const audio = new Audio(url);
      audioRef.current = audio;
      audio.onplay  = () => setIsSpeaking(true);
      audio.onended = () => { setIsSpeaking(false); if (revokeAudioUrl.current) { URL.revokeObjectURL(revokeAudioUrl.current); revokeAudioUrl.current = null; } };
      audio.onerror = () => setIsSpeaking(false);
      await audio.play();
    } catch { /* TTS is best-effort */ }
  }, [stopAudio]);

  // ── background video synthesis ─────────────────────────────────────────────
  const stopPolling = () => { if (pollTimerRef.current) { clearInterval(pollTimerRef.current); pollTimerRef.current = null; } };

  const startVideoSynthesis = useCallback(async (script: string) => {
    setVideoState('synthesizing');
    setResponseVideoUrl(null);
    stopPolling();
    try {
      const { job_id } = await api.startAvatarVideoSynthesis(script);
      pollTimerRef.current = setInterval(async () => {
        try {
          const result = await api.getAvatarVideoStatus(job_id);
          if (result.status === 'completed' && result.video_url) {
            stopPolling();
            // Stop TTS audio — the response video has its own lip-synced audio
            audioRef.current?.pause();
            audioRef.current = null;
            if (revokeAudioUrl.current) { URL.revokeObjectURL(revokeAudioUrl.current); revokeAudioUrl.current = null; }
            setIsSpeaking(false);
            setResponseVideoUrl(result.video_url);
            setVideoState('ready');
          } else if (result.status === 'failed') {
            stopPolling();
            setVideoState('idle');
          }
        } catch { stopPolling(); setVideoState('idle'); }
      }, 3000);
    } catch { setVideoState('idle'); }
  }, []);

  // ── idle video — fetch once, cache module-level, loop forever ─────────────
  const idlePollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const startIdleVideoPolling = useCallback(() => {
    if (idleVideoCache.status === 'ready' && idleVideoCache.url) {
      setIdleVideoUrl(idleVideoCache.url);
      return;
    }
    if (idleVideoCache.status === 'polling') return; // already polling

    idleVideoCache.status = 'polling';

    // Trigger server-side synthesis (no-op if already running server-side)
    api.getIdleVideo().catch(() => {});

    idlePollRef.current = setInterval(async () => {
      try {
        const result = await api.getIdleVideo();
        if (result.status === 'ready' && result.video_url) {
          clearInterval(idlePollRef.current!);
          idlePollRef.current = null;
          idleVideoCache.url = result.video_url;
          idleVideoCache.status = 'ready';
          setIdleVideoUrl(result.video_url);
        } else if (result.status === 'failed') {
          clearInterval(idlePollRef.current!);
          idlePollRef.current = null;
          idleVideoCache.status = 'failed';
        }
      } catch {
        clearInterval(idlePollRef.current!);
        idlePollRef.current = null;
        idleVideoCache.status = 'failed';
      }
    }, 4000);
  }, []);
  // Keep a ref so toggleMic never has a stale isListening value
  const isListeningRef = useRef(false);

  const stopMic = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stopContinuousRecognitionAsync(
          () => { recognitionRef.current?.close(); recognitionRef.current = null; },
          () => { recognitionRef.current?.close(); recognitionRef.current = null; },
        );
      } catch {
        recognitionRef.current = null;
      }
    }
    isListeningRef.current = false;
    setIsListening(false);
  }, []);

  const toggleMic = useCallback(async () => {
    // Stop if already listening
    if (isListeningRef.current) {
      stopMic();
      return;
    }

    try {
      // Fetch a short-lived Azure Speech token from our backend (key never leaves server)
      const { token, region } = await api.getSttToken();

      const speechConfig = SpeechSDK.SpeechConfig.fromAuthorizationToken(token, region);
      speechConfig.speechRecognitionLanguage = 'en-US';

      const audioConfig = SpeechSDK.AudioConfig.fromDefaultMicrophoneInput();
      const recognizer = new SpeechSDK.SpeechRecognizer(speechConfig, audioConfig);
      recognitionRef.current = recognizer;

      let accumulated = '';

      // Live interim results — update the input box as you speak
      recognizer.recognizing = (_s, e) => {
        setInput((accumulated + e.result.text).trim());
      };

      // Final result for each utterance — append to accumulated
      recognizer.recognized = (_s, e) => {
        if (e.result.reason === SpeechSDK.ResultReason.RecognizedSpeech && e.result.text) {
          accumulated += e.result.text + ' ';
          setInput(accumulated.trim());
        }
      };

      recognizer.canceled = (_s, e) => {
        if (e.reason === SpeechSDK.CancellationReason.Error) {
          toast.error(`Mic error: ${e.errorDetails ?? 'unknown'}`);
        }
        stopMic();
        setInput('');
      };

      recognizer.sessionStopped = () => {
        if (isListeningRef.current) {
          // Session ended naturally — send what was captured
          isListeningRef.current = false;
          setIsListening(false);
          const captured = accumulated.trim();
          if (captured) {
            setInput('');
            sendMessageRef.current(captured);
          }
        }
      };

      recognizer.startContinuousRecognitionAsync(
        () => {
          isListeningRef.current = true;
          setIsListening(true);
          accumulated = '';
          setInput('');
        },
        (err) => {
          toast.error(`Could not start mic: ${err}`);
          recognitionRef.current = null;
        },
      );
    } catch {
      toast.error('Could not start mic. Check browser permissions and network.');
    }
  }, [stopMic]);

  // ── send ───────────────────────────────────────────────────────────────────
  const sendMessage = useCallback(async (messageText?: string) => {
    const text = (messageText ?? input).trim();
    if (!text || isLoading) return;
    stopAudio();

    setMessages(prev => [...prev, { id: `user-${Date.now()}`, role: 'user', content: text, timestamp: new Date().toISOString() }]);
    setInput('');
    setIsLoading(true);

    try {
      const response: ChatResponse = await api.chatWithAvatar(reportId, text, sessionId ?? undefined, true);
      setSessionId(response.session_id);

      setMessages(prev => [...prev, {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        content: response.reply_text,
        avatar_script: response.avatar_script,
        intent: response.intent,
        report_updates: response.report_updates,
        sections_affected: response.sections_affected,
        timestamp: new Date().toISOString(),
      }]);

      // ① Instant TTS audio
      if (response.avatar_script) {
        speakText(response.avatar_script);
        // ② Background Lisa video synthesis
        startVideoSynthesis(response.avatar_script);
      }

      // ③ Report update notification
      if (response.sections_affected?.length && onReportUpdated) {
        onReportUpdated(response.sections_affected);
        toast.success(`Report updated: ${response.sections_affected.map(s => SECTION_LABELS[s] || s).join(', ')}`, { duration: 4000, icon: '✨' });
      }
    } catch {
      toast.error('Failed to get a response. Please try again.');
      setMessages(prev => [...prev, { id: `error-${Date.now()}`, role: 'assistant', content: "I'm having trouble connecting right now. Please try again.", timestamp: new Date().toISOString() }]);
    } finally {
      setIsLoading(false);
    }
  }, [input, isLoading, reportId, sessionId, onReportUpdated, stopAudio, speakText, startVideoSynthesis]);

  // Keep the ref always pointing at the latest sendMessage
  useEffect(() => { sendMessageRef.current = sendMessage; }, [sendMessage]);

  const handleKeyDown = (e: React.KeyboardEvent) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); } };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/30 dark:bg-black/50 backdrop-blur-sm z-40" onClick={onClose} />

          <motion.div
            initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            className="fixed right-0 top-0 h-full w-[460px] max-w-[90vw] bg-white dark:bg-dark-secondary shadow-xl dark:shadow-dark-lg z-50 flex flex-col overflow-hidden border-l border-neutral-100 dark:border-dark-border"
          >
            {/* ── Header ── */}
            <div className="bg-neutral-900 dark:bg-dark p-3.5 flex items-center gap-3 shrink-0 border-b border-neutral-800 dark:border-dark-border">
              <div className="relative">
                <div className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center ring-2 ring-white/20">
                  <SpeakerWaveIcon className={`w-4 h-4 text-white transition-opacity ${isSpeaking ? 'opacity-100' : 'opacity-50'}`} />
                </div>
                <motion.div className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-neutral-900 dark:border-dark"
                  animate={{ backgroundColor: isSpeaking ? '#34d399' : isLoading ? '#fbbf24' : '#34d399' }} />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-white font-semibold text-sm leading-tight">Lisa — AI Assistant</h3>
                <p className="text-white/50 text-xs truncate">
                  {isSpeaking        ? '🔊 Speaking…'
                    : isLoading      ? '⏳ Thinking…'
                    : videoState === 'synthesizing' ? '🎬 Rendering Lisa\'s video…'
                    : 'Powered by Azure AI Foundry'}
                </p>
              </div>
              <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/10 transition-colors duration-150">
                <XMarkIcon className="w-4 h-4 text-white" />
              </button>
            </div>

            {/* ── Avatar Video Area ── */}
            <div className="relative bg-neutral-950 dark:bg-dark shrink-0 flex items-center justify-center overflow-hidden"
              style={{ minHeight: 200 }}>

              {/* Real Lisa video from Azure AI Foundry batch synthesis */}
              {/* Priority: response video > idle video > placeholder */}
              {(responseVideoUrl || idleVideoUrl) ? (
                <video
                  ref={videoRef}
                  key={responseVideoUrl || idleVideoUrl}
                  autoPlay
                  loop={!responseVideoUrl && isSpeaking}
                  playsInline
                  muted={!responseVideoUrl}
                  onPlay={() => {
                    setVideoState(responseVideoUrl ? 'playing' : 'idle');
                    if (responseVideoUrl) setIsSpeaking(true); // lip-synced video is speaking
                  }}
                  onEnded={() => {
                    if (responseVideoUrl) {
                      // Response video finished — clear it so idle video shows again
                      setResponseVideoUrl(null);
                      setVideoState('idle');
                      setIsSpeaking(false);
                    }
                    // Idle video without loop: stops on last frame (when idle/quiet)
                  }}
                  className="w-full max-h-[200px] object-contain"
                  style={{ background: 'transparent' }}
                >
                  <source src={responseVideoUrl || idleVideoUrl || ''} type="video/webm; codecs=vp9,opus" />
                  <source src={responseVideoUrl || idleVideoUrl || ''} type="video/webm" />
                </video>
              ) : (
                <div className="flex flex-col items-center gap-4 py-6 w-full">
                  <div className="relative">
                    {/* Glow */}
                    <motion.div className="absolute -inset-4 rounded-full"
                      style={{ background: 'radial-gradient(circle, rgba(139,92,246,0.25) 0%, transparent 70%)' }}
                      animate={{ scale: isSpeaking ? [1, 1.2, 1] : [1, 1.05, 1], opacity: [0.4, 0.8, 0.4] }}
                      transition={{ duration: isSpeaking ? 1 : 3, repeat: Infinity }} />

                    {/* Avatar circle */}
                    <div className="relative w-[80px] h-[80px] rounded-full bg-neutral-800 dark:bg-neutral-700 flex items-center justify-center shadow-xl ring-4 ring-white/5">
                      <span className="text-4xl font-black text-white select-none tracking-tight">L</span>

                      {/* Audio bars */}
                      {isSpeaking && (
                        <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 flex items-end gap-[3px]">
                          {[0, 0.12, 0.24, 0.12, 0].map((delay, i) => (
                            <motion.div key={i} className="w-[3px] bg-emerald-400 rounded-full"
                              animate={{ height: ['3px', '14px', '3px'] }}
                              transition={{ duration: 0.55, repeat: Infinity, delay }} />
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Status text — only visible while idle video is loading */}
                  <div className="text-center">
                    <div className="flex items-center gap-2 text-violet-300 text-xs font-medium">
                      <motion.div className="w-1.5 h-1.5 bg-violet-400 rounded-full"
                        animate={{ scale: [1, 1.6, 1], opacity: [1, 0.2, 1] }}
                        transition={{ duration: 0.9, repeat: Infinity }} />
                      Loading Lisa…
                    </div>
                  </div>
                </div>
              )}

              {/* Rendering pill (top-right corner) */}
              {videoState === 'synthesizing' && (
                <div className="absolute top-2 right-2 flex items-center gap-1.5 bg-black/60 backdrop-blur-sm rounded-full px-2.5 py-1">
                  <motion.div className="w-1.5 h-1.5 bg-violet-400 rounded-full"
                    animate={{ opacity: [1, 0.2, 1] }} transition={{ duration: 1, repeat: Infinity }} />
                  <span className="text-[10px] text-violet-300 font-medium">Synthesizing video</span>
                </div>
              )}
            </div>

            {/* ── Messages ── */}
            <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5">
              {messages.map((msg) => (
                <motion.div key={msg.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  {msg.role === 'assistant' && (
                    <div className="w-6 h-6 rounded-full bg-neutral-900 dark:bg-neutral-700 flex items-center justify-center mr-2 mt-1 shrink-0 shadow-xs">
                      <span className="text-[9px] font-bold text-white">L</span>
                    </div>
                  )}
                  <div className={`max-w-[82%] rounded-xl px-3.5 py-2 text-sm leading-relaxed shadow-xs ${
                    msg.role === 'user'
                      ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 rounded-br-sm'
                      : 'bg-neutral-50 dark:bg-dark-tertiary text-neutral-800 dark:text-neutral-200 rounded-bl-sm border border-neutral-100 dark:border-dark-border'
                  }`}>
                    <div className="whitespace-pre-wrap">
                      {msg.content.split('**').map((part, i) =>
                        i % 2 === 1 ? <strong key={i}>{part}</strong> : <span key={i}>{part}</span>
                      )}
                    </div>
                    {msg.sections_affected && msg.sections_affected.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {msg.sections_affected.map(s => (
                          <span key={s} className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 rounded-md text-xs font-medium border border-emerald-100 dark:border-emerald-800/50">
                            <CheckCircleIcon className="w-3 h-3" />{SECTION_LABELS[s] || s}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </motion.div>
              ))}

              {/* Typing dots */}
              {isLoading && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex justify-start items-end gap-2">
                  <div className="w-6 h-6 rounded-full bg-neutral-900 dark:bg-neutral-700 flex items-center justify-center shrink-0 shadow-xs">
                    <span className="text-[9px] font-bold text-white">L</span>
                  </div>
                  <div className="bg-neutral-50 dark:bg-dark-tertiary rounded-xl rounded-bl-sm px-3.5 py-2.5 flex items-center gap-1 border border-neutral-100 dark:border-dark-border">
                    {[0, 0.15, 0.3].map((d, i) => (
                      <motion.div key={i} className="w-1.5 h-1.5 bg-neutral-400 dark:bg-neutral-500 rounded-full"
                        animate={{ y: [0, -5, 0] }} transition={{ duration: 0.5, repeat: Infinity, delay: d }} />
                    ))}
                  </div>
                </motion.div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* ── Quick Actions ── */}
            {messages.length <= 1 && (
              <div className="px-4 pb-2 shrink-0">
                <p className="text-[10px] font-semibold text-neutral-400 dark:text-neutral-500 uppercase tracking-wider mb-2">Quick actions</p>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_ACTIONS.map((action) => (
                    <button key={action.label} onClick={() => sendMessage(action.message)} disabled={isLoading}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-neutral-50 dark:bg-dark-tertiary hover:bg-neutral-100 dark:hover:bg-dark-hover text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200 rounded-lg text-xs font-medium transition-all duration-150 border border-neutral-100 dark:border-dark-border disabled:opacity-40 shadow-xs">
                      <action.icon className="w-3.5 h-3.5" />{action.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* ── Input Bar ── */}
            <div className="px-4 py-3 border-t border-neutral-100 dark:border-dark-border bg-surface-secondary dark:bg-dark shrink-0">
              <div className="flex items-center gap-2">
                {/* Mic */}
                <button onClick={toggleMic} title={isListening ? 'Stop listening' : 'Voice input'}
                  className={`p-2 rounded-lg transition-all duration-150 shrink-0 ${isListening ? 'bg-accent-error hover:bg-red-600 text-white shadow-sm' : 'bg-neutral-100 dark:bg-dark-tertiary hover:bg-neutral-200 dark:hover:bg-dark-hover text-neutral-600 dark:text-neutral-400'}`}>
                  {isListening
                    ? <motion.div animate={{ scale: [1, 1.2, 1] }} transition={{ duration: 0.7, repeat: Infinity }}><StopIcon className="w-4 h-4" /></motion.div>
                    : <MicSolid className="w-4 h-4" />
                  }
                </button>

                <input ref={inputRef} type="text" value={input}
                  onChange={(e) => { if (!isListening) setInput(e.target.value); }}
                  onKeyDown={handleKeyDown}
                  placeholder={isListening ? '🎙 Listening — speak now…' : 'Ask Lisa anything about your report…'}
                  disabled={isLoading}
                  readOnly={isListening}
                  className={`flex-1 px-3 py-2 bg-white dark:bg-dark-tertiary border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-neutral-900/10 dark:focus:ring-white/10 focus:border-neutral-300 dark:focus:border-neutral-600 placeholder:text-neutral-400 dark:placeholder:text-neutral-500 disabled:opacity-50 transition-all duration-150 ${
                    isListening ? 'border-red-300 dark:border-red-700 bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-400 cursor-not-allowed' : 'border-neutral-200 dark:border-dark-border text-neutral-900 dark:text-neutral-100'
                  }`}
                />

                {/* Stop audio */}
                {isSpeaking && (
                  <button onClick={stopAudio} title="Stop speaking"
                    className="p-2 bg-amber-50 dark:bg-amber-900/30 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-amber-700 dark:text-amber-400 rounded-lg transition-colors duration-150 shrink-0">
                    <StopIcon className="w-4 h-4" />
                  </button>
                )}

                {/* Send */}
                <button onClick={() => { stopMic(); sendMessage(); }} disabled={isLoading || !input.trim()}
                  className="p-2 bg-neutral-900 dark:bg-white hover:bg-black dark:hover:bg-neutral-100 disabled:bg-neutral-200 dark:disabled:bg-neutral-700 text-white dark:text-neutral-900 rounded-lg transition-colors duration-150 disabled:cursor-not-allowed shrink-0">
                  {isLoading ? <ArrowPathIcon className="w-4 h-4 animate-spin" /> : <PaperAirplaneIcon className="w-4 h-4" />}
                </button>
              </div>
              <p className="text-[10px] text-neutral-400 dark:text-neutral-500 mt-1.5 text-center">
                Lisa can update your report in real-time · Azure AI Foundry + GPT-5.2
              </p>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
