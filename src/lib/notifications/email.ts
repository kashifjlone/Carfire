export interface EmailDispatchResult {
  success: boolean;
  mode: "live" | "sandbox";
  messageId?: string;
  error?: string;
}

/**
 * Shared Brevo v3 transactional email dispatcher.
 * Falls back to sandbox mode when BREVO_API_KEY is not configured.
 */
export async function sendTransactionalEmail(params: {
  toEmail: string;
  toName: string;
  subject: string;
  textContent: string;
  htmlContent?: string;
  headers?: Record<string, string>;
  senderName?: string;
  replyTo?: { email: string; name?: string };
  attachments?: Array<{ url: string; name: string }>;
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
    const payload: Record<string, unknown> = {
      sender: {
        name: params.senderName?.trim() || "Carfire Australia",
        email: process.env.BREVO_SENDER_EMAIL || "leads@carfire.com.au",
      },
      to: [{ email: params.toEmail, name: params.toName }],
      subject: params.subject,
      textContent: params.textContent,
    };

    if (params.htmlContent) {
      payload.htmlContent = params.htmlContent;
    }

    if (params.headers && Object.keys(params.headers).length > 0) {
      payload.headers = params.headers;
    }

    if (params.replyTo?.email) {
      payload.replyTo = {
        email: params.replyTo.email,
        ...(params.replyTo.name ? { name: params.replyTo.name } : {}),
      };
    }

    if (params.attachments && params.attachments.length > 0) {
      payload.attachment = params.attachments.map((att) => ({
        url: att.url,
        name: att.name,
      }));
    }

    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": brevoKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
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

/**
 * Dispatches transactional lead notification emails via Brevo v3 API.
 */
export async function sendLeadNotificationEmail(params: {
  toEmail: string;
  dealerName: string;
  buyerName: string;
  vehicleTitle: string;
  message: string;
}): Promise<EmailDispatchResult> {
  return sendTransactionalEmail({
    toEmail: params.toEmail,
    toName: params.dealerName,
    subject: `New Buyer Enquiry: ${params.vehicleTitle} (${params.buyerName})`,
    textContent: `Buyer: ${params.buyerName}\nVehicle: ${params.vehicleTitle}\n\n${params.message}`,
  });
}
