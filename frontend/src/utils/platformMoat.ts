import {
  calculateEsgMetrics,
  generateTransitInsurance,
  generatePlatformMoat,
  detectPlatformLeakage,
  type EsgCarbonMetrics,
  type TransitInsurancePolicy,
  type PlatformMoatRecord,
} from "@shared/domain/platformMoat";

export {
  calculateEsgMetrics,
  generateTransitInsurance,
  generatePlatformMoat,
  detectPlatformLeakage,
  type EsgCarbonMetrics,
  type TransitInsurancePolicy,
  type PlatformMoatRecord,
};

/**
 * Downloads official Municipal ESG & Carbon Offset Certificate PDF
 */
export async function downloadEsgCertificatePdf(record: PlatformMoatRecord): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ format: "a4", unit: "mm" });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const margin = 16;
  const right = pageWidth - margin;

  // Header Banner: Emerald Green & Gold Trim
  pdf.setFillColor(18, 55, 35); // Deep Forest Green
  pdf.rect(0, 0, pageWidth, 28, "F");

  pdf.setFillColor(212, 175, 55); // Gold accent strip
  pdf.rect(0, 27, pageWidth, 1.5, "F");

  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(14);
  pdf.text("OFFICIAL CIRCULARITY & ESG CARBON OFFSET CERTIFICATE", margin, 12);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8.5);
  pdf.text(
    "MCD C&D Waste Management Rules 2016 · IGBC MR Credit 2.1 · GRIHA Criterion 21",
    margin,
    19
  );

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9);
  pdf.text(`Certificate No: ${record.certificateNumber}`, right, 12, { align: "right" });
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.text(`Issued: ${new Date().toLocaleDateString("en-IN")}`, right, 19, { align: "right" });

  let y = 38;

  // Municipal & Regulatory Certification Seal
  pdf.setFillColor(245, 250, 246);
  pdf.setDrawColor(34, 139, 34);
  pdf.roundedRect(margin, y, right - margin, 16, 1.5, 1.5, "FD");

  pdf.setTextColor(20, 75, 40);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9);
  pdf.text("STATUTORY GREEN BUILDING & MUNICIPAL CLEARANCE VERIFIED", margin + 4, y + 6);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7.5);
  pdf.setTextColor(50, 70, 55);
  pdf.text(
    "This certificate confirms the legitimate diversion and reuse of construction demolition waste, recognized by Municipal Corporation of Delhi (MCD), CPWD, and State Pollution Control Boards for Occupancy Certificate (OC) clearances.",
    margin + 4,
    y + 11.5,
    { maxWidth: right - margin - 8 }
  );

  y += 24;

  // Section 1: Transaction & Material Overview
  pdf.setFillColor(238, 243, 239);
  pdf.rect(margin, y, right - margin, 7, "F");
  pdf.setTextColor(18, 55, 35);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9);
  pdf.text("1. SECONDARY MATERIAL REUSE SUMMARY", margin + 3, y + 5);
  y += 7;

  const drawRow = (label1: string, val1: string, label2: string, val2: string) => {
    pdf.setDrawColor(215, 222, 216);
    pdf.line(margin, y, right, y);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8);
    pdf.setTextColor(60, 75, 65);
    pdf.text(label1, margin + 2, y + 5);
    pdf.text(label2, margin + 90, y + 5);

    pdf.setFont("helvetica", "normal");
    pdf.setTextColor(15, 25, 20);
    pdf.text(val1, margin + 40, y + 5);
    pdf.text(val2, margin + 130, y + 5);
    y += 7;
  };

  drawRow("Material Name:", record.esgMetrics.materialName, "Material Type:", record.esgMetrics.materialType.toUpperCase());
  drawRow("Quantity Diverted:", `${record.esgMetrics.quantityTonnes.toFixed(1)} MT`, "Transaction Ref:", record.bookingId);
  drawRow("Transaction Value:", `INR ${record.orderValueRupees.toLocaleString("en-IN")}`, "Permit Clearance:", record.esgMetrics.mcdPermitReference);

  y += 6;

  // Section 2: Core Carbon & Circular Economy Metrics (Highlighted Box Cards)
  pdf.setFillColor(238, 243, 239);
  pdf.rect(margin, y, right - margin, 7, "F");
  pdf.setTextColor(18, 55, 35);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9);
  pdf.text("2. VERIFIED ENVIRONMENTAL IMPACT & ESG OFFSET METRICS", margin + 3, y + 5);
  y += 10;

  const cardWidth = (right - margin - 6) / 3;

  // Card 1: Carbon Avoidance
  pdf.setDrawColor(34, 139, 34);
  pdf.setFillColor(250, 254, 251);
  pdf.roundedRect(margin, y, cardWidth, 28, 1.5, 1.5, "FD");
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(7.5);
  pdf.setTextColor(60, 80, 65);
  pdf.text("CARBON EMISSIONS AVOIDED", margin + 3, y + 6);
  pdf.setFontSize(14);
  pdf.setTextColor(18, 90, 45);
  pdf.text(`${record.esgMetrics.carbonSavedTco2e} tCO2e`, margin + 3, y + 15);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7);
  pdf.setTextColor(80, 95, 85);
  pdf.text(`Offset factor: ${record.esgMetrics.carbonFactorTco2ePerT} tCO2e/MT vs virgin extraction`, margin + 3, y + 22, { maxWidth: cardWidth - 6 });

  // Card 2: Landfill Volume Diverted
  const card2X = margin + cardWidth + 3;
  pdf.roundedRect(card2X, y, cardWidth, 28, 1.5, 1.5, "FD");
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(7.5);
  pdf.setTextColor(60, 80, 65);
  pdf.text("LANDFILL SPACE PRESERVED", card2X + 3, y + 6);
  pdf.setFontSize(14);
  pdf.setTextColor(18, 90, 45);
  pdf.text(`${record.esgMetrics.landfillDivertedM3} m³`, card2X + 3, y + 15);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7);
  pdf.setTextColor(80, 95, 85);
  pdf.text("Diverted from Ghazipur / Okhla landfill disposal sites", card2X + 3, y + 22, { maxWidth: cardWidth - 6 });

  // Card 3: Virgin Resources Conserved
  const card3X = margin + (cardWidth + 3) * 2;
  pdf.roundedRect(card3X, y, cardWidth, 28, 1.5, 1.5, "FD");
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(7.5);
  pdf.setTextColor(60, 80, 65);
  pdf.text("VIRGIN RESOURCES SAVED", card3X + 3, y + 6);
  pdf.setFontSize(14);
  pdf.setTextColor(18, 90, 45);
  pdf.text(`${record.esgMetrics.virginResourceSavedT} MT`, card3X + 3, y + 15);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7);
  pdf.setTextColor(80, 95, 85);
  pdf.text("Zero quarry mining or virgin smelting required", card3X + 3, y + 22, { maxWidth: cardWidth - 6 });

  y += 34;

  // Section 3: Green Building Rating Credits
  pdf.setFillColor(238, 243, 239);
  pdf.rect(margin, y, right - margin, 7, "F");
  pdf.setTextColor(18, 55, 35);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9);
  pdf.text("3. GREEN BUILDING RATING COMPLIANCE", margin + 3, y + 5);
  y += 7;

  drawRow("IGBC Rating System:", `MR Credit 2.1 (Eligible for ${record.esgMetrics.igbcCreditPoints} Points)`, "GRIHA Rating:", record.esgMetrics.grihaCriterion);
  drawRow("Statutory Waste Rules:", "MoEFCC C&D Waste Management Rules, 2016", "Platform Gateway:", "GreenLoop Escrow Verified Secondary Supply");

  y += 6;

  // Section 4: Tamper-Proof Cryptographic QR & Municipal Authorization
  pdf.setDrawColor(18, 55, 35);
  pdf.setFillColor(252, 255, 252);
  pdf.roundedRect(margin, y, right - margin, 26, 1.5, 1.5, "FD");

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9);
  pdf.setTextColor(18, 55, 35);
  pdf.text("AUTHENTIC MUNICIPAL QR VERIFICATION SEAL", margin + 5, y + 6);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7.5);
  pdf.setTextColor(50, 65, 55);
  pdf.text("This certificate was cryptographically generated upon dual-stage weighbridge settlement on GreenLoop.", margin + 5, y + 11);
  pdf.text(`Cryptographic Payload: ${record.certificateQrPayload}`, margin + 5, y + 16, { maxWidth: right - margin - 10 });
  pdf.text(`Verification Portal: https://greenloop.in/verify-esg/${record.certificateNumber}`, margin + 5, y + 22);

  // Footer Disclaimer
  y += 34;
  pdf.setFontSize(7);
  pdf.setTextColor(110, 120, 115);
  pdf.text(
    "Important: Cash / Off-platform transactions do NOT qualify for official municipal ESG certification. Municipal building authorities require verifiable GreenLoop audit trails for final building permit clearances.",
    pageWidth / 2,
    y,
    { align: "center", maxWidth: right - margin }
  );

  pdf.save(`GreenLoop_ESG_Certificate_${record.certificateNumber}.pdf`);
}

/**
 * Downloads Go Digit / ICICI Lombard Transit Cargo Insurance Policy Certificate PDF
 */
export async function downloadTransitInsurancePdf(record: PlatformMoatRecord): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ format: "a4", unit: "mm" });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const margin = 16;
  const right = pageWidth - margin;

  // Header Banner: Insurance Navy Blue
  pdf.setFillColor(16, 37, 66);
  pdf.rect(0, 0, pageWidth, 28, "F");

  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(14);
  pdf.text("TRANSIT CARGO MICRO-INSURANCE CERTIFICATE", margin, 12);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8.5);
  pdf.text("Underwritten by Go Digit General Insurance Ltd · IRDAI Reg No. 158", margin, 19);

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9);
  pdf.text(`Policy No: ${record.insurance.policyNumber}`, right, 12, { align: "right" });
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.text("Zero Excess · 100% Load Protection", right, 19, { align: "right" });

  let y = 38;

  // Highlight Box: 100% Sum Insured
  pdf.setFillColor(242, 246, 252);
  pdf.setDrawColor(30, 80, 150);
  pdf.roundedRect(margin, y, right - margin, 18, 1.5, 1.5, "FD");

  pdf.setTextColor(16, 40, 75);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9);
  pdf.text("ALL-RISK INLAND TRANSIT CARGO COVER (INSTITUTE CARGO CLAUSES A)", margin + 4, y + 6);

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(13);
  pdf.setTextColor(10, 80, 160);
  pdf.text(`Sum Insured: INR ${record.insurance.sumInsuredRupees.toLocaleString("en-IN")}`, margin + 4, y + 14);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.setTextColor(70, 90, 110);
  pdf.text(`Vehicle: ${record.insurance.vehicleNumber} · Valid: ${record.insurance.policyPeriod}`, right - 4, y + 14, { align: "right" });

  y += 26;

  // Section 1: Risks Covered
  pdf.setFillColor(235, 240, 248);
  pdf.rect(margin, y, right - margin, 7, "F");
  pdf.setTextColor(16, 37, 66);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9);
  pdf.text("1. COVERED TRANSIT PERILS & ACCIDENTAL CONTINGENCIES", margin + 3, y + 5);
  y += 10;

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.setTextColor(30, 45, 60);

  for (const risk of record.insurance.risksCovered) {
    pdf.setFillColor(20, 120, 60);
    pdf.circle(margin + 4, y - 1, 1.2, "F");
    pdf.text(risk, margin + 8, y);
    y += 6;
  }

  y += 4;

  // Section 2: Policy & Vehicle Details
  pdf.setFillColor(235, 240, 248);
  pdf.rect(margin, y, right - margin, 7, "F");
  pdf.setTextColor(16, 37, 66);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9);
  pdf.text("2. CONSIGNMENT & TRANSIT LOGISTICS", margin + 3, y + 5);
  y += 7;

  const drawRow = (l1: string, v1: string, l2: string, v2: string) => {
    pdf.setDrawColor(215, 225, 235);
    pdf.line(margin, y, right, y);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8);
    pdf.setTextColor(70, 85, 100);
    pdf.text(l1, margin + 2, y + 5);
    pdf.text(l2, margin + 90, y + 5);

    pdf.setFont("helvetica", "normal");
    pdf.setTextColor(15, 25, 35);
    pdf.text(v1, margin + 38, y + 5);
    pdf.text(v2, margin + 130, y + 5);
    y += 7;
  };

  drawRow("Vehicle No:", record.insurance.vehicleNumber, "Cargo Material:", record.esgMetrics.materialName);
  drawRow("Consignor Yard:", record.insurance.origin, "Consignee Yard:", record.insurance.destination);
  drawRow("Underwriter:", record.insurance.underwriter, "Platform Fee Benefit:", "Included in GreenLoop 2% Fee");

  y += 6;

  // Section 3: Claims Desk
  pdf.setDrawColor(16, 37, 66);
  pdf.setFillColor(250, 252, 255);
  pdf.roundedRect(margin, y, right - margin, 24, 1.5, 1.5, "FD");

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9);
  pdf.setTextColor(16, 37, 66);
  pdf.text("24x7 HIGHWAY EMERGENCY & CLAIMS DISPATCH", margin + 5, y + 6);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.setTextColor(40, 55, 75);
  pdf.text(
    `In case of accident, highway overturning, or cargo spill, contact the GreenLoop Priority Desk immediately:`,
    margin + 5,
    y + 12
  );
  pdf.setFont("helvetica", "bold");
  pdf.text(`Claims Hotline: ${record.insurance.claimHelpline}`, margin + 5, y + 18);

  y += 32;
  pdf.setFontSize(7);
  pdf.setTextColor(110, 120, 130);
  pdf.text(
    "Policy issued under GreenLoop Master Group Inland Cargo Cover. Valid exclusively for transit booked and verified via GreenLoop platform.",
    pageWidth / 2,
    y,
    { align: "center" }
  );

  pdf.save(`GreenLoop_Cargo_Insurance_${record.insurance.policyNumber}.pdf`);
}

