import { readJsonBody } from '../middleware/validation.middleware.mjs';
import { sendJson } from './response.mjs';

export function createDriverController(driverService) {
  return {
    async getTrip({ res, params }) {
      const trip = driverService.getTrip(params.token);
      if (!trip) {
        sendJson(res, 404, { error: 'Driver dispatch trip not found or expired.' });
        return true;
      }
      sendJson(res, 200, { trip });
      return true;
    },

    async getEWayBill({ res, params }) {
      const ewb = driverService.getEWayBill(params.token);
      if (!ewb) {
        sendJson(res, 404, { error: 'E-Way Bill not found or expired.' });
        return true;
      }
      sendJson(res, 200, { ewb });
      return true;
    },

    async submitWeighbridge({ req, res, params }) {
      const body = await readJsonBody(req);
      try {
        const result = driverService.recordWeighbridgeSlip(params.token, body);
        sendJson(res, 200, result);
      } catch (err) {
        sendJson(res, 400, { error: err.message });
      }
      return true;
    },

    async submitTippingInspection({ req, res, params }) {
      const body = await readJsonBody(req);
      try {
        const result = driverService.submitTippingInspection(params.token, body);
        sendJson(res, 200, result);
      } catch (err) {
        sendJson(res, 400, { error: err.message });
      }
      return true;
    },

    async updateGateQueue({ req, res, params }) {
      const body = await readJsonBody(req);
      try {
        const result = driverService.updateGateQueue(params.token, body);
        sendJson(res, 200, result);
      } catch (err) {
        sendJson(res, 400, { error: err.message });
      }
      return true;
    },
  };
}
