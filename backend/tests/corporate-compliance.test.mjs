import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  generateCircularityStatement,
  aggregateCorporateComplianceReport,
} from '../../shared/domain/corporateCompliance.ts';
import { createBackend } from './databaseHarness.mjs';

test('Corporate MCD / DPCC Compliance & ESG Circularity Certificate Engine', async (t) => {
  await t.test('1. Generates exact legally-binding Circularity Certification statement and audit metrics', () => {
    const statement = generateCircularityStatement({
      transactionId: 'TX-DLF-CONCRETE-0941',
      bookingId: 'BK-CONC-4482',
      projectName: 'DLF CyberCity Phase 5',
      developerName: 'DLF Limited',
      siteLocation: 'Cyber Hub, Sector 24, Gurugram, Haryana',
      materialType: 'concrete',
      materialName: 'Crushed Concrete Aggregates (10-20mm)',
      divertedTonnes: 45.2,
      destinationFacility: 'Burari C&D Processing & Recycling Facility, MCD Delhi',
      issuanceDate: '2026-10-30',
      inspectorOrVerifiedBy: 'GreenLoop Bureau of Circularity Standards',
    });

    // Check exact required certification text
    const expectedQuote = 'This certifies that Project DLF CyberCity Phase 5 diverted 45.2 Metric Tonnes of C&D waste from landfills, saving 5.4 Tonnes of CO2 emissions and displacing 40.7 Tonnes of virgin stone mining.';
    assert.equal(statement.certifiedStatement, expectedQuote);

    // Verify metrics
    assert.equal(statement.divertedTonnes, 45.2);
    assert.equal(statement.carbonSavedTco2e, 5.4);
    assert.equal(statement.virginDisplacedTonnes, 40.7);
    assert.equal(statement.landfillDivertedM3, 28.3);

    // Verify statutory & green building ratings
    assert.equal(statement.statutoryShield.maxFineShieldRupees, 500000);
    assert.equal(statement.statutoryShield.stopWorkOrderProtected, true);
    assert.ok(statement.statutoryShield.governingLaw.includes('Construction and Demolition Waste Management Rules, 2016'));
    assert.ok(statement.statutoryShield.mcdClearanceNumber.startsWith('MCD-CD-2026-'));

    // Check IGBC / LEED credits
    assert.equal(statement.greenRatingCredits.igbcPointsEarned, 2);
    assert.equal(statement.greenRatingCredits.leedIndiaMrPoints, 2);
    assert.equal(statement.greenRatingCredits.bonusFarEligiblePercent, 5);
  });

  await t.test('2. Aggregates multi-site portfolio into monthly Corporate Compliance & SEBI BRSR Audit Report', () => {
    const report = aggregateCorporateComplianceReport({
      companyName: 'Godrej Properties NCR',
      reportingMonth: 'October 2026',
      projects: [
        {
          projectId: 'PRJ-GODREJ-OKHLA',
          projectName: 'Godrej South Estate Okhla',
          location: 'Okhla Phase 1, New Delhi',
          materials: [
            { type: 'concrete', name: 'Recycled Aggregate Base', quantityT: 120 },
            { type: 'steel', name: 'TMT Reinforcement Bars', quantityT: 35 },
          ],
        },
        {
          projectId: 'PRJ-GODREJ-GOLF',
          projectName: 'Godrej Woods Sector 43',
          location: 'Sector 43, Noida, Uttar Pradesh',
          materials: [
            { type: 'masonry', name: 'Fly Ash & Reclaimed Red Bricks', quantityT: 80 },
            { type: 'metals', name: 'Salvaged Copper Piping', quantityT: 4.5 },
          ],
        },
      ],
    });

    assert.equal(report.companyName, 'Godrej Properties NCR');
    assert.equal(report.reportingMonth, 'October 2026');
    assert.equal(report.totalProjectsCovered, 2);
    assert.equal(report.totalDivertedTonnes, 239.5);
    assert.ok(report.totalCarbonSavedTco2e > 80);
    assert.ok(report.totalVirginDisplacedTonnes > 150);

    // Verify TraceWaste360 cost disruption
    assert.equal(report.commercials.greenloopMonthlyRupees, 9999);
    assert.equal(report.commercials.legacyConsultantMonthlyRupees, 24999);
    assert.equal(report.commercials.savingsPercentage, 60);

    // Verify SEBI BRSR Principle 6 compliance table
    assert.equal(report.sebiBrsrPrinciple6.framework, 'SEBI BRSR Essential Indicator 6 (Environmental Footprint)');
    assert.equal(report.sebiBrsrPrinciple6.parameters.length, 3);
    assert.equal(report.sebiBrsrPrinciple6.parameters[0].metric, 'Total C&D Waste Diverted from Municipal Dumpsites');
    assert.equal(report.sebiBrsrPrinciple6.parameters[0].unit, 'Metric Tonnes (t)');
    assert.equal(report.sebiBrsrPrinciple6.parameters[0].value, 239.5);
  });

  await t.test('3. Monetization API: ₹9,999/mo Corporate Compliance subscription attempt & fulfillment', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'greenloop-corp-compliance-'));
    const server = createBackend({ dataDir: directory, paymentOptions: { delayMs: 10 } });
    await new Promise((res) => server.listen(0, '127.0.0.1', res));
    const base = `http://127.0.0.1:${server.address().port}/api`;

    const client = () => {
      let cookie = '';
      return async (path, method = 'GET', data, expected = 200) => {
        const response = await fetch(`${base}${path}`, {
          method,
          headers: { 'Content-Type': 'application/json', 'X-GreenLoop-Client': 'web', Cookie: cookie, Connection: 'close' },
          body: data === undefined ? undefined : JSON.stringify(data),
        });
        if (response.headers.get('set-cookie')) cookie = response.headers.get('set-cookie').split(';')[0];
        const result = (response.headers.get('content-type') ?? '').includes('application/json')
          ? await response.json()
          : await response.text();
        assert.equal(response.status, expected, `${method} ${path}: ${JSON.stringify(result)}`);
        return result;
      };
    };

    const developer = client();

    try {
      // 1. Register Enterprise Developer Account
      await developer('/auth/register', 'POST', {
        email: 'compliance-head@dlf.in',
        password: 'Password123!',
        organization: 'DLF CyberCity Developers',
      }, 201);
      await developer('/profile', 'PATCH', { workspaces: ['provider', 'receiver'], activeWorkspace: 'provider' });

      // 2. Initiate Corporate Compliance Subscription for ₹9,999/month (999,900 paise)
      const attemptRes = await developer('/monetization/corporate-compliance', 'POST', {}, 201);
      assert.ok(attemptRes.attempt);
      assert.equal(attemptRes.attempt.productType, 'corporate_compliance_subscription');
      assert.equal(attemptRes.attempt.amountMinor, 999900);
      assert.equal(attemptRes.attempt.status, 'pending');

      // Verify idempotency: calling again while pending returns the same attempt
      const attemptRes2 = await developer('/monetization/corporate-compliance', 'POST', {}, 201);
      assert.equal(attemptRes2.attempt.id, attemptRes.attempt.id);

      // Wait 30ms for mock payment provider's automatic webhook delivery (delayMs was configured to 10ms)
      await new Promise((resolve) => setTimeout(resolve, 50));

      // 3. Verify user entitlement status shows active corporate compliance
      const meRes = await developer('/monetization/me', 'GET');
      assert.equal(meRes.plan, 'corporate_compliance');
      assert.equal(meRes.corporateCompliance, true);
      assert.ok(meRes.expiresAt);
    } finally {
      await new Promise((res) => server.close(res));
      try {
        rmSync(directory, { recursive: true, force: true });
      } catch {}
    }
  });
});
