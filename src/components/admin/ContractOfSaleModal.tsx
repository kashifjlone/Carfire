"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  X,
  Printer,
  FileSignature,
  ClipboardCheck,
  ShieldCheck,
  CheckSquare,
  Square,
} from "lucide-react";
import { formatAud } from "@/lib/utils";
import {
  ACL_CONSUMER_GUARANTEE_NOTICE,
  DEFAULT_HANDOVER_CHECKLIST,
  buildContractFinancialSummary,
  getCoolingOffRule,
  type ContractJurisdiction,
} from "@/lib/compliance/contract-of-sale";
import type { VehicleSaleLedgerItem } from "@/lib/types/accounting";
import type { StorefrontBranding } from "@/lib/branding/schema";

interface ContractOfSaleModalProps {
  sale: VehicleSaleLedgerItem | null;
  isOpen: boolean;
  onClose: () => void;
  branding?: StorefrontBranding;
  dealershipName?: string;
  defaultState?: ContractJurisdiction;
}

/**
 * Isolated A4 Printable Modal for:
 * 1. Australian Motor Vehicle Contract of Sale & Statutory Cooling-Off Notice
 * 2. Vehicle Delivery & Handover Receipt with 6-point checklist
 */
export function ContractOfSaleModal({
  sale,
  isOpen,
  onClose,
  branding,
  dealershipName,
  defaultState = "NSW",
}: ContractOfSaleModalProps) {
  const [mounted, setMounted] = useState(false);
  const [activeDoc, setActiveDoc] = useState<"contract" | "delivery">("contract");
  const [selectedState, setSelectedState] = useState<ContractJurisdiction>(defaultState);
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({
    keys: true,
    books: true,
    ppsr: true,
    warranty: true,
    rego: true,
    inspection: true,
  });

  useEffect(() => {
    setMounted(true);
    const cleanup = () => document.body.classList.remove("printing-contract-of-sale");
    window.addEventListener("afterprint", cleanup);
    return () => {
      cleanup();
      window.removeEventListener("afterprint", cleanup);
    };
  }, []);

  if (!isOpen || !sale || !mounted) return null;

  const financials = buildContractFinancialSummary(sale);
  const coolingOff = getCoolingOffRule(selectedState);

  const entityName =
    branding?.legalEntityName?.trim() ||
    dealershipName?.trim() ||
    "Licensed Motor Dealership";
  const abnText = branding?.abn?.trim() || "ABN on file";
  const licenceText = branding?.dealerLicenceNumber?.trim() || "Motor Dealer Licence on file";

  const handlePrint = () => {
    document.body.classList.add("printing-contract-of-sale");
    window.print();
  };

  const toggleChecklist = (id: string) => {
    setCheckedItems((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return createPortal(
    <div
      id="contract-of-sale-print-root"
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/75 backdrop-blur-sm print:static print:bg-white print:p-0"
    >
      <div className="relative w-full max-w-3xl max-h-[92vh] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-3xl p-4 sm:p-8 shadow-2xl text-slate-900 dark:text-slate-100 print:max-h-none print:max-w-none print:shadow-none print:border-none print:rounded-none print:p-0 print:overflow-visible print:bg-white print:text-slate-900">
        {/* Toolbar (Hidden in Print) */}
        <div className="space-y-3 pb-4 mb-6 border-b border-slate-200 dark:border-slate-800 print:hidden">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <FileSignature className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="font-black text-base sm:text-lg leading-tight">
                  Contract of Sale &amp; Delivery Handover
                </h2>
                <p className="text-xs text-slate-500">
                  Australian statutory cooling-off notice, ACL guarantees &amp; handover checklist
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close contract modal"
              className="p-2 rounded-xl bg-slate-100/80 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white transition shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold">
              <button
                type="button"
                onClick={() => setActiveDoc("contract")}
                className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 transition ${
                  activeDoc === "contract"
                    ? "bg-white dark:bg-slate-900 text-blue-600 shadow-sm"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <FileSignature className="w-3.5 h-3.5" />
                <span>Contract of Sale</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveDoc("delivery")}
                className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 transition ${
                  activeDoc === "delivery"
                    ? "bg-white dark:bg-slate-900 text-emerald-600 shadow-sm"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <ClipboardCheck className="w-3.5 h-3.5" />
                <span>Delivery Receipt</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Australian State Jurisdiction"
                value={selectedState}
                onChange={(e) => setSelectedState(e.target.value as ContractJurisdiction)}
                className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                <option value="NSW">NSW Jurisdiction</option>
                <option value="VIC">VIC Jurisdiction</option>
                <option value="QLD">QLD Jurisdiction</option>
                <option value="SA">SA Jurisdiction</option>
                <option value="ACT">ACT Jurisdiction</option>
                <option value="WA">WA Jurisdiction</option>
                <option value="TAS">TAS Jurisdiction</option>
                <option value="NT">NT Jurisdiction</option>
              </select>

              <button
                type="button"
                onClick={handlePrint}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-sm transition"
              >
                <Printer className="w-4 h-4" />
                <span>Print A4 {activeDoc === "contract" ? "Contract" : "Receipt"}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Printable A4 Sheet */}
        <div className="border-2 border-slate-900 rounded-2xl p-5 sm:p-7 bg-white text-slate-900 space-y-5 print:border-2 print:rounded-xl print:p-6">
          {/* Optional Custom Letterhead */}
          {branding?.invoiceHeaderUrl && (
            <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={branding.invoiceHeaderUrl}
                alt={`${entityName} Letterhead`}
                className="w-full max-h-24 object-contain mx-auto"
              />
            </div>
          )}

          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b-2 border-slate-900">
            <div>
              <div className="text-[10px] font-black uppercase tracking-widest text-blue-700">
                {coolingOff.legislation}
              </div>
              <h3 className="text-xl sm:text-2xl font-black tracking-tight text-slate-950 mt-0.5">
                {activeDoc === "contract"
                  ? "MOTOR VEHICLE CONTRACT OF SALE"
                  : "VEHICLE DELIVERY & HANDOVER RECEIPT"}
              </h3>
              <div className="text-xs text-slate-600 mt-1">
                Reference: <strong className="font-mono text-slate-900">{sale.invoiceNumber}</strong>{" "}
                • Date: <strong>{sale.saleDate}</strong>
              </div>
            </div>

            <div className="text-left sm:text-right text-xs space-y-0.5">
              <div className="font-black text-slate-950">{entityName}</div>
              <div className="font-mono text-slate-600">ABN: {abnText}</div>
              <div className="text-slate-600">Licence: {licenceText}</div>
              <div className="text-[11px] text-slate-500">{sale.branchName}</div>
            </div>
          </div>

          {/* Purchaser & Vehicle Particulars */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Purchaser (Buyer)
              </div>
              <div className="font-black text-sm text-slate-950">{sale.buyerName}</div>
              <div className="text-slate-600">{sale.buyerAddress || "Address on file"}</div>
              <div className="text-slate-600">
                {sale.buyerPhone} {sale.buyerEmail ? `• ${sale.buyerEmail}` : ""}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Motor Vehicle Particulars
              </div>
              <div className="font-black text-sm text-slate-950">
                {sale.year} {sale.make} {sale.model}
              </div>
              <div className="font-mono text-slate-700">Stock #: {sale.vehicleStockNumber}</div>
              <div className="font-mono text-[11px] text-slate-600">VIN: {sale.vin}</div>
            </div>
          </div>

          {activeDoc === "contract" ? (
            <>
              {/* Financial Schedule (ACL s 48) */}
              <div className="border border-slate-300 rounded-xl overflow-hidden text-xs">
                <div className="bg-slate-900 text-white px-4 py-2 font-bold uppercase tracking-wider text-[10px]">
                  Financial Schedule (ACL s 48 Single Drive-Away Price)
                </div>
                <div className="divide-y divide-slate-200">
                  <div className="flex justify-between px-4 py-2.5">
                    <span className="font-semibold">Agreed Total Drive-Away Purchase Price (incl. GST &amp; statutory on-roads)</span>
                    <span className="font-black tabular-nums">
                      {formatAud(financials.agreedDriveAwayCents)}
                    </span>
                  </div>
                  {financials.discountCents > 0 && (
                    <div className="flex justify-between px-4 py-2 text-blue-700 bg-blue-50/40">
                      <span>Negotiated Dealership Discount (reflected in agreed price)</span>
                      <span className="font-bold tabular-nums">
                        -{formatAud(financials.discountCents)}
                      </span>
                    </div>
                  )}
                  {financials.tradeInAllowanceCents > 0 && (
                    <div className="flex justify-between px-4 py-2 text-emerald-800 bg-emerald-50/40">
                      <span>Less: Agreed Trade-In Vehicle Allowance</span>
                      <span className="font-bold tabular-nums">
                        -{formatAud(financials.tradeInAllowanceCents)}
                      </span>
                    </div>
                  )}
                  {financials.depositPaidCents > 0 && (
                    <div className="flex justify-between px-4 py-2 text-amber-800 bg-amber-50/40">
                      <span>Less: Deposit Received</span>
                      <span className="font-bold tabular-nums">
                        -{formatAud(financials.depositPaidCents)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between px-4 py-2.5 bg-slate-50 font-black text-sm text-slate-950">
                    <span>Net Balance Payable ({sale.paymentMethod})</span>
                    <span className="tabular-nums">{formatAud(financials.netBalanceDueCents)}</span>
                  </div>
                  <div className="flex justify-between px-4 py-2 text-[11px] text-slate-500">
                    <span>
                      ATO Tax Treatment:{" "}
                      {sale.gstScheme === "margin_scheme"
                        ? "Margin Scheme (Division 75 — no GST input credit claimable)"
                        : "Full Taxable Supply (10% GST included)"}
                    </span>
                    <span>GST Component: {formatAud(financials.gstIncludedCents)}</span>
                  </div>
                </div>
              </div>

              {/* Cooling-Off Notice */}
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-[11px] space-y-1">
                <div className="font-black uppercase tracking-wider text-amber-950 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>Statutory Cooling-Off Notice ({coolingOff.state})</span>
                </div>
                <p className="text-amber-950 leading-relaxed">{coolingOff.coolingOffSummary}</p>
                <p className="text-amber-900 font-semibold">{coolingOff.terminationFeeNote}</p>
              </div>

              {/* ACL Statutory Consumer Guarantee */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-[10px] text-slate-600 space-y-1">
                <div className="font-bold text-slate-800 uppercase tracking-wider">
                  Australian Consumer Law Statutory Notice
                </div>
                <p className="leading-relaxed">{ACL_CONSUMER_GUARANTEE_NOTICE}</p>
              </div>
            </>
          ) : (
            <>
              {/* 6-Point Delivery & Handover Checklist */}
              <div className="border border-slate-300 rounded-xl overflow-hidden text-xs">
                <div className="bg-slate-900 text-white px-4 py-2 font-bold uppercase tracking-wider text-[10px]">
                  Vehicle Delivery &amp; Handover Checklist
                </div>
                <div className="divide-y divide-slate-200">
                  {DEFAULT_HANDOVER_CHECKLIST.map((item) => {
                    const checked = Boolean(checkedItems[item.id]);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => toggleChecklist(item.id)}
                        className="w-full flex items-center gap-3 px-4 py-2.5 text-left hover:bg-slate-50 transition"
                      >
                        {checked ? (
                          <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0" />
                        ) : (
                          <Square className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                        <span className={checked ? "font-semibold text-slate-900" : "text-slate-500"}>
                          {item.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Settlement Confirmation Box */}
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs space-y-1">
                <div className="font-black text-emerald-950">Delivery Acknowledgement</div>
                <p className="text-emerald-900 leading-relaxed">
                  I, <strong>{sale.buyerName}</strong>, acknowledge taking physical delivery of the{" "}
                  <strong>
                    {sale.year} {sale.make} {sale.model}
                  </strong>{" "}
                  (VIN: <span className="font-mono">{sale.vin}</span>) in satisfactory condition on{" "}
                  <strong>{sale.saleDate}</strong>, and confirm receipt of all checked items above.
                  Risk and responsibility for insurance pass to the purchaser upon handover.
                </p>
              </div>
            </>
          )}

          {/* Execution / Signature Blocks */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4 border-t border-slate-300 text-xs">
            <div className="space-y-6">
              <div className="font-bold uppercase text-[10px] tracking-wider text-slate-500">
                Purchaser Signature
              </div>
              <div className="border-b border-slate-900 pb-1 text-slate-400 text-[10px]">
                Signature
              </div>
              <div className="flex justify-between text-[11px] text-slate-600">
                <span>Name: {sale.buyerName}</span>
                <span>Date: ____ / ____ / 20____</span>
              </div>
            </div>

            <div className="space-y-6">
              <div className="font-bold uppercase text-[10px] tracking-wider text-slate-500">
                Authorised Dealer Representative
              </div>
              <div className="border-b border-slate-900 pb-1 text-slate-400 text-[10px]">
                Signature on behalf of {entityName}
              </div>
              <div className="flex justify-between text-[11px] text-slate-600">
                <span>Representative: __________________</span>
                <span>Date: ____ / ____ / 20____</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
