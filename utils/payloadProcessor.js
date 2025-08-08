const fs = require('fs');
const path = require('path');
const Message = require('../models/Message');
const mongoose = require('mongoose');
require('dotenv').config(); // Load environment variables

const processPayloads = async (io) => {
  const payloadsDir = path.join(__dirname, './payloads'); // Adjust path if needed

  if (!fs.existsSync(payloadsDir)) {
    console.error(`Payloads directory not found: ${payloadsDir}`);
    return;
  }

  const files = fs.readdirSync(payloadsDir).filter(file => file.endsWith('.json'));

  for (const file of files) {
    const filePath = path.join(payloadsDir, file);
    const rawData = fs.readFileSync(filePath);
    const payload = JSON.parse(rawData);

    try {
      const changes = payload.metaData.entry[0].changes[0].value;

      if (changes.messages && changes.messages.length > 0) {
        const msg = changes.messages[0];
        const senderWaId = msg.from;
        const recipientWaId = changes.metadata.display_phone_number;
        const senderName = changes.contacts[0]?.profile?.name || 'Unknown';
        const messageBody = msg.text?.body || '';
        const timestamp = new Date(parseInt(msg.timestamp) * 1000); // Convert to milliseconds

        // Determine direction
        const direction = (senderWaId === recipientWaId) ? 'outbound' : 'inbound';

        // For API messages, the 'from' field is the business number, so it's outbound
        // For user messages, the 'from' field is the user's number, so it's inbound
        // We need to differentiate based on who sent the message relative to the business number
        const isOutboundFromBusiness = msg.from === changes.metadata.display_phone_number;
        const finalDirection = isOutboundFromBusiness ? 'outbound' : 'inbound';


        // Determine conversation ID (using a simple combination of both numbers)
        const numbers = [senderWaId, recipientWaId].sort();
        const conversationId = `${numbers[0]}-${numbers[1]}`;

        const messageData = {
          messageId: msg.id,
          conversationId: conversationId,
          senderWaId: senderWaId,
          senderName: senderName,
          recipientWaId: recipientWaId,
          body: messageBody,
          timestamp: timestamp,
          direction: finalDirection,
          status: finalDirection === 'outbound' ? 'pending' : 'received' // Initial status for inbound
        };

        // Insert or update message
        await Message.findOneAndUpdate(
          { messageId: messageData.messageId },
          { $set: messageData },
          { upsert: true, new: true } // upsert: create if not exists, new: return the updated doc
        );
        console.log(`Processed message: ${messageData.messageId}`);
        io.emit('messageUpdate', messageData); // Emit real-time update
      } else if (changes.statuses && changes.statuses.length > 0) {
        const status = changes.statuses[0];
        const messageIdToUpdate = status.id || status.meta_msg_id; // Use id or meta_msg_id
        const newStatus = status.status;
        const recipientId = status.recipient_id;
        const timestamp = new Date(parseInt(status.timestamp) * 1000);

        const updatedMessage = await Message.findOneAndUpdate(
          { messageId: messageIdToUpdate },
          { $set: { status: newStatus, updatedAt: timestamp } },
          { new: true }
        );

        if (updatedMessage) {
          console.log(`Updated status for message ${messageIdToUpdate} to ${newStatus}`);
          io.emit('statusUpdate', { messageId: messageIdToUpdate, status: newStatus, conversationId: updatedMessage.conversationId }); // Emit real-time update
        } else {
          console.warn(`Message with ID ${messageIdToUpdate} not found for status update.`);
        }
      }
    } catch (error) {
      console.error(`Error processing file ${file}:`, error.message);
    }
  }
  console.log('All payloads processed.');
};

module.exports = processPayloads;
