import { useState } from 'react';
import type { MaterialPassport } from '@shared/domain/types';
import {
  calculateNablValuationUplift,
  downloadNablLabCertificatePdf,
} from '@/utils/nablLabCertification';

interface NablCertificationCardProps {
  material: MaterialPassport;
  onRequestLabPickup?: () => void;
  onSimulateImmediateCertification?: () => void;
  canManage?: boolean;
}

export default function NablCertificationCard({
  material,
  onRequestLabPickup,
  onSimulateImmediateCertification,
  canManage = true,
}: NablCertificationCardProps) {
  const [downloading, setDownloading] = useState(false);
  const cert = material.nablCertification;
  const isSteel = (material.type || '').toLowerCase() === 'steel';
  const valuation = calculateNablValuationUplift({
    type: material.type,
    name: material.name,
    quantityT: material.quantityT,
    pricePerT: material.pricePerT,
  });

  const handleDownloadPdf = async () => {
    if (!cert) return;
    setDownloading(true);
    try {
      await downloadNablLabCertificatePdf(cert);
    } finally {
      setDownloading(false);
    }
  };

  // If already certified
  if (cert && cert.status === 'certified') {
    return (
      <div className="rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-emerald-500/5 via-steel-50/50 to-blue-500/5 p-4 sm:p-5 dark:border-emerald-500/20 dark:bg-emerald-950/10">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-steel-200/60 pb-3.5 dark:border-steel-800">
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm dark:bg-emerald-500">
              <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                <path d="m9 12 2 2 4-4" />
              </svg>
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="font-archivo text-sm font-bold text-ink-900 dark:text-white">
                  NABL Quality Certified · {cert.testStandard}
                </h4>
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                  IS 456 / IS 1786 Verified
                </span>
              </div>
              <p className="text-xs text-steel-500 dark:text-steel-400">
                Tested by {cert.labName} ({cert.labAccreditationNo})
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={downloading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-50 dark:bg-emerald-600 dark:hover:bg-emerald-700"
          >
            <span>📄</span>
            <span>{downloading ? 'Preparing PDF...' : 'Download NABL Certificate (PDF)'}</span>
          </button>
        </div>

        {/* Realized Price Uplift Banner */}
        <div className="mt-3.5 rounded-xl border border-emerald-500/20 bg-emerald-50/70 p-3 text-xs text-emerald-950 dark:border-emerald-500/10 dark:bg-emerald-950/30 dark:text-emerald-200">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-bold">💰 Realized Asking Price Uplift:</span>
              <span>₹{cert.unverifiedScrapPricePerT.toLocaleString('en-IN')}/t (Scrap Floor) → </span>
              <span className="font-bold text-emerald-700 dark:text-emerald-300">
                ₹{cert.certifiedStructuralPricePerT.toLocaleString('en-IN')}/t (+{cert.valueUpliftPercent}%)
              </span>
            </div>
            <div className="font-bold text-emerald-800 dark:text-emerald-300">
              Total Added Lot Value: +₹{cert.totalLotUpliftRupees.toLocaleString('en-IN')}
            </div>
          </div>
        </div>

        {/* Metrics Grid */}
        {isSteel && cert.rebarMetrics ? (
          <div className="mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-xl border border-steel-200/60 bg-white/80 p-2.5 dark:border-steel-800 dark:bg-steel-900/40">
              <span className="text-[10px] text-steel-500 dark:text-steel-400">0.2% Proof / Yield</span>
              <p className="font-archivo text-xs font-bold text-emerald-600 dark:text-emerald-400">
                {cert.rebarMetrics.yieldStressMpa} N/mm²
              </p>
              <span className="text-[9px] text-steel-400">IS 1786 Min: 500 N/mm²</span>
            </div>

            <div className="rounded-xl border border-steel-200/60 bg-white/80 p-2.5 dark:border-steel-800 dark:bg-steel-900/40">
              <span className="text-[10px] text-steel-500 dark:text-steel-400">Tensile Strength</span>
              <p className="font-archivo text-xs font-bold text-emerald-600 dark:text-emerald-400">
                {cert.rebarMetrics.tensileStrengthMpa} N/mm²
              </p>
              <span className="text-[9px] text-steel-400">IS 1786 Min: 565 N/mm²</span>
            </div>

            <div className="rounded-xl border border-steel-200/60 bg-white/80 p-2.5 dark:border-steel-800 dark:bg-steel-900/40">
              <span className="text-[10px] text-steel-500 dark:text-steel-400">Tensile/Yield Ratio</span>
              <p className="font-archivo text-xs font-bold text-emerald-600 dark:text-emerald-400">
                {cert.rebarMetrics.tensileYieldRatio.toFixed(2)}
              </p>
              <span className="text-[9px] text-steel-400">Min 1.10 (NCR Seismic)</span>
            </div>

            <div className="rounded-xl border border-steel-200/60 bg-white/80 p-2.5 dark:border-steel-800 dark:bg-steel-900/40">
              <span className="text-[10px] text-steel-500 dark:text-steel-400">180° Mandrel Bend</span>
              <p className="font-archivo text-xs font-bold text-emerald-600 dark:text-emerald-400">
                Pass (No Cracks)
              </p>
              <span className="text-[9px] text-steel-400">IS 1599 Compliant</span>
            </div>
          </div>
        ) : cert.aggregateMetrics ? (
          <div className="mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-xl border border-steel-200/60 bg-white/80 p-2.5 dark:border-steel-800 dark:bg-steel-900/40">
              <span className="text-[10px] text-steel-500 dark:text-steel-400">Crushing Value (ACV)</span>
              <p className="font-archivo text-xs font-bold text-emerald-600 dark:text-emerald-400">
                {cert.aggregateMetrics.crushingValuePercent}%
              </p>
              <span className="text-[9px] text-steel-400">IS 383 Max: 30%</span>
            </div>

            <div className="rounded-xl border border-steel-200/60 bg-white/80 p-2.5 dark:border-steel-800 dark:bg-steel-900/40">
              <span className="text-[10px] text-steel-500 dark:text-steel-400">Impact Value (AIV)</span>
              <p className="font-archivo text-xs font-bold text-emerald-600 dark:text-emerald-400">
                {cert.aggregateMetrics.impactValuePercent}%
              </p>
              <span className="text-[9px] text-steel-400">IS 383 Max: 30%</span>
            </div>

            <div className="rounded-xl border border-steel-200/60 bg-white/80 p-2.5 dark:border-steel-800 dark:bg-steel-900/40">
              <span className="text-[10px] text-steel-500 dark:text-steel-400">Water Absorption</span>
              <p className="font-archivo text-xs font-bold text-emerald-600 dark:text-emerald-400">
                {cert.aggregateMetrics.waterAbsorptionPercent}%
              </p>
              <span className="text-[9px] text-steel-400">Max: 5.0%</span>
            </div>

            <div className="rounded-xl border border-steel-200/60 bg-white/80 p-2.5 dark:border-steel-800 dark:bg-steel-900/40">
              <span className="text-[10px] text-steel-500 dark:text-steel-400">Specific Gravity</span>
              <p className="font-archivo text-xs font-bold text-emerald-600 dark:text-emerald-400">
                {cert.aggregateMetrics.specificGravity}
              </p>
              <span className="text-[9px] text-steel-400">Min: 2.40</span>
            </div>
          </div>
        ) : null}

        {/* Legal Indemnity Footer */}
        <div className="mt-3 flex items-start gap-2 text-[11px] text-steel-600 dark:text-steel-400">
          <span className="shrink-0 text-emerald-600">⚖️</span>
          <span>
            <strong>Legal Indemnity Active:</strong> Meets IS 456:2000 Cl. 5.6 and IS 1786. Full protection from criminal negligence under Sec 304A IPC / Sec 106 BNS for consulting structural engineers.
          </span>
        </div>
      </div>
    );
  }

  // If sample pickup requested / in progress
  if (cert && cert.status === 'pickup_requested') {
    return (
      <div className="rounded-2xl border border-amber-500/40 bg-amber-50/50 p-4 dark:border-amber-500/20 dark:bg-amber-950/20">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-xl bg-amber-500 text-white shadow-sm">
              <svg className="size-5 animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 12a9 9 0 1 1-6.219-8.56" />
              </svg>
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="font-archivo text-sm font-bold text-ink-900 dark:text-white">
                  NABL Sample Pickup Scheduled
                </h4>
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                  Lab Tech Dispatched
                </span>
              </div>
              <p className="text-xs text-steel-600 dark:text-steel-400">
                {cert.labName} · Scheduled: {cert.scheduledPickupDate || 'Within 24-48 hrs'} · Barcode: {cert.sample?.chainOfCustodyBarcode}
              </p>
            </div>
          </div>

          {canManage && onSimulateImmediateCertification && (
            <button
              type="button"
              onClick={onSimulateImmediateCertification}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700"
            >
              <span>⚡</span>
              <span>Fast-Forward Lab Test (Demo)</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  // If uncertified: The 1-Click "Quality Certified" Lab Sample Pickup Banner
  return (
    <div className="rounded-2xl border border-amber-500/30 bg-gradient-to-br from-amber-500/10 via-steel-50/40 to-emerald-500/5 p-4 sm:p-5 dark:border-amber-500/20 dark:bg-steel-900/30">
      <div className="flex flex-col gap-3.5 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="flex size-7 items-center justify-center rounded-lg bg-amber-500/20 text-amber-700 dark:text-amber-300 font-bold text-xs">
              🧪
            </span>
            <h4 className="font-archivo text-sm font-bold text-ink-900 dark:text-white">
              NABL-Accredited Lab Test &amp; IS Code Certification
            </h4>
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
              ₹800 Flat Fee
            </span>
          </div>

          <p className="text-xs text-steel-600 dark:text-steel-300 leading-relaxed max-w-2xl">
            Under <strong>IS 456:2000</strong> and <strong>IS 1786</strong>, structural engineers face engineering license revocation and criminal negligence charges under Sec 304A IPC if unverified rebar cracks. Without a certified test report, this material is forced to sell at the scrap floor rate of <strong>₹{valuation.unverifiedScrapPricePerT.toLocaleString('en-IN')}/t</strong>.
          </p>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-steel-500 dark:text-steel-400 pt-1">
            <span className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
              <span>✓</span> Partnered with Shriram Institute (NABL TC-5421) &amp; NTH Ghaziabad
            </span>
            <span className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
              <span>✓</span> Lab tech collects 3 rebar cut pieces on-site
            </span>
            <span className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
              <span>✓</span> Official NABL Test Certificate PDF attached
            </span>
          </div>
        </div>

        {canManage && onRequestLabPickup && (
          <button
            type="button"
            onClick={onRequestLabPickup}
            className="shrink-0 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-[#164b2d] px-4 py-2.5 text-xs font-bold text-white shadow-md transition hover:from-emerald-500 hover:to-[#22633e] active:scale-98"
          >
            <span>🔬</span>
            <span>Request Lab Pickup (₹800)</span>
          </button>
        )}
      </div>

      {/* Economic Uplift Comparison Box */}
      <div className="mt-3.5 rounded-xl border border-steel-200/80 bg-white/90 p-3 text-xs dark:border-steel-800 dark:bg-steel-900/60">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-center">
          <div className="p-2 rounded-lg bg-steel-50 dark:bg-steel-800/50">
            <span className="text-[10px] text-steel-500 dark:text-steel-400">Current Unverified Floor</span>
            <p className="font-archivo text-sm font-bold text-slate-800 dark:text-slate-200">
              ₹{valuation.unverifiedScrapPricePerT.toLocaleString('en-IN')}/t
            </p>
            <span className="text-[9px] text-steel-400">Furnace melting scrap</span>
          </div>

          <div className="p-2 rounded-lg bg-emerald-50/60 dark:bg-emerald-950/30">
            <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-medium">Certified Fe-500D Rate</span>
            <p className="font-archivo text-sm font-bold text-emerald-700 dark:text-emerald-300">
              ₹{valuation.certifiedStructuralPricePerT.toLocaleString('en-IN')}/t
            </p>
            <span className="text-[9px] text-emerald-600 dark:text-emerald-400">+{valuation.valueUpliftPercent}% structural value</span>
          </div>

          <div className="p-2 rounded-lg bg-emerald-600 text-white shadow-xs">
            <span className="text-[10px] opacity-90">Net Value Added (Lot)</span>
            <p className="font-archivo text-sm font-bold">
              +₹{valuation.totalLotUpliftRupees.toLocaleString('en-IN')}
            </p>
            <span className="text-[9px] opacity-80">{valuation.roiMultiplier}x ROI on ₹800 test</span>
          </div>
        </div>
      </div>
    </div>
  );
}
