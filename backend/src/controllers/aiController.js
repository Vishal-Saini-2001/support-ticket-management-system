const aiSummaryService = require('../services/aiSummaryService');
const aiReplyService = require('../services/aiReplyService');
const asyncHandler = require('../utils/asyncHandler');

const getDashboardSummary = asyncHandler(async (_req, res) => {
  const result = await aiSummaryService.getOrGenerateDashboardSummary();
  res.status(200).json({ data: result });
});

const suggestReply = asyncHandler(async (req, res) => {
  const result = await aiReplyService.suggestTicketReply(req.params.ticketId);
  res.status(200).json({ data: result });
});

module.exports = {
  getDashboardSummary,
  suggestReply,
};
