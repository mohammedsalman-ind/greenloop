import { generateDharamKantaThermalSlip } from "./verificationEngine";

/**
 * Generates an authentic Dharam Kanta thermal weighbridge slip PNG file.
 */
export async function generateWeighbridgeSlipFile(
  bookingId: string,
  _loadRef: string = "LR-GL-9941",
  netTonnes: number = 10,
): Promise<File> {
  return generateDharamKantaThermalSlip(bookingId, netTonnes, {
    vehicleNo: "DL-01-GL-4482",
    stationName: "SHREE GANESH DHARAM KANTA",
    location: "GT Road, Sector 62, Noida (U.P.)",
  });
}
