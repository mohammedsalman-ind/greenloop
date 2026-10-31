// ocrService.mjs – simple wrapper around tesseract.js for OCR on uploaded images
// ---------------------------------------------------------------
// This service expects an image data‑uri (base64) and returns an array of
// recognised text lines together with a confidence score (average of all
// symbols). It uses the official `tesseract.js` npm package which works on
// Node 24. The package is already listed as a devDependency in the repo –
// if it is missing, the CI will fail and the missing dependency will be
// reported in the test run.
// ---------------------------------------------------------------

import { createWorker } from "tesseract.js";

/**
 * Perform OCR on one image (data‑uri). Returns { textLines: string[], confidence: number }.
 */
export async function ocrImage(dataUri) {
  const match = /^data:(image\/[a-z]+);base64,(.+)$/.exec(dataUri);
  if (!match) return { textLines: [], confidence: 0 };
  const buffer = Buffer.from(match[2], "base64");

  const worker = await createWorker({ logger: () => {} });
  await worker.load();
  await worker.loadLanguage("eng");
  await worker.initialize("eng");
  const { data } = await worker.recognize(buffer);
  await worker.terminate();

  const lines = data.text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const confidence = data.confidence || 0;
  return { textLines: lines, confidence };
}

