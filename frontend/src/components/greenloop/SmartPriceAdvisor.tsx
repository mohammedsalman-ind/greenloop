import { useState, useMemo } from "react";
import { useGreenLoopStore } from "@/store/GreenLoopStore.helpers";
import { materialTypeLabel } from "@/utils";
import {
  calculateSmartPriceAdvice,
  type SmartPriceAdvisorResult,
} from "@shared/domain/smartPriceAdvisor";
import type { MaterialGrade, MaterialCondition } from "@shared/domain/types";

interface SmartPriceAdvisorProps {
  initialMaterialId?: string;
  onApplyPrice?: (materialId: string, pricePerT: number) => void;
  compact?: boolean;
}

export default function SmartPriceAdvisor({
  initialMaterialId,
  onApplyPrice,
  compact = false,
}: SmartPriceAdvisorProps) {
  const { dataset, updateMaterialAction } = useGreenLoopStore();

  const providerMaterials = useMemo(() => {
    return dataset.materials.filter((m) => m.listingStatus !== "archived");
  }, [dataset.materials]);

  // Selected existing material or custom
  const [selectedMaterialId, setSelectedMaterialId] = useState<string>(
    initialMaterialId || (providerMaterials[0]?.id ?? "custom")
  );

  const selectedMaterial = useMemo(() => {
    return providerMaterials.find((m) => m.id === selectedMaterialId);
  }, [providerMaterials, selectedMaterialId]);

  // Custom inputs (used if 'custom' selected or prepopulated from selected material)
  const [customType, setCustomType] = useState<string>(selectedMaterial?.type || "concrete");
  const [customGrade, setCustomGrade] = useState<MaterialGrade>(selectedMaterial?.grade || "A");
  const [customCondition, setCustomCondition] = useState<MaterialCondition>(selectedMaterial?.condition || "good");
  const [customQty, setCustomQty] = useState<number>(selectedMaterial?.quantityT || 15);
  const [distanceKm, setDistanceKm] = useState<number>(25);
  const [appliedSuccess, setAppliedSuccess] = useState<string | null>(null);
  const [isApplying, setIsApplying] = useState(false);

  // When selection changes, sync form
  const handleSelectMaterial = (id: string) => {
    setSelectedMaterialId(id);
    setAppliedSuccess(null);
    if (id !== "custom") {
      const mat = providerMaterials.find((m) => m.id === id);
      if (mat) {
        setCustomType(mat.type);
        setCustomGrade(mat.grade || "A");
        setCustomCondition(mat.condition || "good");
        setCustomQty(mat.quantityT || 10);
      }
    }
  };

  // Run Smart Price Advisor calculation
  const advice: SmartPriceAdvisorResult = useMemo(() => {
    const effectiveType = selectedMaterial ? selectedMaterial.type : customType;
    const effectiveGrade = selectedMaterial ? (selectedMaterial.grade || "A") : customGrade;
    const effectiveCondition = selectedMaterial ? (selectedMaterial.condition || "good") : customCondition;
    const effectiveQty = selectedMaterial ? selectedMaterial.quantityT : customQty;

    return calculateSmartPriceAdvice(
      {
        materialType: effectiveType,
        grade: effectiveGrade,
        condition: effectiveCondition,
        quantityT: effectiveQty,
        distanceKm,
        materialId: selectedMaterial?.id,
      },
      dataset
    );
  }, [selectedMaterial, customType, customGrade, customCondition, customQty, distanceKm, dataset]);

  // Apply suggested price directly to listing
  const handleApplyPrice = async (priceToApply: number) => {
    if (!selectedMaterial) return;
    setIsApplying(true);
    try {
      const ok = await updateMaterialAction(selectedMaterial.id, {
        type: selectedMaterial.type,
        quantityT: selectedMaterial.quantityT,
        condition: selectedMaterial.condition,
        grade: selectedMaterial.grade,
        surveyNotes: selectedMaterial.surveyNotes || "",
        pricePerT: priceToApply,
        availableFrom: selectedMaterial.availableFrom || null,
        allowNegotiation: selectedMaterial.allowNegotiation,
        isQuickPublished: selectedMaterial.isQuickPublished,
      });
      if (ok !== false) {
        setAppliedSuccess(`Price updated to ₹${priceToApply.toLocaleString("en-IN")}/tonne on ${selectedMaterial.name || selectedMaterial.type}!`);
        if (onApplyPrice) onApplyPrice(selectedMaterial.id, priceToApply);
      }
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <div className={`rounded-2xl border border-steel-200 bg-white p-5 shadow-xs dark:border-steel-800 dark:bg-[#121f16] ${compact ? "p-4" : "p-6"}`}>
      {/* Header */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-steel-100 pb-4 dark:border-steel-800">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400 font-bold text-lg">
            💡
          </span>
          <div>
            <h2 className="font-archivo text-lg font-bold tracking-tight text-ink-900 dark:text-white sm:text-xl">
              Smart Price Advisor
            </h2>
            <p className="text-xs text-steel-500 dark:text-steel-400">
              Defensible selling-price ranges derived from real CPWD DSR market rates, platform comps, and buyer demand.
            </p>
          </div>
        </div>

        {/* Material Selector */}
        <div className="flex items-center gap-2">
          <label htmlFor="price-advisor-mat-select" className="text-xs font-semibold text-steel-500 dark:text-steel-400">
            Evaluating:
          </label>
          <select
            id="price-advisor-mat-select"
            value={selectedMaterialId}
            onChange={(e) => handleSelectMaterial(e.target.value)}
            className="rounded-xl border border-steel-300 bg-white px-3 py-1.5 text-xs font-semibold text-ink-900 shadow-2xs focus:border-emerald-500 focus:outline-none dark:border-steel-700 dark:bg-[#15251b] dark:text-white"
          >
            {providerMaterials.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name || materialTypeLabel(m.type)} ({m.quantityT}t · {m.pricePerT ? `₹${m.pricePerT}/t` : "Unpriced"})
              </option>
            ))}
            <option value="custom">⚙️ Custom Material Parameters...</option>
          </select>
        </div>
      </div>

      {appliedSuccess && (
        <div role="status" className="mb-5 flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900 dark:border-emerald-500/20 dark:bg-emerald-950/30 dark:text-emerald-300">
          <span className="flex items-center gap-2">
            <span>✅</span> {appliedSuccess}
          </span>
          <button
            type="button"
            onClick={() => setAppliedSuccess(null)}
            className="text-xs font-bold text-emerald-700 underline dark:text-emerald-400"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Input Parameters Controls */}
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4 rounded-xl border border-steel-100 bg-[#fbfbf9] p-3.5 dark:border-steel-800 dark:bg-[#15241b]">
        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-steel-500 dark:text-steel-400">
            Material Type
          </label>
          {selectedMaterial ? (
            <p className="mt-1 font-archivo text-xs font-bold capitalize text-ink-900 dark:text-white">
              {materialTypeLabel(selectedMaterial.type)}
            </p>
          ) : (
            <select
              value={customType}
              onChange={(e) => setCustomType(e.target.value)}
              className="mt-1 w-full rounded-lg border border-steel-300 bg-white px-2 py-1 text-xs dark:border-steel-700 dark:bg-[#111e16] dark:text-white"
            >
              <option value="concrete">Concrete / Aggregate</option>
              <option value="steel">Structural Steel / Rebar</option>
              <option value="brick">Burnt Clay Brick</option>
              <option value="timber">Structural Timber</option>
              <option value="glass">Architectural Glass</option>
              <option value="plasterboard">Gypsum Plasterboard</option>
              <option value="custom_unregistered">Other Unregistered Material</option>
            </select>
          )}
        </div>

        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-steel-500 dark:text-steel-400">
            Quality Grade
          </label>
          {selectedMaterial ? (
            <p className="mt-1 font-archivo text-xs font-bold text-ink-900 dark:text-white">
              Grade {selectedMaterial.grade || "A"}
            </p>
          ) : (
            <select
              value={customGrade}
              onChange={(e) => setCustomGrade(e.target.value as MaterialGrade)}
              className="mt-1 w-full rounded-lg border border-steel-300 bg-white px-2 py-1 text-xs dark:border-steel-700 dark:bg-[#111e16] dark:text-white"
            >
              <option value="A">Grade A (Structural / Certified)</option>
              <option value="B">Grade B (Secondary Utility)</option>
              <option value="C">Grade C (Downcycling / Fill)</option>
            </select>
          )}
        </div>

        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-steel-500 dark:text-steel-400">
            Lot Quantity
          </label>
          <div className="mt-1 flex items-center gap-1.5">
            <input
              type="number"
              min={1}
              value={selectedMaterial ? selectedMaterial.quantityT : customQty}
              onChange={(e) => setCustomQty(Math.max(1, Number(e.target.value) || 1))}
              disabled={Boolean(selectedMaterial)}
              className="w-20 rounded-lg border border-steel-300 bg-white px-2 py-1 text-xs font-semibold dark:border-steel-700 dark:bg-[#111e16] dark:text-white disabled:opacity-80"
            />
            <span className="text-xs text-steel-400">tonnes</span>
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-steel-500 dark:text-steel-400">
            Transit Radius
          </label>
          <div className="mt-1 flex items-center gap-1.5">
            <input
              type="number"
              min={0}
              max={500}
              value={distanceKm}
              onChange={(e) => setDistanceKm(Math.max(0, Number(e.target.value) || 0))}
              className="w-20 rounded-lg border border-steel-300 bg-white px-2 py-1 text-xs font-semibold dark:border-steel-700 dark:bg-[#111e16] dark:text-white"
            />
            <span className="text-xs text-steel-400">km</span>
          </div>
        </div>
      </div>

      {/* Main Advisor Output */}
      {!advice.isAvailable ? (
        /* MISSING DATA BANNER - NEVER INVENT PRICES */
        <div className="rounded-2xl border border-amber-500/30 bg-amber-50/70 p-5 dark:border-amber-500/20 dark:bg-amber-950/20">
          <div className="flex items-start gap-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/20 text-amber-700 dark:text-amber-400 text-lg">
              ⚠️
            </span>
            <div>
              <h3 className="font-archivo text-sm font-bold uppercase tracking-wider text-amber-950 dark:text-amber-200">
                Reliable Market Pricing Data Unavailable
              </h3>
              <p className="mt-1 text-xs text-amber-900/90 dark:text-amber-300/90 leading-relaxed">
                {advice.unavailableReason}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <span className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                  Recommended action:
                </span>
                <span className="rounded-md border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-medium text-amber-950 dark:border-amber-800 dark:bg-[#142018] dark:text-amber-200">
                  Request custom lab testing
                </span>
                <span className="rounded-md border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-medium text-amber-950 dark:border-amber-800 dark:bg-[#142018] dark:text-amber-200">
                  Enter manual appraisal rate
                </span>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* PRICE RECOMMENDATION RESULT */
        <div className="space-y-6">
          {/* Price Range Card */}
          <div className="overflow-hidden rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-[#0c1f14] via-[#10291b] to-[#173a27] p-5 text-white shadow-md">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300 border border-emerald-400/30">
                  <span className="size-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Verified Market Recommendation
                </span>
                <h3 className="mt-1.5 font-archivo text-xl font-bold tracking-tight sm:text-2xl">
                  {materialTypeLabel(advice.materialType)} (Grade {advice.qualityFactor.grade})
                </h3>
              </div>

              {selectedMaterial && (
                <div className="text-right">
                  <span className="text-[11px] text-white/60">Currently Listed At</span>
                  <p className="font-archivo text-base font-bold text-emerald-300">
                    {selectedMaterial.pricePerT ? `₹${selectedMaterial.pricePerT.toLocaleString("en-IN")}/t` : "Not Priced"}
                  </p>
                </div>
              )}
            </div>

            {/* Live Steel Mandi Scrap Indices Integration */}
            {advice.mandiScrapAdvice && (
              <div className="mt-4 rounded-xl border border-emerald-400/30 bg-emerald-950/60 p-4 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-400/20 pb-2.5">
                  <div className="flex items-center gap-2">
                    <span className="flex size-2 rounded-full bg-emerald-400 animate-ping" />
                    <span className="font-archivo text-xs font-bold uppercase tracking-wider text-emerald-300">
                      Live Mandi Scrap Index · {advice.mandiScrapAdvice.mandiIndex.mandiName}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-emerald-900/80 px-2 py-0.5 text-[11px] font-mono font-bold text-emerald-200">
                      Spot Scrap Rate: ₹{advice.mandiScrapAdvice.mandiIndex.spotRateKg.toFixed(2)}/kg (₹{advice.mandiScrapAdvice.scrapFloorRatePerT.toLocaleString("en-IN")}/t)
                    </span>
                    <span className="text-[10px] text-emerald-300 font-bold">
                      {advice.mandiScrapAdvice.mandiIndex.dailyChangeKg >= 0 ? `+₹${advice.mandiScrapAdvice.mandiIndex.dailyChangeKg}/kg` : `-₹${advice.mandiScrapAdvice.mandiIndex.dailyChangeKg}/kg`}
                    </span>
                  </div>
                </div>

                {/* Synthesis Quote callout */}
                <div className="mt-3 rounded-lg border border-emerald-500/30 bg-black/30 p-3 text-xs leading-relaxed text-emerald-100">
                  <span className="font-semibold text-emerald-300">💬 AI Market Synthesis: </span>
                  &ldquo;{advice.mandiScrapAdvice.synthesisQuote}&rdquo;
                </div>

                {/* 3-Tier Market Floor vs Direct Reuse vs Virgin Gauge */}
                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3 text-xs">
                  <div className="rounded-lg bg-red-950/40 border border-red-800/40 p-2.5">
                    <span className="text-[10px] uppercase font-bold text-red-300">1. Mandi Scrap Floor</span>
                    <p className="font-archivo text-base font-extrabold text-red-200">
                      ₹{advice.mandiScrapAdvice.scrapFloorRatePerT.toLocaleString("en-IN")}/t
                    </p>
                    <p className="text-[10px] text-red-300/80">Furnace melting scrap (Never sell below this)</p>
                  </div>
                  <div className="rounded-lg bg-emerald-900/50 border border-emerald-400/50 p-2.5 ring-1 ring-emerald-400/30">
                    <span className="text-[10px] uppercase font-bold text-emerald-300">2. Fair Asking Price (Direct Reuse)</span>
                    <p className="font-archivo text-base font-extrabold text-[#00e599]">
                      ₹{advice.mandiScrapAdvice.fairAskingPriceRange.minPricePerT.toLocaleString("en-IN")} – ₹{advice.mandiScrapAdvice.fairAskingPriceRange.maxPricePerT.toLocaleString("en-IN")}/t
                    </p>
                    <p className="text-[10px] text-emerald-200 font-medium">Saves buyer {advice.mandiScrapAdvice.buyerSavingsPercentVsVirgin}% vs new Tata Tiscon</p>
                  </div>
                  <div className="rounded-lg bg-white/5 border border-white/10 p-2.5">
                    <span className="text-[10px] uppercase font-bold text-white/60">3. Virgin Ceiling (Tata Tiscon)</span>
                    <p className="font-archivo text-base font-extrabold text-white/90">
                      ₹{advice.mandiScrapAdvice.virginBenchmarkRatePerT.toLocaleString("en-IN")}/t
                    </p>
                    <p className="text-[10px] text-white/60">Brand new Tata Tiscon 550D / SAIL</p>
                  </div>
                </div>
              </div>
            )}

            {/* Range visualization */}
            <div className="my-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
              {/* Lower Band */}
              <div className="rounded-xl border border-white/10 bg-white/5 p-3.5 backdrop-blur-xs">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-white/60">
                  Fast Liquidation (Min)
                </span>
                <p className="mt-1 font-archivo text-2xl font-bold text-white/90">
                  ₹{advice.recommendedRange.minPricePerT.toLocaleString("en-IN")}
                  <span className="text-xs font-normal text-white/50"> /t</span>
                </p>
                <p className="mt-1 text-[11px] text-white/50">Quick-turnaround pricing for high-volume sales</p>
              </div>

              {/* Recommended Optimal */}
              <div className="relative rounded-xl border-2 border-emerald-400 bg-emerald-950/60 p-3.5 shadow-lg">
                <span className="absolute -top-2.5 right-3 rounded-full bg-emerald-400 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-black">
                  Recommended
                </span>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                  Optimal Market Price
                </span>
                <p className="mt-1 font-archivo text-3xl font-extrabold text-[#00e599]">
                  ₹{advice.recommendedRange.optimalPricePerT.toLocaleString("en-IN")}
                  <span className="text-xs font-normal text-white/60"> /t</span>
                </p>
                <p className="mt-1 text-[11px] text-emerald-200/80">Maximizes return while beating virgin equivalent</p>
              </div>

              {/* Upper Band */}
              <div className="rounded-xl border border-white/10 bg-white/5 p-3.5 backdrop-blur-xs">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-white/60">
                  Premium Ceiling (Max)
                </span>
                <p className="mt-1 font-archivo text-2xl font-bold text-white/90">
                  ₹{advice.recommendedRange.maxPricePerT.toLocaleString("en-IN")}
                  <span className="text-xs font-normal text-white/50"> /t</span>
                </p>
                <p className="mt-1 text-[11px] text-white/50">For verified certified stock in pristine condition</p>
              </div>
            </div>

            {/* Quick Action buttons */}
            {selectedMaterial && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-white/70">Apply to Listing #{selectedMaterial.id}:</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isApplying}
                    onClick={() => handleApplyPrice(advice.recommendedRange.optimalPricePerT)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#00e599] px-4 py-2 text-xs font-bold uppercase tracking-wider text-black shadow-md transition hover:bg-[#1beba4] disabled:opacity-50"
                  >
                    {isApplying ? "Applying..." : `Apply Recommended (₹${advice.recommendedRange.optimalPricePerT.toLocaleString("en-IN")}/t)`}
                  </button>
                  <button
                    type="button"
                    disabled={isApplying}
                    onClick={() => handleApplyPrice(advice.recommendedRange.minPricePerT)}
                    className="rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-bold text-white transition hover:bg-white/20 disabled:opacity-50"
                  >
                    Apply Min (₹{advice.recommendedRange.minPricePerT.toLocaleString("en-IN")}/t)
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Reasoning & Methodology */}
          <div className="rounded-2xl border border-steel-200 bg-[#fbfbf9] p-4 dark:border-steel-800 dark:bg-[#15251b]">
            <h4 className="font-archivo text-xs font-bold uppercase tracking-wider text-ink-900 dark:text-white">
              📐 Defensible Calculation Reasoning
            </h4>
            <ul className="mt-2.5 space-y-1.5">
              {advice.reasoning.map((r, i) => (
                <li key={i} className="flex items-start gap-2 text-xs text-steel-700 dark:text-steel-300">
                  <span className="text-emerald-600 dark:text-emerald-400 font-bold">•</span>
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Sources & Citations */}
          <div className="rounded-2xl border border-steel-200 bg-white p-4 dark:border-steel-800 dark:bg-[#121f16]">
            <h4 className="mb-3 font-archivo text-xs font-bold uppercase tracking-wider text-ink-900 dark:text-white">
              📚 Source Citations &amp; Benchmark Dates
            </h4>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-steel-200 text-steel-500 dark:border-steel-800 dark:text-steel-400">
                    <th className="pb-2 font-semibold">Title / Index</th>
                    <th className="pb-2 font-semibold">Date</th>
                    <th className="pb-2 font-semibold">Source / Authority</th>
                    <th className="pb-2 font-semibold">Type</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-steel-100 dark:divide-steel-800">
                  {advice.sourceCitations.map((cite, i) => (
                    <tr key={i} className="text-steel-700 dark:text-steel-300">
                      <td className="py-2.5 font-semibold text-ink-900 dark:text-white">{cite.title}</td>
                      <td className="py-2.5 font-mono text-[11px]">{cite.date}</td>
                      <td className="py-2.5 text-[11px] text-steel-500 dark:text-steel-400">{cite.citation}</td>
                      <td className="py-2.5">
                        <span className="rounded-full bg-steel-100 px-2 py-0.5 text-[10px] font-bold text-steel-700 dark:bg-steel-800 dark:text-steel-300">
                          {cite.referenceType === "official_benchmark" ? "Official Index" : cite.referenceType === "active_market_comp" ? "Platform Comp" : "Buyer Requisition"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Live Comparable Listings */}
          {advice.comparableListings.length > 0 && (
            <div className="rounded-2xl border border-steel-200 bg-white p-4 dark:border-steel-800 dark:bg-[#121f16]">
              <div className="mb-3 flex items-center justify-between">
                <h4 className="font-archivo text-xs font-bold uppercase tracking-wider text-ink-900 dark:text-white">
                  🔍 Live Platform Comparable Listings ({advice.comparableListings.length})
                </h4>
                {advice.comparableStats && (
                  <span className="font-mono text-xs text-steel-500 dark:text-steel-400">
                    Average: <strong className="text-ink-900 dark:text-white">₹{advice.comparableStats.avgPrice.toLocaleString("en-IN")}/t</strong>
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {advice.comparableListings.map((comp) => (
                  <div key={comp.id} className="rounded-xl border border-steel-200 bg-[#fbfbf9] p-3 dark:border-steel-800 dark:bg-[#16251c]">
                    <div className="flex items-center justify-between">
                      <span className="font-archivo text-xs font-bold text-ink-900 dark:text-white truncate">
                        {comp.name || materialTypeLabel(comp.type)}
                      </span>
                      <span className="font-mono text-xs font-extrabold text-emerald-700 dark:text-emerald-400">
                        ₹{comp.pricePerT.toLocaleString("en-IN")}/t
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-steel-500 dark:text-steel-400">
                      {comp.quantityT} tonnes · Grade {comp.grade || "A"} · {comp.location || "Site"}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Buyer Demand Support */}
          {advice.buyerDemandInsights.activeDemandsCount > 0 && (
            <div className="rounded-2xl border border-blue-200 bg-blue-50/50 p-4 dark:border-blue-900/40 dark:bg-blue-950/20">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="size-2 rounded-full bg-blue-500" />
                  <h4 className="font-archivo text-xs font-bold uppercase tracking-wider text-blue-950 dark:text-blue-200">
                    Active Buyer Demand ({advice.buyerDemandInsights.activeDemandsCount} requisitions)
                  </h4>
                </div>
                <span className="font-mono text-xs font-bold text-blue-800 dark:text-blue-300">
                  Total Needed: {advice.buyerDemandInsights.totalRequiredT} tonnes
                </span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {advice.buyerDemandInsights.demands.map((d) => (
                  <div key={d.id} className="rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-[11px] shadow-2xs dark:border-blue-900/50 dark:bg-[#14231a]">
                    <span className="font-semibold text-ink-900 dark:text-white">{d.requiredT}t</span> at {d.location}
                    {d.budgetPerT && (
                      <span className="ml-1.5 font-bold text-blue-700 dark:text-blue-300">
                        (Budget: ₹{d.budgetPerT.toLocaleString("en-IN")}/t)
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
