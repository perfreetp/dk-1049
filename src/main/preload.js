const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  getUserInfo: () => ipcRenderer.invoke('get-user-info'),
  updateUserInfo: (data) => ipcRenderer.invoke('update-user-info', data),
  getDevices: () => ipcRenderer.invoke('get-devices'),
  getSavePath: () => ipcRenderer.invoke('get-save-path'),
  setSavePath: () => ipcRenderer.invoke('set-save-path'),
  sendMessage: (data) => ipcRenderer.invoke('send-message', data),
  broadcastMessage: (data) => ipcRenderer.invoke('broadcast-message', data),
  getMessages: (data) => ipcRenderer.invoke('get-messages', data),
  markAsRead: (data) => ipcRenderer.invoke('mark-as-read', data),
  searchMessages: (data) => ipcRenderer.invoke('search-messages', data),
  sendFile: (data) => ipcRenderer.invoke('send-file', data),
  sendFileToAll: (data) => ipcRenderer.invoke('send-file-to-all', data),
  acceptFile: (data) => ipcRenderer.invoke('accept-file', data),
  rejectFile: (data) => ipcRenderer.invoke('reject-file', data),
  getTransferStatus: (data) => ipcRenderer.invoke('get-transfer-status', data),
  getPendingTransfers: () => ipcRenderer.invoke('get-pending-transfers'),
  getTransferHistory: () => ipcRenderer.invoke('get-transfer-history'),
  clearTransferHistory: () => ipcRenderer.invoke('clear-transfer-history'),
  exportTransferHistory: () => ipcRenderer.invoke('export-transfer-history'),
  handleFileDrop: (filePaths) => ipcRenderer.send('file-drop', { filePaths }),
  getAnnouncements: () => ipcRenderer.invoke('get-announcements'),
  createAnnouncement: (data) => ipcRenderer.invoke('create-announcement', data),
  acknowledgeAnnouncement: (data) => ipcRenderer.invoke('acknowledge-announcement', data),
  getUnreadAnnouncements: () => ipcRenderer.invoke('get-unread-announcements'),
  onDevicesUpdated: (callback) => {
    ipcRenderer.on('devices-updated', (event, devices) => callback(devices));
  },
  onDeviceLeft: (callback) => {
    ipcRenderer.on('device-left', (event, deviceId) => callback(deviceId));
  },
  onMessageReceived: (callback) => {
    ipcRenderer.on('message-received', (event, message) => callback(message));
  },
  onAnnouncementReceived: (callback) => {
    ipcRenderer.on('announcement-received', (event, announcement) => callback(announcement));
  },
  onTransferRequest: (callback) => {
    ipcRenderer.on('transfer-request', (event, transfer) => callback(transfer));
  },
  onTransferProgress: (callback) => {
    ipcRenderer.on('transfer-progress', (event, progress) => callback(progress));
  },
  onTransferComplete: (callback) => {
    ipcRenderer.on('transfer-complete', (event, result) => callback(result));
  },
  onOpenSettings: (callback) => {
    ipcRenderer.on('open-settings', () => callback());
  }
});
