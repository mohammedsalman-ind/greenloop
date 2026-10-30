export function driverRoutes(driverController) {
  return [
    { method: 'GET', path: '/api/driver/:token', middleware: [], controller: driverController.getTrip },
    { method: 'GET', path: '/api/driver/:token/eway-bill', middleware: [], controller: driverController.getEWayBill },
    { method: 'POST', path: '/api/driver/:token/weighbridge', middleware: [], controller: driverController.submitWeighbridge },
    { method: 'POST', path: '/api/driver/:token/tipping-inspection', middleware: [], controller: driverController.submitTippingInspection },
    { method: 'POST', path: '/api/driver/:token/gate-queue', middleware: [], controller: driverController.updateGateQueue },
  ];
}
