import {
  generateCircularityStatement,
  aggregateCorporateComplianceReport,
  type CircularityCertificateStatement,
  type ProjectMonthlyCompliance,
  type MonthlyCorporateComplianceReport,
} from "@shared/domain/corporateCompliance";

export {
  generateCircularityStatement,
  aggregateCorporateComplianceReport,
  type CircularityCertificateStatement,
  type ProjectMonthlyCompliance,
  type MonthlyCorporateComplianceReport,
};

/**
 * Downloads official GreenLoop Circularity & MCD Compliance Certificate PDF
 */
export async function downloadCircularityCertificatePdf(
  statement: CircularityCertificateStatement
): Promise<void> {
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
  pdf.setFontSize(13);
  pdf.text("OFFICIAL GREENLOOP CIRCULARITY & MCD COMPLIANCE CERTIFICATE", margin, 12);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8.5);
  pdf.text(
    "MoEFCC C&D Waste Rules 2016 · DPCC Circularity Recognition · IGBC MR Credit 2 · LEED BD+C",
    margin,
    19
  );

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9);
  pdf.text(`Cert ID: ${statement.certificateId}`, right, 12, { align: "right" });
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.text(`Issued: ${new Date(statement.issuedAt).toLocaleDateString("en-IN")}`, right, 19, { align: "right" });

  let y = 38;

  // Primary Official Certification Box (Exact User Quote Wording)
  pdf.setFillColor(243, 249, 244);
  pdf.setDrawColor(22, 101, 52);
  pdf.setLineWidth(0.4);
  pdf.roundedRect(margin, y, right - margin, 32, 2, 2, "FD");

  pdf.setTextColor(20, 83, 45);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8.5);
  pdf.text("OFFICIAL STATUTORY LANDFILL DIVERSION & ESG OFFSET STATEMENT", margin + 5, y + 7);

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(10.5);
  pdf.setTextColor(15, 23, 42);
  pdf.text(
    `"${statement.officialStatementText}"`,
    margin + 5,
    y + 14,
    { maxWidth: right - margin - 10, lineHeightFactor: 1.3 }
  );

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7.5);
  pdf.setTextColor(71, 85, 105);
  pdf.text(
    "Recognized for Municipal Building Permit Clearances, DPCC Non-Pollution Filings, and Occupancy Certificate (OC) processing.",
    margin + 5,
    y + 27
  );

  y += 40;

  // Section 1: Project & Entity Metadata
  pdf.setFillColor(238, 243, 239);
  pdf.rect(margin, y, right - margin, 7, "F");
  pdf.setTextColor(18, 55, 35);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9);
  pdf.text("1. PROJECT & INFRASTRUCTURE SITE PARTICULARS", margin + 3, y + 5);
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
    pdf.text(val1, margin + 42, y + 5);
    pdf.text(val2, margin + 130, y + 5);
    y += 7;
  };

  drawRow("Project Name:", statement.projectName, "Project Site / City:", statement.projectLocation);
  drawRow("Concessionaire / Entity:", statement.developerOrContractor, "Order / Booking Ref:", statement.transactionRef);
  drawRow("Material Class:", statement.materialName, "Statutory Rule Ref:", statement.statutoryRuleRef);

  y += 6;

  // Section 2: Core Certified Environmental Impact Metrics (3 Highlighted Cards)
  pdf.setFillColor(238, 243, 239);
  pdf.rect(margin, y, right - margin, 7, "F");
  pdf.setTextColor(18, 55, 35);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9);
  pdf.text("2. CERTIFIED ENVIRONMENTAL DIVERSION METRICS (NABL / CPCB COMPLIANT)", margin + 3, y + 5);
  y += 10;

  const cardWidth = (right - margin - 6) / 3;

  // Card 1: Landfill Diversion
  pdf.setDrawColor(22, 101, 52);
  pdf.setFillColor(250, 254, 251);
  pdf.roundedRect(margin, y, cardWidth, 28, 1.5, 1.5, "FD");
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(7.5);
  pdf.setTextColor(60, 80, 65);
  pdf.text("C&D WASTE DIVERTED", margin + 3, y + 6);
  pdf.setFontSize(14);
  pdf.setTextColor(18, 90, 45);
  pdf.text(`${statement.divertedTonnes.toFixed(1)} MT`, margin + 3, y + 15);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7);
  pdf.setTextColor(80, 95, 85);
  pdf.text(`${statement.landfillSpacePreservedM3} m³ landfill airspace preserved from Ghazipur / Bhalswa / Okhla`, margin + 3, y + 21, { maxWidth: cardWidth - 6 });

  // Card 2: Net CO2 Emissions Saved
  const card2X = margin + cardWidth + 3;
  pdf.roundedRect(card2X, y, cardWidth, 28, 1.5, 1.5, "FD");
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(7.5);
  pdf.setTextColor(60, 80, 65);
  pdf.text("NET CO2 AVOIDED", card2X + 3, y + 6);
  pdf.setFontSize(14);
  pdf.setTextColor(18, 90, 45);
  pdf.text(`${statement.carbonSavedTco2e.toFixed(1)} tCO2e`, card2X + 3, y + 15);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7);
  pdf.setTextColor(80, 95, 85);
  pdf.text("Embodied carbon emissions eliminated vs virgin manufacturing", card2X + 3, y + 21, { maxWidth: cardWidth - 6 });

  // Card 3: Virgin Stone Mining Displaced
  const card3X = margin + (cardWidth + 3) * 2;
  pdf.roundedRect(card3X, y, cardWidth, 28, 1.5, 1.5, "FD");
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(7.5);
  pdf.setTextColor(60, 80, 65);
  pdf.text("VIRGIN MINING DISPLACED", card3X + 3, y + 6);
  pdf.setFontSize(14);
  pdf.setTextColor(18, 90, 45);
  pdf.text(`${statement.virginStoneMiningDisplacedT.toFixed(1)} MT`, card3X + 3, y + 15);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7);
  pdf.setTextColor(80, 95, 85);
  pdf.text("Zero virgin quarry blasted stone or virgin riverbed sand mined", card3X + 3, y + 21, { maxWidth: cardWidth - 6 });

  y += 34;

  // Section 3: Green Building Rating & Statutory Fines Shield
  pdf.setFillColor(238, 243, 239);
  pdf.rect(margin, y, right - margin, 7, "F");
  pdf.setTextColor(18, 55, 35);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9);
  pdf.text("3. GREEN BUILDING RATINGS & POLLUTION FINE SHIELD", margin + 3, y + 5);
  y += 7;

  drawRow("IGBC Green Building Credits:", statement.igbcCredits, "LEED India Rating:", statement.leedCredits);
  drawRow("DPCC Pollution Fine Shield:", `Protected against ₹${statement.dpccPenaltyShieldRupees.toLocaleString("en-IN")} work-stop fine`, "Municipal Audit Trail:", "100% C&D Waste Rules 2016 Compliant");

  y += 6;

  // Section 4: Cryptographic Verification Stamp
  pdf.setDrawColor(18, 55, 35);
  pdf.setFillColor(252, 255, 252);
  pdf.roundedRect(margin, y, right - margin, 24, 1.5, 1.5, "FD");

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8);
  pdf.setTextColor(18, 55, 35);
  pdf.text("VERIFIED BY GREENLOOP CIRCULAR MATERIALS NETWORK", margin + 5, y + 6);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7);
  pdf.setTextColor(60, 75, 65);
  pdf.text("This certificate was authenticated via dual-stage weighbridge settlement and verified on GreenLoop.", margin + 5, y + 11);
  pdf.text(`Cryptographic Audit Hash: ${statement.verificationHash}`, margin + 5, y + 16, { maxWidth: right - margin - 10 });
  pdf.text(`Verification Portal: https://greenloop.in/verify-certificate/${statement.certificateId}`, margin + 5, y + 21);

  pdf.save(`GreenLoop_Circularity_Certificate_${statement.certificateId}.pdf`);
}

/**
 * Downloads the Monthly Corporate Compliance Audit Dossier PDF (for ₹9,999/mo builders)
 */
export async function downloadMonthlyCorporateComplianceAuditPdf(
  report: MonthlyCorporateComplianceReport
): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ format: "a4", unit: "mm" });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const margin = 16;
  const right = pageWidth - margin;

  // Corporate Dossier Cover Header
  pdf.setFillColor(15, 23, 42); // Navy/Slate executive theme
  pdf.rect(0, 0, pageWidth, 32, "F");
  pdf.setFillColor(16, 185, 129); // Emerald accent
  pdf.rect(0, 31, pageWidth, 1.5, "F");

  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(14);
  pdf.text("MONTHLY CORPORATE C&D WASTE & ESG AUDIT DOSSIER", margin, 13);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8.5);
  pdf.text(
    `Entity: ${report.corporateEntityName} · Period: ${report.billingMonth} · DPCC / MCD Form-1 Waste Plan`,
    margin,
    21
  );

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8.5);
  pdf.text("ENTERPRISE COMPLIANCE PACK", right, 13, { align: "right" });
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7.5);
  pdf.text("GreenLoop Automated WMP Audit", right, 21, { align: "right" });

  let y = 42;

  // Executive Summary Card
  pdf.setFillColor(248, 250, 252);
  pdf.setDrawColor(203, 213, 225);
  pdf.roundedRect(margin, y, right - margin, 24, 1.5, 1.5, "FD");

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8.5);
  pdf.setTextColor(15, 23, 42);
  pdf.text("EXECUTIVE ESG & MUNICIPAL COMPLIANCE HIGHLIGHTS", margin + 4, y + 6);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.setTextColor(51, 65, 85);
  pdf.text(
    `Across ${report.summary.activeSitesCount} active construction sites in ${report.billingMonth}, ${report.corporateEntityName} diverted ${report.summary.totalDivertedTonnes.toFixed(1)} MT of C&D waste from landfills, avoiding ${report.summary.totalCarbonAvoidedTco2e.toFixed(1)} tCO2e emissions, displacing ${report.summary.totalVirginMiningDisplacedTonnes.toFixed(1)} MT of virgin stone mining, and shielding the enterprise from an estimated ₹${(report.summary.estimatedDpccFinesAvoidedRupees / 100000).toFixed(1)} Lakhs in potential DPCC stop-work fines.`,
    margin + 4,
    y + 11.5,
    { maxWidth: right - margin - 8, lineHeightFactor: 1.3 }
  );

  y += 30;

  // SEBI BRSR Principle 6 Environmental Disclosure Table
  pdf.setFillColor(241, 245, 249);
  pdf.rect(margin, y, right - margin, 7, "F");
  pdf.setTextColor(15, 23, 42);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9);
  pdf.text("SEBI BRSR (PRINCIPLE 6: ENVIRONMENT) AUDIT DISCLOSURE TABLE", margin + 3, y + 5);
  y += 7;

  for (const row of report.brsrPrinciple6Table) {
    pdf.setDrawColor(226, 232, 240);
    pdf.line(margin, y, right, y);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    pdf.setTextColor(30, 41, 59);
    pdf.text(row.parameter, margin + 2, y + 5);
    pdf.setTextColor(100, 116, 139);
    pdf.text(row.metric, margin + 110, y + 5);
    pdf.setFont("helvetica", "bold");
    pdf.setTextColor(15, 23, 42);
    pdf.text(row.value, right - 2, y + 5, { align: "right" });
    y += 7;
  }

  y += 8;

  // Project Breakdown Table
  pdf.setFillColor(241, 245, 249);
  pdf.rect(margin, y, right - margin, 7, "F");
  pdf.setTextColor(15, 23, 42);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9);
  pdf.text("PROJECT-WISE RECYCLING & LANDFILL DIVERSION LEDGER", margin + 3, y + 5);
  y += 7;

  if (report.projects.length === 0) {
    pdf.setFont("helvetica", "italic");
    pdf.setFontSize(8);
    pdf.setTextColor(100, 116, 139);
    pdf.text("No active projects recorded for this reporting cycle.", margin + 2, y + 5);
    y += 8;
  } else {
    for (const proj of report.projects) {
      pdf.setDrawColor(226, 232, 240);
      pdf.line(margin, y, right, y);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8);
      pdf.setTextColor(15, 23, 42);
      pdf.text(proj.projectName, margin + 2, y + 5);
      pdf.setFont("helvetica", "normal");
      pdf.setTextColor(71, 85, 105);
      pdf.text(proj.location, margin + 70, y + 5);
      pdf.text(`${proj.totalDivertedT.toFixed(1)} MT Diverted`, margin + 120, y + 5);
      pdf.setFont("helvetica", "bold");
      pdf.setTextColor(16, 185, 129);
      pdf.text(`${proj.totalCarbonSavedTco2e.toFixed(1)} tCO2e`, right - 2, y + 5, { align: "right" });
      y += 7;
    }
  }

  y += 10;

  // Footer Disclaimer
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7.5);
  pdf.setTextColor(100, 116, 139);
  pdf.text(
    `Prepared by GreenLoop Corporate Compliance Engine · Pricing: ₹9,999/mo (Disrupting TraceWaste360 ₹24,999/mo) · Generated: ${new Date().toLocaleString("en-IN")}`,
    margin,
    y
  );

  pdf.save(`GreenLoop_Corporate_Compliance_${report.billingMonth.replace(/\s+/g, "_")}.pdf`);
}

/**
 * Exports SEBI BRSR Principle 6 and DPCC audit data to CSV
 */
export function exportSebiBrsrCsv(report: MonthlyCorporateComplianceReport): void {
  const headers = ["Parameter", "Metric Unit", "Audited Value", "Statutory Framework"];
  const rows = report.brsrPrinciple6Table.map((row) => [
    `"${row.parameter.replace(/"/g, '""')}"`,
    `"${row.metric.replace(/"/g, '""')}"`,
    `"${row.value.replace(/"/g, '""')}"`,
    `"MoEFCC C&D Waste Rules 2016 / SEBI BRSR"`,
  ]);

  // Append project breakdown
  rows.push([]);
  rows.push([`"Project Name"`, `"Location"`, `"Diverted Tonnes"`, `"Carbon Saved (tCO2e)"`]);
  for (const p of report.projects) {
    rows.push([
      `"${p.projectName.replace(/"/g, '""')}"`,
      `"${p.location.replace(/"/g, '""')}"`,
      `"${p.totalDivertedT.toFixed(1)}"`,
      `"${p.totalCarbonSavedTco2e.toFixed(1)}"`,
    ]);
  }

  const csvContent = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", `GreenLoop_BRSR_Compliance_${report.billingMonth.replace(/\s+/g, "_")}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

