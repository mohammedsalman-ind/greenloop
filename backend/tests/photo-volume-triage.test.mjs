import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MATERIAL_DENSITIES,
  INDIAN_COMMERCIAL_VEHICLES,
  estimateVolumeAndTonnageFromPhoto,
  recommendTransportForWeight,
} from '../../shared/domain/volumeTriageEngine.ts';

test('AI Photo-to-Tonnage & Vehicle Sizing Triage (Indian Ground Truth)', async (t) => {
  await t.test('1. Validates defensible bulk densities for C&D materials', () => {
    // Concrete rubble loose density: 1.5 - 1.8 t/m3 (not 2.4 t/m3 solid)
    assert.equal(MATERIAL_DENSITIES.concrete.minDensity, 1.50);
    assert.equal(MATERIAL_DENSITIES.concrete.maxDensity, 1.80);

    // Brick bats loose density: 1.35 - 1.65 t/m3
    assert.equal(MATERIAL_DENSITIES.brick.minDensity, 1.35);
    assert.equal(MATERIAL_DENSITIES.brick.maxDensity, 1.65);

    // Structural steel scrap loose density: 0.85 - 1.65 t/m3
    assert.equal(MATERIAL_DENSITIES.steel.minDensity, 0.85);
    assert.equal(MATERIAL_DENSITIES.steel.maxDensity, 1.65);

    // Mixed C&D debris: 1.25 - 1.60 t/m3
    assert.equal(MATERIAL_DENSITIES.mixed.minDensity, 1.25);
    assert.equal(MATERIAL_DENSITIES.mixed.maxDensity, 1.60);
  });

  await t.test('2. Photo volume estimation returns a range and never claims exact weight', () => {
    const concreteTriage = estimateVolumeAndTonnageFromPhoto('concrete');

    // Must be a range
    assert.ok(concreteTriage.volumeM3Min < concreteTriage.volumeM3Max);
    assert.ok(concreteTriage.tonnageMin < concreteTriage.tonnageMax);

    // Standard rubble pile: ~6 to 8 m3 -> ~9 to 14.4 Tonnes
    assert.equal(concreteTriage.volumeM3Min, 6.0);
    assert.equal(concreteTriage.volumeM3Max, 8.0);
    assert.equal(concreteTriage.tonnageMin, 9.0); // 6.0 * 1.50
    assert.equal(concreteTriage.tonnageMax, 14.4); // 8.0 * 1.80
    assert.equal(concreteTriage.recommendedQuantityT, 11.7); // (9.0 + 14.4)/2

    // Crucial ground-truth safety disclaimer must be present
    assert.ok(concreteTriage.disclaimer.includes('Dharam Kanta (weighbridge)'));
    assert.ok(concreteTriage.disclaimer.includes('triage'));
  });

  await t.test('3. Vehicle sizing accurately matches standard Indian commercial fleets', () => {
    // Light load (<= 1.0 Tonne): Tata Ace ("Chhota Hathi")
    const aceSizing = recommendTransportForWeight(0.8);
    assert.ok(aceSizing.primary.includes('Tata Ace'));
    assert.ok(aceSizing.primary.includes('Chhota Hathi'));

    // Medium load (3.5 - 4.5 Tonnes): Tata 407
    const tata407Sizing = recommendTransportForWeight(4.0);
    assert.ok(tata407Sizing.primary.includes('Tata 407'));

    // Medium-heavy load (8 Tonnes): 6-Wheeler Tipper
    const tipperSizing = recommendTransportForWeight(8.0);
    assert.ok(tipperSizing.primary.includes('6-Wheeler Tipper'));

    // Heavy demolition load (12 - 16 Tonnes): 10-Wheeler Heavy Dumper
    const dumperSizing = recommendTransportForWeight(12.0);
    assert.ok(dumperSizing.primary.includes('10-Wheeler Dumper'));
    assert.ok(dumperSizing.alternative.includes('Tata 407') || dumperSizing.alternative.includes('Tipper'));

    // Industrial bulk load (28 Tonnes): 14-Wheeler Multi-Axle Trailer
    const trailerSizing = recommendTransportForWeight(28.0);
    assert.ok(trailerSizing.primary.includes('14-Wheeler'));
  });

  await t.test('4. Custom photo hints scale volume and vehicle recommendations', () => {
    // Large demolition site pile
    const largeTriage = estimateVolumeAndTonnageFromPhoto('concrete', { filename: 'large_foundation_pile.jpg' });
    assert.equal(largeTriage.volumeM3Min, 10.0);
    assert.equal(largeTriage.volumeM3Max, 15.0);
    assert.ok(largeTriage.tonnageMin >= 15.0);
    assert.ok(largeTriage.primaryTransport.includes('Dumper') || largeTriage.primaryTransport.includes('Trailer'));

    // Small corner renovation debris
    const smallTriage = estimateVolumeAndTonnageFromPhoto('mixed', { filename: 'small_renovation_debris.jpg' });
    assert.equal(smallTriage.volumeM3Min, 2.0);
    assert.equal(smallTriage.volumeM3Max, 3.5);
    assert.ok(smallTriage.tonnageMax <= 6.0);
    assert.ok(smallTriage.primaryTransport.includes('Tata 407') || smallTriage.primaryTransport.includes('Tata Ace'));
  });
});

