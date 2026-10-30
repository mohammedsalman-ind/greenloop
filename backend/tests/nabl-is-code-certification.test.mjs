import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  evaluateRebarCompliance,
  evaluateAggregateCompliance,
  calculateNablValuationUplift,
  createSamplePickupBooking,
  generateNablCertificate,
  NABL_PARTNER_LABS,
} from '../../shared/domain/nablLabCertification.ts';
import { createBackend } from './databaseHarness.mjs';

test('NABL-Accredited Lab Test Integration & IS Code Certification (Milestone 20)', async (t) => {
  await t.test('1. Partner NABL labs have valid accreditation numbers and IS test scopes in Delhi/NCR', () => {
    assert.ok(NABL_PARTNER_LABS.length >= 3);
    const siir = NABL_PARTNER_LABS.find((l) => l.id === 'shriram-institute');
    assert.ok(siir);
    assert.equal(siir.accreditationNo, 'NABL TC-5421');
    assert.equal(siir.pickupFeeRupees, 800);
    assert.ok(siir.testedDisciplines.some((d) => d.includes('IS 1786')));

    const nth = NABL_PARTNER_LABS.find((l) => l.id === 'national-test-house');
    assert.ok(nth);
    assert.equal(nth.accreditationNo, 'NABL TC-6231');
    assert.equal(nth.city, 'Ghaziabad');
  });

  await t.test('2. Validates IS 1786:2008 Grade Fe-500D rebar mechanicals & seismic ductility thresholds', () => {
    // Compliant Fe-500D rebar
    const compliant = evaluateRebarCompliance({
      yieldStressMpa: 528,
      tensileStrengthMpa: 614,
      tensileYieldRatio: 1.16,
      elongationPercent: 18.2,
      bendTest180Result: 'Satisfactory - No Transverse Cracks',
      carbonPercent: 0.22,
    });
    assert.equal(compliant.isCompliant, true);
    assert.equal(compliant.reasons.length, 0);

    // Brittle / Substandard rebar failing tensile/yield ratio and elongation
    const substandard = evaluateRebarCompliance({
      yieldStressMpa: 470, // Below 500 MPa
      tensileStrengthMpa: 510, // Below 565 MPa
      tensileYieldRatio: 1.08, // Below 1.10
      elongationPercent: 12.5, // Below 16%
      bendTest180Result: 'Unsatisfactory - Cracking Observed',
      carbonPercent: 0.31, // Exceeds 0.25%
    });
    assert.equal(substandard.isCompliant, false);
    assert.ok(substandard.reasons.some((r) => r.includes('Yield stress')));
    assert.ok(substandard.reasons.some((r) => r.includes('Tensile strength')));
    assert.ok(substandard.reasons.some((r) => r.includes('ductility')));
    assert.ok(substandard.reasons.some((r) => r.includes('Elongation')));
    assert.ok(substandard.reasons.some((r) => r.includes('bend test')));
    assert.ok(substandard.reasons.some((r) => r.includes('Carbon content')));
  });

  await t.test('3. Evaluates Recycled Concrete Aggregate (RCA) against IS 383:2016 coarse limits', () => {
    // High-grade structural RCA
    const compliantRca = evaluateAggregateCompliance({
      crushingValuePercent: 21.4,
      impactValuePercent: 18.8,
      waterAbsorptionPercent: 2.7,
      specificGravity: 2.58,
    });
    assert.equal(compliantRca.isCompliant, true);

    // Substandard demolition aggregate with high water absorption and crushing
    const badRca = evaluateAggregateCompliance({
      crushingValuePercent: 35.2, // Exceeds 30%
      impactValuePercent: 32.1, // Exceeds 30%
      waterAbsorptionPercent: 7.4, // Exceeds 5%
      specificGravity: 2.25, // Below 2.40
    });
    assert.equal(badRca.isCompliant, false);
    assert.ok(badRca.reasons.some((r) => r.includes('Crushing Value')));
    assert.ok(badRca.reasons.some((r) => r.includes('Water absorption')));
  });

  await t.test('4. Computes 30%–40% financial valuation uplift from ₹800 lab test', () => {
    const steelMaterial = {
      type: 'steel',
      name: 'Salvaged Rebar Columns',
      quantityT: 20,
    };
    const uplift = calculateNablValuationUplift(steelMaterial);

    assert.equal(uplift.unverifiedScrapPricePerT, 38500); // Mandi Gobindgarh floor
    assert.ok(uplift.certifiedStructuralPricePerT >= 48000);
    assert.ok(uplift.valueUpliftPercent >= 28 && uplift.valueUpliftPercent <= 40);
    assert.equal(uplift.testFeeRupees, 800);
    // 20 tonnes * ~₹12,300 uplift = ~₹2,46,000 net benefit on ₹800 test!
    assert.ok(uplift.totalLotUpliftRupees > 200000);
    assert.ok(uplift.roiMultiplier > 250);
  });

  await t.test('5. Generates official NABL Certificate with structural engineer indemnity under IS 456', () => {
    const cert = generateNablCertificate({
      materialId: 'MAT-TEST-STEEL-1',
      materialName: '16mm Rebar Fe-500D',
      materialType: 'steel',
      quantityT: 15,
      siteLocation: 'Plot 42, Okhla Phase 3, New Delhi',
      labId: 'shriram-institute',
    });

    assert.equal(cert.status, 'certified');
    assert.equal(cert.isCompliant, true);
    assert.ok(cert.certificateId.startsWith('NABL/SRI/'));
    assert.equal(cert.labAccreditationNo, 'NABL TC-5421');
    assert.equal(cert.sample?.piecesCount, 3);
    assert.ok(cert.sample?.chainOfCustodyBarcode.startsWith('COC-NABL-'));
    assert.ok(cert.conformanceDeclaration.includes('IS 1786:2008 Grade Fe-500D'));
    assert.ok(cert.statutoryIndemnityClause.includes('IS 456:2000'));
    assert.ok(cert.statutoryIndemnityClause.includes('Section 304A IPC'));
  });

  await t.test('6. Live HTTP Endpoints: /api/lab-test/request-pickup and /api/lab-test/complete-demo', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'greenloop-nabl-'));
    const server = createBackend({ dataDir: directory });
    await new Promise((r) => server.listen(0, r));
    const port = server.address().port;
    const base = `http://127.0.0.1:${port}/api`;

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

    const providerUser = client();

    try {
      // 1. Get partner labs
      const labsRes = await providerUser('/lab-test/partner-labs');
      assert.ok(Array.isArray(labsRes.labs));
      assert.equal(labsRes.labs.length, 3);

      // 2. Register and configure provider account
      await providerUser('/auth/register', 'POST', {
        email: 'provider-nabl@greenloop.local',
        password: 'Password123!',
        organization: 'Apex Salvage & Demolition Ltd',
      }, 201);
      await providerUser('/profile', 'PATCH', { workspaces: ['provider', 'receiver'], activeWorkspace: 'provider' });

      // Create a demolition project
      const projectRes = await providerUser('/actions', 'POST', {
        action: 'addProjectAction',
        args: [{ name: 'CyberCity Metro Station Demolition', location: 'DLF Phase 2, Gurgaon', status: 'demolition' }],
      });
      const projectId = projectRes.result.id;

      // 3. Create a steel material passport
      const createMatRes = await providerUser('/actions', 'POST', {
        action: 'addMaterialAction',
        args: [
          {
            projectId,
            type: 'steel',
            name: 'Cut Heavy Rebar Bundle',
            quantityT: 18,
            quantityRangeT: [16, 20],
            condition: 'good',
            grade: 'B',
            confidence: 0.9,
            pricePerT: 38500,
            surveyNotes: 'Salvaged demolition steel without prior mill certificate',
          },
        ],
      });
      const materialId = createMatRes.result.id;
      assert.ok(materialId);

      // 4. Request 1-Click NABL Lab Sample Pickup (₹800)
      const pickupJson = await providerUser('/lab-test/request-pickup', 'POST', {
        materialId,
        labId: 'shriram-institute',
        siteLocation: 'Plot 10, Udyog Vihar Phase 4, Gurgaon',
        siteContactPhone: '+91 98112 00000',
        preferredPickupDate: '2026-11-05',
      });
      assert.equal(pickupJson.success, true);
      assert.equal(pickupJson.certification.status, 'pickup_requested');
      assert.equal(pickupJson.certification.testFeeRupees, 800);

      // 5. Query status via GET /api/lab-test/:materialId
      const statusJson = await providerUser(`/lab-test/${materialId}`);
      assert.equal(statusJson.nablCertification.status, 'pickup_requested');
      assert.ok(statusJson.valuation.valueUpliftPercent >= 28);

      // 6. Complete lab test via /api/lab-test/complete-demo
      const completeJson = await providerUser('/lab-test/complete-demo', 'POST', {
        materialId,
        labId: 'shriram-institute',
      });
      assert.equal(completeJson.success, true);
      assert.equal(completeJson.certification.status, 'certified');
      assert.equal(completeJson.certification.isCompliant, true);
      assert.ok(completeJson.updatedMaterial.pricePerT >= 48000); // Upgraded price!
      assert.equal(completeJson.updatedMaterial.grade, 'A'); // Upgraded grade!
      assert.ok(completeJson.updatedMaterial.evidence.some((e) => e.kind === 'lab-report'));
    } finally {
      await new Promise((r) => server.close(r));
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
