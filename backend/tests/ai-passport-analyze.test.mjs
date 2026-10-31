// ai-passport-analyze.test.mjs – integration test for the new passport analysis endpoint
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBackend } from './databaseHarness.mjs';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Mock fetch globally for Gemini Vision calls
const originalFetch = global.fetch;

test('POST /api/ai/passport-analyze returns vision, ocr, and dynamic questions', async (t) => {
  // Setup mock Gemini Vision response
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
    return { ok: true, json: async () => mockResponse };
  };

  const dir = mkdtempSync(join(tmpdir(), 'passport-analyze-test-'));
  const server = createBackend({ dataDir: dir });
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  const baseUrl = `http://localhost:${port}`;

  const tinyPngBase64 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAA' +
    'AAC0lEQVR42mP8/5+hHgAHggJ/Pv+H7QAAAABJRU5ErkJggg==';

  const payload = {
    materialCategory: 'Steel',
    materialName: 'I-Beam',
    notes: 'test',
    photos: [{ ref: tinyPngBase64 }],
    documents: []
  };

  const res = await fetch(`${baseUrl}/api/ai/passport-analyze`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  assert.equal(res.status, 200);
  const json = await res.json();
  // vision result should contain the mocked fields
  assert.equal(json.vision.detectedType, 'Structural Steel');
  assert.equal(json.vision.detectedSection, 'I-Beam');
  // OCR should return an array (may be empty because image is blank)
  assert.ok(Array.isArray(json.ocr.textLines));
  // Dynamic questions should be an array of length 2
  assert.ok(Array.isArray(json.questions));
  assert.equal(json.questions.length, 2);

  // Cleanup
  await new Promise((resolve) => server.close(resolve));
  try { rmSync(dir, { recursive: true, force: true }); } catch {}

  // Restore fetch
  global.fetch = originalFetch;
});

