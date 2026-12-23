"use client";

import React, { useState } from "react";
import { X, PhoneCall, HelpCircle } from "lucide-react";
import { WhatsAppIcon } from "@/components/icons/WhatsAppIcon";
import { buildWhatsAppShareUrl } from "@/lib/whatsapp/share";
import { trackWhatsAppClick } from "@/lib/analytics/tracking";

export function FloatingContactWidget() {
  const [open, setOpen] = useState(false);

  const supportPhone = process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP || "0400000000";
  const whatsappHref = buildWhatsAppShareUrl({
    phone: supportPhone,
    message: "Hi Carfire Support, I would like assistance with my dealership account.",
  });

  return (
    <div className="fixed bottom-4 left-4 z-40 print:hidden">
      {open && (
        <div className="mb-2 w-64 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-2xl space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-900 dark:text-slate-100">
              Need Help or a Quick Quote?
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close support widget"
              className="text-slate-400 hover:text-slate-600"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => trackWhatsAppClick("floating_widget")}
            className="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center justify-center gap-2 transition"
          >
            <WhatsAppIcon className="w-4 h-4" />
            <span>Chat on WhatsApp</span>
          </a>
          <a
            href="/get-quote"
            className="w-full py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold flex items-center justify-center gap-2 transition text-slate-700 dark:text-slate-200"
          >
            <PhoneCall className="w-3.5 h-3.5 text-blue-600" />
            <span>Request Dealer Callback</span>
          </a>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Open support widget"
        className="w-11 h-11 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg flex items-center justify-center transition"
      >
        <HelpCircle className="w-5 h-5" />
      </button>
    </div>
  );
}
