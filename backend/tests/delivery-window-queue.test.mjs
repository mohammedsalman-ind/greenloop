import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createBackend } from './databaseHarness.mjs';
import {
  calculateRollingWindow,
  resolveGateQueueStatus,
  GATE_STATUS_PRESETS,
} from '../../shared/domain/deliveryWindow.ts';

test('Rolling 48-Hour Delivery Windows & Live Yard Gate Queue Telemetry', async (t) => {
  await t.test('1. calculateRollingWindow produces 48-hour flexible span with 24x7 night tipping', () => {
    const baseDate = new Date('2026-11-12T10:00:00.000Z');
    const window = calculateRollingWindow(baseDate, 48);

    assert.equal(window.windowHours, 48);
    assert.equal(window.isNightTippingAllowed, true);
    assert.ok(window.windowLabel.includes('Expected Delivery:'), 'Window label must start with Expected Delivery');
    assert.ok(window.windowLabel.includes('Gate Open 24x7 for Night Tipping'), 'Must emphasize 24x7 night tipping');
    assert.ok(window.nightTippingAdvice.includes('11:00 PM – 06:00 AM'), 'Must cite Delhi-NCR heavy dumper curfew window');
  });

  await t.test('2. resolveGateQueueStatus correctly parses presets and custom overrides', () => {
    // Clear Preset
    const clearStatus = resolveGateQueueStatus({ status: 'clear' });
    assert.equal(clearStatus.status, 'clear');
    assert.equal(clearStatus.waitingTrucks, 0);
    assert.equal(clearStatus.estimatedWaitMinutes, 0);
    assert.equal(clearStatus.badgeEmoji, '🟢');
    assert.equal(clearStatus.label, 'Gate Status: Clear (0 trucks waiting)');

    // Busy Preset
    const busyStatus = resolveGateQueueStatus({ status: 'busy' });
    assert.equal(busyStatus.status, 'busy');
    assert.equal(busyStatus.waitingTrucks, 3);
    assert.equal(busyStatus.estimatedWaitMinutes, 40);
    assert.equal(busyStatus.badgeEmoji, '🟡');
    assert.equal(busyStatus.label, 'Gate Status: Busy (3 trucks in line, ~40 min wait)');

    // Congested Preset
    const congestedStatus = resolveGateQueueStatus({ status: 'congested' });
    assert.equal(congestedStatus.status, 'congested');
    assert.equal(congestedStatus.waitingTrucks, 7);
    assert.equal(congestedStatus.estimatedWaitMinutes, 85);
    assert.equal(congestedStatus.badgeEmoji, '🔴');
    assert.equal(congestedStatus.label, 'Gate Status: High Queue (7 trucks in line, ~85 min wait)');
  });

  // Backend Integration Testing with Express Server
  const dir = mkdtempSync(join(tmpdir(), 'queue-test-'));
  const server = createBackend({ dataDir: dir });
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  const baseUrl = `http://localhost:${port}`;

  try {
    await t.test('3. Driver API returns default rolling 48-hour delivery window and initial gate queue', async () => {
      const res = await fetch(`${baseUrl}/api/driver/ot-01-ct-a482`);
      assert.equal(res.status, 200);
      const data = await res.json();

      assert.ok(data.trip.rollingDeliveryWindow, 'Must include rolling delivery window');
      assert.equal(data.trip.rollingDeliveryWindow.windowHours, 48);
      assert.equal(data.trip.rollingDeliveryWindow.isNightTippingAllowed, true);

      assert.ok(data.trip.gateQueueStatus, 'Must include gate queue status');
      assert.equal(data.trip.gateQueueStatus.status, 'clear');
      assert.equal(data.trip.gateQueueStatus.waitingTrucks, 0);
    });

    await t.test('4. Receiver / Yard Supervisor updates live gate queue status to busy', async () => {
      const postRes = await fetch(`${baseUrl}/api/driver/ot-01-ct-a482/gate-queue`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'busy',
          waitingTrucks: 3,
          estimatedWaitMinutes: 40,
        }),
      });

      assert.equal(postRes.status, 200);
      const postData = await postRes.json();
      assert.equal(postData.success, true);
      assert.equal(postData.gateQueueStatus.status, 'busy');
      assert.equal(postData.gateQueueStatus.waitingTrucks, 3);
      assert.equal(postData.gateQueueStatus.estimatedWaitMinutes, 40);
      assert.equal(postData.gateQueueStatus.label, 'Gate Status: Busy (3 trucks in line, ~40 min wait)');

      // Verify that driver endpoint immediately reflects the updated yard telemetry
      const checkRes = await fetch(`${baseUrl}/api/driver/ot-01-ct-a482`);
      const checkData = await checkRes.json();
      assert.equal(checkData.trip.gateQueueStatus.status, 'busy');
      assert.equal(checkData.trip.gateQueueStatus.waitingTrucks, 3);
      assert.equal(checkData.trip.gateQueueStatus.estimatedWaitMinutes, 40);
    });

    await t.test('5. Updates gate status to congested and back to clear', async () => {
      // Set to congested
      const congRes = await fetch(`${baseUrl}/api/driver/ot-01-ct-a482/gate-queue`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'congested' }),
      });
      assert.equal(congRes.status, 200);
      const congData = await congRes.json();
      assert.equal(congData.gateQueueStatus.status, 'congested');
      assert.equal(congData.gateQueueStatus.badgeEmoji, '🔴');

      // Set back to clear
      const clearRes = await fetch(`${baseUrl}/api/driver/ot-01-ct-a482/gate-queue`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'clear' }),
      });
      assert.equal(clearRes.status, 200);
      const clearData = await clearRes.json();
      assert.equal(clearData.gateQueueStatus.status, 'clear');
      assert.equal(clearData.gateQueueStatus.badgeEmoji, '🟢');
    });
  } finally {
    await new Promise((resolve) => server.close(resolve));
    rmSync(dir, { recursive: true, force: true });
  }
});

