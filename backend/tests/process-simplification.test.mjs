import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  parseInstantListing,
  calculateDealTerms,
  evaluateWeighbridgeAutoSettlement,
} from '../../shared/domain/processSimplification.ts';
import { createBackend } from './databaseHarness.mjs';

test('Priority 1 — Process Simplification (3-Stage Automated Workflow)', async (t) => {
  await t.test('1. Stage 1: 10-Second Listing AI auto-drafts specs, live Mandi rates & dynamic chips', () => {
    // Steel Rebar Prompt
    const rebarDraft = parseInstantListing('15t rebar at Okhla');
    assert.equal(rebarDraft.detectedType, 'steel');
    assert.equal(rebarDraft.detectedQuantityT, 15);
    assert.ok(rebarDraft.detectedLocation.includes('Okhla'));
    assert.equal(rebarDraft.suggestedPricePerT, 42000); // Live Mandi Gobindgarh anchored
    assert.equal(rebarDraft.hsnCode, '7204');
    assert.ok(rebarDraft.specQuestions.length >= 2);
    assert.ok(rebarDraft.specQuestions.some((q) => q.label.toLowerCase().includes('diameter')));
    assert.ok(rebarDraft.selectedBadges.length >= 2);
    assert.equal(rebarDraft.isReadyToPublish, true);

    // Concrete Aggregate Prompt
    const concreteDraft = parseInstantListing('25t concrete aggregate at Noida');
    assert.equal(concreteDraft.detectedType, 'concrete');
    assert.equal(concreteDraft.detectedQuantityT, 25);
    assert.ok(concreteDraft.detectedLocation.includes('Noida'));
    assert.equal(concreteDraft.hsnCode, '6810');
    assert.ok(concreteDraft.specQuestions.some((q) => q.label.toLowerCase().includes('size') || q.label.toLowerCase().includes('grade')));

    // Red Bricks Prompt
    const brickDraft = parseInstantListing('500 red bricks at Burari');
    assert.equal(brickDraft.detectedType, 'brick');
    assert.ok(brickDraft.detectedLocation.includes('Burari'));
  });

  await t.test('2. Stage 2: Single-Screen Chat Deal Bar computes instant terms, 2-stage escrow & driver pickup token', () => {
    const terms = calculateDealTerms({
      pricePerT: 42000,
      quantityT: 10,
      isBuyerPickup: true,
      materialType: 'steel',
      bookingId: 'BK-CYBER-991',
    });

    assert.equal(terms.agreedPricePerT, 42000);
    assert.equal(terms.quantityT, 10);
    assert.equal(terms.totalOrderValue, 420000); // ₹4,20,000
    assert.equal(terms.deliveryMode, 'ex_site');
    assert.equal(terms.hsnCode, '7204');
    // 2-Stage Escrow: 30% gate entry + 70% tipping inspection
    assert.equal(terms.escrowWeighbridgeStageRupees, 126000);
    assert.equal(terms.escrowTippingStageRupees, 294000);
    assert.ok(terms.driverPickupToken.includes('DRV-PICKUP-'));
  });

  await t.test('3. Stage 3: 1-Snap Weighbridge Delivery evaluates Dharam Kanta OCR and validates +-3% tolerance', () => {
    // Case A: Within +-3% Indian Dharam Kanta tolerance (Ordered 10t, Received 9.7t)
    const withinTol = evaluateWeighbridgeAutoSettlement({
      bookingId: 'BK-OKHLA-4412',
      orderedTonnesT: 10.0,
      receivedNetTonnesT: 9.7,
      agreedPricePerT: 42000,
      vehicleNumber: 'DL-01-GL-4482',
      slipNumber: 'DK-OKHLA-991',
      stationName: 'Shree Ganesh Dharam Kanta, Sector 62, Noida',
    });

    assert.equal(withinTol.isWithinTolerance, true);
    assert.equal(withinTol.variancePercent, 3.0);
    assert.equal(withinTol.autoVerified, true);
    assert.equal(withinTol.payoutReleasedToProvider, true);
    assert.equal(withinTol.finalSettledPayoutRupees, 407400); // 9.7 * ₹42,000
    assert.equal(withinTol.refundToBuyerRupees, 12600); // 0.3 * ₹42,000 refunded
    assert.ok(withinTol.esgCircularityCertificateIssued);
    assert.ok(withinTol.summaryMessage.includes('Auto-Delivered'));

    // Case B: Excessive Variance (Ordered 10t, Received 8.5t -> 15% variance exceeds 3%)
    const outOfTol = evaluateWeighbridgeAutoSettlement({
      bookingId: 'BK-OKHLA-4412',
      orderedTonnesT: 10.0,
      receivedNetTonnesT: 8.5,
      agreedPricePerT: 42000,
    });

    assert.equal(outOfTol.isWithinTolerance, false);
    assert.equal(outOfTol.variancePercent, 15.0);
    assert.equal(outOfTol.autoVerified, false);
    assert.equal(outOfTol.payoutReleasedToProvider, false);
    assert.ok(outOfTol.summaryMessage.includes('Variance Alert'));
  });

  await t.test('4. Live HTTP Endpoint: POST /api/orders/:id/weighbridge-auto-settle completes order & releases escrow', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'greenloop-simplification-'));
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

    const provider = client();
    const receiver = client();
    const action = (request, name, args, expected = 200) => request('/actions', 'POST', { action: name, args }, expected);
    const day = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

    try {
      // 1. Register provider & receiver
      await provider('/auth/register', 'POST', {
        email: 'provider-simplify@greenloop.local',
        password: 'Password123!',
        organization: 'Apex Salvage & Demolition Ltd',
      }, 201);
      await provider('/profile', 'PATCH', { workspaces: ['provider'], activeWorkspace: 'provider' });

      await receiver('/auth/register', 'POST', {
        email: 'receiver-simplify@greenloop.local',
        password: 'Password123!',
        organization: 'L&T Infrastructure Projects',
      }, 201);
      const receiverId = (await receiver('/profile', 'PATCH', { workspaces: ['receiver'], activeWorkspace: 'receiver' })).user.receiverId;

      // 2. Create project, material, demand, offer, and booking
      const project = (await action(provider, 'addProjectAction', [{ name: 'Okhla Yard Demolition', location: 'Okhla, Delhi', status: 'active' }])).result;
      const material = (await action(provider, 'addMaterialAction', [{ projectId: project.id, type: 'steel', name: 'Salvaged Rebar', quantityT: 10, quantityRangeT: [10, 10], condition: 'good', grade: 'A', confidence: 1, evidence: [] }])).result;
      const demand = (await action(receiver, 'addDemandAction', [{ materialType: 'steel', requiredT: 10, period: day(7), location: 'Noida' }])).result;
      const offered = await action(provider, 'addOfferAction', [{ passportId: material.id, demandId: demand.id, offeredQuantityT: 10, pricePerT: 42000 }]);
      const offer = offered.dataset.offers.find((item) => item.demandId === demand.id);
      await action(receiver, 'acceptOfferAction', [offer.id]);
      const slot = (await action(receiver, 'addCapacityAction', [{ receiverId, date: day(2), materialType: 'steel', capacityT: 10 }])).result;
      const scheduled = (await action(receiver, 'scheduleAcceptedOfferAction', [offer.id, slot.id])).dataset;
      const targetBooking = scheduled.bookings[0];
      assert.ok(targetBooking);

      // 3. 1-Snap Weighbridge Auto-Settle
      const settleJson = await receiver(`/orders/${targetBooking.id}/weighbridge-auto-settle`, 'POST', {
        netWeightT: 9.8,
        vehicleNumber: 'DL-01-GL-4482',
        stationName: 'Shree Ganesh Dharam Kanta, Noida',
        slipNumber: 'DK-9842',
        agreedPricePerT: 42000,
      });

      assert.equal(settleJson.success, true);
      assert.equal(settleJson.settlement.autoVerified, true);
      assert.equal(settleJson.settlement.payoutReleasedToProvider, true);
      assert.equal(settleJson.booking.status, 'completed');
      assert.equal(settleJson.booking.deliveryStatus, 'delivered');

      // 4. Verify in dataset that VerificationRecord exists and is verified
      const { dataset: afterDataset } = await receiver('/dataset');
      const verRecord = afterDataset.verifications?.find((v) => v.bookingId === targetBooking.id);
      assert.ok(verRecord);
      assert.equal(verRecord.status, 'verified');
      assert.equal(verRecord.actualT, 9.8);
      assert.ok(verRecord.evidence.some((e) => e.kind === 'weighbridge-ticket'));
    } finally {
      await new Promise((r) => server.close(r));
      rmSync(directory, { recursive: true, force: true });
    }
  });
});

