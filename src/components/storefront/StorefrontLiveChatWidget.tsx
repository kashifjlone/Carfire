"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  MessagesSquare,
  X,
  Send,
  Loader2,
  Phone,
  PhoneCall,
  PhoneIncoming,
  PhoneOff,
  Mic,
  MicOff,
  Volume2,
  Car,
  RotateCcw,
  CheckCheck,
  Sparkles,
  Paperclip,
} from "lucide-react";
import { TurnstileWidget } from "@/components/security/TurnstileWidget";
import type { LiveChatBubble } from "@/lib/crm/live-chat";
import { formatVoiceDuration } from "@/lib/crm/live-voice";
import { useLiveVoiceCall } from "@/lib/crm/useLiveVoiceCall";
import {
  CHAT_ATTACHMENT_ACCEPT_ATTR,
  MAX_ATTACHMENTS_PER_MESSAGE,
  MAX_CHAT_ATTACHMENT_BYTES,
  type ChatAttachment,
} from "@/lib/crm/attachments";
import {
  ChatAttachmentList,
  PendingAttachmentTray,
} from "@/components/chat/ChatAttachmentList";
import { useRealtimeSubscription } from "@/lib/realtime/client";

interface StorefrontLiveChatWidgetProps {
  dealershipName: string;
  dealerPhone?: string;
  vehicleId?: string;
  vehicleTitle?: string;
}

interface StoredLiveChatSession {
  token: string;
  leadId: string;
  buyerName: string;
  dealershipName: string;
  realtimeTopic?: string | null;
}

function getStorageKey(): string {
  if (typeof window === "undefined") return "carfire_live_chat_session";
  return `carfire_live_chat_${window.location.host}`;
}

export function StorefrontLiveChatWidget({
  dealershipName,
  dealerPhone,
  vehicleId,
  vehicleTitle,
}: StorefrontLiveChatWidgetProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [session, setSession] = useState<StoredLiveChatSession | null>(null);
  const [messages, setMessages] = useState<LiveChatBubble[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  // Pre-chat form state
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [initialMessage, setInitialMessage] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [starting, setStarting] = useState(false);

  // Active chat composer state
  const [draft, setDraft] = useState("");
  const [pendingAttachments, setPendingAttachments] = useState<ChatAttachment[]>([]);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const lastSeenOutboundCountRef = useRef<number>(0);

  const voice = useLiveVoiceCall({
    role: "buyer",
    enabled: Boolean(session?.token),
    authToken: session?.token,
    realtimeTopic: session?.realtimeTopic,
    onIncomingCall: () => {
      setIsOpen(true);
    },
  });

  const quickStarters = vehicleTitle
    ? [
        `Is the ${vehicleTitle} still available?`,
        "Can I book a test drive?",
        "What's your best drive-away price?",
      ]
    : [
        "Hi, I'm looking for a used car!",
        "Can I book a test drive?",
        "Do you accept trade-ins?",
      ];

  // Restore saved chat session from localStorage on mount & listen for external open triggers
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(getStorageKey());
      if (raw) {
        const parsed = JSON.parse(raw) as StoredLiveChatSession;
        if (parsed?.token && parsed?.leadId) {
          setSession(parsed);
        }
      }
    } catch {
      // Ignore storage errors
    }

    const handleExternalOpen = () => setIsOpen(true);
    window.addEventListener("carfire:open-live-chat", handleExternalOpen);
    return () => window.removeEventListener("carfire:open-live-chat", handleExternalOpen);
  }, []);

  const fetchMessages = useCallback(
    async (activeSession: StoredLiveChatSession, widgetOpen: boolean) => {
      try {
        const res = await fetch("/api/public/live-chat/messages", {
          headers: {
            Authorization: `Bearer ${activeSession.token}`,
          },
          cache: "no-store",
        });

        if (res.status === 401 || res.status === 403) {
          // Session expired or belongs to a different tenant
          window.localStorage.removeItem(getStorageKey());
          setSession(null);
          setMessages([]);
          return;
        }

        if (!res.ok) return;
        const data = (await res.json()) as {
          success?: boolean;
          realtimeTopic?: string;
          messages?: LiveChatBubble[];
        };
        if (data.success && data.realtimeTopic && !activeSession.realtimeTopic) {
          const upgraded: StoredLiveChatSession = {
            ...activeSession,
            realtimeTopic: data.realtimeTopic,
          };
          setSession(upgraded);
          try {
            window.localStorage.setItem(getStorageKey(), JSON.stringify(upgraded));
          } catch {
            // Non-blocking
          }
        }
        if (data.success && Array.isArray(data.messages)) {
          setMessages(data.messages);
          const outboundCount = data.messages.filter((m) => m.direction === "outbound").length;
          if (widgetOpen) {
            lastSeenOutboundCountRef.current = outboundCount;
            setUnreadCount(0);
          } else if (outboundCount > lastSeenOutboundCountRef.current) {
            setUnreadCount(outboundCount - lastSeenOutboundCountRef.current);
          }
        }
      } catch {
        // Non-blocking network poll retry
      }
    },
    []
  );

  // Instant Supabase Realtime WebSocket push for buyer replies (0.1s latency)
  const { connected: realtimeConnected } = useRealtimeSubscription({
    topic: session?.realtimeTopic,
    events: ["lead_activity"],
    enabled: Boolean(session?.realtimeTopic),
    onEvent: () => {
      if (session) void fetchMessages(session, isOpen);
    },
  });

  // Relaxed safety-net fallback poll when Realtime is connected (60s vs 3.5s/10s)
  useEffect(() => {
    if (!session) return;
    void fetchMessages(session, isOpen);

    const intervalMs = realtimeConnected ? 60_000 : isOpen ? 3_500 : 10_000;
    const interval = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      void fetchMessages(session, isOpen);
    }, intervalMs);

    return () => clearInterval(interval);
  }, [session, isOpen, fetchMessages, realtimeConnected]);

  useEffect(() => {
    if (isOpen) {
      setUnreadCount(0);
      lastSeenOutboundCountRef.current = messages.filter(
        (m) => m.direction === "outbound"
      ).length;
      endRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [isOpen, messages.length]);

  const handleStartChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (starting) return;
    setError(null);
    setStarting(true);

    try {
      const res = await fetch("/api/public/live-chat/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          phone,
          email,
          message: initialMessage,
          vehicleId,
          vehicleTitle,
          turnstileToken,
          website: honeypot,
        }),
      });

      const data = (await res.json()) as {
        success?: boolean;
        error?: string;
        token?: string;
        leadId?: string;
        buyerName?: string;
        dealershipName?: string;
        realtimeTopic?: string;
        messages?: LiveChatBubble[];
      };

      setStarting(false);

      if (!res.ok || !data.success || !data.token || !data.leadId) {
        setError(data.error || "Could not start chat. Please check your details.");
        return;
      }

      const nextSession: StoredLiveChatSession = {
        token: data.token,
        leadId: data.leadId,
        buyerName: data.buyerName || name.trim(),
        dealershipName: data.dealershipName || dealershipName,
        realtimeTopic: data.realtimeTopic || null,
      };
      try {
        window.localStorage.setItem(getStorageKey(), JSON.stringify(nextSession));
      } catch {
        // Non-blocking storage write
      }
      setSession(nextSession);
      setMessages(data.messages || []);
      setInitialMessage("");
    } catch {
      setStarting(false);
      setError("Network error. Please try again.");
    }
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!session || files.length === 0) return;

    const remainingSlots = MAX_ATTACHMENTS_PER_MESSAGE - pendingAttachments.length;
    if (remainingSlots <= 0) {
      setError(`You can attach up to ${MAX_ATTACHMENTS_PER_MESSAGE} files per message.`);
      return;
    }

    setError(null);
    setUploadingFile(true);

    try {
      for (const file of files.slice(0, remainingSlots)) {
        if (file.size > MAX_CHAT_ATTACHMENT_BYTES) {
          setError(`"${file.name}" exceeds the 4 MB file size limit.`);
          continue;
        }
        const formData = new FormData();
        formData.append("file", file);

        const res = await fetch("/api/public/live-chat/upload", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${session.token}`,
          },
          body: formData,
        });
        const data = (await res.json()) as {
          success?: boolean;
          error?: string;
          attachment?: ChatAttachment;
        };

        if (res.status === 401 || res.status === 403) {
          window.localStorage.removeItem(getStorageKey());
          setSession(null);
          setError("Your chat session expired. Please start a new chat.");
          break;
        }

        if (!res.ok || !data.success || !data.attachment) {
          setError(data.error || `Could not upload "${file.name}".`);
          continue;
        }

        setPendingAttachments((prev) => [...prev, data.attachment!]);
      }
    } catch {
      setError("Network error while uploading file.");
    } finally {
      setUploadingFile(false);
    }
  };

  const handleSendFollowUp = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!session || sending || uploadingFile) return;
    const textToSend = draft.trim();
    if (!textToSend && pendingAttachments.length === 0) return;
    setError(null);
    setSending(true);

    try {
      const res = await fetch("/api/public/live-chat/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({
          message: textToSend,
          attachments: pendingAttachments.length > 0 ? pendingAttachments : undefined,
        }),
      });

      const data = (await res.json()) as {
        success?: boolean;
        error?: string;
        message?: LiveChatBubble;
      };
      setSending(false);

      if (res.status === 401 || res.status === 403) {
        window.localStorage.removeItem(getStorageKey());
        setSession(null);
        setError("Your chat session expired. Please start a new chat.");
        return;
      }

      if (!res.ok || !data.success || !data.message) {
        setError(data.error || "Could not send message.");
        return;
      }

      setMessages((prev) => [...prev, data.message!]);
      setDraft("");
      setPendingAttachments([]);
    } catch {
      setSending(false);
      setError("Network error. Please try again.");
    }
  };

  const handleResetChat = () => {
    if (voice.phase !== "idle") {
      void voice.hangUp();
    }
    try {
      window.localStorage.removeItem(getStorageKey());
    } catch {
      // Ignore
    }
    setSession(null);
    setMessages([]);
    setUnreadCount(0);
    setError(null);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSendFollowUp();
    }
  };

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-50 print:hidden flex flex-col items-end">
      {/* Visually Hidden WebRTC Remote Voice Audio Output (avoid display:none for mobile playback) */}
      <audio ref={voice.remoteAudioRef} autoPlay playsInline className="sr-only" />

      {/* Expandable Live Chat Window */}
      {isOpen && (
        <div
          role="dialog"
          aria-label={`Live Chat with ${dealershipName}`}
          className="w-[calc(100vw-2rem)] sm:w-[375px] max-h-[82dvh] flex flex-col rounded-3xl overflow-hidden shadow-2xl border border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-slate-900"
        >
          {/* Header */}
          <div className="bg-gradient-to-r from-blue-700 via-blue-600 to-cyan-600 text-white px-4 py-3 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="relative shrink-0">
                <div className="w-9 h-9 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center">
                  <MessagesSquare className="w-4 h-4 text-white" />
                </div>
                <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-blue-700" />
              </div>
              <div className="min-w-0">
                <div className="font-black text-sm leading-tight truncate">
                  {session?.dealershipName || dealershipName}
                </div>
                <div className="text-[11px] text-blue-100 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-pulse" />
                  <span>Live Dealer Chat • Usually replies fast</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {session && voice.phase === "idle" && (
                <button
                  type="button"
                  onClick={() => void voice.startCall({ vehicleTitle })}
                  title="Start a free live browser voice call"
                  aria-label={`Live voice call ${dealershipName}`}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500 hover:bg-emerald-400 text-white text-[11px] font-extrabold shadow-xs transition"
                >
                  <PhoneCall className="w-3 h-3 shrink-0" />
                  <span>Call</span>
                </button>
              )}
              {!session && dealerPhone && (
                <a
                  href={`tel:${dealerPhone}`}
                  title={`Call ${dealerPhone}`}
                  aria-label={`Call ${dealershipName}`}
                  className="p-1.5 rounded-full text-blue-100 hover:bg-white/15 transition"
                >
                  <Phone className="w-4 h-4" />
                </a>
              )}
              {session && (
                <button
                  type="button"
                  onClick={handleResetChat}
                  title="Start a new chat"
                  aria-label="Start a new chat"
                  className="p-1.5 rounded-full text-blue-100 hover:bg-white/15 transition"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Minimize live chat"
                className="p-1.5 rounded-full text-blue-100 hover:bg-white/15 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Active / Incoming Live Voice Call Banner */}
          {session && voice.phase !== "idle" && (
            <div
              className={`px-3.5 py-2.5 space-y-2 shrink-0 text-white ${
                voice.phase === "connected"
                  ? "bg-gradient-to-r from-emerald-600 to-teal-600"
                  : voice.phase === "incoming"
                  ? "bg-gradient-to-r from-emerald-700 via-emerald-600 to-cyan-600"
                  : "bg-gradient-to-r from-slate-900 to-blue-900"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center shrink-0">
                    {voice.phase === "incoming" ? (
                      <PhoneIncoming className="w-4 h-4 animate-bounce" />
                    ) : voice.phase === "connecting" ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <PhoneCall className="w-4 h-4 animate-pulse" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold leading-tight truncate">
                      {voice.phase === "incoming"
                        ? `Incoming Call • ${voice.incomingCall?.dealerName || dealershipName}`
                        : voice.phase === "calling"
                        ? `Ringing ${session.dealershipName}...`
                        : voice.phase === "connecting"
                        ? "Connecting voice audio..."
                        : `Live Voice • ${formatVoiceDuration(voice.elapsedSeconds)}`}
                    </div>
                    <div className="text-[10.5px] text-white/80 truncate">
                      {voice.phase === "incoming"
                        ? "Free in-browser dealer voice call"
                        : voice.phase === "calling"
                        ? "Waiting for sales team to answer"
                        : voice.phase === "connected"
                        ? voice.audioPlaybackBlocked
                          ? "Sound paused — tap Enable Sound below"
                          : voice.iceConnectionState === "checking" ||
                            voice.iceConnectionState === "new"
                          ? "Connecting audio stream..."
                          : voice.remoteAudioActive
                          ? voice.isMuted
                            ? "Mic muted • Dealer audio live"
                            : "Two-way audio live"
                          : "Connected • Waiting for dealer audio..."
                        : "Securing audio stream..."}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {voice.phase === "incoming" ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void voice.answerIncomingCall()}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white text-emerald-700 hover:bg-emerald-50 text-[11px] font-extrabold shadow-xs transition"
                      >
                        <PhoneCall className="w-3 h-3" />
                        <span>Answer</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void voice.declineIncomingCall()}
                        aria-label="Decline call"
                        className="p-1.5 rounded-full bg-rose-600 hover:bg-rose-500 text-white transition"
                      >
                        <PhoneOff className="w-3.5 h-3.5" />
                      </button>
                    </>
                  ) : (
                    <>
                      {voice.phase === "connected" && (
                        <>
                          <button
                            type="button"
                            onClick={voice.toggleMute}
                            title={voice.isMuted ? "Unmute microphone" : "Mute microphone"}
                            aria-label={voice.isMuted ? "Unmute microphone" : "Mute microphone"}
                            className={`p-1.5 rounded-full transition ${
                              voice.isMuted
                                ? "bg-amber-400 text-slate-950"
                                : "bg-white/20 hover:bg-white/30 text-white"
                            }`}
                          >
                            {voice.isMuted ? (
                              <MicOff className="w-3.5 h-3.5" />
                            ) : (
                              <Mic className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => void voice.resumeRemoteAudio()}
                            title="Enable / refresh speaker audio"
                            aria-label="Enable speaker audio"
                            className="p-1.5 rounded-full bg-white/20 hover:bg-white/30 text-white transition"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => void voice.hangUp()}
                        title="End voice call"
                        aria-label="End voice call"
                        className="p-1.5 rounded-full bg-rose-600 hover:bg-rose-500 text-white shadow-xs transition"
                      >
                        <PhoneOff className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {voice.phase === "connected" && voice.audioPlaybackBlocked && (
                <button
                  type="button"
                  onClick={() => void voice.resumeRemoteAudio()}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-extrabold shadow-xs animate-pulse transition"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Tap to Enable Sound</span>
                </button>
              )}
            </div>
          )}

          {/* Transient Voice Status or Mic Error */}
          {(voice.voiceError || voice.statusMessage) && (
            <div
              className={`px-3.5 py-2 text-[11px] shrink-0 border-b space-y-1.5 ${
                voice.voiceError
                  ? "bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200"
                  : "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-0.5 min-w-0 leading-snug">
                  <div className="font-bold">
                    {voice.voiceError || voice.statusMessage}
                  </div>
                  {voice.voiceError && voice.voiceErrorHint && (
                    <div className="text-[10.5px] font-medium text-rose-700/90 dark:text-rose-300/90 leading-relaxed">
                      {voice.voiceErrorHint}
                    </div>
                  )}
                </div>
                {voice.voiceError && (
                  <button
                    type="button"
                    onClick={voice.clearVoiceError}
                    className="text-rose-500 hover:text-rose-700 shrink-0 p-0.5"
                    aria-label="Dismiss voice error"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              {voice.voiceError && voice.canRetryMicPrompt && (
                <button
                  type="button"
                  disabled={voice.requestingMic}
                  onClick={() => void voice.requestMicPermission()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[10.5px] font-bold shadow-2xs disabled:opacity-60 transition"
                >
                  {voice.requestingMic ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Mic className="w-3 h-3" />
                  )}
                  <span>
                    {voice.requestingMic ? "Requesting Microphone..." : "Allow Microphone"}
                  </span>
                </button>
              )}
            </div>
          )}

          {/* Vehicle Context Banner (when chatting from a Vehicle Detail Page) */}
          {vehicleTitle && (
            <div className="px-4 py-1.5 bg-slate-900 text-slate-200 text-[11px] font-medium flex items-center gap-1.5 shrink-0">
              <Car className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span className="truncate">Viewing: {vehicleTitle}</span>
            </div>
          )}

          {/* Body: Either Pre-Chat Intro Form OR Active Live Chat Thread */}
          {!session ? (
            <form
              onSubmit={handleStartChat}
              className="p-4 overflow-y-auto space-y-3 text-xs flex-1 min-h-0"
            >
              <div className="p-3 rounded-2xl bg-blue-50/80 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/60 text-slate-700 dark:text-slate-200 leading-relaxed">
                👋 Hi there! Chat live or start a free in-browser voice call with our sales team
                about stock availability, drive-away pricing, trade-ins, or test drives.
              </div>

              {/* Quick Starter Chips */}
              <div className="flex flex-wrap gap-1.5">
                {quickStarters.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setInitialMessage(q)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-blue-200 dark:border-blue-800 bg-white dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/50 text-[10.5px] font-semibold text-blue-700 dark:text-blue-300 transition"
                  >
                    <Sparkles className="w-3 h-3 shrink-0" />
                    <span>{q}</span>
                  </button>
                ))}
              </div>

              <div className="space-y-2">
                <input
                  type="text"
                  required
                  placeholder="Your Name *"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="tel"
                    placeholder="Mobile (e.g. 0412...)"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <input
                    type="email"
                    placeholder="Email Address"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                {/* Honeypot */}
                <input
                  type="text"
                  name="website"
                  tabIndex={-1}
                  autoComplete="off"
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                  className="hidden"
                  aria-hidden="true"
                />

                <textarea
                  rows={2}
                  required
                  placeholder="How can we help you today? *"
                  value={initialMessage}
                  onChange={(e) => setInitialMessage(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 resize-none focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <TurnstileWidget
                onToken={(tok) => setTurnstileToken(tok)}
                onExpire={() => setTurnstileToken("")}
              />

              {error && (
                <div className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-[11px] font-semibold">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={starting}
                className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-700 hover:to-cyan-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 transition"
              >
                {starting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Connecting to team...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    <span>Start Live Chat</span>
                  </>
                )}
              </button>
            </form>
          ) : (
            <>
              {/* Active Chat Messages Canvas */}
              <div
                className="flex-1 overflow-y-auto px-3.5 py-3 space-y-2.5 min-h-[260px] max-h-[380px] bg-slate-50/70 dark:bg-slate-950"
                style={{
                  backgroundImage:
                    "radial-gradient(rgba(37, 99, 235, 0.08) 1px, transparent 1px)",
                  backgroundSize: "18px 18px",
                }}
              >
                <div className="flex justify-center">
                  <div className="px-3 py-1 rounded-full bg-white/95 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-[10px] text-slate-500 shadow-2xs">
                    Connected with {session.dealershipName} • Our team replies here live
                  </div>
                </div>

                {messages.map((msg) => {
                  const isBuyer = msg.direction === "inbound";
                  return (
                    <div
                      key={msg.id}
                      className={`flex ${isBuyer ? "justify-end" : "justify-start"}`}
                    >
                      <div
                        className={`max-w-[85%] px-3 py-2 text-xs leading-relaxed shadow-xs whitespace-pre-line break-words ${
                          isBuyer
                            ? "bg-gradient-to-br from-blue-600 to-indigo-600 text-white rounded-2xl rounded-tr-xs"
                            : "bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-2xl rounded-tl-xs"
                        }`}
                      >
                        {!isBuyer && (
                          <div className="text-[10px] font-bold text-cyan-700 dark:text-cyan-400 mb-0.5">
                            {msg.senderName}
                          </div>
                        )}
                        {msg.body && <div>{msg.body}</div>}
                        <ChatAttachmentList
                          attachments={msg.attachments}
                          inverted={isBuyer}
                        />
                        <div
                          className={`mt-1 flex items-center justify-end gap-1 text-[9.5px] ${
                            isBuyer ? "text-blue-100/85" : "text-slate-400"
                          }`}
                        >
                          <span>{msg.timestampLabel}</span>
                          {isBuyer && <CheckCheck className="w-3 h-3 shrink-0" />}
                        </div>
                      </div>
                    </div>
                  );
                })}
                <div ref={endRef} />
              </div>

              {error && (
                <div className="px-3 py-1.5 bg-rose-50 dark:bg-rose-950/60 border-t border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-[11px] font-semibold">
                  {error}
                </div>
              )}

              {/* Active Chat Input */}
              <form
                onSubmit={handleSendFollowUp}
                className="p-2.5 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 space-y-2 shrink-0"
              >
                <PendingAttachmentTray
                  attachments={pendingAttachments}
                  uploading={uploadingFile}
                  onRemove={(idx) =>
                    setPendingAttachments((prev) => prev.filter((_, i) => i !== idx))
                  }
                />
                <div className="flex items-end gap-1.5">
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept={CHAT_ATTACHMENT_ACCEPT_ATTR}
                    onChange={(e) => void handleFileSelected(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={
                      uploadingFile ||
                      pendingAttachments.length >= MAX_ATTACHMENTS_PER_MESSAGE
                    }
                    onClick={() => fileInputRef.current?.click()}
                    title="Attach image or document (max 4 MB)"
                    aria-label="Attach file"
                    className="w-9 h-9 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0 disabled:opacity-45 transition"
                  >
                    {uploadingFile ? (
                      <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                    ) : (
                      <Paperclip className="w-4 h-4" />
                    )}
                  </button>
                  <textarea
                    rows={1}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="Type a message or attach a file..."
                    className="flex-1 min-w-0 resize-none px-3 py-2 text-xs rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                  />
                  <button
                    type="submit"
                    disabled={
                      sending ||
                      uploadingFile ||
                      (!draft.trim() && pendingAttachments.length === 0)
                    }
                    aria-label="Send message"
                    className="w-9 h-9 rounded-full bg-gradient-to-br from-blue-600 to-cyan-600 hover:from-blue-700 hover:to-cyan-700 text-white flex items-center justify-center shadow-sm disabled:opacity-45 shrink-0 transition"
                  >
                    {sending ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5 translate-x-0.5" />
                    )}
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      )}

      {/* Floating Launcher Pill (only shown when chat window is minimized) */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label={`Chat live with ${dealershipName}`}
          className={`relative inline-flex items-center gap-2 px-4 py-3 rounded-full text-white font-bold text-xs sm:text-sm shadow-xl hover:shadow-2xl transition active:scale-95 ${
            voice.phase === "connected" || voice.phase === "incoming"
              ? "bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 animate-pulse"
              : "bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-700 hover:to-cyan-700"
          }`}
        >
          <span className="relative flex items-center justify-center">
            {voice.phase === "connected" || voice.phase === "incoming" ? (
              <PhoneCall className="w-4 h-4 sm:w-5 sm:h-5" />
            ) : (
              <MessagesSquare className="w-4 h-4 sm:w-5 sm:h-5" />
            )}
            <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-blue-600" />
          </span>
          <span>
            {voice.phase === "connected"
              ? `Live Call • ${formatVoiceDuration(voice.elapsedSeconds)}`
              : voice.phase === "incoming"
              ? "Incoming Call..."
              : "Live Chat"}
          </span>
          {unreadCount > 0 && voice.phase === "idle" && (
            <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black leading-none shadow-xs">
              {unreadCount}
            </span>
          )}
        </button>
      )}
    </div>
  );
}

/**
 * Inline CTA button (for Vehicle Detail Page sidebar) that opens the Storefront Live Chat drawer.
 */
export function OpenLiveChatButton({ className = "" }: { className?: string }) {
  return (
    <button
      type="button"
      onClick={() => {
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("carfire:open-live-chat"));
        }
      }}
      className={`inline-flex items-center justify-center gap-2 bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-700 hover:to-cyan-700 text-white font-semibold py-3 px-3 rounded-xl transition shadow-sm text-sm whitespace-nowrap ${className}`}
    >
      <span className="relative flex items-center justify-center shrink-0">
        <MessagesSquare className="w-4 h-4" />
        <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-300 ring-1 ring-blue-600" />
      </span>
      <span>Live Chat</span>
    </button>
  );
}
