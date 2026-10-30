/**
 * Direct Reuse vs. Downcycling Engine (GreenLoop's Superpower)
 *
 * Real-world Industry Truth:
 * - Legacy compliance platforms like TraceWaste360 treat all C&D waste identically:
 *   they crush everything into low-value aggregate powder or cheap paver blocks.
 * - Crushing a pristine structural steel I-beam or architectural glass facade or commercial
 *   solar panel into melted scrap or roadbed filler destroys 80%+ of its economic value and
 *   all its embodied manufacturing carbon!
 *
 * GreenLoop's Two Core Asset Categories:
 * 1. Category A: Direct Reuse (High Value)
 *    - Materials: Structural I-Beams, Glass Facades, Commercial Solar Panels, Teak Wood, Intact Red Bricks.
 *    - Slogan: "Ready for immediate reinstallation. Zero reprocessing required."
 *    - Value: 60–75% of new virgin price.
 *    - Embodied Carbon: 100% of embodied manufacturing energy preserved.
 *
 * 2. Category B: Recycled Aggregate & Furnace Scrap (Bulk Raw Material / Downcycling)
 *    - Materials: Crushed concrete (20mm, 40mm sub-base for roads), bent rebar for melting furnaces.
 *    - Slogan: "Bulk Raw Material & Aggregate. Processed for road sub-base, paver mix & furnace melt."
 *    - Value: Commodity scrap rate per tonne.
 */

export type AssetReuseTier = 'category_a_direct_reuse' | 'category_b_recycled_aggregate';

export interface AssetReuseTierInfo {
  tier: AssetReuseTier;
  code: 'A' | 'B';
  name: string;
  badgeLabel: string;
  badgeEmoji: string;
  slogan: string;
  valueBenchmark: string;
  valueRatioMin: number;
  valueRatioMax: number;
  description: string;
  targetAudience: string;
  reprocessingRequired: string;
  environmentalImpact: string;
  typicalMaterials: string[];
  downcyclingLossWarning?: string;
}

export const ASSET_REUSE_TIERS: Record<AssetReuseTier, AssetReuseTierInfo> = {
  category_a_direct_reuse: {
    tier: 'category_a_direct_reuse',
    code: 'A',
    name: 'Category A: Direct Structural Reuse',
    badgeLabel: 'Category A: Direct Reuse',
    badgeEmoji: '💎',
    slogan: 'Ready for immediate reinstallation. Zero reprocessing required.',
    valueBenchmark: '60%–75% of new virgin price',
    valueRatioMin: 0.60,
    valueRatioMax: 0.75,
    description: 'High-value intact structural and architectural elements preserved in original form, avoiding energy-intensive downcycling and crushing.',
    targetAudience: 'Tier-1 Builders, Infrastructure Contractors, Architects, Solar Developers',
    reprocessingRequired: 'Zero reprocessing required (Direct on-site reinstallation)',
    environmentalImpact: '100% of embodied manufacturing energy and carbon preserved. Zero blast furnace or float glass kiln emissions.',
    typicalMaterials: [
      'Structural I-Beams & Columns (ISMB / UC / UB)',
      'Architectural Glass Facades & Double-Glazed Units',
      'Commercial Solar PV Modules & Inverters',
      'Reclaimed Teak Wood, Heritage Doors & Chaukhats',
      'Intact Reclaimed Red Bricks (Cleaned)',
      'Heavy Copper Busbars & Switchgear Panels',
    ],
  },
  category_b_recycled_aggregate: {
    tier: 'category_b_recycled_aggregate',
    code: 'B',
    name: 'Category B: Recycled Aggregate & Furnace Scrap',
    badgeLabel: 'Category B: Aggregate & Scrap',
    badgeEmoji: '🧱',
    slogan: 'Bulk Raw Material & Aggregate. Processed for road sub-base, paver mix & furnace melt.',
    valueBenchmark: 'Commodity scrap rate per tonne',
    valueRatioMin: 0.10,
    valueRatioMax: 0.35,
    description: 'Downcycled materials crushed into aggregate sub-base or shredded scrap for induction melting furnaces.',
    targetAudience: 'Road Contractors (NHAI), RMC Batching Plants, Paver Block Manufacturers, Steel Melting Furnaces',
    reprocessingRequired: 'Mechanical crushing, screening, sorting, or furnace re-melting required',
    environmentalImpact: 'Diverts bulk mass from municipal landfills; structural embodied energy is destroyed during crushing/melting.',
    typicalMaterials: [
      'Crushed Concrete (10mm, 20mm, 40mm GSB Road Base)',
      'Bent Scrap Rebar & TMT Off-cuts for Melting Furnaces',
      'Mixed Masonry Rubble & Broken Brick Bats',
      'Crushed Glass Cullet (Melt Feedstock)',
      'Excavated Earth & Sub-base Soil',
    ],
    downcyclingLossWarning: 'Crushing high-value structural components into paver powder destroys up to 75% of asset market value.',
  },
};

/**
 * Classifies an asset into Category A (Direct Reuse) or Category B (Aggregate / Melt Scrap)
 */
export function classifyAssetReuseCategory(material: {
  type?: string;
  materialType?: string;
  name?: string;
  condition?: string;
  specifications?: Record<string, string>;
  specificationBadges?: string[];
  grade?: string;
  reusable?: boolean;
  dimensions?: string;
}): AssetReuseTierInfo {
  const normType = (material.type || material.materialType || '').toLowerCase().trim();
  const normName = (material.name || '').toLowerCase().trim();
  const normCondition = (material.condition || '').toLowerCase().trim();
  const specs = material.specifications || {};
  const badges = (material.specificationBadges || []).map((b) => b.toLowerCase());

  // Check explicit condition keywords that dictate scrap / downcycling
  const isScrapCondition =
    normCondition === 'poor' ||
    normCondition === 'bent_scrap' ||
    normName.includes('bent scrap') ||
    normName.includes('melting scrap') ||
    normName.includes('crushed') ||
    normName.includes('rubble') ||
    normName.includes('broken') ||
    normName.includes('cullet') ||
    /\b(dust|powder|gsb)\b/i.test(normName) ||
    badges.some((b) => b.includes('bent scrap') || b.includes('rubble') || b.includes('crushed'));

  // If explicitly flagged as scrap or crushed material
  if (isScrapCondition && !normName.includes('intact')) {
    return ASSET_REUSE_TIERS.category_b_recycled_aggregate;
  }

  // Steel classification
  if (normType === 'steel') {
    // Structural I-Beams, channels, angles, columns, straight lengths
    const isStructuralOrStraight =
      normName.includes('beam') ||
      normName.includes('i-beam') ||
      normName.includes('column') ||
      normName.includes('girder') ||
      normName.includes('channel') ||
      normName.includes('angle') ||
      normName.includes('straight') ||
      normName.includes('structural') ||
      specs['Condition']?.toLowerCase().includes('straight') ||
      specs['Form']?.toLowerCase().includes('straight') ||
      badges.some((b) => b.includes('straight') || b.includes('beam') || b.includes('structural'));

    if (isStructuralOrStraight) {
      return ASSET_REUSE_TIERS.category_a_direct_reuse;
    }

    if (normCondition === 'good' || material.grade === 'A') {
      return ASSET_REUSE_TIERS.category_a_direct_reuse;
    }

    return ASSET_REUSE_TIERS.category_b_recycled_aggregate;
  }

  // Solar classification: Panels/Inverters are Category A unless broken
  if (normType === 'solar' || normName.includes('solar')) {
    const isBrokenSolar = normName.includes('cell scrap') || specs['Status']?.toLowerCase().includes('salvage');
    return isBrokenSolar
      ? ASSET_REUSE_TIERS.category_b_recycled_aggregate
      : ASSET_REUSE_TIERS.category_a_direct_reuse;
  }

  // Glass classification: Facades and Panes are Category A; Cullet is Category B
  if (normType === 'glass') {
    const isFacadeOrPane =
      normName.includes('facade') ||
      normName.includes('curtain') ||
      normName.includes('pane') ||
      normName.includes('window') ||
      normName.includes('double') ||
      normName.includes('toughened') ||
      normName.includes('dgu');

    return isFacadeOrPane
      ? ASSET_REUSE_TIERS.category_a_direct_reuse
      : ASSET_REUSE_TIERS.category_b_recycled_aggregate;
  }

  // Timber classification: Teak Wood, heritage doors, chaukhats, intact planks are Category A
  if (normType === 'timber' || normName.includes('teak') || normName.includes('wood')) {
    const isIntactTimber =
      normName.includes('teak') ||
      normName.includes('door') ||
      normName.includes('frame') ||
      normName.includes('plank') ||
      normName.includes('chaukhat') ||
      normCondition === 'good' ||
      material.grade === 'A';

    return isIntactTimber
      ? ASSET_REUSE_TIERS.category_a_direct_reuse
      : ASSET_REUSE_TIERS.category_b_recycled_aggregate;
  }

  // Brick classification: Intact Reclaimed Red Bricks are Category A; Broken Bats are Category B
  if (normType === 'brick' || normName.includes('brick')) {
    const isIntactBrick =
      normName.includes('intact') ||
      normName.includes('reclaimed red') ||
      normName.includes('cleaned') ||
      normCondition === 'good';

    return isIntactBrick
      ? ASSET_REUSE_TIERS.category_a_direct_reuse
      : ASSET_REUSE_TIERS.category_b_recycled_aggregate;
  }

  // Metals / Copper busbars
  if (normType === 'metals' || normType === 'copper' || normName.includes('copper') || normName.includes('busbar')) {
    return ASSET_REUSE_TIERS.category_a_direct_reuse;
  }

  // Concrete classification: Almost always crushed aggregate (Category B) unless precast structural beams
  if (normType === 'concrete') {
    const isPrecastStructural =
      normName.includes('precast') ||
      normName.includes('beam') ||
      normName.includes('girder') ||
      normName.includes('culvert') ||
      normName.includes('slab');

    return isPrecastStructural
      ? ASSET_REUSE_TIERS.category_a_direct_reuse
      : ASSET_REUSE_TIERS.category_b_recycled_aggregate;
  }

  // Fallback on explicit reusable boolean or condition
  return material.reusable === true || normCondition === 'good'
    ? ASSET_REUSE_TIERS.category_a_direct_reuse
    : ASSET_REUSE_TIERS.category_b_recycled_aggregate;
}

/**
 * Calculates financial value comparison between GreenLoop Direct Reuse vs Downcycling
 */
export function calculateDirectReuseEconomicValue(params: {
  materialType: string;
  quantityT: number;
  virginRatePerT?: number;
  actualRatePerT?: number;
  materialName?: string;
}): {
  tier: AssetReuseTier;
  tierInfo: AssetReuseTierInfo;
  virginTotalRupees: number;
  directReuseTotalRupees: number;
  downcyclingScrapTotalRupees: number;
  valueRetainedAboveDowncyclingRupees: number;
  valueRetentionPercentage: number;
  carbonAvoidanceRatioPct: number;
  downcyclingComparisonMessage: string;
} {
  const normType = params.materialType.toLowerCase().trim();
  const tierInfo = classifyAssetReuseCategory({ type: params.materialType, name: params.materialName });

  // Standard Indian Virgin Benchmarks
  const virginRates: Record<string, number> = {
    steel: 65000,
    solar: 250000, // per tonne of modules (~20 panels)
    glass: 45000,
    timber: 55000,
    brick: 7500,
    concrete: 4650,
  };

  const defaultScrapRates: Record<string, number> = {
    steel: 31000, // Furnace melting scrap
    solar: 15000, // E-waste shredding rate
    glass: 3000,  // Glass cullet melting rate
    timber: 2500, // Biomass fuel / chip rate
    brick: 350,   // Sub-base rubble rate
    concrete: 400, // Crushed GSB aggregate rate
  };

  const virginRate = params.virginRatePerT || virginRates[normType] || 15000;
  const scrapRate = defaultScrapRates[normType] || Math.round(virginRate * 0.15);

  const directReuseRate = params.actualRatePerT || Math.round(virginRate * 0.70); // 70% virgin benchmark
  const qty = Math.max(1, params.quantityT);

  const virginTotal = Math.round(virginRate * qty);
  const directReuseTotal = Math.round(directReuseRate * qty);
  const downcyclingScrapTotal = Math.round(scrapRate * qty);

  const valueRetained = Math.max(0, directReuseTotal - downcyclingScrapTotal);
  const valueRetentionPct = Math.round((directReuseTotal / virginTotal) * 100);

  const downcyclingComparisonMessage =
    tierInfo.tier === 'category_a_direct_reuse'
      ? `By listing as Category A: Direct Reuse, you capture ₹${directReuseTotal.toLocaleString('en-IN')} (70% of virgin price), preserving ₹${valueRetained.toLocaleString('en-IN')} that would be destroyed by TraceWaste360 downcycling crushers.`
      : `Category B bulk aggregate / melt scrap priced at ₹${scrapRate.toLocaleString('en-IN')}/t commodity rate for road sub-base and induction melting furnaces.`;

  return {
    tier: tierInfo.tier,
    tierInfo,
    virginTotalRupees: virginTotal,
    directReuseTotalRupees: directReuseTotal,
    downcyclingScrapTotalRupees: downcyclingScrapTotal,
    valueRetainedAboveDowncyclingRupees: valueRetained,
    valueRetentionPercentage: valueRetentionPct,
    carbonAvoidanceRatioPct: tierInfo.tier === 'category_a_direct_reuse' ? 100 : 25,
    downcyclingComparisonMessage,
  };
}

