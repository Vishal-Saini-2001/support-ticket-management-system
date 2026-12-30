const Joi = require('joi');
const { objectIdSchema } = require('./ticketValidator');

const suggestReplyParamSchema = {
  params: Joi.object({
    ticketId: objectIdSchema.required(),
  }),
};

module.exports = {
  suggestReplyParamSchema,
};
