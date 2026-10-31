// passportService.mjs – Handles creation and updating of material passports with AI, OCR, and provider data.
// ---------------------------------------------------------------
// Exported function: createOrUpdatePassport({ passportId?, payload })
//   payload may contain:
//     - material: string (optional, for AI vision prompt)
//     - photos: Array<{ref: string}>          // data‑uri images for vision analysis
//     - documents: Array<{ref: string}>      // data‑uri images for OCR extraction
//     - providerFields: Record<string, any>   // fields supplied by the provider UI
// ---------------------------------------------------------------

import { db } from "../utils/db.mjs"; // assumes a sqlite wrapper exposing a run/exec interface
import * as visionService from "./visionService.mjs";
import * as ocrService from "./ocrService.mjs";

/**
 * Normalise a field into the PassportFieldSource shape.
 */
function buildFieldSource(value, source, confidence = null) {
  return {
    value,
    source,
    ...(confidence !== null ? { confidence } : {}),
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Merge incoming fields with existing passport fields while preserving provenance.
 * Returns an object { mergedFields, conflicts }.
 */
function mergeFields(existingMap = {}, incomingMap) {
  const merged = { ...existingMap };
  const conflicts = [];
  for (const [key, incoming] of Object.entries(incomingMap)) {
    const existing = existingMap[key];
    if (existing && existing.source === "verified" && existing.value !== incoming.value) {
      conflicts.push({ field: key, existing: existing.value, incoming: incoming.value });
      // keep the verified value unchanged
      continue;
    }
    merged[key] = incoming;
  }
  return { merged, conflicts };
}

/**
 * Core routine – creates a new passport or updates an existing one.
 * Returns { passport, conflicts }.
 */
export async function createOrUpdatePassport({ passportId = null, payload }) {
  // 1️⃣ Load existing passport (if updating)
  let existingPassport = null;
  if (passportId) {
    const rows = await db.all(`SELECT * FROM material_passport WHERE id = ?`, passportId);
    existingPassport = rows[0] || null;
    if (!existingPassport) {
      // treat missing as creation request
      passportId = null;
    }
  }

  // 2️⃣ Run AI vision analysis (if photos provided)
  let visionResult = null;
  if (payload.photos && payload.photos.length) {
    visionResult = await visionService.analyzeMaterialPhotos(payload.material, payload.photos);
  }

  // 3️⃣ Run OCR on document images (if any)
  let ocrResult = {};
  if (payload.documents && payload.documents.length) {
    for (const doc of payload.documents) {
      const text = await ocrService.ocrImage(doc.ref);
      // simple keyword extraction – split on whitespace & dedupe
      const words = text ? text.split(/\s+/).filter(Boolean) : [];
      for (const w of words) {
        ocrResult[w] = buildFieldSource(w, "ai", 0.7);
      }
    }
  }

  // 4️⃣ Build AI‑generated fields from visionResult (if any)
  const aiFields = {};
  if (visionResult) {
    if (visionResult.detectedType) {
      aiFields["materialType"] = buildFieldSource(visionResult.detectedType, "ai", visionResult.confidenceScore);
    }
    if (visionResult.condition) {
      aiFields["condition"] = buildFieldSource(visionResult.condition, "ai", visionResult.confidenceScore);
    }
    if (visionResult.ocrDetectedText) {
      // treat each line as a possible spec keyword
      visionResult.ocrDetectedText.forEach((txt) => {
        aiFields[txt] = buildFieldSource(txt, "ai", visionResult.confidenceScore);
      });
    }
  }

  // 5️⃣ Provider‑supplied fields (explicitly trusted)
  const providerFields = {};
  if (payload.providerFields) {
    for (const [k, v] of Object.entries(payload.providerFields)) {
      providerFields[k] = buildFieldSource(v, "provider", 1.0);
    }
  }

  // 6️⃣ Merge all sources – order: existing → provider → AI → OCR (provider wins over AI/OCR)
  const existingMap = existingPassport?.passportFields ? JSON.parse(existingPassport.passportFields) : {};
  const { merged: afterProvider, conflicts: conflictProvider } = mergeFields(existingMap, providerFields);
  const { merged: afterAI, conflicts: conflictAI } = mergeFields(afterProvider, aiFields);
  const { merged: finalMap, conflicts: conflictOCR } = mergeFields(afterAI, ocrResult);
  const allConflicts = [...conflictProvider, ...conflictAI, ...conflictOCR];

  // 7️⃣ Prepare DB transaction – upsert passport and fields, insert history entry
  const now = new Date().toISOString();
  const passportData = {
    id: passportId || crypto.randomUUID(),
    material: payload.material || (visionResult?.detectedType ?? null),
    status: "passport-ready",
    passportFields: JSON.stringify(finalMap),
    updatedAt: now,
  };

  await db.run("BEGIN TRANSACTION");
  try {
    // Upsert material_passport (simple replace‑or‑insert)
    await db.run(
      `INSERT INTO material_passport (id, projectId, type, quantityT, quantityRangeT, condition, grade, surveyedAt, status, confidence, surveyNotes, evidence, passportFields, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         type = excluded.type,
         condition = excluded.condition,
         grade = excluded.grade,
         status = excluded.status,
         passportFields = excluded.passportFields,
         updatedAt = excluded.updatedAt`,
      passportData.id,
      passportData.projectId || null,
      passportData.material,
      0,
      "[0,0]",
      passportData.condition || null,
      null,
      now,
      passportData.status,
      0,
      null,
      null,
      passportData.passportFields,
      now
    );

    // Insert a history record for this change
    const changedFields = Object.keys(providerFields).concat(Object.keys(aiFields), Object.keys(ocrResult));
    await db.run(
      `INSERT INTO passport_history (passport_id, changed_fields, snapshot, created_at)
       VALUES (?, ?, ?, ?)`,
      passportData.id,
      JSON.stringify(changedFields),
      passportData.passportFields,
      now
    );

    await db.run("COMMIT");
  } catch (e) {
    await db.run("ROLLBACK");
    console.error("Passport transaction failed", e);
    throw e;
  }

  // Return the new/updated passport object (minimal representation)
  const passport = {
    id: passportData.id,
    material: passportData.material,
    status: passportData.status,
    passportFields: finalMap,
    updatedAt: now,
  };
  return { passport, conflicts: allConflicts };
}

