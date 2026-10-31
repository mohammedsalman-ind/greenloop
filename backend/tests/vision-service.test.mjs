// vision-service.test.mjs – unit test for visionService
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeMaterialPhotos } from '../../src/services/visionService.mjs';

// Mock fetch to return a canned Gemini response
const originalFetch = global.fetch;

test('analyzeMaterialPhotos returns parsed JSON when Gemini succeeds', async (t) => {
  // Setup mock fetch
  global.fetch = async (url, opts) => {
    const mockResponse = {
      candidates: [{ content: { parts: [{ text: JSON.stringify({
        detectedType: 'Structural Steel',
        detectedSection: 'I-Beam',
        condition: 'Good',
        ocrDetectedText: ['IS 2062'],
        confidenceScore: 0.93,
        visualObservations: ['Clean flanges']
      }) } }] }];
    return {
      ok: true,
      json: async () => mockResponse,
    };
  };

  const result = await analyzeMaterialPhotos('I-Beam', [{ ref: 'data:image/png;base64,AAA' }]);
  assert.ok(result);
  assert.equal(result.detectedType, 'Structural Steel');
  assert.equal(result.detectedSection, 'I-Beam');
  assert.equal(result.condition, 'Good');
  assert.deepEqual(result.ocrDetectedText, ['IS 2062']);
  assert.equal(result.confidenceScore, 0.93);
  assert.deepEqual(result.visualObservations, ['Clean flanges']);

  // Restore
  global.fetch = originalFetch;
});

