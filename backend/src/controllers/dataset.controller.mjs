import { createHash } from 'node:crypto';
import { readJsonBody } from '../middleware/validation.middleware.mjs';
import { sendJson } from './response.mjs';

function computeETag(data) {
  const json = typeof data === 'string' ? data : JSON.stringify(data);
  return `"${createHash('sha1').update(json).digest('base64url').slice(0, 16)}"`;
}

function handleConditionalGet(req, res, data, payloadKey) {
  const etag = computeETag(data);
  const clientEtag = req.headers['if-none-match'];

  if (clientEtag && clientEtag === etag) {
    res.writeHead(304, {
      'ETag': etag,
      'Cache-Control': 'no-cache',
    });
    res.end();
    return true;
  }

  res.writeHead(200, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-cache',
    'ETag': etag,
  });
  res.end(JSON.stringify({ [payloadKey]: data }));
  return true;
}

export function createDatasetController(datasetService) {
  return {
    async get({ req, res, user }) {
      if (req.method !== 'GET') return false;
      const dataset = datasetService.getVisibleDataset(user);
      return handleConditionalGet(req, res, dataset, 'dataset');
    },
    async getOrders({ req, res, user }) {
      if (req.method !== 'GET') return false;
      const orders = datasetService.getOrders(user);
      return handleConditionalGet(req, res, orders, 'orders');
    },
    async getMaterials({ req, res, user }) {
      if (req.method !== 'GET') return false;
      const materials = datasetService.getMaterials(user);
      return handleConditionalGet(req, res, materials, 'materials');
    },
    async updateProfile({ req, res, user }) {
      if (req.method !== 'PATCH') return false;
      const input = await readJsonBody(req);
      const updated = datasetService.updateProfile(user, input);
      sendJson(res, 200, { user: updated });
      return true;
    },
    async landedCost({ req, res, user }) {
      if (req.method !== 'POST') return false;
      const input = await readJsonBody(req);
      const calculation = datasetService.calculateLandedCost(input, user);
      sendJson(res, 200, { calculation });
      return true;
    },
    async weighbridgeAutoSettle({ req, res, params, user }) {
      if (req.method !== 'POST') return false;
      const input = await readJsonBody(req);
      const result = datasetService.weighbridgeAutoSettle(params.id, input, user);
      sendJson(res, 200, result);
      return true;
    },
  };
}
