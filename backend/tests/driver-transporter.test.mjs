import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createBackend } from './databaseHarness.mjs';

test('Transporter / Driver Zero-Login Magic Link & Weighbridge Release', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'driver-test-'));
  const server = createBackend({ dataDir: dir });
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  const baseUrl = `http://localhost:${port}`;

  try {
    await t.test('1. Resolves trip details via zero-login token without credentials', async () => {
      // Fetch demo/sample trip
      const res = await fetch(`${baseUrl}/api/driver/ot-01-ct-a482`);
      assert.equal(res.status, 200);
      const data = await res.json();

      assert.ok(data.trip, 'Must return trip object');
      assert.ok(data.trip.bookingId, 'Must have booking ID');
      assert.ok(data.trip.mcdWorkOrder.includes('MCD/C&D/2026/'), 'Must have MCD C&D work order ID');
      assert.ok(data.trip.pickup.name, 'Must have pickup location name');
      assert.ok(data.trip.pickup.address, 'Must have pickup location address');
      assert.ok(data.trip.destination.name, 'Must have destination name');
      assert.ok(data.trip.destination.address, 'Must have destination address');
      assert.ok(data.trip.expectedTonnes > 0, 'Must have expected tonnage');
      assert.ok(data.trip.escrowTotal > 0, 'Must have escrow total value');
    });

    await t.test('2. Driver snaps Dharam Kanta slip -> Auto-verifies delivery and releases escrow', async () => {
      const res = await fetch(`${baseUrl}/api/driver/ot-01-ct-a482/weighbridge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actualT: 11.95,
          dharamKantaName: 'Shri Balaji Dharam Kanta (Okhla)',
          grossKg: 24850,
          tareKg: 12900,
          slipRef: 'DK-OKH-2026-9941',
        }),
      });

      assert.equal(res.status, 200);
      const result = await res.json();

      assert.equal(result.success, true);
      assert.equal(result.verified, true);
      assert.equal(result.escrowReleased, true);
      assert.equal(result.actualT, 11.95);
      assert.ok(result.mcdGatePass.startsWith('MCD-PASS-'), 'Must issue official MCD Gate Exit Pass');
      assert.ok(result.payoutRupees > 0, 'Must compute settlement payout');

      // Verify trip status is now marked verified
      const checkRes = await fetch(`${baseUrl}/api/driver/ot-01-ct-a482`);
      const checkData = await checkRes.json();
      assert.equal(checkData.trip.isVerified, true);
      assert.equal(checkData.trip.status, 'verified');
      assert.equal(checkData.trip.actualTonnes, 11.95);
    });

    await t.test('3. Returns 404 for invalid non-existent token', async () => {
      const res = await fetch(`${baseUrl}/api/driver/completely-invalid-token-xyz-99999`);
      assert.equal(res.status, 404);
      const data = await res.json();
      assert.ok(data.error.includes('not found'));
    });
  } finally {
    await new Promise((resolve) => server.close(resolve));
    rmSync(dir, { recursive: true, force: true });
  }
});
