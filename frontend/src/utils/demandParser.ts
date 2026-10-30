import type { MaterialTypeKey } from "@shared/domain/types";

export interface ParsedDemandQuery {
  rawQuery: string;
  hasExplicitQuantity: boolean;
  quantity: number;
  hasExplicitMaterial: boolean;
  materialType: MaterialTypeKey;
  materialLabel: string;
  hasExplicitLocation: boolean;
  location: string;
  remainingKeywords: string[];
}

const MATERIAL_MAP: { key: MaterialTypeKey; aliases: string[] }[] = [
  { key: "steel", aliases: ["steel", "rebar", "rebars", "tmt", "rod", "rods", "iron", "beam", "beams", "girders", "metal", "structural steel", "angles", "channels", "mesh", "wire"] },
  { key: "concrete", aliases: ["concrete", "aggregate", "aggregates", "rubble", "cement", "rcc", "crushed concrete", "ballast", "precast", "blocks"] },
  { key: "brick", aliases: ["brick", "bricks", "clay brick", "fly ash", "flyash", "masonry", "paver", "pavers", "red brick"] },
  { key: "timber", aliases: ["timber", "wood", "plywood", "lumber", "planks", "hardwood", "softwood", "joists", "scaffolding"] },
  { key: "glass", aliases: ["glass", "glazing", "panes", "sheets", "window glass", "toughened"] },
  { key: "plasterboard", aliases: ["plasterboard", "gypsum", "drywall", "gypboard", "board", "plaster"] },
];

const KNOWN_LOCATIONS = [
  "noida", "greater noida", "gurgaon", "gurugram", "delhi", "new delhi", "delhi/ncr", "delhi ncr",
  "pune", "mumbai", "navi mumbai", "thane", "chakan", "panvel", "faridabad", "ghaziabad",
  "bangalore", "bengaluru", "hyderabad", "chennai", "kolkata", "ahmedabad", "surat", "jaipur",
  "lucknow", "chandigarh", "manesar", "sonipat", "kalyan"
];

/**
 * Intelligent IndiaMART-style query parser for demand broadcasts and material searches.
 * Handles inputs like "100t Steel Rods Noida", "50 tons concrete Pune", "Brick in Gurgaon".
 */
export function parseDemandQuery(
  query: string,
  defaults: {
    type?: string;
    location?: string;
    minimumQuantity?: string | number;
    userLocation?: string;
  } = {}
): ParsedDemandQuery {
  const text = (query || "").trim();
  let quantity = Number(defaults.minimumQuantity) || 0;
  let hasExplicitQuantity = false;

  // Extract quantity: e.g. "100t", "100 t", "100 tonnes", "100 tons", "100 MT"
  const qtyMatch = text.match(/(?:^|\s)(\d+(?:\.\d+)?)\s*(?:t\b|tons?\b|tonnes?\b|mt\b)/i)
    || text.match(/(?:^|\s)(\d+(?:\.\d+)?)\s*t(?=[^a-z0-9]|$)/i);
  if (qtyMatch) {
    quantity = Number(qtyMatch[1]);
    hasExplicitQuantity = true;
  }

  let materialType: MaterialTypeKey | "" = (defaults.type as MaterialTypeKey) || "";
  let hasExplicitMaterial = false;
  const lower = text.toLowerCase();

  for (const item of MATERIAL_MAP) {
    for (const alias of item.aliases) {
      const regex = new RegExp(`\\b${alias.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&")}\\b`, "i");
      if (regex.test(lower)) {
        materialType = item.key;
        hasExplicitMaterial = true;
        break;
      }
    }
    if (hasExplicitMaterial) break;
  }

  if (!materialType) {
    materialType = (defaults.type as MaterialTypeKey) || "steel";
  }

  let location = defaults.location || "";
  let hasExplicitLocation = false;

  for (const loc of KNOWN_LOCATIONS) {
    const regex = new RegExp(`\\b${loc.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&")}\\b`, "i");
    if (regex.test(lower)) {
      location = loc.split(/[\s/]+/).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
      hasExplicitLocation = true;
      break;
    }
  }

  if (!hasExplicitLocation) {
    const inMatch = text.match(/\bin\s+([A-Za-z]+)/i);
    if (inMatch) {
      location = inMatch[1].charAt(0).toUpperCase() + inMatch[1].slice(1);
      hasExplicitLocation = true;
    }
  }

  if (!location) {
    location = defaults.userLocation || defaults.location || "Delhi / NCR";
  }

  // Filter out quantity, material, and location words to isolate remaining keywords
  let remainingText = lower;
  if (qtyMatch) remainingText = remainingText.replace(qtyMatch[0].toLowerCase(), " ");
  for (const item of MATERIAL_MAP) {
    for (const alias of item.aliases) {
      remainingText = remainingText.replace(new RegExp(`\\b${alias}\\b`, "gi"), " ");
    }
  }
  for (const loc of KNOWN_LOCATIONS) {
    remainingText = remainingText.replace(new RegExp(`\\b${loc}\\b`, "gi"), " ");
  }
  remainingText = remainingText.replace(/\bin\b/gi, " ");

  const remainingKeywords = remainingText
    .split(/\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 1 && !/^\d+$/.test(s));

  return {
    rawQuery: text,
    hasExplicitQuantity,
    quantity: quantity > 0 ? quantity : (Number(defaults.minimumQuantity) || 25),
    hasExplicitMaterial,
    materialType,
    materialLabel: materialType.charAt(0).toUpperCase() + materialType.slice(1),
    hasExplicitLocation,
    location,
    remainingKeywords,
  };
}

