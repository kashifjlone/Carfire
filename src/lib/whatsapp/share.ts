import { formatAud } from "@/lib/utils";

export function normalizeAustralianWhatsAppPhone(rawPhone?: string | null): string {
  if (!rawPhone) return "";
  const digits = rawPhone.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("0") && digits.length >= 9) {
    return `61${digits.slice(1)}`;
  }
  if (digits.startsWith("61")) {
    return digits;
  }
  return digits;
}

export function buildWhatsAppShareUrl(params: {
  phone?: string | null;
  message: string;
}): string {
  const cleanPhone = normalizeAustralianWhatsAppPhone(params.phone);
  const encoded = encodeURIComponent(params.message);
  return cleanPhone
    ? `https://wa.me/${cleanPhone}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}

export function buildInvoiceWhatsAppMessage(params: {
  buyerName: string;
  invoiceNumber: string;
  vehicleTitle: string;
  salePriceCents: number;
  netPayableCents: number;
  dealershipName: string;
  trackingUrl?: string;
  bankBsb?: string;
  bankAccountNumber?: string;
  payId?: string;
}): string {
  const lines = [
    `Hi ${params.buyerName},`,
    `Thank you for your purchase with *${params.dealershipName}*!`,
    ``,
    `*Tax Invoice:* ${params.invoiceNumber}`,
    `*Vehicle:* ${params.vehicleTitle}`,
    `*Drive-Away Total:* ${formatAud(params.salePriceCents)}`,
  ];

  if (params.netPayableCents !== params.salePriceCents) {
    lines.push(`*Net Balance (after trade-in):* ${formatAud(params.netPayableCents)}`);
  }

  if (params.bankBsb && params.bankAccountNumber) {
    lines.push(``, `*EFT Bank Details:* BSB ${params.bankBsb} | Acc ${params.bankAccountNumber}`);
  }
  if (params.payId) {
    lines.push(`*PayID:* ${params.payId}`);
  }

  if (params.trackingUrl) {
    lines.push(``, `Track your deal & delivery status here:`, params.trackingUrl);
  }

  return lines.join("\n");
}

export function buildVehicleQuoteWhatsAppMessage(params: {
  vehicleTitle: string;
  stockNumber: string;
  totalPriceCents: number;
  dealershipName: string;
  vdpUrl?: string;
}): string {
  const lines = [
    `*${params.vehicleTitle}* (Stock #${params.stockNumber})`,
    `Drive-Away Price: *${formatAud(params.totalPriceCents)}* (incl. GST & statutory on-roads)`,
    `Offered by ${params.dealershipName}`,
  ];
  if (params.vdpUrl) {
    lines.push(``, `View photos & verified PPSR report:`, params.vdpUrl);
  }
  return lines.join("\n");
}
