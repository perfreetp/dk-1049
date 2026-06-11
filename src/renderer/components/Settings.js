import React, { useState } from 'react';

function Settings({ userInfo, onUpdateUserInfo, onClose }) {
  const [username, setUsername] = useState(userInfo.username || '');
  const [department, setDepartment] = useState(userInfo.department || '');
  const [savePath, setSavePath] = useState('');

  useEffect(() => {
    loadSavePath();
  }, []);

  const loadSavePath = async () => {
    try {
      const path = await window.electronAPI.getSavePath();
      setSavePath(path);
    } catch (error) {
      console.error('Failed to load save path:', error);
    }
  };

  const handleSave = async () => {
    try {
      await onUpdateUserInfo({
        username: username.trim(),
        department: department.trim()
      });
      alert('设置已保存');
      onClose();
    } catch (error) {
      console.error('Failed to save settings:', error);
    }
  };

  const handleChangeSavePath = async () => {
    try {
      const newPath = await window.electronAPI.setSavePath();
      if (newPath) {
        setSavePath(newPath);
        alert(`接收目录已更改: ${newPath}`);
      }
    } catch (error) {
      console.error('Failed to change save path:', error);
    }
  };

  return (
    <div className="settings-container">
      <div style={{ marginBottom: '30px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h1 style={{ fontSize: '28px', fontWeight: '600' }}>⚙️ 设置</h1>
        <button
          onClick={onClose}
          style={{
            background: 'none',
            border: 'none',
            fontSize: '24px',
            cursor: 'pointer',
            color: '#666'
          }}
        >
          ×
        </button>
      </div>

      <div className="settings-section">
        <h3>👤 个人资料</h3>
        <div className="form-group">
          <label>显示名称</label>
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="输入您的显示名称"
          />
        </div>
        <div className="form-group">
          <label>部门</label>
          <input
            type="text"
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            placeholder="输入您的部门名称"
          />
        </div>
        <button className="btn" onClick={handleSave}>
          保存修改
        </button>
      </div>

      <div className="settings-section">
        <h3>📁 文件接收设置</h3>
        <div className="form-group">
          <label>接收目录</label>
          <div style={{ display: 'flex', gap: '10px' }}>
            <input
              type="text"
              value={savePath}
              readOnly
              placeholder="选择文件接收目录"
              style={{ flex: 1 }}
            />
            <button className="btn btn-secondary" onClick={handleChangeSavePath}>
              浏览
            </button>
          </div>
        </div>
      </div>

      <div className="settings-section">
        <h3>ℹ️ 关于</h3>
        <div style={{ fontSize: '14px', color: '#666', lineHeight: '1.8' }}>
          <p><strong>应用名称:</strong> LAN Chat</p>
          <p><strong>版本:</strong> 1.0.0</p>
          <p><strong>描述:</strong> 局域网聊天与资料分发桌面客户端</p>
          <p style={{ marginTop: '15px' }}>
            适用于培训教室、临时会议或封闭办公区在无外网时使用。
            支持成员自动发现、群聊、文件传输、公告板等功能。
          </p>
        </div>
      </div>

      <div className="settings-section" style={{ background: '#fff5f5', border: '1px solid #ff6b6b' }}>
        <h3 style={{ color: '#c92a2a' }}>🗑️ 数据管理</h3>
        <p style={{ fontSize: '13px', color: '#666', marginBottom: '15px' }}>
          警告: 清除数据操作不可恢复
        </p>
        <button
          className="btn btn-danger"
          onClick={async () => {
            if (confirm('确定要清空所有传输历史吗?')) {
              await window.electronAPI.clearTransferHistory();
              alert('传输历史已清空');
            }
          }}
        >
          清空传输历史
        </button>
      </div>

      <div style={{ textAlign: 'center', marginTop: '40px' }}>
        <button className="btn btn-secondary" onClick={onClose}>
          返回主界面
        </button>
      </div>
    </div>
  );
}

export default Settings;
