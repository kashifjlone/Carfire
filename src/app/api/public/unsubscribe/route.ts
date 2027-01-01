import { NextRequest, NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { escapeHtml, verifyUnsubscribeToken } from "@/lib/marketing/campaigns";
import { recordMarketingOptOut } from "@/lib/marketing/store";

export const dynamic = "force-dynamic";

function renderPage(title: string, message: string, ok: boolean): NextResponse {
  const accent = ok ? "#059669" : "#dc2626";
  const badge = ok ? "Unsubscribed" : "Invalid Link";
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:24px;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
  <main style="max-width:460px;width:100%;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:28px;text-align:center;box-shadow:0 10px 25px rgba(15,23,42,0.06);">
    <div style="display:inline-block;padding:4px 12px;border-radius:999px;background:${accent}1a;color:${accent};font-size:12px;font-weight:700;margin-bottom:12px;">
      ${escapeHtml(badge)}
    </div>
    <h1 style="margin:0 0 10px;font-size:20px;font-weight:800;">${escapeHtml(title)}</h1>
    <p style="margin:0;font-size:14px;line-height:1.6;color:#475569;">${escapeHtml(message)}</p>
    <p style="margin:18px 0 0;font-size:11px;color:#94a3b8;">Australian Spam Act 2003 Compliant Opt-Out</p>
  </main>
</body>
</html>`;

  return new NextResponse(html, {
    status: ok ? 200 : 400,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

async function resolveDealershipName(dealershipId: string): Promise<string> {
  const admin = createServiceRoleClient();
  if (!admin || process.env.NODE_ENV === "test") return "this dealership";
  try {
    const { data } = await admin
      .from("dealerships")
      .select("name")
      .eq("id", dealershipId)
      .maybeSingle();
    return data?.name ? String(data.name) : "this dealership";
  } catch {
    return "this dealership";
  }
}

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("t");
  const payload = verifyUnsubscribeToken(token);
  if (!payload) {
    return renderPage(
      "Unsubscribe link expired or invalid",
      "We could not verify this unsubscribe request. Please reply STOP or contact the dealership directly to be removed from marketing updates.",
      false
    );
  }

  await recordMarketingOptOut({
    dealershipId: payload.dealershipId,
    channel: payload.channel,
    recipient: payload.recipient,
    source: "link",
    reason: "One-click email unsubscribe link",
  });

  const dealerName = await resolveDealershipName(payload.dealershipId);
  return renderPage(
    "You have been unsubscribed",
    `You will no longer receive marketing ${payload.channel === "email" ? "emails" : "SMS messages"} from ${dealerName}.`,
    true
  );
}

/**
 * RFC 8058 One-Click Unsubscribe POST handler for Gmail / Yahoo / Apple Mail.
 */
export async function POST(req: NextRequest) {
  let token = req.nextUrl.searchParams.get("t");
  if (!token) {
    try {
      const text = await req.text();
      const params = new URLSearchParams(text);
      token = params.get("t");
    } catch {
      // Ignore malformed body
    }
  }

  const payload = verifyUnsubscribeToken(token);
  if (!payload) {
    return NextResponse.json({ unsubscribed: false, error: "Invalid token" }, { status: 400 });
  }

  await recordMarketingOptOut({
    dealershipId: payload.dealershipId,
    channel: payload.channel,
    recipient: payload.recipient,
    source: "link",
    reason: "RFC 8058 one-click unsubscribe",
  });

  return NextResponse.json({ unsubscribed: true }, { status: 200 });
}
