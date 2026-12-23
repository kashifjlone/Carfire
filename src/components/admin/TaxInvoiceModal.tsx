"use client";

import React, { useState } from "react";
import { X, Printer, FileSignature } from "lucide-react";
import { WhatsAppIcon } from "@/components/icons/WhatsAppIcon";
import { formatAud } from "@/lib/utils";
import {
  buildInvoiceWhatsAppMessage,
  buildWhatsAppShareUrl,
} from "@/lib/whatsapp/share";
import { ContractOfSaleModal } from "@/components/admin/ContractOfSaleModal";
import type { VehicleSaleLedgerItem } from "@/lib/types/accounting";
import type { StorefrontBranding } from "@/lib/branding/schema";

interface TaxInvoiceModalProps {
  sale: VehicleSaleLedgerItem | null;
  isOpen: boolean;
  onClose: () => void;
  branding?: StorefrontBranding;
  dealershipName?: string;
}

export function TaxInvoiceModal({
  sale,
  isOpen,
  onClose,
  branding,
  dealershipName,
}: TaxInvoiceModalProps) {
  const [isContractOpen, setIsContractOpen] = useState(false);

  if (!isOpen || !sale) return null;

  if (isContractOpen) {
    return (
      <ContractOfSaleModal
        sale={sale}
        isOpen={true}
        onClose={() => setIsContractOpen(false)}
        branding={branding}
        dealershipName={dealershipName}
      />
    );
  }

  const tradeInCents = sale.tradeInAllowanceCents || 0;
  const depositCents = sale.depositAppliedCents || 0;
  const discountCents = sale.discountCents || 0;
  const netPayableCents = Math.max(0, sale.salePriceCents - tradeInCents - depositCents);
  const docHeading =
    sale.dealStatus === "quote"
      ? "FORMAL QUOTE"
      : sale.dealStatus === "deposit_taken"
      ? "DEPOSIT RECEIPT"
      : "TAX INVOICE";

  const entityName =
    branding?.legalEntityName?.trim() ||
    dealershipName?.trim() ||
    "Licensed Motor Dealership";
  const abnText = branding?.abn?.trim() || "ABN on file";
  const licenceText = branding?.dealerLicenceNumber?.trim() || "";
  const hasBankDetails = Boolean(
    branding?.bankBsb?.trim() ||
      branding?.bankAccountNumber?.trim() ||
      branding?.payId?.trim()
  );

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-2xl p-6 sm:p-8 shadow-2xl relative text-slate-900 dark:text-slate-100 max-h-[90vh] overflow-y-auto print:max-h-none print:shadow-none print:border-none print:p-0">
        <button
          onClick={onClose}
          className="absolute top-6 right-6 p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition print:hidden"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Optional Custom Dealership Letterhead Banner */}
        {branding?.invoiceHeaderUrl && (
          <div className="mb-5 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={branding.invoiceHeaderUrl}
              alt={`${entityName} Letterhead`}
              className="w-full max-h-28 object-contain mx-auto"
            />
          </div>
        )}

        {/* Invoice Header */}
        <div className="border-b border-slate-200 dark:border-slate-800 pb-6 mb-6 flex items-start justify-between gap-4">
          <div>
            <div
              className="text-xs font-black tracking-widest uppercase text-blue-600 dark:text-blue-400"
              style={branding?.primaryColor ? { color: branding.primaryColor } : undefined}
            >
              Australian Motor Dealer Tax Invoice
            </div>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight mt-0.5">
              {docHeading}
            </h2>
            <div className="text-xs text-slate-500 mt-1">
              Invoice Number: <strong className="font-mono text-slate-900 dark:text-slate-100">{sale.invoiceNumber}</strong>
            </div>
            <div className="text-xs text-slate-500">Date of Sale: {sale.saleDate}</div>
          </div>

          <div className="text-right text-xs space-y-0.5">
            <div className="font-bold text-slate-900 dark:text-slate-100">{entityName}</div>
            <div className="text-slate-500 font-mono">ABN: {abnText}</div>
            {licenceText && <div className="text-slate-500">Licence: {licenceText}</div>}
            <div className="text-slate-400 text-[11px]">{sale.branchName}</div>
          </div>
        </div>

        {/* Buyer Information */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs mb-6">
          <div>
            <div className="text-slate-400 font-medium">Billed To (Purchaser):</div>
            <div className="font-bold text-sm text-slate-900 dark:text-slate-100 mt-0.5">{sale.buyerName}</div>
            <div className="text-slate-500 mt-0.5">{sale.buyerAddress}</div>
            <div className="text-slate-400 mt-1">{sale.buyerPhone} • {sale.buyerEmail}</div>
          </div>

          <div className="sm:text-right">
            <div className="text-slate-400 font-medium">Vehicle Sold:</div>
            <div className="font-bold text-slate-900 dark:text-slate-100 mt-0.5">
              {sale.year} {sale.make} {sale.model}
            </div>
            <div className="text-slate-500 font-mono mt-0.5">Stock #: {sale.vehicleStockNumber}</div>
            <div className="text-slate-400 font-mono text-[11px]">VIN: {sale.vin}</div>
          </div>
        </div>

        {/* Invoice Line Items */}
        <div className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden mb-6 text-xs">
          <table className="w-full text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/80 font-bold text-slate-500 uppercase tracking-wider border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-3 px-4">Description</th>
                <th className="py-3 px-4">Tax Treatment</th>
                <th className="py-3 px-4 text-right">Amount (AUD)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              <tr>
                <td className="py-3 px-4">
                  <div className="font-bold">{sale.year} {sale.make} {sale.model}</div>
                  <div className="text-[11px] text-slate-500">VIN: {sale.vin} (Drive Away total price)</div>
                </td>
                <td className="py-3 px-4">
                  <span className="font-semibold text-slate-600 dark:text-slate-300">
                    {sale.gstScheme === "margin_scheme" ? "Margin Scheme (s 75-10)" : "Full Taxable (10% GST)"}
                  </span>
                </td>
                <td className="py-3 px-4 text-right font-bold">
                  {formatAud(sale.salePriceCents)}
                </td>
              </tr>

              {discountCents > 0 && (
                <tr className="bg-blue-50/40 dark:bg-blue-950/20 text-blue-800 dark:text-blue-300">
                  <td className="py-2.5 px-4 font-semibold">Negotiated Dealership Discount (Included Above)</td>
                  <td className="py-2.5 px-4">Agreed Off Advertised</td>
                  <td className="py-2.5 px-4 text-right font-bold">-{formatAud(discountCents)}</td>
                </tr>
              )}

              {tradeInCents > 0 && (
                <tr className="bg-emerald-50/40 dark:bg-emerald-950/20 text-emerald-800 dark:text-emerald-300">
                  <td className="py-3 px-4 font-semibold">Less: Trade-In Vehicle Allowance</td>
                  <td className="py-3 px-4">Acquisition Offset</td>
                  <td className="py-3 px-4 text-right font-bold">-{formatAud(tradeInCents)}</td>
                </tr>
              )}

              {depositCents > 0 && (
                <tr className="bg-amber-50/40 dark:bg-amber-950/20 text-amber-800 dark:text-amber-300">
                  <td className="py-3 px-4 font-semibold">Less: Holding Deposit Paid</td>
                  <td className="py-3 px-4">Deposit Credit</td>
                  <td className="py-3 px-4 text-right font-bold">-{formatAud(depositCents)}</td>
                </tr>
              )}
            </tbody>
          </table>

          {/* Totals Section */}
          <div className="p-4 bg-slate-50/70 dark:bg-slate-800/40 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
            <div className="flex justify-between font-bold text-sm text-slate-900 dark:text-slate-100">
              <span>Total Drive Away Price:</span>
              <span>{formatAud(sale.salePriceCents)}</span>
            </div>

            <div className="flex justify-between text-slate-500 text-[11px]">
              <span>Payment Terms: {sale.paymentMethod}</span>
              <span>GST Included: {formatAud(sale.gstPayableCents)}</span>
            </div>

            {(tradeInCents > 0 || depositCents > 0) && (
              <div className="flex justify-between font-black text-base text-blue-600 dark:text-blue-400 pt-2 border-t border-slate-200 dark:border-slate-700">
                <span>{sale.dealStatus === "settled" ? "Net Balance Paid:" : "Net Balance Payable:"}</span>
                <span>{formatAud(netPayableCents)}</span>
              </div>
            )}
          </div>
        </div>

        {/* GST Statement under Australian Tax Law */}
        <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl text-[10px] text-slate-500 space-y-1 mb-4 border border-slate-200 dark:border-slate-700">
          <div className="font-semibold text-slate-700 dark:text-slate-300">Australian Taxation Office (ATO) Statutory Notice:</div>
          <p>
            {sale.gstScheme === "margin_scheme"
              ? "The supplier has applied the margin scheme to this vehicle sale pursuant to Division 75 of A New Tax System (Goods and Services Tax) Act 1999 (Cth). The purchaser is not entitled to claim an input tax credit for this acquisition."
              : `This document is a Tax Invoice. The total price includes 10% Australian Goods and Services Tax (GST) amounting to ${formatAud(sale.gstPayableCents)} AUD.`}
          </p>
        </div>

        {/* EFT Bank Transfer Details */}
        {hasBankDetails && (
          <div className="p-3.5 bg-emerald-50/60 dark:bg-emerald-950/20 rounded-xl text-xs border border-emerald-200 dark:border-emerald-900/60 mb-4 space-y-1">
            <div className="font-bold text-emerald-900 dark:text-emerald-300">
              EFT / Bank Transfer Details (Quote Invoice #{sale.invoiceNumber})
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-slate-700 dark:text-slate-300">
              {branding?.bankName && (
                <div>
                  <span className="text-slate-400 block">Bank</span>
                  <span className="font-semibold">{branding.bankName}</span>
                </div>
              )}
              {branding?.bankAccountName && (
                <div>
                  <span className="text-slate-400 block">Account Name</span>
                  <span className="font-semibold">{branding.bankAccountName}</span>
                </div>
              )}
              {branding?.bankBsb && (
                <div>
                  <span className="text-slate-400 block">BSB</span>
                  <span className="font-mono font-bold">{branding.bankBsb}</span>
                </div>
              )}
              {branding?.bankAccountNumber && (
                <div>
                  <span className="text-slate-400 block">Account #</span>
                  <span className="font-mono font-bold">{branding.bankAccountNumber}</span>
                </div>
              )}
            </div>
            {branding?.payId && (
              <div className="text-[11px] text-slate-600 dark:text-slate-300 pt-1">
                PayID: <strong className="font-mono">{branding.payId}</strong>
              </div>
            )}
          </div>
        )}

        {/* Custom Dealership Footer Note */}
        {branding?.invoiceFooterNote && (
          <div className="text-[11px] text-slate-500 text-center italic mb-5">
            {branding.invoiceFooterNote}
          </div>
        )}

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-2 transition"
            >
              <Printer className="w-4 h-4" />
              <span>Print {docHeading === "TAX INVOICE" ? "Tax Invoice" : "Document"}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsContractOpen(true)}
              className="px-4 py-2.5 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 hover:bg-blue-100 text-xs font-bold flex items-center gap-2 transition"
            >
              <FileSignature className="w-4 h-4" />
              <span>Contract &amp; Delivery</span>
            </button>

            <a
              href={buildWhatsAppShareUrl({
                phone: sale.buyerPhone,
                message: buildInvoiceWhatsAppMessage({
                  buyerName: sale.buyerName,
                  invoiceNumber: sale.invoiceNumber,
                  vehicleTitle: `${sale.year} ${sale.make} ${sale.model}`,
                  salePriceCents: sale.salePriceCents,
                  netPayableCents,
                  dealershipName: entityName,
                  trackingUrl:
                    typeof window !== "undefined"
                      ? `${window.location.origin}/track/${encodeURIComponent(sale.invoiceNumber)}`
                      : undefined,
                  bankBsb: branding?.bankBsb,
                  bankAccountNumber: branding?.bankAccountNumber,
                  payId: branding?.payId,
                }),
              })}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-2 transition shadow-sm"
            >
              <WhatsAppIcon className="w-4 h-4" />
              <span>Send via WhatsApp</span>
            </a>
          </div>

          <button
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-bold transition"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
