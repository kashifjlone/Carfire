"use client";

import React, { useState } from "react";
import { Download, FileText, Search, Plus, FileSignature } from "lucide-react";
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

export function AccountingLedgerTable({ sales, dealershipId, branding, dealershipName }: AccountingLedgerTableProps) {
    const [search, setSearch] = useState("");
    const [schemeFilter, setSchemeFilter] = useState<string>("all");
    const [selectedSale, setSelectedSale] = useState<VehicleSaleLedgerItem | null>(null);
    const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);
    const [contractSale, setContractSale] = useState<VehicleSaleLedgerItem | null>(null);
    const [isCreateDealOpen, setIsCreateDealOpen] = useState(false);

    const filteredSales = sales.filter((item) => {
        const matchesSearch =
            item.buyerName.toLowerCase().includes(search.toLowerCase()) ||
            item.invoiceNumber.toLowerCase().includes(search.toLowerCase()) ||
            item.vehicleStockNumber.toLowerCase().includes(search.toLowerCase()) ||
            item.vin.toLowerCase().includes(search.toLowerCase());
        const matchesScheme = schemeFilter === "all" || item.gstScheme === schemeFilter;
        return matchesSearch && matchesScheme;
    });

    const downloadCsv = (filename: string, content: string) => {
        const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.setAttribute("href", url);
        link.setAttribute("download", filename);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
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
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-sm overflow-hidden">
            {/* Table Toolbar */}
            <div className="p-4 sm:p-6 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4">
                {/* Search */}
                <div className="relative w-full sm:w-72">
                    <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                        type="text"
                        placeholder="Search by buyer, invoice #, VIN..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="w-full pl-9 pr-4 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                </div>

                {/* Action Controls */}
                <div className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
                    <select
                        value={schemeFilter}
                        onChange={(e) => setSchemeFilter(e.target.value)}
                        className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                        <option value="all">All Tax Treatments</option>
                        <option value="margin_scheme">Margin Scheme (s 75-10)</option>
                        <option value="full_taxable">Full Taxable (10% GST)</option>
                    </select>

                    {dealershipId && (
                        <button
                            type="button"
                            onClick={() => setIsCreateDealOpen(true)}
                            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition shadow-sm flex items-center gap-1.5 shrink-0"
                        >
                            <Plus className="w-3.5 h-3.5" />
                            <span>New Sale / Invoice</span>
                        </button>
                    )}

                    {/* Export to Xero */}
                    <button
                        onClick={handleExportXero}
                        className="px-3.5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white font-bold text-xs transition shadow-sm flex items-center gap-1.5 shrink-0"
                    >
                        <Download className="w-3.5 h-3.5" />
                        <span>Export to Xero</span>
                    </button>

                    {/* Export to MYOB */}
                    <button
                        onClick={handleExportMyob}
                        className="px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs transition shadow-sm flex items-center gap-1.5 shrink-0"
                    >
                        <Download className="w-3.5 h-3.5" />
                        <span>Export to MYOB</span>
                    </button>
                </div>
            </div>

            {/* Ledger Table */}
            <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50/75 dark:bg-slate-800/50 text-slate-500 border-b border-slate-100 dark:border-slate-800 font-bold uppercase tracking-wider">
                        <tr>
                            <th className="py-3 px-6">Invoice & Date</th>
                            <th className="py-3 px-6">Purchaser (Customer)</th>
                            <th className="py-3 px-6">Vehicle Sold</th>
                            <th className="py-3 px-6">Drive Away Price</th>
                            <th className="py-3 px-6">Dealer Gross Margin</th>
                            <th className="py-3 px-6">GST Scheme & Payable</th>
                            <th className="py-3 px-6 text-right">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
                        {filteredSales.map((sale) => (
                            <tr key={sale.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition">
                                {/* Invoice # */}
                                <td className="py-4 px-6">
                                    <div className="font-mono font-bold text-slate-900 dark:text-slate-100">
                                        {sale.invoiceNumber}
                                    </div>
                                    <div className="text-slate-400 text-[11px] mt-0.5">{sale.saleDate}</div>
                                </td>

                                {/* Purchaser */}
                                <td className="py-4 px-6">
                                    <div className="font-bold text-slate-900 dark:text-slate-100">{sale.buyerName}</div>
                                    <div className="text-slate-400 text-[11px] truncate max-w-[180px]">{sale.buyerAddress}</div>
                                </td>

                                {/* Vehicle */}
                                <td className="py-4 px-6">
                                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                                        {sale.year} {sale.make} {sale.model}
                                    </div>
                                    <div className="text-slate-400 font-mono text-[10px]">Stock: {sale.vehicleStockNumber}</div>
                                </td>

                                {/* Drive Away Sale Price */}
                                <td className="py-4 px-6">
                                    <div className="font-extrabold text-blue-600 dark:text-blue-400 text-sm">
                                        {formatAud(sale.salePriceCents)}
                                    </div>
                                    <div className="text-[10px] text-slate-400">{sale.paymentMethod}</div>
                                </td>

                                {/* Gross Margin */}
                                <td className="py-4 px-6">
                                    <div className="font-bold text-emerald-600 dark:text-emerald-400">
                                        +{formatAud(sale.grossMarginCents)}
                                    </div>
                                    <div className="text-[10px] text-slate-400">
                                        Cost: {formatAud(sale.purchasePriceCents)}
                                    </div>
                                </td>

                                {/* GST Scheme & Amount */}
                                <td className="py-4 px-6">
                                    <div className="font-bold text-slate-900 dark:text-slate-100">
                                        {formatAud(sale.gstPayableCents)}
                                    </div>
                                    <span
                                        className={`inline-block px-2 py-0.5 rounded text-[10px] font-semibold mt-0.5 ${sale.gstScheme === "margin_scheme"
                                            ? "bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800"
                                            : "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800"
                                            }`}
                                    >
                                        {sale.gstScheme === "margin_scheme" ? "Margin Scheme" : "Full 10% Taxable"}
                                    </span>
                                </td>

                                {/* Action */}
                                <td className="py-4 px-6 text-right whitespace-nowrap">
                                    <div className="inline-flex items-center justify-end gap-1.5">
                                        <button
                                            type="button"
                                            onClick={() => handleOpenInvoice(sale)}
                                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition"
                                        >
                                            <FileText className="w-3.5 h-3.5 text-blue-500" />
                                            <span>Tax Invoice</span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setContractSale(sale)}
                                            className="px-2.5 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5 transition"
                                        >
                                            <FileSignature className="w-3.5 h-3.5" />
                                            <span>Contract</span>
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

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
