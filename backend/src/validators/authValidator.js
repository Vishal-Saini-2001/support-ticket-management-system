const Joi = require('joi');

const emailSchema = Joi.string()
  .trim()
  .lowercase()
  .email({ tlds: { allow: false } });

const registerSchema = {
  body: Joi.object({
    name: Joi.string().trim().min(2).max(100).required(),
    email: emailSchema.required(),
    password: Joi.string().min(6).max(128).required(),
  }),
};

const loginSchema = {
  body: Joi.object({
    email: emailSchema.required(),
    password: Joi.string().required(),
  }),
};

const forgotPasswordSchema = {
  body: Joi.object({
    email: emailSchema.required(),
  }),
};

const resetPasswordSchema = {
  body: Joi.object({
    token: Joi.string().trim().min(10).max(256).required(),
    password: Joi.string().min(6).max(128).required(),
  }),
};

module.exports = {
  registerSchema,
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
};

