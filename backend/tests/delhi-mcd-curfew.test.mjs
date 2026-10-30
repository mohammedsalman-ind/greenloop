import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  isDelhiMcdTerritory,
  classifyVehicleForCurfew,
  calculateDelhiEcc,
  evaluateDelhiCurfew,
  getPermissibleIntakeSlots,
} from '../../shared/domain/delhiMcdCurfew.ts';
import { calculateLandedCost } from '../../shared/domain/landedCost.ts';
import { createBackend } from './databaseHarness.mjs';

test('Delhi MCD Daytime Curfew & ECC Green Tax Engine (11:00 PM - 06:30 AM)', async (t) => {
  await t.test('1. Identifies Delhi MCD territory vs regional NCR localities', () => {
    // Delhi localities
    assert.equal(isDelhiMcdTerritory('Burari C&D Processing Facility, North Delhi'), true);
    assert.equal(isDelhiMcdTerritory('Plot 42, Okhla Industrial Area Phase 3, New Delhi'), true);
    assert.equal(isDelhiMcdTerritory('Mundka Industrial Yard, West Delhi'), true);
    assert.equal(isDelhiMcdTerritory('Narela DSIIDC Complex, Delhi - 110040'), true);
    assert.equal(isDelhiMcdTerritory('Bawana Demolition Site, NCT of Delhi'), true);

    // Non-Delhi NCR localities
    assert.equal(isDelhiMcdTerritory('Sector 62, Noida, Gautam Buddha Nagar, UP'), false);
    assert.equal(isDelhiMcdTerritory('Cyber Hub, DLF Phase 2, Gurugram, Haryana'), false);
    assert.equal(isDelhiMcdTerritory('Sector 25, Faridabad, Haryana'), false);
    assert.equal(isDelhiMcdTerritory('IMT Manesar, Haryana'), false);
  });

  await t.test('2. Classifies commercial vehicles into small, medium, and heavy curfew tiers', () => {
    // Small Commercial (< 1.5t, Tata Ace, 3-wheelers)
    assert.equal(classifyVehicleForCurfew('Tata Ace'), 'small_commercial');
    assert.equal(classifyVehicleForCurfew('Chhota Hathi (Piaggio Ape)'), 'small_commercial');
    assert.equal(classifyVehicleForCurfew('Electric 3-Wheeler Goods Auto'), 'small_commercial');
    assert.equal(classifyVehicleForCurfew('Generic Truck', 1.2), 'small_commercial');

    // Medium Commercial (1.5t - 9.5t, Tata 407, 6-wheelers)
    assert.equal(classifyVehicleForCurfew('Tata 407 LCV'), 'medium_commercial');
    assert.equal(classifyVehicleForCurfew('Eicher 14ft'), 'medium_commercial');
    assert.equal(classifyVehicleForCurfew('6-Wheeler Tipper'), 'medium_commercial');
    assert.equal(classifyVehicleForCurfew('Generic LCV', 7.5), 'medium_commercial');

    // Heavy Commercial (> 9.5t, 10-wheeler, multi-axle dumpers)
    assert.equal(classifyVehicleForCurfew('10-Wheeler Heavy Dumper'), 'heavy_commercial');
    assert.equal(classifyVehicleForCurfew('14-Wheeler Multi-Axle Trailer'), 'heavy_commercial');
    assert.equal(classifyVehicleForCurfew('Heavy Mining Tipper', 18.0), 'heavy_commercial');
  });

  await t.test('3. Accurately computes Delhi ECC Green Cess based on axle count & borders', () => {
    // 10-Wheeler heavy dumper entering Delhi border -> ₹1,400 (Category 3/4)
    const heavyEcc = calculateDelhiEcc({
      origin: 'CyberCity Gurugram, Haryana',
      destination: 'Okhla Recycling Plant, New Delhi',
      vehicleType: '10-wheeler',
      payloadTonnes: 18.0,
    });
    assert.equal(heavyEcc.isApplicable, true);
    assert.equal(heavyEcc.eccTaxRupees, 1400);
    assert.equal(heavyEcc.categoryCode, 'category_3_4');
    assert.ok(heavyEcc.borderCheckpostAdvice.includes('₹1,400 ECC Green Cess'));

    // 6-Wheeler / Tata 407 (2-Axle) entering Delhi border -> ₹700 (Category 2)
    const mediumEcc = calculateDelhiEcc({
      origin: 'Sector 62, Noida, UP',
      destination: 'Burari C&D Site, Delhi',
      vehicleType: '6-wheeler',
      payloadTonnes: 8.5,
    });
    assert.equal(mediumEcc.isApplicable, true);
    assert.equal(mediumEcc.eccTaxRupees, 700);
    assert.equal(mediumEcc.categoryCode, 'category_2');

    // Small commercial vehicle (Tata Ace / 3-wheeler) entering Delhi -> ₹0 (Exempt)
    const smallEcc = calculateDelhiEcc({
      origin: 'Faridabad, Haryana',
      destination: 'Mayapuri Metal Yard, Delhi',
      vehicleType: 'Tata Ace',
      payloadTonnes: 1.0,
    });
    assert.equal(smallEcc.isApplicable, false);
    assert.equal(smallEcc.eccTaxRupees, 0);
    assert.equal(smallEcc.categoryCode, 'exempt');

    // Interstate transit entirely outside Delhi (Gurgaon to Manesar) -> ₹0
    const outEcc = calculateDelhiEcc({
      origin: 'DLF Phase 5, Gurugram',
      destination: 'IMT Manesar Industrial Area',
      vehicleType: '10-wheeler',
      payloadTonnes: 20.0,
    });
    assert.equal(outEcc.isApplicable, false);
    assert.equal(outEcc.eccTaxRupees, 0);
  });

  await t.test('4. Enforces Delhi MCD Daytime Ban (7:00 AM – 11:00 PM) for 10-wheelers and auto-suggests Night Window', () => {
    // Case A: 10-Wheeler attempting delivery at 11:00 AM (Daytime Peak)
    const daytimeEval = evaluateDelhiCurfew({
      destination: 'Burari C&D Processing Facility, Delhi',
      vehicleType: '10-wheeler',
      slotHour: 11,
    });
    assert.equal(daytimeEval.isDelhiMcdDestination, true);
    assert.equal(daytimeEval.isDaytimeBanActive, true);
    assert.equal(daytimeEval.isCurfewRestricted, true);
    assert.ok(daytimeEval.statusLabel.includes('Daytime Curfew Active: Heavy Trucks Barred'));
    assert.ok(daytimeEval.recommendation.includes('Delhi MCD Night Window (11:00 PM – 06:30 AM)'));
    assert.equal(daytimeEval.ecc.eccTaxRupees, 1400);

    // Case B: Switching vehicle to Tata Ace at 11:00 AM -> Allowed during daytime
    const tataAceEval = evaluateDelhiCurfew({
      destination: 'Burari C&D Processing Facility, Delhi',
      vehicleType: 'tata_ace',
      slotHour: 11,
    });
    assert.equal(tataAceEval.isDelhiMcdDestination, true);
    assert.equal(tataAceEval.isCurfewRestricted, false);
    assert.equal(tataAceEval.isDaytimeBanActive, false);
    assert.ok(tataAceEval.statusLabel.includes('Daytime Entry Permitted'));
    assert.equal(tataAceEval.ecc.eccTaxRupees, 0);

    // Case C: 10-Wheeler delivery at 01:00 AM (Night Window)
    const nightEval = evaluateDelhiCurfew({
      destination: 'Burari C&D Processing Facility, Delhi',
      vehicleType: '10-wheeler',
      slotHour: 1,
    });
    assert.equal(nightEval.isDelhiMcdDestination, true);
    assert.equal(nightEval.isNightWindow, true);
    assert.equal(nightEval.isCurfewRestricted, false);
    assert.ok(nightEval.statusLabel.includes('Delhi MCD Night Window Open'));
  });

  await t.test('5. Disables daytime intake slots for heavy trucks entering Delhi', () => {
    // 10-Wheeler entering Delhi
    const slots = getPermissibleIntakeSlots('Okhla Yard, New Delhi', '10-wheeler', 18.0);
    assert.equal(slots.length, 6);

    const nightSlots = slots.filter((s) => s.isNightWindow);
    const daySlots = slots.filter((s) => !s.isNightWindow);

    assert.equal(nightSlots.length, 2);
    assert.equal(daySlots.length, 4);

    // Night slots must remain enabled
    for (const ns of nightSlots) {
      assert.equal(ns.disabled, false);
    }

    // Daytime slots (7 AM – 11 PM) must be disabled with reason
    for (const ds of daySlots) {
      assert.equal(ds.disabled, true);
      assert.ok(ds.disabledReason?.includes('Delhi Traffic Police & MCD Daytime Ban'));
    }

    // For Tata Ace into Delhi: ALL slots must be enabled
    const aceSlots = getPermissibleIntakeSlots('Okhla Yard, New Delhi', 'tata_ace', 1.0);
    for (const s of aceSlots) {
      assert.equal(s.disabled, false);
    }
  });

  await t.test('6. Auto-includes Delhi ECC Green Cess into Landed Cost itemization', () => {
    const landed = calculateLandedCost({
      materialType: 'concrete',
      quantityT: 14.0,
      pricePerT: 450,
      distanceKm: 30,
      destination: 'Burari C&D Facility, Delhi',
      vehicleType: '10-wheeler',
    });

    assert.ok(landed.delhiEcc);
    assert.equal(landed.delhiEcc.isApplicable, true);
    assert.equal(landed.delhiEcc.eccTaxRupees, 1400);

    // Verify itemized breakdown contains Delhi MCD Green Tax
    const eccItem = landed.items.find((i) => i.label.includes('Delhi MCD Green Tax'));
    assert.ok(eccItem, 'Items must contain Delhi MCD Green Tax line item');
    assert.equal(eccItem.totalCost, 1400);

    // Reusable logistics includes the ₹1,400 cess
    const expectedPerT = Math.round((1400 / 14) * 100) / 100; // ₹100/t
    assert.equal(eccItem.ratePerT, expectedPerT);
  });

  await t.test('7. Driver API /api/driver/:token returns live Delhi Curfew and Green Tax status', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'curfew-test-'));
    const server = createBackend({ dataDir: dir });
    await new Promise((resolve) => server.listen(0, resolve));
    const port = server.address().port;
    const baseUrl = `http://localhost:${port}`;

    try {
      const res = await fetch(`${baseUrl}/api/driver/ot-01-ct-a482`);
      assert.equal(res.status, 200);
      const data = await res.json();

      assert.ok(data.trip.delhiCurfew, 'Must include delhiCurfew evaluation');
      assert.ok(data.trip.delhiEcc, 'Must include delhiEcc details');
      assert.equal(data.trip.delhiCurfew.isDelhiMcdDestination, true);
      assert.equal(data.trip.delhiEcc.isApplicable, true);
      assert.equal(data.trip.delhiEcc.eccTaxRupees, 1400);
    } finally {
      await new Promise((resolve) => server.close(resolve));
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

