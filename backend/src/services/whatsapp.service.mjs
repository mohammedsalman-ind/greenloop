/**
 * Automated WhatsApp Service (Twilio Sandbox & Inbound Listing Webhook)
 */

import { handleIncomingWhatsAppMessage } from '../../../shared/domain/whatsappBotEngine.ts';

export function createWhatsAppService({ datasetModel } = {}) {
  return {
    handleIncomingWebhook({ from, body }) {
      const fromPhone = from || '+918178588055';
      const result = handleIncomingWhatsAppMessage(fromPhone, body, (draft) => {
        if (!datasetModel) {
          return {
            id: `MAT-WA-${Date.now().toString(36).slice(-5).toUpperCase()}`,
            name: draft.detectedName,
          };
        }
        return datasetModel.transaction(() => {
          const dataset = datasetModel.load();
          const cleanId = `MAT-WA-${Date.now().toString(36).slice(-5).toUpperCase()}`;
          const newMaterial = {
            id: cleanId,
            projectId: dataset.projects?.[0]?.id || 'project-1',
            type: draft.detectedType || 'steel',
            name: draft.detectedName,
            quantityT: draft.detectedQuantityT,
            quantityRangeT: [draft.detectedQuantityT, draft.detectedQuantityT],
            condition: 'good',
            grade: 'A',
            confidence: 0.95,
            pricePerT: draft.suggestedPricePerT,
            status: 'passport-ready',
            listingStatus: 'active',
            surveyedAt: new Date().toISOString(),
            specifications: draft.selectedSpecs,
            specificationBadges: Object.values(draft.selectedSpecs || {}),
            surveyNotes: `Created via GreenLoop WhatsApp Bot by ${fromPhone}`,
            evidence: [],
          };
          datasetModel.save({
            ...dataset,
            materials: [newMaterial, ...(dataset.materials || [])],
          });
          return { id: cleanId, name: newMaterial.name };
        });
      });

      const escapedReply = result.replyText
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');

      const twiml = `<?xml version="1.0" encoding="UTF-8"?>\n<Response>\n  <Message>${escapedReply}</Message>\n</Response>`;

      return {
        replyText: result.replyText,
        twiml,
        createdListing: result.createdListing,
        sessionStage: result.sessionStage,
      };
    },

    async sendWhatsAppMessage({ toPhone, messageText }) {
      const accountSid = process.env.TWILIO_ACCOUNT_SID;
      const authToken = process.env.TWILIO_AUTH_TOKEN;
      const fromNumber = process.env.TWILIO_WHATSAPP_FROM || '+17372508034';

      if (!accountSid || !authToken) {
        return {
          success: false,
          mode: 'simulated',
          error: 'Twilio credentials not configured in .env',
          note: 'Please add TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN to .env',
        };
      }

      // Format recipient phone number with country code
      let cleanTo = String(toPhone || '').replace(/[^0-9]/g, '');
      if (cleanTo.length === 10) cleanTo = `91${cleanTo}`;
      if (!cleanTo.startsWith('+')) cleanTo = `+${cleanTo}`;

      const twilioFrom = fromNumber.startsWith('whatsapp:') ? fromNumber : `whatsapp:${fromNumber}`;
      const twilioTo = cleanTo.startsWith('whatsapp:') ? cleanTo : `whatsapp:${cleanTo}`;

      try {
        const auth = Buffer.from(`${accountSid}:${authToken}`).toString('base64');
        const url = `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`;

        const params = new URLSearchParams();
        params.append('From', twilioFrom);
        params.append('To', twilioTo);
        params.append('Body', messageText);

        const response = await fetch(url, {
          method: 'POST',
          headers: {
            Authorization: `Basic ${auth}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: params.toString(),
        });

        const data = await response.json();

        if (!response.ok) {
          return {
            success: false,
            mode: 'twilio',
            error: data.message || `Twilio API error: ${response.status}`,
            data,
          };
        }

        return {
          success: true,
          mode: 'twilio',
          sid: data.sid,
          status: data.status,
          to: cleanTo,
        };
      } catch (err) {
        return {
          success: false,
          mode: 'twilio',
          error: err instanceof Error ? err.message : 'Failed to call Twilio API',
        };
      }
    },
  };
}
