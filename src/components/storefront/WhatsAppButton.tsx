"use client";

import React from "react";
import { WhatsAppIcon } from "@/components/icons/WhatsAppIcon";
import { formatAud } from "@/lib/utils";
import { buildWhatsAppShareUrl } from "@/lib/whatsapp/share";
import { trackWhatsAppClick } from "@/lib/analytics/tracking";

interface WhatsAppButtonProps {
  whatsappNumber?: string | null;
  vehicleTitle: string;
  stockNumber: string;
  totalPriceCents: number;
  label?: string;
  className?: string;
}

export function WhatsAppButton({
  whatsappNumber,
  vehicleTitle,
  stockNumber,
  totalPriceCents,
  label = "Chat on WhatsApp",
  className = "",
}: WhatsAppButtonProps) {
  if (!whatsappNumber) return null;

  const message = `Hi! I'm interested in the ${vehicleTitle} (Stock #${stockNumber}) advertised for ${formatAud(
    totalPriceCents
  )}. Is this vehicle still available for inspection?`;

  const whatsappUrl = buildWhatsAppShareUrl({
    phone: whatsappNumber,
    message,
  });

  return (
    <a
      href={whatsappUrl}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => trackWhatsAppClick(`vdp_${stockNumber}`)}
      className={`inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-3 px-4 rounded-xl transition shadow-sm whitespace-nowrap ${className}`}
    >
      <WhatsAppIcon className="w-4 h-4 shrink-0" />
      <span>{label}</span>
    </a>
  );
}
