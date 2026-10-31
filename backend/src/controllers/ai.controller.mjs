import { generateSpecQuestions, formatSelectedSpecsBadges } from '../../../shared/domain/specQuestionGenerator.ts';
import { LIVE_MANDI_SCRAP_INDICES, calculateMandiScrapAdvice } from '../../../shared/domain/mandiScrapIndices.ts';
import { generateProviderAssistantResponse } from '../../../shared/domain/providerAssistant.ts';
import { analyzeMaterialData, getDynamicMarketPriceRecommendation } from '../../../shared/domain/materialPassportEngine.ts';
import { readJsonBody } from '../middleware/validation.middleware.mjs';
import { sendJson } from './response.mjs';

/**
 * Calls Gemini Flash dynamically when an API key is present, scaling to 50,000+ products
 */
async function fetchFromGeminiIfAvailable(material) {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || process.env.API_KEY;
  if (!apiKey || !material || material.trim().length === 0) {
    return null;
  }

  try {
    const prompt = `User is listing "${material}" on a circular construction and scrap salvage marketplace. Return the top 2 critical parameters a commercial buyer needs before buying as clickable options.
Respond ONLY with a JSON object in this format:
{
  "questions": [
    { "label": "Diameter", "options": ["8mm", "12mm", "16mm", "20mm+"] },
    { "label": "Condition", "options": ["Straight Lengths", "Bent Scrap"] }
  ]
}
Each question must contain between 2 and 4 short, concise clickable option strings.`;

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.2,
        },
      }),
      signal: AbortSignal.timeout(1500),
    });

    if (!response.ok) return null;
    const data = await response.json();
    const textContent = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!textContent) return null;

    const parsed = JSON.parse(textContent);
    if (Array.isArray(parsed.questions) && parsed.questions.length >= 2) {
      const questions = parsed.questions.slice(0, 2).map((q, idx) => ({
        id: `q_${idx + 1}_${(q.label || '').toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
        label: q.label || `Parameter ${idx + 1}`,
        options: Array.isArray(q.options) && q.options.length > 0 ? q.options.slice(0, 5) : ['Standard', 'Custom'],
        defaultOption: Array.isArray(q.options) && q.options.length > 0 ? q.options[0] : 'Standard',
      }));

  
        material: material.trim(),
        normalizedMaterial: material.trim().toLowerCase(),
        category: 'Gemini AI Classified Material',
        questions,
        suggestedBadges: questions.map((q) => q.defaultOption),
        source: 'gemini-flash',
        timestamp: new Date().toISOString(),
      };
    }
  } catch {
    // Graceful fallback to deterministic local engine
  }
  return null;
}

/**
 * Calls Gemini Vision dynamically when photos are provided and API key is present
 */
async function fetchGeminiVisionAnalysisIfAvailable(material, photos) {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || process.env.API_KEY;
  if (!apiKey || !photos || photos.length === 0) return null;

  try {
    const inlineParts = [];
    for (const p of photos.slice(0, 3)) {
      if (typeof p.ref === 'string' && p.ref.startsWith('data:image/')) {
        const match = /^data:(image\/[a-z]+);base64,(.+)$/.exec(p.ref);
        if (match) {
          inlineParts.push({
            inlineData: {
              mimeType: match[1],
              data: match[2],
            },
          });
        }
      }
    }

    const promptText = `Analyze these circular construction/salvage photos for material: "${material || 'Unknown'}".
Identify: 1) exact section/profile (e.g. I-Beam, H-Beam, Channel, Angle, Rebar, RCA, Timber);
2) physical condition and surface integrity;
3) any legible markings/stamps/OCR text (e.g. IS 2062, 500D, dimensions);
4) top dynamic confirmation questions to ask the contractor.
Respond ONLY with JSON:
{
  "detectedType": "Structural Steel",
  "detectedSection": "I-Beam",
  "aiObservationBubble": "Based on your photos, this appears to be structural steel. Let's confirm some details.",
  "confidenceScore": 0.95,
  "visualObservations": ["Clean flanges", "Straight cut lengths"],
  "ocrDetectedText": ["IS 2062"]
}`;

    const parts = [...inlineParts, { text: promptText }];
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.2,
        },
      }),
      signal: AbortSignal.timeout(3000),
    });

    if (!response.ok) return null;
    const data = await response.json();
    const textContent = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!textContent) return null;
    return JSON.parse(textContent);
  } catch {
    return null;
  }
}

/**
 * Calls Gemini Flash for conversational chatbot processing in English, Hindi, or Hinglish
 */
async function fetchGeminiChatResponse(message, datasetSummary) {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || process.env.API_KEY;
  if (!apiKey || !message) return null;

  try {
    const prompt = `You are GreenLoop's AI Circular Marketplace Assistant for construction and scrap salvage in India.
Users speak in English, Hindi, or natural Hinglish (e.g., "Bhai 15 ton concrete aggregate chahiye Okhla ke paas" or "Current TMT scrap rate kya hai?").

User Query: "${message}"

Available Local Inventory Summary:
${JSON.stringify((datasetSummary || []).slice(0, 10))}

Steel Mandi Scrap Baseline:
- North India Mandi Gobindgarh daily rate: ₹38.50/kg (₹38,500/t)
- Fair asking price for Grade A straight rebar: ₹42,000–₹45,000/t (saves buyer 28% vs new Tata Tiscon @ ₹58,500/t).

Instructions:
1. Parse the user's intent: "find_listings" (if searching/demanding material), "mandi_rates" (if asking scrap rates), "create_listing" (if selling), or "general_help".
2. If searching for material (e.g. concrete aggregate near Okhla), find matching IDs from the local inventory.
3. Formulate a friendly, concise, natural reply in the same language/tone (English or Hinglish).
4. Respond ONLY with a JSON object in this format:
{
  "reply": "Conversational reply in English or Hinglish",
  "intent": "find_listings | mandi_rates | create_listing | general_help",
  "matchedListingIds": ["list-1", "list-2"],
  "mandiQuote": "Current North India TMT scrap rate: ₹38.50/kg. For 10 tonnes of Grade A Straight Rebar, fair asking price is ₹42,000-₹45,000/t (saves buyer 28% vs new Tata Tiscon)."
}`;

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.2,
        },
      }),
      signal: AbortSignal.timeout(2000),
    });

    if (!response.ok) return null;
    const data = await response.json();
    const textContent = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!textContent) return null;

    return JSON.parse(textContent);
  } catch {
    return null;
  }
}

/**
 * Controller for AI-assisted domain intelligence (Spec Question Generator, Mandi Indices, Conversational AI)
 */
export function createAiController() {
  return {
    // Existing endpoints ...
    // New endpoint for Material Passport analysis
    async analyzePassport({ req, res }) {
      const { materialCategory, materialName, notes } = await readJsonBody(req);
      const photos = req.body.photos || [];
      const documents = req.body.documents || [];

      // 1. Vision analysis (Gemini Vision)
      const visionResult = await (await import('../services/visionService.mjs')).analyzeMaterialPhotos(materialName, photos);

      // 2. OCR on each photo and document (simple loop)
      const { ocrImage } = await import('../services/ocrService.mjs');
      const ocrTexts = [];
      for (const p of photos) {
        if (p.ref) {
          const { textLines } = await ocrImage(p.ref);
          ocrTexts.push(...textLines);
        }
      }
      for (const d of documents) {
        if (d.ref) {
          const { textLines } = await ocrImage(d.ref);
          ocrTexts.push(...textLines);
        }
      }

      // 3. Generate dynamic spec questions based on material patterns
      const { generateDynamicSpecQuestions } = await import('../../../shared/domain/specQuestionGenerator.ts');
      const dynamicQuestions = generateDynamicSpecQuestions(materialName, ocrTexts);

      // 4. Build response payload
      const responsePayload = {
        vision: visionResult,
        ocr: { textLines: ocrTexts },
        questions: dynamicQuestions,
      };
      sendJson(res, 200, responsePayload);
    },


  return {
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
     * Body: { materialType, quantityT, grade, condition, mandiId, location }
     */
    async getMandiPriceAdvice({ req, res }) {
      if (req.method !== 'POST') return false;
      const body = await readJsonBody(req).catch(() => ({}));
      const advice = calculateMandiScrapAdvice(body);
      const dynamicPricing = getDynamicMarketPriceRecommendation({
        materialType: body.materialType,
        grade: body.grade,
        condition: body.condition,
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

      // Check Gemini Vision
      const geminiVision = await fetchGeminiVisionAnalysisIfAvailable(category || name, photos);

      const localAnalysis = analyzeMaterialData({
        materialCategory: category,
        materialName: name,
        photos,
        documents,
        notes,
      });

      const analysis = geminiVision ? {
        ...localAnalysis,
        detectedType: geminiVision.detectedType || localAnalysis.detectedType,
        detectedSection: geminiVision.detectedSection || localAnalysis.detectedSection,
        aiObservationBubble: geminiVision.aiObservationBubble || localAnalysis.aiObservationBubble,
        confidenceScore: geminiVision.confidenceScore || localAnalysis.confidenceScore,
        visualObservations: geminiVision.visualObservations || localAnalysis.visualObservations,
        ocrDetectedText: geminiVision.ocrDetectedText || localAnalysis.ocrDetectedText,
      } : localAnalysis;

      const pricing = getDynamicMarketPriceRecommendation({
        materialType: analysis.detectedCategory || category,
        sectionType: analysis.detectedSection,
        quantityT: body.quantityT || 10,
        grade: body.grade || 'A',
        condition: body.condition || 'good',
        location: body.location || 'Delhi-NCR',
      });

      sendJson(res, 200, {
        ...analysis,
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

      // Attempt Gemini Flash if API key configured
      const geminiChat = await fetchGeminiChatResponse(message, body?.datasetSummary || dataset.providerListings || dataset.materials);

      if (geminiChat && geminiChat.reply) {
        const candidateListings = (dataset.providerListings || dataset.materials || []);
        const matchedListings = candidateListings.filter((l) =>
          geminiChat.matchedListingIds?.includes(l.materialId || l.id)
        );

        sendJson(res, 200, {
          id: `ai-${Date.now()}`,
          sender: 'assistant',
          text: geminiChat.reply,
          timestamp: new Date().toISOString(),
          intent: geminiChat.intent || 'general_help',
          source: 'gemini-1.5-flash',
          card: matchedListings.length > 0 ? {
            type: 'matching_listings',
            matchingListings: matchedListings.map((m) => ({
              id: m.materialId || m.id,
              name: m.name,
              type: m.materialType || m.type,
              quantityT: m.availableT || m.quantityT,
              pricePerT: m.pricePerT,
              grade: m.grade || 'A',
              condition: m.condition || 'good',
              location: m.location || m.projectLocation || 'Delhi-NCR',
            })),
          } : undefined,
        });
        return true;
      }

      // Deterministic local multilingual Hinglish/Hindi/English fallback
      const localResponse = generateProviderAssistantResponse(message, dataset, user);
      sendJson(res, 200, {
        ...localResponse,
        source: 'greenloop-nlp-engine',
      });
      return true;
    },

    /**
     * POST /api/ai/material-spec-questions
     * Body: { material: string }
     */
    async getSpecQuestionsPost({ req, res }) {
      if (req.method !== 'POST') return false;
      const body = await readJsonBody(req).catch(() => ({}));
      const material = body?.material || '';
      const geminiResult = await fetchFromGeminiIfAvailable(material);
      const result = geminiResult || generateSpecQuestions(material);
      sendJson(res, 200, result);
      return true;
    },

    /**
     * GET /api/ai/material-spec-questions?material=...
     */
    async getSpecQuestionsGet({ req, res, url }) {
      if (req.method !== 'GET') return false;
      const material = url.searchParams.get('material') || '';
      const geminiResult = await fetchFromGeminiIfAvailable(material);
      const result = geminiResult || generateSpecQuestions(material);
      sendJson(res, 200, result);
      return true;
    },
  };
}
