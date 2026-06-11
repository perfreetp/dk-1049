const { app, BrowserWindow, ipcMain, dialog, Menu, Tray, nativeImage } = require('electron');
const path = require('path');
const log = require('electron-log');
const Store = require('electron-store');
const { NetworkDiscovery } = require('./networkDiscovery');
const { ChatServer } = require('./chatServer');
const { FileTransfer } = require('./fileTransfer');

log.transports.file.level = 'info';
log.transports.console.level = 'debug';
log.info('Application starting...');

const store = new Store({
  defaults: {
    username: 'User',
    department: 'Default',
    savePath: app.getPath('downloads'),
    windowBounds: { width: 1200, height: 800 }
  }
});

let mainWindow = null;
let tray = null;
let networkDiscovery = null;
let chatServer = null;
let fileTransfer = null;

process.on('uncaughtException', (error) => {
  log.error('Uncaught Exception:', error);
  dialog.showErrorBox('Error', `An unexpected error occurred: ${error.message}`);
  app.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  log.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

function createWindow() {
  const { width, height } = store.get('windowBounds');
  
  mainWindow = new BrowserWindow({
    width,
    height,
    minWidth: 1000,
    minHeight: 700,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    },
    icon: path.join(__dirname, '../renderer/assets/icon.png'),
    show: false
  });

  const indexPath = path.join(__dirname, '../../build/index.html');
  mainWindow.loadFile(indexPath);

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    log.info('Main window shown');
  });

  mainWindow.on('resize', () => {
    const { width, height } = mainWindow.getBounds();
    store.set('windowBounds', { width, height });
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  createMenu();
  log.info('Window created successfully');
}

function createMenu() {
  const template = [
    {
      label: 'File',
      submenu: [
        {
          label: 'Settings',
          accelerator: 'CmdOrCtrl+,',
          click: () => mainWindow.webContents.send('open-settings')
        },
        { type: 'separator' },
        {
          label: 'Exit',
          accelerator: 'CmdOrCtrl+Q',
          click: () => app.quit()
        }
      ]
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectall' }
      ]
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' }
      ]
    },
    {
      label: 'Help',
      submenu: [
        {
          label: 'About',
          click: () => {
            dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: 'About LAN Chat',
              message: 'LAN Chat v1.0.0',
              detail: '局域网聊天与资料分发桌面客户端\nBuilt with Electron'
            });
          }
        }
      ]
    }
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

function createTray() {
  const iconPath = path.join(__dirname, '../renderer/assets/tray-icon.png');
  let icon;
  try {
    icon = nativeImage.createFromPath(iconPath);
    if (icon.isEmpty()) {
      icon = nativeImage.createEmpty();
    }
  } catch (e) {
    icon = nativeImage.createEmpty();
  }

  tray = new Tray(icon);

  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Show',
      click: () => {
        if (mainWindow) {
          mainWindow.show();
          mainWindow.focus();
        }
      }
    },
    { type: 'separator' },
    {
      label: 'Quit',
      click: () => app.quit()
    }
  ]);

  tray.setToolTip('LAN Chat');
  tray.setContextMenu(contextMenu);

  tray.on('click', () => {
    if (mainWindow) {
      if (mainWindow.isVisible()) {
        mainWindow.hide();
      } else {
        mainWindow.show();
        mainWindow.focus();
      }
    }
  });
}

async function initializeServices() {
  try {
    networkDiscovery = new NetworkDiscovery(store, log);
    await networkDiscovery.start();

    chatServer = new ChatServer(store, log, networkDiscovery);
    await chatServer.start();

    fileTransfer = new FileTransfer(store, log, networkDiscovery);
    await fileTransfer.start();

    log.info('All services initialized successfully');
  } catch (error) {
    log.error('Failed to initialize services:', error);
  }
}

function setupIpcHandlers() {
  ipcMain.handle('get-user-info', () => {
    return {
      username: store.get('username'),
      department: store.get('department')
    };
  });

  ipcMain.handle('update-user-info', (event, { username, department }) => {
    if (username) store.set('username', username);
    if (department) store.set('department', department);
    networkDiscovery.broadcastPresence();
    return { success: true };
  });

  ipcMain.handle('get-devices', () => {
    return networkDiscovery.getDevices();
  });

  ipcMain.handle('get-save-path', () => {
    return store.get('savePath');
  });

  ipcMain.handle('set-save-path', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: ['openDirectory']
    });
    if (!result.canceled && result.filePaths.length > 0) {
      store.set('savePath', result.filePaths[0]);
      return result.filePaths[0];
    }
    return null;
  });

  ipcMain.handle('send-message', (event, { targetId, message, type }) => {
    return chatServer.sendMessage(targetId, message, type);
  });

  ipcMain.handle('broadcast-message', (event, { message, type }) => {
    return chatServer.broadcastMessage(message, type);
  });

  ipcMain.handle('get-messages', (event, { roomId }) => {
    return chatServer.getMessages(roomId);
  });

  ipcMain.handle('mark-as-read', (event, { messageId }) => {
    return chatServer.markAsRead(messageId);
  });

  ipcMain.handle('search-messages', (event, { query }) => {
    return chatServer.searchMessages(query);
  });

  ipcMain.handle('send-file', async (event, { targetId, filePath }) => {
    return fileTransfer.sendFile(targetId, filePath);
  });

  ipcMain.handle('send-file-to-all', async (event, { filePath }) => {
    return fileTransfer.broadcastFile(filePath);
  });

  ipcMain.handle('accept-file', async (event, { transferId, savePath }) => {
    return fileTransfer.acceptFile(transferId, savePath);
  });

  ipcMain.handle('reject-file', (event, { transferId }) => {
    return fileTransfer.rejectFile(transferId);
  });

  ipcMain.handle('get-transfer-status', (event, { transferId }) => {
    return fileTransfer.getTransferStatus(transferId);
  });

  ipcMain.handle('get-pending-transfers', () => {
    return fileTransfer.getPendingTransfers();
  });

  ipcMain.handle('get-transfer-history', () => {
    return fileTransfer.getTransferHistory();
  });

  ipcMain.handle('clear-transfer-history', () => {
    return fileTransfer.clearHistory();
  });

  ipcMain.handle('export-transfer-history', async () => {
    const result = await dialog.showSaveDialog(mainWindow, {
      defaultPath: `transfer-history-${Date.now()}.json`,
      filters: [{ name: 'JSON Files', extensions: ['json'] }]
    });
    if (!result.canceled) {
      return fileTransfer.exportHistory(result.filePath);
    }
    return null;
  });

  ipcMain.on('file-drop', async (event, { filePaths }) => {
    return fileTransfer.handleFileDrop(filePaths);
  });

  ipcMain.handle('get-announcements', () => {
    return chatServer.getAnnouncements();
  });

  ipcMain.handle('create-announcement', (event, { title, content, priority, expiresAt, requireReceipt }) => {
    return chatServer.createAnnouncement({ title, content, priority, expiresAt, requireReceipt });
  });

  ipcMain.handle('acknowledge-announcement', (event, { announcementId }) => {
    return chatServer.acknowledgeAnnouncement(announcementId);
  });

  ipcMain.handle('get-unread-announcements', () => {
    return chatServer.getUnreadAnnouncements();
  });

  networkDiscovery.on('device-updated', (devices) => {
    if (mainWindow) {
      mainWindow.webContents.send('devices-updated', devices);
    }
  });

  networkDiscovery.on('device-left', (deviceId) => {
    if (mainWindow) {
      mainWindow.webContents.send('device-left', deviceId);
    }
  });

  chatServer.on('message-received', (message) => {
    if (mainWindow) {
      mainWindow.webContents.send('message-received', message);
    }
  });

  chatServer.on('announcement-received', (announcement) => {
    if (mainWindow) {
      mainWindow.webContents.send('announcement-received', announcement);
    }
  });

  fileTransfer.on('transfer-request', (transfer) => {
    if (mainWindow) {
      mainWindow.webContents.send('transfer-request', transfer);
    }
  });

  fileTransfer.on('transfer-progress', (progress) => {
    if (mainWindow) {
      mainWindow.webContents.send('transfer-progress', progress);
    }
  });

  fileTransfer.on('transfer-complete', (result) => {
    if (mainWindow) {
      mainWindow.webContents.send('transfer-complete', result);
    }
  });

  log.info('IPC handlers set up successfully');
}

app.whenReady().then(async () => {
  log.info('App ready');
  createWindow();
  createTray();
  setupIpcHandlers();
  await initializeServices();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  log.info('Application quitting...');
  if (networkDiscovery) networkDiscovery.stop();
  if (chatServer) chatServer.stop();
  if (fileTransfer) fileTransfer.stop();
});
