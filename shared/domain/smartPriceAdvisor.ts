/**
 * GreenLoop Smart Price Advisor
 *
 * Deterministic pricing recommendation engine for reclaimed and secondary building materials.
 * Uses official benchmark indices (CPWD DSR, RMCMA, AIGMF, etc.), quality & condition multipliers,
 * transport logistics deductions, and actual database comparable sales & buyer demand budgets.
 *
 * CRITICAL RULE: Never invent prices. If reliable benchmark or platform data is unavailable,
 * clearly signal that data is unavailable and prompt for certified appraisal.
 */

import type {
  GreenLoopDataset,
  MaterialGrade,
  MaterialCondition,
} from "./types.ts";
import {
  getVirginBenchmark,
  calculateTransportCostPerT,
  type VirginMaterialBenchmark,
} from "./landedCost.ts";
import {
  calculateMandiScrapAdvice,
  type MandiPriceAdviceResult,
} from "./mandiScrapIndices.ts";

export interface SmartPriceAdvisorInput {
  materialType: string;
  grade?: MaterialGrade | string;
  condition?: MaterialCondition | string;
  quantityT?: number;
  location?: string;
  distanceKm?: number;
  projectId?: string;
  materialId?: string;
}

export interface ComparableListingItem {
  id: string;
  name?: string;
  type: string;
  grade?: string;
  condition?: string;
  quantityT: number;
  pricePerT: number;
  location?: string;
  status: string;
}

export interface PriceAdvisorSourceCitation {
  title: string;
  date: string;
  citation: string;
  referenceType: "official_benchmark" | "active_market_comp" | "buyer_demand";
}

export interface SmartPriceAdvisorResult {
  isAvailable: boolean;
  unavailableReason?: string;
  materialType: string;
  normalizedType: string;
  recommendedRange: {
    minPricePerT: number;
    optimalPricePerT: number;
    maxPricePerT: number;
  };
  virginBenchmark: {
    name: string;
    pricePerT: number;
    source: string;
    effectiveDate: string;
    notes?: string;
  } | null;
  qualityFactor: {
    grade: string;
    condition: string;
    factor: number;
    percentageOfVirgin: number;
    explanation: string;
  };
  transportDeductionPerT: number;
  comparableListings: ComparableListingItem[];
  comparableStats: {
    count: number;
    minPrice: number;
    maxPrice: number;
    avgPrice: number;
  } | null;
  buyerDemandInsights: {
    activeDemandsCount: number;
    averageBudgetPerT: number | null;
    totalRequiredT: number;
    demands: Array<{
      id: string;
      requiredT: number;
      budgetPerT?: number;
      location: string;
    }>;
  };
  mandiScrapAdvice?: MandiPriceAdviceResult;
  reasoning: string[];
  sourceCitations: PriceAdvisorSourceCitation[];
}

/** Standard Grade multipliers relative to virgin material baseline */
const GRADE_MULTIPLIERS: Record<string, number> = {
  A: 0.58, // 58% of virgin price: structural certification intact / minimal reprocessing
  B: 0.44, // 44% of virgin price: secondary utility or minor surface wear
  C: 0.30, // 30% of virgin price: downcycling or salvage processing required
};

/** Condition adjustments */
const CONDITION_ADJUSTMENTS: Record<string, number> = {
  good: 1.05,  // +5% premium for ready-to-use condition
  fair: 0.95,  // -5% allowance for surface cleaning
  poor: 0.80,  // -20% allowance for re-sorting or damage
};

/**
 * Calculates defensible selling-price recommendations based on empirical indices
 * and real platform transaction datasets.
 */
export function calculateSmartPriceAdvice(
  input: SmartPriceAdvisorInput,
  dataset?: Partial<GreenLoopDataset>
): SmartPriceAdvisorResult {
  const rawType = (input.materialType || "").trim();
  const normType = rawType.toLowerCase();

  const grade = (input.grade ? String(input.grade).toUpperCase() : "A") as MaterialGrade;
  const condition = (input.condition ? String(input.condition).toLowerCase() : "good") as MaterialCondition;
  const quantityT = Math.max(1, Number(input.quantityT) || 10);
  const distanceKm = Math.max(0, Number(input.distanceKm) || 25);

  const materials = dataset?.materials || [];
  const demands = dataset?.demands || [];

  // Find comparable listings in active dataset
  const comps: ComparableListingItem[] = materials
    .filter((m) => {
      if (m.id === input.materialId) return false;
      const mType = (m.type || "").toLowerCase();
      const typeMatches = mType === normType || (normType.length > 2 && mType.includes(normType)) || (mType.length > 2 && normType.includes(mType));
      return typeMatches && typeof m.pricePerT === "number" && m.pricePerT > 0 && m.listingStatus !== "archived";
    })
    .map((m) => ({
      id: m.id,
      name: m.name,
      type: m.type,
      grade: m.grade,
      condition: m.condition,
      quantityT: m.quantityT,
      pricePerT: m.pricePerT!,
      location: dataset?.projects?.find((p) => p.id === m.projectId)?.location || "Regional Site",
      status: m.listingStatus || "published",
    }));

  const compStats = comps.length > 0
    ? {
        count: comps.length,
        minPrice: Math.min(...comps.map((c) => c.pricePerT)),
        maxPrice: Math.max(...comps.map((c) => c.pricePerT)),
        avgPrice: Math.round(comps.reduce((sum, c) => sum + c.pricePerT, 0) / comps.length),
      }
    : null;

  // Find buyer demands in active dataset
  const matchingDemands = demands.filter((d) => {
    const dType = (d.materialType || "").toLowerCase();
    const typeMatches = dType === normType || (normType.length > 2 && dType.includes(normType)) || (dType.length > 2 && normType.includes(dType));
    return typeMatches && (d.status === "OPEN" || d.status === "PARTIALLY_COVERED");
  });

  const budgetedDemands = matchingDemands.filter((d) => typeof d.budgetPerT === "number" && d.budgetPerT > 0);
  const avgBuyerBudget = budgetedDemands.length > 0
    ? Math.round(budgetedDemands.reduce((sum, d) => sum + (d.budgetPerT ?? 0), 0) / budgetedDemands.length)
    : null;

  const buyerDemandInsights = {
    activeDemandsCount: matchingDemands.length,
    averageBudgetPerT: avgBuyerBudget,
    totalRequiredT: Math.round(matchingDemands.reduce((sum, d) => sum + d.requiredT, 0) * 10) / 10,
    demands: matchingDemands.slice(0, 5).map((d) => ({
      id: d.id,
      requiredT: d.requiredT,
      budgetPerT: d.budgetPerT ?? undefined,
      location: d.location,
    })),
  };

  // Lookup official virgin benchmark
  const benchmark: VirginMaterialBenchmark | null = getVirginBenchmark(rawType);

  // If NO benchmark exists AND NO comparable sales exist in database:
  // RULE: NEVER INVENT PRICES!
  if (!benchmark && (!compStats || compStats.count === 0)) {
    return {
      isAvailable: false,
      unavailableReason: `Reliable market benchmark index and platform comparable trade data are currently unavailable for "${rawType || "unspecified material"}". GreenLoop policy strictly prohibits fabricating speculative pricing without verified empirical indices. Please enter a manual valuation or upload a certified material test report.`,
      materialType: rawType,
      normalizedType: normType,
      recommendedRange: { minPricePerT: 0, optimalPricePerT: 0, maxPricePerT: 0 },
      virginBenchmark: null,
      qualityFactor: {
        grade,
        condition,
        factor: 0,
        percentageOfVirgin: 0,
        explanation: "No recognized baseline standard exists for this material category.",
      },
      transportDeductionPerT: 0,
      comparableListings: [],
      comparableStats: null,
      buyerDemandInsights,
      reasoning: [
        `No official CPWD, RMCMA, or AIGMF commodity index is registered for "${rawType}".`,
        "Zero comparable listings exist in the platform registry for this material category.",
        "Manual rate entry or certified engineering appraisal required.",
      ],
      sourceCitations: [],
    };
  }

  // Calculate quality factor
  const baseGradeMult = GRADE_MULTIPLIERS[grade] ?? 0.45;
  const conditionMult = CONDITION_ADJUSTMENTS[condition] ?? 1.0;
  const combinedFactor = Math.round(baseGradeMult * conditionMult * 100) / 100;
  const percentageOfVirgin = Math.round(combinedFactor * 100);

  // Transport deduction calculation
  const transportCostPerT = calculateTransportCostPerT(distanceKm, normType);
  // Reclaimed material buyers typically factor half to full transit cost into mill-gate pricing
  const transportDeductionPerT = Math.round(transportCostPerT * 0.45);

  const reasoning: string[] = [];
  const sourceCitations: PriceAdvisorSourceCitation[] = [];

  let baselinePrice = 0;

  if (benchmark) {
    sourceCitations.push({
      title: benchmark.name,
      date: benchmark.effectiveDate,
      citation: benchmark.source,
      referenceType: "official_benchmark",
    });

    const virginComponent = benchmark.pricePerT * combinedFactor;
    baselinePrice = virginComponent - transportDeductionPerT;
    reasoning.push(
      `Baseline established against ${benchmark.name} at ₹${benchmark.pricePerT.toLocaleString("en-IN")}/t (Source: ${benchmark.source}).`
    );
    reasoning.push(
      `Grade ${grade} in "${condition}" condition valued at ${percentageOfVirgin}% of virgin rate (₹${Math.round(virginComponent).toLocaleString("en-IN")}/t).`
    );
    reasoning.push(
      `Logistics adjustment: regional transport deduction of ₹${transportDeductionPerT}/t based on ${distanceKm} km transit radius.`
    );
  }

  // Blend with actual platform comparable listings if available
  if (compStats && compStats.count > 0) {
    sourceCitations.push({
      title: `Platform Active Market Comparables (${compStats.count} listing${compStats.count === 1 ? "" : "s"})`,
      date: new Date().toISOString().slice(0, 10),
      citation: `GreenLoop Internal Order & Passport Registry: Avg ₹${compStats.avgPrice.toLocaleString("en-IN")}/t, Range ₹${compStats.minPrice.toLocaleString("en-IN")} - ₹${compStats.maxPrice.toLocaleString("en-IN")}/t`,
      referenceType: "active_market_comp",
    });

    if (baselinePrice > 0) {
      // 65% benchmark model + 35% actual platform comparable average
      baselinePrice = Math.round(baselinePrice * 0.65 + compStats.avgPrice * 0.35);
      reasoning.push(
        `Blended with ${compStats.count} platform comparable listing${compStats.count === 1 ? "" : "s"} (avg ₹${compStats.avgPrice.toLocaleString("en-IN")}/t) to reflect current live supply.`
      );
    } else {
      baselinePrice = compStats.avgPrice;
      reasoning.push(
        `Priced from ${compStats.count} live platform listing${compStats.count === 1 ? "" : "s"} with average ₹${compStats.avgPrice.toLocaleString("en-IN")}/t (no virgin index registered).`
      );
    }
  }

  // Adjust for buyer demand support
  if (buyerDemandInsights.activeDemandsCount > 0 && avgBuyerBudget) {
    sourceCitations.push({
      title: `Active Buyer Procurement Demands (${buyerDemandInsights.activeDemandsCount} buyer${buyerDemandInsights.activeDemandsCount === 1 ? "" : "s"})`,
      date: new Date().toISOString().slice(0, 10),
      citation: `GreenLoop Requisition Demands: ${buyerDemandInsights.totalRequiredT} t required with average buyer budget ₹${avgBuyerBudget.toLocaleString("en-IN")}/t`,
      referenceType: "buyer_demand",
    });

    if (avgBuyerBudget > baselinePrice) {
      // Strong demand can support a slight price bump (+5%)
      baselinePrice = Math.round(baselinePrice * 0.95 + avgBuyerBudget * 0.05);
      reasoning.push(
        `High buyer demand detected (${buyerDemandInsights.totalRequiredT} t requested, avg budget ₹${avgBuyerBudget.toLocaleString("en-IN")}/t); supports upper-band pricing.`
      );
    }
  }

  // Quantity volume elasticity
  if (quantityT >= 50) {
    baselinePrice = Math.round(baselinePrice * 0.96);
    reasoning.push(`Volume incentive: 4% bulk lot allowance applied for ${quantityT} t lot size.`);
  } else if (quantityT <= 3) {
    baselinePrice = Math.round(baselinePrice * 1.05);
    reasoning.push(`Small lot premium: 5% adjustment applied for sub-5 tonne retail volume.`);
  }

  // Live Steel Mandi Scrap Indices Integration (Mandi Gobindgarh Daily Rate)
  const mandiAdvice = calculateMandiScrapAdvice({
    materialType: rawType,
    quantityT,
    grade,
    condition,
  });

  if (normType === "steel" || normType.includes("rebar") || normType.includes("tmt") || normType.includes("sariya")) {
    sourceCitations.unshift({
      title: mandiAdvice.mandiIndex.source,
      date: mandiAdvice.mandiIndex.updatedDate,
      citation: mandiAdvice.synthesisQuote,
      referenceType: "official_benchmark",
    });
    reasoning.unshift(mandiAdvice.synthesisQuote);

    // If Grade A structural/straight rebar, align price bands to Mandi Gobindgarh direct reuse window
    if (grade === "A" && condition === "good") {
      baselinePrice = mandiAdvice.fairAskingPriceRange.optimalPricePerT;
    }
  }

  // Round to nearest ₹50 for clean commercial quotation
  let optimalPricePerT = Math.max(50, Math.round(baselinePrice / 50) * 50);
  let minPricePerT = Math.max(50, Math.round((optimalPricePerT * 0.88) / 50) * 50);
  let maxPricePerT = Math.round((optimalPricePerT * 1.15) / 50) * 50;

  if ((normType === "steel" || normType.includes("rebar") || normType.includes("tmt")) && grade === "A" && condition === "good") {
    minPricePerT = mandiAdvice.fairAskingPriceRange.minPricePerT;
    optimalPricePerT = mandiAdvice.fairAskingPriceRange.optimalPricePerT;
    maxPricePerT = mandiAdvice.fairAskingPriceRange.maxPricePerT;
  }

  return {
    isAvailable: true,
    materialType: rawType,
    normalizedType: normType,
    recommendedRange: {
      minPricePerT,
      optimalPricePerT,
      maxPricePerT,
    },
    mandiScrapAdvice: mandiAdvice,
    virginBenchmark: benchmark
      ? {
          name: benchmark.name,
          pricePerT: benchmark.pricePerT,
          source: benchmark.source,
          effectiveDate: benchmark.effectiveDate,
          notes: benchmark.notes,
        }
      : null,
    qualityFactor: {
      grade,
      condition,
      factor: combinedFactor,
      percentageOfVirgin,
      explanation: `Grade ${grade} (${GRADE_MULTIPLIERS[grade] * 100}% baseline) with ${condition} condition (${Math.round((CONDITION_ADJUSTMENTS[condition] - 1) * 100)}% adjustment).`,
    },
    transportDeductionPerT,
    comparableListings: comps.slice(0, 6),
    comparableStats: compStats,
    buyerDemandInsights,
    reasoning,
    sourceCitations,
  };
}
