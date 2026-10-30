export function labTestRoutes(controller, requireAuth) {
  return [
    { method: 'GET', path: '/api/lab-test/partner-labs', middleware: [], controller: controller.getPartnerLabs },
    { method: 'GET', path: '/api/lab-test/:materialId', middleware: [], controller: controller.getStatus },
    { method: 'POST', path: '/api/lab-test/request-pickup', middleware: [requireAuth], controller: controller.requestPickup },
    { method: 'POST', path: '/api/lab-test/complete-demo', middleware: [requireAuth], controller: controller.completeDemo },
  ];
}

