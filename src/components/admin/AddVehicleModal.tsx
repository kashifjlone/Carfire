"use client";

import React, { useEffect, useState } from "react";
import { X, Plus, DollarSign, ShieldAlert, Camera, Loader2, MapPin } from "lucide-react";
import {
  cleanupUnsavedMediaAction,
  createVehicleAction,
  getVehicleEditDetailsAction,
  updateVehicleAction,
} from "@/lib/inventory/actions";
import type { BodyType, Transmission, FuelType, VehicleCondition, PublicationStatus, Vehicle } from "@/lib/types/inventory";

export interface ModalBranchOption {
  id: string;
  name: string;
  suburb?: string;
  state?: string;
}

interface AddVehicleModalProps {
  dealershipId: string;
  branchId: string;
  branches?: ModalBranchOption[];
  isOpen: boolean;
  onClose: () => void;
  onVehicleAdded?: () => void;
  editingVehicle?: Vehicle | null;
}

export function AddVehicleModal({
  dealershipId,
  branchId,
  branches = [],
  isOpen,
  onClose,
  onVehicleAdded,
  editingVehicle = null,
}: AddVehicleModalProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form states
  const [selectedBranchId, setSelectedBranchId] = useState<string>(branchId);
  const [vin, setVin] = useState("");
  const [stockNumber, setStockNumber] = useState("");
  const [make, setMake] = useState("");
  const [model, setModel] = useState("");
  const [year, setYear] = useState<number>(new Date().getFullYear());
  const [variant, setVariant] = useState("");
  const [bodyType, setBodyType] = useState<BodyType>("suv");
  const [transmission, setTransmission] = useState<Transmission>("automatic");
  const [fuelType, setFuelType] = useState<FuelType>("petrol");
  const [condition, setCondition] = useState<VehicleCondition>("used");
  const [odometerKm, setOdometerKm] = useState<number>(50000);
  const [totalPriceDollars, setTotalPriceDollars] = useState<number>(29990);
  const [egcPriceDollars, setEgcPriceDollars] = useState<number | "">("");
  const [publicationStatus, setPublicationStatus] = useState<PublicationStatus>("published");

  // Private Financials (Field-level isolated)
  const [purchasePriceDollars, setPurchasePriceDollars] = useState<number | "">("");
  const [reconditioningCostDollars, setReconditioningCostDollars] = useState<number | "">("");
  const [internalNotes] = useState("");
  const [draftVehicleKey] = useState(() => `draft-${Date.now()}`);
  const [uploadedPhotos, setUploadedPhotos] = useState<Array<{ id?: string; key: string; previewUrl: string }>>([]);
  const [removedMediaIds, setRemovedMediaIds] = useState<string[]>([]);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setRemovedMediaIds([]);

    if (editingVehicle) {
      setSelectedBranchId(editingVehicle.branch_id || branchId);
      setVin(editingVehicle.vin);
      setStockNumber(editingVehicle.stock_number);
      setMake(editingVehicle.make);
      setModel(editingVehicle.model);
      setYear(editingVehicle.year);
      setVariant(editingVehicle.variant || "");
      setBodyType(editingVehicle.body_type);
      setTransmission(editingVehicle.transmission);
      setFuelType(editingVehicle.fuel_type);
      setCondition(editingVehicle.condition || "used");
      setOdometerKm(editingVehicle.odometer_km);
      setTotalPriceDollars(Math.round(editingVehicle.total_price_cents / 100));
      setEgcPriceDollars(editingVehicle.egc_price_cents ? Math.round(editingVehicle.egc_price_cents / 100) : "");
      setPublicationStatus(editingVehicle.publication_status);
      setUploadedPhotos([]);
      setPurchasePriceDollars("");
      setReconditioningCostDollars("");

      getVehicleEditDetailsAction({ dealershipId, vehicleId: editingVehicle.id }).then((res) => {
        if (res.success && res.data) {
          setUploadedPhotos(res.data.media);
          if (typeof res.data.purchasePriceCents === "number") {
            setPurchasePriceDollars(Math.round(res.data.purchasePriceCents / 100));
          }
          if (typeof res.data.reconditioningCostCents === "number") {
            setReconditioningCostDollars(Math.round(res.data.reconditioningCostCents / 100));
          }
        }
      });
    } else {
      setSelectedBranchId(branchId || branches[0]?.id || "");
      setVin("");
      setStockNumber("");
      setMake("");
      setModel("");
      setYear(new Date().getFullYear());
      setVariant("");
      setBodyType("suv");
      setTransmission("automatic");
      setFuelType("petrol");
      setCondition("used");
      setOdometerKm(50000);
      setTotalPriceDollars(29990);
      setEgcPriceDollars("");
      setPublicationStatus("published");
      setPurchasePriceDollars("");
      setReconditioningCostDollars("");
      setUploadedPhotos([]);
    }
  }, [isOpen, editingVehicle, dealershipId, branchId, branches]);

  const handlePhotoUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setIsUploadingPhoto(true);
    setError(null);

    for (const file of Array.from(files).slice(0, 6 - uploadedPhotos.length)) {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("dealershipId", dealershipId);
      formData.append("draftVehicleKey", draftVehicleKey);

      let uploadRes: { success: boolean; key?: string; publicUrl?: string; error?: string };
      try {
        const res = await fetch("/api/upload/vehicle-photo", {
          method: "POST",
          body: formData,
        });
        uploadRes = (await res.json()) as { success: boolean; key?: string; publicUrl?: string; error?: string };
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Network error while uploading photo");
        continue;
      }

      if (!uploadRes.success || !uploadRes.key) {
        setError(uploadRes.error || "Failed to upload photo to R2 storage");
        continue;
      }

      const previewUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
        reader.onerror = () => resolve("");
        reader.readAsDataURL(file);
      });

      setUploadedPhotos((prev) => [...prev, { key: uploadRes.key!, previewUrl: previewUrl || uploadRes.publicUrl || "" }]);
    }

    setIsUploadingPhoto(false);
  };

  const handleCancel = () => {
    const unsavedKeys = uploadedPhotos.filter((p) => !p.id).map((p) => p.key);
    if (unsavedKeys.length > 0) {
      void cleanupUnsavedMediaAction({ dealershipId, keys: unsavedKeys });
    }
    onClose();
  };

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);

    const payload = {
      dealershipId,
      branchId: selectedBranchId || branchId,
      vin: vin.trim().toUpperCase(),
      stockNumber: stockNumber.trim(),
      make: make.trim(),
      model: model.trim(),
      year: Number(year),
      variant: variant.trim() || undefined,
      bodyType,
      transmission,
      fuelType,
      condition,
      odometerKm: Number(odometerKm),
      totalPriceCents: Math.round(Number(totalPriceDollars) * 100),
      egcPriceCents: egcPriceDollars ? Math.round(Number(egcPriceDollars) * 100) : undefined,
      publicationStatus,
      availability: "in_stock" as const,
      features: [],
      imperfections: [],
      statutoryWarrantyClass: "nsw_standard" as const,
      purchasePriceCents: purchasePriceDollars ? Math.round(Number(purchasePriceDollars) * 100) : undefined,
      reconditioningCostCents: reconditioningCostDollars ? Math.round(Number(reconditioningCostDollars) * 100) : undefined,
      internalNotes: internalNotes.trim() || undefined,
      mediaKeys: uploadedPhotos.filter((p) => !p.id).map((p) => p.key),
      removedMediaIds,
    };

    const res = editingVehicle
      ? await updateVehicleAction(editingVehicle.id, payload)
      : await createVehicleAction(payload);
    setIsSubmitting(false);

    if (!res.success) {
      setError(res.error || (editingVehicle ? "Failed to update vehicle" : "Failed to create vehicle"));
    } else {
      if (onVehicleAdded) onVehicleAdded();
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/60 backdrop-blur-sm">
      <div className="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl max-w-5xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        {/* Sticky Modal Header */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-blue-100 dark:bg-blue-950 flex items-center justify-center text-blue-600">
              <Plus className="w-4 h-4" />
            </div>
            <h2 className="text-base sm:text-lg font-bold">
              {editingVehicle ? "Edit Vehicle Details" : "Add Vehicle to Inventory"}
            </h2>
          </div>
          <button
            type="button"
            onClick={handleCancel}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
          {/* Scrollable Form Body (2-Column Horizontal on Desktop, Stacked on Mobile) */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
            {error && (
              <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Branch / Yard Assignment Bar */}
            {branches.length > 0 && (
              <div className="p-3 rounded-2xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 text-xs">
                  <div className="w-7 h-7 rounded-lg bg-blue-600/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                    <MapPin className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="font-bold text-slate-800 dark:text-slate-100">
                      Branch / Yard Location
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {branches.length > 1
                        ? editingVehicle
                          ? "Change yard to transfer this vehicle between branches."
                          : "Choose which branch/yard this vehicle belongs to."
                        : "Vehicles you add are automatically assigned to your branch."}
                    </div>
                  </div>
                </div>

                {branches.length > 1 ? (
                  <select
                    aria-label="Vehicle Branch or Yard"
                    required
                    value={selectedBranchId}
                    onChange={(e) => setSelectedBranchId(e.target.value)}
                    className="sm:min-w-[230px] px-3 py-2 text-xs font-bold rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                        {b.suburb || b.state
                          ? ` (${[b.suburb, b.state].filter(Boolean).join(", ")})`
                          : ""}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800 text-xs font-bold text-blue-700 dark:text-blue-300">
                    <MapPin className="w-3.5 h-3.5" />
                    <span>
                      {branches[0].name}
                      {branches[0].state ? ` (${branches[0].state})` : ""}
                    </span>
                  </span>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left Column: Identification & Specs */}
              <div className="lg:col-span-7 space-y-4">
                <div>
                  <h3 className="text-[11px] uppercase tracking-wider font-bold text-slate-400 mb-2.5">
                    Vehicle Details
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                        VIN (17 chars) *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={17}
                        placeholder="e.g. 6T1AA..."
                        value={vin}
                        onChange={(e) => setVin(e.target.value.toUpperCase())}
                        className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                        Stock Number *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. S-1045"
                        value={stockNumber}
                        onChange={(e) => setStockNumber(e.target.value)}
                        className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                        Year *
                      </label>
                      <input
                        type="number"
                        required
                        min={1980}
                        max={2030}
                        value={year}
                        onChange={(e) => setYear(Number(e.target.value))}
                        className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                        Make *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Toyota"
                        value={make}
                        onChange={(e) => setMake(e.target.value)}
                        className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                        Model *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. RAV4"
                        value={model}
                        onChange={(e) => setModel(e.target.value)}
                        className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                        Variant / Badge
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. GXL AWD"
                        value={variant}
                        onChange={(e) => setVariant(e.target.value)}
                        className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      />
                    </div>
                  </div>
                </div>

                {/* Specs */}
                <div>
                  <h3 className="text-[11px] uppercase tracking-wider font-bold text-slate-400 mb-2.5">
                    Specifications
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                        Body Type
                      </label>
                      <select
                        value={bodyType}
                        onChange={(e) => setBodyType(e.target.value as BodyType)}
                        className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      >
                        <option value="suv">SUV</option>
                        <option value="sedan">Sedan</option>
                        <option value="hatch">Hatch</option>
                        <option value="ute">Ute</option>
                        <option value="wagon">Wagon</option>
                        <option value="van">Van</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                        Transmission
                      </label>
                      <select
                        value={transmission}
                        onChange={(e) => setTransmission(e.target.value as Transmission)}
                        className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      >
                        <option value="automatic">Automatic</option>
                        <option value="manual">Manual</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                        Fuel Type
                      </label>
                      <select
                        value={fuelType}
                        onChange={(e) => setFuelType(e.target.value as FuelType)}
                        className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      >
                        <option value="petrol">Petrol</option>
                        <option value="diesel">Diesel</option>
                        <option value="hybrid">Hybrid</option>
                        <option value="electric">Electric</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                        Condition *
                      </label>
                      <select
                        value={condition}
                        onChange={(e) => {
                          const next = e.target.value as VehicleCondition;
                          setCondition(next);
                          if (!editingVehicle && next === "new" && odometerKm === 50000) {
                            setOdometerKm(0);
                          }
                        }}
                        className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      >
                        <option value="used">Used</option>
                        <option value="new">New</option>
                      </select>
                    </div>

                    <div className="col-span-2 sm:col-span-2">
                      <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                        Odometer (km) *
                      </label>
                      <input
                        type="number"
                        required
                        min={0}
                        value={odometerKm}
                        onChange={(e) => setOdometerKm(Number(e.target.value))}
                        className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      />
                    </div>
                  </div>
                </div>

                {/* Vehicle Gallery Photos (Cloudflare R2 Direct Upload) */}
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
                      <Camera className="w-4 h-4 text-blue-600" />
                      <span>Gallery Photos (Max 6)</span>
                    </div>
                    <label className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer transition inline-flex items-center gap-1.5">
                      {isUploadingPhoto ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Plus className="w-3.5 h-3.5" />
                      )}
                      <span>Upload Photos</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        multiple
                        className="hidden"
                        onChange={(e) => handlePhotoUpload(e.target.files)}
                      />
                    </label>
                  </div>
                  {uploadedPhotos.length > 0 && (
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                      {uploadedPhotos.map((p, idx) => (
                        <div
                          key={p.key}
                          className="relative aspect-[4/3] rounded-xl overflow-hidden border border-slate-300 dark:border-slate-600"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={p.previewUrl}
                            alt={`Vehicle photo ${idx + 1}`}
                            className="w-full h-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (p.id) {
                                setRemovedMediaIds((prev) => [...prev, p.id!]);
                              } else {
                                void cleanupUnsavedMediaAction({ dealershipId, keys: [p.key] });
                              }
                              setUploadedPhotos((prev) => prev.filter((item) => item.key !== p.key));
                            }}
                            title="Remove photo"
                            className="absolute top-1 right-1 p-0.5 rounded-full bg-slate-900/80 text-white hover:bg-rose-600"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Right Column: Pricing, Financials & Publication */}
              <div className="lg:col-span-5 space-y-4">
                {/* Section: Pricing (ACL s 48 Compliant) */}
                <div className="p-3.5 rounded-2xl bg-blue-50/50 dark:bg-blue-950/20 border border-blue-100 dark:border-blue-900/60 space-y-3">
                  <h3 className="text-[11px] uppercase tracking-wider font-bold text-blue-700 dark:text-blue-300 flex items-center gap-1.5">
                    <DollarSign className="w-3.5 h-3.5" />
                    <span>Pricing (ACL s 48 Single Price)</span>
                  </h3>

                  <div>
                    <label className="block text-xs font-bold mb-1 text-slate-900 dark:text-slate-100">
                      Total Drive-Away Price ($ AUD) *
                    </label>
                    <input
                      type="number"
                      required
                      min={1}
                      placeholder="e.g. 29990"
                      value={totalPriceDollars}
                      onChange={(e) => setTotalPriceDollars(Number(e.target.value))}
                      className="w-full px-3 py-1.5 text-base font-bold rounded-xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-slate-800 text-blue-700 dark:text-blue-300"
                    />
                    <p className="text-[10px] text-slate-500 mt-1">
                      Hero headline price under Australian Consumer Law.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-medium mb-1 text-slate-700 dark:text-slate-300">
                      Excl. Govt Charges Price ($ AUD optional)
                    </label>
                    <input
                      type="number"
                      min={1}
                      placeholder="e.g. 27500"
                      value={egcPriceDollars}
                      onChange={(e) =>
                        setEgcPriceDollars(e.target.value === "" ? "" : Number(e.target.value))
                      }
                      className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    />
                    <p className="text-[10px] text-slate-400 mt-1">
                      Cannot be higher than total drive-away price.
                    </p>
                  </div>
                </div>

                {/* Section: Private Financials (Field-Level Protected) */}
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2.5">
                  <div>
                    <h3 className="text-[11px] uppercase tracking-wider font-bold text-slate-500">
                      Internal Financials (Owner/Manager)
                    </h3>
                    <p className="text-[10px] text-slate-400">Sales staff cannot view these columns.</p>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium mb-1 text-slate-600 dark:text-slate-400">
                        Purchase Cost ($)
                      </label>
                      <input
                        type="number"
                        placeholder="e.g. 24000"
                        value={purchasePriceDollars}
                        onChange={(e) =>
                          setPurchasePriceDollars(
                            e.target.value === "" ? "" : Number(e.target.value)
                          )
                        }
                        className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium mb-1 text-slate-600 dark:text-slate-400">
                        Recon Spend ($)
                      </label>
                      <input
                        type="number"
                        placeholder="e.g. 1200"
                        value={reconditioningCostDollars}
                        onChange={(e) =>
                          setReconditioningCostDollars(
                            e.target.value === "" ? "" : Number(e.target.value)
                          )
                        }
                        className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                      />
                    </div>
                  </div>
                </div>

                {/* Publication Status Toggle */}
                <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold">Website Visibility</div>
                    <div className="text-[11px] text-slate-500">
                      Publish now or save as draft.
                    </div>
                  </div>
                  <select
                    value={publicationStatus}
                    onChange={(e) => setPublicationStatus(e.target.value as PublicationStatus)}
                    className="px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 shrink-0"
                  >
                    <option value="published">Publish Online</option>
                    <option value="draft">Save as Draft</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Sticky Modal Footer */}
          <div className="px-4 sm:px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80 flex items-center justify-end gap-3 shrink-0">
            <button
              type="button"
              onClick={handleCancel}
              className="px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-slate-600 hover:text-slate-900 dark:hover:text-white transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 rounded-xl text-xs sm:text-sm font-bold bg-blue-600 hover:bg-blue-700 text-white transition shadow-sm disabled:opacity-50"
            >
              {isSubmitting ? "Saving..." : editingVehicle ? "Save Changes" : "Add Vehicle"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
