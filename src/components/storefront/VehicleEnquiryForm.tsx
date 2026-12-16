"use client";

import React, { useState } from "react";
import { CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import { submitGeneralEnquiryAction } from "@/lib/crm/actions";
import { TurnstileWidget } from "@/components/security/TurnstileWidget";

interface VehicleEnquiryFormProps {
  dealershipId?: string;
  vehicleId: string;
  vehicleTitle: string;
  stockNumber: string;
  onSubmitted?: () => void;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Reusable buyer enquiry form used both in the VDP sidebar/bottom and the 7-second popup.
 */
export function VehicleEnquiryForm({
  dealershipId,
  vehicleId,
  vehicleTitle,
  stockNumber,
  onSubmitted,
}: VehicleEnquiryFormProps) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setResult(null);
    setSubmitting(true);

    const hasValidDealership = Boolean(dealershipId && UUID_REGEX.test(dealershipId));

    if (!hasValidDealership) {
      // Demo / preview fallback when no tenant dealership is resolved
      setSubmitting(false);
      setResult({
        type: "ok",
        text: `Thank you ${name}! Your enquiry for ${vehicleTitle} (#${stockNumber}) has been received.`,
      });
      setName("");
      setEmail("");
      setPhone("");
      setMessage("");
      onSubmitted?.();
      return;
    }

    const res = await submitGeneralEnquiryAction({
      dealershipId,
      vehicleId: UUID_REGEX.test(vehicleId) ? vehicleId : undefined,
      name,
      email,
      phone,
      message:
        message.trim() || `Enquiry for ${vehicleTitle} (Stock #${stockNumber})`,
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
    onSubmitted?.();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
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
        rows={3}
        placeholder={`Hi, I'm interested in the ${vehicleTitle} (#${stockNumber}). Is it still available?`}
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 resize-none"
      />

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
        className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold py-2.5 rounded-xl text-sm transition flex items-center justify-center gap-2"
      >
        {submitting ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Sending...</span>
          </>
        ) : (
          <span>Submit Enquiry</span>
        )}
      </button>

      <div className="text-[10px] text-slate-400 text-center">
        Protected by Turnstile and Australian Privacy Principles.
      </div>
    </form>
  );
}
