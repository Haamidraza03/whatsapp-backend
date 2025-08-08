const express = require('express');
const mongoose = require('mongoose');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
require('dotenv').config(); // Load environment variables

const processPayloads = require('./utils/payloadProcessor');
const messageRoutes = require('./routes/messageRoutes');

const app = express();
const server = http.createServer(app);

// Initialize Socket.IO
const io = new Server(server, {
  cors: {
    origin: process.env.CORS_ORIGIN, // Allow requests from your frontend origin
    methods: ["GET", "POST"]
  }
});

// Middleware
app.use(cors({
  origin: process.env.CORS_ORIGIN // Allow requests from your frontend origin
}));
app.use(express.json()); // For parsing application/json

// Connect to MongoDB
mongoose.connect(process.env.MONGO_URI)
  .then(() => {
    console.log('Connected to MongoDB Atlas');
    // Process payloads after successful DB connection
    // This will run once when the server starts.
    // In a real scenario, this would be triggered by actual webhooks.
    processPayloads(io);
  })
  .catch(err => console.error('MongoDB connection error:', err));

// API Routes
app.use('/api', messageRoutes(io)); // Pass io to messageRoutes

// Basic route
app.get('/', (req, res) => {
  res.send('WhatsApp Clone Backend is running!');
});

// Socket.IO connection handler
io.on('connection', (socket) => {
  console.log('A user connected via WebSocket');

  socket.on('disconnect', () => {
    console.log('User disconnected from WebSocket');
  });
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
