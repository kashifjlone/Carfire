"use client";

import React, { useMemo, useState } from "react";
import {
  Download,
  FileText,
  Search,
  Plus,
  FileSignature,
  X,
  Car,
  Receipt,
} from "lucide-react";
import { formatAud } from "@/lib/utils";
import { generateXeroInvoicesCsv, generateMyobInvoicesCsv } from "@/lib/accounting/calculator";
import { TaxInvoiceModal } from "./TaxInvoiceModal";
import { CreateDealModal } from "./CreateDealModal";
import { ContractOfSaleModal } from "./ContractOfSaleModal";
import type { VehicleSaleLedgerItem } from "@/lib/types/accounting";
import type { StorefrontBranding } from "@/lib/branding/schema";

interface AccountingLedgerTableProps {
  sales: VehicleSaleLedgerItem[];
  dealershipId?: string;
  branding?: StorefrontBranding;
  dealershipName?: string;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function AccountingLedgerTable({
  sales,
  dealershipId,
  branding,
  dealershipName,
}: AccountingLedgerTableProps) {
  const [search, setSearch] = useState("");
  const [schemeFilter, setSchemeFilter] = useState<"all" | "margin_scheme" | "full_taxable">("all");
  const [selectedSale, setSelectedSale] = useState<VehicleSaleLedgerItem | null>(null);
  const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);
  const [contractSale, setContractSale] = useState<VehicleSaleLedgerItem | null>(null);
  const [isCreateDealOpen, setIsCreateDealOpen] = useState(false);

  const filteredSales = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sales.filter((item) => {
      const matchesScheme = schemeFilter === "all" || item.gstScheme === schemeFilter;
      if (!matchesScheme) return false;
      if (!q) return true;
      return (
        item.buyerName.toLowerCase().includes(q) ||
        item.invoiceNumber.toLowerCase().includes(q) ||
        item.vehicleStockNumber.toLowerCase().includes(q) ||
        item.vin.toLowerCase().includes(q) ||
        `${item.year} ${item.make} ${item.model}`.toLowerCase().includes(q)
      );
    });
  }, [sales, search, schemeFilter]);

  const counts = useMemo(
    () => ({
      all: sales.length,
      margin: sales.filter((s) => s.gstScheme === "margin_scheme").length,
      full: sales.filter((s) => s.gstScheme === "full_taxable").length,
    }),
    [sales]
  );

  const totals = useMemo(
    () =>
      filteredSales.reduce(
        (acc, s) => ({
          salesCents: acc.salesCents + s.salePriceCents,
          marginCents: acc.marginCents + s.grossMarginCents,
          gstCents: acc.gstCents + s.gstPayableCents,
        }),
        { salesCents: 0, marginCents: 0, gstCents: 0 }
      ),
    [filteredSales]
  );

  const downloadCsv = (filename: string, content: string) => {
    const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportXero = () => {
    const csv = generateXeroInvoicesCsv(filteredSales);
    downloadCsv(`xero-sales-invoices-${new Date().toISOString().slice(0, 10)}.csv`, csv);
  };

  const handleExportMyob = () => {
    const csv = generateMyobInvoicesCsv(filteredSales);
    downloadCsv(`myob-sales-invoices-${new Date().toISOString().slice(0, 10)}.csv`, csv);
  };

  const handleOpenInvoice = (sale: VehicleSaleLedgerItem) => {
    setSelectedSale(sale);
    setIsInvoiceModalOpen(true);
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
      {/* Row 1: Executive Card Header & Action Hierarchy */}
      <div className="px-4 sm:px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0">
            <Receipt className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-black tracking-tight text-slate-900 dark:text-white">
                Sales &amp; Tax Invoice Ledger
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 tabular-nums">
                {filteredSales.length} {filteredSales.length === 1 ? "entry" : "entries"}
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              Settled deals, GST treatment, and instant Tax Invoices &amp; Contracts.
            </p>
          </div>
        </div>

        {/* Clean Action Hierarchy: Subtle Secondary Exports + Strong Primary CTA */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 p-0.5">
            <button
              type="button"
              onClick={handleExportXero}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-900 hover:text-cyan-700 dark:hover:text-cyan-300 hover:shadow-xs transition whitespace-nowrap"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-500" />
              <Download className="w-3 h-3 text-slate-400" />
              <span>Xero CSV</span>
            </button>
            <div className="w-px h-4 bg-slate-200 dark:bg-slate-700" />
            <button
              type="button"
              onClick={handleExportMyob}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-900 hover:text-purple-700 dark:hover:text-purple-300 hover:shadow-xs transition whitespace-nowrap"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-purple-500" />
              <Download className="w-3 h-3 text-slate-400" />
              <span>MYOB CSV</span>
            </button>
          </div>

          {dealershipId && (
            <button
              type="button"
              onClick={() => setIsCreateDealOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-bold text-xs shadow-sm transition whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Sale / Invoice</span>
            </button>
          )}
        </div>
      </div>

      {/* Row 2: Search & Tax Treatment Segmented Filter Pills */}
      <div className="px-4 sm:px-5 py-3 bg-slate-50/60 dark:bg-slate-900/60 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="relative w-full sm:w-80">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            type="text"
            placeholder="Search buyer, invoice #, car, stock #, VIN..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-8 pr-8 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Segmented Filter Tabs */}
        <div
          role="tablist"
          aria-label="Filter by GST tax treatment"
          className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-200/60 dark:bg-slate-800/80 self-start sm:self-auto"
        >
          {(
            [
              { id: "all", label: "All", count: counts.all },
              { id: "margin_scheme", label: "Margin Scheme", count: counts.margin },
              { id: "full_taxable", label: "10% GST", count: counts.full },
            ] as const
          ).map((tab) => {
            const active = schemeFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSchemeFilter(tab.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold transition whitespace-nowrap ${
                  active
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] tabular-nums ${
                    active
                      ? "bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-300"
                      : "bg-slate-300/60 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Empty State */}
      {filteredSales.length === 0 ? (
        <div className="p-10 text-center space-y-1.5">
          <div className="text-sm font-bold text-slate-700 dark:text-slate-200">
            No matching sales invoices found
          </div>
          <p className="text-xs text-slate-500">
            Try clearing your search filter or create a new sale invoice above.
          </p>
        </div>
      ) : (
        <>
          {/* Mobile Card Layout (< lg) */}
          <div className="lg:hidden divide-y divide-slate-100 dark:divide-slate-800">
            {filteredSales.map((sale) => (
              <div key={sale.id} className="p-4 space-y-3 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white font-bold text-[11px] flex items-center justify-center shrink-0">
                      {getInitials(sale.buyerName)}
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 dark:text-white truncate">
                        {sale.buyerName}
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono">
                        {sale.invoiceNumber} • {sale.saleDate}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap shrink-0 ${
                      sale.gstScheme === "margin_scheme"
                        ? "bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200/80 dark:border-purple-800"
                        : "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200/80 dark:border-blue-800"
                    }`}
                  >
                    {sale.gstScheme === "margin_scheme" ? "Margin Scheme" : "10% GST"}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  <Car className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="truncate">
                    {sale.year} {sale.make} {sale.model}
                  </span>
                  <span className="text-[10px] font-mono text-slate-400 shrink-0">
                    #{sale.vehicleStockNumber}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 tabular-nums">
                  <div>
                    <div className="text-[10px] text-slate-400 font-medium">Drive Away</div>
                    <div className="font-black text-blue-600 dark:text-blue-400">
                      {formatAud(sale.salePriceCents)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400 font-medium">Margin</div>
                    <div className="font-bold text-emerald-600 dark:text-emerald-400">
                      +{formatAud(sale.grossMarginCents)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400 font-medium">GST Payable</div>
                    <div className="font-bold text-slate-800 dark:text-slate-100">
                      {formatAud(sale.gstPayableCents)}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenInvoice(sale)}
                    className="py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 text-slate-700 dark:text-slate-200 text-[11px] font-bold inline-flex items-center justify-center gap-1.5 transition"
                  >
                    <FileText className="w-3.5 h-3.5 text-blue-500" />
                    <span>Tax Invoice</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setContractSale(sale)}
                    className="py-2 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold inline-flex items-center justify-center gap-1.5 transition"
                  >
                    <FileSignature className="w-3.5 h-3.5" />
                    <span>Contract</span>
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Fintech Table (>= lg) — Zero Awkward Wrapping, Right-Aligned Tabular Currency */}
          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 dark:bg-slate-800/40 text-slate-400 text-[10px] font-bold uppercase tracking-wider border-b border-slate-100 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4 whitespace-nowrap">Invoice</th>
                  <th className="py-3 px-4 whitespace-nowrap">Customer</th>
                  <th className="py-3 px-4 whitespace-nowrap">Vehicle Sold</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Drive Away</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Gross Margin</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">GST Payable</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Documents</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-slate-700 dark:text-slate-300">
                {filteredSales.map((sale) => (
                  <tr
                    key={sale.id}
                    className="group hover:bg-blue-50/35 dark:hover:bg-slate-800/40 transition"
                  >
                    {/* Invoice # & Date */}
                    <td className="py-3.5 px-4 whitespace-nowrap align-middle">
                      <div className="font-mono text-[11.5px] font-bold text-slate-900 dark:text-slate-100">
                        {sale.invoiceNumber}
                      </div>
                      <div className="text-[10.5px] text-slate-400 mt-0.5 tabular-nums">
                        {sale.saleDate}
                      </div>
                    </td>

                    {/* Customer */}
                    <td className="py-3.5 px-4 align-middle max-w-[210px]">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-800 dark:to-slate-700 text-slate-700 dark:text-slate-200 font-bold text-[10px] flex items-center justify-center shrink-0 border border-slate-200/80 dark:border-slate-700">
                          {getInitials(sale.buyerName)}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 dark:text-slate-100 truncate">
                            {sale.buyerName}
                          </div>
                          <div className="text-[10.5px] text-slate-400 truncate">
                            {sale.buyerAddress}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Vehicle */}
                    <td className="py-3.5 px-4 align-middle max-w-[210px]">
                      <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {sale.year} {sale.make} {sale.model}
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className="px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                          #{sale.vehicleStockNumber}
                        </span>
                      </div>
                    </td>

                    {/* Drive Away Sale Price */}
                    <td className="py-3.5 px-4 text-right whitespace-nowrap align-middle tabular-nums">
                      <div className="font-extrabold text-blue-600 dark:text-blue-400 text-[13px]">
                        {formatAud(sale.salePriceCents)}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        {sale.paymentMethod}
                      </div>
                    </td>

                    {/* Gross Margin */}
                    <td className="py-3.5 px-4 text-right whitespace-nowrap align-middle tabular-nums">
                      <div className="font-bold text-emerald-600 dark:text-emerald-400">
                        +{formatAud(sale.grossMarginCents)}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        Cost {formatAud(sale.purchasePriceCents)}
                      </div>
                    </td>

                    {/* GST Payable & Scheme Pill */}
                    <td className="py-3.5 px-4 text-right whitespace-nowrap align-middle tabular-nums">
                      <div className="font-bold text-slate-900 dark:text-slate-100">
                        {formatAud(sale.gstPayableCents)}
                      </div>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold mt-0.5 whitespace-nowrap ${
                          sale.gstScheme === "margin_scheme"
                            ? "bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200/80 dark:border-purple-800"
                            : "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200/80 dark:border-blue-800"
                        }`}
                      >
                        {sale.gstScheme === "margin_scheme" ? "Margin Scheme" : "10% GST"}
                      </span>
                    </td>

                    {/* Actions */}
                    <td className="py-3.5 px-4 text-right whitespace-nowrap align-middle">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenInvoice(sale)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-blue-300 hover:bg-blue-50/70 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold inline-flex items-center gap-1 transition"
                        >
                          <FileText className="w-3.5 h-3.5 text-blue-500" />
                          <span>Invoice</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setContractSale(sale)}
                          className="px-2.5 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold inline-flex items-center gap-1 transition"
                        >
                          <FileSignature className="w-3.5 h-3.5" />
                          <span>Contract</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>

              {/* Ledger Summary Footer Row */}
              <tfoot className="bg-slate-50/90 dark:bg-slate-800/50 border-t border-slate-200/80 dark:border-slate-700/80 text-xs font-extrabold tabular-nums">
                <tr>
                  <td colSpan={3} className="py-3 px-4 text-slate-500 text-[11px] uppercase tracking-wider">
                    Filtered Total ({filteredSales.length} {filteredSales.length === 1 ? "sale" : "sales"})
                  </td>
                  <td className="py-3 px-4 text-right text-blue-700 dark:text-blue-400">
                    {formatAud(totals.salesCents)}
                  </td>
                  <td className="py-3 px-4 text-right text-emerald-600 dark:text-emerald-400">
                    +{formatAud(totals.marginCents)}
                  </td>
                  <td className="py-3 px-4 text-right text-purple-700 dark:text-purple-300">
                    {formatAud(totals.gstCents)}
                  </td>
                  <td className="py-3 px-4" />
                </tr>
              </tfoot>
            </table>
          </div>
        </>
      )}

      {/* Tax Invoice Modal */}
      <TaxInvoiceModal
        sale={selectedSale}
        isOpen={isInvoiceModalOpen}
        onClose={() => setIsInvoiceModalOpen(false)}
        branding={branding}
        dealershipName={dealershipName}
      />

      {/* Contract of Sale & Delivery Handover Modal */}
      <ContractOfSaleModal
        sale={contractSale}
        isOpen={Boolean(contractSale)}
        onClose={() => setContractSale(null)}
        branding={branding}
        dealershipName={dealershipName}
      />

      {/* Create Deal / Tax Invoice Modal */}
      {dealershipId && (
        <CreateDealModal
          isOpen={isCreateDealOpen}
          onClose={() => setIsCreateDealOpen(false)}
          dealershipId={dealershipId}
          dealershipName={dealershipName}
          branding={branding}
        />
      )}
    </div>
  );
}
