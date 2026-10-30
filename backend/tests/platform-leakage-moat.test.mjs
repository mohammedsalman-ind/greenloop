import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateEsgMetrics,
  generateTransitInsurance,
  generatePlatformMoat,
  detectPlatformLeakage,
} from '../../shared/domain/platformMoat.ts';

test('Platform Value Moat & Anti-Leakage Protection Engine', async (t) => {
  await t.test('1. Calculates peer-reviewed Indian ESG carbon avoidance and landfill diversion', () => {
    // 10t Steel: 1.85 tCO2e/t avoided
    const steelEsg = calculateEsgMetrics('steel', '16mm TMT Structural Rebar', 10);
    assert.equal(steelEsg.carbonSavedTco2e, 18.5);
    assert.equal(steelEsg.igbcCreditPoints, 3);
    assert.ok(steelEsg.landfillDivertedM3 > 0);
    assert.ok(steelEsg.mcdPermitReference.startsWith('MCD-C&D-CLEARANCE-'));

    // 50t Concrete aggregate: 0.12 tCO2e/t avoided
    const concreteEsg = calculateEsgMetrics('concrete', 'Recycled Aggregate GSB', 50);
    assert.equal(concreteEsg.carbonSavedTco2e, 6.0);
    assert.equal(concreteEsg.igbcCreditPoints, 2);
    assert.equal(concreteEsg.landfillDivertedM3, 31.3); // 50t / 1.6 density

    // 5t Copper cabling: 4.20 tCO2e/t avoided
    const copperEsg = calculateEsgMetrics('metals', 'Salvaged Copper Busbars', 5);
    assert.equal(copperEsg.carbonSavedTco2e, 21.0);
  });

  await t.test('2. Generates All-Risk Inland Transit Cargo Insurance underwritten by Digit', () => {
    const insurance = generateTransitInsurance({
      bookingId: 'BK-STEEL-4482',
      totalValueRupees: 400000,
      vehicleNumber: 'DL 01 GL 4482',
      origin: 'Okhla Demolition Site',
      destination: 'Noida Recycling Facility',
    });

    assert.equal(insurance.underwriter, 'Go Digit General Insurance Ltd');
    assert.equal(insurance.sumInsuredRupees, 400000);
    assert.equal(insurance.vehicleNumber, 'DL 01 GL 4482');
    assert.ok(insurance.policyNumber.startsWith('POL-DIGIT-GL-2026-'));
    assert.ok(insurance.risksCovered.some((r) => r.includes('overturning')));
    assert.ok(insurance.premiumIncludedInPlatformFeeRupees > 0);
    assert.equal(insurance.claimHelpline, '1800-258-4242 (GreenLoop Priority Cargo Desk)');
  });

  await t.test('3. Detects disintermediation / phone numbers / WhatsApp leakage in chat', () => {
    // Case A: 10-digit Indian mobile number
    const leak1 = detectPlatformLeakage('Bhai call me on 9811234567, let us deal direct');
    assert.equal(leak1.hasLeakageIntent, true);
    assert.equal(leak1.leakType, 'phone_number');
    assert.equal(leak1.detectedPattern, '9811234567');
    assert.ok(leak1.advisoryMessage.includes('Transit Insurance'));

    // Case B: WhatsApp keyword referral
    const leak2 = detectPlatformLeakage('Bhai WhatsApp pe aao rate finalize karte hai');
    assert.equal(leak2.hasLeakageIntent, true);
    assert.equal(leak2.leakType, 'whatsapp');
    assert.ok(leak2.advisoryMessage.includes('Platform Protection Alert'));

    // Case C: Cash bypass proposal
    const leak3 = detectPlatformLeakage('Direct deal karte hai cash me, commission bacha lenge');
    assert.equal(leak3.hasLeakageIntent, true);
    assert.equal(leak3.leakType, 'cash_deal');
    assert.ok(leak3.advisoryMessage.includes('Why stay on GreenLoop'));

    // Case D: Clean negotiation message
    const clean = detectPlatformLeakage('Can you supply 20 tonnes of Grade A concrete aggregate by Friday?');
    assert.equal(clean.hasLeakageIntent, false);
    assert.equal(clean.advisoryMessage, '');
  });

  await t.test('4. Generates comprehensive 2% platform fee vs cash deal risk matrix', () => {
    const moat = generatePlatformMoat({
      bookingId: 'BK-MCD-8142',
      totalOrderValue: 400000,
      materialType: 'steel',
      materialName: '16mm TMT Rebar',
      quantityTonnes: 10,
    });

    assert.equal(moat.platformFeePct, 2.0);
    assert.equal(moat.platformFeeRupees, 8000); // 2% of 4,00,000 = ₹8,000
    assert.equal(moat.orderValueRupees, 400000);
    assert.equal(moat.insurance.sumInsuredRupees, 400000);
    assert.ok(moat.certificateNumber.startsWith('GL-ESG-2026-'));
    assert.equal(moat.cashDealRisks.length, 4);

    // Verify comparison highlights truck overturning & building permit
    const overturning = moat.cashDealRisks.find((r) => r.riskTitle.includes('Highway Accident'));
    assert.ok(overturning);
    assert.ok(overturning.cashOutcome.includes('100% Complete Total Loss'));
    assert.ok(overturning.greenloopOutcome.includes('Digit / ICICI Lombard'));
  });
});

