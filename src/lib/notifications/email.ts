export interface EmailDispatchResult {
  success: boolean;
  mode: "live" | "sandbox";
  messageId?: string;
  error?: string;
}

/**
 * Dispatches transactional lead notification emails via Brevo v3 API.
 * Falls back to sandbox mode when BREVO_API_KEY is not configured.
 */
export async function sendLeadNotificationEmail(params: {
  toEmail: string;
  dealerName: string;
  buyerName: string;
  vehicleTitle: string;
  message: string;
}): Promise<EmailDispatchResult> {
  const brevoKey = process.env.BREVO_API_KEY;
  if (!brevoKey || brevoKey.includes("mock") || brevoKey.includes("your_")) {
    return {
      success: true,
      mode: "sandbox",
      messageId: `brevo-sandbox-${Date.now()}`,
    };
  }

  try {
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": brevoKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        sender: {
          name: "Carfire Australia",
          email: process.env.BREVO_SENDER_EMAIL || "leads@carfire.com.au",
        },
        to: [{ email: params.toEmail, name: params.dealerName }],
        subject: `New Buyer Enquiry: ${params.vehicleTitle} (${params.buyerName})`,
        textContent: `Buyer: ${params.buyerName}\nVehicle: ${params.vehicleTitle}\n\n${params.message}`,
      }),
    });

    if (!res.ok) {
      return { success: false, mode: "live", error: `Brevo HTTP ${res.status}` };
    }

    const data = (await res.json()) as { messageId?: string };
    return { success: true, mode: "live", messageId: data.messageId };
  } catch (err: unknown) {
    return {
      success: false,
      mode: "live",
      error: err instanceof Error ? err.message : "Brevo dispatch failed",
    };
  }
}
