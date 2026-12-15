"use client";

import React, { useState } from "react";
import { Send, CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import { submitGeneralEnquiryAction } from "@/lib/crm/actions";
import { TurnstileWidget } from "@/components/security/TurnstileWidget";

export function ContactFormClient({
  dealershipId,
  dealershipName,
  primaryColor = "#2563eb",
}: {
  dealershipId: string;
  dealershipName: string;
  primaryColor?: string;
}) {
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

    const res = await submitGeneralEnquiryAction({
      dealershipId,
      name,
      email,
      phone,
      message,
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

    setName("");
    setEmail("");
    setPhone("");
    setMessage("");
    setResult({
      type: "ok",
      text: `Thank you! Your message has been sent to the ${dealershipName} team.`,
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-sm space-y-4"
    >
      <div>
        <h2 className="text-xl font-black tracking-tight">Send Us a Message</h2>
        <p className="text-xs text-slate-500 mt-1">
          Questions about a vehicle, test drive, or trade-in? Our team will reply shortly.
        </p>
      </div>

      {/* Honeypot */}
      <input
        type="text"
        name="website"
        value={honeypot}
        onChange={(e) => setHoneypot(e.target.value)}
        tabIndex={-1}
        autoComplete="off"
        className="hidden"
        aria-hidden="true"
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold mb-1">Full Name *</label>
          <input
            type="text"
            required
            minLength={2}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Alex Taylor"
            className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1">Australian Phone *</label>
          <input
            type="tel"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="0412 345 678"
            className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold mb-1">Email Address *</label>
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com.au"
          className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
        />
      </div>

      <div>
        <label className="block text-xs font-semibold mb-1">Message</label>
        <textarea
          rows={4}
          maxLength={1000}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Tell us which vehicle or yard you'd like to enquire about..."
          className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
        />
      </div>

      <TurnstileWidget
        onToken={(tok) => setTurnstileToken(tok)}
        onExpire={() => setTurnstileToken("")}
      />

      {result && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
            result.type === "err"
              ? "bg-rose-50 dark:bg-rose-950/40 border-rose-200 text-rose-700 dark:text-rose-300"
              : "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 text-emerald-700 dark:text-emerald-300"
          }`}
        >
          {result.type === "err" ? (
            <AlertCircle className="w-4 h-4 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          )}
          <span>{result.text}</span>
        </div>
      )}

      <button
        type="submit"
        disabled={submitting}
        style={{ backgroundColor: primaryColor }}
        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-white text-sm font-bold shadow-sm hover:opacity-95 transition disabled:opacity-60"
      >
        {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
        <span>Send Enquiry</span>
      </button>
    </form>
  );
}
