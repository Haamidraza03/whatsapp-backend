const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema({
  messageId: { type: String, required: true, unique: true }, // Unique ID for the message
  conversationId: { type: String, required: true }, // Group messages by conversation
  senderWaId: { type: String, required: true },
  senderName: { type: String, required: true },
  recipientWaId: { type: String, required: true },
  body: { type: String, required: true },
  timestamp: { type: Date, required: true },
  direction: { type: String, enum: ['inbound', 'outbound'], required: true }, // 'inbound' for user, 'outbound' for API
  status: { type: String, enum: ['sent', 'delivered', 'read', 'pending'], default: 'pending' }, // For outbound messages
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

// Update updatedAt on save
messageSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  next();
});

module.exports = mongoose.model('Processed_Messages', messageSchema);
