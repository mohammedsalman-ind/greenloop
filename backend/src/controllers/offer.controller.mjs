// offer.controller.mjs – Handles offer lifecycle (creation, update, accept, reject)
// ---------------------------------------------------------------
import * as offerService from "../services/offerService.mjs";

/** POST /api/offers – create a new offer (or initial offer on a passport) */
export async function createOffer(req, res) {
  try {
    const result = await offerService.createOffer(req.body, req.user?.id);
    return res.status(201).json(result);
  } catch (e) {
    console.error('createOffer error', e);
    return res.status(400).json({ error: e.message });
  }
}

/** PATCH /api/offers/:id – counter‑offer / modify quantity/price */
export async function patchOffer(req, res) {
  const { id } = req.params;
  try {
    const result = await offerService.updateOffer(id, req.body, req.user?.id);
    return res.json(result);
  } catch (e) {
    console.error('patchOffer error', e);
    return res.status(400).json({ error: e.message });
  }
}

/** POST /api/offers/:id/accept – buyer accepts (or provider accepts) an offer version */
export async function acceptOffer(req, res) {
  const { id } = req.params;
  try {
    const result = await offerService.acceptOffer(id, req.user?.id);
    return res.json(result);
  } catch (e) {
    console.error('acceptOffer error', e);
    return res.status(400).json({ error: e.message });
  }
}

/** POST /api/offers/:id/reject – reject the current offer */
export async function rejectOffer(req, res) {
  const { id } = req.params;
  try {
    const result = await offerService.rejectOffer(id, req.user?.id);
    return res.json(result);
  } catch (e) {
    console.error('rejectOffer error', e);
    return res.status(400).json({ error: e.message });
  }
}

