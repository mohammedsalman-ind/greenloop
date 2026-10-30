import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  resolveHsnCode,
  calculateGstTax,
  generateEWayBill,
  HSN_SALVAGE_CATALOG,
} from '../../shared/domain/ewayBill.ts';
import { createBackend } from './databaseHarness.mjs';

test('E-Way Bill & GST Reality (The Police Seizure Risk & HSN Engine)', async (t) => {
  await t.test('1. Resolves accurate statutory HSN codes and GST rates for circular salvage', () => {
    // Ferrous steel / rebar: HSN 7204, 18% GST
    const steelHsn = resolveHsnCode('steel', '16mm TMT Structural Rebar');
    assert.equal(steelHsn.hsnCode, '7204');
    assert.equal(steelHsn.gstRatePct, 18);

    // Concrete rubble / aggregate: HSN 2517, 5% GST
    const concreteHsn = resolveHsnCode('concrete', 'Recycled Concrete Aggregate (GSB)');
    assert.equal(concreteHsn.hsnCode, '2517');
    assert.equal(concreteHsn.gstRatePct, 5);

    // Copper scrap: HSN 7404, 18% GST
    const copperHsn = resolveHsnCode('metals', 'Salvaged Copper Electrical Cabling');
    assert.equal(copperHsn.hsnCode, '7404');
    assert.equal(copperHsn.gstRatePct, 18);

    // Aluminum scrap: HSN 7602, 18% GST
    const alumHsn = resolveHsnCode('metals', 'Demolition Aluminum Window Frame Scrap');
    assert.equal(alumHsn.hsnCode, '7602');
    assert.equal(alumHsn.gstRatePct, 18);

    // Salvaged bricks: HSN 6901, 5% GST
    const brickHsn = resolveHsnCode('masonry', 'Salvaged Red Clay Bricks');
    assert.equal(brickHsn.hsnCode, '6901');
    assert.equal(brickHsn.gstRatePct, 5);

    // Salvaged timber: HSN 4401, 5% GST
    const timberHsn = resolveHsnCode('wood', 'Demolition Wood Rafters & Plywood');
    assert.equal(timberHsn.hsnCode, '4401');
    assert.equal(timberHsn.gstRatePct, 5);
  });

  await t.test('2. Computes Inter-State IGST vs Intra-State CGST+SGST correctly', () => {
    const steelHsn = HSN_SALVAGE_CATALOG['7204']; // 18%

    // Case A: Inter-State transit (Gurgaon, Haryana -> Delhi)
    const interState = calculateGstTax(
      400000,
      steelHsn,
      'Sector 29, Gurgaon, Haryana - 122001',
      'EcoCrete Yard, Okhla, New Delhi - 110020'
    );
    assert.equal(interState.isInterState, true);
    assert.equal(interState.supplierStateCode, '06'); // Haryana
    assert.equal(interState.recipientStateCode, '07'); // Delhi
    assert.equal(interState.igstPct, 18);
    assert.equal(interState.igstAmount, 72000); // 18% of 4,00,000
    assert.equal(interState.cgstAmount, 0);
    assert.equal(interState.sgstAmount, 0);
    assert.equal(interState.totalInvoiceAmount, 472000);

    // Case B: Intra-State transit (Delhi -> Delhi)
    const intraState = calculateGstTax(
      100000,
      steelHsn,
      'Connaught Place, New Delhi - 110001',
      'Okhla Phase 3, New Delhi - 110020'
    );
    assert.equal(intraState.isInterState, false);
    assert.equal(intraState.cgstPct, 9);
    assert.equal(intraState.sgstPct, 9);
    assert.equal(intraState.cgstAmount, 9000);
    assert.equal(intraState.sgstAmount, 9000);
    assert.equal(intraState.igstAmount, 0);
    assert.equal(intraState.totalInvoiceAmount, 118000);
  });

  await t.test('3. Generates complete Form GST EWB-01 for cargo > ₹50,000 threshold', () => {
    // 10 tonnes steel @ ₹40,000/t = ₹4,00,000 (well over ₹50k threshold)
    const ewb = generateEWayBill({
      bookingId: 'BK-STEEL-4482',
      materialType: 'steel',
      materialName: '16mm TMT Structural Rebar',
      quantityTonnes: 10,
      taxableValue: 400000,
      supplierName: 'Apex Demolition Works',
      supplierAddress: 'Plot 12, Udyog Vihar, Gurgaon, Haryana - 122016',
      recipientName: 'Delhi Re-Rolling Mills',
      recipientAddress: 'GT Karnal Road Industrial Area, Delhi - 110033',
      vehicleNumber: 'DL 01 GL 4482',
      transporterName: 'MCD Empaneled Carrier',
      approxDistanceKm: 45,
    });

    assert.equal(ewb.isEwbMandatory, true, 'Cargo over ₹50,000 MUST require E-Way Bill');
    assert.equal(ewb.documentType, 'Tax Invoice');
    assert.equal(ewb.partA.hsnCode, '7204');
    assert.equal(ewb.partB.vehicleNumber, 'DL 01 GL 4482');
    assert.ok(ewb.ewbNumber.length === 12, 'EWB number must be 12 digits');
    assert.ok(ewb.qrPayload.includes('DL 01 GL 4482'), 'QR payload must include vehicle registration');
    assert.ok(ewb.qrPayload.includes('7204'), 'QR payload must include HSN code');
  });

  await t.test('4. Driver token endpoint /api/driver/:token/eway-bill returns verified E-Way Bill', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'eway-bill-test-'));
    const server = createBackend({ dataDir: dir });
    await new Promise((resolve) => server.listen(0, resolve));
    const port = server.address().port;
    const baseUrl = `http://localhost:${port}`;

    try {
      // 1. Fetch trip and confirm ewayBill is present
      const tripRes = await fetch(`${baseUrl}/api/driver/ot-01-ct-a482`);
      assert.equal(tripRes.status, 200);
      const tripData = await tripRes.json();
      assert.ok(tripData.trip.ewayBill, 'Trip must include ewayBill');
      assert.ok(tripData.trip.ewayBill.ewbNumber);

      // 2. Fetch standalone /api/driver/:token/eway-bill
      const ewbRes = await fetch(`${baseUrl}/api/driver/ot-01-ct-a482/eway-bill`);
      assert.equal(ewbRes.status, 200);
      const ewbData = await ewbRes.json();
      assert.ok(ewbData.ewb, 'Must return ewb record');
      assert.equal(ewbData.ewb.partB.vehicleNumber, 'DL 01 GL 4482');
      assert.ok(ewbData.ewb.partA.hsnCode);
      assert.ok(ewbData.ewb.qrPayload);
    } finally {
      await new Promise((resolve) => server.close(resolve));
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

