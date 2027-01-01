export interface SmsDispatchResult {
  success: boolean;
  mode: "live" | "sandbox";
  messageId?: string;
  error?: string;
}

/**
 * Shared Twilio AU REST SMS dispatcher.
 * Falls back to sandbox mode when Twilio credentials are not configured.
 */
export async function sendTransactionalSms(params: {
  toE164: string;
  body: string;
}): Promise<SmsDispatchResult> {
  const twilioSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const twilioToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  const twilioFrom = process.env.TWILIO_FROM_NUMBER?.trim();

  if (
    !twilioSid ||
    !twilioToken ||
    !twilioFrom ||
    twilioSid.includes("mock") ||
    twilioSid.includes("your_")
  ) {
    return {
      success: true,
      mode: "sandbox",
      messageId: `twilio-sandbox-${Date.now()}`,
    };
  }

  try {
    const form = new URLSearchParams({
      To: params.toE164,
      From: twilioFrom,
      Body: params.body,
    });

    const res = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${Buffer.from(`${twilioSid}:${twilioToken}`).toString("base64")}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: form.toString(),
      }
    );

    if (!res.ok) {
      return {
        success: false,
        mode: "live",
        error: `Twilio HTTP ${res.status}`,
      };
    }

    const data = (await res.json()) as { sid?: string };
    return {
      success: true,
      mode: "live",
      messageId: data.sid,
    };
  } catch (err: unknown) {
    return {
      success: false,
      mode: "live",
      error: err instanceof Error ? err.message : "Twilio dispatch failed",
    };
  }
}
