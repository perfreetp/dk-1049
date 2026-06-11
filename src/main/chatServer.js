const WebSocket = require('ws');
const { v4: uuidv4 } = require('uuid');
const Store = require('electron-store');

class ChatServer {
  constructor(store, log, networkDiscovery) {
    this.store = store;
    this.log = log;
    this.networkDiscovery = networkDiscovery;
    this.port = 41235;
    this.wss = null;
    this.clients = new Map();
    this.messages = new Map();
    this.announcements = [];
    this.pendingAnnouncements = new Map();
  }

  start() {
    return new Promise((resolve, reject) => {
      try {
        this.wss = new WebSocket.Server({ port: this.port });

        this.wss.on('connection', (ws, req) => {
          const clientId = uuidv4();
          this.clients.set(clientId, {
            ws,
            id: clientId,
            deviceId: null,
            username: null,
            address: req.socket.remoteAddress
          });

          this.log.info('Client connected:', clientId);

          ws.on('message', (data) => {
            this.handleMessage(clientId, data);
          });

          ws.on('close', () => {
            this.handleDisconnect(clientId);
          });

          ws.on('error', (error) => {
            this.log.error('WebSocket error:', error);
          });
        });

        this.wss.on('error', (error) => {
          this.log.error('WebSocket server error:', error);
        });

        this.wss.on('listening', () => {
          this.log.info('Chat server listening on port', this.port);
          resolve();
        });

        setInterval(() => {
          this.cleanupExpiredAnnouncements();
        }, 60000);

      } catch (error) {
        this.log.error('Failed to start chat server:', error);
        reject(error);
      }
    });
  }

  handleMessage(clientId, data) {
    try {
      const message = JSON.parse(data.toString());
      const client = this.clients.get(clientId);

      switch (message.type) {
        case 'auth':
          client.deviceId = message.deviceId;
          client.username = message.username;
          client.department = message.department;
          this.log.info('Client authenticated:', client.username);
          this.sendToClient(clientId, { type: 'auth-success', clientId });
          break;

        case 'chat':
          this.handleChatMessage(clientId, message);
          break;

        case 'broadcast':
          this.handleBroadcastMessage(clientId, message);
          break;

        case 'ack':
          this.handleAcknowledgment(clientId, message);
          break;

        case 'read':
          this.handleReadReceipt(clientId, message);
          break;

        default:
          this.log.warn('Unknown message type:', message.type);
      }
    } catch (error) {
      this.log.error('Error handling message:', error);
    }
  }

  handleChatMessage(clientId, message) {
    const client = this.clients.get(clientId);
    const chatMessage = {
      id: uuidv4(),
      senderId: client.deviceId,
      senderName: client.username,
      targetId: message.targetId,
      content: message.content,
      type: message.messageType || 'text',
      timestamp: Date.now(),
      readBy: [client.deviceId],
      mentions: message.mentions || []
    };

    const roomId = this.getRoomId(client.deviceId, message.targetId);
    if (!this.messages.has(roomId)) {
      this.messages.set(roomId, []);
    }
    this.messages.get(roomId).push(chatMessage);

    if (message.targetId === 'broadcast') {
      this.broadcastToAll(chatMessage);
    } else {
      const targetClient = this.findClientByDeviceId(message.targetId);
      if (targetClient) {
        this.sendToClient(targetClient.id, {
          type: 'message',
          message: chatMessage
        });
      }
    }

    this.sendToClient(clientId, {
      type: 'message-sent',
      message: chatMessage
    });

    if (message.mentions && message.mentions.length > 0) {
      message.mentions.forEach(mentionedId => {
        const mentionedClient = this.findClientByDeviceId(mentionedId);
        if (mentionedClient) {
          this.sendToClient(mentionedClient.id, {
            type: 'mention',
            message: chatMessage
          });
        }
      });
    }

    this.emit('message-received', chatMessage);
  }

  handleBroadcastMessage(clientId, message) {
    const client = this.clients.get(clientId);
    const chatMessage = {
      id: uuidv4(),
      senderId: client.deviceId,
      senderName: client.username,
      targetId: 'broadcast',
      content: message.content,
      type: message.messageType || 'text',
      timestamp: Date.now(),
      readBy: [client.deviceId],
      mentions: []
    };

    if (!this.messages.has('broadcast')) {
      this.messages.set('broadcast', []);
    }
    this.messages.get('broadcast').push(chatMessage);

    this.broadcastToAll(chatMessage);
    this.emit('message-received', chatMessage);
  }

  handleAcknowledgment(clientId, message) {
    const client = this.clients.get(clientId);
    const { announcementId } = message;

    if (this.pendingAnnouncements.has(announcementId)) {
      const announcement = this.pendingAnnouncements.get(announcementId);
      if (!announcement.acknowledgedBy) {
        announcement.acknowledgedBy = [];
      }
      announcement.acknowledgedBy.push({
        deviceId: client.deviceId,
        username: client.username,
        timestamp: Date.now()
      });

      this.sendToClient(clientId, {
        type: 'ack-success',
        announcementId
      });
    }
  }

  handleReadReceipt(clientId, message) {
    const client = this.clients.get(clientId);
    const { messageId } = message;

    for (const [roomId, messages] of this.messages.entries()) {
      const msg = messages.find(m => m.id === messageId);
      if (msg && !msg.readBy.includes(client.deviceId)) {
        msg.readBy.push(client.deviceId);
      }
    }
  }

  handleDisconnect(clientId) {
    const client = this.clients.get(clientId);
    this.clients.delete(clientId);
    this.log.info('Client disconnected:', client?.username);
  }

  sendToClient(clientId, data) {
    const client = this.clients.get(clientId);
    if (client && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(JSON.stringify(data));
    }
  }

  broadcastToAll(data) {
    const message = JSON.stringify(data);
    this.clients.forEach(client => {
      if (client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(message);
      }
    });
  }

  findClientByDeviceId(deviceId) {
    for (const client of this.clients.values()) {
      if (client.deviceId === deviceId) {
        return client;
      }
    }
    return null;
  }

  getRoomId(deviceId1, deviceId2) {
    return [deviceId1, deviceId2].sort().join('-');
  }

  sendMessage(targetId, content, type = 'text') {
    const message = {
      type: 'chat',
      targetId,
      content,
      messageType: type
    };

    const clientId = Array.from(this.clients.keys())[0];
    if (clientId) {
      this.handleChatMessage(clientId, message);
      return { success: true };
    }
    return { success: false };
  }

  broadcastMessage(content, type = 'text') {
    const clientId = Array.from(this.clients.keys())[0];
    if (clientId) {
      this.handleBroadcastMessage(clientId, {
        content,
        messageType: type
      });
      return { success: true };
    }
    return { success: false };
  }

  getMessages(roomId) {
    return this.messages.get(roomId) || [];
  }

  markAsRead(messageId) {
    for (const [roomId, messages] of this.messages.entries()) {
      const msg = messages.find(m => m.id === messageId);
      if (msg) {
        const client = Array.from(this.clients.values())[0];
        if (client && !msg.readBy.includes(client.deviceId)) {
          msg.readBy.push(client.deviceId);
        }
        return { success: true };
      }
    }
    return { success: false };
  }

  searchMessages(query) {
    const results = [];
    const lowerQuery = query.toLowerCase();

    for (const [roomId, messages] of this.messages.entries()) {
      for (const msg of messages) {
        if (msg.content.toLowerCase().includes(lowerQuery)) {
          results.push(msg);
        }
      }
    }

    return results.sort((a, b) => b.timestamp - a.timestamp);
  }

  createAnnouncement({ title, content, priority, expiresAt, requireReceipt }) {
    const announcement = {
      id: uuidv4(),
      title,
      content,
      priority: priority || 'normal',
      expiresAt: expiresAt ? new Date(expiresAt).getTime() : null,
      requireReceipt: requireReceipt || false,
      createdBy: this.networkDiscovery.getDeviceId(),
      createdAt: Date.now(),
      acknowledgedBy: []
    };

    this.announcements.push(announcement);
    this.pendingAnnouncements.set(announcement.id, announcement);

    this.broadcastToAll({
      type: 'announcement',
      announcement
    });

    this.emit('announcement-received', announcement);
    return announcement;
  }

  acknowledgeAnnouncement(announcementId) {
    const announcement = this.pendingAnnouncements.get(announcementId);
    if (announcement) {
      return { success: true, announcement };
    }
    return { success: false };
  }

  getAnnouncements() {
    return this.announcements.filter(a => {
      if (a.expiresAt && a.expiresAt < Date.now()) {
        return false;
      }
      return true;
    });
  }

  getUnreadAnnouncements() {
    const client = Array.from(this.clients.values())[0];
    if (!client) return [];

    return this.announcements.filter(a => {
      if (a.expiresAt && a.expiresAt < Date.now()) {
        return false;
      }
      if (a.requireReceipt) {
        return !a.acknowledgedBy.some(ack => ack.deviceId === client.deviceId);
      }
      return false;
    });
  }

  cleanupExpiredAnnouncements() {
    const now = Date.now();
    this.announcements = this.announcements.filter(a => {
      if (a.expiresAt && a.expiresAt < now) {
        this.pendingAnnouncements.delete(a.id);
        return false;
      }
      return true;
    });
  }

  stop() {
    if (this.wss) {
      this.wss.close();
    }
    this.log.info('Chat server stopped');
  }

  emit(event, data) {
    if (this.eventHandlers && this.eventHandlers[event]) {
      this.eventHandlers[event].forEach(handler => handler(data));
    }
  }

  on(event, handler) {
    if (!this.eventHandlers) {
      this.eventHandlers = {};
    }
    if (!this.eventHandlers[event]) {
      this.eventHandlers[event] = [];
    }
    this.eventHandlers[event].push(handler);
  }
}

module.exports = { ChatServer };
