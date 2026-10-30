/**
 * GreenLoop Priority 1 — Process Simplification Engine
 * 
 * Replaces the 16-step manual human nightmare with 3 streamlined automated stages:
 * 
 * STAGE 1: 10-Second Listing (AI Auto-Drafts Specs)
 *   - 1 photo or short phrase ("15t rebar at Okhla")
 *   - Auto-detects material, location, live Mandi Gobindgarh price
 *   - Auto-generates 2 dynamic chip questions
 *   - 1-click publish in under 10 seconds
 * 
 * STAGE 2: Single-Screen Chat Deal (The "Deal Bar" · 1-Tap Agreement & Auto-Escrow)
 *   - Embedded live deal card in chat
 *   - 1-tap "⚡ ACCEPT & LOCK DEAL"
 *   - Auto-locks escrow, generates HSN invoice & driver pickup token without modals
 * 
 * STAGE 3: 1-Snap Weighbridge Delivery (OCR Auto-Verifies & Auto-Settles)
 *   - 1 photo snap of printed Dharam Kanta slip
 *   - AI OCR extracts net weight & truck plate
 *   - Auto-checks +-3% weight tolerance
 *   - Auto-releases escrow payout to provider & issues ESG circularity certificate
 */

import { generateSpecQuestions } from './specQuestionGenerator.ts';
import { LIVE_MANDI_SCRAP_INDICES } from './mandiScrapIndices.ts';
import { calculateEsgMetrics } from './platformMoat.ts';

export interface InstantListingDraft {
  detectedType: string;
  detectedName: string;
  detectedQuantityT: number;
  detectedLocation: string;
  suggestedPricePerT: number;
  priceSource: string;
  specQuestions: Array<{
    label: string;
    options: string[];
    recommendedOption?: string;
  }>;
  selectedSpecs: Record<string, string>;
  selectedBadges: string[];
  hsnCode: string;
  isReadyToPublish: boolean;
}

export interface DealBarTerms {
  agreedPricePerT: number;
  quantityT: number;
  totalOrderValue: number;
  deliveryMode: 'ex_site' | 'transporter';
  deliveryModeLabel: string;
  hsnCode: string;
  escrowDepositRupees: number;
  escrowWeighbridgeStageRupees: number; // 30%
  escrowTippingStageRupees: number; // 70%
  driverPickupToken: string;
  isLocked: boolean;
}

export interface WeighbridgeAutoSettleResult {
  bookingId: string;
  vehicleNumber: string;
  slipNumber: string;
  stationName: string;
  orderedTonnesT: number;
  receivedNetTonnesT: number;
  varianceTonnes: number;
  variancePercent: number;
  isWithinTolerance: boolean;
  toleranceThresholdPercent: number; // 3.0%
  originalAgreedAmountRupees: number;
  finalSettledPayoutRupees: number;
  refundToBuyerRupees: number;
  autoVerified: boolean;
  payoutReleasedToProvider: boolean;
  esgCircularityCertificateIssued: boolean;
  co2SavedT: number;
  landfillDivertedT: number;
  virginMiningSavedT: number;
  summaryMessage: string;
}

/**
 * Stage 1: Parses a natural language voice or text prompt (e.g. "15t rebar at Okhla")
 * and drafts a complete material passport in under 10 seconds.
 */
export function parseInstantListing(input: string, defaultLocation = 'Okhla Industrial Area, New Delhi'): InstantListingDraft {
  const text = (input || '').trim().toLowerCase();

  // 1. Detect Quantity
  const qtyMatch = /(\d+(?:\.\d+)?)\s*(?:t|tonne|tonnes|tons?|mt)/i.exec(text) ||
                   /(?:quantity|tonnage|approx)?\s*(\d+(?:\.\d+)?)/i.exec(text);
  const detectedQuantityT = qtyMatch ? parseFloat(qtyMatch[1]) : 10;

  // 2. Detect Material Type & Name
  let detectedType = 'steel';
  let detectedName = 'Grade Fe-500D Structural Rebar';
  let hsnCode = '7204'; // Ferrous waste and scrap

  if (text.includes('rebar') || text.includes('sariya') || text.includes('tmt') || text.includes('steel')) {
    detectedType = 'steel';
    detectedName = 'Salvaged Deformed Steel Rebar (Sariya)';
    hsnCode = '7204';
  } else if (text.includes('concrete') || text.includes('aggregate') || text.includes('rubble') || text.includes('rca')) {
    detectedType = 'concrete';
    detectedName = 'Recycled Concrete Aggregate (20mm / 40mm)';
    hsnCode = '6810';
  } else if (text.includes('brick') || text.includes('eent') || text.includes('red brick')) {
    detectedType = 'brick';
    detectedName = 'Intact Reclaimed Red Clay Bricks';
    hsnCode = '6901';
  } else if (text.includes('solar') || text.includes('pv')) {
    detectedType = 'equipment';
    detectedName = 'Commercial Solar PV Modules (Mono PERC)';
    hsnCode = '8541';
  } else if (text.includes('door') || text.includes('teak') || text.includes('wood') || text.includes('timber')) {
    detectedType = 'timber';
    detectedName = 'Reclaimed Teak Wood Door Sets & Beams';
    hsnCode = '4407';
  }

  // 3. Detect Locality
  let detectedLocation = defaultLocation;
  const localities = ['okhla', 'burari', 'noida', 'gurgaon', 'gurugram', 'faridabad', 'ghaziabad', 'mundka', 'mayapuri', 'dwarka', 'rohini'];
  for (const loc of localities) {
    if (text.includes(loc)) {
      detectedLocation = `${loc.charAt(0).toUpperCase() + loc.slice(1)}, Delhi/NCR`;
      break;
    }
  }

  // 4. Suggest Live Market Price
  let suggestedPricePerT = 42000;
  let priceSource = 'Mandi Gobindgarh Daily Scrap Index';
  if (detectedType === 'steel') {
    const spot = LIVE_MANDI_SCRAP_INDICES.mandi_gobindgarh_tmt?.spotRatePerT || 38500;
    suggestedPricePerT = Math.round((spot * 1.09) / 500) * 500; // ~₹42,000/t
    priceSource = `Live Mandi Gobindgarh (Floor ₹${spot.toLocaleString('en-IN')}/t + 9% direct reuse)`;
  } else if (detectedType === 'concrete') {
    suggestedPricePerT = 480;
    priceSource = 'Delhi Mundka C&D Aggregate Index';
  } else if (detectedType === 'brick') {
    suggestedPricePerT = 3200;
    priceSource = 'NCR Reclaimed Brick Yard Index';
  }

  // 5. Generate 2 dynamic specification chip questions
  const generated = generateSpecQuestions(detectedName);
  const specQuestions = generated.questions.map((q) => ({
    label: q.label,
    options: q.options,
    recommendedOption: q.options[0],
  }));

  const selectedSpecs: Record<string, string> = {};
  const selectedBadges: string[] = [];
  for (const q of specQuestions) {
    const val = q.recommendedOption || q.options[0];
    selectedSpecs[q.label] = val;
    selectedBadges.push(val);
  }

  return {
    detectedType,
    detectedName,
    detectedQuantityT,
    detectedLocation,
    suggestedPricePerT,
    priceSource,
    specQuestions,
    selectedSpecs,
    selectedBadges,
    hsnCode,
    isReadyToPublish: true,
  };
}

/**
 * Stage 2: Calculates normalized deal terms for the Single-Screen Chat "Deal Bar"
 */
export function calculateDealTerms(params: {
  pricePerT: number;
  quantityT: number;
  isBuyerPickup?: boolean;
  materialType?: string;
  bookingId?: string;
}): DealBarTerms {
  const price = Math.max(1, Math.round(Number(params.pricePerT) || 42000));
  const qty = Math.max(0.1, Number(params.quantityT) || 10);
  const totalOrderValue = Math.round(price * qty);

  const deliveryMode = params.isBuyerPickup !== false ? 'ex_site' : 'transporter';
  const deliveryModeLabel = deliveryMode === 'ex_site' ? 'Ex-Site (Buyer Brings Truck)' : 'GreenLoop Dedicated Transport';

  const isSteel = (params.materialType || '').toLowerCase() === 'steel';
  const hsnCode = isSteel ? '7204' : '6810';

  // 2-Stage Escrow Split: 30% weighbridge gate entry + 70% tipping quality inspection
  const escrowWeighbridgeStageRupees = Math.round(totalOrderValue * 0.3);
  const escrowTippingStageRupees = totalOrderValue - escrowWeighbridgeStageRupees;

  const id = params.bookingId || `BK-${Math.floor(1000 + Math.random() * 9000)}`;
  const driverPickupToken = `DRV-PICKUP-${id.replace(/[^a-zA-Z0-9]/g, '')}`;

  return {
    agreedPricePerT: price,
    quantityT: qty,
    totalOrderValue,
    deliveryMode,
    deliveryModeLabel,
    hsnCode,
    escrowDepositRupees: totalOrderValue,
    escrowWeighbridgeStageRupees,
    escrowTippingStageRupees,
    driverPickupToken,
    isLocked: false,
  };
}

/**
 * Stage 3: Evaluates Dharam Kanta Weighbridge Slip OCR reading, checks +-3% tolerance,
 * and auto-settles delivery payout without human review bottlenecks.
 */
export function evaluateWeighbridgeAutoSettlement(params: {
  bookingId: string;
  orderedTonnesT: number;
  receivedNetTonnesT: number;
  agreedPricePerT: number;
  vehicleNumber?: string;
  slipNumber?: string;
  stationName?: string;
  materialType?: string;
  toleranceThresholdPercent?: number;
}): WeighbridgeAutoSettleResult {
  const orderedT = Math.max(0.1, Number(params.orderedTonnesT) || 10);
  const receivedT = Math.max(0.1, Number(params.receivedNetTonnesT) || 9.7);
  const pricePerT = Math.max(1, Number(params.agreedPricePerT) || 42000);
  const tolerance = params.toleranceThresholdPercent ?? 3.0; // +-3% Indian Standard

  const varianceTonnes = Number((receivedT - orderedT).toFixed(2));
  const variancePercent = Number(((Math.abs(varianceTonnes) / orderedT) * 100).toFixed(2));
  const isWithinTolerance = variancePercent <= tolerance;

  const originalAgreedAmountRupees = Math.round(orderedT * pricePerT);
  // Payout is calculated on actual received net weight
  const finalSettledPayoutRupees = Math.round(receivedT * pricePerT);
  const refundToBuyerRupees = Math.max(0, originalAgreedAmountRupees - finalSettledPayoutRupees);

  // ESG Savings
  const savings = calculateEsgMetrics(
    params.materialType || 'steel',
    'Salvaged Material',
    receivedT
  );

  const vehicleNumber = params.vehicleNumber || 'DL-01-GL-4482';
  const slipNumber = params.slipNumber || `DK-${params.bookingId.slice(0, 6).toUpperCase()}`;
  const stationName = params.stationName || 'Shree Ganesh Dharam Kanta, Noida';

  const summaryMessage = isWithinTolerance
    ? `✓ OCR Verified: Net weight ${receivedT.toFixed(2)}t matches order of ${orderedT.toFixed(2)}t (${variancePercent}% variance within ±${tolerance}% tolerance). Order Auto-Delivered! Released ₹${finalSettledPayoutRupees.toLocaleString('en-IN')} escrow payout to seller.`
    : `⚠ Variance Alert: Net weight ${receivedT.toFixed(2)}t deviates by ${variancePercent}% from ordered ${orderedT.toFixed(2)}t (exceeds ±${tolerance}% threshold). Auto-hold placed on final 70% escrow.`;

  return {
    bookingId: params.bookingId,
    vehicleNumber,
    slipNumber,
    stationName,
    orderedTonnesT: orderedT,
    receivedNetTonnesT: receivedT,
    varianceTonnes,
    variancePercent,
    isWithinTolerance,
    toleranceThresholdPercent: tolerance,
    originalAgreedAmountRupees,
    finalSettledPayoutRupees,
    refundToBuyerRupees,
    autoVerified: isWithinTolerance,
    payoutReleasedToProvider: isWithinTolerance,
    esgCircularityCertificateIssued: isWithinTolerance,
    co2SavedT: savings.carbonSavedTco2e,
    landfillDivertedT: Number((savings.landfillDivertedM3 * 1.5).toFixed(1)),
    virginMiningSavedT: savings.virginResourceSavedT,
    summaryMessage,
  };
}
