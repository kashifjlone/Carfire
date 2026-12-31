"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  PhoneCall,
  PhoneIncoming,
  PhoneOff,
  Mic,
  MicOff,
  Volume2,
  Loader2,
  ExternalLink,
  X,
  Car,
} from "lucide-react";
import { formatVoiceDuration } from "@/lib/crm/live-voice";
import { useLiveVoiceCall } from "@/lib/crm/useLiveVoiceCall";
import { useDealerRealtimeContext } from "@/components/admin/DealerRealtimeProvider";

interface AdminLiveVoiceDockProps {
  isSupportView?: boolean;
}

interface OutgoingCallMeta {
  leadId: string;
  buyerName?: string;
  vehicleTitle?: string;
}

export function AdminLiveVoiceDock({ isSupportView = false }: AdminLiveVoiceDockProps) {
  const [outgoingMeta, setOutgoingMeta] = useState<OutgoingCallMeta | null>(null);
  const { dealerTopic } = useDealerRealtimeContext();

  const voice = useLiveVoiceCall({
    role: "dealer",
    enabled: !isSupportView,
    realtimeTopic: dealerTopic,
    onIncomingCall: (call) => {
      if (
        typeof window !== "undefined" &&
        "Notification" in window &&
        Notification.permission === "granted"
      ) {
        new Notification(`Incoming Live Call: ${call.callerName}`, {
          body: call.vehicleTitle
            ? `Enquiring about ${call.vehicleTitle} — click Carfire CRM to answer.`
            : "Storefront buyer is calling live — click Carfire CRM to answer.",
        });
      }
    },
    onCallEnded: (call) => {
      setOutgoingMeta(null);
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("carfire:crm-voice-call-ended", {
            detail: { leadId: call?.leadId || null },
          })
        );
      }
    },
  });

  const startVoiceCall = voice.startCall;

  // Listen for CRM lead workspace "Live Voice Call" button triggers
  useEffect(() => {
    if (isSupportView) return;
    const onStartVoice = (event: Event) => {
      const custom = event as CustomEvent<OutgoingCallMeta>;
      const detail = custom.detail;
      if (!detail?.leadId) return;
      setOutgoingMeta(detail);
      void startVoiceCall({
        leadId: detail.leadId,
        vehicleTitle: detail.vehicleTitle,
      });
    };

    window.addEventListener("carfire:crm-start-voice-call", onStartVoice);
    return () => window.removeEventListener("carfire:crm-start-voice-call", onStartVoice);
  }, [isSupportView, startVoiceCall]);

  if (isSupportView) return null;

  const currentCall = voice.incomingCall || voice.activeCall;
  const displayName =
    currentCall?.callerName || outgoingMeta?.buyerName || "Storefront Buyer";
  const displayVehicle = currentCall?.vehicleTitle || outgoingMeta?.vehicleTitle;
  const displayLeadId = currentCall?.leadId || outgoingMeta?.leadId;

  const showWidget =
    voice.phase !== "idle" || Boolean(voice.voiceError) || Boolean(voice.statusMessage);

  return (
    <>
      <audio ref={voice.remoteAudioRef} autoPlay playsInline className="sr-only" />

      {showWidget && (
        <div
          role="region"
          aria-label="Live Voice Call Controls"
          className="fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-[60] w-[calc(100vw-2rem)] sm:w-[345px] print:hidden space-y-2"
        >
          {/* Active / Incoming / Ringing Call Card */}
          {voice.phase !== "idle" && (
            <div
              className={`rounded-2xl shadow-2xl border overflow-hidden text-white ${
                voice.phase === "connected"
                  ? "bg-gradient-to-br from-emerald-700 via-emerald-600 to-teal-700 border-emerald-400/40"
                  : voice.phase === "incoming"
                  ? "bg-gradient-to-br from-slate-900 via-emerald-950 to-slate-900 border-emerald-400/50 ring-2 ring-emerald-400/40"
                  : "bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 border-blue-400/30"
              }`}
            >
              <div className="p-3.5 space-y-3">
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                        voice.phase === "incoming"
                          ? "bg-emerald-500/25 border border-emerald-400/40"
                          : voice.phase === "connected"
                          ? "bg-white/20"
                          : "bg-blue-500/25 border border-blue-400/40"
                      }`}
                    >
                      {voice.phase === "incoming" ? (
                        <PhoneIncoming className="w-5 h-5 text-emerald-300 animate-bounce" />
                      ) : voice.phase === "connecting" ? (
                        <Loader2 className="w-5 h-5 text-white animate-spin" />
                      ) : (
                        <PhoneCall className="w-5 h-5 text-white animate-pulse" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-200 flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                        <span>
                          {voice.phase === "incoming"
                            ? "Incoming Live Voice Call"
                            : voice.phase === "calling"
                            ? "Calling Buyer Browser..."
                            : voice.phase === "connecting"
                            ? "Connecting Audio..."
                            : `Live Call • ${formatVoiceDuration(voice.elapsedSeconds)}`}
                        </span>
                      </div>
                      <div className="text-sm font-black truncate leading-tight mt-0.5">
                        {displayName}
                      </div>
                      {displayVehicle && (
                        <div className="text-[11px] text-white/75 flex items-center gap-1 truncate mt-0.5">
                          <Car className="w-3 h-3 shrink-0" />
                          <span className="truncate">{displayVehicle}</span>
                        </div>
                      )}
                      {voice.phase === "connected" && (
                        <div className="text-[10.5px] text-emerald-100/90 mt-0.5 truncate">
                          {voice.audioPlaybackBlocked
                            ? "Sound paused by browser — tap Enable Sound"
                            : voice.iceConnectionState === "checking" ||
                              voice.iceConnectionState === "new"
                            ? "Connecting audio stream..."
                            : voice.remoteAudioActive
                            ? voice.isMuted
                              ? "Mic muted • Caller audio live"
                              : "Two-way audio live"
                            : "Connected • Waiting for caller audio..."}
                        </div>
                      )}
                    </div>
                  </div>

                  {displayLeadId && (
                    <Link
                      href={`/admin/leads/${displayLeadId}`}
                      title="Open Lead Workspace"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10.5px] font-bold text-white shrink-0 transition"
                    >
                      <span>Lead</span>
                      <ExternalLink className="w-3 h-3" />
                    </Link>
                  )}
                </div>

                {/* Autoplay Recovery Banner when browser blocks remote audio */}
                {voice.phase === "connected" && voice.audioPlaybackBlocked && (
                  <button
                    type="button"
                    onClick={() => void voice.resumeRemoteAudio()}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold shadow-sm animate-pulse transition"
                  >
                    <Volume2 className="w-4 h-4" />
                    <span>Tap to Enable Caller Sound</span>
                  </button>
                )}

                {/* Action Controls */}
                <div className="flex items-center gap-2">
                  {voice.phase === "incoming" ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void voice.answerIncomingCall()}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white text-xs font-extrabold shadow-sm transition"
                      >
                        <PhoneCall className="w-3.5 h-3.5" />
                        <span>Answer</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void voice.declineIncomingCall()}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold shadow-sm transition"
                      >
                        <PhoneOff className="w-3.5 h-3.5" />
                        <span>Decline</span>
                      </button>
                    </>
                  ) : (
                    <>
                      {voice.phase === "connected" && (
                        <>
                          <button
                            type="button"
                            onClick={voice.toggleMute}
                            className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-extrabold transition ${
                              voice.isMuted
                                ? "bg-amber-400 text-slate-950 hover:bg-amber-300"
                                : "bg-white/15 hover:bg-white/25 text-white"
                            }`}
                          >
                            {voice.isMuted ? (
                              <>
                                <MicOff className="w-3.5 h-3.5" />
                                <span>Unmute</span>
                              </>
                            ) : (
                              <>
                                <Mic className="w-3.5 h-3.5" />
                                <span>Mute</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => void voice.resumeRemoteAudio()}
                            title="Refresh / enable caller audio output"
                            aria-label="Enable speaker audio"
                            className="inline-flex items-center justify-center gap-1 py-2 px-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold transition shrink-0"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => void voice.hangUp()}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold shadow-sm transition"
                      >
                        <PhoneOff className="w-3.5 h-3.5" />
                        <span>{voice.phase === "connected" ? "End Call" : "Cancel"}</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Transient Voice Status or Error Banner */}
          {(voice.voiceError || voice.statusMessage) && (
            <div
              className={`rounded-2xl px-3.5 py-2.5 text-xs shadow-lg border space-y-2 ${
                voice.voiceError
                  ? "bg-rose-600 text-white border-rose-500"
                  : "bg-slate-900 text-emerald-300 border-slate-700"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1 min-w-0 leading-snug">
                  <div className="font-bold">
                    {voice.voiceError || voice.statusMessage}
                  </div>
                  {voice.voiceError && voice.voiceErrorHint && (
                    <div className="text-[11px] text-rose-100 font-medium leading-relaxed">
                      {voice.voiceErrorHint}
                    </div>
                  )}
                </div>
                {voice.voiceError && (
                  <button
                    type="button"
                    onClick={voice.clearVoiceError}
                    aria-label="Dismiss error"
                    className="p-0.5 rounded hover:bg-white/15 shrink-0"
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
                  className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl bg-white text-rose-700 hover:bg-rose-50 text-[11px] font-extrabold shadow-xs disabled:opacity-60 transition"
                >
                  {voice.requestingMic ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Mic className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {voice.requestingMic ? "Requesting Microphone..." : "Allow Microphone"}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
}
