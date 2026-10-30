import { ApiError } from '../validation.mjs';

export function createLabTestController(labTestService) {
  return {
    async getPartnerLabs({ res }) {
      const labs = labTestService.getPartnerLabs();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ labs }));
      return true;
    },

    async getStatus({ req, res, params }) {
      const materialId = params.materialId;
      if (!materialId) throw new ApiError(400, 'Material ID is required.');
      const status = labTestService.getLabTestStatus(materialId);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(status));
      return true;
    },

    async requestPickup({ req, res, user }) {
      const body = await parseJsonBody(req);
      const result = labTestService.requestSamplePickup(user, body);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(result));
      return true;
    },

    async completeDemo({ req, res, user }) {
      const body = await parseJsonBody(req);
      const result = labTestService.completeLabTest(user, body);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(result));
      return true;
    },
  };
}

async function parseJsonBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const text = Buffer.concat(chunks).toString('utf8');
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new ApiError(400, 'Malformed JSON payload.');
  }
}

