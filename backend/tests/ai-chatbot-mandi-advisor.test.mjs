import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  LIVE_MANDI_SCRAP_INDICES,
  calculateMandiScrapAdvice,
} from '../../shared/domain/mandiScrapIndices.ts';
import {
  parseProviderPrompt,
  generateProviderAssistantResponse,
  detectProviderMaterialType,
  extractTonnes,
  extractLocation,
  isHinglishOrHindi,
} from '../../shared/domain/providerAssistant.ts';
import { calculateSmartPriceAdvice } from '../../shared/domain/smartPriceAdvisor.ts';
import { createBackend } from './databaseHarness.mjs';

test('AI Chatbot & Smart Price Advisor Upgrade (Milestone 18)', async (t) => {
  await t.test('1. Live Steel Mandi Scrap Indices (Mandi Gobindgarh) and dynamic pricing synthesis', () => {
    // 1. Verify primary Mandi Gobindgarh daily rate
    const mandiGobindgarh = LIVE_MANDI_SCRAP_INDICES.mandi_gobindgarh_tmt;
    assert.ok(mandiGobindgarh);
    assert.equal(mandiGobindgarh.spotRateKg, 38.50);
    assert.equal(mandiGobindgarh.spotRatePerT, 38500);
    assert.equal(mandiGobindgarh.virginRatePerT, 58500);

    // 2. Compute dynamic price advice for 10 tonnes of Grade A Straight Rebar
    const advice = calculateMandiScrapAdvice({
      materialType: 'steel',
      quantityT: 10,
      grade: 'A',
      condition: 'good',
    });

    assert.equal(advice.materialType, 'steel');
    assert.equal(advice.quantityT, 10);
    assert.equal(advice.scrapFloorRatePerT, 38500); // ₹38.50/kg
    assert.equal(advice.fairAskingPriceRange.minPricePerT, 42000);
    assert.equal(advice.fairAskingPriceRange.maxPricePerT, 45000);
    assert.equal(advice.buyerSavingsPercentVsVirgin, 28); // 28% savings vs new Tata Tiscon

    // Verify exact required synthesis quote from user prompt
    assert.equal(
      advice.synthesisQuote,
      'Current North India TMT scrap rate: ₹38.50/kg. For 10 tonnes of Grade A Straight Rebar, fair asking price is ₹42,000-₹45,000/t (saves buyer 28% vs new Tata Tiscon).'
    );

    // Verify seller net uplift over scrap melting rate
    assert.ok(advice.contractorUpliftOverScrapRupees > 0);
    assert.equal(advice.contractorUpliftOverScrapRupees, 35000); // 10 * (42,000 - 38,500) = ₹35,000 extra cash
  });

  await t.test('2. SmartPriceAdvisor seamlessly integrates Mandi Gobindgarh spot index for steel', () => {
    const priceResult = calculateSmartPriceAdvice({
      materialType: 'steel',
      quantityT: 10,
      grade: 'A',
      condition: 'good',
    });

    assert.equal(priceResult.isAvailable, true);
    assert.ok(priceResult.mandiScrapAdvice);
    assert.equal(priceResult.recommendedRange.minPricePerT, 42000);
    assert.equal(priceResult.recommendedRange.maxPricePerT, 45000);
    assert.equal(priceResult.recommendedRange.optimalPricePerT, 43500);

    // Citations contain Mandi Gobindgarh benchmark
    const hasMandiCitation = priceResult.sourceCitations.some(
      (c) => c.citation.includes('Mandi Gobindgarh') || c.citation.includes('Current North India TMT scrap rate: ₹38.50/kg')
    );
    assert.ok(hasMandiCitation);
  });

  await t.test('3. Multilingual NLP parser handles Hindi & Hinglish queries and extracts parameters accurately', () => {
    const hinglishQuery = 'Bhai 15 ton concrete aggregate chahiye Okhla ke paas';

    // 1. Detect Hinglish language
    assert.equal(isHinglishOrHindi(hinglishQuery), true);

    // 2. Extract material
    assert.equal(detectProviderMaterialType(hinglishQuery), 'concrete');

    // 3. Extract quantity
    assert.equal(extractTonnes(hinglishQuery), 15);

    // 4. Extract location
    assert.equal(extractLocation(hinglishQuery), 'Okhla');

    // 5. Detect intent
    const parsed = parseProviderPrompt(hinglishQuery);
    assert.equal(parsed.intent, 'find_listings');
    assert.equal(parsed.extracted.materialType, 'concrete');
    assert.equal(parsed.extracted.quantityT, 15);
    assert.equal(parsed.extracted.location, 'Okhla');
  });

  await t.test('4. End-to-end Chatbot queries local dataset and returns interactive listing cards for Hinglish requests', () => {
    const mockDataset = {
      projects: [{ id: 'p1', name: 'Okhla Metro Expansion', location: 'Okhla Industrial Area, Delhi' }],
      materials: [
        {
          id: 'mat-okhla-1',
          name: 'Crushed Concrete Aggregate 20mm',
          type: 'concrete',
          quantityT: 50,
          pricePerT: 450,
          grade: 'A',
          condition: 'good',
          listingStatus: 'published',
          projectId: 'p1',
        },
      ],
      providerListings: [
        {
          materialId: 'mat-okhla-1',
          name: 'Crushed Concrete Aggregate 20mm',
          materialType: 'concrete',
          availableT: 50,
          pricePerT: 450,
          grade: 'A',
          condition: 'good',
          location: 'Okhla Industrial Area, Delhi',
          projectName: 'Okhla Metro Expansion',
          listingStatus: 'published',
        },
      ],
      demands: [],
      bookings: [],
      offers: [],
    };

    const response = generateProviderAssistantResponse(
      'Bhai 15 ton concrete aggregate chahiye Okhla ke paas',
      mockDataset
    );

    assert.equal(response.sender, 'assistant');
    assert.equal(response.intent, 'find_listings');
    assert.ok(response.text.includes('Okhla ke paas'));
    assert.ok(response.card);
    assert.equal(response.card.type, 'matching_listings');
    assert.ok(Array.isArray(response.card.matchingListings));
    assert.equal(response.card.matchingListings.length, 1);
    assert.equal(response.card.matchingListings[0].id, 'mat-okhla-1');
    assert.equal(response.card.matchingListings[0].pricePerT, 450);
  });

  await t.test('5. Live HTTP APIs: /api/ai/mandi-indices, /api/ai/price-advice, and /api/ai/chat', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'greenloop-ai-test-'));
    const server = createBackend({ dataDir: directory });
    await new Promise((resolve) => server.listen(0, resolve));
    const base = `http://127.0.0.1:${server.address().port}/api`;

    try {
      const headers = {
        'Content-Type': 'application/json',
        'x-greenloop-client': 'web',
      };

      // 1. GET /api/ai/mandi-indices
      const indicesRes = await fetch(`${base}/ai/mandi-indices`, { headers });
      assert.equal(indicesRes.status, 200);
      const indicesData = await indicesRes.json();
      assert.ok(indicesData.primaryIndex);
      assert.equal(indicesData.primaryIndex.spotRateKg, 38.50);
      assert.ok(Array.isArray(indicesData.indices));
      assert.ok(indicesData.indices.length >= 4);

      // 2. POST /api/ai/price-advice
      const adviceRes = await fetch(`${base}/ai/price-advice`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          materialType: 'steel',
          quantityT: 10,
          grade: 'A',
          condition: 'good',
        }),
      });
      assert.equal(adviceRes.status, 200);
      const adviceData = await adviceRes.json();
      assert.equal(adviceData.buyerSavingsPercentVsVirgin, 28);
      assert.equal(
        adviceData.synthesisQuote,
        'Current North India TMT scrap rate: ₹38.50/kg. For 10 tonnes of Grade A Straight Rebar, fair asking price is ₹42,000-₹45,000/t (saves buyer 28% vs new Tata Tiscon).'
      );

      // 3. POST /api/ai/chat
      const chatRes = await fetch(`${base}/ai/chat`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          message: 'Bhai 15 ton concrete aggregate chahiye Okhla ke paas',
          dataset: {
            materials: [],
            providerListings: [
              {
                materialId: 'mat-test-1',
                name: 'Recycled Aggregate 20mm',
                materialType: 'concrete',
                availableT: 20,
                pricePerT: 450,
                location: 'Okhla, Delhi',
              },
            ],
          },
        }),
      });
      assert.equal(chatRes.status, 200);
      const chatData = await chatRes.json();
      assert.equal(chatData.sender, 'assistant');
      assert.equal(chatData.intent, 'find_listings');
      assert.ok(chatData.card);
      assert.equal(chatData.card.type, 'matching_listings');
      assert.equal(chatData.card.matchingListings[0].id, 'mat-test-1');
    } finally {
      await new Promise((res) => server.close(res));
      try {
        rmSync(directory, { recursive: true, force: true });
      } catch {}
    }
  });
});
