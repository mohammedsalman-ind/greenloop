import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateTwoStageEscrow,
  calculateContaminationPenalty,
  CONTAMINATION_PRESETS,
} from '../../shared/domain/twoStageEscrow.ts';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createBackend } from './databaseHarness.mjs';

test('Two-Stage Escrow & Gate Unloading Anti-Bait-and-Switch Protection', async (t) => {
  await t.test('1. Splits escrow into 30% Weighbridge + 70% Tipping Inspection', () => {
    const totalRupees = 50000;
    const split = calculateTwoStageEscrow(totalRupees);

    assert.equal(split.milestoneAPercent, 30);
    assert.equal(split.milestoneBPercent, 70);
    assert.equal(split.milestoneAAmount, 15000); // 30%
    assert.equal(split.milestoneBAmount, 35000); // 70%
    assert.equal(split.milestoneAAmount + split.milestoneBAmount, totalRupees);
  });

  await t.test('2. Applies contamination penalty and auto-refunds buyer for bait-and-switch', () => {
    const milestoneBAmount = 35000; // 70% held

    // Case A: 30% mixed debris detected inside pile
    const mixedDebris = calculateContaminationPenalty(milestoneBAmount, 30, 'Mixed C&D rubble inside bottom layer');
    assert.equal(mixedDebris.penaltyPct, 30);
    assert.equal(mixedDebris.penaltyAmount, 10500); // 30% of 35000
    assert.equal(mixedDebris.refundToBuyer, 10500); // Refunded back to buyer
    assert.equal(mixedDebris.releasedToSeller, 24500); // Net released
    assert.equal(mixedDebris.isFullRejection, false);

    // Case B: Full 100% fraud rejection (rusted wire coils instead of 16mm rebar)
    const fullFraud = calculateContaminationPenalty(milestoneBAmount, 100, 'Total bait and switch');
    assert.equal(fullFraud.penaltyPct, 100);
    assert.equal(fullFraud.penaltyAmount, 35000);
    assert.equal(fullFraud.refundToBuyer, 35000);
    assert.equal(fullFraud.releasedToSeller, 0);
    assert.equal(fullFraud.isFullRejection, true);
  });

  await t.test('3. Transporter/Driver workflow preserves 70% hold until yard supervisor tipping inspection', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'two-stage-test-'));
    const server = createBackend({ dataDir: dir });
    await new Promise((resolve) => server.listen(0, resolve));
    const port = server.address().port;
    const baseUrl = `http://localhost:${port}`;

    try {
      // Driver submits weighbridge slip
      const res = await fetch(`${baseUrl}/api/driver/ot-01-ct-a482/weighbridge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actualT: 12.0,
          dharamKantaName: 'Shri Balaji Dharam Kanta',
          slipRef: 'DK-2026-9941',
        }),
      });

      assert.equal(res.status, 200);
      const data = await res.json();

      // Confirms Milestone A is released but Milestone B (70%) is locked for tipping inspection
      assert.ok(data.twoStageEscrow, 'Must include twoStageEscrow breakdown');
      assert.equal(data.twoStageEscrow.milestoneA.released, true);
      assert.equal(data.twoStageEscrow.milestoneA.percent, 30);
      assert.equal(data.twoStageEscrow.milestoneB.status, 'unloading_inspection_pending');
      assert.equal(data.twoStageEscrow.milestoneB.percent, 70);
      assert.ok(data.twoStageEscrow.milestoneB.amountRupees > 0);
    } finally {
      await new Promise((resolve) => server.close(resolve));
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

