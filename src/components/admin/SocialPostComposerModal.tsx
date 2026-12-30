"use client";

import React, { useEffect, useState } from "react";
import {
  X,
  Send,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Image as ImageIcon,
  Sparkles,
  Check,
} from "lucide-react";
import type { Vehicle } from "@/lib/types/inventory";
import { formatAud } from "@/lib/utils";
import {
  buildDealershipVehicleUrl,
  buildVehicleSocialCaption,
  MAX_SOCIAL_CAROUSEL_IMAGES,
  resolvePublicMediaUrl,
  type SocialPlatform,
  type SocialPostType,
} from "@/lib/social/caption-builder";
import type {
  PlatformPublishOutcome,
  SocialConnectionSummary,
} from "@/lib/social/service";
import {
  loadVehicleSocialPhotosAction,
  publishVehicleSocialPostAction,
} from "@/lib/social/actions";

interface SocialPostComposerModalProps {
  vehicle: Vehicle | null;
  connection: SocialConnectionSummary | null;
  dealershipName: string;
  primaryDomain?: string | null;
  dealershipSlug?: string | null;
  onClose: () => void;
  onPublished?: () => void;
}

const POST_TEMPLATES: Array<{ id: SocialPostType; label: string; emoji: string }> = [
  { id: "new_arrival", label: "Just Arrived", emoji: "🚗" },
  { id: "price_drop", label: "Price Reduced", emoji: "🔥" },
  { id: "just_sold", label: "Just Sold!", emoji: "✅" },
];

export function SocialPostComposerModal({
  vehicle,
  connection,
  dealershipName,
  primaryDomain,
  dealershipSlug,
  onClose,
  onPublished,
}: SocialPostComposerModalProps) {
  const [postType, setPostType] = useState<SocialPostType>("new_arrival");
  const [caption, setCaption] = useState("");
  const [selectedPlatforms, setSelectedPlatforms] = useState<SocialPlatform[]>(["facebook"]);
  const [allPhotos, setAllPhotos] = useState<string[]>([]);
  const [selectedPhotos, setSelectedPhotos] = useState<string[]>([]);
  const [loadingPhotos, setLoadingPhotos] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outcomes, setOutcomes] = useState<PlatformPublishOutcome[] | null>(null);

  const hasInstagram = Boolean(connection?.instagramAccountId);

  const buildUrlForVehicle = (v: Vehicle) =>
    buildDealershipVehicleUrl({
      slug: v.slug,
      primaryDomain,
      dealershipSlug,
      fallbackOrigin:
        typeof window !== "undefined" && window.location.origin
          ? window.location.origin
          : undefined,
    });

  useEffect(() => {
    if (!vehicle) return;

    const initialType: SocialPostType =
      vehicle.availability === "sold" ? "just_sold" : "new_arrival";
    setPostType(initialType);
    setError(null);
    setOutcomes(null);

    const defaults: SocialPlatform[] = ["facebook"];
    if (connection?.instagramAccountId) {
      defaults.push("instagram");
    }
    setSelectedPlatforms(defaults);

    setCaption(
      buildVehicleSocialCaption({
        vehicle,
        dealershipName,
        vehicleUrl: buildUrlForVehicle(vehicle),
        postType: initialType,
        hashtags: connection?.defaultHashtags,
      })
    );

    const coverFallback = vehicle.cover_image_key
      ? [resolvePublicMediaUrl(vehicle.cover_image_key)]
      : [];
    setAllPhotos(coverFallback);
    setSelectedPhotos(coverFallback);

    let cancelled = false;
    setLoadingPhotos(true);
    loadVehicleSocialPhotosAction(vehicle.id)
      .then((res) => {
        if (cancelled) return;
        setLoadingPhotos(false);
        if (res.success && res.photoUrls.length > 0) {
          setAllPhotos(res.photoUrls);
          setSelectedPhotos(res.photoUrls.slice(0, MAX_SOCIAL_CAROUSEL_IMAGES));
        }
      })
      .catch(() => {
        if (!cancelled) setLoadingPhotos(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vehicle?.id]);

  if (!vehicle) return null;

  const applyTemplate = (nextType: SocialPostType) => {
    setPostType(nextType);
    setCaption(
      buildVehicleSocialCaption({
        vehicle,
        dealershipName,
        vehicleUrl: buildUrlForVehicle(vehicle),
        postType: nextType,
        hashtags: connection?.defaultHashtags,
      })
    );
  };

  const togglePlatform = (platform: SocialPlatform) => {
    if (platform === "instagram" && !hasInstagram) return;
    setSelectedPlatforms((prev) =>
      prev.includes(platform) ? prev.filter((p) => p !== platform) : [...prev, platform]
    );
  };

  const togglePhoto = (url: string) => {
    setSelectedPhotos((prev) => {
      if (prev.includes(url)) {
        return prev.filter((u) => u !== url);
      }
      if (prev.length >= MAX_SOCIAL_CAROUSEL_IMAGES) return prev;
      return [...prev, url];
    });
  };

  const handlePublish = async () => {
    if (publishing || selectedPlatforms.length === 0) return;
    if (selectedPlatforms.includes("instagram") && selectedPhotos.length === 0) {
      setError("Instagram requires at least 1 vehicle photo. Select a photo or untick Instagram.");
      return;
    }

    setError(null);
    setOutcomes(null);
    setPublishing(true);

    try {
      const res = await publishVehicleSocialPostAction({
        vehicleId: vehicle.id,
        platforms: selectedPlatforms,
        postType,
        caption,
        imageUrls: selectedPhotos,
      });

      setPublishing(false);
      setOutcomes(res.outcomes || []);
      if (!res.success && res.error) {
        setError(res.error);
      }
      if (res.success) {
        onPublished?.();
      }
    } catch {
      setPublishing(false);
      setError("Network error while publishing to Meta. Please try again.");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="social-composer-title"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-gradient-to-r from-blue-600 to-pink-600 text-white">
                Meta Publisher
              </span>
              <h3
                id="social-composer-title"
                className="text-sm sm:text-base font-black text-slate-900 dark:text-slate-100 truncate"
              >
                Publish {vehicle.year} {vehicle.make} {vehicle.model}
              </h3>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Stock #{vehicle.stock_number} • {formatAud(vehicle.total_price_cents)} Drive Away
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close social publisher"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs flex-1">
          {/* Target Platforms */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
              Publish To
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => togglePlatform("facebook")}
                className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-left transition ${
                  selectedPlatforms.includes("facebook")
                    ? "border-blue-500 bg-blue-50/80 dark:bg-blue-950/40 text-blue-900 dark:text-blue-100 ring-1 ring-blue-500/30"
                    : "border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                }`}
              >
                <div className="min-w-0">
                  <div className="font-bold truncate">
                    Facebook Page
                  </div>
                  <div className="text-[10.5px] text-slate-500 truncate">
                    {connection?.facebookPageName || "Connected Page"}
                  </div>
                </div>
                <span
                  className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 ${
                    selectedPlatforms.includes("facebook")
                      ? "bg-blue-600 text-white"
                      : "border border-slate-300 dark:border-slate-600"
                  }`}
                >
                  {selectedPlatforms.includes("facebook") && <Check className="w-3.5 h-3.5" />}
                </span>
              </button>

              <button
                type="button"
                disabled={!hasInstagram}
                onClick={() => togglePlatform("instagram")}
                className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-left transition ${
                  !hasInstagram
                    ? "border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 opacity-55 cursor-not-allowed"
                    : selectedPlatforms.includes("instagram")
                    ? "border-pink-500 bg-pink-50/80 dark:bg-pink-950/30 text-pink-900 dark:text-pink-100 ring-1 ring-pink-500/30"
                    : "border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                }`}
              >
                <div className="min-w-0">
                  <div className="font-bold truncate">Instagram Business</div>
                  <div className="text-[10.5px] text-slate-500 truncate">
                    {hasInstagram
                      ? `@${connection?.instagramUsername || "instagram"}`
                      : "Not linked to Facebook Page"}
                  </div>
                </div>
                <span
                  className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 ${
                    hasInstagram && selectedPlatforms.includes("instagram")
                      ? "bg-gradient-to-tr from-amber-500 via-pink-600 to-purple-600 text-white"
                      : "border border-slate-300 dark:border-slate-600"
                  }`}
                >
                  {hasInstagram && selectedPlatforms.includes("instagram") && (
                    <Check className="w-3.5 h-3.5" />
                  )}
                </span>
              </button>
            </div>
          </div>

          {/* Caption Template Switcher */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 inline-flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span>Post Style (ACL Drive-Away Compliant)</span>
              </span>
              <span className="text-[10px] text-slate-400">
                {caption.length} / 2,200 chars
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {POST_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => applyTemplate(tpl.id)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition ${
                    postType === tpl.id
                      ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white"
                      : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                  }`}
                >
                  {tpl.emoji} {tpl.label}
                </button>
              ))}
            </div>
            <textarea
              rows={8}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Photo Picker (Multi-Photo / Instagram Carousel) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 inline-flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5 text-blue-500" />
                <span>
                  Photos ({selectedPhotos.length} selected • up to {MAX_SOCIAL_CAROUSEL_IMAGES} for Carousel)
                </span>
              </span>
              {loadingPhotos && (
                <span className="inline-flex items-center gap-1 text-[10px] text-slate-400">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  Loading gallery...
                </span>
              )}
            </div>

            {allPhotos.length === 0 ? (
              <div className="px-3.5 py-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-300 text-[11px]">
                No vehicle photos uploaded yet. Facebook can post a link preview, while Instagram requires at least 1 photo.
              </div>
            ) : (
              <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
                {allPhotos.map((url, idx) => {
                  const isPicked = selectedPhotos.includes(url);
                  const order = selectedPhotos.indexOf(url) + 1;
                  return (
                    <button
                      key={url}
                      type="button"
                      onClick={() => togglePhoto(url)}
                      className={`relative aspect-[4/3] rounded-xl overflow-hidden border-2 transition ${
                        isPicked
                          ? "border-blue-600 ring-2 ring-blue-500/30"
                          : "border-transparent opacity-50 hover:opacity-85"
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={url}
                        alt={`Vehicle photo ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                      {isPicked && (
                        <span className="absolute top-1 right-1 w-5 h-5 rounded-full bg-blue-600 text-white text-[10px] font-black flex items-center justify-center shadow">
                          {order}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Publish Outcomes */}
          {outcomes && outcomes.length > 0 && (
            <div className="space-y-2">
              {outcomes.map((o) => (
                <div
                  key={o.platform}
                  className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${
                    o.success
                      ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200"
                      : "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200"
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {o.success ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                    )}
                    <div className="min-w-0">
                      <div className="font-bold capitalize">
                        {o.platform}: {o.success ? "Published live!" : "Publish failed"}
                      </div>
                      {o.error && <div className="text-[11px] opacity-90">{o.error}</div>}
                    </div>
                  </div>

                  {o.success && o.permalinkUrl && (
                    <a
                      href={o.permalinkUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold shrink-0 transition"
                    >
                      <span>View Post</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}

          {error && (!outcomes || outcomes.length === 0) && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 font-semibold">
              {error}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            Close
          </button>
          <button
            type="button"
            disabled={publishing || selectedPlatforms.length === 0 || !caption.trim()}
            onClick={() => void handlePublish()}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-extrabold shadow-sm disabled:opacity-50 transition"
          >
            {publishing ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Publishing...</span>
              </>
            ) : (
              <>
                <Send className="w-3.5 h-3.5" />
                <span>
                  Publish to {selectedPlatforms.map((p) => (p === "facebook" ? "FB" : "IG")).join(" + ")}
                </span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
