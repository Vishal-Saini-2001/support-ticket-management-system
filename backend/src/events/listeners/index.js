const eventBus = require('../eventBus');
const registerActivityListeners = require('./activityListener');
const registerNotificationListeners = require('./notificationListener');
const registerAiSummaryListeners = require('./aiSummaryListener');

let isRegistered = false;

function registerEventListeners() {
  if (isRegistered) {
    return;
  }
  registerActivityListeners(eventBus);
  registerNotificationListeners(eventBus);
  registerAiSummaryListeners(eventBus);
  isRegistered = true;
}

module.exports = registerEventListeners;

