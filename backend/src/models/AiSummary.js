const mongoose = require('mongoose');

const aiSummarySectionSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      enum: ['needs_attention', 'recent_activity', 'resolution_overview', 'overall_workload'],
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    items: {
      type: [String],
      default: [],
    },
  },
  { _id: false }
);

const aiSummaryContentSchema = new mongoose.Schema(
  {
    isEmpty: { type: Boolean, default: false },
    sections: { type: [aiSummarySectionSchema], default: [] },
  },
  { _id: false }
);

const aiSummarySchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      index: true,
      default: 'admin-dashboard',
    },
    summary: {
      type: aiSummaryContentSchema,
      default: null,
    },
    model: {
      type: String,
      default: null,
    },
    generatedAt: {
      type: Date,
      default: null,
    },
    dataVersion: {
      type: Number,
      default: 0,
    },
    generatedForVersion: {
      type: Number,
      default: -1,
    },
    isStale: {
      type: Boolean,
      default: true,
    },
    status: {
      type: String,
      enum: ['idle', 'generating', 'ready', 'failed'],
      default: 'idle',
    },
    generatingStartedAt: {
      type: Date,
      default: null,
    },
    generatingVersion: {
      type: Number,
      default: null,
    },
    lastInvalidatedAt: {
      type: Date,
      default: null,
    },
    lastError: {
      type: String,
      default: null,
    },
    lastFailedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

const AiSummary = mongoose.model('AiSummary', aiSummarySchema);

module.exports = AiSummary;
