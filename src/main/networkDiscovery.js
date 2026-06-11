const dgram = require('dgram');
const os = require('os');
const { v4: uuidv4 } = require('uuid');

class NetworkDiscovery {
  constructor(store, log) {
    this.store = store;
    this.log = log;
    this.port = 41234;
    this.broadcastInterval = 5000;
    this.devices = new Map();
    this.socket = null;
    this.broadcastTimer = null;
    this.cleanupTimer = null;
    this.deviceId = uuidv4();
  }

  getLocalIP() {
    const interfaces = os.networkInterfaces();
    for (const name of Object.keys(interfaces)) {
      for (const iface of interfaces[name]) {
        if (iface.family === 'IPv4' && !iface.internal) {
          return iface.address;
        }
      }
    }
    return '127.0.0.1';
  }

  getBroadcastAddress() {
    const localIP = this.getLocalIP();
    const parts = localIP.split('.');
    parts[3] = '255';
    return parts.join('.');
  }

  start() {
    return new Promise((resolve, reject) => {
      try {
        this.socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });

        this.socket.on('error', (err) => {
          this.log.error('Network discovery socket error:', err);
          this.socket.close();
        });

        this.socket.on('message', (msg, rinfo) => {
          this.handleMessage(msg, rinfo);
        });

        this.socket.on('listening', () => {
          this.socket.setBroadcast(true);
          this.log.info('Network discovery listening on port', this.port);
          this.startBroadcasting();
          this.startCleanup();
          resolve();
        });

        this.socket.bind(this.port);
      } catch (error) {
        this.log.error('Failed to start network discovery:', error);
        reject(error);
      }
    });
  }

  handleMessage(msg, rinfo) {
    try {
      const data = JSON.parse(msg.toString());
      
      if (data.type === 'presence' && data.deviceId !== this.deviceId) {
        const device = {
          id: data.deviceId,
          name: data.username,
          department: data.department,
          ip: rinfo.address,
          port: data.port || 41235,
          lastSeen: Date.now(),
          online: true
        };

        this.devices.set(data.deviceId, device);
        this.emit('device-updated', this.getDevices());
        this.log.debug('Device discovered:', device.name, 'at', device.ip);
      }
    } catch (error) {
      this.log.debug('Failed to parse discovery message:', error);
    }
  }

  broadcastPresence() {
    const message = JSON.stringify({
      type: 'presence',
      deviceId: this.deviceId,
      username: this.store.get('username'),
      department: this.store.get('department'),
      port: 41235
    });

    const broadcastAddress = this.getBroadcastAddress();
    
    this.socket.send(message, this.port, broadcastAddress, (err) => {
      if (err) {
        this.log.error('Failed to broadcast presence:', err);
      }
    });
  }

  startBroadcasting() {
    this.broadcastPresence();
    this.broadcastTimer = setInterval(() => {
      this.broadcastPresence();
    }, this.broadcastInterval);
  }

  startCleanup() {
    this.cleanupTimer = setInterval(() => {
      const now = Date.now();
      const timeout = 15000;

      for (const [deviceId, device] of this.devices.entries()) {
        if (now - device.lastSeen > timeout) {
          this.devices.delete(deviceId);
          this.emit('device-left', deviceId);
          this.log.debug('Device removed:', device.name);
        }
      }
    }, 5000);
  }

  stop() {
    if (this.broadcastTimer) {
      clearInterval(this.broadcastTimer);
    }
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
    }
    if (this.socket) {
      this.socket.close();
    }
    this.log.info('Network discovery stopped');
  }

  getDevices() {
    return Array.from(this.devices.values());
  }

  getDevice(deviceId) {
    return this.devices.get(deviceId);
  }

  getDeviceId() {
    return this.deviceId;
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

  removeListener(event, handler) {
    if (this.eventHandlers && this.eventHandlers[event]) {
      this.eventHandlers[event] = this.eventHandlers[event].filter(h => h !== handler);
    }
  }
}

module.exports = { NetworkDiscovery };
