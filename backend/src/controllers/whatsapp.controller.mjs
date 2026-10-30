import { readRawBody } from '../middleware/validation.middleware.mjs';
import { sendJson } from './response.mjs';

export function createWhatsAppController(whatsAppService) {
  return {
    async sendMessage({ req, res }) {
      const raw = await readRawBody(req);
      let body;
      try {
        body = JSON.parse(raw.toString('utf8') || '{}');
      } catch {
        const params = new URLSearchParams(raw.toString('utf8'));
        body = { toPhone: params.get('toPhone') || params.get('To'), messageText: params.get('messageText') || params.get('Body') };
      }

      const toPhone = body?.toPhone || body?.phone;
      const messageText = body?.messageText || body?.message;

      if (!messageText) {
        sendJson(res, 400, { error: 'messageText is required' });
        return true;
      }

      const result = await whatsAppService.sendWhatsAppMessage({
        toPhone,
        messageText,
      });

      sendJson(res, result.success ? 200 : 400, result);
      return true;
    },

    async webhook({ req, res }) {
      const raw = await readRawBody(req);
      const text = raw.toString('utf8');
      let fromPhone;
      let incomingBody;

      const contentType = req.headers['content-type'] || '';
      if (contentType.includes('application/json')) {
        try {
          const parsed = JSON.parse(text || '{}');
          fromPhone = parsed.from || parsed.From || parsed.phone;
          incomingBody = parsed.body || parsed.Body || parsed.message;
        } catch {
          // Fallback to urlencoded
        }
      }

      if (!incomingBody) {
        const params = new URLSearchParams(text);
        fromPhone = params.get('From') || params.get('from');
        incomingBody = params.get('Body') || params.get('body');
      }

      const result = whatsAppService.handleIncomingWebhook({
        from: fromPhone || '+918178588055',
        body: incomingBody || '15t rebar at Okhla',
      });

      // If requested as JSON (e.g., from web simulator)
      if (req.headers.accept?.includes('application/json') || contentType.includes('application/json')) {
        sendJson(res, 200, result);
        return true;
      }

      // Return TwiML XML to Twilio
      res.writeHead(200, {
        'Content-Type': 'text/xml; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(result.twiml);
      return true;
    },
  };
}
