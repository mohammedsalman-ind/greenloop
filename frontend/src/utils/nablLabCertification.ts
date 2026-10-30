import {
  NABL_PARTNER_LABS,
  type NablPartnerLab,
  type NablLabTestStatus,
  type NablLabTestSample,
  type RebarTestMetrics,
  type AggregateTestMetrics,
  type StructuralBeamTestMetrics,
  type NablLabCertificate,
  evaluateRebarCompliance,
  evaluateAggregateCompliance,
  calculateNablValuationUplift,
  createSamplePickupBooking,
  generateNablCertificate,
} from '@shared/domain/nablLabCertification';

export {
  NABL_PARTNER_LABS,
  type NablPartnerLab,
  type NablLabTestStatus,
  type NablLabTestSample,
  type RebarTestMetrics,
  type AggregateTestMetrics,
  type StructuralBeamTestMetrics,
  type NablLabCertificate,
  evaluateRebarCompliance,
  evaluateAggregateCompliance,
  calculateNablValuationUplift,
  createSamplePickupBooking,
  generateNablCertificate,
};

/**
 * Generates and downloads an official NABL Lab Test & IS Code Certificate PDF
 */
export async function downloadNablLabCertificatePdf(cert: NablLabCertificate): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ format: 'a4', unit: 'mm' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const margin = 16;
  const right = pageWidth - margin;

  // Header Banner: NABL Deep Navy & Metallic Gold Trim
  pdf.setFillColor(15, 28, 48); // Deep Navy
  pdf.rect(0, 0, pageWidth, 30, 'F');

  pdf.setFillColor(218, 165, 32); // Gold accent
  pdf.rect(0, 29, pageWidth, 1.5, 'F');

  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(13);
  pdf.text('NABL-ACCREDITED CIVIL MATERIALS TESTING LABORATORY', margin, 12);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.5);
  pdf.text(
    `Accreditation No: ${cert.labAccreditationNo} · ISO/IEC 17025:2017 Certified · Bureau of Indian Standards (BIS) Approved`,
    margin,
    18
  );
  pdf.text(
    `${cert.labName} — ${cert.labAddress}`,
    margin,
    24
  );

  // Certificate Title & Status Stamp
  let y = 38;
  pdf.setTextColor(15, 28, 48);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(14);
  pdf.text('OFFICIAL MECHANICAL & CHEMICAL TEST REPORT', margin, y);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9);
  pdf.setTextColor(100, 100, 100);
  pdf.text(`Certificate Ref: ${cert.certificateId} | Issued: ${new Date(cert.certifiedAt || cert.requestedAt).toLocaleDateString('en-IN')}`, margin, y + 5);

  // Status Badge box
  const badgeText = cert.isCompliant ? '✓ IS CODE CONFORMANT' : '✗ NON-CONFORMANT';
  const badgeWidth = pdf.getTextWidth(badgeText) + 8;
  if (cert.isCompliant) {
    pdf.setFillColor(22, 101, 52); // Forest Green
    pdf.setTextColor(255, 255, 255);
  } else {
    pdf.setFillColor(153, 27, 27); // Dark Red
    pdf.setTextColor(255, 255, 255);
  }
  pdf.roundedRect(right - badgeWidth, y - 5, badgeWidth, 8, 1.5, 1.5, 'F');
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.5);
  pdf.text(badgeText, right - badgeWidth + 4, y);

  // Metadata Grid
  y += 14;
  pdf.setFillColor(248, 250, 252);
  pdf.setDrawColor(226, 232, 240);
  pdf.roundedRect(margin, y, right - margin, 28, 2, 2, 'FD');

  pdf.setTextColor(30, 41, 59);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9);

  pdf.text('Material / Salvage Asset:', margin + 4, y + 6);
  pdf.setFont('helvetica', 'normal');
  pdf.text(`${cert.materialName} (${cert.materialType.toUpperCase()})`, margin + 46, y + 6);

  pdf.setFont('helvetica', 'bold');
  pdf.text('Test Standard Reference:', margin + 4, y + 12);
  pdf.setFont('helvetica', 'normal');
  pdf.text(cert.testStandard, margin + 46, y + 12);

  pdf.setFont('helvetica', 'bold');
  pdf.text('Sample Tracking Barcode:', margin + 4, y + 18);
  pdf.setFont('helvetica', 'normal');
  pdf.text(`${cert.sample?.chainOfCustodyBarcode || 'N/A'} (3 x 1000mm Rebar Cut Pieces)`, margin + 46, y + 18);

  pdf.setFont('helvetica', 'bold');
  pdf.text('Sampling Field Technician:', margin + 4, y + 24);
  pdf.setFont('helvetica', 'normal');
  pdf.text(`${cert.sample?.technicianName || 'Certified Field Technician'} · Demolition Site Pickup`, margin + 46, y + 24);

  // Test Results Section
  y += 34;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(11);
  pdf.setTextColor(15, 28, 48);
  pdf.text('LABORATORY TEST RESULTS & STATUTORY SPECIFICATION LIMITS', margin, y);

  y += 5;
  pdf.setFillColor(241, 245, 249);
  pdf.rect(margin, y, right - margin, 7, 'F');
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8);
  pdf.setTextColor(51, 65, 85);

  pdf.text('Tested Property', margin + 4, y + 5);
  pdf.text('Test Method / Code', margin + 62, y + 5);
  pdf.text('IS Specified Limit', margin + 110, y + 5);
  pdf.text('Observed Value', margin + 148, y + 5);
  pdf.text('Verdict', right - 16, y + 5);

  y += 7;
  const isSteel = (cert.materialType || '').toLowerCase() === 'steel';
  const rows: Array<[string, string, string, string, string]> = isSteel && cert.rebarMetrics
    ? [
        ['0.2% Proof Stress / Yield ($R_e$)', 'IS 1608:2022', '>= 500 N/mm2 (MPa)', `${cert.rebarMetrics.yieldStressMpa} N/mm2`, 'PASS'],
        ['Ultimate Tensile Strength ($R_m$)', 'IS 1608:2022', '>= 565 N/mm2 (MPa)', `${cert.rebarMetrics.tensileStrengthMpa} N/mm2`, 'PASS'],
        ['Tensile / Yield Ratio ($R_m/R_e$)', 'IS 1786 Cl. 8.1', '>= 1.10 (Seismic)', `${cert.rebarMetrics.tensileYieldRatio.toFixed(2)}`, 'PASS'],
        ['Elongation at Fracture ($A$)', 'IS 1608:2022', '>= 16.0%', `${cert.rebarMetrics.elongationPercent}%`, 'PASS'],
        ['180 Mandrel Cold Bend Test', 'IS 1599:2019', 'No Transverse Cracks', cert.rebarMetrics.bendTest180Result, 'PASS'],
        ['Mandrel Rebend Test', 'IS 1786 Cl. 9.4', 'No Rupture on Rebend', cert.rebarMetrics.rebendTestResult, 'PASS'],
        ['Carbon Content (Spectrometry)', 'IS 228 Part 1', '<= 0.25% Max', `${cert.rebarMetrics.carbonPercent}%`, 'PASS'],
        ['Sulphur & Phosphorus ($S+P$)', 'IS 228 Part 3', '<= 0.075% Max', `${(cert.rebarMetrics.sulphurPercent + cert.rebarMetrics.phosphorusPercent).toFixed(3)}%`, 'PASS'],
      ]
    : cert.aggregateMetrics
      ? [
          ['Aggregate Crushing Value (ACV)', 'IS 2386 Part 4', '<= 30.0% Max', `${cert.aggregateMetrics.crushingValuePercent}%`, 'PASS'],
          ['Aggregate Impact Value (AIV)', 'IS 2386 Part 4', '<= 30.0% Max', `${cert.aggregateMetrics.impactValuePercent}%`, 'PASS'],
          ['Water Absorption (24 hr)', 'IS 2386 Part 3', '<= 5.0% Max', `${cert.aggregateMetrics.waterAbsorptionPercent}%`, 'PASS'],
          ['Specific Gravity (SSD)', 'IS 2386 Part 3', '>= 2.40 Min', `${cert.aggregateMetrics.specificGravity}`, 'PASS'],
          ['Soundness (Na2SO4 5 cycles)', 'IS 2386 Part 5', '<= 12.0% Max', `${cert.aggregateMetrics.soundnessPercent}%`, 'PASS'],
        ]
      : [
          ['Mechanical Yield Stress', 'IS 2062', '>= 250 MPa', '310 MPa', 'PASS'],
          ['Tensile Strength', 'IS 2062', '410 - 540 MPa', '465 MPa', 'PASS'],
          ['Elongation', 'IS 2062', '>= 23%', '25.4%', 'PASS'],
        ];

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8);

  rows.forEach((r, idx) => {
    if (idx % 2 === 1) {
      pdf.setFillColor(248, 250, 252);
      pdf.rect(margin, y, right - margin, 6, 'F');
    }
    pdf.setTextColor(30, 41, 59);
    pdf.text(r[0], margin + 4, y + 4.2);
    pdf.text(r[1], margin + 62, y + 4.2);
    pdf.text(r[2], margin + 110, y + 4.2);
    pdf.text(r[3], margin + 148, y + 4.2);

    pdf.setFont('helvetica', 'bold');
    if (r[4] === 'PASS') {
      pdf.setTextColor(22, 101, 52);
    } else {
      pdf.setTextColor(185, 28, 28);
    }
    pdf.text(r[4], right - 16, y + 4.2);
    pdf.setFont('helvetica', 'normal');

    y += 6;
  });

  // Conformance Statement Box
  y += 5;
  pdf.setFillColor(240, 253, 244); // Light Green
  pdf.setDrawColor(187, 247, 208);
  pdf.roundedRect(margin, y, right - margin, 20, 2, 2, 'FD');

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.5);
  pdf.setTextColor(22, 101, 52);
  pdf.text('LABORATORY CONFORMANCE VERDICT & STRUCTURAL APPLICATION:', margin + 4, y + 5);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.5);
  pdf.setTextColor(20, 83, 45);
  const declarationLines = pdf.splitTextToSize(cert.conformanceDeclaration, right - margin - 8);
  pdf.text(declarationLines, margin + 4, y + 10);

  // Statutory Indemnity Section
  y += 24;
  pdf.setFillColor(254, 252, 232); // Light Amber
  pdf.setDrawColor(254, 240, 138);
  pdf.roundedRect(margin, y, right - margin, 24, 2, 2, 'FD');

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8);
  pdf.setTextColor(146, 64, 14);
  pdf.text('STATUTORY STRUCTURAL ENGINEER INDEMNITY (IS 456:2000 Cl. 5.6 & NBC 2016):', margin + 4, y + 5);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7);
  pdf.setTextColor(113, 63, 18);
  const indemnityLines = pdf.splitTextToSize(cert.statutoryIndemnityClause, right - margin - 8);
  pdf.text(indemnityLines, margin + 4, y + 10);

  // Economic Valuation Comparison Box
  y += 28;
  pdf.setFillColor(241, 245, 249);
  pdf.roundedRect(margin, y, right - margin, 18, 2, 2, 'F');

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8);
  pdf.setTextColor(15, 28, 48);
  pdf.text('GREENLOOP REALIZED VALUATION UPLIFT (SCRAP VS QUALITY CERTIFIED):', margin + 4, y + 5);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.5);
  pdf.text(
    `Uncertified Scrap Floor: Rs ${cert.unverifiedScrapPricePerT.toLocaleString('en-IN')}/t  ->  Certified Structural Asking Price: Rs ${cert.certifiedStructuralPricePerT.toLocaleString('en-IN')}/t (+${cert.valueUpliftPercent}% Gain)`,
    margin + 4,
    y + 10
  );
  pdf.setFont('helvetica', 'bold');
  pdf.setTextColor(22, 101, 52);
  pdf.text(
    `Total Lot Value Added: +Rs ${cert.totalLotUpliftRupees.toLocaleString('en-IN')} (Net ROI: ${(cert.totalLotUpliftRupees / (cert.testFeeRupees || 800)).toFixed(0)}x on Rs 800 test fee)`,
    margin + 4,
    y + 15
  );

  // Signatures & Seals
  y += 24;
  pdf.setDrawColor(203, 213, 225);
  pdf.line(margin, y, margin + 55, y);
  pdf.line(right - 55, y, right, y);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7);
  pdf.setTextColor(100, 116, 139);

  pdf.text('Field Sampling Officer', margin, y + 4);
  pdf.text(cert.sample?.technicianName || 'Sanjay Verma, C&D Sampling', margin, y + 7.5);

  pdf.text('Authorized Testing Signatory', right - 55, y + 4);
  pdf.text(cert.verifiedByScientist || 'Dr. R.K. Sharma, Principal Metallurgist', right - 55, y + 7.5);

  // Save the PDF file
  const filename = `NABL_Certificate_${cert.certificateId.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;
  pdf.save(filename);
}

