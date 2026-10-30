import { labTestRoutes } from './lab-test.routes.mjs';
import { whatsAppRoutes } from './whatsapp.routes.mjs';
import { authRoutes } from './auth.routes.mjs';
import { datasetRoutes } from './dataset.routes.mjs';
import { actionRoutes } from './actions.routes.mjs';
import { uploadRoutes } from './uploads.routes.mjs';
import { paymentRoutes } from './payments.routes.mjs';
import { driverRoutes } from './driver.routes.mjs';
import { adminRoutes } from './admin.routes.mjs';
import { auctionsRoutes } from './auctions.routes.mjs';
import { monetizationRoutes } from './monetization.routes.mjs';
import { aiRoutes } from './ai.routes.mjs';

export function createRoutes({ authController, datasetController, actionsController, uploadsController, paymentsController, driverController, adminController, auctionsController, monetizationController, aiController, labTestController, whatsAppController, requireAuth, systemController }) {
  return [
    { method: 'GET', path: '/api/health', middleware: [], controller: systemController.health },
    ...authRoutes(authController),
    ...datasetRoutes(datasetController, requireAuth),
    ...actionRoutes(actionsController, requireAuth),
    ...uploadRoutes(uploadsController, requireAuth),
    ...paymentRoutes(paymentsController),
    ...(driverController ? driverRoutes(driverController) : []),
    ...(aiController ? aiRoutes(aiController) : []),
    ...(labTestController ? labTestRoutes(labTestController, requireAuth) : []),
    ...(whatsAppController ? whatsAppRoutes(whatsAppController) : []),
    ...adminRoutes(adminController, requireAuth),
    ...auctionsRoutes(auctionsController, requireAuth),
    ...monetizationRoutes(monetizationController, requireAuth),
    { method: '*', path: '/api/*', middleware: [requireAuth], controller: () => false },
  ];
}
