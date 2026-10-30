/**
 * Indian B2B Salvage Logistics Engine
 *
 * Real-world India ground truth:
 * - 70% of salvage transactions in India are "Ex-Yard" (Ex-Site) where the buyer
 *   arranges their own vehicle (Tata Ace, 3-wheeler, tipper, or 10-wheeler dumper).
 *   The delivery fee for Ex-Site is ₹0 (buyer's responsibility).
 * - For Delivered orders (seller arranges transit), logistics follows a distance-based
 *   formula: Base ₹2,000 + ₹60/km (NEVER a flat ₹20,000 fee).
 * - Delhi MCD Environment Compensation Charge (ECC Green Cess) is auto-included for
 *   routes entering Delhi limits (₹700 for 2-axle / ₹1,400 for 3+ axle heavy dumpers).
 */

import {
  calculateDelhiEcc,
  evaluateDelhiCurfew,
  type DelhiEccResult,
  type DelhiCurfewEvaluation,
} from "./delhiMcdCurfew";

export type DeliveryMode = "ex_site" | "delivered";

export const DELIVERY_BASE_FARE = 2000; // Base mobilization fee in ₹
export const DELIVERY_RATE_PER_KM = 60; // ₹60 per km transit
export const DEFAULT_TRANSIT_KM = 25; // Standard metropolitan corridor distance

export interface LogisticsQuote {
  mode: DeliveryMode;
  distanceKm: number;
  deliveryFee: number;
  baseDeliveryFee: number;
  delhiEccFee: number;
  label: string;
  shortLabel: string;
  description: string;
  formula: string;
  isBuyerPickup: boolean;
  eccResult?: DelhiEccResult;
  curfewEval?: DelhiCurfewEvaluation;
}

/**
 * Calculates delivery fee based on Indian B2B salvage market realities.
 */
export function calculateLogisticsQuote(
  mode: DeliveryMode = "ex_site",
  distanceKm: number = DEFAULT_TRANSIT_KM,
  destination?: string,
  vehicleType?: string,
  payloadTonnes?: number
): LogisticsQuote {
  const ecc = destination
    ? calculateDelhiEcc({ destination, vehicleType, payloadTonnes })
    : undefined;

  const curfew = destination
    ? evaluateDelhiCurfew({ destination, vehicleType, payloadTonnes })
    : undefined;

  if (mode === "ex_site") {
    return {
      mode: "ex_site",
      distanceKm: 0,
      deliveryFee: 0,
      baseDeliveryFee: 0,
      delhiEccFee: 0,
      label: "Ex-Site / Ex-Yard (Buyer Arranges Pickup)",
      shortLabel: "Ex-Site (₹0)",
      description: "Buyer brings own vehicle (Tata Ace / truck / dumper) to yard gate. Zero delivery fee.",
      formula: "₹0 (Buyer's responsibility)",
      isBuyerPickup: true,
      eccResult: ecc,
      curfewEval: curfew,
    };
  }

  const validDist = Math.max(1, Math.round(Number.isFinite(distanceKm) && distanceKm > 0 ? distanceKm : DEFAULT_TRANSIT_KM));
  const baseFee = DELIVERY_BASE_FARE + validDist * DELIVERY_RATE_PER_KM;
  const eccFee = ecc?.isApplicable ? ecc.eccTaxRupees : 0;
  const totalFee = baseFee + eccFee;

  const formulaParts = [`Base ₹${DELIVERY_BASE_FARE.toLocaleString("en-IN")}`, `₹${DELIVERY_RATE_PER_KM}/km × ${validDist} km`];
  if (eccFee > 0) {
    formulaParts.push(`₹${eccFee.toLocaleString("en-IN")} Delhi Green Tax (ECC)`);
  }

  return {
    mode: "delivered",
    distanceKm: validDist,
    deliveryFee: totalFee,
    baseDeliveryFee: baseFee,
    delhiEccFee: eccFee,
    label: eccFee > 0 ? "Delivered to Site (Transit + Delhi ECC Pass)" : "Delivered to Site (Seller Arranges Transit)",
    shortLabel: `Delivered (₹${totalFee.toLocaleString("en-IN")})`,
    description: eccFee > 0
      ? `Seller organizes road transport directly to destination site (${validDist} km) including pre-paid Delhi MCD Green Tax (₹${eccFee}).`
      : `Seller organizes road transport directly to destination site (${validDist} km).`,
    formula: formulaParts.join(" + "),
    isBuyerPickup: false,
    eccResult: ecc,
    curfewEval: curfew,
  };
}

/**
 * Parses delivery mode from a booking or offer notes/terms.
 */
export function resolveDeliveryMode(bookingOrOffer?: {
  deliveryMode?: string;
  deliveryFee?: number;
  deliveryCharges?: number;
  notes?: string;
}): DeliveryMode {
  if (!bookingOrOffer) return "ex_site";
  if (bookingOrOffer.deliveryMode === "delivered") return "delivered";
  if (bookingOrOffer.deliveryMode === "ex_site") return "ex_site";

  // Check if explicit fee > 0 exists
  const fee = bookingOrOffer.deliveryFee ?? bookingOrOffer.deliveryCharges ?? 0;
  if (fee > 0) return "delivered";

  const notes = (bookingOrOffer.notes || "").toLowerCase();
  if (notes.includes("deliver") && !notes.includes("ex-site") && !notes.includes("ex-yard") && !notes.includes("pickup")) {
    return "delivered";
  }

  return "ex_site";
}
