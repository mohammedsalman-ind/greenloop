import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  getEconomicViabilityRule,
  estimateFreightCostPerT,
  evaluateEconomicViability,
  getRecommendedSearchRadiusKm,
} from '../../shared/domain/economicRadius.ts';
import { evaluateMatch } from '../../shared/domain/capacity.ts';

test('The Economic Viability Radius (Weight-to-Value Ratio)', async (t) => {
  await t.test('1. Resolves accurate real-world Indian physical cutoff rules per material class', () => {
    // Concrete / Rubble / Aggregate: Hyper-local bulk (20-25 km)
    const concreteRule = getEconomicViabilityRule('concrete');
    assert.equal(concreteRule.category, 'hyper_local');
    assert.equal(concreteRule.recommendedCutoffKm, 25);
    assert.equal(concreteRule.maxViableDistanceKm, 35);
    assert.equal(concreteRule.freightSensitivity, 'critical');
    assert.ok(concreteRule.dieselCapExplanation.includes('diesel'), 'Must cite diesel fuel costs');

    const rubbleRule = getEconomicViabilityRule('c&d rubble');
    assert.equal(rubbleRule.category, 'hyper_local');
    assert.equal(rubbleRule.recommendedCutoffKm, 25);

    // Steel / Rebar / Structural Beams: Regional bulk (150-200 km)
    const steelRule = getEconomicViabilityRule('tmt rebar 16mm');
    assert.equal(steelRule.category, 'regional');
    assert.equal(steelRule.recommendedCutoffKm, 150);
    assert.equal(steelRule.maxViableDistanceKm, 250);
    assert.equal(steelRule.freightSensitivity, 'low');

    // Solar Panels & Inverters: Nationwide (1500+ km)
    const solarRule = getEconomicViabilityRule('commercial solar modules 540w');
    assert.equal(solarRule.category, 'nationwide');
    assert.equal(solarRule.recommendedCutoffKm, 1500);
    assert.equal(solarRule.maxViableDistanceKm, 3000);
    assert.equal(solarRule.freightSensitivity, 'negligible');
  });

  await t.test('2. Freight cost per tonne calculation reflects Indian commercial fleet economics', () => {
    // 0 km: ₹0
    assert.equal(estimateFreightCostPerT(0), 0);

    // 25 km: ₹200 base + 25 * 6 = ₹350/t
    const freight25km = estimateFreightCostPerT(25);
    assert.equal(freight25km, 350);

    // 60 km (e.g. Gurgaon to Ghaziabad): ₹200 base + 60 * 6 = ₹560/t
    const freight60km = estimateFreightCostPerT(60);
    assert.equal(freight60km, 560);

    // 150 km: ₹200 base + 150 * 6 = ₹1,100/t
    const freight150km = estimateFreightCostPerT(150);
    assert.equal(freight150km, 1100);
  });

  await t.test('3. Crushed Concrete at 60 km triggers negative ROI warning (diesel exceeds material value)', () => {
    // Concrete value is ~₹350/t. At 60 km, diesel freight is ₹560/t (160% of value)
    const eval60km = evaluateEconomicViability(60, 'concrete', 350);

    assert.equal(eval60km.status, 'unviable');
    assert.equal(eval60km.isViable, false);
    assert.equal(eval60km.isNegativeRoi, true);
    assert.ok(eval60km.freightValueRatioPct > 100, 'Freight must exceed 100% of material price');
    assert.equal(eval60km.freightValueRatioPct, 160);
    assert.ok(eval60km.warning?.includes('Beyond Economic Viability Radius'));
    assert.ok(eval60km.warning?.toLowerCase().includes('virgin river sand'));
    assert.equal(eval60km.badge.color, 'red');

    // Concrete at 18 km: Well within 25 km cutoff -> Viable
    const eval18km = evaluateEconomicViability(18, 'concrete', 350);
    assert.equal(eval18km.status, 'viable');
    assert.equal(eval18km.isViable, true);
    assert.equal(eval18km.isNegativeRoi, false);
    assert.equal(eval18km.badge.color, 'emerald');
  });

  await t.test('4. Steel Rebar at 100 km is viable with negligible freight ratio', () => {
    // Steel value is ₹42,000/t. At 100 km, freight is ₹800/t (< 2% of value)
    const evalSteel = evaluateEconomicViability(100, 'steel', 42000);

    assert.equal(evalSteel.status, 'viable');
    assert.equal(evalSteel.isViable, true);
    assert.equal(evalSteel.isNegativeRoi, false);
    assert.ok(evalSteel.freightValueRatioPct < 5, 'Freight ratio must be under 5%');
    assert.equal(evalSteel.badge.color, 'emerald');
    assert.ok(evalSteel.badge.label.includes('Economically Viable'));
  });

  await t.test('5. Solar Modules at 800 km ship nationwide with All-India clearance', () => {
    // Solar value is ~₹3,00,000/t. Moving across states is 100% viable
    const evalSolar = evaluateEconomicViability(800, 'solar', 300000);

    assert.equal(evalSolar.status, 'viable');
    assert.equal(evalSolar.isViable, true);
    assert.equal(evalSolar.badge.color, 'blue');
    assert.ok(evalSolar.badge.label.includes('All-India Viable'));
  });

  await t.test('6. Matching engine evaluateMatch enforces dynamic cutoff when enforceEconomicRadius is set', () => {
    const dataset = {
      receivers: [
        {
          id: 'rec-delhi',
          name: 'Delhi C&D Recycling Center',
          location: 'Okhla, New Delhi',
          dailyIntakeT: 200,
          currentStockT: 20,
          acceptedTypes: ['concrete', 'steel'],
          distanceKm: 20,
          distanceKnown: true,
          geo: { lat: 28.5355, lng: 77.2638 }, // Okhla, Delhi
        },
      ],
      materials: [
        {
          id: 'mat-concrete-local',
          projectId: 'proj-1',
          type: 'concrete',
          quantityT: 50,
          condition: 'good',
          grade: 'A',
          status: 'active',
          pricePerT: 350,
          geo: { lat: 28.5600, lng: 77.2900 }, // ~4 km away (Viable)
        },
        {
          id: 'mat-concrete-distant',
          projectId: 'proj-2',
          type: 'concrete',
          quantityT: 50,
          condition: 'good',
          grade: 'A',
          status: 'active',
          pricePerT: 350,
          geo: { lat: 28.4595, lng: 77.0266 }, // Gurgaon (~25-30 km away, unviable for low-cost concrete)
        },
      ],
      bookings: [],
      demands: [],
      slots: [],
      projects: [],
    };

    const receiver = dataset.receivers[0];

    // Local concrete match: Viable
    const matchLocal = evaluateMatch(dataset, {
      material: dataset.materials[0],
      receiver,
      filters: { enforceEconomicRadius: true },
    });
    assert.equal(matchLocal.isEligible, true);
    assert.ok(matchLocal.economicViability);
    assert.equal(matchLocal.economicViability.isViable, true);

    // Over-distance concrete match with enforceEconomicRadius: Rejected for negative logistics ROI
    const distantConcrete = {
      ...dataset.materials[1],
      geo: { lat: 28.9845, lng: 77.7064 }, // Meerut (~65 km away)
    };
    const matchDistant = evaluateMatch(dataset, {
      material: distantConcrete,
      receiver,
      filters: { enforceEconomicRadius: true },
    });
    assert.equal(matchDistant.isEligible, false, 'Distant concrete (>25 km) must be rejected when economic radius is enforced');
    assert.equal(matchDistant.economicViability.status, 'unviable');
    assert.ok(matchDistant.nonMatchReasons.some((r) => r.includes('Economic Viability Radius')));
  });
});
