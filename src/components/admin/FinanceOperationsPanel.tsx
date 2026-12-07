"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Receipt, Wallet, Users, Plus, Loader2, ShieldCheck, RotateCcw } from "lucide-react";
import { formatAud } from "@/lib/utils";
import type { ExpenseCategory } from "@/lib/accounting/finance-types";
import {
  addSalesCommissionAction,
  addYardExpenseAction,
  recordVehicleDepositAction,
  updateDepositStatusAction,
  type FinanceOperationsData,
} from "@/lib/accounting/ledger-actions";

export function FinanceOperationsPanel({
  dealershipId,
  initialData,
}: {
  dealershipId: string;
  initialData: FinanceOperationsData;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"expenses" | "deposits" | "commissions">("expenses");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Expense form
  const [expCategory, setExpCategory] = useState<ExpenseCategory>("rent");
  const [expDesc, setExpDesc] = useState("");
  const [expAmount, setExpAmount] = useState("");
  const [expDate, setExpDate] = useState(() => new Date().toISOString().slice(0, 10));

  // Deposit form
  const [depStock, setDepStock] = useState("");
  const [depName, setDepName] = useState("");
  const [depPhone, setDepPhone] = useState("");
  const [depAmount, setDepAmount] = useState("1000");

  // Commission form
  const [comStock, setComStock] = useState("");
  const [comPerson, setComPerson] = useState("");
  const [comMargin, setComMargin] = useState("");
  const [comRate, setComRate] = useState("10");

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const res = await addYardExpenseAction({
      dealershipId,
      category: expCategory,
      description: expDesc,
      amountDollars: Number(expAmount),
      expenseDate: expDate,
    });
    setBusy(false);
    if (!res.success) return setError(res.error || "Failed to add expense");
    setExpDesc("");
    setExpAmount("");
    router.refresh();
  };

  const handleRecordDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const res = await recordVehicleDepositAction({
      dealershipId,
      stockNumber: depStock,
      buyerName: depName,
      buyerPhone: depPhone,
      amountDollars: Number(depAmount),
    });
    setBusy(false);
    if (!res.success) return setError(res.error || "Failed to record deposit");
    setDepStock("");
    setDepName("");
    setDepPhone("");
    router.refresh();
  };

  const handleDepositTransition = async (depositId: string, status: "applied_to_sale" | "refunded") => {
    setError(null);
    setBusy(true);
    const res = await updateDepositStatusAction({
      dealershipId,
      depositId,
      status,
      refundReason: status === "refunded" ? "Buyer requested refund" : undefined,
    });
    setBusy(false);
    if (!res.success) return setError(res.error || "Failed to update deposit");
    router.refresh();
  };

  const handleAddCommission = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const res = await addSalesCommissionAction({
      dealershipId,
      stockNumber: comStock,
      salespersonName: comPerson,
      grossMarginDollars: Number(comMargin),
      commissionRatePct: Number(comRate),
    });
    setBusy(false);
    if (!res.success) return setError(res.error || "Failed to record commission");
    setComStock("");
    setComPerson("");
    setComMargin("");
    router.refresh();
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
        <div>
          <h2 className="text-lg font-black tracking-tight">Yard Overheads, Holding Deposits &amp; Commissions</h2>
          <p className="text-xs text-slate-500">
            Track true net profit after overheads, capture ACL s 48 snapshots on deposits, and calculate staff commissions.
          </p>
        </div>

        <div className="flex gap-2 text-xs font-bold">
          <button
            type="button"
            onClick={() => setTab("expenses")}
            className={`px-3.5 py-2 rounded-xl inline-flex items-center gap-1.5 transition ${
              tab === "expenses" ? "bg-blue-600 text-white" : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
            }`}
          >
            <Receipt className="w-3.5 h-3.5" />
            <span>Yard Overheads ({initialData.expenses.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("deposits")}
            className={`px-3.5 py-2 rounded-xl inline-flex items-center gap-1.5 transition ${
              tab === "deposits" ? "bg-blue-600 text-white" : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
            }`}
          >
            <Wallet className="w-3.5 h-3.5" />
            <span>Deposits &amp; Snapshots ({initialData.deposits.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("commissions")}
            className={`px-3.5 py-2 rounded-xl inline-flex items-center gap-1.5 transition ${
              tab === "commissions" ? "bg-blue-600 text-white" : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Commissions ({initialData.commissions.length})</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {tab === "expenses" && (
        <div className="space-y-4">
          <form onSubmit={handleAddExpense} className="grid grid-cols-1 sm:grid-cols-5 gap-3">
            <select
              value={expCategory}
              onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}
              className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              <option value="rent">Yard Rent</option>
              <option value="floorplan_interest">Floorplan Interest</option>
              <option value="advertising">Carsales / Meta Ads</option>
              <option value="detailing">Detailing / Yard Prep</option>
              <option value="other">Other Overhead</option>
            </select>
            <input
              type="text"
              required
              placeholder="Description (e.g. Dec Yard Rent)"
              value={expDesc}
              onChange={(e) => setExpDesc(e.target.value)}
              className="sm:col-span-2 px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <input
              type="number"
              required
              min={1}
              step="0.01"
              placeholder="Amount ($ AUD)"
              value={expAmount}
              onChange={(e) => setExpAmount(e.target.value)}
              className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              <span>Add Expense</span>
            </button>
            <input type="hidden" value={expDate} onChange={(e) => setExpDate(e.target.value)} />
          </form>

          {initialData.expenses.length === 0 ? (
            <p className="text-xs text-slate-400">No yard overheads recorded yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {initialData.expenses.map((item) => (
                <div key={item.id} className="py-2.5 flex items-center justify-between">
                  <div>
                    <span className="font-bold text-slate-900 dark:text-slate-100">{item.description}</span>
                    <span className="ml-2 text-slate-400 uppercase text-[10px]">
                      {item.category.replace("_", " ")} • {item.expenseDate}
                    </span>
                  </div>
                  <span className="font-bold text-rose-600">-{formatAud(item.amountCents)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "deposits" && (
        <div className="space-y-4">
          <form onSubmit={handleRecordDeposit} className="grid grid-cols-1 sm:grid-cols-5 gap-3">
            <input
              type="text"
              required
              placeholder="Stock # (e.g. S-1042)"
              value={depStock}
              onChange={(e) => setDepStock(e.target.value)}
              className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <input
              type="text"
              required
              placeholder="Buyer Name"
              value={depName}
              onChange={(e) => setDepName(e.target.value)}
              className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <input
              type="text"
              required
              placeholder="Buyer Phone"
              value={depPhone}
              onChange={(e) => setDepPhone(e.target.value)}
              className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <input
              type="number"
              required
              min={50}
              placeholder="Deposit ($ AUD)"
              value={depAmount}
              onChange={(e) => setDepAmount(e.target.value)}
              className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              <span>Hold Deposit</span>
            </button>
          </form>

          {initialData.deposits.length === 0 ? (
            <p className="text-xs text-slate-400">No holding deposits recorded yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {initialData.deposits.map((dep) => (
                <div key={dep.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="font-bold">
                      {dep.stockNumber} • {dep.buyerName} ({dep.buyerPhone}) — {formatAud(dep.amountCents)}
                    </div>
                    <div className="text-[11px] text-slate-500 inline-flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                      <span>
                        ACL Snapshot: {formatAud(dep.aclSnapshot.totalPriceCents)} Drive-Away • PPSR:{" "}
                        {dep.aclSnapshot.ppsrStatus} • Warranty: {dep.aclSnapshot.warrantyClass}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-slate-100 dark:bg-slate-800">
                      {dep.status.replace(/_/g, " ")}
                    </span>
                    {dep.status === "held" && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleDepositTransition(dep.id, "applied_to_sale")}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[10px] font-bold"
                        >
                          Apply to Sale
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDepositTransition(dep.id, "refunded")}
                          className="px-2.5 py-1 rounded-lg border border-rose-300 text-rose-600 text-[10px] font-bold inline-flex items-center gap-1"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Refund</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "commissions" && (
        <div className="space-y-4">
          <form onSubmit={handleAddCommission} className="grid grid-cols-1 sm:grid-cols-5 gap-3">
            <input
              type="text"
              required
              placeholder="Stock #"
              value={comStock}
              onChange={(e) => setComStock(e.target.value)}
              className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <input
              type="text"
              required
              placeholder="Salesperson Name"
              value={comPerson}
              onChange={(e) => setComPerson(e.target.value)}
              className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <input
              type="number"
              required
              placeholder="Gross Margin ($ AUD)"
              value={comMargin}
              onChange={(e) => setComMargin(e.target.value)}
              className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <input
              type="number"
              required
              min={0}
              max={100}
              step="0.5"
              placeholder="Rate %"
              value={comRate}
              onChange={(e) => setComRate(e.target.value)}
              className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              <span>Log Commission</span>
            </button>
          </form>

          {initialData.commissions.length === 0 ? (
            <p className="text-xs text-slate-400">No salesperson commissions logged yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {initialData.commissions.map((c) => (
                <div key={c.id} className="py-2.5 flex items-center justify-between">
                  <div>
                    <span className="font-bold">{c.salespersonName}</span>
                    <span className="ml-2 text-slate-400">
                      Stock {c.stockNumber} • {c.commissionRatePct}% of {formatAud(c.grossMarginCents)} margin
                    </span>
                  </div>
                  <span className="font-bold text-indigo-600">{formatAud(c.commissionCents)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
