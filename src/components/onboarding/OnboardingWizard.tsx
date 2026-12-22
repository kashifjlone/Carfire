"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Building2,
  MapPin,
  Globe,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  Loader2,
  Sparkles,
  FileSpreadsheet,
} from "lucide-react";
import { completeDealershipOnboardingAction, type OnboardingResult } from "@/lib/onboarding/actions";
import { isReservedSubdomain, isValidAustralianAbn, normaliseSubdomainSlug } from "@/lib/onboarding/abn";
import { TurnstileWidget } from "@/components/security/TurnstileWidget";

export function OnboardingWizard() {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState("");

  // Step 1: Dealership & ABN
  const [dealershipName, setDealershipName] = useState("");
  const [abn, setAbn] = useState("");
  const [principalName, setPrincipalName] = useState("");
  const [email, setEmail] = useState("");
  const [ownerPassword, setOwnerPassword] = useState("");
  const [phone, setPhone] = useState("");

  // Step 2: Primary Branch & Licence
  const [branchName, setBranchName] = useState("Main Showroom");
  const [state, setState] = useState<"NSW" | "VIC" | "QLD" | "SA" | "WA" | "TAS" | "ACT" | "NT">("NSW");
  const [licenceNumber, setLicenceNumber] = useState("");
  const [streetAddress, setStreetAddress] = useState("");

  // Step 3: Subdomain & Plan
  const [subdomain, setSubdomain] = useState("");
  const [plan, setPlan] = useState<"starter" | "growth" | "scale">("growth");

  const [provisioned, setProvisioned] = useState<OnboardingResult["provisioned"] | null>(null);

  const abnCleanDigits = abn.replace(/[\s-]/g, "");
  const abnLooksValid = abnCleanDigits.length === 11 && isValidAustralianAbn(abn);
  const normalisedSubdomain = normaliseSubdomainSlug(subdomain);
  const subdomainReserved = normalisedSubdomain.length > 0 && isReservedSubdomain(normalisedSubdomain);

  const handleStep1Next = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    if (!abnLooksValid) {
      setErrorMessage("Please enter a valid 11-digit Australian Business Number (e.g. 51 824 753 556).");
      return;
    }
    if (ownerPassword.trim().length < 8) {
      setErrorMessage("Please set an owner login password of at least 8 characters.");
      return;
    }
    if (!subdomain && dealershipName) {
      setSubdomain(normaliseSubdomainSlug(dealershipName));
    }
    setStep(2);
  };

  const handleStep2Next = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    if (!licenceNumber.trim() || !streetAddress.trim()) {
      setErrorMessage("Please enter your Motor Dealer / LMCT licence number and yard street address.");
      return;
    }
    setStep(3);
  };

  const handleLaunch = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setIsSubmitting(true);

    const res = await completeDealershipOnboardingAction({
      dealershipName,
      abn,
      principalName,
      email,
      phone,
      branchName,
      state,
      licenceNumber,
      streetAddress,
      subdomain: normalisedSubdomain,
      plan,
      ownerPassword: ownerPassword.trim(),
      turnstileToken,
    });

    setIsSubmitting(false);

    if (!res.success || !res.provisioned) {
      setErrorMessage(res.error || "Failed to provision dealership workspace.");
      return;
    }

    setProvisioned(res.provisioned);
    setStep(4);
  };

  return (
    <div className="max-w-3xl mx-auto">
      {/* Progress Stepper (Steps 1-3) */}
      {step <= 3 && (
        <div className="grid grid-cols-3 gap-3 mb-8">
          {[
            { num: 1, title: "Business & ABN", icon: Building2 },
            { num: 2, title: "Branch & Licence", icon: MapPin },
            { num: 3, title: "Subdomain & Launch", icon: Globe },
          ].map((item) => {
            const Icon = item.icon;
            const active = step === item.num;
            const done = step > item.num;
            return (
              <div
                key={item.num}
                className={`p-3.5 rounded-2xl border transition flex items-center gap-3 ${
                  active
                    ? "bg-blue-50 dark:bg-blue-950/40 border-blue-500 text-blue-700 dark:text-blue-300"
                    : done
                    ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-400 text-emerald-700 dark:text-emerald-300"
                    : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-400"
                }`}
              >
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 font-bold text-xs ${
                    active
                      ? "bg-blue-600 text-white"
                      : done
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-500"
                  }`}
                >
                  {done ? <CheckCircle2 className="w-4 h-4" /> : <Icon className="w-4 h-4" />}
                </div>
                <div className="hidden sm:block">
                  <div className="text-[10px] uppercase font-bold opacity-75">Step {item.num}</div>
                  <div className="text-xs font-extrabold">{item.title}</div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl">
        {/* STEP 1: Business & ATO ABN */}
        {step === 1 && (
          <form onSubmit={handleStep1Next} className="space-y-5">
            <div>
              <h2 className="text-xl font-black tracking-tight">1. Dealership Entity &amp; ABN</h2>
              <p className="text-xs text-slate-500 mt-1">
                Verified Australian ABN is required for 10% GST Tax Invoices and auDA `.com.au` readiness.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Registered Dealership / Trading Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Parramatta Prestige Motors"
                  value={dealershipName}
                  onChange={(e) => setDealershipName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="sm:col-span-2">
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold">Australian Business Number (ABN) *</label>
                  {abnCleanDigits.length > 0 && (
                    <span
                      className={`text-[11px] font-bold ${
                        abnLooksValid ? "text-emerald-600" : "text-amber-600"
                      }`}
                    >
                      {abnLooksValid ? "✓ Valid ATO ABN Checksum" : "Enter 11-digit valid ABN"}
                    </span>
                  )}
                </div>
                <input
                  type="text"
                  required
                  placeholder="e.g. 51 824 753 556"
                  value={abn}
                  onChange={(e) => setAbn(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Dealer Principal Full Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Craig Evans"
                  value={principalName}
                  onChange={(e) => setPrincipalName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Australian Mobile / Phone *</label>
                <input
                  type="tel"
                  required
                  placeholder="0412 345 678"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Business Email (Login ID) *</label>
                <input
                  type="email"
                  required
                  placeholder="craig@parramattamotors.com.au"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Owner Login Password (min 8 chars) *
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  placeholder="Create a secure password"
                  value={ownerPassword}
                  onChange={(e) => setOwnerPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <TurnstileWidget
              onToken={setTurnstileToken}
              onExpire={() => setTurnstileToken("")}
            />

            {errorMessage && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm transition flex items-center gap-2 shadow-sm"
              >
                <span>Next: Branch &amp; Licence</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        )}

        {/* STEP 2: Primary Branch & Motor Dealer Licence */}
        {step === 2 && (
          <form onSubmit={handleStep2Next} className="space-y-5">
            <div>
              <h2 className="text-xl font-black tracking-tight">2. Primary Yard Branch &amp; Licence</h2>
              <p className="text-xs text-slate-500 mt-1">
                Your Motor Dealer / LMCT licence number is automatically displayed in your storefront header &amp; windscreen cards.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Primary Branch Name *</label>
                <input
                  type="text"
                  required
                  value={branchName}
                  onChange={(e) => setBranchName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">State / Territory *</label>
                <select
                  aria-label="Jurisdiction State"
                  value={state}
                  onChange={(e) =>
                    setState(e.target.value as "NSW" | "VIC" | "QLD" | "SA" | "WA" | "TAS" | "ACT" | "NT")
                  }
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="NSW">NSW (New South Wales)</option>
                  <option value="VIC">VIC (Victoria)</option>
                  <option value="QLD">QLD (Queensland)</option>
                  <option value="WA">WA (Western Australia)</option>
                  <option value="SA">SA (South Australia)</option>
                  <option value="TAS">TAS (Tasmania)</option>
                  <option value="ACT">ACT (Australian Capital Territory)</option>
                  <option value="NT">NT (Northern Territory)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  {state === "VIC" ? "LMCT Licence Number *" : "Motor Dealer Licence Number *"}
                </label>
                <input
                  type="text"
                  required
                  placeholder={state === "VIC" ? "e.g. 11223" : "e.g. MD089123"}
                  value={licenceNumber}
                  onChange={(e) => setLicenceNumber(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono uppercase rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Yard Street Address *</label>
                <input
                  type="text"
                  required
                  placeholder="184 Parramatta Rd, Auburn NSW 2144"
                  value={streetAddress}
                  onChange={(e) => setStreetAddress(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <TurnstileWidget
              onToken={setTurnstileToken}
              onExpire={() => setTurnstileToken("")}
            />

            {errorMessage && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            <div className="pt-2 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back</span>
              </button>
              <button
                type="submit"
                className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm transition flex items-center gap-2 shadow-sm"
              >
                <span>Next: Subdomain &amp; Plan</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        )}

        {/* STEP 3: Storefront Subdomain & Plan */}
        {step === 3 && (
          <form onSubmit={handleLaunch} className="space-y-5">
            <div>
              <h2 className="text-xl font-black tracking-tight">3. Choose Subdomain &amp; Launch Trial</h2>
              <p className="text-xs text-slate-500 mt-1">
                Hosted in Sydney (`ap-southeast-2`). You can attach your custom `.com.au` domain anytime in Admin.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Platform Subdomain *</label>
              <div className="flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 overflow-hidden focus-within:ring-2 focus-within:ring-blue-500">
                <input
                  type="text"
                  required
                  placeholder="parramatta-motors"
                  value={subdomain}
                  onChange={(e) => setSubdomain(e.target.value)}
                  className="flex-1 px-3.5 py-2.5 text-sm font-mono bg-transparent focus:outline-none"
                />
                <span className="px-3.5 py-2.5 text-xs font-mono font-bold text-slate-500 bg-slate-100 dark:bg-slate-900 border-l border-slate-200 dark:border-slate-700">
                  .carfire.com.au
                </span>
              </div>
              {subdomainReserved && (
                <p className="text-xs text-rose-600 font-semibold mt-1">
                  Reserved subdomain (ADR-12) — please choose your dealership name.
                </p>
              )}
              {normalisedSubdomain && !subdomainReserved && (
                <p className="text-xs text-emerald-600 font-semibold mt-1">
                  Live URL preview: https://{normalisedSubdomain}.carfire.com.au
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold mb-2">14-Day Cardless Free Trial Plan</label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  { id: "starter" as const, name: "Starter", price: "A$199/mo", cars: "Up to 25 cars" },
                  { id: "growth" as const, name: "Growth", price: "A$349/mo", cars: "Up to 50 cars" },
                  { id: "scale" as const, name: "Scale", price: "A$549/mo", cars: "Up to 100 cars" },
                ].map((tier) => (
                  <button
                    key={tier.id}
                    type="button"
                    onClick={() => setPlan(tier.id)}
                    className={`p-3.5 rounded-2xl border text-left transition ${
                      plan === tier.id
                        ? "border-blue-600 bg-blue-50 dark:bg-blue-950/40 ring-2 ring-blue-500/30"
                        : "border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                    }`}
                  >
                    <div className="text-xs font-extrabold">{tier.name}</div>
                    <div className="text-base font-black text-blue-600 mt-0.5">{tier.price}</div>
                    <div className="text-[11px] text-slate-500">{tier.cars} • Unlimited staff</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-500 flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                Privacy Act APP 8: Your dealership data is hosted on enterprise cloud infrastructure in Sydney (`ap-southeast-2`) with Row-Level Security isolation.
              </span>
            </div>

            <TurnstileWidget
              onToken={setTurnstileToken}
              onExpire={() => setTurnstileToken("")}
            />

            {errorMessage && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            <div className="pt-2 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back</span>
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm transition flex items-center gap-2 shadow-md disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Provisioning Workspace...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>Launch Dealership Workspace</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}

        {/* STEP 4: Provisioned Success */}
        {step === 4 && provisioned && (
          <div className="text-center space-y-6 py-4">
            <div className="w-16 h-16 rounded-3xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-9 h-9" />
            </div>

            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-emerald-600">
                Tenant Provisioned • RLS Isolated
              </div>
              <h2 className="text-2xl font-black tracking-tight mt-1">
                Welcome Aboard, {provisioned.dealershipName}!
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                14-Day Cardless Free Trial active until <strong>{provisioned.trialEndsAt}</strong>.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs">
              <div>
                <div className="text-slate-400 font-medium">Verified ABN</div>
                <div className="font-mono font-bold mt-0.5">{provisioned.formattedAbn}</div>
              </div>
              <div>
                <div className="text-slate-400 font-medium">Statutory Licence</div>
                <div className="font-mono font-bold mt-0.5">{provisioned.licenceBadge}</div>
              </div>
              <div>
                <div className="text-slate-400 font-medium">Storefront Subdomain</div>
                <div className="font-mono font-bold text-blue-600 mt-0.5 truncate">
                  {provisioned.subdomainUrl}
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <Link
                href="/login"
                className="w-full sm:w-auto px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm transition flex items-center justify-center gap-2"
              >
                <span>Sign In as Dealership Owner</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/admin/import"
                className="w-full sm:w-auto px-5 py-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-bold text-sm transition flex items-center justify-center gap-2"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Import Stock CSV</span>
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
