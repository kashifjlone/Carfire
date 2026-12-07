import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { requireTenantRole } from "@/lib/auth/rbac";
import { BUCKET_NAME, buildVehicleMediaKey, s3Client } from "@/lib/storage/s3";

const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_BYTES = 15 * 1024 * 1024;

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const dealershipId = String(formData.get("dealershipId") || "").trim();
    const draftVehicleKey = String(formData.get("draftVehicleKey") || `draft-${Date.now()}`).trim();

    if (!(file instanceof File)) {
      return NextResponse.json({ success: false, error: "No image file provided." }, { status: 400 });
    }
    if (!dealershipId) {
      return NextResponse.json({ success: false, error: "Missing dealershipId." }, { status: 400 });
    }

    const rbac = await requireTenantRole(["owner", "admin", "manager", "sales"], dealershipId);
    if (!rbac.authorized) {
      return NextResponse.json({ success: false, error: rbac.error || "Forbidden" }, { status: 403 });
    }

    if (!ALLOWED_TYPES.has(file.type)) {
      return NextResponse.json(
        { success: false, error: "Only JPEG, PNG, or WebP vehicle photos are permitted." },
        { status: 400 }
      );
    }
    if (file.size <= 0 || file.size > MAX_BYTES) {
      return NextResponse.json({ success: false, error: "Vehicle photo must be under 15MB." }, { status: 400 });
    }

    const ext = file.type === "image/png" ? "png" : file.type === "image/jpeg" ? "jpg" : "webp";
    const fileUuid = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const key = buildVehicleMediaKey({
      dealershipId,
      vehicleId: draftVehicleKey,
      fileUuid,
      extension: ext,
    });

    const hasR2 =
      Boolean(process.env.R2_ACCESS_KEY_ID) &&
      !String(process.env.R2_ACCESS_KEY_ID).includes("mock") &&
      Boolean(process.env.R2_ACCOUNT_ID);

    if (!hasR2) {
      return NextResponse.json(
        { success: false, error: "Cloudflare R2 storage credentials are not configured." },
        { status: 500 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    await s3Client.send(
      new PutObjectCommand({
        Bucket: BUCKET_NAME,
        Key: key,
        Body: buffer,
        ContentType: file.type,
      })
    );

    const publicDomain = (
      process.env.R2_PUBLIC_DOMAIN ||
      process.env.NEXT_PUBLIC_R2_PUBLIC_URL ||
      "https://pub-63a8a4aa02e140bd903f7f2775c72a3f.r2.dev"
    ).replace(/\/+$/, "");

    return NextResponse.json({
      success: true,
      key,
      publicUrl: `${publicDomain}/${key}`,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to upload photo to R2.";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
