const express = require('express');
const aiController = require('../controllers/aiController');
const auth = require('../middlewares/auth');
const authorize = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { suggestReplyParamSchema } = require('../validators/aiValidator');

const router = express.Router();

// Every AI endpoint is strictly limited to authenticated administrators.
router.use(auth, authorize('admin'));

router.post('/dashboard-summary', aiController.getDashboardSummary);

router.post(
  '/tickets/:ticketId/suggest-reply',
  validate(suggestReplyParamSchema),
  aiController.suggestReply
);

module.exports = router;
