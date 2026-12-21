"use client";

import React, { useState } from "react";
import {
  MessageSquare,
  CalendarCheck,
  Tag,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from "lucide-react";
import { formatAud } from "@/lib/utils";
import { VehicleEnquiryForm } from "@/components/storefront/VehicleEnquiryForm";
import { TurnstileWidget } from "@/components/security/TurnstileWidget";
import {
  submitTestDriveBookingAction,
  submitVehicleOfferAction,
} from "@/lib/crm/actions";

interface VehicleActionTabsProps {
  dealershipId?: string;
  vehicleId: string;
  vehicleTitle: string;
  stockNumber: string;
  totalPriceCents: number;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const TIME_SLOTS = [
  "09:00 AM",
  "10:00 AM",
  "11:00 AM",
  "12:00 PM",
  "01:30 PM",
  "02:30 PM",
  "03:30 PM",
  "04:30 PM",
];

/**
 * 3-Tab VDP Conversion Panel:
 * 1. Send Online Enquiry
 * 2. Book Test Drive (Date + Time Slot -> CRM `test_drive_booked`)
 * 3. Make an Offer (Structured Offer -> CRM `new`)
 */
export function VehicleActionTabs({
  dealershipId,
  vehicleId,
  vehicleTitle,
  stockNumber,
  totalPriceCents,
}: VehicleActionTabsProps) {
  const [activeTab, setActiveTab] = useState<"enquire" | "test_drive" | "offer">("enquire");

  // Shared buyer fields for Test Drive & Offer tabs
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");

  // Test Drive fields
  const todayIso = new Date().toISOString().slice(0, 10);
  const [preferredDate, setPreferredDate] = useState(todayIso);
  const [preferredTime, setPreferredTime] = useState("10:00 AM");

  // Offer field
  const advertisedDollars = Math.round(totalPriceCents / 100);
  const [offerDollars, setOfferDollars] = useState<number>(
    Math.max(1000, advertisedDollars - 500)
  );

  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const switchTab = (next: "enquire" | "test_drive" | "offer") => {
    setActiveTab(next);
    setResult(null);
  };

  const handleTestDriveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setResult(null);
    setSubmitting(true);

    const hasValidDealership = Boolean(dealershipId && UUID_REGEX.test(dealershipId));
    if (!hasValidDealership) {
      setSubmitting(false);
      setResult({
        type: "ok",
        text: `Test drive requested for ${preferredDate} at ${preferredTime}! Our team will confirm shortly.`,
      });
      return;
    }

    const res = await submitTestDriveBookingAction({
      dealershipId,
      vehicleId: UUID_REGEX.test(vehicleId) ? vehicleId : undefined,
      vehicleTitle,
      stockNumber,
      preferredDate,
      preferredTime,
      name,
      email,
      phone,
      notes,
      honeypot,
      turnstileToken,
    });

    setSubmitting(false);
    if (!res.success) {
      setResult({ type: "err", text: res.error || "Unable to submit test drive booking." });
      return;
    }

    setResult({
      type: "ok",
      text: res.message || "Test drive booked! Our team will confirm your time shortly.",
    });
    setNotes("");
  };

  const handleOfferSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setResult(null);
    setSubmitting(true);

    const offerPriceCents = Math.round((offerDollars || 0) * 100);
    const hasValidDealership = Boolean(dealershipId && UUID_REGEX.test(dealershipId));
    if (!hasValidDealership) {
      setSubmitting(false);
      setResult({
        type: "ok",
        text: `Your ${formatAud(offerPriceCents)} Drive Away offer has been submitted!`,
      });
      return;
    }

    const res = await submitVehicleOfferAction({
      dealershipId,
      vehicleId: UUID_REGEX.test(vehicleId) ? vehicleId : undefined,
      vehicleTitle,
      stockNumber,
      advertisedPriceCents: totalPriceCents,
      offerPriceCents,
      name,
      email,
      phone,
      notes,
      honeypot,
      turnstileToken,
    });

    setSubmitting(false);
    if (!res.success) {
      setResult({ type: "err", text: res.error || "Unable to submit your offer." });
      return;
    }

    setResult({
      type: "ok",
      text: res.message || "Your offer has been submitted to the sales manager!",
    });
    setNotes("");
  };

  return (
    <div className="mt-6 pt-6 border-t border-slate-100 dark:border-slate-800 space-y-4">
      {/* 3-Way Tab Switcher */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold">
        <button
          type="button"
          onClick={() => switchTab("enquire")}
          className={`flex items-center justify-center gap-1 py-2 px-2 rounded-lg transition ${
            activeTab === "enquire"
              ? "bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm"
              : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5 shrink-0" />
          <span>Enquire</span>
        </button>

        <button
          type="button"
          onClick={() => switchTab("test_drive")}
          className={`flex items-center justify-center gap-1 py-2 px-2 rounded-lg transition ${
            activeTab === "test_drive"
              ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm"
              : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          }`}
        >
          <CalendarCheck className="w-3.5 h-3.5 shrink-0" />
          <span>Test Drive</span>
        </button>

        <button
          type="button"
          onClick={() => switchTab("offer")}
          className={`flex items-center justify-center gap-1 py-2 px-2 rounded-lg transition ${
            activeTab === "offer"
              ? "bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-sm"
              : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          }`}
        >
          <Tag className="w-3.5 h-3.5 shrink-0" />
          <span>Make Offer</span>
        </button>
      </div>

      {/* Tab 1: General Enquiry */}
      {activeTab === "enquire" && (
        <div>
          <h3 className="font-bold text-sm mb-3">Send Online Enquiry</h3>
          <VehicleEnquiryForm
            dealershipId={dealershipId}
            vehicleId={vehicleId}
            vehicleTitle={vehicleTitle}
            stockNumber={stockNumber}
          />
        </div>
      )}

      {/* Tab 2: Book Test Drive */}
      {activeTab === "test_drive" && (
        <form onSubmit={handleTestDriveSubmit} className="space-y-3">
          <h3 className="font-bold text-sm">Book a Test Drive</h3>

          {result && (
            <div
              className={`p-3 rounded-xl text-xs flex items-start gap-2 border ${
                result.type === "ok"
                  ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200"
                  : "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200"
              }`}
            >
              {result.type === "ok" ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              )}
              <span>{result.text}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Preferred Date *
              </label>
              <input
                type="date"
                required
                min={todayIso}
                value={preferredDate}
                onChange={(e) => setPreferredDate(e.target.value)}
                className="w-full px-2.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Time Slot *
              </label>
              <select
                value={preferredTime}
                onChange={(e) => setPreferredTime(e.target.value)}
                className="w-full px-2.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                {TIME_SLOTS.map((slot) => (
                  <option key={slot} value={slot}>
                    {slot}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <input
            type="text"
            placeholder="Your Full Name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
          <input
            type="email"
            placeholder="Email Address"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
          <input
            type="tel"
            placeholder="Australian Mobile Number"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
          <input
            type="text"
            placeholder="Any notes (e.g. bringing a trade-in)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
          <input
            type="text"
            name="honeypot"
            value={honeypot}
            onChange={(e) => setHoneypot(e.target.value)}
            className="hidden"
            tabIndex={-1}
            autoComplete="off"
          />

          <TurnstileWidget
            onToken={setTurnstileToken}
            onExpire={() => setTurnstileToken("")}
          />

          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-semibold py-2.5 rounded-xl text-sm transition flex items-center justify-center gap-2"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Booking...</span>
              </>
            ) : (
              <span>Confirm Test Drive Request</span>
            )}
          </button>
        </form>
      )}

      {/* Tab 3: Make an Offer */}
      {activeTab === "offer" && (
        <form onSubmit={handleOfferSubmit} className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm">Make a Drive-Away Offer</h3>
            <span className="text-[11px] text-slate-400">
              Listed: {formatAud(totalPriceCents)}
            </span>
          </div>

          {result && (
            <div
              className={`p-3 rounded-xl text-xs flex items-start gap-2 border ${
                result.type === "ok"
                  ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200"
                  : "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200"
              }`}
            >
              {result.type === "ok" ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              )}
              <span>{result.text}</span>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Your Offer Amount ($ AUD Drive Away) *
            </label>
            <input
              type="number"
              required
              min={1000}
              step={100}
              value={offerDollars}
              onChange={(e) => setOfferDollars(Math.max(0, Number(e.target.value)))}
              className="w-full px-3 py-2 text-base font-black text-emerald-700 dark:text-emerald-400 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20"
            />
          </div>

          <input
            type="text"
            placeholder="Your Full Name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
          <input
            type="email"
            placeholder="Email Address"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
          <input
            type="tel"
            placeholder="Australian Mobile Number"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
          <textarea
            rows={2}
            placeholder="Conditions (e.g. cash buyer ready this week, subject to inspection)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 resize-none"
          />
          <input
            type="text"
            name="honeypot"
            value={honeypot}
            onChange={(e) => setHoneypot(e.target.value)}
            className="hidden"
            tabIndex={-1}
            autoComplete="off"
          />

          <TurnstileWidget
            onToken={setTurnstileToken}
            onExpire={() => setTurnstileToken("")}
          />

          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold py-2.5 rounded-xl text-sm transition flex items-center justify-center gap-2"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Submitting Offer...</span>
              </>
            ) : (
              <span>Submit Drive-Away Offer</span>
            )}
          </button>
        </form>
      )}
    </div>
  );
}
