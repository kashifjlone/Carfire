"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  Ban,
  Car,
  CheckCircle2,
  Filter,
  History,
  Loader2,
  Mail,
  MessageSquare,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import type { CrmContact } from "@/lib/crm/contacts";
import {
  MAX_BROADCAST_RECIPIENTS_PER_SEND,
  buildVehicleAnnouncementTemplate,
  filterBroadcastAudience,
  formatDriveAwayAud,
  getSmsSegmentStats,
  type AudienceFilter,
  type BroadcastChannel,
  type CampaignTemplateType,
  type CampaignVehicleSummary,
  type MarketingCampaignRecord,
  type MarketingOptOutRecord,
} from "@/lib/marketing/campaigns";
import {
  addManualOptOutAction,
  removeOptOutAction,
  sendMarketingBroadcastAction,
} from "@/lib/marketing/actions";

interface BroadcastCampaignHubProps {
  dealershipId: string;
  dealershipName: string;
  dealershipOrigin: string;
  channel: BroadcastChannel;
  canManage: boolean;
  contacts: CrmContact[];
  vehicles: CampaignVehicleSummary[];
  initialCampaigns: MarketingCampaignRecord[];
  initialOptOuts: MarketingOptOutRecord[];
  singleTabLabel: string;
  singleTabContent: React.ReactNode;
}

type HubTab = "compose" | "history" | "optouts" | "logs";

const STAGE_OPTIONS = [
  { value: "all", label: "All Stages" },
  { value: "new", label: "New Lead" },
  { value: "contacted", label: "Contacted" },
  { value: "test_drive_booked", label: "Test Drive Booked" },
  { value: "negotiating", label: "Negotiating" },
  { value: "won", label: "Won / Sold" },
  { value: "lost", label: "Lost" },
];

const QUICK_INTERESTS = ["SUV", "Ute", "Hybrid", "Sedan", "Hatch", "4x4", "Toyota", "Ford", "Mazda"];

export function BroadcastCampaignHub({
  dealershipId,
  dealershipName,
  dealershipOrigin,
  channel,
  canManage,
  contacts,
  vehicles,
  initialCampaigns,
  initialOptOuts,
  singleTabLabel,
  singleTabContent,
}: BroadcastCampaignHubProps) {
  const isEmail = channel === "email";
  const [activeTab, setActiveTab] = useState<HubTab>("compose");
  const [campaigns, setCampaigns] = useState<MarketingCampaignRecord[]>(initialCampaigns);
  const [optOuts, setOptOuts] = useState<MarketingOptOutRecord[]>(initialOptOuts);

  // Audience Filter State
  const [interestKeyword, setInterestKeyword] = useState("");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [stageFilter, setStageFilter] = useState("all");
  const [excludeWon, setExcludeWon] = useState(true);

  // Compose State
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>(vehicles[0]?.id || "");
  const [templateType, setTemplateType] = useState<CampaignTemplateType>("new_stock");

  const defaultTemplate = useMemo(
    () =>
      buildVehicleAnnouncementTemplate({
        channel,
        templateType: "new_stock",
        dealershipName,
        vehicle: vehicles[0] || null,
        dealershipOrigin,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const [campaignName, setCampaignName] = useState(defaultTemplate.name);
  const [subject, setSubject] = useState(defaultTemplate.subject || "");
  const [body, setBody] = useState(defaultTemplate.body);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Manual Opt-Out Form
  const [newOptOutValue, setNewOptOutValue] = useState("");
  const [newOptOutReason, setNewOptOutReason] = useState("");
  const [optOutBusy, setOptOutBusy] = useState(false);
  const [optOutMsg, setOptOutMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const sourceOptions = useMemo(() => {
    const set = new Set<string>();
    for (const c of contacts) {
      for (const s of c.sources) {
        if (s.trim()) set.add(s.trim());
      }
    }
    return ["all", ...Array.from(set).sort()];
  }, [contacts]);

  const filter: AudienceFilter = useMemo(
    () => ({
      interestKeyword,
      source: sourceFilter,
      stage: stageFilter,
      excludeWon,
    }),
    [interestKeyword, sourceFilter, stageFilter, excludeWon]
  );

  const audience = useMemo(
    () =>
      filterBroadcastAudience({
        contacts,
        channel,
        filter,
        optedOutRecipients: optOuts.map((o) => o.recipient),
      }),
    [contacts, channel, filter, optOuts]
  );

  const selectedVehicle = useMemo(
    () => vehicles.find((v) => v.id === selectedVehicleId) || null,
    [vehicles, selectedVehicleId]
  );

  const smsPreviewText = useMemo(() => {
    if (isEmail) return "";
    const trimmed = body.trim();
    const withSender = trimmed.toLowerCase().includes(dealershipName.trim().toLowerCase())
      ? trimmed
      : `${dealershipName}: ${trimmed}`;
    return /reply\s+stop/i.test(withSender)
      ? withSender
      : `${withSender}\n\nReply STOP to opt out.`;
  }, [isEmail, body, dealershipName]);

  const smsStats = useMemo(() => getSmsSegmentStats(smsPreviewText), [smsPreviewText]);

  const applyTemplate = (nextType: CampaignTemplateType, nextVehicleId?: string) => {
    const vid = nextVehicleId !== undefined ? nextVehicleId : selectedVehicleId;
    const v = vehicles.find((item) => item.id === vid) || null;
    const tpl = buildVehicleAnnouncementTemplate({
      channel,
      templateType: nextType,
      dealershipName,
      vehicle: v,
      dealershipOrigin,
    });
    setTemplateType(nextType);
    if (nextVehicleId !== undefined) setSelectedVehicleId(nextVehicleId);
    setCampaignName(tpl.name);
    if (isEmail) setSubject(tpl.subject || "");
    setBody(tpl.body);
    setConfirmOpen(false);
  };

  const handleBroadcastSend = async () => {
    setFeedback(null);
    setSending(true);
    const res = await sendMarketingBroadcastAction({
      dealershipId,
      channel,
      name: campaignName,
      subject: isEmail ? subject : undefined,
      body,
      vehicleId: selectedVehicleId || null,
      audienceFilter: filter,
      confirmSend: true,
    });
    setSending(false);
    setConfirmOpen(false);

    if (!res.success || !res.campaign) {
      setFeedback({ type: "err", text: res.error || "Broadcast dispatch failed." });
      return;
    }

    setCampaigns((prev) => [res.campaign!, ...prev]);
    const modeNote =
      res.mode === "live"
        ? `Dispatched live via ${isEmail ? "Brevo" : "Twilio"}!`
        : `Logged in sandbox mode (configure ${isEmail ? "BREVO_API_KEY" : "TWILIO_*"} for live delivery).`;
    setFeedback({
      type: "ok",
      text: `Campaign sent to ${res.campaign.sentCount} contact(s) (${res.campaign.skippedOptOut} opted-out skipped, ${res.campaign.failedCount} failed). ${modeNote}`,
    });
  };

  const handleAddOptOut = async (e: React.FormEvent) => {
    e.preventDefault();
    setOptOutMsg(null);
    setOptOutBusy(true);
    const res = await addManualOptOutAction({
      dealershipId,
      channel,
      recipient: newOptOutValue,
      reason: newOptOutReason || undefined,
    });
    setOptOutBusy(false);

    if (!res.success || !res.optOut) {
      setOptOutMsg({ type: "err", text: res.error || "Could not suppress contact." });
      return;
    }

    setOptOuts((prev) => {
      if (prev.some((o) => o.recipient === res.optOut!.recipient)) return prev;
      return [res.optOut!, ...prev];
    });
    setNewOptOutValue("");
    setNewOptOutReason("");
    setOptOutMsg({ type: "ok", text: `Added ${res.optOut.recipient} to Spam Act suppression list.` });
  };

  const handleRemoveOptOut = async (recipient: string) => {
    setOptOutMsg(null);
    setOptOutBusy(true);
    const res = await removeOptOutAction({
      dealershipId,
      channel,
      recipient,
    });
    setOptOutBusy(false);
    if (!res.success) {
      setOptOutMsg({ type: "err", text: res.error || "Failed to remove opt-out." });
      return;
    }
    setOptOuts((prev) => prev.filter((o) => o.recipient !== recipient));
    setOptOutMsg({ type: "ok", text: `Removed ${recipient} from suppression list.` });
  };

  const overLimit = audience.eligible.length > MAX_BROADCAST_RECIPIENTS_PER_SEND;

  return (
    <div className="space-y-5">
      {/* Spam Act Compliance Banner */}
      <div className="p-4 rounded-2xl bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-indigo-900 dark:text-indigo-200 font-medium">
        <div className="flex items-center gap-3">
          <ShieldCheck className="w-5 h-5 text-indigo-600 shrink-0" />
          <span>
            {isEmail
              ? "Australian Spam Act 2003 Compliant: Every broadcast email automatically includes sender identification, a signed one-click Unsubscribe link, and RFC 8058 headers."
              : "Australian Spam Act 2003 Compliant: Every broadcast SMS automatically includes your dealership name, appends 'Reply STOP to opt out.', and skips opted-out AU mobiles."}
          </span>
        </div>
        <span className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/80 dark:bg-slate-900/60 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800">
          <Ban className="w-3 h-3" />
          {optOuts.length} suppressed
        </span>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        {[
          { id: "compose" as HubTab, label: "Broadcast Campaign", icon: Send },
          {
            id: "history" as HubTab,
            label: `Campaign History (${campaigns.length})`,
            icon: History,
          },
          {
            id: "optouts" as HubTab,
            label: `Opt-Outs (${optOuts.length})`,
            icon: Ban,
          },
          { id: "logs" as HubTab, label: singleTabLabel, icon: isEmail ? Mail : MessageSquare },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                active
                  ? "bg-blue-600 text-white shadow-sm"
                  : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB: COMPOSE BROADCAST */}
      {activeTab === "compose" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Audience Targeting */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2 text-sm font-black">
                  <Filter className="w-4 h-4 text-blue-600" />
                  <span>1. Target Saved Contacts</span>
                </div>
                <span className="text-[11px] font-semibold text-slate-500">
                  {contacts.length} total CRM contacts
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5">
                  Vehicle Interest Keyword (e.g. SUV, Ute, RAV4)
                </label>
                <input
                  type="text"
                  value={interestKeyword}
                  onChange={(e) => {
                    setInterestKeyword(e.target.value);
                    setConfirmOpen(false);
                  }}
                  placeholder="All vehicle interests (or type SUV, Hybrid, Ranger...)"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {QUICK_INTERESTS.map((kw) => {
                    const selected = interestKeyword.toLowerCase() === kw.toLowerCase();
                    return (
                      <button
                        key={kw}
                        type="button"
                        onClick={() => {
                          setInterestKeyword(selected ? "" : kw);
                          setConfirmOpen(false);
                        }}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border transition ${
                          selected
                            ? "bg-blue-600 text-white border-blue-600"
                            : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-blue-400"
                        }`}
                      >
                        {kw}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Lead Stage</label>
                  <select
                    value={stageFilter}
                    onChange={(e) => {
                      setStageFilter(e.target.value);
                      setConfirmOpen(false);
                    }}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    {STAGE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Lead Source</label>
                  <select
                    value={sourceFilter}
                    onChange={(e) => {
                      setSourceFilter(e.target.value);
                      setConfirmOpen(false);
                    }}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    {sourceOptions.map((src) => (
                      <option key={src} value={src}>
                        {src === "all" ? "All Sources" : src}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={excludeWon}
                  onChange={(e) => {
                    setExcludeWon(e.target.checked);
                    setConfirmOpen(false);
                  }}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span>Exclude customers who already purchased (Won stage)</span>
              </label>

              {/* Audience Preview Stats */}
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 p-2.5 text-center">
                  <div className="text-lg font-black text-emerald-700 dark:text-emerald-400">
                    {audience.eligible.length}
                  </div>
                  <div className="text-[10px] font-bold uppercase text-emerald-800/80 dark:text-emerald-300/80">
                    Eligible
                  </div>
                </div>
                <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 p-2.5 text-center">
                  <div className="text-lg font-black text-amber-700 dark:text-amber-400">
                    {audience.skippedOptOut.length}
                  </div>
                  <div className="text-[10px] font-bold uppercase text-amber-800/80 dark:text-amber-300/80">
                    Opted Out
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-2.5 text-center">
                  <div className="text-lg font-black text-slate-600 dark:text-slate-300">
                    {audience.missingContactCount}
                  </div>
                  <div className="text-[10px] font-bold uppercase text-slate-500">
                    {isEmail ? "No Email" : "No AU Mob"}
                  </div>
                </div>
              </div>

              {overLimit && (
                <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 text-[11px] text-rose-700 dark:text-rose-300 font-semibold">
                  Narrow your filter to {MAX_BROADCAST_RECIPIENTS_PER_SEND} or fewer eligible contacts per broadcast.
                </div>
              )}

              {/* Sample Recipient Preview */}
              {audience.eligible.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500">
                    <Users className="w-3.5 h-3.5" />
                    <span>Sample Recipients ({Math.min(5, audience.eligible.length)} of {audience.eligible.length})</span>
                  </div>
                  <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
                    {audience.eligible.slice(0, 5).map((r) => (
                      <div key={r.address} className="px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
                        <div className="min-w-0">
                          <div className="font-bold truncate">{r.name}</div>
                          <div className="text-slate-500 font-mono truncate">{r.address}</div>
                        </div>
                        {r.matchedInterest && (
                          <span className="shrink-0 max-w-[130px] truncate px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] text-slate-600 dark:text-slate-300">
                            {r.matchedInterest}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right: Message Composer & Compliance Preview */}
          <div className="lg:col-span-7 space-y-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2 text-sm font-black">
                  <Sparkles className="w-4 h-4 text-blue-600" />
                  <span>2. Compose {isEmail ? "Email" : "SMS"} Broadcast</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: "new_stock", label: "New Stock" },
                      { id: "price_drop", label: "Price Drop" },
                      { id: "weekend_sale", label: "Weekend Sale" },
                    ] as Array<{ id: CampaignTemplateType; label: string }>
                  ).map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => applyTemplate(tpl.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                        templateType === tpl.id
                          ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white"
                          : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                      }`}
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Vehicle Picker for ACL s 48 Drive-Away Autofill */}
              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold mb-1">
                  <Car className="w-3.5 h-3.5 text-slate-400" />
                  <span>Feature Vehicle (uses ACL s 48 Drive-Away price)</span>
                </label>
                <select
                  value={selectedVehicleId}
                  onChange={(e) => applyTemplate(templateType, e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="">— General dealership announcement (no specific vehicle) —</option>
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.year} {v.make} {v.model}
                      {v.variant ? ` ${v.variant}` : ""} (#{v.stockNumber}) — {formatDriveAwayAud(v.totalPriceCents)}
                    </option>
                  ))}
                </select>
                {selectedVehicle && (
                  <div className="mt-1.5 text-[11px] text-slate-500">
                    Headline price locked to{" "}
                    <span className="font-bold text-slate-800 dark:text-slate-200">
                      {formatDriveAwayAud(selectedVehicle.totalPriceCents)}
                    </span>{" "}
                    (no EGC displayed more prominently).
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Campaign Name (Internal) *</label>
                <input
                  type="text"
                  value={campaignName}
                  onChange={(e) => setCampaignName(e.target.value)}
                  placeholder="e.g. New Stock — 2024 RAV4 Hybrid"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>

              {isEmail && (
                <div>
                  <label className="block text-xs font-semibold mb-1">Email Subject *</label>
                  <input
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold">
                    Message Body * {isEmail && <span className="font-normal text-slate-400">(use {"{{name}}"} for first name)</span>}
                  </label>
                  {!isEmail && (
                    <span
                      className={`text-[10px] font-bold ${
                        body.length > 480 ? "text-rose-600" : "text-slate-500"
                      }`}
                    >
                      {smsStats.length} chars incl. footer • {smsStats.segments} SMS segment{smsStats.segments === 1 ? "" : "s"}
                    </span>
                  )}
                </div>
                <textarea
                  rows={isEmail ? 7 : 4}
                  value={body}
                  maxLength={isEmail ? 4000 : 480}
                  onChange={(e) => setBody(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-sans"
                />
              </div>

              {/* Mandatory Compliance Footer Preview */}
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-dashed border-slate-300 dark:border-slate-700 space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Auto-Appended Spam Act 2003 Compliance Preview
                </div>
                {isEmail ? (
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                    Sent by <strong>{dealershipName}</strong> • Unsubscribe instantly link (RFC 8058 One-Click) appended to every email footer.
                  </p>
                ) : (
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 whitespace-pre-wrap font-mono">
                    {smsPreviewText}
                  </p>
                )}
              </div>

              {feedback && (
                <div
                  className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                    feedback.type === "err"
                      ? "bg-rose-50 dark:bg-rose-950/30 border-rose-200 text-rose-700 dark:text-rose-300"
                      : "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 text-emerald-700 dark:text-emerald-300"
                  }`}
                >
                  {feedback.type === "err" ? (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span>{feedback.text}</span>
                </div>
              )}

              {!canManage ? (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 text-xs text-amber-800 dark:text-amber-200 font-medium">
                  Only dealership Owners, Admins, and Managers can send bulk broadcast campaigns.
                </div>
              ) : confirmOpen ? (
                <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 space-y-3">
                  <div className="text-xs font-bold text-blue-950 dark:text-blue-100">
                    Confirm {isEmail ? "Email" : "SMS"} Broadcast to {audience.eligible.length} saved contact(s)?
                  </div>
                  <div className="text-[11px] text-blue-800 dark:text-blue-200">
                    {audience.skippedOptOut.length} opted-out contact(s) will be automatically skipped for Spam Act 2003 compliance.
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={sending}
                      onClick={handleBroadcastSend}
                      className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-2 disabled:opacity-60"
                    >
                      {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                      <span>{sending ? "Sending..." : "Yes, Send Broadcast Now"}</span>
                    </button>
                    <button
                      type="button"
                      disabled={sending}
                      onClick={() => setConfirmOpen(false)}
                      className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-white dark:hover:bg-slate-800"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={
                    audience.eligible.length === 0 ||
                    overLimit ||
                    !campaignName.trim() ||
                    !body.trim() ||
                    (isEmail && subject.trim().length < 3)
                  }
                  onClick={() => setConfirmOpen(true)}
                  className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  <span>
                    Review &amp; Send to {audience.eligible.length} Contact{audience.eligible.length === 1 ? "" : "s"}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB: CAMPAIGN HISTORY */}
      {activeTab === "history" && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 text-sm font-black">
            Past {isEmail ? "Email" : "SMS"} Broadcast Campaigns ({campaigns.length})
          </div>
          {campaigns.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              No broadcast campaigns sent yet. Create your first &ldquo;New Stock Just Arrived&rdquo; campaign from the first tab!
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {campaigns.map((c) => (
                <div key={c.id} className="p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900 dark:text-white">{c.name}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          c.mode === "live"
                            ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        {c.mode}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-blue-500/10 text-blue-600 dark:text-blue-400">
                        {c.status}
                      </span>
                    </div>
                    {c.subject && (
                      <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Subject: {c.subject}
                      </div>
                    )}
                    <p className="text-xs text-slate-500 line-clamp-2 whitespace-pre-wrap">{c.body}</p>
                    <div className="text-[11px] text-slate-400">
                      Sent {new Date(c.sentAt || c.createdAt).toLocaleString("en-AU")}
                      {c.audienceFilter?.interestKeyword
                        ? ` • Filter: "${c.audienceFilter.interestKeyword}"`
                        : " • All Contacts"}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0 text-center">
                    <div className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900">
                      <div className="text-sm font-black text-emerald-700 dark:text-emerald-400">{c.sentCount}</div>
                      <div className="text-[10px] font-bold text-emerald-700/80 uppercase">Sent</div>
                    </div>
                    <div className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900">
                      <div className="text-sm font-black text-amber-700 dark:text-amber-400">{c.skippedOptOut}</div>
                      <div className="text-[10px] font-bold text-amber-700/80 uppercase">Skipped</div>
                    </div>
                    <div className="px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900">
                      <div className="text-sm font-black text-rose-700 dark:text-rose-400">{c.failedCount}</div>
                      <div className="text-[10px] font-bold text-rose-700/80 uppercase">Failed</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: OPT-OUTS / SUPPRESSION LIST */}
      {activeTab === "optouts" && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <form
            onSubmit={handleAddOptOut}
            className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-3 self-start"
          >
            <div className="flex items-center gap-2 text-sm font-black border-b border-slate-100 dark:border-slate-800 pb-3">
              <Plus className="w-4 h-4 text-rose-600" />
              <span>Add Manual Suppression</span>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">
                {isEmail ? "Email Address *" : "AU Mobile Number *"}
              </label>
              <input
                type={isEmail ? "email" : "text"}
                required
                disabled={!canManage || optOutBusy}
                value={newOptOutValue}
                onChange={(e) => setNewOptOutValue(e.target.value)}
                placeholder={isEmail ? "buyer@example.com.au" : "0412 345 678"}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 disabled:opacity-60"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Reason (Optional)</label>
              <input
                type="text"
                disabled={!canManage || optOutBusy}
                value={newOptOutReason}
                onChange={(e) => setNewOptOutReason(e.target.value)}
                placeholder="e.g. Requested opt-out over phone"
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 disabled:opacity-60"
              />
            </div>
            {optOutMsg && (
              <div
                className={`p-2.5 rounded-xl border text-xs ${
                  optOutMsg.type === "err"
                    ? "bg-rose-50 dark:bg-rose-950/30 border-rose-200 text-rose-700 dark:text-rose-300"
                    : "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 text-emerald-700 dark:text-emerald-300"
                }`}
              >
                {optOutMsg.text}
              </div>
            )}
            <button
              type="submit"
              disabled={!canManage || optOutBusy}
              className="w-full py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Ban className="w-3.5 h-3.5" />
              <span>Suppress Recipient</span>
            </button>
          </form>

          <div className="lg:col-span-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 text-sm font-black">
              Suppressed {isEmail ? "Emails" : "AU Mobiles"} ({optOuts.length})
            </div>
            {optOuts.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No {isEmail ? "email" : "SMS"} opt-outs recorded yet. Unsubscribe link clicks and STOP replies appear here automatically.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {optOuts.map((o) => (
                  <div key={o.id} className="p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-bold truncate">{o.recipient}</span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-500/10 text-amber-700 dark:text-amber-300">
                          {o.source.replace("_", " ")}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {o.reason || "Opted out"} • {new Date(o.createdAt).toLocaleString("en-AU")}
                      </div>
                    </div>
                    {canManage && (
                      <button
                        type="button"
                        disabled={optOutBusy}
                        onClick={() => handleRemoveOptOut(o.recipient)}
                        title="Remove from suppression list"
                        className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: SINGLE SEND / EXISTING LOGS */}
      {activeTab === "logs" && <div>{singleTabContent}</div>}
    </div>
  );
}
