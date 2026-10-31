import * as passportController from "../controllers/passport.controller.mjs";

export function aiRoutes(aiController) {
  return [
    { method: 'GET', path: '/api/ai/mandi-indices', middleware: [], controller: aiController.getMandiIndices },
    { method: 'POST', path: '/api/ai/price-advice', middleware: [], controller: aiController.getMandiPriceAdvice },
    { method: 'POST', path: '/api/ai/chat', middleware: [], controller: aiController.chatWithAssistant },
    { method: 'POST', path: '/api/ai/material-spec-questions', middleware: [], controller: aiController.getSpecQuestionsPost },
    { method: 'GET', path: '/api/ai/material-spec-questions', middleware: [], controller: aiController.getSpecQuestionsGet },
    { method: 'POST', path: '/api/ai/analyze-material', middleware: [], controller: aiController.analyzeMaterial },
    // New endpoint for Material Passport analysis
    { method: 'POST', path: '/api/ai/passport-analyze', middleware: [], controller: aiController.analyzePassport },
    { method: 'POST', path: '/api/passport', middleware: [], controller: passportController.createPassport },
    { method: 'PATCH', path: '/api/passport/:id', middleware: [], controller: passportController.patchPassport }
  ];
}
  return [
    { method: 'GET', path: '/api/ai/mandi-indices', middleware: [], controller: aiController.getMandiIndices },
    { method: 'POST', path: '/api/ai/price-advice', middleware: [], controller: aiController.getMandiPriceAdvice },
    { method: 'POST', path: '/api/ai/chat', middleware: [], controller: aiController.chatWithAssistant },
    { method: 'POST', path: '/api/ai/material-spec-questions', middleware: [], controller: aiController.getSpecQuestionsPost },
    { method: 'GET', path: '/api/ai/material-spec-questions', middleware: [], controller: aiController.getSpecQuestionsGet },
    { method: 'POST', path: '/api/ai/analyze-material', middleware: [], controller: aiController.analyzeMaterial },
  ];
}
