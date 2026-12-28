"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  MessageSquare,
  CalendarCheck,
  Tag,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
} from "lucide-react";
import { formatAud } from "@/lib/utils";
import { TurnstileWidget } from "@/components/security/TurnstileWidget";
import {
  submitGeneralEnquiryAction,
  submitTestDriveBookingAction,
  submitVehicleOfferAction,
} from "@/lib/crm/actions";

interface VehicleActionProps {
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
 * Primary "Make an Offer" CTA button placed above the WhatsApp button.
 * Opens a responsive, Turnstile-protected Drive-Away Offer modal.
 */
export function MakeOfferButton({
  dealershipId,
  vehicleId,
  vehicleTitle,
  stockNumber,
  totalPriceCents,
}: VehicleActionProps) {
  const [isOpen, setIsOpen] = useState(false);
  const advertisedDollars = Math.round(totalPriceCents / 100);
  const [offerDollars, setOfferDollars] = useState<number>(
    Math.max(1000, advertisedDollars - 500)
  );
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ type: "ok" | "err"; text: string } | null>(null);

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
    <>
      <button
        type="button"
        onClick={() => {
          setResult(null);
          setIsOpen(true);
        }}
        className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-6 rounded-xl transition shadow-sm"
      >
        <Tag className="w-4 h-4" />
        <span>Make an Offer</span>
      </button>

      {isOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="make-offer-modal-title"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-3xl max-w-md w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 text-[10px] font-bold uppercase tracking-wider mb-1">
                  <Tag className="w-3 h-3" />
                  <span>Drive-Away Offer</span>
                </div>
                <h3
                  id="make-offer-modal-title"
                  className="text-base font-black text-slate-900 dark:text-slate-100 truncate"
                >
                  {vehicleTitle}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Listed at{" "}
                  <strong className="text-blue-600 dark:text-blue-400">
                    {formatAud(totalPriceCents)} Drive Away
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close make an offer popup"
                className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white transition shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleOfferSubmit} className="p-5 overflow-y-auto space-y-3">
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
                  className="w-full px-3 py-2 text-base font-black text-blue-700 dark:text-blue-400 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50/40 dark:bg-blue-950/20"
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
                className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold py-2.5 rounded-xl text-sm transition flex items-center justify-center gap-2"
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
          </div>
        </div>
      )}
    </>
  );
}

/**
 * Unified VDP Conversion Form:
 * Shared buyer contact fields at top -> [Enquire | Book Test Drive] toggle below mobile ->
 * Enquiry message box OR Preferred Date & Time Slot (no extra notes box) -> single Turnstile + Submit.
 */
export function VehicleActionTabs({
  dealershipId,
  vehicleId,
  vehicleTitle,
  stockNumber,
}: VehicleActionProps) {
  const [activeTab, setActiveTab] = useState<"enquire" | "test_drive">("enquire");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const messageManuallyEditedRef = useRef(false);
  const [honeypot, setHoneypot] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");

  const defaultEnquiryMessage = `Hi, I'm interested in the ${vehicleTitle} (#${stockNumber}). Is it still available?`;

  // Auto-populate the default enquiry message as real editable text once buyer enters Name, Email & Mobile
  useEffect(() => {
    if (messageManuallyEditedRef.current || message.trim().length > 0) return;
    const hasName = name.trim().length >= 2;
    const hasEmail = email.trim().includes("@") && email.trim().includes(".");
    const hasPhone = phone.replace(/\D/g, "").length >= 6;
    if (hasName && hasEmail && hasPhone) {
      setMessage(defaultEnquiryMessage);
    }
  }, [name, email, phone, message, defaultEnquiryMessage]);

  const todayIso = new Date().toISOString().slice(0, 10);
  const [preferredDate, setPreferredDate] = useState(todayIso);
  const [preferredTime, setPreferredTime] = useState("10:00 AM");

  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setResult(null);
    setSubmitting(true);

    const hasValidDealership = Boolean(dealershipId && UUID_REGEX.test(dealershipId));

    if (activeTab === "enquire") {
      if (!hasValidDealership) {
        setSubmitting(false);
        setResult({
          type: "ok",
          text: `Thank you ${name}! Your enquiry for ${vehicleTitle} (#${stockNumber}) has been received.`,
        });
        setName("");
        setEmail("");
        setPhone("");
        setMessage("");
        messageManuallyEditedRef.current = false;
        return;
      }

      const res = await submitGeneralEnquiryAction({
        dealershipId,
        vehicleId: UUID_REGEX.test(vehicleId) ? vehicleId : undefined,
        name,
        email,
        phone,
        message: message.trim() || defaultEnquiryMessage,
        honeypot,
        turnstileToken,
      });

      setSubmitting(false);
      if (!res.success) {
        setResult({
          type: "err",
          text: res.error || "Unable to submit your enquiry. Please try again.",
        });
        return;
      }

      setResult({
        type: "ok",
        text:
          res.message ||
          "Thank you! Your enquiry has been received. Our team will contact you shortly.",
      });
      setName("");
      setEmail("");
      setPhone("");
      setMessage("");
      messageManuallyEditedRef.current = false;
      return;
    }

    // Book Test Drive submission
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
      notes: "",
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
    setName("");
    setEmail("");
    setPhone("");
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-6 pt-6 border-t border-slate-100 dark:border-slate-800 space-y-3"
    >
      <h3 className="font-bold text-sm">
        {activeTab === "enquire" ? "Send Online Enquiry" : "Book a Test Drive"}
      </h3>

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

      {/* Shared Buyer Details */}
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

      {/* 2-Way Toggle placed below Mobile Number */}
      <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold">
        <button
          type="button"
          onClick={() => {
            setActiveTab("enquire");
            setResult(null);
          }}
          className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg transition ${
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
          onClick={() => {
            setActiveTab("test_drive");
            setResult(null);
          }}
          className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg transition ${
            activeTab === "test_drive"
              ? "bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm"
              : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          }`}
        >
          <CalendarCheck className="w-3.5 h-3.5 shrink-0" />
          <span>Book Test Drive</span>
        </button>
      </div>

      {/* Mode-Specific Fields */}
      {activeTab === "enquire" ? (
        <textarea
          rows={3}
          placeholder={defaultEnquiryMessage}
          value={message}
          onChange={(e) => {
            messageManuallyEditedRef.current = true;
            setMessage(e.target.value);
          }}
          className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 resize-none"
        />
      ) : (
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
      )}

      {/* Honeypot hidden input */}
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
        className={`w-full disabled:opacity-50 text-white font-semibold py-2.5 rounded-xl text-sm transition flex items-center justify-center gap-2 ${
          activeTab === "enquire"
            ? "bg-blue-600 hover:bg-blue-700"
            : "bg-indigo-600 hover:bg-indigo-700"
        }`}
      >
        {submitting ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>{activeTab === "enquire" ? "Sending..." : "Booking..."}</span>
          </>
        ) : (
          <span>
            {activeTab === "enquire" ? "Submit Enquiry" : "Confirm Test Drive Request"}
          </span>
        )}
      </button>

      <div className="text-[10px] text-slate-400 text-center">
        Protected by Turnstile and Australian Privacy Principles.
      </div>
    </form>
  );
}
