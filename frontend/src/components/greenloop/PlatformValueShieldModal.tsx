import React, { useState } from "react";
import {
  type PlatformMoatRecord,
  downloadEsgCertificatePdf,
  downloadTransitInsurancePdf,
} from "@/utils/platformMoat";

interface PlatformValueShieldModalProps {
  isOpen: boolean;
  onClose: () => void;
  moatRecord: PlatformMoatRecord;
}

export const PlatformValueShieldModal: React.FC<PlatformValueShieldModalProps> = ({
  isOpen,
  onClose,
  moatRecord,
}) => {
  const [downloadingEsg, setDownloadingEsg] = useState(false);
  const [downloadingIns, setDownloadingIns] = useState(false);

  if (!isOpen) return null;

  const handleDownloadEsg = async () => {
    setDownloadingEsg(true);
    try {
      await downloadEsgCertificatePdf(moatRecord);
    } catch (err) {
      console.error("Failed to download ESG PDF", err);
    } finally {
      setDownloadingEsg(false);
    }
  };

  const handleDownloadIns = async () => {
    setDownloadingIns(true);
    try {
      await downloadTransitInsurancePdf(moatRecord);
    } catch (err) {
      console.error("Failed to download Insurance PDF", err);
    } finally {
      setDownloadingIns(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="shield-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-xs overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-3xl my-auto overflow-hidden rounded-2xl bg-white shadow-2xl border border-steel-200 dark:border-steel-700 dark:bg-[#121f17] text-gray-900 dark:text-gray-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-[#123e25] via-[#1b5a37] to-[#123e25] px-5 py-4 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-emerald-400/20 border border-emerald-400/30 text-emerald-300 font-extrabold text-sm">
              2%
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 id="shield-modal-title" className="font-archivo text-base sm:text-lg font-bold text-white">
                  Why GreenLoop's 2% Fee Beats a "Cash Deal"
                </h3>
                <span className="rounded-md bg-amber-400/20 px-2 py-0.5 text-[10px] font-bold text-amber-300 border border-amber-400/30">
                  Anti-Leakage Shield
                </span>
              </div>
              <p className="text-xs text-emerald-100">
                The three things an off-platform WhatsApp deal can NEVER give you
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-full p-1.5 text-emerald-200 hover:bg-emerald-800 hover:text-white transition cursor-pointer"
          >
            <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>

        {/* Content Body */}
        <div className="p-4 sm:p-6 max-h-[80vh] overflow-y-auto space-y-5">
          {/* Top Value Banner */}
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-50/70 p-4 dark:bg-emerald-950/30 dark:border-emerald-800 text-xs text-gray-700 dark:text-gray-300 space-y-1.5">
            <div className="flex items-center gap-2 font-bold text-[#123e25] dark:text-emerald-300 text-sm">
              <span>💡</span>
              <span>"Bhai 2% commission bacha lete hain, WhatsApp pe direct karo?"</span>
            </div>
            <p className="leading-relaxed">
              In Indian construction salvage, dealing off-platform for cash seems tempting until things go wrong. GreenLoop's <strong>2% platform fee (₹{moatRecord.platformFeeRupees.toLocaleString("en-IN")})</strong> isn't a toll—it provides three essential protections no contractor can buy alone:
            </p>
          </div>

          {/* The 3 Core Moats Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Moat 1: Escrow Guarantee */}
            <div className="rounded-xl border border-gray-200 bg-gray-50/60 p-3.5 dark:border-steel-800 dark:bg-[#16271e] flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xl">🔒</span>
                  <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                    Two-Stage Escrow
                  </span>
                </div>
                <h4 className="font-archivo text-xs sm:text-sm font-bold text-gray-900 dark:text-white mt-2">
                  100% Payment Guarantee
                </h4>
                <p className="text-[11px] text-gray-600 dark:text-gray-400 mt-1 leading-snug">
                  In cash deals, buyers often cut 20%-40% after the truck is unloaded (<em>"Bhai maal me mitti thi"</em>). GreenLoop holds funds in escrow and releases strictly on electronic weighbridge &amp; photo evidence.
                </p>
              </div>
              <div className="mt-3 pt-2 border-t border-gray-200/60 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                ✓ Zero Unloading Defaults
              </div>
            </div>

            {/* Moat 2: Official Municipal ESG Certificate */}
            <div className="rounded-xl border border-emerald-300 bg-emerald-50/40 p-3.5 dark:border-emerald-800 dark:bg-emerald-950/20 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xl">📜</span>
                  <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[9px] font-bold text-blue-800 dark:bg-blue-950 dark:text-blue-300">
                    MCD Permit OC
                  </span>
                </div>
                <h4 className="font-archivo text-xs sm:text-sm font-bold text-gray-900 dark:text-white mt-2">
                  Municipal ESG Clearance
                </h4>
                <p className="text-[11px] text-gray-600 dark:text-gray-400 mt-1 leading-snug">
                  Under Delhi MCD and MoEFCC C&amp;D Waste Rules 2016, contractors must provide verified proof of recycling to secure their <strong>Building Occupancy Certificate (OC)</strong>. Cash deals leave zero audit trail.
                </p>
              </div>
              <div className="mt-3 pt-2 border-t border-emerald-200/60 flex items-center justify-between">
                <span className="text-[10px] font-bold text-emerald-800 dark:text-emerald-300">
                  {moatRecord.esgMetrics.carbonSavedTco2e} tCO₂e Saved
                </span>
                <button
                  type="button"
                  onClick={handleDownloadEsg}
                  disabled={downloadingEsg}
                  className="text-[10px] font-bold text-emerald-700 hover:underline dark:text-emerald-400"
                >
                  {downloadingEsg ? "..." : "Sample PDF ↓"}
                </button>
              </div>
            </div>

            {/* Moat 3: Transit Cargo Insurance */}
            <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-3.5 dark:border-blue-900/40 dark:bg-blue-950/20 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xl">🛡️</span>
                  <span className="rounded bg-purple-100 px-1.5 py-0.5 text-[9px] font-bold text-purple-800 dark:bg-purple-950 dark:text-purple-300">
                    Digit / ICICI
                  </span>
                </div>
                <h4 className="font-archivo text-xs sm:text-sm font-bold text-gray-900 dark:text-white mt-2">
                  ₹{moatRecord.orderValueRupees.toLocaleString("en-IN")} Cargo Cover
                </h4>
                <p className="text-[11px] text-gray-600 dark:text-gray-400 mt-1 leading-snug">
                  If the truck overturns, collides, or spills on National Highway 48, cash deals result in 100% total loss for the contractor. GreenLoop covers the full cargo value with 24x7 emergency claims.
                </p>
              </div>
              <div className="mt-3 pt-2 border-t border-blue-200/60 flex items-center justify-between">
                <span className="text-[10px] font-bold text-blue-800 dark:text-blue-300">
                  All-Risk Inland Cover
                </span>
                <button
                  type="button"
                  onClick={handleDownloadIns}
                  disabled={downloadingIns}
                  className="text-[10px] font-bold text-blue-700 hover:underline dark:text-blue-400"
                >
                  {downloadingIns ? "..." : "Policy PDF ↓"}
                </button>
              </div>
            </div>
          </div>

          {/* Side-by-Side Comparison Table */}
          <div className="rounded-xl border border-gray-200 overflow-hidden dark:border-steel-800 text-xs">
            <div className="bg-gray-100 p-2.5 font-bold text-gray-800 dark:bg-steel-800 dark:text-gray-200 flex items-center justify-between">
              <span>Risk &amp; Outcome Comparison</span>
              <span className="text-[10px] font-normal text-gray-500">Order Value: ₹{moatRecord.orderValueRupees.toLocaleString("en-IN")}</span>
            </div>

            <div className="divide-y divide-gray-100 dark:divide-steel-800">
              {moatRecord.cashDealRisks.map((r, i) => (
                <div key={i} className="p-3 grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs">
                  <div className="sm:col-span-4 font-bold text-gray-900 dark:text-white flex items-center gap-1.5">
                    <span className="size-1.5 rounded-full bg-amber-500" />
                    <span>{r.riskTitle}</span>
                  </div>
                  <div className="sm:col-span-4 text-red-700 dark:text-red-400 bg-red-50/60 p-2 rounded-lg dark:bg-red-950/20 text-[11px]">
                    <span className="font-bold block text-[10px] uppercase text-red-800">Direct Cash Deal (0% Fee):</span>
                    {r.cashOutcome}
                  </div>
                  <div className="sm:col-span-4 text-emerald-800 dark:text-emerald-300 bg-emerald-50/60 p-2 rounded-lg dark:bg-emerald-950/20 text-[11px]">
                    <span className="font-bold block text-[10px] uppercase text-emerald-900">GreenLoop Protected (2% Fee):</span>
                    {r.greenloopOutcome}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="border-t border-gray-200 bg-gray-50 px-5 py-3.5 dark:border-steel-700 dark:bg-[#16271e] flex flex-wrap items-center justify-between gap-2.5">
          <span className="text-xs text-gray-500 dark:text-gray-400">
            Platform Fee: <strong>₹{moatRecord.platformFeeRupees.toLocaleString("en-IN")} (2%)</strong> · Complete Legal, Insurance &amp; Permit Shield
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              id="download-esg-cert-btn"
              disabled={downloadingEsg}
              onClick={handleDownloadEsg}
              className="rounded-xl border border-emerald-600/40 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 px-3.5 py-1.5 text-xs font-bold transition dark:bg-emerald-950/60 dark:text-emerald-300"
            >
              <span>{downloadingEsg ? "Generating…" : "📜 Official ESG Certificate"}</span>
            </button>

            <button
              type="button"
              id="download-insurance-btn"
              disabled={downloadingIns}
              onClick={handleDownloadIns}
              className="rounded-xl border border-blue-600/40 bg-blue-50 hover:bg-blue-100 text-blue-900 px-3.5 py-1.5 text-xs font-bold transition dark:bg-blue-950/60 dark:text-blue-300"
            >
              <span>{downloadingIns ? "Generating…" : "🛡️ Transit Insurance Policy"}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-[#123e25] hover:bg-[#1a5533] text-white px-4 py-1.5 text-xs font-bold shadow-xs transition cursor-pointer dark:bg-emerald-700"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

