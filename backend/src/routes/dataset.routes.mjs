export function datasetRoutes(datasetController, requireAuth) {
  return [
    { method: 'GET', path: '/api/dataset', middleware: [requireAuth], controller: datasetController.get },
    { method: 'GET', path: '/api/orders', middleware: [requireAuth], controller: datasetController.getOrders },
    { method: 'GET', path: '/api/materials', middleware: [requireAuth], controller: datasetController.getMaterials },
    { method: 'PATCH', path: '/api/profile', middleware: [requireAuth], controller: datasetController.updateProfile },
    { method: 'POST', path: '/api/landed-cost', middleware: [requireAuth], controller: datasetController.landedCost },
    { method: 'POST', path: '/api/orders/:id/weighbridge-auto-settle', middleware: [requireAuth], controller: datasetController.weighbridgeAutoSettle },
  ];
}
