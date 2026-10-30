/**
 * The Economic Viability Radius Engine (Weight-to-Value Ratio)
 * 
 * In construction salvage and secondary materials, heavy bulk materials have
 * strict physical maximum transport distances before diesel and freight costs
 * completely wipe out the economic value of the material.
 * 
 * Real-world Indian ground truth:
 * 1. Crushed Concrete / Masonry Rubble (Low Value, High Weight):
 *    - Value: ~₹350 / tonne.
 *    - Max Viable Radius: 20–25 km. Hauling 60 km (e.g. Gurgaon to Ghaziabad)
 *      costs ₹560–600/t in diesel freight, which exceeds the cost of buying
 *      brand-new virgin river sand or quarry aggregate!
 * 2. TMT Steel Rebar & Structural Beams (High Value, High Weight):
 *    - Value: ~₹42,000 / tonne.
 *    - Max Viable Radius: 150–200 km. Moving steel across state borders
 *      (e.g. Mandi Gobindgarh / Punjab to Delhi-NCR) is completely viable
 *      (freight is only 2–4% of material value).
 * 3. Commercial Solar Panels & Inverters (Very High Value, Low Weight):
 *    - Value: ₹5,000 / panel (~₹3,00,000 / pallet).
 *    - Max Viable Radius: All India (1,500+ km).
 */

export type EconomicRadiusCategory =
  | 'hyper_local' // Concrete, rubble, aggregate, sub-base, soil (≤ 25 km)
  | 'local_bulk'   // Bricks, pavers, tiles, plaster (≤ 50 km)
  | 'sub_regional' // Timber, facade glass, reclaimed wood (≤ 80-100 km)
  | 'regional'     // Steel, rebar, copper, aluminum, metals (≤ 150-200 km)
  | 'nationwide';  // Solar panels, inverters, MEP, doors/windows (≤ 1500+ km)

export type EconomicViabilityStatus = 'viable' | 'marginal' | 'unviable';

export interface EconomicViabilityRule {
  category: EconomicRadiusCategory;
  categoryLabel: string;
  recommendedCutoffKm: number; // The default search radius
  maxViableDistanceKm: number; // Hard ceiling where freight surpasses economic threshold
  typicalPricePerT: number;
  freightSensitivity: 'critical' | 'high' | 'moderate' | 'low' | 'negligible';
  benchmarkComparison: string;
  dieselCapExplanation: string;
  badgeEmoji: string;
}

export interface EconomicViabilityEvaluation {
  materialType: string;
  category: EconomicRadiusCategory;
  categoryLabel: string;
  distanceKm: number;
  recommendedCutoffKm: number;
  maxViableDistanceKm: number;
  status: EconomicViabilityStatus;
  isViable: boolean;
  freightCostPerT: number;
  materialPricePerT: number;
  freightValueRatioPct: number; // freightCost / materialPrice * 100
  isNegativeRoi: boolean;
  warning?: string;
  advice: string;
  badge: {
    label: string;
    subLabel: string;
    color: 'emerald' | 'amber' | 'red' | 'blue';
    emoji: string;
  };
}

export const ECONOMIC_VIABILITY_RULES: Record<string, EconomicViabilityRule> = {
  // 1. Hyper-Local: Concrete / Rubble / Aggregate / Soil / Sand
  concrete: {
    category: 'hyper_local',
    categoryLabel: 'Hyper-Local Bulk (Low Value, High Weight)',
    recommendedCutoffKm: 25,
    maxViableDistanceKm: 35,
    typicalPricePerT: 350,
    freightSensitivity: 'critical',
    benchmarkComparison: 'Virgin river sand / quarry aggregate costs ~₹750/t locally.',
    dieselCapExplanation:
      'Hauling crushed concrete >25 km costs >₹450/t in diesel. Past 35 km, freight wipes out 100% of material value and exceeds new virgin sand.',
    badgeEmoji: '🧱',
  },
  aggregate: {
    category: 'hyper_local',
    categoryLabel: 'Hyper-Local Bulk (Low Value, High Weight)',
    recommendedCutoffKm: 25,
    maxViableDistanceKm: 35,
    typicalPricePerT: 400,
    freightSensitivity: 'critical',
    benchmarkComparison: 'Virgin crushed aggregate (M20/M25) costs ~₹800/t locally.',
    dieselCapExplanation:
      'Aggregates have high mass-to-value. Hauling beyond 25 km results in negative logistics ROI.',
    badgeEmoji: '🪨',
  },
  rubble: {
    category: 'hyper_local',
    categoryLabel: 'Hyper-Local Bulk (Low Value, High Weight)',
    recommendedCutoffKm: 25,
    maxViableDistanceKm: 30,
    typicalPricePerT: 250,
    freightSensitivity: 'critical',
    benchmarkComparison: 'Local sub-base filling material costs ~₹300/t.',
    dieselCapExplanation:
      'Rubble transport cost exceeds material value at just 20 km distance.',
    badgeEmoji: '🚜',
  },
  soil: {
    category: 'hyper_local',
    categoryLabel: 'Hyper-Local Bulk (Low Value, High Weight)',
    recommendedCutoffKm: 20,
    maxViableDistanceKm: 30,
    typicalPricePerT: 200,
    freightSensitivity: 'critical',
    benchmarkComparison: 'Excavated fill soil costs ~₹200–250/t.',
    dieselCapExplanation:
      'Excavation soil cannot economically travel beyond 20 km.',
    badgeEmoji: '🌱',
  },

  // 2. Local Bulk: Bricks / Pavers / Tiles
  brick: {
    category: 'local_bulk',
    categoryLabel: 'Local Bulk (Medium Value, High Weight)',
    recommendedCutoffKm: 50,
    maxViableDistanceKm: 75,
    typicalPricePerT: 1800,
    freightSensitivity: 'high',
    benchmarkComparison: 'New red clay fly-ash bricks cost ~₹4,500/t (₹7/brick).',
    dieselCapExplanation:
      'Reclaimed bricks remain viable up to 50 km before handling and transit break-even.',
    badgeEmoji: '🧱',
  },

  // 3. Sub-Regional: Timber / Glass / Reclaimed Hardwood
  timber: {
    category: 'sub_regional',
    categoryLabel: 'Sub-Regional (High Value, Medium Weight)',
    recommendedCutoffKm: 100,
    maxViableDistanceKm: 150,
    typicalPricePerT: 18000,
    freightSensitivity: 'moderate',
    benchmarkComparison: 'Virgin structural timber costs ~₹38,000/t.',
    dieselCapExplanation:
      'High wood value easily absorbs 100 km freight across district clusters.',
    badgeEmoji: '🪵',
  },
  glass: {
    category: 'sub_regional',
    categoryLabel: 'Sub-Regional (High Value, Fragile)',
    recommendedCutoffKm: 80,
    maxViableDistanceKm: 120,
    typicalPricePerT: 12000,
    freightSensitivity: 'moderate',
    benchmarkComparison: 'Architectural toughened glass costs ~₹28,000/t.',
    dieselCapExplanation:
      'Specialized cushioned transport keeps economic radius capped at ~80 km.',
    badgeEmoji: '🪟',
  },
  plastic: {
    category: 'sub_regional',
    categoryLabel: 'Sub-Regional (High Value, Low Weight)',
    recommendedCutoffKm: 120,
    maxViableDistanceKm: 180,
    typicalPricePerT: 24000,
    freightSensitivity: 'moderate',
    benchmarkComparison: 'Virgin HDPE / PVC resin costs ~₹85,000/t.',
    dieselCapExplanation:
      'Low density allows high volume transport across 120 km economically.',
    badgeEmoji: '♻️',
  },

  // 4. Regional: Steel / TMT Rebar / Structural Beams / Metals
  steel: {
    category: 'regional',
    categoryLabel: 'Regional High-Value (High Value, Heavy)',
    recommendedCutoffKm: 150,
    maxViableDistanceKm: 250,
    typicalPricePerT: 42000,
    freightSensitivity: 'low',
    benchmarkComparison: 'Primary mill TMT Fe500D steel costs ~₹58,000/t.',
    dieselCapExplanation:
      'At ₹42,000/t, freight (₹1,100/t for 150 km) is under 3% of material value. Interstate transit from Punjab/Haryana to Delhi is 100% viable.',
    badgeEmoji: '🏗️',
  },
  metal: {
    category: 'regional',
    categoryLabel: 'Regional High-Value (High Value, Heavy)',
    recommendedCutoffKm: 150,
    maxViableDistanceKm: 250,
    typicalPricePerT: 45000,
    freightSensitivity: 'low',
    benchmarkComparison: 'Structural steel and heavy scrap retain high national value.',
    dieselCapExplanation:
      'Regional movement across 150–200 km is fully viable.',
    badgeEmoji: '🔩',
  },

  // 5. Nationwide: Solar Panels / Inverters / Electrical / Doors
  solar: {
    category: 'nationwide',
    categoryLabel: 'Nationwide All-India (Very High Value, Low Weight)',
    recommendedCutoffKm: 1500,
    maxViableDistanceKm: 3000,
    typicalPricePerT: 300000, // ~₹5,000 per 20kg panel = ₹2.5L-3L per tonne
    freightSensitivity: 'negligible',
    benchmarkComparison: 'New Tier-1 540W solar modules cost ~₹9,000/panel.',
    dieselCapExplanation:
      'At ₹5,000/panel (₹3,00,000/pallet), nationwide freight (₹15,000 across India) is <5% of cargo value. All-India shipping is completely viable.',
    badgeEmoji: '☀️',
  },
  equipment: {
    category: 'nationwide',
    categoryLabel: 'Nationwide All-India (High Value Specialized)',
    recommendedCutoffKm: 1500,
    maxViableDistanceKm: 3000,
    typicalPricePerT: 250000,
    freightSensitivity: 'negligible',
    benchmarkComparison: 'Commercial electrical switchgear and inverters.',
    dieselCapExplanation:
      'Specialized commercial assets ship nationwide with minimal freight impact.',
    badgeEmoji: '⚡',
  },
  fixtures: {
    category: 'nationwide',
    categoryLabel: 'Nationwide Itemized (High Value Heritage / Fixtures)',
    recommendedCutoffKm: 1000,
    maxViableDistanceKm: 2500,
    typicalPricePerT: 150000,
    freightSensitivity: 'negligible',
    benchmarkComparison: 'Reclaimed teak doors, brass fittings, architectural salvage.',
    dieselCapExplanation:
      'Itemized architectural pieces are sold by unit value and ship across India.',
    badgeEmoji: '🚪',
  },
};

/**
 * Resolves the Economic Viability Rule for any material type string
 */
export function getEconomicViabilityRule(rawMaterialType?: string): EconomicViabilityRule {
  const norm = String(rawMaterialType || 'concrete').toLowerCase().trim();

  if (norm.includes('solar') || norm.includes('inverter') || norm.includes('pv') || norm.includes('panel')) {
    return ECONOMIC_VIABILITY_RULES.solar;
  }
  if (norm.includes('fixture') || norm.includes('door') || norm.includes('window') || norm.includes('mep') || norm.includes('architectural')) {
    return ECONOMIC_VIABILITY_RULES.fixtures;
  }
  if (norm.includes('electric') || norm.includes('generator') || norm.includes('pump') || norm.includes('equipment')) {
    return ECONOMIC_VIABILITY_RULES.equipment;
  }
  if (norm.includes('steel') || norm.includes('rebar') || norm.includes('tmt') || norm.includes('iron') || norm.includes('beam') || norm.includes('girder') || norm.includes('metal') || norm.includes('copper') || norm.includes('aluminum')) {
    return ECONOMIC_VIABILITY_RULES.steel;
  }
  if (norm.includes('timber') || norm.includes('wood') || norm.includes('teak') || norm.includes('plywood')) {
    return ECONOMIC_VIABILITY_RULES.timber;
  }
  if (norm.includes('glass') || norm.includes('glazing') || norm.includes('facade')) {
    return ECONOMIC_VIABILITY_RULES.glass;
  }
  if (norm.includes('plastic') || norm.includes('pvc') || norm.includes('hdpe') || norm.includes('upvc')) {
    return ECONOMIC_VIABILITY_RULES.plastic;
  }
  if (norm.includes('brick') || norm.includes('paver') || norm.includes('tile') || norm.includes('block')) {
    return ECONOMIC_VIABILITY_RULES.brick;
  }
  if (norm.includes('rubble') || norm.includes('debris') || norm.includes('c&d')) {
    return ECONOMIC_VIABILITY_RULES.rubble;
  }
  if (norm.includes('soil') || norm.includes('earth') || norm.includes('sand') || norm.includes('clay')) {
    return ECONOMIC_VIABILITY_RULES.soil;
  }
  if (norm.includes('aggregate') || norm.includes('gravel') || norm.includes('ballast')) {
    return ECONOMIC_VIABILITY_RULES.aggregate;
  }

  // Default to concrete
  return ECONOMIC_VIABILITY_RULES.concrete;
}

/**
 * Calculates standard freight cost per tonne for a given distance in India.
 * Standard formula for 10-wheeler / Tata 407: Base ₹2,000 + ₹60/km for 10t payload = ₹200/t base + ₹6/t-km.
 */
export function estimateFreightCostPerT(distanceKm: number): number {
  if (distanceKm <= 0) return 0;
  const basePerT = 200;
  const perKmPerT = 6.0;
  return Math.round(basePerT + distanceKm * perKmPerT);
}

/**
 * Evaluates whether transporting a material over distanceKm is economically viable.
 */
export function evaluateEconomicViability(
  distanceKm: number,
  rawMaterialType?: string,
  pricePerTInput?: number
): EconomicViabilityEvaluation {
  const rule = getEconomicViabilityRule(rawMaterialType);
  const distance = Math.max(0, Math.round(distanceKm));
  const materialPricePerT = Number(pricePerTInput) > 0 ? Number(pricePerTInput) : rule.typicalPricePerT;
  const freightCostPerT = estimateFreightCostPerT(distance);

  const freightValueRatioPct = Math.round((freightCostPerT / Math.max(materialPricePerT, 1)) * 100);

  let status: EconomicViabilityStatus = 'viable';
  let isViable = true;
  let isNegativeRoi = false;
  let warning: string | undefined;

  // Thresholds based on physical reality
  if (distance <= rule.recommendedCutoffKm) {
    status = 'viable';
    isViable = true;
  } else if (distance <= rule.maxViableDistanceKm) {
    status = 'marginal';
    isViable = true;
    warning = `Marginal Economic Viability: Distance (${distance} km) approaches the economic ceiling (${rule.maxViableDistanceKm} km). Freight is ${freightValueRatioPct}% of material value.`;
  } else {
    status = 'unviable';
    isViable = false;
    isNegativeRoi = freightCostPerT >= materialPricePerT * 0.8;
    warning = `⚠️ Beyond Economic Viability Radius: Hauling ${rawMaterialType || 'material'} ${distance} km exceeds the ${rule.recommendedCutoffKm} km cutoff. Diesel freight (₹${freightCostPerT.toLocaleString('en-IN')}/t) is ${freightValueRatioPct}% of material value (₹${materialPricePerT.toLocaleString('en-IN')}/t). ${rule.benchmarkComparison}`;
  }

  // Dynamic advice
  let advice = '';
  if (status === 'viable') {
    advice = `Optimal Transit Radius: Freight is only ${freightValueRatioPct}% of material value. Strong circular procurement savings.`;
  } else if (status === 'marginal') {
    advice = `Caution: Freight represents ${freightValueRatioPct}% of total material cost. Compare landed cost against local virgin suppliers.`;
  } else {
    advice = `Negative Logistics ROI: Transporting heavy ${rawMaterialType || 'bulk'} across ${distance} km costs more in diesel than sourcing virgin material locally. Switch to local providers within ${rule.recommendedCutoffKm} km.`;
  }

  // Badge metadata
  let badgeColor: 'emerald' | 'amber' | 'red' | 'blue' = 'emerald';
  let badgeLabel = `Viable Radius: ≤ ${rule.recommendedCutoffKm} km`;
  let badgeSubLabel = `${rule.categoryLabel}`;

  if (status === 'viable') {
    badgeColor = rule.category === 'nationwide' ? 'blue' : 'emerald';
    badgeLabel = rule.category === 'nationwide'
      ? `🌐 All-India Viable (Nationwide)`
      : `📍 Economically Viable (${distance} km / max ${rule.recommendedCutoffKm} km)`;
  } else if (status === 'marginal') {
    badgeColor = 'amber';
    badgeLabel = `⚠️ Marginal Distance (${distance} km / cap ${rule.maxViableDistanceKm} km)`;
  } else {
    badgeColor = 'red';
    badgeLabel = `🚫 Beyond Viable Radius (${distance} km > max ${rule.recommendedCutoffKm} km)`;
  }

  return {
    materialType: rawMaterialType || 'concrete',
    category: rule.category,
    categoryLabel: rule.categoryLabel,
    distanceKm: distance,
    recommendedCutoffKm: rule.recommendedCutoffKm,
    maxViableDistanceKm: rule.maxViableDistanceKm,
    status,
    isViable,
    freightCostPerT,
    materialPricePerT,
    freightValueRatioPct,
    isNegativeRoi,
    warning,
    advice,
    badge: {
      label: badgeLabel,
      subLabel: badgeSubLabel,
      color: badgeColor,
      emoji: rule.badgeEmoji,
    },
  };
}

/**
 * Returns the recommended max search radius for a given material search query
 */
export function getRecommendedSearchRadiusKm(materialQuery?: string): number {
  const rule = getEconomicViabilityRule(materialQuery);
  return rule.recommendedCutoffKm;
}
