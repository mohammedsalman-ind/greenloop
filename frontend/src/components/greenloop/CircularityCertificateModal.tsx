import React, { useState } from "react";
import {
  generateCircularityStatement,
  downloadCircularityCertificatePdf,
  type CircularityCertificateStatement,
} from "@/utils/corporateCompliance";

interface CircularityCertificateModalProps {
  isOpen: boolean;
  onClose: () => void;
  bookingId: string;
  projectName?: string;
  projectLocation?: string;
  developerOrContractor?: string;
  materialType?: string;
  materialName?: string;
  quantityTonnes: number;
  orderValueRupees?: number;
  completedAt?: string;
}

export const CircularityCertificateModal: React.FC<CircularityCertificateModalProps> = ({
  isOpen,
  onClose,
  bookingId,
  projectName,
  projectLocation,
  developerOrContractor,
  materialType,
  materialName,
  quantityTonnes,
  orderValueRupees,
  completedAt,
}) => {
  const [downloading, setDownloading] = useState(false);

  if (!isOpen) return null;

  const statement: CircularityCertificateStatement = generateCircularityStatement({
    bookingId,
    projectName: projectName || "GreenLoop Deconstruction Project",
    projectLocation,
    developerOrContractor,
    materialType: materialType || "concrete",
    materialName: materialName || "Salvaged Material",
    tonnesT: quantityTonnes,
    orderValueRupees,
    completedAt,
  });

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadCircularityCertificatePdf(statement);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
    >
      <div className="relative max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-emerald-300 bg-white shadow-2xl dark:border-emerald-800 dark:bg-[#0f1a14]">
        {/* Certificate Frame: Gold & Forest Green Header */}
        <div className="relative border-b-2 border-amber-400 bg-gradient-to-r from-emerald-950 via-emerald-900 to-emerald-950 px-6 py-5 text-white">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-amber-400/20 text-lg font-bold text-amber-300 ring-2 ring-amber-400/50">
                🏛️
              </span>
              <div>
                <span className="text-[10px] font-bold tracking-widest uppercase text-amber-300">
                  Government of India · MoEFCC C&amp;D Rules 2016 Compliant
                </span>
                <h3 className="font-archivo text-base font-bold sm:text-lg">
                  Official GreenLoop Circularity &amp; MCD Certificate
                </h3>
              </div>
            </div>

            <div className="text-right">
              <span className="rounded bg-emerald-800/80 px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-200">
                {statement.certificateId}
              </span>
              <p className="mt-0.5 text-[10px] text-emerald-300/80">
                Issued: {new Date(statement.issuedAt).toLocaleDateString("en-IN")}
              </p>
            </div>
          </div>
        </div>

        {/* Certificate Body */}
        <div className="p-6 space-y-5">
          {/* Official Required Legal Quote Box */}
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-5 shadow-xs dark:border-emerald-900/60 dark:bg-emerald-950/30">
            <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-900 dark:text-emerald-200 uppercase tracking-wide">
              <span>📜</span>
              <span>Official Circularity Certification Statement</span>
            </div>
            <p className="mt-2.5 font-serif text-base leading-relaxed font-semibold text-slate-900 dark:text-slate-100 italic">
              "{statement.officialStatementText}"
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-emerald-800 dark:text-emerald-300">
              <span className="inline-flex items-center gap-1 font-semibold">
                <span>✓</span> Recognized by Municipal Corporation of Delhi (MCD) &amp; DPCC
              </span>
              <span>·</span>
              <span>Zero Ghazipur/Okhla Landfill Dumping</span>
            </div>
          </div>

          {/* 3 Core Impact Metric Tiles */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-emerald-200 bg-white p-3.5 shadow-2xs dark:border-emerald-900/50 dark:bg-[#14231a]">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Landfill Diversion
              </span>
              <p className="mt-1 font-archivo text-2xl font-black text-emerald-700 dark:text-emerald-400">
                {statement.divertedTonnes.toFixed(1)} MT
              </p>
              <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                {statement.landfillSpacePreservedM3} m³ airspace saved from overflowing dumpsites
              </p>
            </div>

            <div className="rounded-xl border border-emerald-200 bg-white p-3.5 shadow-2xs dark:border-emerald-900/50 dark:bg-[#14231a]">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                CO2 Emissions Avoided
              </span>
              <p className="mt-1 font-archivo text-2xl font-black text-emerald-700 dark:text-emerald-400">
                {statement.carbonSavedTco2e.toFixed(1)} tCO2e
              </p>
              <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                Embodied carbon eliminated vs virgin raw production
              </p>
            </div>

            <div className="rounded-xl border border-emerald-200 bg-white p-3.5 shadow-2xs dark:border-emerald-900/50 dark:bg-[#14231a]">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Virgin Mining Displaced
              </span>
              <p className="mt-1 font-archivo text-2xl font-black text-emerald-700 dark:text-emerald-400">
                {statement.virginStoneMiningDisplacedT.toFixed(1)} MT
              </p>
              <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                Displaced raw quarry mining &amp; riverbed extraction
              </p>
            </div>
          </div>

          {/* Builder Value Propositions: Fine Shield & Green Ratings */}
          <div className="grid gap-3 sm:grid-cols-2 text-xs">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-900/60">
              <p className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <span>🛡️</span>
                <span>DPCC &amp; MCD Pollution Fine Shield</span>
              </p>
              <p className="mt-1 text-slate-600 dark:text-slate-400">
                Exempts developer from <strong>₹5,00,000 work-stop orders</strong> under Section 15 of EPA 1986. Verified digital chain of custody accepted by MCD building inspectors for Occupancy Certificate (OC).
              </p>
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 dark:border-amber-900/40 dark:bg-amber-950/20">
              <p className="font-bold text-amber-950 dark:text-amber-200 flex items-center gap-1.5">
                <span>🏅</span>
                <span>LEED India &amp; IGBC Bonus FAR</span>
              </p>
              <p className="mt-1 text-amber-900/80 dark:text-amber-300">
                Directly unlocks <strong>MR Credit 2 &amp; MR Credit 4</strong> for Green Building certification, qualifying developers for <strong>5%–10% bonus Floor Area Ratio (FAR)</strong> and property tax rebates.
              </p>
            </div>
          </div>

          {/* Verification Hash & Cryptographic Trail */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <span className="font-mono truncate max-w-[400px]">
                {statement.verificationHash}
              </span>
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                ✓ Cryptographically Sealed &amp; Verifiable
              </span>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/80 px-6 py-4 dark:border-slate-800 dark:bg-slate-900/80">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            <span>Free individual certificate provided for every completed GreenLoop transaction.</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleDownload}
              disabled={downloading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-800 disabled:opacity-50"
            >
              <span>📄</span>
              <span>{downloading ? "Generating PDF…" : "Download Official PDF Certificate (Free)"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

