const Message = require('../models/Message');

// Get all conversations
exports.getConversations = async (req, res) => {
  try {
    // Aggregate to get the last message for each conversation and group by conversationId
    const conversations = await Message.aggregate([
      {
        $sort: { timestamp: -1 } // Sort by timestamp descending to get the latest message first
      },
      {
        $group: {
          _id: "$conversationId", // Group by conversationId
          lastMessage: { $first: "$$ROOT" }, // Get the first document in each group (which is the latest message)
          participant1WaId: { $first: "$senderWaId" }, // Assuming sender of first message is one participant
          participant2WaId: { $first: "$recipientWaId" }, // Assuming recipient of first message is other participant
          participant1Name: { $first: "$senderName" } // Assuming sender of first message is one participant
        }
      },
      {
        $project: {
          _id: 0, // Exclude _id
          conversationId: "$_id",
          lastMessage: "$lastMessage.body",
          lastMessageTimestamp: "$lastMessage.timestamp",
          lastMessageDirection: "$lastMessage.direction",
          lastMessageStatus: "$lastMessage.status",
          participant1WaId: 1,
          participant2WaId: 1,
          participant1Name: 1,
          otherParticipantWaId: {
            $cond: {
              if: { $eq: ["$participant1WaId", "918329446654"] }, // Assuming business number
              then: "$participant2WaId",
              else: "$participant1WaId"
            }
          },
          otherParticipantName: {
            $cond: {
              if: { $eq: ["$participant1WaId", "918329446654"] }, // Assuming business number
              then: { $first: "$lastMessage.contacts.profile.name" }, // This might not be reliable, better to store name with message
              else: "$participant1Name"
            }
          }
        }
      },
      {
        $sort: { lastMessageTimestamp: -1 } // Sort conversations by latest message timestamp
      }
    ]);

    // Refine participant names and numbers for display
    const refinedConversations = await Promise.all(conversations.map(async (conv) => {
      // Find a message from the other participant to get their name
      const otherParticipantMessage = await Message.findOne({
        conversationId: conv.conversationId,
        $or: [
          { senderWaId: conv.otherParticipantWaId },
          { recipientWaId: conv.otherParticipantWaId }
        ]
      }).sort({ timestamp: -1 }); // Get the latest message involving the other participant

      let displayParticipantName = "Unknown";
      if (otherParticipantMessage) {
        // If the other participant sent the message, use their senderName
        if (otherParticipantMessage.senderWaId === conv.otherParticipantWaId) {
          displayParticipantName = otherParticipantMessage.senderName;
        } else {
          // If the other participant received the message, try to find their name from contacts if available
          // This part is tricky as contact info is only in inbound messages.
          // For simplicity, we'll rely on senderName from inbound messages.
          // A more robust solution would be to store contact names separately.
          const inboundMessageFromOther = await Message.findOne({
            conversationId: conv.conversationId,
            senderWaId: conv.otherParticipantWaId,
            direction: 'inbound'
          });
          if (inboundMessageFromOther) {
            displayParticipantName = inboundMessageFromOther.senderName;
          }
        }
      }

      return {
        conversationId: conv.conversationId,
        lastMessage: conv.lastMessage,
        lastMessageTimestamp: conv.lastMessageTimestamp,
        lastMessageDirection: conv.lastMessageDirection,
        lastMessageStatus: conv.lastMessageStatus,
        otherParticipantWaId: conv.otherParticipantWaId,
        otherParticipantName: displayParticipantName
      };
    }));

    res.json(refinedConversations);
  } catch (error) {
    console.error('Error fetching conversations:', error);
    res.status(500).json({ message: 'Server error' });
  }
};


// Get messages for a specific conversation
exports.getConversationMessages = async (req, res) => {
  try {
    const { conversationId } = req.params;
    const messages = await Message.find({ conversationId }).sort({ timestamp: 1 });
    res.json(messages);
  } catch (error) {
    console.error('Error fetching conversation messages:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// Send a new message (for demo/storage only)
exports.sendMessage = async (req, res, io) => {
  try {
    const { conversationId, recipientWaId, body } = req.body;

    // Assuming the business number is '918329446654'
    const businessNumber = '918329446654';
    const newMessageId = `demo-msg-${Date.now()}-${Math.random().toString(36).substring(2, 15)}`;

    const newMessage = new Message({
      messageId: newMessageId,
      conversationId: conversationId,
      senderWaId: businessNumber,
      senderName: 'Your Business', // Or a dynamic name
      recipientWaId: recipientWaId,
      body: body,
      timestamp: new Date(),
      direction: 'outbound',
      status: 'sent' // Initial status for demo sent messages
    });

    await newMessage.save();
    io.emit('messageUpdate', newMessage); // Emit real-time update
    res.status(201).json(newMessage);
  } catch (error) {
    console.error('Error sending message:', error);
    res.status(500).json({ message: 'Server error' });
  }
};
