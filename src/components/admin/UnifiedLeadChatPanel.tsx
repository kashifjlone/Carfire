"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Send,
  Mail,
  MessageSquare,
  Phone,
  PhoneCall,
  ShieldCheck,
  Ban,
  Loader2,
  CheckCheck,
  ExternalLink,
  Sparkles,
  Check,
  Inbox,
  RefreshCw,
  MessagesSquare,
  Paperclip,
  Instagram,
  Lock,
} from "lucide-react";
import { WhatsAppIcon } from "@/components/icons/WhatsAppIcon";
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
import type { LeadItem } from "@/components/admin/LeadsKanban";
import {
  getLeadActivitiesAction,
  type LeadActivityEntry,
} from "@/lib/crm/actions";
import type { SmsMessage } from "@/lib/crm/sms";
import { hasLeadPhone } from "@/lib/crm/workflow";
import {
  getLeadSmsThreadAction,
  sendLeadSmsAction,
  simulateInboundSmsReplyAction,
} from "@/lib/crm/sms-actions";
import {
  buildQuickReplyTemplates,
  CALL_OUTCOME_LABELS,
  mapActivitiesToUnifiedTimeline,
  type CallOutcome,
  type ComposerChannel,
  type UnifiedChatMessage,
} from "@/lib/crm/omnichannel";
import {
  logLeadCallOutcomeAction,
  logLeadWhatsAppMessageAction,
  sendLeadEmailReplyAction,
  sendLeadLiveChatReplyAction,
  sendLeadMetaDmReplyAction,
  simulateInboundEmailReplyAction,
} from "@/lib/crm/omnichannel-actions";
import { isWithinMeta24HourWindow } from "@/lib/social/messaging";
import { isWithinWhatsApp24HourWindow } from "@/lib/whatsapp/cloud-api";
import { useDealerRealtimeEvent } from "@/components/admin/DealerRealtimeProvider";

interface UnifiedLeadChatPanelProps {
  lead: LeadItem;
  dealershipId: string;
  dealershipName?: string;
  activities: LeadActivityEntry[];
  initialChannel?: ComposerChannel;
  metaSocialEnabled?: boolean;
  whatsappCloudConnected?: boolean;
  onActivityAdded: (activity: LeadActivityEntry) => void;
  onActivitiesSynced?: (activities: LeadActivityEntry[]) => void;
  className?: string;
}

const CALL_OUTCOMES: CallOutcome[] = [
  "answered",
  "no_answer",
  "voicemail",
  "callback_requested",
];

export function UnifiedLeadChatPanel({
  lead,
  dealershipId,
  dealershipName,
  activities,
  initialChannel,
  metaSocialEnabled = true,
  whatsappCloudConnected = false,
  onActivityAdded,
  onActivitiesSynced,
  className,
}: UnifiedLeadChatPanelProps) {
  const phoneReady = hasLeadPhone(lead.phone);
  const emailReady = Boolean(lead.email && lead.email.includes("@"));

  const hasWebChatActivity = useMemo(
    () => activities.some((a) => a.details?.channel === "web_chat") || lead.source === "Live Chat",
    [activities, lead.source]
  );

  const hasMessengerActivity = useMemo(
    () =>
      activities.some((a) => a.details?.channel === "messenger") ||
      lead.source === "Facebook Messenger",
    [activities, lead.source]
  );

  const hasInstagramActivity = useMemo(
    () =>
      activities.some((a) => a.details?.channel === "instagram") ||
      lead.source === "Instagram DM",
    [activities, lead.source]
  );

  const lastMessengerInboundAt = useMemo(() => {
    const inbound = activities
      .filter((a) => a.details?.channel === "messenger" && a.details?.direction === "inbound")
      .map((a) => a.createdAt)
      .sort();
    return inbound.length > 0 ? inbound[inbound.length - 1] : null;
  }, [activities]);

  const lastInstagramInboundAt = useMemo(() => {
    const inbound = activities
      .filter((a) => a.details?.channel === "instagram" && a.details?.direction === "inbound")
      .map((a) => a.createdAt)
      .sort();
    return inbound.length > 0 ? inbound[inbound.length - 1] : null;
  }, [activities]);

  const lastWhatsAppInboundAt = useMemo(() => {
    const inbound = activities
      .filter((a) => a.details?.channel === "whatsapp" && a.details?.direction === "inbound")
      .map((a) => a.createdAt)
      .sort();
    return inbound.length > 0 ? inbound[inbound.length - 1] : null;
  }, [activities]);

  const hasWhatsAppInbound = Boolean(lastWhatsAppInboundAt || lead.source === "WhatsApp");

  const resolveDefaultChannel = (preferred?: ComposerChannel): ComposerChannel => {
    if (preferred === "messenger" && hasMessengerActivity) return "messenger";
    if (preferred === "instagram" && hasInstagramActivity) return "instagram";
    if (preferred === "web_chat") return "web_chat";
    if (preferred === "email" && emailReady) return "email";
    if (preferred === "whatsapp" && phoneReady) return "whatsapp";
    if (preferred === "sms" && phoneReady) return "sms";
    if (hasMessengerActivity) return "messenger";
    if (hasInstagramActivity) return "instagram";
    if (hasWhatsAppInbound && phoneReady) return "whatsapp";
    if (hasWebChatActivity) return "web_chat";
    if (phoneReady) return "sms";
    if (emailReady) return "email";
    return "web_chat";
  };

  const [composerChannel, setComposerChannel] = useState<ComposerChannel>(() =>
    resolveDefaultChannel(initialChannel)
  );
  const [smsThread, setSmsThread] = useState<SmsMessage[]>([]);
  const [smsOptedOut, setSmsOptedOut] = useState(false);

  const [draft, setDraft] = useState("");
  const [pendingAttachments, setPendingAttachments] = useState<ChatAttachment[]>([]);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [emailSubject, setEmailSubject] = useState(() =>
    lead.vehicleTitle ? `Re: ${lead.vehicleTitle}` : "Your Vehicle Enquiry"
  );
  const [sending, setSending] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Quick call logger drawer
  const [callDrawerOpen, setCallDrawerOpen] = useState(false);
  const [callOutcome, setCallOutcome] = useState<CallOutcome>("answered");
  const [callNote, setCallNote] = useState("");
  const [loggingCall, setLoggingCall] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  const templates = useMemo(
    () =>
      buildQuickReplyTemplates({
        buyerName: lead.name,
        vehicleTitle: lead.vehicleTitle,
        dealershipName,
      }),
    [lead.name, lead.vehicleTitle, dealershipName]
  );

  // Sync channel if parent opens Chat targeting a specific channel
  useEffect(() => {
    if (initialChannel) {
      setComposerChannel(resolveDefaultChannel(initialChannel));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialChannel, lead.id]);

  // Load SMS thread & opt-out status for this lead
  useEffect(() => {
    setError(null);
    setNotice(null);
    setCallDrawerOpen(false);
    setEmailSubject(
      lead.vehicleTitle ? `Re: ${lead.vehicleTitle}` : "Your Vehicle Enquiry"
    );
    getLeadSmsThreadAction(lead.id, lead.phone).then((res) => {
      if (res.success) {
        setSmsThread(res.thread || []);
        setSmsOptedOut(Boolean(res.optedOut));
      }
    });
  }, [lead.id, lead.phone, lead.vehicleTitle]);

  // Instant Supabase Realtime WebSocket push for this lead's messages (0.1s latency)
  const { connected: realtimeConnected } = useDealerRealtimeEvent(
    ["lead_activity"],
    (payload) => {
      if (!onActivitiesSynced) return;
      if (payload.leadId && payload.leadId !== lead.id) return;
      void getLeadActivitiesAction({ dealershipId, leadId: lead.id }).then((res) => {
        if (res.success) {
          onActivitiesSynced(res.activities);
        }
      });
    },
    Boolean(onActivitiesSynced)
  );

  // Relaxed safety-net fallback poll when Realtime is connected (60s vs 4s/12s)
  useEffect(() => {
    if (!onActivitiesSynced) return;
    const syncLatest = async () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      const res = await getLeadActivitiesAction({ dealershipId, leadId: lead.id });
      if (res.success) {
        onActivitiesSynced(res.activities);
      }
    };
    const isLiveThread =
      composerChannel === "web_chat" ||
      composerChannel === "messenger" ||
      composerChannel === "instagram" ||
      (composerChannel === "whatsapp" && whatsappCloudConnected) ||
      hasWebChatActivity ||
      hasMessengerActivity ||
      hasInstagramActivity ||
      hasWhatsAppInbound;
    const intervalMs = realtimeConnected
      ? 60_000
      : isLiveThread
      ? 4_000
      : 12_000;
    const timer = setInterval(() => {
      void syncLatest();
    }, intervalMs);
    return () => clearInterval(timer);
  }, [
    dealershipId,
    lead.id,
    onActivitiesSynced,
    composerChannel,
    hasWebChatActivity,
    hasMessengerActivity,
    hasInstagramActivity,
    realtimeConnected,
  ]);

  // Auto-sync timeline right after a CRM Live Voice Call finishes so duration appears immediately
  useEffect(() => {
    if (!onActivitiesSynced) return;
    const onVoiceEnded = (event: Event) => {
      const custom = event as CustomEvent<{ leadId?: string | null }>;
      if (custom.detail?.leadId && custom.detail.leadId !== lead.id) return;
      void getLeadActivitiesAction({ dealershipId, leadId: lead.id }).then((res) => {
        if (res.success) {
          onActivitiesSynced(res.activities);
        }
      });
    };
    window.addEventListener("carfire:crm-voice-call-ended", onVoiceEnded);
    return () => window.removeEventListener("carfire:crm-voice-call-ended", onVoiceEnded);
  }, [dealershipId, lead.id, onActivitiesSynced]);

  const handleStartLiveVoiceCall = () => {
    if (typeof window === "undefined") return;
    window.dispatchEvent(
      new CustomEvent("carfire:crm-start-voice-call", {
        detail: {
          leadId: lead.id,
          buyerName: lead.name,
          vehicleTitle: lead.vehicleTitle,
        },
      })
    );
  };

  const handleManualRefresh = async () => {
    if (refreshing || !onActivitiesSynced) return;
    setRefreshing(true);
    const res = await getLeadActivitiesAction({ dealershipId, leadId: lead.id });
    setRefreshing(false);
    if (res.success) {
      onActivitiesSynced(res.activities);
      showNotice("Inbox synced.");
    }
  };

  const timeline = useMemo(
    () => mapActivitiesToUnifiedTimeline(activities, smsThread),
    [activities, smsThread]
  );

  const channelCounts = useMemo(() => {
    const counts = {
      all: timeline.length,
      web_chat: 0,
      sms: 0,
      whatsapp: 0,
      email: 0,
      messenger: 0,
      instagram: 0,
      call: 0,
    };
    for (const m of timeline) {
      counts[m.channel] += 1;
    }
    return counts;
  }, [timeline]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [timeline.length]);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice((prev) => (prev === msg ? null : prev)), 3500);
  };

  const handleAdminFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (files.length === 0) return;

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
        formData.append("leadId", lead.id);

        const res = await fetch("/api/admin/chat/upload", {
          method: "POST",
          body: formData,
        });
        const data = (await res.json()) as {
          success?: boolean;
          error?: string;
          attachment?: ChatAttachment;
        };

        if (!res.ok || !data.success || !data.attachment) {
          setError(data.error || `Failed to upload "${file.name}".`);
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

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (sending || uploadingFile) return;
    setError(null);

    const hasAttachments = pendingAttachments.length > 0;
    const attachmentsPayload = hasAttachments ? pendingAttachments : undefined;

    if (composerChannel === "messenger" || composerChannel === "instagram") {
      if (!draft.trim() && !hasAttachments) return;
      setSending(true);
      const res = await sendLeadMetaDmReplyAction({
        dealershipId,
        leadId: lead.id,
        platform: composerChannel,
        body: draft.trim(),
        attachments: attachmentsPayload,
      });
      setSending(false);

      if (!res.success) {
        setError(
          res.error ||
            `Failed to send ${composerChannel === "instagram" ? "Instagram DM" : "Messenger"} reply.`
        );
        return;
      }

      if (res.activity) {
        onActivityAdded(res.activity);
      }
      setDraft("");
      setPendingAttachments([]);
      showNotice(
        composerChannel === "instagram"
          ? "Instagram DM delivered!"
          : "Facebook Messenger reply delivered!"
      );
      return;
    }

    if (composerChannel === "web_chat") {
      if (!draft.trim() && !hasAttachments) return;
      setSending(true);
      const res = await sendLeadLiveChatReplyAction({
        dealershipId,
        leadId: lead.id,
        body: draft.trim(),
        attachments: attachmentsPayload,
      });
      setSending(false);

      if (!res.success) {
        setError(res.error || "Failed to send Live Chat reply.");
        return;
      }

      if (res.activity) {
        onActivityAdded(res.activity);
      }
      setDraft("");
      setPendingAttachments([]);
      showNotice("Live Chat reply delivered to buyer's browser.");
      return;
    }

    if (composerChannel === "sms") {
      if (!phoneReady) {
        setError("Buyer does not have a valid phone number for SMS.");
        return;
      }
      if (smsOptedOut) {
        setError("SMS blocked: buyer opted out via STOP (Spam Act 2003).");
        return;
      }
      if (!draft.trim() && !hasAttachments) return;

      const smsLinks = pendingAttachments.map((a) => `${a.name}: ${a.url}`).join("\n");
      const fullSmsBody = [draft.trim(), smsLinks].filter(Boolean).join("\n");

      setSending(true);
      const res = await sendLeadSmsAction({
        leadId: lead.id,
        toPhone: lead.phone,
        message: fullSmsBody,
      });
      setSending(false);

      if (!res.success) {
        setError(res.error || "Failed to send SMS.");
        setSmsOptedOut(Boolean(res.optedOut));
        return;
      }

      const updatedThread = res.thread || [];
      setSmsThread(updatedThread);
      const latest = updatedThread[updatedThread.length - 1];
      if (latest) {
        onActivityAdded({
          id: latest.id,
          activityType: "note",
          details: {
            channel: "sms",
            direction: "outbound",
            body: draft.trim() || latest.body,
            ...(hasAttachments ? { attachments: pendingAttachments } : {}),
            phoneE164: latest.phoneE164,
            note: `SMS sent: ${latest.body}`,
          },
          createdAt: new Date().toISOString(),
        });
      }
      setDraft("");
      setPendingAttachments([]);
      showNotice("SMS sent & logged.");
      return;
    }

    if (composerChannel === "whatsapp") {
      if (!phoneReady) {
        setError("Buyer does not have a valid phone number for WhatsApp.");
        return;
      }
      if (!draft.trim() && !hasAttachments) return;

      setSending(true);
      const res = await logLeadWhatsAppMessageAction({
        dealershipId,
        leadId: lead.id,
        toPhone: lead.phone,
        toName: lead.name,
        message: draft.trim(),
        attachments: attachmentsPayload,
        vehicleTitle: lead.vehicleTitle,
      });
      setSending(false);

      if (!res.success) {
        setError(res.error || "Could not prepare WhatsApp message.");
        return;
      }

      if (res.activity) {
        onActivityAdded(res.activity);
      }
      setDraft("");
      setPendingAttachments([]);
      if (res.waUrl) {
        window.open(res.waUrl, "_blank", "noopener,noreferrer");
        showNotice("Logged to CRM & opened in WhatsApp.");
      } else {
        showNotice("WhatsApp delivered via Official Cloud API!");
      }
      return;
    }

    // Email mode (in-app Brevo dispatch)
    if (!emailReady) {
      setError("Buyer does not have a valid email address.");
      return;
    }
    if ((!draft.trim() && !hasAttachments) || !emailSubject.trim()) {
      setError("Please enter a subject and a message or file attachment.");
      return;
    }

    setSending(true);
    const res = await sendLeadEmailReplyAction({
      dealershipId,
      leadId: lead.id,
      toEmail: lead.email,
      toName: lead.name,
      subject: emailSubject.trim(),
      body: draft.trim(),
      attachments: attachmentsPayload,
      vehicleTitle: lead.vehicleTitle,
      dealershipName,
    });
    setSending(false);

    if (!res.success) {
      setError(res.error || "Failed to send email.");
      return;
    }

    if (res.activity) {
      onActivityAdded(res.activity);
    }
    setDraft("");
    setPendingAttachments([]);
    showNotice(
      res.mode === "live"
        ? "Email sent via Brevo & logged."
        : "Email logged (Brevo sandbox mode)."
    );
  };

  const handleSimulateStop = async () => {
    setError(null);
    const res = await simulateInboundSmsReplyAction({
      leadId: lead.id,
      fromPhone: lead.phone,
      body: "STOP",
    });
    if (res.success) {
      setSmsThread(res.thread || []);
      setSmsOptedOut(Boolean(res.optedOut));
      onActivityAdded({
        id: `sms-stop-${Date.now()}`,
        activityType: "note",
        details: {
          channel: "sms",
          direction: "inbound",
          body: "STOP",
          optedOut: true,
          note: "Buyer replied STOP (opted out)",
        },
        createdAt: new Date().toISOString(),
      });
    }
  };

  const handleSimulateInboundEmail = async () => {
    if (!emailReady) {
      setError("Buyer needs an email address to simulate an inbound reply.");
      return;
    }
    setError(null);
    const res = await simulateInboundEmailReplyAction({
      dealershipId,
      leadId: lead.id,
      fromEmail: lead.email,
      fromName: lead.name,
      subject: emailSubject.trim() || `Re: ${lead.vehicleTitle || "Vehicle Enquiry"}`,
      body: `Hi ${dealershipName || "team"}, thanks for getting back to me! Saturday 10:30am works great for a test drive. See you then.`,
    });
    if (!res.success) {
      setError(res.error || "Could not simulate client email reply.");
      return;
    }
    if (res.activity) {
      onActivityAdded(res.activity);
    }
    showNotice("Simulated inbound client email received.");
  };

  const handleLogCall = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loggingCall) return;
    setLoggingCall(true);
    setError(null);

    const res = await logLeadCallOutcomeAction({
      dealershipId,
      leadId: lead.id,
      phone: lead.phone,
      outcome: callOutcome,
      notes: callNote.trim() || undefined,
    });
    setLoggingCall(false);

    if (!res.success) {
      setError(res.error || "Failed to log call.");
      return;
    }

    if (res.activity) {
      onActivityAdded(res.activity);
    }
    setCallNote("");
    setCallDrawerOpen(false);
    showNotice("Call outcome logged to timeline.");
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (composerChannel === "email") {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        void handleSend();
      }
      return;
    }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const renderMessageBubble = (msg: UnifiedChatMessage) => {
    if (msg.channel === "call") {
      return (
        <div key={msg.id} className="flex justify-center">
          <div className="max-w-[92%] inline-flex flex-wrap items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100/95 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] shadow-2xs">
            <PhoneCall className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300 shrink-0" />
            <span className="font-bold">Call</span>
            <span>•</span>
            <span className="break-words">{msg.body}</span>
            <span className="text-[10px] text-slate-400 ml-1">{msg.timestampLabel}</span>
          </div>
        </div>
      );
    }

    const isOutbound = msg.direction === "outbound";

    const channelBadge =
      msg.channel === "messenger" ? (
        <span
          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9.5px] font-bold uppercase tracking-wide ${
            isOutbound
              ? "bg-white/20"
              : "bg-sky-100 dark:bg-sky-950/70 text-sky-800 dark:text-sky-300"
          }`}
        >
          <MessageSquare className="w-2.5 h-2.5 shrink-0" />
          <span>{isOutbound ? "Messenger" : `Messenger • ${msg.senderName || "Buyer"}`}</span>
        </span>
      ) : msg.channel === "instagram" ? (
        <span
          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9.5px] font-bold uppercase tracking-wide ${
            isOutbound
              ? "bg-white/20"
              : "bg-pink-100 dark:bg-pink-950/70 text-pink-800 dark:text-pink-300"
          }`}
        >
          <Instagram className="w-2.5 h-2.5 shrink-0" />
          <span>{isOutbound ? "Instagram DM" : `IG DM • ${msg.senderName || "Buyer"}`}</span>
        </span>
      ) : msg.channel === "web_chat" ? (
        <span
          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9.5px] font-bold uppercase tracking-wide ${
            isOutbound
              ? "bg-white/20"
              : "bg-cyan-100 dark:bg-cyan-950/70 text-cyan-800 dark:text-cyan-300"
          }`}
        >
          <MessagesSquare className="w-2.5 h-2.5 shrink-0" />
          <span>{isOutbound ? "Live Chat" : `Live Chat • ${msg.senderName || "Buyer"}`}</span>
        </span>
      ) : msg.channel === "whatsapp" ? (
        <span
          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9.5px] font-bold uppercase tracking-wide ${
            isOutbound
              ? "bg-white/20"
              : "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300"
          }`}
        >
          <WhatsAppIcon className="w-2.5 h-2.5 shrink-0" />
          <span>WhatsApp</span>
        </span>
      ) : msg.channel === "email" ? (
        <span
          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9.5px] font-bold uppercase tracking-wide ${
            isOutbound
              ? "bg-white/20"
              : "bg-violet-100 dark:bg-violet-950/70 text-violet-700 dark:text-violet-300"
          }`}
        >
          <Mail className="w-2.5 h-2.5 shrink-0" />
          <span>{isOutbound ? "Email" : "Client Email"}</span>
        </span>
      ) : (
        <span
          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9.5px] font-bold uppercase tracking-wide ${
            isOutbound
              ? "bg-white/20"
              : "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300"
          }`}
        >
          <MessageSquare className="w-2.5 h-2.5 shrink-0" />
          <span>SMS</span>
        </span>
      );

    const bubbleClass = !isOutbound
      ? "bg-white dark:bg-slate-800 border border-slate-200/90 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-2xl rounded-tl-xs"
      : msg.channel === "messenger"
      ? "bg-gradient-to-br from-[#0084FF] to-indigo-600 text-white rounded-2xl rounded-tr-xs"
      : msg.channel === "instagram"
      ? "bg-gradient-to-br from-amber-500 via-pink-600 to-purple-600 text-white rounded-2xl rounded-tr-xs"
      : msg.channel === "web_chat"
      ? "bg-gradient-to-br from-cyan-600 to-blue-600 text-white rounded-2xl rounded-tr-xs"
      : msg.channel === "whatsapp"
      ? "bg-gradient-to-br from-emerald-600 to-teal-600 text-white rounded-2xl rounded-tr-xs"
      : msg.channel === "email"
      ? "bg-gradient-to-br from-violet-600 to-indigo-600 text-white rounded-2xl rounded-tr-xs"
      : "bg-gradient-to-br from-blue-600 to-indigo-600 text-white rounded-2xl rounded-tr-xs";

    const metaTextClass = !isOutbound
      ? "text-slate-400"
      : msg.channel === "messenger"
      ? "text-sky-100/90"
      : msg.channel === "instagram"
      ? "text-pink-100/90"
      : msg.channel === "web_chat"
      ? "text-cyan-100/85"
      : msg.channel === "whatsapp"
      ? "text-emerald-100/85"
      : msg.channel === "email"
      ? "text-violet-100/85"
      : "text-blue-100/85";

    return (
      <div
        key={msg.id}
        className={`flex ${isOutbound ? "justify-end" : "justify-start"}`}
      >
        <div
          className={`max-w-[88%] sm:max-w-[80%] px-3 py-2 text-[12px] leading-relaxed shadow-xs whitespace-pre-line break-words ${bubbleClass}`}
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            {channelBadge}
            {msg.channel === "whatsapp" && isOutbound && (
              <span className="text-[9.5px] opacity-85">
                {msg.status === "cloud_api" ? "Cloud API" : "Opened wa.me"}
              </span>
            )}
            {msg.channel === "email" && msg.status === "sandbox" && (
              <span className="text-[9.5px] opacity-85">Sandbox</span>
            )}
          </div>

          {msg.channel === "email" && msg.subject && (
            <div
              className={`font-bold text-[11.5px] pb-1 mb-1 border-b ${
                isOutbound
                  ? "border-white/20"
                  : "border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              }`}
            >
              {msg.subject}
              {!isOutbound && msg.fromEmail && (
                <div className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                  From: {msg.fromEmail}
                </div>
              )}
            </div>
          )}

          {msg.body && <div>{msg.body}</div>}
          <ChatAttachmentList
            attachments={msg.attachments}
            inverted={isOutbound}
          />

          <div className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${metaTextClass}`}>
            <span>{msg.timestampLabel}</span>
            {isOutbound && <CheckCheck className="w-3.5 h-3.5 shrink-0" />}
          </div>
        </div>
      </div>
    );
  };

  const isMetaDmLocked =
    !metaSocialEnabled &&
    (composerChannel === "messenger" || composerChannel === "instagram");

  const canSendCurrent =
    !sending &&
    !uploadingFile &&
    !isMetaDmLocked &&
    (Boolean(draft.trim()) || pendingAttachments.length > 0) &&
    (composerChannel === "web_chat" ||
      composerChannel === "messenger" ||
      composerChannel === "instagram" ||
      (composerChannel === "sms" && phoneReady && !smsOptedOut) ||
      (composerChannel === "whatsapp" && phoneReady) ||
      (composerChannel === "email" && emailReady && Boolean(emailSubject.trim())));

  const switcherColsClass =
    hasMessengerActivity && hasInstagramActivity
      ? "grid-cols-6"
      : hasMessengerActivity || hasInstagramActivity
      ? "grid-cols-5"
      : "grid-cols-4";

  return (
    <div
      className={`flex flex-col rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 overflow-hidden ${
        className || "h-[56vh] sm:h-[430px]"
      }`}
    >
      {/* Top Unified Channel Switcher & Quick Utility Strip */}
      <div className="px-2.5 sm:px-3 py-2 bg-white dark:bg-slate-900 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
        {/* Sleek Channel Switcher Pill (Live | Email | WhatsApp | SMS [+ FB / IG when active]) */}
        <div
          role="radiogroup"
          aria-label="Active chat channel"
          className={`grid ${switcherColsClass} p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 flex-1 min-w-0`}
        >
          <button
            type="button"
            role="radio"
            aria-checked={composerChannel === "web_chat"}
            onClick={() => {
              setComposerChannel("web_chat");
              setError(null);
            }}
            className={`inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[10.5px] font-bold transition whitespace-nowrap ${
              composerChannel === "web_chat"
                ? "bg-cyan-600 text-white shadow-xs"
                : "text-slate-600 dark:text-slate-300 hover:text-slate-900"
            }`}
          >
            <MessagesSquare className="w-3 h-3 shrink-0" />
            <span>Live</span>
            {channelCounts.web_chat > 0 && (
              <span
                className={`px-1 rounded text-[9.5px] leading-4 ${
                  composerChannel === "web_chat"
                    ? "bg-white/20 text-white"
                    : "bg-slate-200/80 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                }`}
              >
                {channelCounts.web_chat}
              </span>
            )}
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={composerChannel === "email"}
            disabled={!emailReady}
            onClick={() => {
              setComposerChannel("email");
              setError(null);
            }}
            className={`inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[10.5px] font-bold transition whitespace-nowrap disabled:opacity-40 ${
              composerChannel === "email"
                ? "bg-violet-600 text-white shadow-xs"
                : "text-slate-600 dark:text-slate-300 hover:text-slate-900"
            }`}
          >
            <Mail className="w-3 h-3 shrink-0" />
            <span>Email</span>
            {channelCounts.email > 0 && (
              <span
                className={`px-1 rounded text-[9.5px] leading-4 ${
                  composerChannel === "email"
                    ? "bg-white/20 text-white"
                    : "bg-slate-200/80 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                }`}
              >
                {channelCounts.email}
              </span>
            )}
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={composerChannel === "whatsapp"}
            disabled={!phoneReady}
            onClick={() => {
              setComposerChannel("whatsapp");
              setError(null);
            }}
            className={`inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[10.5px] font-bold transition whitespace-nowrap disabled:opacity-40 ${
              composerChannel === "whatsapp"
                ? "bg-[#25D366] text-white shadow-xs"
                : "text-slate-600 dark:text-slate-300 hover:text-slate-900"
            }`}
          >
            <WhatsAppIcon className="w-3 h-3 shrink-0" />
            <span className="hidden xs:inline sm:inline">WhatsApp</span>
            <span className="xs:hidden sm:hidden">WA</span>
            {channelCounts.whatsapp > 0 && (
              <span
                className={`px-1 rounded text-[9.5px] leading-4 ${
                  composerChannel === "whatsapp"
                    ? "bg-white/20 text-white"
                    : "bg-slate-200/80 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                }`}
              >
                {channelCounts.whatsapp}
              </span>
            )}
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={composerChannel === "sms"}
            disabled={!phoneReady}
            onClick={() => {
              setComposerChannel("sms");
              setError(null);
            }}
            className={`inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[10.5px] font-bold transition whitespace-nowrap disabled:opacity-40 ${
              composerChannel === "sms"
                ? "bg-blue-600 text-white shadow-xs"
                : "text-slate-600 dark:text-slate-300 hover:text-slate-900"
            }`}
          >
            <MessageSquare className="w-3 h-3 shrink-0" />
            <span>SMS</span>
            {channelCounts.sms > 0 && (
              <span
                className={`px-1 rounded text-[9.5px] leading-4 ${
                  composerChannel === "sms"
                    ? "bg-white/20 text-white"
                    : "bg-slate-200/80 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                }`}
              >
                {channelCounts.sms}
              </span>
            )}
          </button>

          {hasMessengerActivity && (
            <button
              type="button"
              role="radio"
              aria-checked={composerChannel === "messenger"}
              onClick={() => {
                setComposerChannel("messenger");
                setError(null);
              }}
              className={`inline-flex items-center justify-center gap-1 px-1.5 py-1.5 rounded-lg text-[10.5px] font-bold transition whitespace-nowrap ${
                composerChannel === "messenger"
                  ? "bg-[#0084FF] text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900"
              }`}
            >
              <MessageSquare className="w-3 h-3 shrink-0" />
              <span>FB</span>
              {channelCounts.messenger > 0 && (
                <span
                  className={`px-1 rounded text-[9.5px] leading-4 ${
                    composerChannel === "messenger"
                      ? "bg-white/20 text-white"
                      : "bg-slate-200/80 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {channelCounts.messenger}
                </span>
              )}
            </button>
          )}

          {hasInstagramActivity && (
            <button
              type="button"
              role="radio"
              aria-checked={composerChannel === "instagram"}
              onClick={() => {
                setComposerChannel("instagram");
                setError(null);
              }}
              className={`inline-flex items-center justify-center gap-1 px-1.5 py-1.5 rounded-lg text-[10.5px] font-bold transition whitespace-nowrap ${
                composerChannel === "instagram"
                  ? "bg-gradient-to-r from-amber-500 via-pink-600 to-purple-600 text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900"
              }`}
            >
              <Instagram className="w-3 h-3 shrink-0" />
              <span>IG</span>
              {channelCounts.instagram > 0 && (
                <span
                  className={`px-1 rounded text-[9.5px] leading-4 ${
                    composerChannel === "instagram"
                      ? "bg-white/20 text-white"
                      : "bg-slate-200/80 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {channelCounts.instagram}
                </span>
              )}
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {onActivitiesSynced && (
            <button
              type="button"
              onClick={() => void handleManualRefresh()}
              disabled={refreshing}
              title="Refresh incoming messages"
              aria-label="Refresh incoming messages"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 text-slate-600 dark:text-slate-300 transition disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
            </button>
          )}
          <button
            type="button"
            onClick={handleStartLiveVoiceCall}
            title="Start free in-browser WebRTC live voice call with buyer"
            aria-label="Start live voice call"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300 text-[10.5px] font-bold transition"
          >
            <PhoneCall className="w-3 h-3" />
            <span className="hidden sm:inline">Live Call</span>
          </button>
          {phoneReady && (
            <a
              href={`tel:${lead.phone}`}
              title={`Dial ${lead.phone}`}
              aria-label={`Dial ${lead.phone}`}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 text-slate-700 dark:text-slate-200 text-[10.5px] font-bold transition"
            >
              <Phone className="w-3 h-3" />
              <span className="hidden sm:inline">Dial</span>
            </a>
          )}
        </div>
      </div>

      {/* Unified Chronological Chat Timeline */}
      <div
        className="flex-1 overflow-y-auto px-3 py-3 space-y-2.5 min-h-0"
        style={{
          backgroundImage:
            "radial-gradient(rgba(37, 99, 235, 0.08) 1px, transparent 1px)",
          backgroundSize: "18px 18px",
        }}
      >
        {/* Facebook Messenger / Instagram DM Live Sync & 24h Window Pill */}
        {(composerChannel === "messenger" || composerChannel === "instagram") && (
          <div className="flex justify-center">
            {isWithinMeta24HourWindow(
              composerChannel === "instagram"
                ? lastInstagramInboundAt
                : lastMessengerInboundAt
            ) ? (
              <div
                className={`max-w-[96%] px-2.5 py-1 rounded-xl border text-[10px] inline-flex items-center gap-1.5 font-medium ${
                  composerChannel === "instagram"
                    ? "bg-pink-50/95 dark:bg-pink-950/40 border-pink-200/80 dark:border-pink-800/70 text-pink-800 dark:text-pink-200"
                    : "bg-sky-50/95 dark:bg-sky-950/40 border-sky-200/80 dark:border-sky-800/70 text-sky-800 dark:text-sky-200"
                }`}
              >
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                <span>
                  {composerChannel === "instagram"
                    ? "Instagram Direct — replies deliver live to buyer's IG inbox (24h window open)"
                    : "Facebook Messenger — replies deliver live to buyer's Messenger (24h window open)"}
                </span>
              </div>
            ) : (
              <div className="max-w-[96%] px-2.5 py-1 rounded-xl bg-amber-50/95 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-[10px] font-medium">
                Meta 24-hour standard reply window has expired — wait for buyer to message again or reply via Email/SMS/WhatsApp.
              </div>
            )}
          </div>
        )}

        {/* Storefront Live Chat status pill */}
        {composerChannel === "web_chat" && (
          <div className="flex justify-center">
            <div className="max-w-[96%] px-2.5 py-1 rounded-xl bg-cyan-50/95 dark:bg-slate-900 border border-cyan-200/80 dark:border-cyan-800/70 text-slate-700 dark:text-slate-200 text-[10px] inline-flex items-center gap-1.5 font-medium">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
              <span>
                Storefront Live Chat — replies appear in the buyer&apos;s website chat window in real time
              </span>
            </div>
          </div>
        )}

        {/* Official WhatsApp Business Cloud API status pill */}
        {composerChannel === "whatsapp" && whatsappCloudConnected && (
          <div className="flex justify-center">
            {lastWhatsAppInboundAt &&
            !isWithinWhatsApp24HourWindow(lastWhatsAppInboundAt) ? (
              <div className="max-w-[96%] px-2.5 py-1 rounded-xl bg-amber-50/95 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-[10px] font-medium">
                WhatsApp 24-hour free-form window expired — ask buyer to message again or use SMS/Email.
              </div>
            ) : (
              <div className="max-w-[96%] px-2.5 py-1 rounded-xl bg-emerald-50/95 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/70 text-emerald-800 dark:text-emerald-200 text-[10px] inline-flex items-center gap-1.5 font-medium">
                <span className="w-2 h-2 rounded-full bg-[#25D366] animate-pulse shrink-0" />
                <span>
                  Official WhatsApp Business API — messages &amp; replies sync 2-way inside Carfire
                </span>
              </div>
            )}
          </div>
        )}

        {/* Two-Way Email Inbound Notice when Email mode is active */}
        {composerChannel === "email" && (
          <div className="flex justify-center">
            <div className="max-w-[96%] px-2.5 py-1 rounded-xl bg-violet-50/95 dark:bg-slate-900 border border-violet-200/80 dark:border-violet-800/70 text-slate-700 dark:text-slate-200 text-[10px] flex flex-wrap items-center justify-center gap-1.5">
              <span className="inline-flex items-center gap-1 font-medium">
                <Inbox className="w-3 h-3 text-violet-600 dark:text-violet-400 shrink-0" />
                <span>Two-way email: client replies route back into this chat automatically</span>
              </span>
              {emailReady && (
                <button
                  type="button"
                  onClick={() => void handleSimulateInboundEmail()}
                  className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-violet-200 dark:border-violet-700 text-[9.5px] font-bold text-violet-700 dark:text-violet-300 hover:bg-violet-100 transition"
                >
                  Test Receive
                </button>
              )}
            </div>
          </div>
        )}

        {/* Spam Act Notice when SMS mode is active */}
        {composerChannel === "sms" && (
          <div className="flex justify-center">
            {smsOptedOut ? (
              <div className="max-w-[95%] px-3 py-1.5 rounded-xl bg-rose-100/95 dark:bg-rose-950/90 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-[10.5px] font-semibold flex items-center gap-1.5">
                <Ban className="w-3.5 h-3.5 shrink-0" />
                <span>Buyer replied STOP — SMS blocked (Spam Act 2003). Switch to Email or WhatsApp.</span>
              </div>
            ) : (
              <div className="max-w-[96%] px-2.5 py-1 rounded-xl bg-blue-50/95 dark:bg-slate-900 border border-blue-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[10px] flex flex-wrap items-center justify-center gap-1.5">
                <span className="inline-flex items-center gap-1 font-medium">
                  <ShieldCheck className="w-3 h-3 text-blue-600 dark:text-sky-400 shrink-0" />
                  <span>Spam Act 2003: &ldquo;Reply STOP to opt out&rdquo; auto-appended on SMS</span>
                </span>
                {phoneReady && (
                  <button
                    type="button"
                    onClick={handleSimulateStop}
                    className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-blue-200 dark:border-slate-700 text-[9.5px] font-bold text-blue-700 dark:text-sky-300 hover:bg-rose-50 hover:text-rose-700 transition"
                  >
                    Simulate STOP
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {timeline.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <div className="px-4 py-2.5 rounded-2xl bg-white/95 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 shadow-2xs max-w-xs">
              No messages yet. Pick Live, SMS, WhatsApp, or Email above — every reply stays synced in one timeline.
            </div>
          </div>
        ) : (
          timeline.map(renderMessageBubble)
        )}
        <div ref={endRef} />
      </div>

      {/* Inline 1-Click Call Outcome Bar (opens right above composer when Log Call clicked) */}
      {callDrawerOpen && (
        <form
          onSubmit={handleLogCall}
          className="px-3 py-2.5 bg-slate-100/95 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 space-y-2 shrink-0"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            {CALL_OUTCOMES.map((outcome) => (
              <button
                key={outcome}
                type="button"
                onClick={() => setCallOutcome(outcome)}
                className={`px-2 py-1 rounded-lg text-[10.5px] font-bold border transition ${
                  callOutcome === outcome
                    ? "bg-slate-900 dark:bg-blue-600 text-white border-transparent"
                    : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                }`}
              >
                {CALL_OUTCOME_LABELS[outcome]}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={callNote}
              onChange={(e) => setCallNote(e.target.value)}
              placeholder="Optional call summary (e.g. booked Saturday 11am)..."
              className="flex-1 min-w-0 px-2.5 py-1.5 text-[11px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
            />
            <button
              type="submit"
              disabled={loggingCall}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold disabled:opacity-50 shrink-0"
            >
              {loggingCall ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Check className="w-3 h-3" />
              )}
              <span>Save</span>
            </button>
          </div>
        </form>
      )}

      {/* Status / Error Feedback Strip */}
      {error && (
        <div className="px-3 py-1.5 bg-rose-50 dark:bg-rose-950/70 border-t border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-[11px] font-semibold shrink-0">
          {error}
        </div>
      )}
      {notice && !error && (
        <div className="px-3 py-1.5 bg-emerald-50 dark:bg-emerald-950/60 border-t border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold shrink-0">
          {notice}
        </div>
      )}

      {/* Bottom Omnichannel Composer */}
      <form
        onSubmit={handleSend}
        className="px-2.5 sm:px-3 py-2.5 bg-white dark:bg-slate-900 border-t border-slate-200/80 dark:border-slate-800 space-y-2 shrink-0"
      >
        {/* Quick Templates (left) + Log Call Button (right) */}
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex flex-wrap items-center gap-1">
            <Sparkles className="w-3 h-3 text-slate-400 shrink-0" />
            {templates.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  setDraft(tpl.body);
                  if (composerChannel === "email") {
                    setEmailSubject(tpl.subject);
                  }
                }}
                className="px-2 py-0.5 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-blue-400 hover:text-blue-600 text-[10px] font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap transition shrink-0"
              >
                {tpl.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setCallDrawerOpen((prev) => !prev)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[10.5px] font-bold transition shrink-0 ml-auto ${
              callDrawerOpen
                ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300"
                : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 text-slate-700 dark:text-slate-200"
            }`}
          >
            <PhoneCall className="w-3 h-3 text-emerald-600" />
            <span>Log Call</span>
            {channelCounts.call > 0 && (
              <span className="px-1 rounded bg-slate-100 dark:bg-slate-700 text-[9.5px] text-slate-600 dark:text-slate-300">
                {channelCounts.call}
              </span>
            )}
          </button>
        </div>

        {/* Meta Social Suite Plan-Locked Banner (Messenger / Instagram DMs) */}
        {isMetaDmLocked && (
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 text-[11px] font-semibold">
            <span className="inline-flex items-center gap-1.5 min-w-0">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                Meta Social Suite is locked on your plan. Upgrade to reply via{" "}
                {composerChannel === "instagram" ? "Instagram DM" : "Messenger"}.
              </span>
            </span>
            <a
              href="/admin/marketing/social"
              className="px-2 py-0.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-bold whitespace-nowrap shrink-0 transition"
            >
              Upgrade
            </a>
          </div>
        )}

        {/* Email Subject Line (Email mode only) */}
        {composerChannel === "email" && (
          <div className="flex items-center gap-2 px-2.5 py-1 rounded-xl border border-violet-200 dark:border-violet-800/80 bg-violet-50/40 dark:bg-violet-950/20">
            <span className="text-[10.5px] font-bold text-violet-700 dark:text-violet-300 shrink-0">
              Subject:
            </span>
            <input
              type="text"
              value={emailSubject}
              onChange={(e) => setEmailSubject(e.target.value)}
              placeholder="Email subject..."
              className="flex-1 min-w-0 bg-transparent text-[11.5px] font-medium text-slate-900 dark:text-slate-100 focus:outline-none"
            />
          </div>
        )}

        {/* Pending File Attachments Preview Tray */}
        <PendingAttachmentTray
          attachments={pendingAttachments}
          uploading={uploadingFile}
          onRemove={(idx) =>
            setPendingAttachments((prev) => prev.filter((_, i) => i !== idx))
          }
        />

        {/* Input & Dynamic Send Button */}
        <div className="flex items-end gap-2">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={CHAT_ATTACHMENT_ACCEPT_ATTR}
            onChange={(e) => void handleAdminFileSelected(e)}
            className="hidden"
          />
          <button
            type="button"
            disabled={
              uploadingFile ||
              isMetaDmLocked ||
              pendingAttachments.length >= MAX_ATTACHMENTS_PER_MESSAGE ||
              (composerChannel === "sms" && (!phoneReady || smsOptedOut)) ||
              (composerChannel === "whatsapp" && !phoneReady) ||
              (composerChannel === "email" && !emailReady)
            }
            onClick={() => fileInputRef.current?.click()}
            title="Attach photo, PDF, quote, or document (max 4 MB)"
            aria-label="Attach file"
            className="h-10 w-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0 disabled:opacity-45 transition"
          >
            {uploadingFile ? (
              <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
            ) : (
              <Paperclip className="w-4 h-4" />
            )}
          </button>

          <textarea
            rows={2}
            disabled={
              isMetaDmLocked ||
              (composerChannel === "sms" && (!phoneReady || smsOptedOut)) ||
              (composerChannel === "whatsapp" && !phoneReady) ||
              (composerChannel === "email" && !emailReady)
            }
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              composerChannel === "messenger"
                ? `Reply to ${lead.name} on Facebook Messenger... (Enter to send)`
                : composerChannel === "instagram"
                ? `Reply to ${lead.name} on Instagram Direct... (Enter to send)`
                : composerChannel === "web_chat"
                ? `Reply to ${lead.name} in Storefront Live Chat... (Enter to send)`
                : composerChannel === "sms"
                ? smsOptedOut
                  ? "SMS disabled (buyer replied STOP)"
                  : phoneReady
                  ? `Type SMS to ${lead.phone}... (Enter to send)`
                  : "No phone number available"
                : composerChannel === "whatsapp"
                ? phoneReady
                  ? whatsappCloudConnected
                    ? `Reply to ${lead.name} on WhatsApp (in-app)... (Enter to send)`
                    : `Compose WhatsApp message for ${lead.name}... (logs to CRM & opens wa.me)`
                  : "No phone number available"
                : emailReady
                ? `Write email to ${lead.email}...`
                : "No email address available"
            }
            className="flex-1 min-w-0 resize-none px-3 py-2 text-xs rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40 disabled:opacity-50"
          />

          <button
            type="submit"
            disabled={!canSendCurrent}
            title={
              composerChannel === "messenger"
                ? "Send Facebook Messenger Reply"
                : composerChannel === "instagram"
                ? "Send Instagram DM Reply"
                : composerChannel === "web_chat"
                ? "Send Live Chat Reply"
                : composerChannel === "whatsapp"
                ? "Log & Open WhatsApp"
                : composerChannel === "email"
                ? "Send Email"
                : "Send SMS"
            }
            aria-label={
              composerChannel === "messenger"
                ? "Send Facebook Messenger reply"
                : composerChannel === "instagram"
                ? "Send Instagram DM reply"
                : composerChannel === "web_chat"
                ? "Send live chat reply"
                : composerChannel === "whatsapp"
                ? "Log and open WhatsApp"
                : composerChannel === "email"
                ? "Send email"
                : "Send SMS"
            }
            className={`h-10 px-3 sm:px-3.5 rounded-2xl text-white text-[11px] font-bold inline-flex items-center justify-center gap-1.5 shadow-sm disabled:opacity-45 disabled:cursor-not-allowed transition shrink-0 ${
              composerChannel === "messenger"
                ? "bg-[#0084FF] hover:bg-[#0073e6]"
                : composerChannel === "instagram"
                ? "bg-gradient-to-br from-amber-500 via-pink-600 to-purple-600 hover:opacity-95"
                : composerChannel === "web_chat"
                ? "bg-gradient-to-br from-cyan-600 to-blue-600 hover:from-cyan-700 hover:to-blue-700"
                : composerChannel === "whatsapp"
                ? "bg-[#25D366] hover:bg-[#1ebe5d]"
                : composerChannel === "email"
                ? "bg-violet-600 hover:bg-violet-700"
                : "bg-gradient-to-br from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700"
            }`}
          >
            {sending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : composerChannel === "whatsapp" ? (
              <>
                <WhatsAppIcon className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Send</span>
                {!whatsappCloudConnected && <ExternalLink className="w-3 h-3 shrink-0" />}
              </>
            ) : (
              <>
                <Send className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">
                  {composerChannel === "messenger"
                    ? "FB"
                    : composerChannel === "instagram"
                    ? "IG"
                    : composerChannel === "web_chat"
                    ? "Send"
                    : composerChannel === "email"
                    ? "Email"
                    : "SMS"}
                </span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
