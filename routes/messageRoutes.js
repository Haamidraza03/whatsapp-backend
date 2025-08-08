const express = require('express');
const router = express.Router();
const messageController = require('../controllers/messageController');

module.exports = (io) => { // Pass io instance to routes
  router.get('/conversations', messageController.getConversations);
  router.get('/conversations/:conversationId/messages', messageController.getConversationMessages);
  router.post('/messages', (req, res) => messageController.sendMessage(req, res, io)); // Pass io to controller
  return router;
};
