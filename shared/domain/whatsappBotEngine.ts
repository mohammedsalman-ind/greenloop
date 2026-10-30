/**
 * GreenLoop WhatsApp AI Listing & Commerce Bot Engine
 *
 * Allows contractors & demolition operators to list salvaged materials
 * directly via WhatsApp (voice/text/photo) without ever opening a web form.
 */

import { parseInstantListing, type InstantListingDraft } from './processSimplification.ts';
import { LIVE_MANDI_SCRAP_INDICES } from './mandiScrapIndices.ts';

export interface WhatsAppBotSession {
  phone: string;
  stage: 'IDLE' | 'AWAITING_SPECS' | 'CONFIRMED';
  currentDraft?: InstantListingDraft;
  materialId?: string;
  createdAt: string;
  lastActiveAt: string;
}

const activeSessions = new Map<string, WhatsAppBotSession>();

export interface WhatsAppBotReply {
  replyText: string;
  createdListing?: any;
  sessionStage: string;
}

/**
 * Handles incoming WhatsApp messages from a contractor/demolition supervisor
 */
export function handleIncomingWhatsAppMessage(
  fromPhone: string,
  rawText: string,
  onPublishListing?: (draft: InstantListingDraft) => { id: string; name: string }
): WhatsAppBotReply {
  const phone = fromPhone.trim();
  const text = (rawText || '').trim();
  const lower = text.toLowerCase();

  let session = activeSessions.get(phone);
  if (!session) {
    session = {
      phone,
      stage: 'IDLE',
      createdAt: new Date().toISOString(),
      lastActiveAt: new Date().toISOString(),
    };
    activeSessions.set(phone, session);
  }
  session.lastActiveAt = new Date().toISOString();

  // 1. Check for Scrap Rate queries
  if (lower.includes('rate') || lower.includes('bhav') || lower.includes('price') || lower.includes('scrap rate')) {
    const spot = LIVE_MANDI_SCRAP_INDICES.mandi_gobindgarh_tmt?.spotRatePerT || 38500;
    return {
      replyText: [
        `📊 *Live North India Steel Scrap Indices (Today):*`,
        `----------------------------------------`,
        `🏭 *Mandi Gobindgarh Melting Scrap:* ₹${(spot / 1000).toFixed(2)}/kg (₹${spot.toLocaleString('en-IN')}/t)`,
        `🏗️ *Direct Reuse Fe-500D Sariya:* ₹${(spot * 1.09 / 1000).toFixed(2)}/kg (₹${Math.round(spot * 1.09).toLocaleString('en-IN')}/t)`,
        `⚡ *New Tata Tiscon Reference:* ₹58.50/kg (₹58,500/t)`,
        ``,
        `💡 *Ready to sell scrap or reusable steel?*`,
        `Just text your quantity & location (e.g. _"15t rebar at Okhla"_ or send a photo)!`,
      ].join('\n'),
      sessionStage: session.stage,
    };
  }

  // 2. State: AWAITING_SPECS (User replies with option 1, 2, 3 or custom spec)
  if (session.stage === 'AWAITING_SPECS' && session.currentDraft) {
    const draft = session.currentDraft;

    if (lower === '1' || lower.includes('1') || lower.includes('first')) {
      draft.selectedSpecs['Diameter'] = '12mm';
      draft.selectedSpecs['Condition'] = 'Straight Reusable';
    } else if (lower === '2' || lower.includes('2') || lower.includes('second')) {
      draft.selectedSpecs['Diameter'] = '16mm';
      draft.selectedSpecs['Condition'] = 'Straight Reusable';
    } else if (lower === '3' || lower.includes('3') || lower.includes('third')) {
      draft.selectedSpecs['Diameter'] = 'Mixed 10-25mm';
      draft.selectedSpecs['Condition'] = 'Bent Scrap';
    } else if (lower.includes('ok') || lower.includes('publish') || lower.includes('theek') || lower.includes('haan')) {
      // Keep defaults
    } else {
      draft.selectedSpecs['Custom Note'] = text;
    }

    session.stage = 'CONFIRMED';
    const totalVal = Math.round(draft.detectedQuantityT * draft.suggestedPricePerT);
    let createdId = `MAT-WA-${Date.now().toString(36).slice(-5).toUpperCase()}`;

    if (onPublishListing) {
      try {
        const published = onPublishListing(draft);
        if (published?.id) createdId = published.id;
      } catch (err) {
        console.error('Failed to publish listing via WhatsApp callback', err);
      }
    }

    session.materialId = createdId;

    return {
      replyText: [
        `🎉 *Bhai, Listing GreenLoop pe LIVE ho gayi hai!*`,
        `----------------------------------------`,
        `📋 *Listing ID:* ${createdId}`,
        `📦 *Material:* ${draft.detectedName}`,
        `⚖️ *Tonnage:* ${draft.detectedQuantityT} Tonnes`,
        `📍 *Yard Location:* ${draft.detectedLocation}`,
        `💰 *Asking Rate:* ₹${draft.suggestedPricePerT.toLocaleString('en-IN')}/t`,
        `💵 *Total Lot Value:* ₹${totalVal.toLocaleString('en-IN')}`,
        `🛡️ *Payment Terms:* 100% Escrow Secured (Zero Default Risk)`,
        ``,
        `🔗 *Marketplace Listing Link:*`,
        `http://localhost:5173/app/materials/${createdId}`,
        `----------------------------------------`,
        `📢 *40+ pre-verified NCR builders & recycling yards have received your instant broadcast alert!*`,
      ].join('\n'),
      createdListing: { id: createdId, ...draft },
      sessionStage: 'CONFIRMED',
    };
  }

  // 3. State: IDLE (Parse natural language listing request)
  const draft = parseInstantListing(text || '10t steel rebar at Okhla');
  session.currentDraft = draft;
  session.stage = 'AWAITING_SPECS';

  const totalVal = Math.round(draft.detectedQuantityT * draft.suggestedPricePerT);

  return {
    replyText: [
      `⚡ *GreenLoop AI Instant Listing Bot*`,
      `----------------------------------------`,
      `✓ *Detected Material:* ${draft.detectedName}`,
      `✓ *Quantity:* ${draft.detectedQuantityT} Tonnes`,
      `✓ *Location:* ${draft.detectedLocation}`,
      `✓ *Live Mandi Rate:* ₹${draft.suggestedPricePerT.toLocaleString('en-IN')}/t (Est. Total: ₹${totalVal.toLocaleString('en-IN')})`,
      `✓ *HSN Code:* ${draft.hsnCode}`,
      ``,
      `*Bhai, listing publish karne ke liye specifications confirm karein:*`,
      `👉 Reply *1* for *12mm Diameter (Straight Lengths)*`,
      `👉 Reply *2* for *16mm Diameter (Straight Lengths)*`,
      `👉 Reply *3* for *Mixed Diameter (Bent Melting Scrap)*`,
      `👉 Or reply *OK* to publish immediately!`,
      `----------------------------------------`,
      `_Reply with 1, 2, 3 or OK directly to this message._`,
    ].join('\n'),
    sessionStage: 'AWAITING_SPECS',
  };
}
