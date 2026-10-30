import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ASSET_REUSE_TIERS,
  classifyAssetReuseCategory,
  calculateDirectReuseEconomicValue,
} from '../../shared/domain/reuseTiers.ts';

test('Direct Reuse vs Downcycling (GreenLoop Superpower - Milestone 17)', async (t) => {
  await t.test('1. Classifies high-value architectural & structural assets as Category A (Direct Reuse)', () => {
    // 1. Structural I-Beams & Columns
    const steelBeam = classifyAssetReuseCategory({
      name: 'ISMB 400 Heavy Steel I-Beams',
      materialType: 'steel',
      dimensions: '12m straight lengths',
      condition: 'good',
    });
    assert.equal(steelBeam.tier, 'category_a_direct_reuse');
    assert.equal(steelBeam.code, 'A');
    assert.equal(steelBeam.badgeLabel, 'Category A: Direct Reuse');
    assert.equal(steelBeam.slogan, 'Ready for immediate reinstallation. Zero reprocessing required.');
    assert.equal(steelBeam.valueRatioMin, 0.60);
    assert.equal(steelBeam.valueRatioMax, 0.75);

    // 2. Commercial Solar Panels
    const solarPanels = classifyAssetReuseCategory({
      name: '540W Mono PERC Commercial Solar Panels',
      materialType: 'solar',
      dimensions: '2278 x 1134 mm',
      condition: 'good',
    });
    assert.equal(solarPanels.tier, 'category_a_direct_reuse');
    assert.equal(solarPanels.slogan, 'Ready for immediate reinstallation. Zero reprocessing required.');

    // 3. Architectural Glass Facades
    const glassFacade = classifyAssetReuseCategory({
      name: 'Toughened Double-Glazed Glass Facade Units',
      materialType: 'glass',
      dimensions: '2.4m x 1.2m panels',
      condition: 'good',
    });
    assert.equal(glassFacade.tier, 'category_a_direct_reuse');
    assert.equal(glassFacade.slogan, 'Ready for immediate reinstallation. Zero reprocessing required.');

    // 4. Teak Wood Doors & Heritage Timber
    const teakDoors = classifyAssetReuseCategory({
      name: 'Reclaimed CP Teak Wood Doors with Frames',
      materialType: 'timber',
      dimensions: '8ft x 4ft',
      condition: 'good',
    });
    assert.equal(teakDoors.tier, 'category_a_direct_reuse');
    assert.equal(teakDoors.slogan, 'Ready for immediate reinstallation. Zero reprocessing required.');

    // 5. Intact Red Bricks
    const intactBricks = classifyAssetReuseCategory({
      name: 'Handmade Intact Heritage Red Bricks',
      materialType: 'brick',
      dimensions: '9 x 4.25 x 2.75 inches',
      condition: 'good',
    });
    assert.equal(intactBricks.tier, 'category_a_direct_reuse');
    assert.equal(intactBricks.slogan, 'Ready for immediate reinstallation. Zero reprocessing required.');

    // 6. Copper Busbars
    const copper = classifyAssetReuseCategory({
      name: 'Industrial Heavy Copper Busbars',
      materialType: 'copper',
      condition: 'good',
    });
    assert.equal(copper.tier, 'category_a_direct_reuse');
  });

  await t.test('2. Classifies aggregate rubble & furnace scrap as Category B (Recycled Aggregate & Downcycling)', () => {
    // 1. Crushed concrete sub-base for roads
    const crushedConcrete = classifyAssetReuseCategory({
      name: 'Crushed Concrete 20mm Road Sub-Base Aggregate',
      materialType: 'concrete',
      dimensions: '20mm aggregate',
      condition: 'fair',
    });
    assert.equal(crushedConcrete.tier, 'category_b_recycled_aggregate');
    assert.equal(crushedConcrete.code, 'B');
    assert.equal(crushedConcrete.badgeLabel, 'Category B: Aggregate & Scrap');
    assert.equal(crushedConcrete.slogan, 'Bulk Raw Material & Aggregate. Processed for road sub-base, paver mix & furnace melt.');
    assert.equal(crushedConcrete.valueRatioMin, 0.10);
    assert.equal(crushedConcrete.valueRatioMax, 0.35);

    // 2. Bent scrap rebar for furnace melting
    const bentRebar = classifyAssetReuseCategory({
      name: 'Bent Scrap TMT Rebar Bundles for Melting',
      materialType: 'steel',
      specificationBadges: ['Condition: Bent Scrap'],
      condition: 'poor',
    });
    assert.equal(bentRebar.tier, 'category_b_recycled_aggregate');
    assert.equal(bentRebar.slogan, 'Bulk Raw Material & Aggregate. Processed for road sub-base, paver mix & furnace melt.');

    // 3. Demolition Rubble & Masonry Waste
    const rubble = classifyAssetReuseCategory({
      name: 'Mixed Masonry Rubble & Debris',
      materialType: 'brick',
      condition: 'poor',
    });
    assert.equal(rubble.tier, 'category_b_recycled_aggregate');

    // 4. Broken Glass Cullet
    const glassCullet = classifyAssetReuseCategory({
      name: 'Crushed Glass Cullet for Aggregate Fill',
      materialType: 'glass',
      condition: 'poor',
    });
    assert.equal(glassCullet.tier, 'category_b_recycled_aggregate');
  });

  await t.test('3. Accurately calculates economic value retention and carbon savings over TraceWaste360 downcycling', () => {
    // Steel I-Beam direct reuse (20 tonnes)
    // Virgin market price: ₹65,000/t
    // TraceWaste360 downcycling crushes it or sells as furnace scrap: ₹31,000/t
    // GreenLoop Direct Reuse sells at ~70% virgin price: ₹45,000/t
    const steelCalc = calculateDirectReuseEconomicValue({
      materialType: 'steel',
      quantityT: 20,
      actualRatePerT: 45000,
      virginRatePerT: 65000,
      materialName: 'Structural Steel I-Beams ISMB 400',
    });

    assert.equal(steelCalc.tier, 'category_a_direct_reuse');
    assert.equal(steelCalc.directReuseTotalRupees, 900000); // 20 * 45,000
    assert.equal(steelCalc.downcyclingScrapTotalRupees, 620000); // 20 * 31,000 scrap benchmark
    assert.equal(steelCalc.valueRetainedAboveDowncyclingRupees, 280000); // +₹2,80,000 retained
    assert.equal(steelCalc.carbonAvoidanceRatioPct, 100); // 100% embodied carbon preserved

    // Recycled Concrete Aggregate (100 tonnes)
    // Downcycling aggregate rate: ₹450/t
    const concreteCalc = calculateDirectReuseEconomicValue({
      materialType: 'concrete',
      quantityT: 100,
      actualRatePerT: 450,
      virginRatePerT: 900,
      materialName: 'Crushed Concrete Aggregate GSB',
    });

    assert.equal(concreteCalc.tier, 'category_b_recycled_aggregate');
    assert.equal(concreteCalc.directReuseTotalRupees, 45000); // 100 * 450
    assert.equal(concreteCalc.carbonAvoidanceRatioPct, 25); // Aggregate downcycled retains baseline 25% diversion credit
  });

  await t.test('4. Tier metadata constants strictly match specification slogans and boundaries', () => {
    assert.equal(
      ASSET_REUSE_TIERS.category_a_direct_reuse.slogan,
      'Ready for immediate reinstallation. Zero reprocessing required.'
    );
    assert.equal(
      ASSET_REUSE_TIERS.category_b_recycled_aggregate.slogan,
      'Bulk Raw Material & Aggregate. Processed for road sub-base, paver mix & furnace melt.'
    );
    assert.equal(ASSET_REUSE_TIERS.category_a_direct_reuse.valueRatioMin, 0.60);
    assert.equal(ASSET_REUSE_TIERS.category_a_direct_reuse.valueRatioMax, 0.75);
  });
});
