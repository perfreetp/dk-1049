import React, { useState, useEffect } from 'react';
import MemberLobby from './components/MemberLobby';
import GroupChat from './components/GroupChat';
import FileTransfer from './components/FileTransfer';
import BulletinBoard from './components/BulletinBoard';
import TransferHistory from './components/TransferHistory';
import Settings from './components/Settings';

function App() {
  const [currentView, setCurrentView] = useState('lobby');
  const [showSettings, setShowSettings] = useState(false);
  const [userInfo, setUserInfo] = useState({ username: '', department: '' });
  const [notifications, setNotifications] = useState([]);

  useEffect(() => {
    loadUserInfo();
    setupEventListeners();
  }, []);

  const loadUserInfo = async () => {
    try {
      const info = await window.electronAPI.getUserInfo();
      setUserInfo(info);
    } catch (error) {
      console.error('Failed to load user info:', error);
    }
  };

  const setupEventListeners = () => {
    window.electronAPI.onDevicesUpdated((devices) => {
      console.log('Devices updated:', devices);
    });

    window.electronAPI.onMessageReceived((message) => {
      setNotifications(prev => [...prev, {
        type: 'message',
        title: '新消息',
        content: `${message.senderName}: ${message.content.substring(0, 50)}...`,
        timestamp: Date.now()
      }]);
    });

    window.electronAPI.onAnnouncementReceived((announcement) => {
      setNotifications(prev => [...prev, {
        type: 'announcement',
        title: announcement.title,
        content: announcement.content,
        timestamp: Date.now()
      }]);
    });

    window.electronAPI.onTransferRequest((transfer) => {
      setNotifications(prev => [...prev, {
        type: 'transfer',
        title: '文件传输请求',
        content: `${transfer.senderName} 想要发送文件: ${transfer.fileName}`,
        timestamp: Date.now()
      }]);
    });

    window.electronAPI.onOpenSettings(() => {
      setShowSettings(true);
    });
  };

  const handleUpdateUserInfo = async (info) => {
    try {
      await window.electronAPI.updateUserInfo(info);
      setUserInfo({ ...userInfo, ...info });
    } catch (error) {
      console.error('Failed to update user info:', error);
    }
  };

  const dismissNotification = (index) => {
    setNotifications(prev => prev.filter((_, i) => i !== index));
  };

  const renderView = () => {
    switch (currentView) {
      case 'lobby':
        return <MemberLobby onStartChat={(deviceId) => setCurrentView('chat')} />;
      case 'chat':
        return <GroupChat />;
      case 'transfer':
        return <FileTransfer />;
      case 'bulletin':
        return <BulletinBoard />;
      case 'history':
        return <TransferHistory />;
      default:
        return <MemberLobby onStartChat={(deviceId) => setCurrentView('chat')} />;
    }
  };

  if (showSettings) {
    return (
      <div className="app">
        <Settings 
          userInfo={userInfo} 
          onUpdateUserInfo={handleUpdateUserInfo}
          onClose={() => setShowSettings(false)}
        />
      </div>
    );
  }

  return (
    <div className="app">
      <nav className="sidebar">
        <div className="user-profile">
          <div className="avatar">{userInfo.username ? userInfo.username[0].toUpperCase() : 'U'}</div>
          <div className="user-details">
            <div className="username">{userInfo.username}</div>
            <div className="department">{userInfo.department}</div>
          </div>
        </div>

        <div className="nav-buttons">
          <button 
            className={`nav-btn ${currentView === 'lobby' ? 'active' : ''}`}
            onClick={() => setCurrentView('lobby')}
          >
            <span className="icon">👥</span>
            <span className="label">成员大厅</span>
          </button>
          
          <button 
            className={`nav-btn ${currentView === 'chat' ? 'active' : ''}`}
            onClick={() => setCurrentView('chat')}
          >
            <span className="icon">💬</span>
            <span className="label">群聊</span>
          </button>
          
          <button 
            className={`nav-btn ${currentView === 'transfer' ? 'active' : ''}`}
            onClick={() => setCurrentView('transfer')}
          >
            <span className="icon">📁</span>
            <span className="label">文件传输</span>
          </button>
          
          <button 
            className={`nav-btn ${currentView === 'bulletin' ? 'active' : ''}`}
            onClick={() => setCurrentView('bulletin')}
          >
            <span className="icon">📢</span>
            <span className="label">公告板</span>
          </button>
          
          <button 
            className={`nav-btn ${currentView === 'history' ? 'active' : ''}`}
            onClick={() => setCurrentView('history')}
          >
            <span className="icon">📊</span>
            <span className="label">传输历史</span>
          </button>
        </div>

        <button className="settings-btn" onClick={() => setShowSettings(true)}>
          <span className="icon">⚙️</span>
          <span className="label">设置</span>
        </button>
      </nav>

      <main className="main-content">
        {renderView()}
      </main>

      {notifications.length > 0 && (
        <div className="notifications-panel">
          <div className="notifications-header">
            <h3>通知</h3>
            <button onClick={() => setNotifications([])}>清除全部</button>
          </div>
          <div className="notifications-list">
            {notifications.map((notification, index) => (
              <div key={index} className="notification-item" onClick={() => dismissNotification(index)}>
                <div className="notification-title">{notification.title}</div>
                <div className="notification-content">{notification.content}</div>
                <div className="notification-time">
                  {new Date(notification.timestamp).toLocaleTimeString()}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
