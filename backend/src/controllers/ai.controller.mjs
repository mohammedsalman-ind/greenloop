import {
  generateDynamicSpecQuestions,
  generateSpecQuestions,
  formatSelectedSpecsBadges,
} from '../../../shared/domain/specQuestionGenerator.ts';
import { LIVE_MANDI_SCRAP_INDICES, calculateMandiScrapAdvice } from '../../../shared/domain/mandiScrapIndices.ts';
import { generateProviderAssistantResponse } from '../../../shared/domain/providerAssistant.ts';
import { analyzeMaterialData, getDynamicMarketPriceRecommendation } from '../../../shared/domain/materialPassportEngine.ts';
import { getMaterialSchema, MATERIAL_TAXONOMY } from '../../../shared/domain/materialTaxonomy.ts';
import { readJsonBody } from '../middleware/validation.middleware.mjs';
import { analyzeMaterialPhotos } from '../services/visionService.mjs';
import { ocrImages, extractStructuredMarkings } from '../services/ocrService.mjs';
import { sendJson } from './response.mjs';

const PASSPORT_ANALYSIS_BODY_LIMIT = 18 * 1024 * 1024;
const MAX_ANALYSIS_IMAGES = 3;

/**
 * Generates dynamic, material-specific MCQ questions using Gemini 2.5 Flash,
 * incorporating photo analysis observations and supporting custom options.
 */
async function generateDynamicMaterialQuestions({ material, category, photoAnalysis, ocrTexts = [] }) {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || process.env.API_KEY;
  const rawCategory = String(category || 'other').toLowerCase();
  const rawMaterial = String(material || category || 'Construction Material').trim();

  const isPlastic =
    rawCategory.includes('plastic') ||
    rawCategory.includes('polymer') ||
    rawMaterial.toLowerCase().includes('tank') ||
    rawMaterial.toLowerCase().includes('plastic') ||
    rawMaterial.toLowerCase().includes('hdpe') ||
    rawMaterial.toLowerCase().includes('pvc') ||
    photoAnalysis?.detectedCategory === 'plastics' ||
    photoAnalysis?.detectedType?.toLowerCase().includes('tank') ||
    photoAnalysis?.detectedType?.toLowerCase().includes('plastic');

  const effectiveCategory = isPlastic ? 'plastics' : rawCategory;
  const effectiveMaterial = isPlastic && !rawMaterial.toLowerCase().includes('tank') && !rawMaterial.toLowerCase().includes('plastic')
    ? 'Plastic Water Storage Tank'
    : rawMaterial;

  const photoContext = photoAnalysis ? {
    detectedType: photoAnalysis.detectedType,
    detectedSection: photoAnalysis.detectedSection,
    condition: photoAnalysis.condition,
    visualObservations: photoAnalysis.visualObservations,
    suggestedAnswers: photoAnalysis.suggestedAnswers,
  } : null;

  if (apiKey) {
    try {
      const prompt = `You are a circular construction material specifications and salvage expert in India.
The user is listing: "${effectiveMaterial}" (Category: "${effectiveCategory}").
${photoContext ? `Visual observations from uploaded photograph: ${JSON.stringify(photoContext)}` : ''}
${ocrTexts.length ? `OCR detected text markings: ${ocrTexts.join(', ')}` : ''}

Generate 3 to 4 critical, material-specific multiple choice questions (MCQ) that a commercial salvage buyer or contractor needs answered before buying this asset.
IMPORTANT RULES:
1. Every question must be tailored specifically to "${effectiveMaterial}". Do NOT ask steel questions for plastics, timber, glass, concrete, or MEP!
2. For each question provide:
   - "id": short unique identifier (e.g. "q_capacity", "q_polymer", "q_layers", "q_condition", "q_contents")
   - "field": standard parameter name (e.g. "tankCapacity", "polymerType", "wallLayers", "physicalCondition", "priorContents")
   - "title": clear question prompt (e.g. "What is the storage tank capacity / volume?", "What polymer material is this tank made from?")
   - "description": brief explanation or measurement guidance
   - "options": 3 to 5 realistic industry options as strings
   - "aiSuggestedOption": the single most probable option based on the photograph observations (or null if uncertain)
   - "aiReason": 1 short sentence explaining why AI suggested this based on visual evidence (or null)
   - "allowCustom": true (user can enter custom free-text answer)

Respond ONLY with valid JSON conforming to this schema:
{
  "questions": [
    {
      "id": "${isPlastic ? 'q_capacity' : 'q_section'}",
      "field": "${isPlastic ? 'tankCapacity' : 'sectionProfile'}",
      "title": "${isPlastic ? 'What is the storage tank capacity / volume?' : 'What section profile is this?'}",
      "description": "${isPlastic ? 'Rated volume capacity in liters' : 'Cross-sectional shape of the structural asset'}",
      "options": ${isPlastic ? '["500 Liters", "1,000 Liters", "1,500 Liters", "2,000 Liters", "5,000 Liters"]' : '["I-Beam / Universal Beam", "H-Beam / Column", "C-Channel", "Angle Iron"]'},
      "aiSuggestedOption": "${isPlastic ? '1,000 Liters' : 'I-Beam / Universal Beam'}",
      "aiReason": "${isPlastic ? 'Standard vertical cylindrical rotomolded storage tank profile' : 'Visible parallel flanges with central vertical web'}",
      "allowCustom": true
    }
  ]
}`;

      const modelsToTry = ['gemini-2.5-flash', 'gemini-flash-lite-latest', 'gemini-3-flash-preview', 'gemini-flash-latest'];
      for (const modelName of modelsToTry) {
        try {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`;
          const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: {
                responseMimeType: 'application/json',
                temperature: 0.15,
              },
            }),
            signal: AbortSignal.timeout(8000),
          });

          if (!response.ok) {
            if ([401, 403, 429].includes(response.status)) break;
            continue;
          }
          const data = await response.json();
          const textContent = data.candidates?.[0]?.content?.parts?.[0]?.text;
          if (!textContent) continue;

          let rawText = textContent.trim();
          if (rawText.startsWith('```json')) {
            rawText = rawText.replace(/^```json\s*/, '').replace(/\s*```$/, '');
          } else if (rawText.startsWith('```')) {
            rawText = rawText.replace(/^```\s*/, '').replace(/\s*```$/, '');
          }
          const jsonMatch = rawText.match(/\{[\s\S]*\}/);
          if (jsonMatch) rawText = jsonMatch[0];

          const parsed = JSON.parse(rawText);
          if (Array.isArray(parsed.questions) && parsed.questions.length >= 2) {
            return parsed.questions.map((q, idx) => ({
              id: q.id || `q_${idx + 1}`,
              field: q.field || `spec_${idx + 1}`,
              title: q.title || `Parameter ${idx + 1}`,
              description: q.description || '',
              options: Array.isArray(q.options) && q.options.length > 0 ? q.options : ['Standard', 'Commercial Grade'],
              aiSuggestedOption: typeof q.aiSuggestedOption === 'string' ? q.aiSuggestedOption : (q.options?.[0] || 'Standard'),
              aiReason: typeof q.aiReason === 'string' ? q.aiReason : 'Identified from photograph visual characteristics',
              allowCustom: true,
            }));
          }
        } catch {
          // A network failure or quota error will not improve by trying another model.
          // try next model
        }
      }
    } catch (err) {
      console.warn('Gemini dynamic question generation failed:', err?.message || err);
    }
  }

  // Deterministic Taxonomy Fallback
  const schema = getMaterialSchema(effectiveCategory);
  return schema.fields.slice(0, 4).map((f, idx) => {
    const suggested = photoAnalysis?.suggestedAnswers?.[f.label] ||
      photoAnalysis?.suggestedAnswers?.[f.name] ||
      (f.options && f.options[0]) ||
      'Standard';
    return {
      id: `q_${f.name}`,
      field: f.label || f.name,
      title: f.label,
      description: f.description,
      options: f.options && f.options.length > 0 ? f.options : ['Standard', 'Custom'],
      aiSuggestedOption: suggested,
      aiReason: photoAnalysis?.detectedType
        ? `Inferred for ${photoAnalysis.detectedType} from visual characteristics`
        : `Default standard for ${schema.title}`,
      allowCustom: true,
    };
  });
}

/**
 * Analyzes real Indian secondary market prices using Gemini 2.5 Flash,
 * incorporating regional Mandi scrap rates, condition, grade, and circular reuse premium.
 */
export async function fetchGeminiMarketPriceIntelligence({
  material,
  category,
  section,
  condition,
  grade,
  quantityT,
  location,
}) {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || process.env.API_KEY;
  const targetCategory = String(category || 'steel').toLowerCase();
  const targetMaterial = String(material || section || targetCategory).trim();
  const targetLocation = String(location || 'Delhi-NCR').trim();
  const targetCondition = String(condition || 'Good (clean, reusable)').trim();
  const targetQty = Number(quantityT) || 10;

  const isPlastic =
    targetCategory.includes('plastic') ||
    targetCategory.includes('polymer') ||
    targetMaterial.toLowerCase().includes('tank') ||
    targetMaterial.toLowerCase().includes('plastic') ||
    targetMaterial.toLowerCase().includes('hdpe') ||
    targetMaterial.toLowerCase().includes('pvc');

  const benchmarkMin = isPlastic ? 32000 : 38000;
  const benchmarkMax = isPlastic ? 42000 : 45000;
  const benchmarkMedian = isPlastic ? 36500 : 41500;
  const suggestedAmount = isPlastic ? 36500 : 42500;
  const benchmarkSource = isPlastic
    ? 'North India Reclaimed Plastics & Tank Salvage Benchmarks (Bawana/Mundka)'
    : 'North India Scrap Mandi & Reclaimed Salvage Benchmarks';
  const defaultRationale = isPlastic
    ? `Base scrap regrind value in Bawana/Mundka plastic cluster (${targetLocation}) is ₹30,000/t. In ${targetCondition} condition, this intact water storage tank asset is immediately reusable without granulation or remolding, commanding a ₹6,500/t circular reuse premium over melting scrap while saving buyers ~51% versus new retail rotomolded tanks.`
    : `Base scrap value in ${targetLocation} is ₹38,500/t. In ${targetCondition} condition, this asset is immediately reusable without remelting, justifying a ₹4,000/t circular reuse premium over melting scrap while saving buyers 30% versus new material.`;

  if (apiKey) {
    try {
      let liveWebContext = '';
      let liveWebSource = '';
      let liveWebSources = [];
      const tavilyKey = process.env.TAVILY_API_KEY;
      if (tavilyKey) {
        try {
          const tavilyQuery = `${targetMaterial} price per tonne ${targetLocation} India wholesale scrap mandi rate`;
          const tavRes = await fetch('https://api.tavily.com/search', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              api_key: tavilyKey,
              query: tavilyQuery,
              search_depth: 'basic',
              max_results: 3,
            }),
            signal: AbortSignal.timeout(6000),
          });
          if (tavRes.ok) {
            const tavData = await tavRes.json();
            if (Array.isArray(tavData.results) && tavData.results.length > 0) {
              liveWebSources = tavData.results
                .filter((result) => typeof result.url === 'string' && result.url.startsWith('https://'))
                .slice(0, 5)
                .map((result) => ({ title: result.title || new URL(result.url).hostname, url: result.url }));
              liveWebContext = tavData.results
                .map((r) => `[Source: ${r.title} (${r.url})]: ${r.content?.slice(0, 300)}`)
                .join('\n');
              liveWebSource = `Live Web Feed (${tavData.results[0].title || 'Tavily Mandi Search'})`;
            }
          }
        } catch (e) {
          console.warn('Tavily live search skipped:', e?.message || e);
        }
      }

      const prompt = `You are GreenLoop's Indian circular construction market pricing specialist.
A verified provider is listing reclaimed/salvaged material on the marketplace:
- Material Category: "${targetCategory}"
- Material Item / Profile: "${targetMaterial}" (${section || 'Standard'})
- Physical Condition: "${targetCondition}"
- Quality Grade: "${grade || 'Standard'}"
- Quantity: ${targetQty} Tonnes / Units
- Site Location: "${targetLocation}"
${liveWebContext ? `\nLive Secondary Web Market Data:\n${liveWebContext}\n` : ''}

Analyze real, current Indian secondary market prices (e.g. Mandi Gobindgarh steel, Bawana/Mundka plastic regrind and reusable tanks, Mayapuri/Alang salvage, reclaimed timber in Delhi/Maharashtra/Gujarat):
1. Determine the realistic Indian market benchmark price range strictly in INR per Tonne (INR / Tonne). All pricing must be normalized to price per tonne.
2. Recommend an optimal AI suggested asking price for circular reuse (rewarding the provider with 15-25% premium above melting scrap, while offering buyers 30-50% savings vs new material).
3. Provide a clear commercial rationale detailing base scrap value, circular reuse premium, condition adjustment, and location factor.

Respond ONLY with valid JSON conforming to this schema:
{
  "marketBenchmark": {
    "min": ${benchmarkMin},
    "max": ${benchmarkMax},
    "median": ${benchmarkMedian},
    "unit": "INR / Tonne",
    "source": "${benchmarkSource}",
    "location": "${targetLocation}",
    "confidence": 0.90
  },
  "aiSuggestedPrice": {
    "amount": ${suggestedAmount},
    "unit": "INR / Tonne",
    "confidence": 0.88,
    "rationale": "${defaultRationale}",
    "source": "GreenLoop Circular Market Intelligence"
  }
}`;

      const modelsToTry = ['gemini-2.5-flash', 'gemini-flash-lite-latest', 'gemini-3-flash-preview', 'gemini-flash-latest'];
      for (const modelName of modelsToTry) {
        try {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`;
          const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              ...(!liveWebContext ? { tools: [{ google_search: {} }] } : {}),
              generationConfig: {
                responseMimeType: 'application/json',
                temperature: 0.15,
              },
            }),
            signal: AbortSignal.timeout(8000),
          });

          if (!response.ok) {
            if ([401, 403, 429].includes(response.status)) break;
            continue;
          }
          const data = await response.json();
          const candidate = data.candidates?.[0];
          const textContent = candidate?.content?.parts?.map((part) => part.text || '').join('');
          if (!textContent) continue;

          const groundingSources = (candidate?.groundingMetadata?.groundingChunks || [])
            .map((chunk) => chunk.web)
            .filter((web) => typeof web?.uri === 'string' && web.uri.startsWith('https://'))
            .map((web) => ({ title: web.title || new URL(web.uri).hostname, url: web.uri }));

          let rawText = textContent.trim();
          if (rawText.startsWith('```json')) {
            rawText = rawText.replace(/^```json\s*/, '').replace(/\s*```$/, '');
          } else if (rawText.startsWith('```')) {
            rawText = rawText.replace(/^```\s*/, '').replace(/\s*```$/, '');
          }
          const jsonMatch = rawText.match(/\{[\s\S]*\}/);
          if (jsonMatch) rawText = jsonMatch[0];

          const parsed = JSON.parse(rawText);
          const sources = liveWebSources.length ? liveWebSources : groundingSources;
          const hasLiveSources = Boolean(liveWebContext || sources.length);
          const liveSource = hasLiveSources
            ? (liveWebSource || 'Gemini + Google Search')
            : 'Indicative GreenLoop estimate';
          if (parsed && parsed.marketBenchmark && parsed.aiSuggestedPrice && hasLiveSources) {
            return {
              marketBenchmark: {
                amount: parsed.marketBenchmark.median || parsed.marketBenchmark.amount || benchmarkMedian,
                min: parsed.marketBenchmark.min || benchmarkMin,
                max: parsed.marketBenchmark.max || benchmarkMax,
                median: parsed.marketBenchmark.median || benchmarkMedian,
                unit: 'INR / Tonne',
                source: liveSource,
                sources,
                location: targetLocation,
                confidence: parsed.marketBenchmark.confidence ?? 0.88,
                timestamp: new Date().toISOString(),
                status: 'external_quotes',
              },
              aiSuggestedPrice: {
                amount: Math.round(parsed.aiSuggestedPrice.amount || suggestedAmount),
                unit: 'INR / Tonne',
                confidence: parsed.aiSuggestedPrice.confidence ?? 0.88,
                source: parsed.aiSuggestedPrice.source || 'GreenLoop AI Pricing Model',
                rationale: parsed.aiSuggestedPrice.rationale || defaultRationale,
              },
              marketData: {
                status: 'external_quotes',
                sources,
                reason: parsed.aiSuggestedPrice.rationale || defaultRationale,
              },
            };
          }
        } catch {
          // try next model
        }
      }
    } catch (err) {
      console.warn('Gemini market pricing failed:', err?.message || err);
    }
  }

  // Deterministic Fallback Pricing
  const localPricing = getDynamicMarketPriceRecommendation({
    materialType: targetCategory || targetMaterial,
    sectionType: section,
    quantityT: targetQty,
    grade: grade || 'A',
    condition: targetCondition.toLowerCase().includes('good') ? 'good' : 'fair',
    location: targetLocation,
  });

  if (localPricing && localPricing.isReliable) {
    return {
      marketBenchmark: {
        amount: localPricing.benchmarkPricePerT,
        min: Math.round(localPricing.benchmarkPricePerT * 0.95),
        max: Math.round(localPricing.suggestedAskingPricePerT * 1.15),
        median: localPricing.suggestedAskingPricePerT,
        unit: 'INR / Tonne',
        source: 'GreenLoop regional benchmark (estimate; live market data unavailable)',
        location: targetLocation,
        confidence: (localPricing.confidencePercent || 90) / 100,
        timestamp: new Date().toISOString(),
        status: 'fallback_estimate',
      },
      aiSuggestedPrice: {
        amount: localPricing.suggestedAskingPricePerT,
        unit: 'INR / Tonne',
        confidence: (localPricing.confidencePercent || 90) / 100,
        source: 'GreenLoop indicative estimate',
        rationale: localPricing.explanation,
      },
      marketData: {
        status: 'fallback_estimate',
        reason: 'Live market sources could not be reached. The displayed value is a regional estimate, not a real-time quote.',
      },
    };
  }

  return {
    ...localPricing,
    marketData: {
      status: 'unavailable',
      query: `${targetMaterial} in ${targetLocation}`,
      retrievedAt: new Date().toISOString(),
      reason: localPricing?.explanation || 'No live market source or regional estimate is available for this material yet.',
    },
  };
}

async function generateAssistantReply({ message, workspace, datasetSummary }) {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || process.env.API_KEY;
  if (!apiKey || !message) return null;

  const safeContext = {
    providerListings: Array.isArray(datasetSummary?.providerListings)
      ? datasetSummary.providerListings.slice(0, 12).map(({ name, type, materialType, availableT, quantityT, pricePerT, location, grade, condition, listingStatus }) => ({
        name, type, materialType, availableT, quantityT, pricePerT, location, grade, condition, listingStatus,
      }))
      : [],
    demands: Array.isArray(datasetSummary?.demands)
      ? datasetSummary.demands.slice(0, 12).map(({ materialType, requiredT, location, status, budgetPerT }) => ({
        materialType, requiredT, location, status, budgetPerT,
      }))
      : [],
    bookings: Array.isArray(datasetSummary?.bookings)
      ? datasetSummary.bookings.slice(0, 8).map(({ materialType, tonnesT, status, createdAt }) => ({
        materialType, tonnesT, status, createdAt,
      }))
      : [],
  };
  const prompt = `You are GreenLoop's ${workspace === 'receiver' ? 'receiver procurement' : 'provider operations'} assistant. Give concise, practical help in the user's language. Use the supplied GreenLoop context only for facts about listings, demands, and orders. Do not claim to create or change records; explain how the user can complete that action in the app. If the context lacks an answer, say so plainly.\n\nWorkspace context:\n${JSON.stringify(safeContext)}\n\nUser message:\n${String(message).slice(0, 4000)}`;

  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.25, maxOutputTokens: 700 },
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return null;
    const data = await response.json();
    const answer = data.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('').trim();
    return answer || null;
  } catch (error) {
    console.warn('Gemini assistant reply unavailable:', error?.message || error);
    return null;
  }
}

/**
 * Controller for AI-assisted domain intelligence (Spec Question Generator, Mandi Indices, Conversational AI)
 */
export function createAiController() {
  return {
    async analyzePassport({ req, res }) {
      if (req.method !== 'POST') return false;
      const body = await readJsonBody(req, PASSPORT_ANALYSIS_BODY_LIMIT);
      const photos = Array.isArray(body.photos) ? body.photos : [];
      const documents = Array.isArray(body.documents) ? body.documents : [];
      const sourceImages = [...photos, ...documents];
      const selectedImages = sourceImages.slice(0, MAX_ANALYSIS_IMAGES);
      const errors = [];
      if (sourceImages.length > MAX_ANALYSIS_IMAGES) {
        errors.push(`Only the first ${MAX_ANALYSIS_IMAGES} images were analyzed.`);
      }

      const materialCategory = typeof body.materialCategory === 'string' && body.materialCategory.trim()
        ? body.materialCategory.trim()
        : (typeof body.category === 'string' ? body.category.trim() : '');
      const materialName = typeof body.materialName === 'string' && body.materialName.trim()
        ? body.materialName.trim()
        : (typeof body.name === 'string' ? body.name.trim() : '');
      const declaredMaterial = [materialCategory, materialName].filter(Boolean).join(' ');

      // 1. Vision Analysis (Gemini 2.5 Flash Vision - Fast ~1.5s)
      const vision = await analyzeMaterialPhotos(declaredMaterial, photos);

      // Fast-exit immediately ONLY if the uploaded image is completely irrelevant / not a real material photo:
      if (vision && vision.isRealMaterialPhoto === false) {
        sendJson(res, 200, {
          vision,
          ocr: { textLines: [], markings: [], confidence: 0 },
          questions: [],
          pricing: null,
          isCategoryMismatch: true,
          mismatchWarning: vision.mismatchWarning || `Photo validation issue: this image does not appear to show circular construction or salvage materials. Please upload an actual photograph of your material.`,
        });
        return true;
      }

      // Determine the true resolved material and category from vision observation if available:
      const resolvedTargetCat = (vision?.detectedCategory && vision.detectedCategory !== 'invalid' && vision.detectedCategory !== 'other')
        ? vision.detectedCategory
        : (materialCategory || 'steel');

      const resolvedTargetMat = (vision?.detectedType && vision.detectedType.length > 3)
        ? vision.detectedType
        : (materialName || materialCategory || 'Construction Material');

      // 2. OCR Extraction (Only for survey-sheet / test certificates documents, never block on site photos)
      let ocrResults = [];
      const documentImages = documents.slice(0, 2).map((doc) => doc?.ref).filter(Boolean);
      if (documentImages.length > 0) {
        try {
          ocrResults = await Promise.race([
            ocrImages(documentImages),
            new Promise((_, reject) => setTimeout(() => reject(new Error('OCR timeout')), 4000)),
          ]).catch(() => []);
        } catch {
          ocrResults = [];
        }
      }
      const textLines = Array.isArray(ocrResults) ? ocrResults.flatMap((result) => result.textLines || []) : [];
      const markings = extractStructuredMarkings(textLines);
      const confidenceResults = Array.isArray(ocrResults) ? ocrResults.filter((result) => !result.error) : [];
      const confidence = confidenceResults.length
        ? confidenceResults.reduce((sum, result) => sum + (result.confidence || 0), 0) / confidenceResults.length
        : 0;
      if (Array.isArray(ocrResults)) {
        errors.push(...ocrResults.filter((result) => result.error).map((result) => result.error));
      }

      // 3. Run Dynamic Questions & Real Market Pricing in Parallel (using resolved material)
      const [questions, pricing] = await Promise.all([
        generateDynamicMaterialQuestions({
          material: resolvedTargetMat,
          category: resolvedTargetCat,
          photoAnalysis: vision,
          ocrTexts: textLines,
        }),
        fetchGeminiMarketPriceIntelligence({
          material: resolvedTargetMat,
          category: resolvedTargetCat,
          section: vision?.detectedSection,
          condition: vision?.condition || body.condition,
          grade: body.grade,
          quantityT: body.quantityT || 10,
          location: body.location || 'Delhi-NCR',
        }),
      ]);

      const isMismatch = Boolean(vision?.isCategoryMismatch && vision.detectedCategory && vision.detectedCategory !== materialCategory);

      sendJson(res, 200, {
        vision,
        ocr: {
          textLines,
          markings,
          confidence,
          ...(errors.length ? { errors: [...new Set(errors)] } : {}),
        },
        questions,
        pricing,
        isCategoryMismatch: isMismatch,
        mismatchWarning: isMismatch ? (vision?.mismatchWarning || `Photo shows ${vision?.detectedType || vision?.detectedCategory}.`) : null,
      });
      return true;
    },

    /**
     * GET /api/ai/mandi-indices
     */
    async getMandiIndices({ req, res }) {
      if (req.method !== 'GET') return false;
      const indices = Object.values(LIVE_MANDI_SCRAP_INDICES);
      sendJson(res, 200, {
        timestamp: new Date().toISOString(),
        primaryIndex: LIVE_MANDI_SCRAP_INDICES.mandi_gobindgarh_tmt,
        indices,
      });
      return true;
    },

    /**
     * POST /api/ai/price-advice
     * Body: { materialType, quantityT, grade, condition, mandiId, location, sectionType }
     */
    async getMandiPriceAdvice({ req, res }) {
      if (req.method !== 'POST') return false;
      const body = await readJsonBody(req).catch(() => ({}));
      const advice = calculateMandiScrapAdvice(body);

      const dynamicPricing = await fetchGeminiMarketPriceIntelligence({
        material: body.materialName || body.materialType,
        category: body.materialCategory || body.materialType,
        section: body.sectionType,
        condition: body.condition,
        grade: body.grade,
        quantityT: body.quantityT,
        location: body.location,
      });

      sendJson(res, 200, {
        ...advice,
        dynamicPricing,
      });
      return true;
    },

    /**
     * POST /api/ai/analyze-material
     * Vision understanding, OCR and dynamic question generation
     */
    async analyzeMaterial({ req, res }) {
      if (req.method !== 'POST') return false;
      const body = await readJsonBody(req).catch(() => ({}));
      const category = body.materialCategory || body.category || 'steel';
      const name = body.materialName || body.name || '';
      const photos = body.photos || [];
      const documents = body.documents || [];
      const notes = body.notes || '';
      const existingAnswers = body.existingAnswers || {};

      // Gemini Vision
      const vision = await analyzeMaterialPhotos(name || category, photos);

      const localAnalysis = analyzeMaterialData({
        materialCategory: category,
        materialName: name,
        photos,
        documents,
        notes,
        existingAnswers,
      });

      const analysis = vision ? {
        ...localAnalysis,
        detectedType: vision.detectedType || localAnalysis.detectedType,
        detectedSection: vision.detectedSection || localAnalysis.detectedSection,
        condition: vision.condition || localAnalysis.condition,
        aiObservationBubble: vision.visualObservations?.length
          ? `Based on visual inspection: ${vision.visualObservations.join('. ')}`
          : localAnalysis.aiObservationBubble,
        confidenceScore: vision.confidenceScore || localAnalysis.confidenceScore,
        visualObservations: [
          ...localAnalysis.visualObservations,
          ...(Array.isArray(vision.visualObservations) ? vision.visualObservations : []),
        ],
        isCategoryMismatch: vision.isCategoryMismatch ?? localAnalysis.isCategoryMismatch,
        mismatchWarning: vision.mismatchWarning || localAnalysis.mismatchWarning,
        suggestedAnswers: vision.suggestedAnswers || {},
      } : localAnalysis;

      const pricing = await fetchGeminiMarketPriceIntelligence({
        material: name || category,
        category,
        section: analysis.detectedSection,
        quantityT: body.quantityT || 10,
        grade: body.grade || 'A',
        condition: body.condition || 'good',
        location: body.location || 'Delhi-NCR',
      });

      const questions = await generateDynamicMaterialQuestions({
        material: name || category,
        category,
        photoAnalysis: vision,
      });

      sendJson(res, 200, {
        ...analysis,
        questions,
        pricing,
        timestamp: new Date().toISOString(),
      });
      return true;
    },

    /**
     * POST /api/ai/chat
     * Body: { message: string, dataset?: any, datasetSummary?: any, user?: any }
     */
    async chatWithAssistant({ req, res }) {
      if (req.method !== 'POST') return false;
      const body = await readJsonBody(req).catch(() => ({}));
      const message = body?.message || '';
      const dataset = body?.dataset || { materials: [], providerListings: [], demands: [], projects: [] };
      const user = body?.user;
      const localResponse = generateProviderAssistantResponse(message, dataset, user);

      if (localResponse.intent === 'general_help' || body?.workspace === 'receiver') {
        const reply = await generateAssistantReply({
          message,
          workspace: body?.workspace === 'receiver' ? 'receiver' : 'provider',
          datasetSummary: body?.datasetSummary || dataset,
        });
        if (reply) {
          sendJson(res, 200, {
            id: `assistant-${Date.now()}`,
            sender: 'assistant',
            timestamp: new Date().toISOString(),
            text: reply,
            intent: 'general_help',
            source: 'gemini',
          });
          return true;
        }
      }

      sendJson(res, 200, {
        ...localResponse,
        source: 'greenloop-nlp-engine',
      });
      return true;
    },

    /**
     * POST /api/ai/material-spec-questions
     * Body: { material: string, category?: string }
     */
    async getSpecQuestionsPost({ req, res }) {
      if (req.method !== 'POST') return false;
      const body = await readJsonBody(req).catch(() => ({}));
      const material = body?.material || '';
      const category = body?.category || body?.materialCategory || '';
      const questions = await generateDynamicMaterialQuestions({ material, category });
      sendJson(res, 200, { questions });
      return true;
    },

    /**
     * GET /api/ai/material-spec-questions?material=...&category=...
     */
    async getSpecQuestionsGet({ req, res, url }) {
      if (req.method !== 'GET') return false;
      const material = url.searchParams.get('material') || '';
      const category = url.searchParams.get('category') || '';
      const questions = await generateDynamicMaterialQuestions({ material, category });
      sendJson(res, 200, { questions });
      return true;
    },
  };
}
