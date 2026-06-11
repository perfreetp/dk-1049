import React, { useState, useEffect } from 'react';

function MemberLobby({ onStartChat }) {
  const [devices, setDevices] = useState([]);
  const [editingDevice, setEditingDevice] = useState(null);
  const [editName, setEditName] = useState('');

  useEffect(() => {
    loadDevices();
    const interval = setInterval(loadDevices, 3000);

    window.electronAPI.onDevicesUpdated((updatedDevices) => {
      setDevices(updatedDevices);
    });

    window.electronAPI.onDeviceLeft((deviceId) => {
      setDevices(prev => prev.filter(d => d.id !== deviceId));
    });

    return () => clearInterval(interval);
  }, []);

  const loadDevices = async () => {
    try {
      const deviceList = await window.electronAPI.getDevices();
      setDevices(deviceList);
    } catch (error) {
      console.error('Failed to load devices:', error);
    }
  };

  const handleStartChat = (device) => {
    if (onStartChat) {
      onStartChat(device.id);
    }
  };

  const handleEditName = (device) => {
    setEditingDevice(device.id);
    setEditName(device.name);
  };

  const handleSaveName = async () => {
    if (editingDevice && editName.trim()) {
      try {
        await window.electronAPI.updateUserInfo({ username: editName.trim() });
        setEditingDevice(null);
        setEditName('');
        loadDevices();
      } catch (error) {
        console.error('Failed to update name:', error);
      }
    }
  };

  const handleCancelEdit = () => {
    setEditingDevice(null);
    setEditName('');
  };

  return (
    <div className="panel">
      <div className="panel-header">
        <h2>👥 成员大厅</h2>
        <div className="header-actions">
          <button className="btn btn-secondary" onClick={loadDevices}>
            🔄 刷新
          </button>
        </div>
      </div>

      <div className="panel-content">
        {devices.length === 0 ? (
          <div className="empty-state">
            <div className="icon">🔍</div>
            <h3>暂无在线设备</h3>
            <p>正在搜索同网段内的设备，请稍候...</p>
          </div>
        ) : (
          <div className="device-list">
            {devices.map(device => (
              <div key={device.id} className="device-card" onClick={() => handleStartChat(device)}>
                <div className="avatar">
                  {device.name ? device.name[0].toUpperCase() : 'U'}
                </div>
                <div className="device-info">
                  {editingDevice === device.id ? (
                    <div onClick={(e) => e.stopPropagation()}>
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleSaveName();
                          if (e.key === 'Escape') handleCancelEdit();
                        }}
                        onBlur={handleSaveName}
                        autoFocus
                        style={{
                          padding: '5px 10px',
                          border: '2px solid #667eea',
                          borderRadius: '6px',
                          fontSize: '16px',
                          width: '150px'
                        }}
                      />
                    </div>
                  ) : (
                    <>
                      <div className="device-name">
                        {device.name}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleEditName(device);
                          }}
                          style={{
                            marginLeft: '10px',
                            background: 'none',
                            border: 'none',
                            cursor: 'pointer',
                            opacity: 0.6,
                            fontSize: '12px'
                          }}
                          title="修改姓名"
                        >
                          ✏️
                        </button>
                      </div>
                    </>
                  )}
                  <div className="device-department">{device.department || '未设置部门'}</div>
                  <div className="device-status">
                    <span className="online-dot"></span>
                    在线 · {device.ip}
                  </div>
                </div>
                <div className="device-actions">
                  <button
                    className="btn btn-small"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleStartChat(device);
                    }}
                  >
                    💬 发起聊天
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div style={{ marginTop: '30px', padding: '20px', background: '#f9f9f9', borderRadius: '12px' }}>
          <h3 style={{ marginBottom: '15px', fontSize: '16px' }}>💡 使用提示</h3>
          <ul style={{ fontSize: '13px', color: '#666', lineHeight: '1.8', paddingLeft: '20px' }}>
            <li>系统会自动发现同网段内的所有在线设备</li>
            <li>点击设备卡片可以查看详情并发起聊天</li>
            <li>点击 ✏️ 图标可以修改自己的显示名称</li>
            <li>设备超过15秒无响应会自动从列表中移除</li>
          </ul>
        </div>
      </div>
    </div>
  );
}

export default MemberLobby;
