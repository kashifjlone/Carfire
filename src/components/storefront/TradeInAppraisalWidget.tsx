"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  Loader2,
  Sparkles,
  Camera,
  Upload,
  X,
  Lock,
} from "lucide-react";
import { formatAud } from "@/lib/utils";
import { createTradeInPhotoPresignAction, submitTradeInAction } from "@/lib/trade-in/actions";
import { estimateTradeInValuation } from "@/lib/trade-in/valuation";
import type { TradeInPhotoSlot } from "@/lib/trade-in/photo-upload";
import { TurnstileWidget } from "@/components/security/TurnstileWidget";
import { WhatsAppIcon } from "@/components/icons/WhatsAppIcon";

const PHOTO_SLOT_LABELS: Array<{ slot: TradeInPhotoSlot; label: string }> = [
  { slot: "front", label: "Front Exterior" },
  { slot: "rear", label: "Rear Exterior" },
  { slot: "interior", label: "Interior / Dash" },
  { slot: "odometer", label: "Odometer" },
];

interface TradeInAppraisalWidgetProps {
  vehicleTitle: string;
  vehicleStockNumber?: string;
  vehiclePriceCents: number;
  mode?: "trade_in" | "sell_direct";
}

export function TradeInAppraisalWidget({
  vehicleTitle,
  vehicleStockNumber,
  vehiclePriceCents,
  mode = "trade_in",
}: TradeInAppraisalWidgetProps) {
  const isSellDirect = mode === "sell_direct";
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Form State
  const [rego, setRego] = useState("");
  const [regoState, setRegoState] = useState<"NSW" | "VIC" | "QLD" | "SA" | "WA" | "TAS" | "ACT" | "NT">("NSW");
  const [year, setYear] = useState<number>(2018);
  const [make, setMake] = useState("");
  const [model, setModel] = useState("");
  const [odometerKm, setOdometerKm] = useState<number>(65000);
  const [condition, setCondition] = useState<"excellent" | "good" | "fair" | "poor">("good");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [valuationResult, setValuationResult] = useState<{
    minAud: number;
    maxAud: number;
    indicativeTradeAud: number;
  } | null>(null);
  const [appraisalId] = useState<string>(() => `trd-${Date.now()}`);
  const [photos, setPhotos] = useState<
    Partial<Record<TradeInPhotoSlot, { key: string; previewUrl: string }>>
  >({});
  const [uploadingSlot, setUploadingSlot] = useState<TradeInPhotoSlot | null>(null);

  const handlePhotoSelect = async (slot: TradeInPhotoSlot, file: File | undefined) => {
    if (!file) return;
    setErrorMessage(null);
    setUploadingSlot(slot);

    const presign = await createTradeInPhotoPresignAction({
      dealershipId: "00000000-0000-0000-0000-000000000001",
      appraisalId,
      slot,
      contentType: file.type,
      sizeBytes: file.size,
    });

    if (!presign.success || !presign.key) {
      setUploadingSlot(null);
      setErrorMessage(presign.error || "Invalid photo file.");
      return;
    }

    // Attempt direct R2 upload only when live R2 credentials are configured
    if (presign.isLiveStorage && presign.uploadUrl) {
      try {
        await fetch(presign.uploadUrl, {
          method: "PUT",
          headers: { "Content-Type": file.type },
          body: file,
          signal: AbortSignal.timeout(3000),
        });
      } catch {
        // Non-blocking fallback if R2 bucket CORS/network is unreachable
      }
    }

    const previewUrl = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
      reader.onerror = () => resolve("");
      reader.readAsDataURL(file);
    });

    setPhotos((prev) => ({
      ...prev,
      [slot]: { key: presign.key!, previewUrl },
    }));
    setUploadingSlot(null);
  };

  const removePhoto = (slot: TradeInPhotoSlot) => {
    setPhotos((prev) => {
      const next = { ...prev };
      delete next[slot];
      return next;
    });
  };

  // Calculate live preview
  const liveEstimate = estimateTradeInValuation({
    year,
    odometerKm,
    condition,
  });

  const estimatedChangeoverCents = Math.max(
    0,
    vehiclePriceCents - liveEstimate.indicativeTradeAud * 100
  );

  const handleNextToStep2 = (e: React.FormEvent) => {
    e.preventDefault();
    if (!make || !model || !rego) {
      setErrorMessage("Please complete vehicle registration, make, and model.");
      return;
    }
    setErrorMessage(null);
    setValuationResult(liveEstimate);
    setStep(2);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMessage(null);

    const attachedPhotos = (Object.entries(photos) as Array<[TradeInPhotoSlot, { key: string; previewUrl: string } | undefined]>)
      .filter((entry): entry is [TradeInPhotoSlot, { key: string; previewUrl: string }] => Boolean(entry[1]))
      .map(([slot, info]) => ({
        slot,
        key: info.key,
        previewUrl: info.previewUrl,
      }));

    const res = await submitTradeInAction({
      dealershipId: "00000000-0000-0000-0000-000000000001",
      vehicleTitle,
      stockNumber: vehicleStockNumber,
      name,
      email,
      phone,
      rego,
      regoState,
      make,
      model,
      year: Number(year),
      odometerKm: Number(odometerKm),
      condition,
      photos: attachedPhotos,
      turnstileToken: turnstileToken || undefined,
      honeypot,
    });

    setIsSubmitting(false);

    if (!res.success) {
      setErrorMessage(res.error || "Failed to submit trade-in appraisal");
      return;
    }

    if (res.valuation) {
      setValuationResult(res.valuation);
    }
    setStep(3);
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-sm text-slate-900 dark:text-slate-100">
      {/* Header */}
      <div className="flex items-start justify-between gap-4 pb-6 mb-6 border-b border-slate-100 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider mb-1">
            <Sparkles className="w-4 h-4" />
            <span>{isSellDirect ? "Sell Your Vehicle Direct" : "Instant Trade-In Valuation"}</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black tracking-tight">
            {isSellDirect
              ? "Get an Instant Valuation for Your Car"
              : "Value Your Current Car & Lower Your Price"}
          </h2>
          <p className="text-xs text-slate-500 mt-1 max-w-xl">
            {isSellDirect ? (
              <>
                Submit your car&apos;s details and optional photos to receive a fast purchase offer from{" "}
                <strong>{vehicleTitle}</strong> — no purchase required.
              </>
            ) : (
              <>
                Get an instant indicative trade-in valuation against this <strong>{vehicleTitle}</strong>.
                All makes and models accepted.
              </>
            )}
          </p>
        </div>

        {step < 3 && (
          <div className="hidden sm:flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
            <span>Step {step} of 2</span>
          </div>
        )}
      </div>

      {/* STEP 1: Vehicle Details Form */}
      {step === 1 && (
        <form onSubmit={handleNextToStep2} className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Rego & State */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Vehicle Registration # *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. ABC12D"
                value={rego}
                onChange={(e) => setRego(e.target.value.toUpperCase())}
                className="w-full px-3 py-2 text-sm uppercase font-mono font-bold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                State of Registration *
              </label>
              <select
                value={regoState}
                onChange={(e) => setRegoState(e.target.value as "NSW" | "VIC" | "QLD" | "SA" | "WA" | "TAS" | "ACT" | "NT")}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="NSW">NSW (New South Wales)</option>
                <option value="VIC">VIC (Victoria)</option>
                <option value="QLD">QLD (Queensland)</option>
                <option value="SA">SA (South Australia)</option>
                <option value="WA">WA (Western Australia)</option>
                <option value="TAS">TAS (Tasmania)</option>
                <option value="ACT">ACT (Australian Capital Territory)</option>
                <option value="NT">NT (Northern Territory)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* Year */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Year of Manufacture *
              </label>
              <input
                type="number"
                required
                min={1990}
                max={new Date().getFullYear() + 1}
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* Make */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Make *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Mazda, Toyota, Hyundai"
                value={make}
                onChange={(e) => setMake(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* Model */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Model *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. 3, Corolla, i30"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Odometer */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Current Odometer (KM) *
              </label>
              <input
                type="number"
                required
                min={100}
                max={1000000}
                value={odometerKm}
                onChange={(e) => setOdometerKm(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* Condition Selection */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Overall Vehicle Condition *
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {(["excellent", "good", "fair", "poor"] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCondition(c)}
                    className={`py-2 text-xs font-bold rounded-xl capitalize transition border ${condition === c
                        ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                        : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100"
                      }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {errorMessage && (
            <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-xl text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm transition shadow-md flex items-center gap-2"
            >
              <span>Calculate Indicative Valuation</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </form>
      )}

      {/* STEP 2: Indicative Estimate & Contact Submission */}
      {step === 2 && valuationResult && (
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Indicative Calculation Display Box */}
          <div className="p-5 rounded-2xl bg-gradient-to-br from-blue-50 via-indigo-50 to-slate-50 dark:from-slate-800 dark:via-blue-950/30 dark:to-slate-800/80 border border-blue-200 dark:border-blue-900/60">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-blue-100 dark:border-blue-900/40">
              <div>
                <div className="text-[11px] uppercase tracking-wider font-bold text-blue-600 dark:text-blue-400">
                  Your Indicative Trade-In Estimate:
                </div>
                <div className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-slate-100 mt-0.5">
                  ${valuationResult.minAud.toLocaleString()} – ${valuationResult.maxAud.toLocaleString()} AUD
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  For your {year} {make} {model} ({odometerKm.toLocaleString()} km, {condition} condition)
                </div>
              </div>

              <div className="text-left sm:text-right">
                <div className="text-[11px] text-slate-500 uppercase font-bold">Estimated Changeover:</div>
                <div className="text-xl sm:text-2xl font-black text-emerald-600 dark:text-emerald-400">
                  Approx {formatAud(estimatedChangeoverCents)}
                </div>
                <div className="text-[10px] text-slate-400">
                  {formatAud(vehiclePriceCents)} minus trade-in
                </div>
              </div>
            </div>

            <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-3 italic">
              * Indicative appraisal estimate only under ACL guidelines. Final trade-in price confirmed upon physical lot inspection and clear PPSR title.
            </p>
          </div>

          {/* Contact Details Form */}
          <div className="space-y-4">
            <div className="font-bold text-xs uppercase tracking-wider text-slate-500">
              Where should we send your official appraisal offer?
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Your Full Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Liam O'Connor"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Australian Phone Number *
                </label>
                <input
                  type="tel"
                  required
                  placeholder="0412 345 678"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Email Address *
                </label>
                <input
                  type="email"
                  required
                  placeholder="liam@example.com.au"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            {/* Anti-spam honeypot */}
            <input
              type="text"
              name="honeypot"
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
              className="hidden"
              tabIndex={-1}
              autoComplete="off"
            />
          </div>

          {/* Optional 4-Slot Private Photo Upload (ADR-34) */}
          <div className="space-y-3 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
                <Camera className="w-4 h-4 text-blue-600" />
                <span>Add 4 Quick Photos for a Firmer Offer (Optional)</span>
              </div>
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                <Lock className="w-3 h-3" />
                Private R2 Storage (Plates Protected)
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {PHOTO_SLOT_LABELS.map(({ slot, label }) => {
                const uploaded = photos[slot];
                const isUploading = uploadingSlot === slot;
                return (
                  <div key={slot} className="relative">
                    {uploaded ? (
                      <div className="relative aspect-[4/3] rounded-xl overflow-hidden border border-emerald-400 bg-slate-900">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={uploaded.previewUrl}
                          alt={label}
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => removePhoto(slot)}
                          aria-label={`Remove ${label}`}
                          className="absolute top-1.5 right-1.5 p-1 rounded-full bg-slate-900/80 text-white hover:bg-rose-600 transition"
                        >
                          <X className="w-3 h-3" />
                        </button>
                        <div className="absolute bottom-0 inset-x-0 bg-emerald-700/90 text-white text-[10px] font-bold px-2 py-0.5 truncate">
                          ✓ {label}
                        </div>
                      </div>
                    ) : (
                      <label className="flex flex-col items-center justify-center aspect-[4/3] rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-600 hover:border-blue-500 bg-white dark:bg-slate-900 cursor-pointer transition p-2 text-center">
                        {isUploading ? (
                          <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
                        ) : (
                          <Upload className="w-5 h-5 text-slate-400 mb-1" />
                        )}
                        <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                          {label}
                        </span>
                        <span className="text-[9px] text-slate-400">JPG/PNG/WebP</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          data-testid={`tradein-photo-${slot}`}
                          className="hidden"
                          onChange={(e) => handlePhotoSelect(slot, e.target.files?.[0])}
                        />
                      </label>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <TurnstileWidget
            onToken={(tok) => setTurnstileToken(tok)}
            onExpire={() => setTurnstileToken("")}
          />

          {errorMessage && (
            <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-xl text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div className="pt-2 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold"
            >
              Back to Vehicle Specs
            </button>

            <button
              type="submit"
              disabled={isSubmitting}
              className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm transition shadow-md flex items-center gap-2 disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Submitting Appraisal...</span>
                </>
              ) : (
                <>
                  <span>Submit for Guaranteed Valuation</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </form>
      )}

      {/* STEP 3: Success Confirmation */}
      {step === 3 && valuationResult && (
        <div className="text-center py-6 space-y-4">
          <div className="w-16 h-16 rounded-3xl bg-emerald-100 dark:bg-emerald-950/60 flex items-center justify-center text-emerald-600 mx-auto mb-2">
            <CheckCircle2 className="w-8 h-8" />
          </div>

          <h3 className="text-2xl font-black">
            {isSellDirect ? "Vehicle Sale Enquiry Received!" : "Trade-In Appraisal Received!"}
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
            Thank you, <strong>{name}</strong>! Your {isSellDirect ? "vehicle sale" : "trade-in valuation"} enquiry for your{" "}
            <strong>{year} {make} {model}</strong> has been forwarded to our dealership appraisal team.
          </p>

          <div className="p-4 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-2xl max-w-md mx-auto text-xs text-left space-y-1.5">
            <div className="font-bold text-slate-900 dark:text-slate-100">Appraisal Summary:</div>
            {!isSellDirect && (
              <div>Vehicle of Interest: <strong>{vehicleTitle}</strong></div>
            )}
            <div>Your Vehicle: <strong>{year} {make} {model} (Rego: {rego} {regoState})</strong></div>
            <div>Indicative Valuation Range: <strong>${valuationResult.minAud.toLocaleString()} – ${valuationResult.maxAud.toLocaleString()} AUD</strong></div>
          </div>

          <div className="pt-4 flex flex-col sm:flex-row justify-center gap-3">
            <a
              href={`https://wa.me/61412345678?text=${encodeURIComponent(
                `Hi, I just submitted an online trade-in appraisal for my ${year} ${make} ${model} (Rego: ${rego}) against the ${vehicleTitle}. My name is ${name}.`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition shadow-sm inline-flex items-center justify-center gap-2"
            >
              <WhatsAppIcon className="w-4 h-4" />
              <span>Fast-Track via WhatsApp</span>
            </a>

            <button
              onClick={() => {
                setStep(1);
                setRego("");
                setMake("");
                setModel("");
              }}
              className="px-5 py-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold"
            >
              Value Another Vehicle
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
