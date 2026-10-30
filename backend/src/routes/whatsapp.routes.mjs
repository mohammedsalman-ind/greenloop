export function whatsAppRoutes(whatsAppController) {
  return [
    { method: 'POST', path: '/api/whatsapp/send', middleware: [], controller: whatsAppController.sendMessage },
    { method: 'POST', path: '/api/whatsapp/webhook', middleware: [], controller: whatsAppController.webhook },
    { method: 'GET', path: '/api/whatsapp/webhook', middleware: [], controller: whatsAppController.webhook },
  ];
}
