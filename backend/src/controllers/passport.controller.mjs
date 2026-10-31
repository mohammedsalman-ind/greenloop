// passport.controller.mjs – API handlers for passport creation and updates
// ---------------------------------------------------------------
// Exports two async functions used by the router:
//   createPassport – POST /api/passport
//   patchPassport  – PATCH /api/passport/:id
// ---------------------------------------------------------------
import * as passportService from "../services/passportService.mjs";

/**
 * Create a new passport (or treat as upsert if an id is supplied in the body).
 * Expected payload shape:
 *   {
 *     material?: string,
 *     photos?: Array<{ref:string}>,
 *     documents?: Array<{ref:string}>,
 *     providerFields?: Record<string, any>
 *   }
 */
export async function createPassport(req, res) {
  try {
    const result = await passportService.createOrUpdatePassport({ payload: req.body });
    if (result.conflicts && result.conflicts.length) {
      return res.status(409).json({ conflicts: result.conflicts, passport: result.passport });
    }
    return res.status(201).json(result.passport);
  } catch (e) {
    console.error("createPassport error", e);
    return res.status(500).json({ error: "Internal server error" });
  }
}

/**
 * Update an existing passport identified by URL param :id.
 * Payload same as create – fields will be merged with existing data.
 */
export async function patchPassport(req, res) {
  const { id } = req.params;
  try {
    const result = await passportService.createOrUpdatePassport({ passportId: id, payload: req.body });
    if (result.conflicts && result.conflicts.length) {
      return res.status(409).json({ conflicts: result.conflicts, passport: result.passport });
    }
    return res.json(result.passport);
  } catch (e) {
    console.error("patchPassport error", e);
    return res.status(500).json({ error: "Internal server error" });
  }
}

