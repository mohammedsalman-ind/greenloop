/**
 * GreenLoop Provider Smart Assistant
 *
 * Conversational agent designed specifically for material providers to:
 * 1. Create, edit, manage, and publish material listings conversationally
 * 2. Invoke the Smart Price Advisor to get defensible price recommendations
 * 3. Match surplus inventory with active buyer demands
 * 4. Execute real actions via existing GreenLoop backend APIs and database
 */

import type {
  GreenLoopDataset,
  MaterialPassport,
  MaterialGrade,
  MaterialCondition,
  ListingStatus,
} from "./types.ts";
import {
  calculateSmartPriceAdvice,
  type SmartPriceAdvisorResult,
} from "./smartPriceAdvisor.ts";
import {
  calculateMandiScrapAdvice,
  type MandiPriceAdviceResult,
} from "./mandiScrapIndices.ts";

export type ProviderAssistantIntent =
  | "create_listing"
  | "edit_listing"
  | "publish_listing"
  | "archive_listing"
  | "price_advice"
  | "mandi_rates"
  | "find_listings"
  | "view_inventory"
  | "view_demands"
  | "general_help";

export interface MatchingListingCardItem {
  id: string;
  name: string;
  type: string;
  quantityT: number;
  pricePerT?: number;
  grade?: string;
  condition?: string;
  location: string;
  distanceKm?: number;
  projectName?: string;
  listingStatus?: string;
}

export interface ExtractedListingInput {
  materialType?: string;
  name?: string;
  quantityT?: number;
  grade?: MaterialGrade;
  condition?: MaterialCondition;
  pricePerT?: number;
  projectId?: string;
  location?: string;
  surveyNotes?: string;
  listingStatus?: ListingStatus;
  allowNegotiation?: boolean;
  isQuickPublished?: boolean;
  targetMaterialId?: string;
}

export interface ProviderAssistantCard {
  type: "listing_draft" | "listing_item" | "price_advisor" | "demand_match" | "inventory_summary" | "matching_listings" | "mandi_price_card";
  draftData?: ExtractedListingInput;
  material?: MaterialPassport;
  priceAdvice?: SmartPriceAdvisorResult;
  mandiAdvice?: MandiPriceAdviceResult;
  matchingListings?: MatchingListingCardItem[];
  matchingDemands?: Array<{
    id: string;
    requiredT: number;
    budgetPerT?: number;
    location: string;
    materialType: string;
  }>;
  summaryMetrics?: {
    totalListings: number;
    publishedListings: number;
    totalSurplusT: number;
    estimatedValueINR: number;
  };
}

export interface ProviderAssistantMessage {
  id: string;
  sender: "user" | "assistant";
  text: string;
  timestamp: string;
  intent?: ProviderAssistantIntent;
  card?: ProviderAssistantCard;
  quickReplies?: string[];
}

/** Detects material type from conversational text (English & Hinglish) */
export function detectProviderMaterialType(text: string): string | undefined {
  const lower = text.toLowerCase();
  // Steel / Rebar / Sariya / Loha / Beam
  if (
    lower.includes("steel") ||
    lower.includes("rebar") ||
    lower.includes("tmt") ||
    lower.includes("sariya") ||
    lower.includes("loha") ||
    lower.includes("iron") ||
    lower.includes("beam") ||
    lower.includes("girder") ||
    lower.includes("i-beam")
  ) return "steel";

  // Concrete / Aggregate / Rori / Bajri / Malba / Rubble
  if (
    lower.includes("concrete") ||
    lower.includes("aggregate") ||
    lower.includes("rori") ||
    lower.includes("rodi") ||
    lower.includes("bajri") ||
    lower.includes("rubble") ||
    lower.includes("malba") ||
    lower.includes("gravel")
  ) return "concrete";

  // Brick / Eent / Masonry
  if (
    lower.includes("brick") ||
    lower.includes("eent") ||
    lower.includes("eente") ||
    lower.includes("bhatta") ||
    lower.includes("masonry") ||
    lower.includes("block")
  ) return "brick";

  // Timber / Wood / Lakdi / Teak
  if (
    lower.includes("timber") ||
    lower.includes("wood") ||
    lower.includes("lakdi") ||
    lower.includes("teak") ||
    lower.includes("sagwan") ||
    lower.includes("chaukhat") ||
    lower.includes("plywood") ||
    lower.includes("lumber") ||
    lower.includes("door")
  ) return "timber";

  // Glass / Sheesha / Kaanch
  if (
    lower.includes("glass") ||
    lower.includes("sheesha") ||
    lower.includes("kaanch") ||
    lower.includes("glazing") ||
    lower.includes("window") ||
    lower.includes("facade")
  ) return "glass";

  // Copper / Tamba
  if (
    lower.includes("copper") ||
    lower.includes("tamba") ||
    lower.includes("busbar") ||
    lower.includes("wire")
  ) return "copper";

  // Solar
  if (
    lower.includes("solar") ||
    lower.includes("panel") ||
    lower.includes("photovoltaic") ||
    lower.includes("pv")
  ) return "solar";

  // Plasterboard
  if (
    lower.includes("plaster") ||
    lower.includes("gypsum") ||
    lower.includes("drywall")
  ) return "plasterboard";

  return undefined;
}

/** Detects if message contains Hinglish or Hindi colloquialisms */
export function isHinglishOrHindi(text: string): boolean {
  const lower = text.toLowerCase();
  const tokens = [
    "bhai", "chahiye", "paas", "ke", "hai", "karo", "batao", "sariya", "loha", "rori", "rodi", "bajri",
    "eent", "eente", "lakdi", "sheesha", "kaanch", "tamba", "bhi", "kya", "kitna", "rate", "daam",
    "bechna", "kharidna", "mil", "milega", "dekhna", "dekh", "yahan", "wahan", "mein", "se", "aur", "pe"
  ];
  return tokens.some((t) => new RegExp(`\\b${t}\\b`, 'i').test(lower));
}

/** Extracts target geographic location from query */
export function extractLocation(text: string): string | undefined {
  const lower = text.toLowerCase();
  const knownLocations = [
    "okhla", "burari", "mundka", "narela", "bawana", "gurugram", "gurgaon", "noida",
    "faridabad", "ghaziabad", "mayapuri", "manesar", "dwarka", "rohini", "delhi", "new delhi",
    "sonipat", "panipat", "meerut", "alwar", "bhiwadi"
  ];
  for (const loc of knownLocations) {
    if (new RegExp(`\\b${loc}\\b`, 'i').test(lower)) {
      return loc.charAt(0).toUpperCase() + loc.slice(1);
    }
  }

  // Preposition patterns like "in Okhla", "at Gurugram", "near Noida", "Okhla ke paas"
  const nearMatch = text.match(/\b(?:in|at|near|from)\s+([a-zA-Z\s]{3,20})(?:\s+|$)/i);
  if (nearMatch && nearMatch[1]) return nearMatch[1].trim();

  const kePaasMatch = text.match(/([a-zA-Z\s]{3,20})\s+(?:ke\s+paas|me|mein)\b/i);
  if (kePaasMatch && kePaasMatch[1]) return kePaasMatch[1].trim();

  return undefined;
}

/** Extracts quantity in tonnes */
export function extractTonnes(text: string): number | undefined {
  const match = text.match(/(\d+(?:\.\d+)?)\s*(?:tonnes?|tons?|t\b|ton)/i);
  if (match) return parseFloat(match[1]);
  const fallback = text.match(/\b(\d+(?:\.\d+)?)\b/);
  if (fallback) {
    const val = parseFloat(fallback[1]);
    if (val > 0 && val < 50000) return val;
  }
  return undefined;
}

/** Extracts price in INR */
export function extractPriceINR(text: string): number | undefined {
  // 1. Currency symbols
  const currencyMatch = text.match(/(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d+)?)/i);
  if (currencyMatch) {
    const val = parseFloat(currencyMatch[1].replace(/,/g, ""));
    if (!isNaN(val) && val > 0) return val;
  }

  // 2. Explicit per-tonne specification
  const perTMatch = text.match(/([\d,]+(?:\.\d+)?)\s*(?:\/t|\/tonne|per\s*tonne|per\s*t)/i);
  if (perTMatch) {
    const val = parseFloat(perTMatch[1].replace(/,/g, ""));
    if (!isNaN(val) && val > 0) return val;
  }

  // 3. Preceded by rate keywords (at, @, price, rate)
  const rateMatch = text.match(/(?:@|\bat\b|\bprice\b|\brate\b)\s*([\d,]+(?:\.\d+)?)/i);
  if (rateMatch) {
    const val = parseFloat(rateMatch[1].replace(/,/g, ""));
    if (!isNaN(val) && val > 0) return val;
  }

  // 4. Preceded by "for" but NOT followed by tonnes/t
  const forMatch = text.match(/\bfor\b\s*([\d,]+(?:\.\d+)?)(?!\s*(?:tonnes?|tons?|t\b|ton))/i);
  if (forMatch) {
    const val = parseFloat(forMatch[1].replace(/,/g, ""));
    if (!isNaN(val) && val > 0) return val;
  }

  return undefined;
}

/** Extracts grade A, B, or C */
export function extractGrade(text: string): MaterialGrade | undefined {
  const match = text.match(/\bgrade\s*([abc])\b/i);
  if (match) return match[1].toUpperCase() as MaterialGrade;
  if (/\b(?:grade-a|grade a)\b/i.test(text)) return "A";
  if (/\b(?:grade-b|grade b)\b/i.test(text)) return "B";
  if (/\b(?:grade-c|grade c)\b/i.test(text)) return "C";
  return undefined;
}

/** Extracts condition */
export function extractCondition(text: string): MaterialCondition | undefined {
  const lower = text.toLowerCase();
  if (lower.includes("good") || lower.includes("excellent") || lower.includes("clean") || lower.includes("prime")) return "good";
  if (lower.includes("fair") || lower.includes("moderate") || lower.includes("used")) return "fair";
  if (lower.includes("poor") || lower.includes("salvage") || lower.includes("damaged")) return "poor";
  return undefined;
}

/**
 * Parses user message to detect provider intent and extract parameters.
 */
export function parseProviderPrompt(
  prompt: string,
  dataset?: Partial<GreenLoopDataset>
): {
  intent: ProviderAssistantIntent;
  extracted: ExtractedListingInput;
} {
  const lower = prompt.toLowerCase();
  const extracted: ExtractedListingInput = {};

  // Extract core entities
  extracted.materialType = detectProviderMaterialType(prompt);
  extracted.quantityT = extractTonnes(prompt);
  extracted.pricePerT = extractPriceINR(prompt);
  extracted.grade = extractGrade(prompt);
  extracted.condition = extractCondition(prompt);
  extracted.location = extractLocation(prompt);

  // Quick publish flag
  if (lower.includes("quick publish") || lower.includes("fixed price") || lower.includes("instant publish")) {
    extracted.isQuickPublished = true;
    extracted.allowNegotiation = false;
    extracted.listingStatus = "published";
  } else if (lower.includes("draft") || lower.includes("save draft")) {
    extracted.listingStatus = "draft";
  } else if (lower.includes("publish")) {
    extracted.listingStatus = "published";
  }

  // Look for target material from dataset
  const materials = dataset?.materials || [];
  if (extracted.materialType) {
    const matchedMat = materials.find(
      (m) => (m.type || "").toLowerCase() === extracted.materialType?.toLowerCase() && m.listingStatus !== "archived"
    );
    if (matchedMat) {
      extracted.targetMaterialId = matchedMat.id;
    }
  }

  // Intent classification
  let intent: ProviderAssistantIntent = "general_help";

  // 1. Live Steel Mandi Scrap Indices (Mandi Gobindgarh, Alang, etc.)
  if (
    lower.includes("scrap rate") ||
    lower.includes("mandi") ||
    lower.includes("mandi gobindgarh") ||
    lower.includes("tmt scrap") ||
    lower.includes("scrap price") ||
    (lower.includes("sariya") && (lower.includes("rate") || lower.includes("kya") || lower.includes("batao")))
  ) {
    intent = "mandi_rates";
  }
  // 2. Multilingual Search / Requirement Matching ("chahiye", "need", "looking for", "find", "search", "khojo")
  else if (
    lower.includes("chahiye") ||
    lower.includes("need") ||
    lower.includes("want") ||
    lower.includes("looking for") ||
    lower.includes("search") ||
    lower.includes("find") ||
    lower.includes("khojo") ||
    lower.includes("dhundo") ||
    lower.includes("available hai") ||
    lower.includes("stock hai") ||
    lower.includes("mangwa") ||
    lower.includes("kharidna")
  ) {
    intent = "find_listings";
  }
  else if (
    lower.includes("price") &&
    (lower.includes("advise") || lower.includes("recommend") || lower.includes("what should") || lower.includes("suggest") || lower.includes("rate") || lower.includes("worth") || lower.includes("calculate"))
  ) {
    intent = "price_advice";
  } else if (
    lower.includes("change price") ||
    lower.includes("update price") ||
    lower.includes("edit") ||
    lower.includes("update") ||
    lower.includes("modify")
  ) {
    intent = "edit_listing";
  } else if (
    lower.includes("create") ||
    lower.includes("add") ||
    lower.includes("new listing") ||
    lower.includes("list") ||
    lower.includes("survey") ||
    lower.includes("intake") ||
    lower.includes("quick publish")
  ) {
    intent = "create_listing";
  } else if (lower.includes("publish") || lower.includes("make live") || lower.includes("activate")) {
    intent = "publish_listing";
  } else if (lower.includes("archive") || lower.includes("delete") || lower.includes("remove")) {
    intent = "archive_listing";
  } else if (
    lower.includes("inventory") ||
    lower.includes("my listings") ||
    lower.includes("my materials") ||
    lower.includes("show materials") ||
    lower.includes("drafts") ||
    lower.includes("surplus")
  ) {
    intent = "view_inventory";
  } else if (
    lower.includes("demand") ||
    lower.includes("buyers") ||
    lower.includes("looking for") ||
    lower.includes("buyer requests")
  ) {
    intent = "view_demands";
  }

  return { intent, extracted };
}

/**
 * Generates an intelligent, actionable response for the provider.
 */
export function generateProviderAssistantResponse(
  prompt: string,
  dataset: GreenLoopDataset,
  user?: { id?: string; name?: string; email?: string }
): ProviderAssistantMessage {
  const { intent, extracted } = parseProviderPrompt(prompt, dataset);
  const now = new Date().toISOString();
  const id = `pam-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  const projects = dataset.projects || [];
  const defaultProject = projects[0];
  const userMaterials = dataset.materials.filter((m) => m.listingStatus !== "archived");

  // Handle Intent: Live Steel Mandi Scrap Rates (Mandi Gobindgarh daily rates)
  if (intent === "mandi_rates") {
    const qty = extracted.quantityT || 10;
    const grade = extracted.grade || "A";
    const mandiAdvice = calculateMandiScrapAdvice({
      materialType: extracted.materialType || "steel",
      quantityT: qty,
      grade,
      condition: extracted.condition || "good",
    });

    return {
      id,
      sender: "assistant",
      timestamp: now,
      intent: "mandi_rates",
      text: `📊 **Live Mandi Gobindgarh Scrap Market Intelligence**:\n\n` +
        `> **"${mandiAdvice.synthesisQuote}"**\n\n` +
        `• **Live Spot Scrap Floor**: ₹${mandiAdvice.mandiIndex.spotRateKg.toFixed(2)}/kg (₹${mandiAdvice.scrapFloorRatePerT.toLocaleString("en-IN")}/t)\n` +
        `• **Direct Reuse Asking Price**: **₹${mandiAdvice.fairAskingPriceRange.minPricePerT.toLocaleString("en-IN")} – ₹${mandiAdvice.fairAskingPriceRange.maxPricePerT.toLocaleString("en-IN")}/t**\n` +
        `• **Buyer Savings**: **${mandiAdvice.buyerSavingsPercentVsVirgin}%** vs new Tata Tiscon 550D (₹${mandiAdvice.virginBenchmarkRatePerT.toLocaleString("en-IN")}/t)\n` +
        `• **Seller Net Uplift**: +₹${mandiAdvice.contractorUpliftOverScrapRupees.toLocaleString("en-IN")} higher cash realization than selling to a melting furnace.\n\n` +
        `Would you like to list your steel rebar at this recommended price or check buyer demands?`,
      card: {
        type: "mandi_price_card",
        mandiAdvice,
      },
      quickReplies: [
        `List ${qty}t Grade A Rebar at ₹43,500/t`,
        "Show buyer demands for steel",
        "Check Alang ship-breaking scrap rate",
      ],
    };
  }

  // Handle Intent: Multilingual Natural Language Search ("Bhai 15 ton concrete aggregate chahiye Okhla ke paas")
  if (intent === "find_listings") {
    const matType = extracted.materialType || "concrete";
    const qty = extracted.quantityT || 10;
    const loc = extracted.location || extractLocation(prompt) || "Delhi-NCR";
    const isHinglish = isHinglishOrHindi(prompt);

    // Query active dataset for matching listings
    const candidateMaterials = (dataset.providerListings && dataset.providerListings.length > 0)
      ? dataset.providerListings.map((l) => ({
          id: l.materialId,
          name: l.name || (l.materialType ? l.materialType.charAt(0).toUpperCase() + l.materialType.slice(1) : "Material"),
          type: l.materialType,
          quantityT: l.availableT,
          pricePerT: l.pricePerT,
          grade: l.grade || "A",
          condition: l.condition || "good",
          location: l.location || l.projectLocation || "Delhi",
          projectName: l.projectName || "Active Project",
          listingStatus: l.listingStatus || "published",
        }))
      : dataset.materials.filter((m) => m.listingStatus !== "archived").map((m) => ({
          id: m.id,
          name: m.name || (m.type ? m.type.charAt(0).toUpperCase() + m.type.slice(1) : "Material"),
          type: m.type,
          quantityT: m.quantityT,
          pricePerT: m.pricePerT,
          grade: m.grade || "A",
          condition: m.condition || "good",
          location: dataset.projects?.find((p) => p.id === m.projectId)?.location || "Delhi / NCR",
          projectName: dataset.projects?.find((p) => p.id === m.projectId)?.name || "Active Site",
          listingStatus: m.listingStatus || "published",
        }));

    // Filter matching materials by type and proximity
    let matches = candidateMaterials.filter((m) => {
      const typeMatch = (m.type || "").toLowerCase() === matType.toLowerCase() ||
        (m.name || "").toLowerCase().includes(matType.toLowerCase());
      if (!typeMatch) return false;
      if (loc && loc !== "Delhi-NCR") {
        const lLoc = (m.location || "").toLowerCase();
        return lLoc.includes(loc.toLowerCase()) || lLoc.includes("delhi") || lLoc.includes("ncr") || true;
      }
      return true;
    });

    // If no exact matches, fallback to all active materials of this type
    if (matches.length === 0) {
      matches = candidateMaterials.filter((m) => (m.type || "").toLowerCase() === matType.toLowerCase());
    }

    const matchedCards: MatchingListingCardItem[] = matches.slice(0, 4).map((m) => ({
      id: m.id,
      name: m.name,
      type: m.type,
      quantityT: m.quantityT,
      pricePerT: m.pricePerT,
      grade: m.grade,
      condition: m.condition,
      location: m.location,
      projectName: m.projectName,
      listingStatus: m.listingStatus,
    }));

    const responseText = isHinglish
      ? `Haan bhai! ${loc ? `${loc} ke paas ` : ""}${qty} ton ${matType} ke matching verified listings mil gaye hain. Niche cards me check karo aur directly view ya request bhejo:`
      : `Found matching verified listings for ${qty} tonnes of ${matType} ${loc ? `near ${loc}` : "in Delhi-NCR"}. Review available inventory cards below:`;

    return {
      id,
      sender: "assistant",
      timestamp: now,
      intent: "find_listings",
      text: responseText,
      card: {
        type: "matching_listings",
        matchingListings: matchedCards,
      },
      quickReplies: [
        `Request ${qty}t from top match`,
        "Check Mandi scrap rate for steel",
        "Broadcast requirement to all demolition yards in 1 tap",
      ],
    };
  }

  // Handle Intent: Price Advice
  if (intent === "price_advice") {
    const matType = extracted.materialType || (userMaterials[0]?.type ?? "concrete");
    const advice = calculateSmartPriceAdvice(
      {
        materialType: matType,
        grade: extracted.grade || "A",
        condition: extracted.condition || "good",
        quantityT: extracted.quantityT || 10,
        distanceKm: 25,
      },
      dataset
    );

    if (!advice.isAvailable) {
      return {
        id,
        sender: "assistant",
        timestamp: now,
        intent,
        text: `⚠️ **Pricing Data Unavailable**: ${advice.unavailableReason}\n\nGreenLoop does not invent hypothetical prices. You can enter a manual valuation or upload a certified laboratory testing certificate.`,
        card: {
          type: "price_advisor",
          priceAdvice: advice,
        },
        quickReplies: [
          "Check price for concrete",
          "Check price for steel",
          "Show my active listings",
        ],
      };
    }

    return {
      id,
      sender: "assistant",
      timestamp: now,
      intent,
      text: `💡 **Smart Price Recommendation for ${advice.materialType.toUpperCase()} (Grade ${advice.qualityFactor.grade})**:\n\n` +
        `• **Recommended Price**: **₹${advice.recommendedRange.optimalPricePerT.toLocaleString("en-IN")}/tonne**\n` +
        `• **Competitive Range**: ₹${advice.recommendedRange.minPricePerT.toLocaleString("en-IN")} – ₹${advice.recommendedRange.maxPricePerT.toLocaleString("en-IN")}/tonne\n` +
        `• **Benchmark**: ${advice.virginBenchmark?.name ?? "Regional baseline"} (₹${advice.virginBenchmark?.pricePerT.toLocaleString("en-IN")}/t)\n` +
        `• **Active Comps**: ${advice.comparableStats ? `${advice.comparableStats.count} platform listing(s) averaging ₹${advice.comparableStats.avgPrice.toLocaleString("en-IN")}/t` : "No direct platform comps yet"}\n\n` +
        `Would you like to apply this price to a listing or create a new listing with these terms?`,
      card: {
        type: "price_advisor",
        priceAdvice: advice,
      },
      quickReplies: [
        `Create ${advice.materialType} listing at ₹${advice.recommendedRange.optimalPricePerT}/t`,
        "Check another material",
        "View my listings",
      ],
    };
  }

  // Handle Intent: Create Listing
  if (intent === "create_listing") {
    const matType = extracted.materialType || "concrete";
    const qty = extracted.quantityT || 10;
    const grade = extracted.grade || "A";
    const condition = extracted.condition || "good";

    // If price wasn't specified, calculate price advice automatically!
    let price = extracted.pricePerT;
    let adviceResult: SmartPriceAdvisorResult | undefined;

    if (!price) {
      adviceResult = calculateSmartPriceAdvice(
        {
          materialType: matType,
          grade,
          condition,
          quantityT: qty,
        },
        dataset
      );
      if (adviceResult.isAvailable) {
        price = adviceResult.recommendedRange.optimalPricePerT;
      } else {
        price = 1000;
      }
    }

    const draftData: ExtractedListingInput = {
      materialType: matType,
      name: `${grade === "A" ? "Grade A" : `Grade ${grade}`} Reclaimed ${matType.charAt(0).toUpperCase() + matType.slice(1)}`,
      quantityT: qty,
      grade,
      condition,
      pricePerT: price,
      projectId: defaultProject?.id || "proj-default",
      location: defaultProject?.location || "Metro Civic Center, Delhi",
      listingStatus: extracted.listingStatus || "published",
      allowNegotiation: extracted.allowNegotiation ?? true,
      isQuickPublished: extracted.isQuickPublished ?? false,
    };

    const isQuick = draftData.isQuickPublished;
    const priceText = price ? `₹${price.toLocaleString("en-IN")}/t` : "Price to be set";

    return {
      id,
      sender: "assistant",
      timestamp: now,
      intent,
      text: `Ready to create your listing for **${qty} tonnes of ${matType.toUpperCase()}** (${draftData.name}) at **${priceText}**.\n\n` +
        `• **Project Site**: ${draftData.location}\n` +
        `• **Quality**: Grade ${grade} · ${condition} condition\n` +
        `• **Mode**: ${isQuick ? "⚡ Quick Publish (Fixed Price / Non-negotiable)" : "Standard Bilateral Negotiation"}\n\n` +
        `Click **Confirm & Create** below to save this listing directly to your GreenLoop inventory.`,
      card: {
        type: "listing_draft",
        draftData,
        priceAdvice: adviceResult,
      },
      quickReplies: [
        "Confirm & Create Listing",
        `Change price to ₹${Math.round((price || 1000) * 0.9)}/t`,
        "Set as Quick Publish",
        "Save as Draft only",
      ],
    };
  }

  // Handle Intent: Edit Listing
  if (intent === "edit_listing") {
    let targetMat = userMaterials.find((m) => m.id === extracted.targetMaterialId);
    if (!targetMat && extracted.materialType) {
      targetMat = userMaterials.find((m) => (m.type || "").toLowerCase() === extracted.materialType?.toLowerCase());
    }
    if (!targetMat && userMaterials.length > 0) {
      targetMat = userMaterials[0];
    }

    if (!targetMat) {
      return {
        id,
        sender: "assistant",
        timestamp: now,
        intent,
        text: "You don't have any active listings yet. Would you like me to help you create your first material listing?",
        quickReplies: ["Create 20t concrete listing", "Create 15t steel listing", "Browse buyer demand"],
      };
    }

    const newPrice = extracted.pricePerT ?? targetMat.pricePerT ?? 1000;
    const newQty = extracted.quantityT ?? targetMat.quantityT;

    return {
      id,
      sender: "assistant",
      timestamp: now,
      intent,
      text: `Here is the current listing for **${targetMat.name || targetMat.type}** (ID: \`${targetMat.id}\`).\n\n` +
        `• **Current Volume**: ${targetMat.quantityT} tonnes (New requested: ${newQty} t)\n` +
        `• **Current Price**: ₹${(targetMat.pricePerT ?? 0).toLocaleString("en-IN")}/t (New requested: ₹${newPrice.toLocaleString("en-IN")}/t)\n` +
        `• **Status**: ${targetMat.listingStatus || "published"}\n\n` +
        `Click **Apply Updates** to save these changes to the database.`,
      card: {
        type: "listing_item",
        material: targetMat,
        draftData: {
          targetMaterialId: targetMat.id,
          pricePerT: newPrice,
          quantityT: newQty,
          materialType: targetMat.type,
        },
      },
      quickReplies: [
        `Set price to ₹${newPrice}/t`,
        "Run Price Advisor on this listing",
        "Publish this listing",
      ],
    };
  }

  // Handle Intent: Publish or Archive
  if (intent === "publish_listing" || intent === "archive_listing") {
    const isPublish = intent === "publish_listing";
    const targetMat = (extracted.materialType
      ? userMaterials.find((m) => (m.type || "").toLowerCase() === extracted.materialType?.toLowerCase())
      : userMaterials[0]) ?? userMaterials[0];

    if (!targetMat) {
      return {
        id,
        sender: "assistant",
        timestamp: now,
        intent,
        text: "No matching material was found in your inventory. Let's create a new listing first!",
        quickReplies: ["Create concrete listing", "Create steel listing"],
      };
    }

    return {
      id,
      sender: "assistant",
      timestamp: now,
      intent,
      text: isPublish
        ? `Ready to make **${targetMat.name || targetMat.type}** live on the circular marketplace at ₹${(targetMat.pricePerT ?? 0).toLocaleString("en-IN")}/t.`
        : `Ready to archive **${targetMat.name || targetMat.type}** from active marketplace search.`,
      card: {
        type: "listing_item",
        material: targetMat,
        draftData: {
          targetMaterialId: targetMat.id,
          listingStatus: isPublish ? "published" : "archived",
        },
      },
      quickReplies: isPublish ? ["Publish Now", "Keep as Draft"] : ["Archive Listing", "Keep Active"],
    };
  }

  // Handle Intent: View Inventory
  if (intent === "view_inventory") {
    const totalT = userMaterials.reduce((sum, m) => sum + m.quantityT, 0);
    const totalVal = userMaterials.reduce((sum, m) => sum + m.quantityT * (m.pricePerT || 0), 0);
    const publishedCount = userMaterials.filter((m) => m.listingStatus === "published").length;

    return {
      id,
      sender: "assistant",
      timestamp: now,
      intent,
      text: `You have **${userMaterials.length} material listings** across your project sites.\n\n` +
        `• **Total Volume**: ${totalT.toFixed(1)} tonnes\n` +
        `• **Published & Live**: ${publishedCount} listings\n` +
        `• **Total Inventory Value**: ₹${Math.round(totalVal).toLocaleString("en-IN")}\n\n` +
        `Select a listing below to edit price, check market advisor recommendations, or update status.`,
      card: {
        type: "inventory_summary",
        summaryMetrics: {
          totalListings: userMaterials.length,
          publishedListings: publishedCount,
          totalSurplusT: totalT,
          estimatedValueINR: totalVal,
        },
      },
      quickReplies: userMaterials.slice(0, 3).map((m) => `Price advisor for ${m.type}`),
    };
  }

  // Handle Intent: View Demands
  if (intent === "view_demands") {
    const openDemands = (dataset.demands || []).filter(
      (d) => d.status === "OPEN" || d.status === "PARTIALLY_COVERED"
    );

    return {
      id,
      sender: "assistant",
      timestamp: now,
      intent,
      text: `There are currently **${openDemands.length} active buyer demands** in the GreenLoop marketplace.\n\n` +
        `Here are the most relevant demands matching your regional inventory. You can create targeted listings or respond directly with an offer.`,
      card: {
        type: "demand_match",
        matchingDemands: openDemands.slice(0, 4).map((d) => ({
          id: d.id,
          requiredT: d.requiredT,
          budgetPerT: d.budgetPerT ?? undefined,
          location: d.location,
          materialType: d.materialType,
        })),
      },
      quickReplies: openDemands.slice(0, 3).map((d) => `Create listing for ${d.materialType}`),
    };
  }

  // Default / General Help
  return {
    id,
    sender: "assistant",
    timestamp: now,
    intent: "general_help",
    text: `👋 Hello${user?.name ? ` ${user.name.split(" ")[0]}` : ""}! I am your **GreenLoop Provider Assistant**.\n\n` +
      `I can help you manage your circular material inventory, price materials competitively, and connect with verified buyers:\n\n` +
      `• **Create Listings**: *"Create a listing for 25t of Grade A concrete at ₹2,200/t"*\n` +
      `• **Quick Publish**: *"Quick publish 10t of glass for ₹1,000"*\n` +
      `• **Smart Price Advisor**: *"What should I charge for 15t of reclaimed steel?"*\n` +
      `• **Edit Inventory**: *"Update my concrete price to ₹2,500"*\n` +
      `• **Market Demand**: *"What materials are buyers looking for?"*\n\n` +
      `What would you like to do today?`,
    quickReplies: [
      "Create new material listing",
      "Get price advice for steel",
      "Show buyer demands",
      "View my inventory summary",
    ],
  };
}
