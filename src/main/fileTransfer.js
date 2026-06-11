const net = require('net');
const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const crypto = require('crypto');

class FileTransfer {
  constructor(store, log, networkDiscovery) {
    this.store = store;
    this.log = log;
    this.networkDiscovery = networkDiscovery;
    this.port = 41236;
    this.server = null;
    this.transfers = new Map();
    this.pendingTransfers = new Map();
    this.transferHistory = [];
    this.chunkSize = 64 * 1024;
    this.maxConcurrentTransfers = 3;
  }

  start() {
    return new Promise((resolve, reject) => {
      try {
        this.server = net.createServer((socket) => {
          this.handleConnection(socket);
        });

        this.server.on('error', (err) => {
          this.log.error('File transfer server error:', err);
        });

        this.server.listen(this.port, () => {
          this.log.info('File transfer server listening on port', this.port);
          resolve();
        });
      } catch (error) {
        this.log.error('Failed to start file transfer server:', error);
        reject(error);
      }
    });
  }

  handleConnection(socket) {
    let buffer = Buffer.alloc(0);
    let headerParsed = false;
    let header = null;
    let fileHandle = null;
    let transferId = null;
    let bytesReceived = 0;

    socket.on('data', async (data) => {
      buffer = Buffer.concat([buffer, data]);

      if (!headerParsed) {
        const headerEnd = buffer.indexOf('\n');
        if (headerEnd !== -1) {
          try {
            header = JSON.parse(buffer.slice(0, headerEnd).toString());
            buffer = buffer.slice(headerEnd + 1);
            headerParsed = true;
            transferId = header.transferId;

            const existingTransfer = this.transfers.get(transferId);
            if (existingTransfer && existingTransfer.status === 'paused') {
              fileHandle = await this.openFile(header.fileName, header.fileSize, existingTransfer.bytesTransferred);
              bytesReceived = existingTransfer.bytesTransferred;
              socket.write(JSON.stringify({ status: 'resume', position: bytesReceived }) + '\n');
            } else {
              fileHandle = await this.openFile(header.fileName, header.fileSize, 0);
              bytesReceived = 0;
              this.transfers.set(transferId, {
                id: transferId,
                fileName: header.fileName,
                fileSize: header.fileSize,
                senderId: header.senderId,
                senderName: header.senderName,
                receiverId: header.receiverId,
                direction: 'download',
                status: 'in-progress',
                bytesTransferred: 0,
                startTime: Date.now(),
                speed: 0
              });
              socket.write(JSON.stringify({ status: 'ready' }) + '\n');
            }
          } catch (error) {
            this.log.error('Failed to parse transfer header:', error);
            socket.end();
          }
        }
      } else {
        if (fileHandle) {
          try {
            fs.writeSync(fileHandle, buffer);
            bytesReceived += buffer.length;
            buffer = Buffer.alloc(0);

            const transfer = this.transfers.get(transferId);
            if (transfer) {
              transfer.bytesTransferred = bytesReceived;
              const elapsed = (Date.now() - transfer.startTime) / 1000;
              transfer.speed = elapsed > 0 ? bytesReceived / elapsed : 0;
              this.emit('transfer-progress', {
                transferId,
                bytesTransferred: bytesReceived,
                totalSize: header.fileSize,
                speed: transfer.speed,
                progress: (bytesReceived / header.fileSize) * 100
              });
            }

            if (bytesReceived >= header.fileSize) {
              if (fileHandle) {
                fs.closeSync(fileHandle);
                fileHandle = null;
              }

              const transfer = this.transfers.get(transferId);
              if (transfer) {
                transfer.status = 'completed';
                transfer.endTime = Date.now();

                this.addToHistory(transfer);

                this.emit('transfer-complete', {
                  transferId,
                  success: true,
                  fileName: header.fileName,
                  fileSize: header.fileSize,
                  savePath: header.savePath
                });
              }

              socket.end();
            }
          } catch (error) {
            this.log.error('Error writing file:', error);
            if (fileHandle) {
              fs.closeSync(fileHandle);
            }
            socket.end();
          }
        }
      }
    });

    socket.on('error', (err) => {
      this.log.error('Socket error:', err);
      if (fileHandle) {
        fs.closeSync(fileHandle);
      }
    });

    socket.on('close', () => {
      if (fileHandle) {
        try {
          fs.closeSync(fileHandle);
        } catch (e) {
          // File already closed
        }
      }
    });
  }

  async openFile(fileName, fileSize, startPosition = 0) {
    const savePath = this.store.get('savePath');
    const fullPath = path.join(savePath, fileName);
    
    try {
      if (startPosition > 0 && fs.existsSync(fullPath)) {
        return fs.openSync(fullPath, 'r+');
      }
      return fs.openSync(fullPath, 'w');
    } catch (error) {
      this.log.error('Failed to open file:', error);
      throw error;
    }
  }

  async sendFile(targetId, filePath) {
    try {
      const fileName = path.basename(filePath);
      const fileSize = fs.statSync(filePath).size;
      const transferId = uuidv4();

      const transfer = {
        id: transferId,
        fileName,
        fileSize,
        filePath,
        senderId: this.networkDiscovery.getDeviceId(),
        senderName: this.store.get('username'),
        receiverId: targetId,
        direction: 'upload',
        status: 'pending',
        bytesTransferred: 0,
        startTime: null,
        speed: 0
      };

      this.transfers.set(transferId, transfer);

      const targetDevice = this.networkDiscovery.getDevice(targetId);
      if (!targetDevice) {
        return { success: false, error: 'Device not found' };
      }

      const socket = new net.Socket();
      
      return new Promise((resolve, reject) => {
        socket.connect(targetDevice.port || 41236, targetDevice.ip, () => {
          const header = JSON.stringify({
            transferId,
            fileName,
            fileSize,
            senderId: transfer.senderId,
            senderName: transfer.senderName,
            receiverId: targetId,
            savePath: this.store.get('savePath')
          });

          socket.write(header + '\n');

          transfer.status = 'in-progress';
          transfer.startTime = Date.now();

          const readStream = fs.createReadStream(filePath, {
            highWaterMark: this.chunkSize
          });

          let lastEmit = Date.now();
          let bytesSent = 0;

          readStream.on('data', (chunk) => {
            if (socket.writable) {
              const canWrite = socket.write(chunk);
              bytesSent += chunk.length;
              transfer.bytesTransferred = bytesSent;

              const now = Date.now();
              if (now - lastEmit > 500) {
                const elapsed = (now - transfer.startTime) / 1000;
                transfer.speed = elapsed > 0 ? bytesSent / elapsed : 0;
                
                this.emit('transfer-progress', {
                  transferId,
                  bytesTransferred: bytesSent,
                  totalSize: fileSize,
                  speed: transfer.speed,
                  progress: (bytesSent / fileSize) * 100
                });
                lastEmit = now;
              }
            }
          });

          readStream.on('end', () => {
            socket.end();
          });

          readStream.on('error', (err) => {
            this.log.error('Read stream error:', err);
            transfer.status = 'failed';
            socket.end();
            reject(err);
          });
        });

        socket.on('close', () => {
          if (transfer.status === 'in-progress') {
            transfer.status = 'completed';
            transfer.endTime = Date.now();
            this.addToHistory(transfer);
            
            this.emit('transfer-complete', {
              transferId,
              success: true,
              fileName,
              fileSize
            });
          }
          resolve({ success: true, transferId });
        });

        socket.on('error', (err) => {
          this.log.error('Transfer socket error:', err);
          transfer.status = 'failed';
          reject(err);
        });
      });
    } catch (error) {
      this.log.error('Failed to send file:', error);
      return { success: false, error: error.message };
    }
  }

  async broadcastFile(filePath) {
    const devices = this.networkDiscovery.getDevices();
    const results = [];

    for (const device of devices) {
      try {
        const result = await this.sendFile(device.id, filePath);
        results.push({ deviceId: device.id, result });
      } catch (error) {
        results.push({ deviceId: device.id, error: error.message });
      }
    }

    return results;
  }

  async acceptFile(transferId, savePath) {
    const transfer = this.pendingTransfers.get(transferId);
    if (!transfer) {
      return { success: false, error: 'Transfer not found' };
    }

    this.pendingTransfers.delete(transferId);
    return { success: true };
  }

  rejectFile(transferId) {
    const transfer = this.pendingTransfers.get(transferId);
    if (transfer) {
      this.pendingTransfers.delete(transferId);
      return { success: true };
    }
    return { success: false };
  }

  getTransferStatus(transferId) {
    return this.transfers.get(transferId);
  }

  getPendingTransfers() {
    return Array.from(this.pendingTransfers.values());
  }

  handleFileDrop(filePaths) {
    const results = [];
    
    for (const filePath of filePaths) {
      try {
        const stats = fs.statSync(filePath);
        if (stats.isDirectory()) {
          const files = this.getFilesRecursively(filePath);
          results.push(...files);
        } else {
          results.push({
            path: filePath,
            name: path.basename(filePath),
            size: stats.size,
            type: 'file'
          });
        }
      } catch (error) {
        this.log.error('Error processing dropped file:', error);
      }
    }

    return results;
  }

  getFilesRecursively(dirPath) {
    const results = [];
    const items = fs.readdirSync(dirPath);

    for (const item of items) {
      const fullPath = path.join(dirPath, item);
      try {
        const stats = fs.statSync(fullPath);
        if (stats.isDirectory()) {
          results.push(...this.getFilesRecursively(fullPath));
        } else {
          results.push({
            path: fullPath,
            name: item,
            size: stats.size,
            type: 'file'
          });
        }
      } catch (error) {
        this.log.error('Error reading item:', error);
      }
    }

    return results;
  }

  addToHistory(transfer) {
    this.transferHistory.unshift({
      ...transfer,
      completedAt: Date.now()
    });

    if (this.transferHistory.length > 1000) {
      this.transferHistory = this.transferHistory.slice(0, 1000);
    }
  }

  getTransferHistory(filters = {}) {
    let history = [...this.transferHistory];

    if (filters.senderId) {
      history = history.filter(h => h.senderId === filters.senderId);
    }

    if (filters.fileName) {
      const lowerFileName = filters.fileName.toLowerCase();
      history = history.filter(h => 
        h.fileName.toLowerCase().includes(lowerFileName)
      );
    }

    if (filters.startDate) {
      history = history.filter(h => h.completedAt >= new Date(filters.startDate).getTime());
    }

    if (filters.endDate) {
      history = history.filter(h => h.completedAt <= new Date(filters.endDate).getTime());
    }

    return history;
  }

  clearHistory() {
    this.transferHistory = [];
    return { success: true };
  }

  exportHistory(filePath) {
    try {
      fs.writeFileSync(filePath, JSON.stringify(this.transferHistory, null, 2));
      return { success: true, filePath };
    } catch (error) {
      this.log.error('Failed to export history:', error);
      return { success: false, error: error.message };
    }
  }

  stop() {
    if (this.server) {
      this.server.close();
    }
    this.log.info('File transfer server stopped');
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

module.exports = { FileTransfer };
