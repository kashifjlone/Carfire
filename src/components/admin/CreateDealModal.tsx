"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  X,
  Receipt,
  DollarSign,
  ShieldAlert,
  Loader2,
  Car,
  User,
  CheckCircle2,
  FileText,
  BookmarkCheck,
} from "lucide-react";
import { formatAud } from "@/lib/utils";
import {
  createDealAndInvoiceAction,
  fetchSellableVehiclesAction,
  type SellableVehicleOption,
} from "@/lib/deals/actions";
import { calculateDealFinancials } from "@/lib/deals/calculations";
import { TaxInvoiceModal } from "@/components/admin/TaxInvoiceModal";
import type { GstScheme, VehicleSaleLedgerItem } from "@/lib/types/accounting";
import type { StorefrontBranding } from "@/lib/branding/schema";

interface CreateDealModalProps {
  isOpen: boolean;
  onClose: () => void;
  dealershipId: string;
  dealershipName?: string;
  branding?: StorefrontBranding;
  preselectedVehicle?: SellableVehicleOption | null;
  prefillBuyer?: {
    leadId?: string;
    name?: string;
    email?: string;
    phone?: string;
  } | null;
}

/**
 * Responsive Quote, Deposit & Tax Invoice Deal Builder Modal.
 * Launches from Inventory, CRM Leads, or Accounting & BAS.
 */
export function CreateDealModal({
  isOpen,
  onClose,
  dealershipId,
  dealershipName,
  branding,
  preselectedVehicle = null,
  prefillBuyer = null,
}: CreateDealModalProps) {
  const router = useRouter();
  const [vehicles, setVehicles] = useState<SellableVehicleOption[]>([]);
  const [loadingVehicles, setLoadingVehicles] = useState(false);

  const [dealStatus, setDealStatus] = useState<"quote" | "deposit_taken" | "settled">("settled");
  const [selectedVehicleId, setSelectedVehicleId] = useState("");
  const [buyerName, setBuyerName] = useState("");
  const [buyerPhone, setBuyerPhone] = useState("");
  const [buyerEmail, setBuyerEmail] = useState("");
  const [buyerAddress, setBuyerAddress] = useState("");
  const [discountDollars, setDiscountDollars] = useState<number>(0);
  const [tradeInDollars, setTradeInDollars] = useState<number>(0);
  const [depositDollars, setDepositDollars] = useState<number>(0);
  const [gstScheme, setGstScheme] = useState<GstScheme>("margin_scheme");
  const [paymentMethod, setPaymentMethod] = useState<
    "EFT / Bank Transfer" | "Finance Settlement" | "Card / Cash Deposit"
  >("EFT / Bank Transfer");
  const [notes, setNotes] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdInvoice, setCreatedInvoice] = useState<VehicleSaleLedgerItem | null>(null);
  const wasOpenRef = useRef(false);
  const needsRefreshOnCloseRef = useRef(false);

  // Only initialise/reset form state when the modal transitions from closed -> open.
  // Never wipe an open TaxInvoiceModal if parent props re-render with fresh object identities.
  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;
    needsRefreshOnCloseRef.current = false;

    setError(null);
    setCreatedInvoice(null);
    setDiscountDollars(0);
    setTradeInDollars(0);
    setDepositDollars(0);
    setNotes("");
    setBuyerName(prefillBuyer?.name || "");
    setBuyerPhone(prefillBuyer?.phone || "");
    setBuyerEmail(prefillBuyer?.email || "");
    setBuyerAddress("");

    if (preselectedVehicle) {
      setVehicles([preselectedVehicle]);
      setSelectedVehicleId(preselectedVehicle.id);
      return;
    }

    setLoadingVehicles(true);
    fetchSellableVehiclesAction(dealershipId)
      .then((res) => {
        setLoadingVehicles(false);
        if (res.success) {
          setVehicles(res.vehicles);
          if (res.vehicles.length > 0) {
            setSelectedVehicleId(res.vehicles[0].id);
          }
        }
      })
      .catch(() => setLoadingVehicles(false));
  }, [isOpen, dealershipId, preselectedVehicle, prefillBuyer]);

  const activeVehicle = useMemo(
    () => vehicles.find((v) => v.id === selectedVehicleId) || preselectedVehicle || null,
    [vehicles, selectedVehicleId, preselectedVehicle]
  );

  const preview = useMemo(() => {
    const advertised = activeVehicle?.totalPriceCents || 0;
    return calculateDealFinancials({
      advertisedPriceCents: advertised,
      discountCents: Math.round((discountDollars || 0) * 100),
      tradeInAllowanceCents: Math.round((tradeInDollars || 0) * 100),
      depositAppliedCents: Math.round((depositDollars || 0) * 100),
      purchaseCostCents: 0,
      gstScheme,
    });
  }, [activeVehicle, discountDollars, tradeInDollars, depositDollars, gstScheme]);

  if (!isOpen && !createdInvoice) return null;

  // After creating the deal, immediately show the printable/shareable Tax Invoice / Quote!
  // Defer router.refresh() until the user closes the invoice so server re-renders never unmount it.
  if (createdInvoice) {
    return (
      <TaxInvoiceModal
        sale={createdInvoice}
        isOpen={true}
        onClose={() => {
          setCreatedInvoice(null);
          onClose();
          if (needsRefreshOnCloseRef.current) {
            needsRefreshOnCloseRef.current = false;
            router.refresh();
          }
        }}
        branding={branding}
        dealershipName={dealershipName}
      />
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVehicleId) {
      setError("Please select an available vehicle first.");
      return;
    }
    setError(null);
    setSubmitting(true);

    const res = await createDealAndInvoiceAction({
      dealershipId,
      vehicleId: selectedVehicleId,
      leadId: prefillBuyer?.leadId,
      status: dealStatus,
      buyerName,
      buyerEmail,
      buyerPhone,
      buyerAddress,
      discountDollars: Number(discountDollars) || 0,
      tradeInAllowanceDollars: Number(tradeInDollars) || 0,
      depositAppliedDollars: Number(depositDollars) || 0,
      gstScheme,
      paymentMethod,
      notes,
    });

    setSubmitting(false);

    if (!res.success || !res.deal) {
      setError(res.error || "Failed to create deal.");
      return;
    }

    needsRefreshOnCloseRef.current = true;
    setCreatedInvoice(res.deal);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-deal-title"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-3xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Sticky Header */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
              <Receipt className="w-4 h-4" />
            </div>
            <div>
              <h2 id="create-deal-title" className="text-base sm:text-lg font-black leading-tight">
                Create Quote, Deposit or Tax Invoice
              </h2>
              <p className="text-[11px] text-slate-500">
                Negotiate price, enforce staff discount limits, and issue ATO-compliant paperwork.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close deal builder"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 text-xs">
            {/* Deal Mode Selector */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {[
                {
                  key: "quote" as const,
                  label: "Formal Quote",
                  desc: "Send offer, keep car in stock",
                  icon: FileText,
                },
                {
                  key: "deposit_taken" as const,
                  label: "Take Deposit / Hold",
                  desc: "Marks vehicle Under Offer",
                  icon: BookmarkCheck,
                },
                {
                  key: "settled" as const,
                  label: "Close Sale & Tax Invoice",
                  desc: "Marks Sold + updates BAS",
                  icon: CheckCircle2,
                },
              ].map((m) => {
                const Icon = m.icon;
                const active = dealStatus === m.key;
                return (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setDealStatus(m.key)}
                    className={`p-3 rounded-xl border text-left transition flex items-start gap-2.5 ${
                      active
                        ? "border-blue-600 bg-blue-50/80 dark:bg-blue-950/40 ring-2 ring-blue-500/20"
                        : "border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 mt-0.5 shrink-0 ${
                        active ? "text-blue-600" : "text-slate-400"
                      }`}
                    />
                    <div>
                      <div className="font-bold text-slate-900 dark:text-slate-100">{m.label}</div>
                      <div className="text-[10px] text-slate-500 mt-0.5">{m.desc}</div>
                    </div>
                  </button>
                );
              })}
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left: Vehicle & Buyer Details */}
              <div className="lg:col-span-6 space-y-4">
                <div className="space-y-2">
                  <div className="text-[11px] uppercase tracking-wider font-bold text-slate-400 flex items-center gap-1.5">
                    <Car className="w-3.5 h-3.5" />
                    <span>Vehicle Selection</span>
                  </div>

                  {loadingVehicles ? (
                    <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-400 flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Loading yard stock...</span>
                    </div>
                  ) : (
                    <select
                      required
                      value={selectedVehicleId}
                      onChange={(e) => setSelectedVehicleId(e.target.value)}
                      disabled={Boolean(preselectedVehicle)}
                      className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 disabled:opacity-80"
                    >
                      {vehicles.length === 0 && <option value="">No available vehicles</option>}
                      {vehicles.map((v) => (
                        <option key={v.id} value={v.id}>
                          #{v.stockNumber} — {v.year} {v.make} {v.model} ({formatAud(v.totalPriceCents)})
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="space-y-2.5">
                  <div className="text-[11px] uppercase tracking-wider font-bold text-slate-400 flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5" />
                    <span>Purchaser Details</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                        Buyer Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Michael Chang"
                        value={buyerName}
                        onChange={(e) => setBuyerName(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                        Phone Number *
                      </label>
                      <input
                        type="tel"
                        required
                        placeholder="0412 345 678"
                        value={buyerPhone}
                        onChange={(e) => setBuyerPhone(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                        Email Address
                      </label>
                      <input
                        type="email"
                        placeholder="buyer@email.com.au"
                        value={buyerEmail}
                        onChange={(e) => setBuyerEmail(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                        Payment Method
                      </label>
                      <select
                        value={paymentMethod}
                        onChange={(e) =>
                          setPaymentMethod(
                            e.target.value as
                              | "EFT / Bank Transfer"
                              | "Finance Settlement"
                              | "Card / Cash Deposit"
                          )
                        }
                        className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      >
                        <option value="EFT / Bank Transfer">EFT / Bank Transfer</option>
                        <option value="Finance Settlement">Finance Settlement</option>
                        <option value="Card / Cash Deposit">Card / Cash Deposit</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                      Buyer Street Address (For Tax Invoice)
                    </label>
                    <input
                      type="text"
                      placeholder="42 George Street, Parramatta NSW 2150"
                      value={buyerAddress}
                      onChange={(e) => setBuyerAddress(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                      Deal / Delivery Notes (Optional)
                    </label>
                    <textarea
                      rows={2}
                      placeholder="Includes floor mats, 6-month rego, delivery Saturday 10am..."
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 resize-none"
                    />
                  </div>
                </div>
              </div>

              {/* Right: Negotiation, Offsets & Live Invoice Preview */}
              <div className="lg:col-span-6 space-y-4">
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3">
                  <div className="text-[11px] uppercase tracking-wider font-bold text-slate-500 flex items-center gap-1.5">
                    <DollarSign className="w-3.5 h-3.5 text-blue-600" />
                    <span>Negotiation &amp; Offsets ($ AUD)</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                        Discount ($)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={50}
                        value={discountDollars}
                        onChange={(e) => setDiscountDollars(Math.max(0, Number(e.target.value)))}
                        className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                        Trade-In ($)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={100}
                        value={tradeInDollars}
                        onChange={(e) => setTradeInDollars(Math.max(0, Number(e.target.value)))}
                        className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                        Deposit ($)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={100}
                        value={depositDollars}
                        onChange={(e) => setDepositDollars(Math.max(0, Number(e.target.value)))}
                        className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold mb-1 text-slate-700 dark:text-slate-300">
                      ATO GST Tax Treatment
                    </label>
                    <select
                      value={gstScheme}
                      onChange={(e) => setGstScheme(e.target.value as GstScheme)}
                      className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold"
                    >
                      <option value="margin_scheme">
                        Margin Scheme (ATO Div 75 — Private Trade-In / Used)
                      </option>
                      <option value="full_taxable">
                        Full Taxable Supply (10% GST — New / Commercial / Auction)
                      </option>
                    </select>
                  </div>
                </div>

                {/* Live Summary Card */}
                <div className="p-4 rounded-2xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-900/60 space-y-2">
                  <div className="text-[11px] uppercase tracking-wider font-bold text-blue-700 dark:text-blue-300">
                    Live ACL s 48 Deal Summary
                  </div>

                  <div className="space-y-1.5 text-xs">
                    <div className="flex justify-between text-slate-600 dark:text-slate-300">
                      <span>Advertised Drive-Away Price</span>
                      <span className="font-semibold tabular-nums">
                        {formatAud(preview.advertisedPriceCents)}
                      </span>
                    </div>
                    {preview.discountCents > 0 && (
                      <div className="flex justify-between text-blue-700 dark:text-blue-300">
                        <span>Less Negotiated Discount</span>
                        <span className="font-bold tabular-nums">
                          -{formatAud(preview.discountCents)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between font-bold text-sm text-slate-900 dark:text-slate-100 pt-1 border-t border-blue-200/60 dark:border-blue-900">
                      <span>Agreed Drive-Away Price</span>
                      <span className="tabular-nums">{formatAud(preview.salePriceCents)}</span>
                    </div>
                    {preview.tradeInAllowanceCents > 0 && (
                      <div className="flex justify-between text-emerald-700 dark:text-emerald-300">
                        <span>Less Trade-In Allowance</span>
                        <span className="font-bold tabular-nums">
                          -{formatAud(preview.tradeInAllowanceCents)}
                        </span>
                      </div>
                    )}
                    {preview.depositAppliedCents > 0 && (
                      <div className="flex justify-between text-amber-700 dark:text-amber-300">
                        <span>Less Holding Deposit</span>
                        <span className="font-bold tabular-nums">
                          -{formatAud(preview.depositAppliedCents)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between font-black text-base text-blue-700 dark:text-blue-400 pt-1.5 border-t border-blue-200 dark:border-blue-800">
                      <span>Net Balance Payable</span>
                      <span className="tabular-nums">
                        {formatAud(preview.netBalancePayableCents)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Sticky Footer */}
          <div className="px-4 sm:px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80 flex items-center justify-end gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !selectedVehicleId}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold shadow-sm transition"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Generating...</span>
                </>
              ) : (
                <>
                  <Receipt className="w-3.5 h-3.5" />
                  <span>
                    {dealStatus === "quote"
                      ? "Generate Formal Quote"
                      : dealStatus === "deposit_taken"
                      ? "Record Deposit & Hold Car"
                      : "Settle Sale & Issue Tax Invoice"}
                  </span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
