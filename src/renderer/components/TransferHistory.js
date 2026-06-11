import React, { useState, useEffect } from 'react';

function TransferHistory() {
  const [history, setHistory] = useState([]);
  const [filteredHistory, setFilteredHistory] = useState([]);
  const [filters, setFilters] = useState({
    senderId: '',
    fileName: '',
    startDate: '',
    endDate: '',
    direction: ''
  });
  const [savePath, setSavePath] = useState('');

  useEffect(() => {
    loadHistory();
    loadSavePath();

    window.electronAPI.onTransferComplete((result) => {
      loadHistory();
    });
  }, []);

  useEffect(() => {
    applyFilters();
  }, [filters, history]);

  const loadHistory = async () => {
    try {
      const list = await window.electronAPI.getTransferHistory();
      setHistory(list);
    } catch (error) {
      console.error('Failed to load transfer history:', error);
    }
  };

  const loadSavePath = async () => {
    try {
      const path = await window.electronAPI.getSavePath();
      setSavePath(path);
    } catch (error) {
      console.error('Failed to load save path:', error);
    }
  };

  const applyFilters = () => {
    let filtered = [...history];

    if (filters.senderId) {
      filtered = filtered.filter(h => h.senderId === filters.senderId);
    }

    if (filters.fileName) {
      const lowerFileName = filters.fileName.toLowerCase();
      filtered = filtered.filter(h => 
        h.fileName.toLowerCase().includes(lowerFileName)
      );
    }

    if (filters.startDate) {
      const startTimestamp = new Date(filters.startDate).getTime();
      filtered = filtered.filter(h => h.completedAt >= startTimestamp);
    }

    if (filters.endDate) {
      const endTimestamp = new Date(filters.endDate).getTime() + 86400000;
      filtered = filtered.filter(h => h.completedAt <= endTimestamp);
    }

    if (filters.direction) {
      filtered = filtered.filter(h => h.direction === filters.direction);
    }

    setFilteredHistory(filtered);
  };

  const handleClearHistory = async () => {
    if (!confirm('确定要清空所有传输历史记录吗？此操作不可恢复。')) {
      return;
    }

    try {
      await window.electronAPI.clearTransferHistory();
      setHistory([]);
      setFilteredHistory([]);
      alert('历史记录已清空');
    } catch (error) {
      console.error('Failed to clear history:', error);
    }
  };

  const handleExportHistory = async () => {
    try {
      const result = await window.electronAPI.exportTransferHistory();
      if (result) {
        alert(`历史记录已导出到: ${result.filePath}`);
      }
    } catch (error) {
      console.error('Failed to export history:', error);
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

  const formatFileSize = (bytes) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
  };

  const formatDate = (timestamp) => {
    const date = new Date(timestamp);
    return date.toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  };

  const getDirectionLabel = (direction) => {
    return direction === 'upload' ? '上传' : '下载';
  };

  const getTotalSize = () => {
    return filteredHistory.reduce((sum, h) => sum + (h.fileSize || 0), 0);
  };

  const getSuccessRate = () => {
    if (history.length === 0) return 0;
    const successful = history.filter(h => h.status === 'completed').length;
    return ((successful / history.length) * 100).toFixed(1);
  };

  return (
    <div className="panel">
      <div className="panel-header">
        <h2>📊 传输历史</h2>
        <div className="header-actions">
          <button className="btn btn-secondary" onClick={loadHistory}>
            🔄 刷新
          </button>
          <button className="btn btn-secondary" onClick={handleExportHistory}>
            📤 导出记录
          </button>
          <button className="btn btn-danger" onClick={handleClearHistory}>
            🗑️ 清空历史
          </button>
        </div>
      </div>

      <div className="panel-content">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '15px', marginBottom: '20px' }}>
          <div style={{ background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)', padding: '20px', borderRadius: '12px', color: 'white' }}>
            <div style={{ fontSize: '13px', opacity: 0.9 }}>总传输次数</div>
            <div style={{ fontSize: '28px', fontWeight: 'bold', marginTop: '5px' }}>{filteredHistory.length}</div>
          </div>
          <div style={{ background: 'linear-gradient(135deg, #51cf66 0%, #40c057 100%)', padding: '20px', borderRadius: '12px', color: 'white' }}>
            <div style={{ fontSize: '13px', opacity: 0.9 }}>总传输大小</div>
            <div style={{ fontSize: '28px', fontWeight: 'bold', marginTop: '5px' }}>{formatFileSize(getTotalSize())}</div>
          </div>
          <div style={{ background: 'linear-gradient(135deg, #ffd43b 0%, #fab005 100%)', padding: '20px', borderRadius: '12px', color: 'white' }}>
            <div style={{ fontSize: '13px', opacity: 0.9 }}>成功率</div>
            <div style={{ fontSize: '28px', fontWeight: 'bold', marginTop: '5px' }}>{getSuccessRate()}%</div>
          </div>
        </div>

        <div className="filters">
          <input
            type="text"
            className="filter-input"
            placeholder="文件名..."
            value={filters.fileName}
            onChange={(e) => setFilters({ ...filters, fileName: e.target.value })}
            style={{ flex: 1 }}
          />
          <input
            type="date"
            className="filter-input"
            placeholder="开始日期"
            value={filters.startDate}
            onChange={(e) => setFilters({ ...filters, startDate: e.target.value })}
          />
          <input
            type="date"
            className="filter-input"
            placeholder="结束日期"
            value={filters.endDate}
            onChange={(e) => setFilters({ ...filters, endDate: e.target.value })}
          />
          <select
            className="filter-select"
            value={filters.direction}
            onChange={(e) => setFilters({ ...filters, direction: e.target.value })}
          >
            <option value="">全部方向</option>
            <option value="upload">上传</option>
            <option value="download">下载</option>
          </select>
          <button
            className="btn btn-secondary"
            onClick={() => setFilters({
              senderId: '',
              fileName: '',
              startDate: '',
              endDate: '',
              direction: ''
            })}
          >
            🔄 重置
          </button>
        </div>

        {filteredHistory.length === 0 ? (
          <div className="empty-state">
            <div className="icon">📊</div>
            <h3>暂无传输记录</h3>
            <p>发送或接收的文件将显示在这里</p>
          </div>
        ) : (
          <div className="transfer-list">
            {filteredHistory.map(record => (
              <div key={record.id} className={`transfer-item ${record.status}`}>
                <div className="transfer-header">
                  <div className="transfer-file-name">
                    {record.fileName}
                    <span style={{
                      marginLeft: '10px',
                      padding: '2px 8px',
                      borderRadius: '4px',
                      fontSize: '11px',
                      background: record.direction === 'upload' ? '#e7f5ff' : '#f3f0ff',
                      color: record.direction === 'upload' ? '#1971c2' : '#7048e8'
                    }}>
                      {getDirectionLabel(record.direction)}
                    </span>
                  </div>
                  <div className={`transfer-status ${record.status}`}>
                    {record.status === 'completed' && '已完成'}
                    {record.status === 'failed' && '失败'}
                    {record.status === 'in-progress' && '进行中'}
                  </div>
                </div>
                <div className="transfer-info">
                  <span>大小: {formatFileSize(record.fileSize || 0)}</span>
                  <span>发送者: {record.senderName || '未知'}</span>
                  <span>接收者: {record.receiverId || '未知'}</span>
                  <span>时间: {formatDate(record.completedAt || record.startTime)}</span>
                </div>
                {record.speed > 0 && (
                  <div className="transfer-speed">
                    <span>平均速度: {formatFileSize(record.speed)}/s</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        <div style={{ marginTop: '30px', padding: '20px', background: '#f9f9f9', borderRadius: '12px' }}>
          <h3 style={{ marginBottom: '15px', fontSize: '16px' }}>⚙️ 接收设置</h3>
          <div style={{ display: 'flex', alignItems: 'center', gap: '15px', marginBottom: '15px' }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: '13px', color: '#666', marginBottom: '5px' }}>当前接收目录:</div>
              <div style={{ fontSize: '14px', fontWeight: '500' }}>{savePath || '未设置'}</div>
            </div>
            <button className="btn btn-secondary" onClick={handleChangeSavePath}>
              📂 更改目录
            </button>
          </div>
          <ul style={{ fontSize: '13px', color: '#666', lineHeight: '1.8', paddingLeft: '20px' }}>
            <li>所有接收的文件都会保存到指定的目录</li>
            <li>可以按文件名、日期、方向筛选历史记录</li>
            <li>支持导出历史记录为 JSON 格式</li>
            <li>可以清空历史记录以释放存储空间</li>
          </ul>
        </div>
      </div>
    </div>
  );
}

export default TransferHistory;
