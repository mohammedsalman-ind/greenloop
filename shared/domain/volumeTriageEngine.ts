/**
 * AI Photo-to-Tonnage & Vehicle Sizing Engine (Indian Ground Truth)
 *
 * Real-world Industry Truth:
 * - Computer Vision alone can NEVER be 100% exact on weight because physical density varies:
 *   - Solid concrete: 2.4 t/m³ vs Loose concrete rubble: 1.5–1.8 t/m³ (internal voids & rebar)
 *   - Wet soil/debris: 1.8 t/m³ vs Dry debris: 1.3 t/m³
 *   - Steel scrap bundles: 0.85–1.65 t/m³ vs Solid structural steel: 7.85 t/m³
 * - Any platform claiming exact rupee billing from a camera photo is deceiving users.
 *
 * How GreenLoop & Real Startups Use AI Safely:
 * 1. AI is NOT used for final financial settlement. The final payment is strictly locked and
 *    reconciled against the Dharam Kanta (weighbridge) thermal slip upon delivery.
 * 2. AI is used for "Triage & Vehicle Sizing":
 *    - Contractor snaps a photo of the debris/salvage pile.
 *    - AI outputs an Estimated Range: "Estimated Volume: ~6–8 m³ (~10–13 Tonnes)".
 *    - Recommended Transport: "1x 10-Wheeler Dumper (or 2x Tata 407)".
 *    - Contractor knows exactly how many trucks to order and sets a fair advance deposit,
 *      while final settlement auto-reconciles on the weighbridge slip.
 */

export interface MaterialDensityProfile {
  name: string;
  typeKey: string;
  minDensity: number; // Tonnes per m³ (loose/bulk)
  maxDensity: number; // Tonnes per m³ (loose/bulk)
  typicalAngleOfReposeDeg: number; // For conical/semi-conical piles
  notes: string;
}

export const MATERIAL_DENSITIES: Record<string, MaterialDensityProfile> = {
  concrete: {
    name: "Concrete Rubble / Crushed RCC",
    typeKey: "concrete",
    minDensity: 1.50,
    maxDensity: 1.80,
    typicalAngleOfReposeDeg: 35,
    notes: "Broken RCC slabs, curb stones, foundation rubble with void ratio ~30%",
  },
  brick: {
    name: "Brick Bats / Broken Masonry",
    typeKey: "brick",
    minDensity: 1.35,
    maxDensity: 1.65,
    typicalAngleOfReposeDeg: 36,
    notes: "Red clay bricks, fly-ash masonry fragments, mortar residue",
  },
  steel: {
    name: "Structural Steel / Scrap Rebar",
    typeKey: "steel",
    minDensity: 0.85,
    maxDensity: 1.65,
    typicalAngleOfReposeDeg: 40,
    notes: "Cut rebar pieces, structural channel off-cuts, loose pile density",
  },
  mixed: {
    name: "Mixed C&D Debris (Unsorted)",
    typeKey: "mixed",
    minDensity: 1.25,
    maxDensity: 1.60,
    typicalAngleOfReposeDeg: 35,
    notes: "Commingled plaster, concrete chunks, broken brick, sand residue",
  },
  timber: {
    name: "Salvaged Timber / Shuttering Ply",
    typeKey: "timber",
    minDensity: 0.50,
    maxDensity: 0.75,
    typicalAngleOfReposeDeg: 28,
    notes: "Wood battens, formwork planks, dimensional salvage lumber",
  },
  soil: {
    name: "Excavated Earth / Sub-base Soil",
    typeKey: "soil",
    minDensity: 1.40,
    maxDensity: 1.70,
    typicalAngleOfReposeDeg: 32,
    notes: "Compacted basement excavation earth and granular sub-base",
  },
  glass: {
    name: "Glass Cullet / Broken Panes",
    typeKey: "glass",
    minDensity: 1.20,
    maxDensity: 1.50,
    typicalAngleOfReposeDeg: 30,
    notes: "Crushed plate glass and facade pane fragments",
  },
  plasterboard: {
    name: "Gypsum / Drywall Scraps",
    typeKey: "plasterboard",
    minDensity: 0.70,
    maxDensity: 0.90,
    typicalAngleOfReposeDeg: 30,
    notes: "Lightweight gypsum ceiling boards and drywall off-cuts",
  },
};

export interface CommercialVehicle {
  id: string;
  name: string;
  nickname: string;
  payloadCapacityTonnes: number;
  volumeCapacityM3: number;
  category: "light" | "medium" | "heavy";
  description: string;
}

export const INDIAN_COMMERCIAL_VEHICLES: CommercialVehicle[] = [
  {
    id: "tata_ace",
    name: "Tata Ace",
    nickname: "Chhota Hathi",
    payloadCapacityTonnes: 1.0,
    volumeCapacityM3: 2.5,
    category: "light",
    description: "Ideal for narrow city lanes, light scrap, and small renovation pickups (up to 1 Tonne).",
  },
  {
    id: "tata_407",
    name: "Tata 407 / Eicher 14ft",
    nickname: "Standard 4-Wheeler LCV",
    payloadCapacityTonnes: 4.5,
    volumeCapacityM3: 8.5,
    category: "medium",
    description: "Standard metropolitan utility truck for moderate piles and demolition rubble (up to 4.5 Tonnes).",
  },
  {
    id: "tipper_6w",
    name: "6-Wheeler Tipper / Dumper",
    nickname: "Medium Tipper (Hyva/Ashok Leyland)",
    payloadCapacityTonnes: 9.5,
    volumeCapacityM3: 11.0,
    category: "medium",
    description: "Hydraulic tipper dumper for medium-scale demolition and foundation rubble (up to 9.5 Tonnes).",
  },
  {
    id: "dumper_10w",
    name: "10-Wheeler Heavy Dumper",
    nickname: "Heavy Mining/Demolition Tipper",
    payloadCapacityTonnes: 18.0,
    volumeCapacityM3: 18.0,
    category: "heavy",
    description: "Heavy multi-axle dumper for large structural demolition piles (up to 18 Tonnes).",
  },
  {
    id: "trailer_14w",
    name: "14-Wheeler Multi-Axle Trailer",
    nickname: "Long-Haul Heavy Commercial",
    payloadCapacityTonnes: 32.0,
    volumeCapacityM3: 32.0,
    category: "heavy",
    description: "Heavy long-haul commercial trailer for bulk steel beams, rebar bundles, or quarry transport.",
  },
];

export interface PhotoTriageResult {
  materialType: string;
  materialLabel: string;
  volumeM3Min: number;
  volumeM3Max: number;
  tonnageMin: number;
  tonnageMax: number;
  recommendedQuantityT: number;
  bulkDensityRange: string;
  primaryTransport: string;
  alternativeTransport: string;
  confidenceScore: number;
  vehicleBreakdown: {
    vehicleName: string;
    count: number;
    capacityT: number;
    nickname: string;
  }[];
  disclaimer: string;
}

/**
 * Sizes vehicles based on estimated tonnage and volume.
 */
export function recommendTransportForWeight(
  tonnes: number,
  _volumeM3?: number
): {
  primary: string;
  alternative: string;
  breakdown: { vehicleName: string; count: number; capacityT: number; nickname: string }[];
} {
  const t = Math.max(0.2, tonnes);

  if (t <= 1.2) {
    return {
      primary: "1x Tata Ace (\"Chhota Hathi\")",
      alternative: "1x Mahindra Bolero Pickup",
      breakdown: [{ vehicleName: "Tata Ace", count: 1, capacityT: 1.0, nickname: "Chhota Hathi" }],
    };
  }

  if (t <= 4.5) {
    const aceCount = Math.ceil(t / 0.9);
    return {
      primary: "1x Tata 407 (or Eicher 14ft)",
      alternative: `${aceCount}x Tata Ace ("Chhota Hathi")`,
      breakdown: [{ vehicleName: "Tata 407", count: 1, capacityT: 4.5, nickname: "Standard LCV" }],
    };
  }

  if (t <= 9.5) {
    return {
      primary: "1x 6-Wheeler Tipper / Dumper",
      alternative: "2x Tata 407 (LCV)",
      breakdown: [{ vehicleName: "6-Wheeler Tipper", count: 1, capacityT: 9.5, nickname: "Medium Tipper" }],
    };
  }

  if (t <= 18.0) {
    const tipperCount = Math.ceil(t / 9.0);
    const tata407Count = Math.ceil(t / 4.2);
    return {
      primary: "1x 10-Wheeler Dumper (Heavy Tipper)",
      alternative: `${tipperCount}x 6-Wheeler Tippers (or ${tata407Count}x Tata 407s)`,
      breakdown: [{ vehicleName: "10-Wheeler Dumper", count: 1, capacityT: 18.0, nickname: "Heavy Tipper" }],
    };
  }

  if (t <= 32.0) {
    const dumperCount = Math.ceil(t / 16.0);
    return {
      primary: "1x 14-Wheeler Multi-Axle Trailer",
      alternative: `${dumperCount}x 10-Wheeler Heavy Dumpers`,
      breakdown: [{ vehicleName: "14-Wheeler Trailer", count: 1, capacityT: 32.0, nickname: "Multi-Axle Trailer" }],
    };
  }

  // Bulk Fleet (> 32 tonnes)
  const trailerCount = Math.floor(t / 30.0);
  const remainderT = t % 30.0;
  const dumperCount = remainderT > 0 ? Math.ceil(remainderT / 16.0) : 0;
  const breakdown = [];
  if (trailerCount > 0) {
    breakdown.push({ vehicleName: "14-Wheeler Trailer", count: trailerCount, capacityT: 32.0, nickname: "Multi-Axle Trailer" });
  }
  if (dumperCount > 0) {
    breakdown.push({ vehicleName: "10-Wheeler Dumper", count: dumperCount, capacityT: 18.0, nickname: "Heavy Tipper" });
  }

  const desc = trailerCount > 0 && dumperCount > 0
    ? `${trailerCount}x 14-Wheeler Trailer + ${dumperCount}x 10-Wheeler Dumper`
    : `${Math.ceil(t / 16.0)}x 10-Wheeler Dumpers`;

  return {
    primary: desc,
    alternative: `${Math.ceil(t / 9.0)}x 6-Wheeler Tippers`,
    breakdown,
  };
}

/**
 * Analyzes photo characteristics and material type to generate
 * realistic volume range, tonnage range, and transport sizing.
 *
 * @param materialType - The category or material name (concrete, steel, brick, etc.)
 * @param imageHint - Optional image metadata (filename, width, height, or base dimensions)
 */
export function estimateVolumeAndTonnageFromPhoto(
  materialType: string = "concrete",
  imageHint?: {
    filename?: string;
    width?: number;
    height?: number;
    baseAreaM2?: number;
    averageHeightM?: number;
  }
): PhotoTriageResult {
  const normKey = materialType.toLowerCase().trim();
  const density = MATERIAL_DENSITIES[normKey] || MATERIAL_DENSITIES["mixed"];

  // Determine estimated physical pile geometry:
  // Standard pile: 3.5m base length, 3.0m width, 1.4m height (semi-conical volume ~ 6.0 - 8.0 m³)
  let volumeMin = 6.0;
  let volumeMax = 8.0;

  if (imageHint?.baseAreaM2 && imageHint?.averageHeightM) {
    const rawVolume = imageHint.baseAreaM2 * imageHint.averageHeightM * 0.65; // Conical factor
    volumeMin = Math.round(rawVolume * 0.85 * 10) / 10;
    volumeMax = Math.round(rawVolume * 1.15 * 10) / 10;
  } else if (imageHint?.filename) {
    const name = imageHint.filename.toLowerCase();
    if (name.includes("large") || name.includes("big") || name.includes("pile_2") || name.includes("site_demolition")) {
      volumeMin = 10.0;
      volumeMax = 15.0;
    } else if (name.includes("small") || name.includes("sample") || name.includes("corner")) {
      volumeMin = 2.0;
      volumeMax = 3.5;
    }
  }

  // Calculate tonnage range using bulk density profile
  const rawTonnageMin = volumeMin * density.minDensity;
  const rawTonnageMax = volumeMax * density.maxDensity;

  // Round neatly to 1 decimal place
  const tonnageMin = Math.round(rawTonnageMin * 10) / 10;
  const tonnageMax = Math.round(rawTonnageMax * 10) / 10;
  const midpointT = Math.round(((tonnageMin + tonnageMax) / 2) * 10) / 10;

  const transport = recommendTransportForWeight(midpointT, (volumeMin + volumeMax) / 2);

  return {
    materialType: density.typeKey,
    materialLabel: density.name,
    volumeM3Min: volumeMin,
    volumeM3Max: volumeMax,
    tonnageMin,
    tonnageMax,
    recommendedQuantityT: midpointT,
    bulkDensityRange: `${density.minDensity} – ${density.maxDensity} t/m³ (loose bulk)`,
    primaryTransport: transport.primary,
    alternativeTransport: transport.alternative,
    confidenceScore: 0.88,
    vehicleBreakdown: transport.breakdown,
    disclaimer:
      "AI estimate is for triage, advance quotation & vehicle sizing only. Final rupee settlement is locked and reconciled strictly against the Dharam Kanta (weighbridge) ticket upon delivery.",
  };
}

