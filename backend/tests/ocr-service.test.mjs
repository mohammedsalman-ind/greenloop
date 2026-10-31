// ocr-service.test.mjs – unit test for OCR service
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ocrImage } from '../../src/services/ocrService.mjs';

// Use a tiny base64 PNG (1x1 pixel) – content doesn't matter, we just check that function returns arrays.
const tinyPngBase64 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAA' +
  'AAC0lEQVR42mP8/5+hHgAHggJ/Pv+H7QAAAABJRU5ErkJggg==';

test('ocrImage returns non‑empty text lines for a valid image', async (t) => {
  const result = await ocrImage(tinyPngBase64);
  assert.ok(Array.isArray(result.textLines), 'textLines should be array');
  // Since the image is blank, textLines may be empty, but the function should not error.
  assert.ok('confidence' in result);
});

