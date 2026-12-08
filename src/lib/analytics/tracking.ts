declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
    fbq?: (...args: unknown[]) => void;
  }
}

export function trackLeadEvent(params: {
  source: string;
  vehicleId?: string;
  valueAud?: number;
}) {
  if (typeof window === "undefined") return;

  if (typeof window.gtag === "function") {
    window.gtag("event", "generate_lead", {
      event_category: "conversion",
      event_label: params.source,
      currency: "AUD",
      value: params.valueAud ?? 0,
      vehicle_id: params.vehicleId,
    });
  }

  if (typeof window.fbq === "function") {
    window.fbq("track", "Lead", {
      content_name: params.source,
      currency: "AUD",
      value: params.valueAud ?? 0,
    });
  }
}

export function trackWhatsAppClick(placement: string) {
  if (typeof window === "undefined") return;

  if (typeof window.gtag === "function") {
    window.gtag("event", "whatsapp_click", {
      event_category: "engagement",
      event_label: placement,
    });
  }

  if (typeof window.fbq === "function") {
    window.fbq("track", "Contact", {
      content_name: `WhatsApp: ${placement}`,
    });
  }
}

export function trackQuoteRequest(source: string) {
  trackLeadEvent({ source });
}
