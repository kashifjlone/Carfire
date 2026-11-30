"use client";

import React from "react";
import { X, ShieldCheck, AlertTriangle, Printer, Download, CheckCircle2, FileText, Ban } from "lucide-react";
import type { PpsrCertificate } from "@/lib/types/ppsr";

interface PpsrCertificateModalProps {
  certificate: PpsrCertificate | null;
  isOpen: boolean;
  onClose: () => void;
}

export function PpsrCertificateModal({ certificate, isOpen, onClose }: PpsrCertificateModalProps) {
  if (!isOpen || !certificate) return null;

  const isClear = certificate.overallStatus === "clear";

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-2xl p-6 sm:p-8 shadow-2xl relative text-slate-900 dark:text-slate-100 max-h-[90vh] overflow-y-auto print:max-h-none print:shadow-none print:border-none print:p-0">
        <button
          onClick={onClose}
          className="absolute top-6 right-6 p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition print:hidden"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Certificate Header */}
        <div className="border-b border-slate-200 dark:border-slate-800 pb-5 mb-5 flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider mb-1">
              <ShieldCheck className="w-4 h-4" />
              <span>Australian Financial Security & Title Search</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight">
              PPSR Search Certificate
            </h2>
            <div className="text-xs text-slate-500 mt-0.5">
              Certificate No: <strong className="font-mono text-slate-800 dark:text-slate-200">{certificate.certificateNumber}</strong>
            </div>
          </div>

          <div className="text-right text-xs text-slate-400">
            <div>Conducted:</div>
            <div className="font-medium text-slate-700 dark:text-slate-300">{certificate.searchDate}</div>
          </div>
        </div>

        {/* Big Status Banner */}
        <div
          className={`p-5 rounded-2xl border mb-6 flex items-center justify-between gap-4 ${
            isClear
              ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100"
              : "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-100"
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center ${
                isClear
                  ? "bg-emerald-600 text-white"
                  : "bg-amber-500 text-white"
              }`}
            >
              {isClear ? <CheckCircle2 className="w-7 h-7" /> : <AlertTriangle className="w-7 h-7" />}
            </div>
            <div>
              <div className="text-sm font-black uppercase tracking-wide">
                {isClear ? "Clear Title Guaranteed" : "Security Interest Registered"}
              </div>
              <div className="text-xs opacity-85 mt-0.5">
                {isClear
                  ? "No financial encumbrance recorded on the Australian PPSR register. Vehicle is clear to transfer."
                  : "Active finance or security agreement recorded against this vehicle."}
              </div>
            </div>
          </div>
        </div>

        {/* Vehicle Identity Details */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs mb-6">
          <div>
            <div className="text-slate-400 font-medium">VIN (17-chars)</div>
            <div className="font-mono font-bold text-slate-900 dark:text-slate-100 mt-0.5">{certificate.vin}</div>
          </div>
          <div>
            <div className="text-slate-400 font-medium">Make & Model</div>
            <div className="font-bold text-slate-900 dark:text-slate-100 mt-0.5">{certificate.make} {certificate.model}</div>
          </div>
          <div>
            <div className="text-slate-400 font-medium">Year of Mfr</div>
            <div className="font-bold text-slate-900 dark:text-slate-100 mt-0.5">{certificate.year}</div>
          </div>
          <div>
            <div className="text-slate-400 font-medium">Search Dealer</div>
            <div className="font-bold text-slate-900 dark:text-slate-100 mt-0.5 truncate">{certificate.searchConductedBy}</div>
          </div>
        </div>

        {/* NEVDIS Verification Badges */}
        <div className="space-y-3 mb-6">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
            NEVDIS Government Registry Verification:
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                <span className="font-medium">Stolen Vehicle Register:</span>
              </div>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                {certificate.nevdis.stolenStatus.replace(/_/g, " ")}
              </span>
            </div>

            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                <span className="font-medium">Written-Off Register (WOVR):</span>
              </div>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                {certificate.nevdis.writtenOffStatus.replace(/_/g, " ")}
              </span>
            </div>
          </div>
        </div>

        {/* Security Interests (if any) */}
        {certificate.securityInterests.length > 0 ? (
          <div className="mb-6 p-4 rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/50 dark:bg-amber-950/20 text-xs space-y-2">
            <div className="font-bold text-amber-800 dark:text-amber-300">Registered Security Interests:</div>
            {certificate.securityInterests.map((sec, idx) => (
              <div key={idx} className="p-2.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-1">
                <div>Secured Party: <strong>{sec.securedPartyName}</strong> ({sec.givingOfNoticeIdentifier})</div>
                <div>Rego No: <span className="font-mono">{sec.registrationNumber}</span></div>
                <div>Date Registered: {sec.registeredDate}</div>
              </div>
            ))}
          </div>
        ) : (
          <div className="mb-6 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 text-xs text-slate-500 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>PPSR registry search confirms zero security interests, chattel mortgages, or encumbrances registered against this VIN.</span>
          </div>
        )}

        {/* Legal Disclaimer */}
        <p className="text-[10px] text-slate-400 leading-relaxed border-t border-slate-100 dark:border-slate-800 pt-4 mb-6">
          {certificate.disclaimer}
        </p>

        {/* Actions */}
        <div className="flex items-center justify-between print:hidden">
          <button
            onClick={() => window.print()}
            className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-2 transition"
          >
            <Printer className="w-4 h-4" />
            <span>Print Official Certificate</span>
          </button>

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
