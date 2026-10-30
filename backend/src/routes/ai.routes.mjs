export function aiRoutes(aiController) {
  return [
    { method: 'GET', path: '/api/ai/mandi-indices', middleware: [], controller: aiController.getMandiIndices },
    { method: 'POST', path: '/api/ai/price-advice', middleware: [], controller: aiController.getMandiPriceAdvice },
    { method: 'POST', path: '/api/ai/chat', middleware: [], controller: aiController.chatWithAssistant },
    { method: 'POST', path: '/api/ai/material-spec-questions', middleware: [], controller: aiController.getSpecQuestionsPost },
    { method: 'GET', path: '/api/ai/material-spec-questions', middleware: [], controller: aiController.getSpecQuestionsGet },
  ];
}

