const EVENTS = require('../events');
const { markDashboardSummaryStale } = require('../../services/aiSummaryService');

async function handleInvalidate(eventName) {
  try {
    await markDashboardSummaryStale();
  } catch (error) {
    console.error(`[AiSummaryListener] Failed to mark summary stale after ${eventName}:`, error);
  }
}

function registerAiSummaryListeners(eventBus) {
  const invalidatingEvents = [
    EVENTS.TICKET_CREATED,
    EVENTS.TICKET_UPDATED,
    EVENTS.TICKET_STATUS_CHANGED,
    EVENTS.TICKET_DELETED,
    EVENTS.COMMENT_ADDED,
  ];

  for (const eventName of invalidatingEvents) {
    eventBus.on(eventName, () => {
      void handleInvalidate(eventName);
    });
  }
}

module.exports = registerAiSummaryListeners;
