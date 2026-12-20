import { parseImageDataUri } from "../utils/imageData.mjs";

/**
 * Analyze photos with Gemini Vision (using Gemini 2.5 Flash).
 * Validates whether the photograph is a real, relevant construction/industrial material photo,
 * checks for category mismatches against the user's declared item,
 * identifies visible properties, and provides AI suggestions for material MCQ questions.
 */
export async function analyzeMaterialPhotos(material, photos = []) {
  const apiKey =
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    process.env.API_KEY;
  if (!apiKey || !Array.isArray(photos)) return null;

  const images = photos
    .slice(0, 3)
    .map((photo) => parseImageDataUri(photo?.ref))
    .filter(Boolean);
  if (images.length === 0) return null;

  const declaredMaterial = String(material || "Unknown").slice(0, 500);

  const prompt = `You are a senior computer vision and material inspection engineer for GreenLoop, a circular construction and industrial salvage procurement platform in India.
The user has declared this material listing as: "${declaredMaterial}".

Analyze the uploaded photograph(s) thoroughly and strictly:
1. "isRealMaterialPhoto": Check if this image actually depicts real circular construction, structural, demolition, architectural, salvage or industrial equipment materials (e.g., steel beams/rebar, timber planks/logs, façade glass panels, plastic water storage tanks / HDPE drums, MEP chillers/generators/pumps/cables, bricks, concrete aggregate, etc.).
   Set to FALSE if the image is an irrelevant, non-construction photo (e.g. personal selfie, dog/cat, food, private car, random room interior without salvage materials, abstract artwork, meme, or blank/corrupted image).
2. "detectedCategory": Standardized category among: "steel", "timber", "glass", "mep", "concrete", "brick", "plastics", "solar", "other", or "invalid".
3. "detectedType": Detailed human-readable identification of what is physically visible (e.g. "Reclaimed Plastic Water Storage Tank", "Structural Steel Universal Columns", "Reclaimed Teak Wood Planks", "Double Glazed DGU Glass Unit", "Water-Cooled Screw Chiller", "Red Clay Bricks").
4. "detectedSection": Visible profile, cut, cross-section, volume or model (e.g. "1,000L Rotomolded HDPE Tank", "500L Water Storage Tank", "ISMB 300 I-Beam", "Sawn Square Timber 150x150mm", "Toughened 12mm Glass", "3-Phase Electric Motor").
5. "condition": Visible physical surface condition (e.g. "Good (clean, reusable)", "Sound Structure / Intact", "Light Surface Rust", "Minor Chipping", "Weathered / Surface Staining", "Severe Damage / Scrap").
6. "isCategoryMismatch": Set to TRUE if:
   - The photo is NOT a real material photo (isRealMaterialPhoto is false), OR
   - The material depicted clearly does NOT match the declared "${declaredMaterial}" (e.g., user selected "Timber" but photo shows steel beams; user selected "Glass" but photo shows timber planks; etc.).
7. "mismatchWarning": If isCategoryMismatch is true, provide a clear, polite explanation to the user explaining why their photo is mismatched and what is actually seen. If matched, set to null.
8. "confidenceScore": Float between 0.0 and 1.0 indicating visual confidence.
9. "visualObservations": Array of 2-5 directly observable visual facts.
10. "suggestedAnswers": A dictionary mapping specification parameters to AI suggestions from the photo, e.g.:
    {
      "Section / Profile": "...",
      "Condition": "...",
      "Grade / Quality": "...",
      "Material Subtype": "..."
    }

Respond ONLY with valid JSON conforming to this schema:
{
  "isRealMaterialPhoto": true,
  "detectedCategory": "steel",
  "detectedType": "Mild Steel I-Beams",
  "detectedSection": "ISMB 250",
  "condition": "Good (clean, reusable)",
  "confidenceScore": 0.92,
  "isCategoryMismatch": false,
  "mismatchWarning": null,
  "visualObservations": ["Clean flanges with minor primer wear", "Straight section without twisting"],
  "unverifiableParameters": ["Exact steel yield strength", "Internal metallurgical inclusions"],
  "suggestedAnswers": {
    "Section / Profile": "I-Beam / Universal Beam",
    "Condition": "Good (clean, reusable)"
  }
}`;

  const parts = [
    ...images.map(({ mimeType, data }) => ({ inlineData: { mimeType, data } })),
    { text: prompt },
  ];

  const modelsToTry = [
    "gemini-flash-lite-latest",
    "gemini-2.5-flash",
    "gemini-2.0-flash",
    "gemini-1.5-flash",
  ];

  for (const modelName of modelsToTry) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`;
      const resp = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.1,
          },
        }),
        // Vision can take several seconds for phone photos. Five seconds caused
        // valid requests to be discarded before Gemini returned a result.
        signal: AbortSignal.timeout(15000),
      });

      if (!resp.ok) {
        console.warn(`Gemini vision request with model ${modelName} returned status ${resp.status}`);
        if ([401, 403, 429].includes(resp.status)) break;
        continue;
      }

      const json = await resp.json();
      const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) continue;

      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) continue;

      const isRealMaterialPhoto = parsed.isRealMaterialPhoto !== false;
      const detectedCategory = typeof parsed.detectedCategory === "string" ? parsed.detectedCategory.trim().toLowerCase() : "other";
      const detectedType = typeof parsed.detectedType === "string" ? parsed.detectedType.trim().slice(0, 250) : "";
      const detectedSection = typeof parsed.detectedSection === "string" && parsed.detectedSection.toLowerCase() !== "null"
        ? parsed.detectedSection.trim().slice(0, 250)
        : "";
      const condition = typeof parsed.condition === "string" && parsed.condition.toLowerCase() !== "null"
        ? parsed.condition.trim().slice(0, 250)
        : "";
      const confidenceScore = typeof parsed.confidenceScore === "number" && Number.isFinite(parsed.confidenceScore)
        ? Math.min(1, Math.max(0, parsed.confidenceScore))
        : 0.85;

      const isCategoryMismatch = Boolean(parsed.isCategoryMismatch) || !isRealMaterialPhoto;
      let mismatchWarning = typeof parsed.mismatchWarning === "string" ? parsed.mismatchWarning.slice(0, 500) : null;
      if (!isRealMaterialPhoto && !mismatchWarning) {
        mismatchWarning = `The uploaded image does not appear to show circular construction materials. Please upload a clear photo of your ${declaredMaterial}.`;
      } else if (isCategoryMismatch && !mismatchWarning) {
        mismatchWarning = `Photo mismatch detected: You declared "${declaredMaterial}", but this photo appears to show ${detectedType || detectedCategory}.`;
      }

      return {
        isRealMaterialPhoto,
        detectedCategory,
        detectedType: detectedType || declaredMaterial,
        ...(detectedSection ? { detectedSection } : {}),
        ...(condition ? { condition } : {}),
        confidenceScore,
        isCategoryMismatch,
        mismatchWarning,
        visualObservations: Array.isArray(parsed.visualObservations)
          ? parsed.visualObservations
            .filter((item) => typeof item === "string")
            .slice(0, 8)
            .map((item) => item.trim().slice(0, 500))
          : [],
        unverifiableParameters: Array.isArray(parsed.unverifiableParameters)
          ? parsed.unverifiableParameters
            .filter((item) => typeof item === "string")
            .slice(0, 8)
            .map((item) => item.trim().slice(0, 500))
          : [],
        suggestedAnswers: (parsed.suggestedAnswers && typeof parsed.suggestedAnswers === "object")
          ? parsed.suggestedAnswers
          : {},
        source: "gemini-2.5-flash-vision",
        providerConfirmed: false,
      };
    } catch (err) {
      console.warn(`Vision attempt with ${modelName} failed:`, err?.message || err);
      if (err?.message === "fetch failed" || err?.name === "AbortError") break;
    }
  }

  return null;
}
