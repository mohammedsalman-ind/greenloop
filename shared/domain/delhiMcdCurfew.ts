/**
 * Delhi MCD Curfew & No-Entry Engine (11:00 PM – 06:30 AM) & ECC Green Cess Calculator
 * 
 * Real-world Indian ground truth:
 * 1. Delhi Traffic Police / MCD Commercial Vehicle Daytime Ban:
 *    - Heavy and Medium Commercial Goods Vehicles (6-wheelers, 10-wheelers, 14-wheelers,
 *      dumpers, tippers) are strictly barred from entering NCT of Delhi during daytime
 *      hours: 07:00 AM – 11:00 PM (07:00 – 23:00) pursuant to Supreme Court & CAQM directives.
 *    - Permitted Heavy Truck Window: Delhi MCD Night Window: 11:00 PM – 06:30 AM.
 *    - Daytime exemption is granted ONLY to Small Commercial Vehicles (SCVs / LCVs <= 1.5T payload,
 *      e.g. Tata Ace "Chhota Hathi", 3-wheelers, or Electric Commercial Vehicles).
 * 
 * 2. Delhi Environment Compensation Charge (ECC / Green Tax / Cess):
 *    - Collected at Delhi border toll plazas (Kundli, Rajokri, Badarpur, Kalindi Kunj, Ghazipur, etc.):
 *      - Category 2 (2-Axle Light Goods Commercial Vehicles, e.g. Tata 407, 6-wheeler): ₹700 per entry
 *      - Category 3/4 (3-Axle & Multi-Axle Heavy Commercial Vehicles, e.g. 10-wheeler, 14-wheeler tippers): ₹1,400 per entry
 *      - Small Commercial Vehicles (Tata Ace, 3-wheelers, EVs): ₹0 (Exempt)
 *    - Pre-calculating and auto-including the ECC avoids border police extortion and ₹5,000 spot fines.
 */

export type VehicleCurfewCategory = 'small_commercial' | 'medium_commercial' | 'heavy_commercial';

export interface DelhiEccResult {
  isApplicable: boolean;
  eccTaxRupees: number;
  categoryCode: 'exempt' | 'category_2' | 'category_3_4';
  categoryLabel: string;
  axleCount: number;
  borderCheckpostAdvice: string;
  statutoryReference: string;
}

export interface DelhiCurfewEvaluation {
  isDelhiMcdDestination: boolean;
  isCurfewRestricted: boolean;
  isDaytimeBanActive: boolean;
  isNightWindow: boolean;
  curfewTiming: string;
  nightWindowTiming: string;
  vehicleCategory: VehicleCurfewCategory;
  vehicleLabel: string;
  allowedVehicleAlternative: string;
  statusLabel: string;
  badgeEmoji: string;
  warningNotice?: string;
  recommendation: string;
  ecc: DelhiEccResult;
}

export interface DeliveryIntakeSlot {
  id: string;
  timeLabel: string;
  startHour: number; // 0 to 23
  endHour: number;
  isNightWindow: boolean;
  disabled?: boolean;
  disabledReason?: string;
}

// Delhi MCD Key Locality Indicators
const DELHI_LOCALITY_KEYWORDS = [
  'delhi',
  'new delhi',
  'nct',
  'nct of delhi',
  'mcd',
  'okhla',
  'burari',
  'narela',
  'bawana',
  'mundka',
  'dwarka',
  'rohini',
  'mayapuri',
  'wazirpur',
  'shahdara',
  'ghazipur',
  'badarpur',
  'punjabi bagh',
  'kirti nagar',
  'najafgarh',
  'alipur',
  'mangolpuri',
  'connaught place',
  'nehru place',
  'karol bagh',
  'pitampura',
  'janakpuri',
  'vasant kunj',
  'south extension',
  'saket',
  'lajpat nagar',
  'sarita vihar',
  'tilak nagar',
  'model town',
  'shalimar bagh',
  'keshav puram',
  'daryaganj',
  'seelampur',
  'anand vihar',
  'dhaula kuan',
  'aerocity',
  'mahipalpur',
  'rajouri garden',
  'motinagar',
  'naraina',
  'vikaspuri',
  'uttam nagar',
  'paschim vihar',
];

/**
 * Checks whether an address, yard name, or location string is within Delhi MCD limits
 */
export function isDelhiMcdTerritory(locationOrAddress?: string): boolean {
  if (!locationOrAddress) return false;
  const normalized = locationOrAddress.toLowerCase().trim();
  return DELHI_LOCALITY_KEYWORDS.some((keyword) => normalized.includes(keyword));
}

/**
 * Categorizes a vehicle or payload for Delhi MCD curfew and ECC tax calculations
 */
export function classifyVehicleForCurfew(
  vehicleTypeOrName?: string,
  payloadTonnes?: number
): VehicleCurfewCategory {
  const norm = (vehicleTypeOrName || '').toLowerCase().trim();

  // Explicit vehicle IDs or nicknames
  if (
    norm.includes('tata_ace') ||
    norm.includes('chhota hathi') ||
    norm.includes('ace') ||
    norm.includes('3-wheeler') ||
    norm.includes('3 wheeler') ||
    norm.includes('auto') ||
    norm.includes('ape') ||
    norm.includes('ev') ||
    (typeof payloadTonnes === 'number' && payloadTonnes > 0 && payloadTonnes <= 1.5)
  ) {
    return 'small_commercial';
  }

  if (
    norm.includes('tata_407') ||
    norm.includes('407') ||
    norm.includes('eicher') ||
    norm.includes('6-wheeler') ||
    norm.includes('tipper_6w') ||
    norm.includes('6w') ||
    (typeof payloadTonnes === 'number' && payloadTonnes > 1.5 && payloadTonnes <= 9.5)
  ) {
    return 'medium_commercial';
  }

  // Default for heavy demolition & salvage trucks (10-wheeler dumper, 14-wheeler trailer, etc.)
  return 'heavy_commercial';
}

/**
 * Calculates Delhi Environment Compensation Charge (ECC / Green Tax / Cess)
 */
export function calculateDelhiEcc(params: {
  destination: string;
  origin?: string;
  vehicleType?: string;
  payloadTonnes?: number;
}): DelhiEccResult {
  const isDelhiDest = isDelhiMcdTerritory(params.destination);
  const isDelhiOrigin = isDelhiMcdTerritory(params.origin);

  // ECC applies to commercial goods vehicles entering Delhi across interstate border toll plazas
  // (e.g. Haryana -> Delhi, UP -> Delhi, or regional crossing).
  const crossesDelhiBorder = isDelhiDest || (isDelhiOrigin && params.destination && !isDelhiDest);

  const category = classifyVehicleForCurfew(params.vehicleType, params.payloadTonnes);

  if (!crossesDelhiBorder || category === 'small_commercial') {
    return {
      isApplicable: false,
      eccTaxRupees: 0,
      categoryCode: 'exempt',
      categoryLabel: category === 'small_commercial' ? 'Small Commercial (Tata Ace / 3-Wheeler) - Exempt' : 'Non-Delhi Transit (Exempt)',
      axleCount: category === 'small_commercial' ? 2 : 2,
      borderCheckpostAdvice: 'No Delhi MCD Green Tax applicable for small commercial vehicles or non-Delhi intra-state routes.',
      statutoryReference: 'MCD ECC Notification / Supreme Court of India MC Mehta Guidelines (2015/2016)',
    };
  }

  if (category === 'medium_commercial') {
    return {
      isApplicable: true,
      eccTaxRupees: 700,
      categoryCode: 'category_2',
      categoryLabel: 'Category 2: 2-Axle Commercial Vehicle (Tata 407 / 6-Wheeler)',
      axleCount: 2,
      borderCheckpostAdvice: 'Delhi MCD Border Toll: ₹700 ECC Green Cess pre-calculated (Kundli / Rajokri / Badarpur / DND). Avoids ₹5,000 spot penalty.',
      statutoryReference: 'Supreme Court Directive WP(C) 13029/1985 & Delhi MCD Notification',
    };
  }

  // Heavy Commercial Vehicle (10-wheeler dumper, 14-wheeler, 3+ axles)
  return {
    isApplicable: true,
    eccTaxRupees: 1400,
    categoryCode: 'category_3_4',
    categoryLabel: 'Category 3/4: 3-Axle & Multi-Axle Heavy Dumper / Tipper (10-Wheeler+)',
    axleCount: 3,
    borderCheckpostAdvice: 'Delhi MCD Border Toll: ₹1,400 ECC Green Cess pre-calculated for heavy dumper border clearance (Kundli / Rajokri / Badarpur / Ghazipur).',
    statutoryReference: 'Supreme Court Directive WP(C) 13029/1985 & Delhi MCD Notification',
  };
}

/**
 * Evaluates whether a given delivery time or slot is restricted under Delhi MCD Daytime Curfew
 */
export function evaluateDelhiCurfew(params: {
  destination: string;
  origin?: string;
  vehicleType?: string;
  payloadTonnes?: number;
  targetDateOrTime?: string | Date;
  slotHour?: number;
}): DelhiCurfewEvaluation {
  const isDelhiMcdDestination = isDelhiMcdTerritory(params.destination) || isDelhiMcdTerritory(params.origin);
  const vehicleCategory = classifyVehicleForCurfew(params.vehicleType, params.payloadTonnes);
  const ecc = calculateDelhiEcc({
    destination: params.destination,
    origin: params.origin,
    vehicleType: params.vehicleType,
    payloadTonnes: params.payloadTonnes,
  });

  const curfewTiming = '07:00 AM – 11:00 PM (Daytime Ban)';
  const nightWindowTiming = '11:00 PM – 06:30 AM (Delhi MCD Night Window)';
  const allowedVehicleAlternative = 'Tata Ace / 3-Wheeler Small Commercial Vehicle (< 1.5t)';

  const vehicleLabel =
    vehicleCategory === 'small_commercial'
      ? 'Tata Ace / 3-Wheeler (Light)'
      : vehicleCategory === 'medium_commercial'
      ? '6-Wheeler Tipper / Tata 407 (Medium)'
      : '10-Wheeler Heavy Dumper / Multi-Axle (Heavy)';

  // Determine current or specified hour (0 - 23)
  let evalHour: number;
  if (typeof params.slotHour === 'number') {
    evalHour = params.slotHour;
  } else if (params.targetDateOrTime) {
    const d = new Date(params.targetDateOrTime);
    evalHour = isNaN(d.getTime()) ? new Date().getHours() : d.getHours();
  } else {
    evalHour = new Date().getHours();
  }

  // Delhi Heavy Truck Curfew:
  // Restricted during daytime: 7:00 AM (07) to 11:00 PM (23:00)
  // Night Window: 23:00 to 06:30
  const isDaytimeHour = evalHour >= 7 && evalHour < 23;
  const isNightWindow = evalHour >= 23 || evalHour < 7;

  // Small commercial vehicles (< 1.5t) are exempt from heavy vehicle daytime ban
  if (!isDelhiMcdDestination) {
    return {
      isDelhiMcdDestination: false,
      isCurfewRestricted: false,
      isDaytimeBanActive: false,
      isNightWindow,
      curfewTiming,
      nightWindowTiming,
      vehicleCategory,
      vehicleLabel,
      allowedVehicleAlternative,
      statusLabel: '🟢 Unrestricted Regional Transit',
      badgeEmoji: '🟢',
      recommendation: 'Destination is outside Delhi MCD limits. Standard 24x7 delivery allowed.',
      ecc,
    };
  }

  if (vehicleCategory === 'small_commercial') {
    return {
      isDelhiMcdDestination: true,
      isCurfewRestricted: false,
      isDaytimeBanActive: false,
      isNightWindow,
      curfewTiming,
      nightWindowTiming,
      vehicleCategory,
      vehicleLabel,
      allowedVehicleAlternative,
      statusLabel: '🟢 Small Commercial Vehicle: Daytime Entry Permitted',
      badgeEmoji: '🟢',
      recommendation: 'Tata Ace / 3-wheeler payload is exempt from Delhi MCD heavy truck daytime curfew.',
      ecc,
    };
  }

  // For Medium & Heavy trucks entering Delhi
  if (isDaytimeHour) {
    return {
      isDelhiMcdDestination: true,
      isCurfewRestricted: true,
      isDaytimeBanActive: true,
      isNightWindow: false,
      curfewTiming,
      nightWindowTiming,
      vehicleCategory,
      vehicleLabel,
      allowedVehicleAlternative,
      statusLabel: '⛔ Delhi MCD Daytime Curfew Active: Heavy Trucks Barred (07:00 AM – 11:00 PM)',
      badgeEmoji: '⛔',
      warningNotice: 'Commercial heavy trucks cannot enter Delhi during the day (Delhi Traffic Police / CAQM ban).',
      recommendation: 'Auto-suggested: Delhi MCD Night Window (11:00 PM – 06:30 AM) or switch to Tata Ace for daytime delivery.',
      ecc,
    };
  }

  // In Night Window
  return {
    isDelhiMcdDestination: true,
    isCurfewRestricted: false,
    isDaytimeBanActive: false,
    isNightWindow: true,
    curfewTiming,
    nightWindowTiming,
    vehicleCategory,
    vehicleLabel,
    allowedVehicleAlternative,
    statusLabel: '🌙 Delhi MCD Night Window Open (11:00 PM – 06:30 AM)',
    badgeEmoji: '🌙',
    recommendation: 'Night delivery window is active. Heavy dumpers and multi-axle tippers have unrestricted border entry.',
    ecc,
  };
}

/**
 * Standard Delhi NCR Intake Slots (24-hour cycle) with MCD curfew filtering
 */
export const STANDARD_DELHI_NCR_SLOTS: DeliveryIntakeSlot[] = [
  { id: 'slot_night_1', timeLabel: '11:00 PM – 02:30 AM (MCD Night Window)', startHour: 23, endHour: 2, isNightWindow: true },
  { id: 'slot_night_2', timeLabel: '02:30 AM – 06:30 AM (MCD Early Dawn)', startHour: 2, endHour: 6, isNightWindow: true },
  { id: 'slot_day_1', timeLabel: '07:00 AM – 11:00 AM (Morning Peak)', startHour: 7, endHour: 11, isNightWindow: false },
  { id: 'slot_day_2', timeLabel: '11:00 AM – 03:00 PM (Afternoon Transit)', startHour: 11, endHour: 15, isNightWindow: false },
  { id: 'slot_day_3', timeLabel: '03:00 PM – 07:00 PM (Evening Peak)', startHour: 15, endHour: 19, isNightWindow: false },
  { id: 'slot_day_4', timeLabel: '07:00 PM – 11:00 PM (Late Evening Curfew)', startHour: 19, endHour: 23, isNightWindow: false },
];

/**
 * Filters and marks permissible intake delivery slots based on Delhi MCD Curfew rules
 */
export function getPermissibleIntakeSlots(
  destination: string,
  vehicleType?: string,
  payloadTonnes?: number
): DeliveryIntakeSlot[] {
  const isDelhi = isDelhiMcdTerritory(destination);
  const vehicleCategory = classifyVehicleForCurfew(vehicleType, payloadTonnes);
  const isHeavy = vehicleCategory === 'medium_commercial' || vehicleCategory === 'heavy_commercial';

  return STANDARD_DELHI_NCR_SLOTS.map((slot) => {
    const isDaytimeSlot = !slot.isNightWindow;
    const shouldDisable = isDelhi && isHeavy && isDaytimeSlot;

    return {
      ...slot,
      disabled: shouldDisable,
      disabledReason: shouldDisable
        ? 'Disabled: Delhi Traffic Police & MCD Daytime Ban (7:00 AM – 11:00 PM) for heavy trucks. Select MCD Night Window (11:00 PM – 06:30 AM) or use Tata Ace.'
        : undefined,
    };
  });
}

