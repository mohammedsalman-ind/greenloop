// visionService.mjs – Gemini Vision wrapper for material photo analysis
// ---------------------------------------------------------------
// This module provides a single function `analyzeMaterialPhotos`
// that calls the Gemini 1.5 Flash Vision model (if an API key is
// configured) and returns a structured result. It is deliberately
// lightweight – any heavy preprocessing (e.g., OpenCV rotation or
// denoising) can be added later without affecting the public API.
// ---------------------------------------------------------------

import { Buffer } from "node:buffer";

/**
 * Helper to convert a data‑uri image into the {mimeType, data} shape
 * expected by the Gemini API (inlineData).
 */
function dataUriToInline(imageDataUri) {
  const match = /^data:(image\/[a-z]+);base64,(.+)$/.exec(imageDataUri);
  if (!match) return null;
  return {
    mimeType: match[1],
    data: match[2],
  };
}

/**
 * Analyse a set of photos for a given material description.
 * Returns an object (or null on failure) with the following shape:
 * {
 *   detectedType: string,
 *   detectedSection?: string,
 *   condition?: string,
 *   ocrDetectedText?: string[],
 *   confidenceScore?: number,
 *   visualObservations?: string[],
 * }
 */
export async function analyzeMaterialPhotos(material, photos = []) {
  const apiKey =
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    process.env.API_KEY;
  if (!apiKey) return null;

  // Build Gemini parts – up to 3 photos to keep request size sane
  const inlineParts = [];
  for (const p of photos.slice(0, 3)) {
    if (typeof p.ref === "string" && p.ref.startsWith("data:image/")) {
      const inline = dataUriToInline(p.ref);
      if (inline) inlineParts.push({ inlineData: inline });
    }
  }

  // Prompt – we ask Gemini to give us a structured JSON payload.
  const prompt = `Analyze these circular construction/salvage photos for material: "${
    material || "Unknown"
  }". Identify:
  1) Exact material type (e.g., structural steel, solar PV module, copper busbar, timber door).
  2) Physical condition or surface integrity.
  3) Any legible markings/labels (e.g., IS codes, wattage, grade, dimensions).
  4) Confidence score (0‑1).
  Respond ONLY with valid JSON matching the schema:
  {
    "detectedType": string,
    "detectedSection": string?,
    "condition": string?,
    "ocrDetectedText": string[],
    "confidenceScore": number,
    "visualObservations": string[]
  }`;

  const parts = [...inlineParts, { text: prompt }];

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`;
  try {
    const resp = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.2,
        },
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (!resp.ok) return null;
    const json = await resp.json();
    const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) return null;
    const parsed = JSON.parse(text);
    return parsed;
  } catch (e) {
    console.error("Gemini vision call failed", e);
    return null;
  }
}

