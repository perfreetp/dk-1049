import React, { useState, useEffect, useRef } from 'react';

function FileTransfer() {
  const [devices, setDevices] = useState([]);
  const [selectedDevice, setSelectedDevice] = useState(null);
  const [transfers, setTransfers] = useState([]);
  const [isDragging, setIsDragging] = useState(false);
  const [pendingFiles, setPendingFiles] = useState([]);
  const dropZoneRef = useRef(null);

  useEffect(() => {
    loadDevices();
    loadPendingTransfers();

    const interval = setInterval(loadDevices, 5000);

    window.electronAPI.onTransferRequest((transfer) => {
      setPendingFiles(prev => [...prev, transfer]);
    });

    window.electronAPI.onTransferProgress((progress) => {
      setTransfers(prev => prev.map(t => 
        t.id === progress.transferId ? { ...t, ...progress } : t
      ));
    });

    window.electronAPI.onTransferComplete((result) => {
      setTransfers(prev => prev.map(t => 
        t.id === result.transferId ? { ...t, status: 'completed', ...result } : t
      ));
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

  const loadPendingTransfers = async () => {
    try {
      const pending = await window.electronAPI.getPendingTransfers();
      setPendingFiles(pending);
    } catch (error) {
      console.error('Failed to load pending transfers:', error);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    setIsDragging(false);

    const files = Array.from(e.dataTransfer.files);
    const filePaths = files.map(f => f.path);

    try {
      const processedFiles = await window.electronAPI.handleFileDrop(filePaths);
      
      if (selectedDevice) {
        for (const file of processedFiles) {
          await sendFile(file.path);
        }
      } else {
        alert('请先选择一个接收设备');
      }
    } catch (error) {
      console.error('Failed to process dropped files:', error);
    }
  };

  const sendFile = async (filePath) => {
    try {
      const result = await window.electronAPI.sendFile({
        targetId: selectedDevice,
        filePath
      });

      if (result.success) {
        setTransfers(prev => [...prev, {
          id: result.transferId,
          fileName: filePath.split(/[/\\]/).pop(),
          status: 'in-progress',
          bytesTransferred: 0,
          totalSize: 0,
          speed: 0,
          progress: 0
        }]);
      }
    } catch (error) {
      console.error('Failed to send file:', error);
    }
  };

  const broadcastFile = async (filePath) => {
    try {
      const results = await window.electronAPI.sendFileToAll({ filePath });
      
      for (const result of results) {
        if (result.result && result.result.success) {
          setTransfers(prev => [...prev, {
            id: result.result.transferId,
            fileName: filePath.split(/[/\\]/).pop(),
            targetName: devices.find(d => d.id === result.deviceId)?.name,
            status: 'in-progress',
            bytesTransferred: 0,
            totalSize: 0,
            speed: 0,
            progress: 0
          }]);
        }
      }
    } catch (error) {
      console.error('Failed to broadcast file:', error);
    }
  };

  const acceptFile = async (transferId) => {
    try {
      await window.electronAPI.acceptFile({ transferId });
      setPendingFiles(prev => prev.filter(t => t.id !== transferId));
    } catch (error) {
      console.error('Failed to accept file:', error);
    }
  };

  const rejectFile = async (transferId) => {
    try {
      await window.electronAPI.rejectFile({ transferId });
      setPendingFiles(prev => prev.filter(t => t.id !== transferId));
    } catch (error) {
      console.error('Failed to reject file:', error);
    }
  };

  const formatFileSize = (bytes) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
  };

  const formatSpeed = (bytesPerSecond) => {
    if (bytesPerSecond === 0) return '0 B/s';
    return formatFileSize(bytesPerSecond) + '/s';
  };

  const formatTime = (seconds) => {
    if (seconds === 0 || !isFinite(seconds)) return '--';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    if (mins > 0) {
      return `${mins}分${secs}秒`;
    }
    return `${secs}秒`;
  };

  const calculateRemainingTime = (transfer) => {
    if (transfer.speed === 0) return 0;
    const remaining = transfer.totalSize - transfer.bytesTransferred;
    return remaining / transfer.speed;
  };

  return (
    <div className="panel">
      <div className="panel-header">
        <h2>📁 文件传输</h2>
        <div className="header-actions">
          <select
            value={selectedDevice || ''}
            onChange={(e) => setSelectedDevice(e.target.value || null)}
            className="filter-select"
          >
            <option value="">选择目标设备</option>
            {devices.map(device => (
              <option key={device.id} value={device.id}>
                {device.name} ({device.department})
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="panel-content">
        {pendingFiles.length > 0 && (
          <div style={{ marginBottom: '20px' }}>
            <h3 style={{ fontSize: '16px', marginBottom: '15px' }}>📥 待接收文件</h3>
            {pendingFiles.map(file => (
              <div key={file.id} className="transfer-item" style={{ borderLeftColor: '#51cf66' }}>
                <div className="transfer-header">
                  <div className="transfer-file-name">{file.fileName}</div>
                  <div style={{ fontSize: '13px', color: '#666' }}>
                    来自: {file.senderName}
                  </div>
                </div>
                <div className="transfer-info">
                  <span>大小: {formatFileSize(file.fileSize)}</span>
                </div>
                <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
                  <button className="btn btn-small" onClick={() => acceptFile(file.id)}>
                    ✅ 接收
                  </button>
                  <button className="btn btn-small btn-danger" onClick={() => rejectFile(file.id)}>
                    ❌ 拒绝
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div
          ref={dropZoneRef}
          className={`file-drop-zone ${isDragging ? 'active' : ''}`}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          <div className="icon">📤</div>
          <div className="text">
            拖拽文件或文件夹到此处发送
          </div>
          <div className="hint">
            支持单个文件或整个文件夹，支持断点续传
          </div>
        </div>

        <div style={{ marginTop: '20px', display: 'flex', gap: '10px' }}>
          <button
            className="btn btn-secondary"
            disabled={!selectedDevice}
            onClick={() => {
              const input = document.createElement('input');
              input.type = 'file';
              input.multiple = true;
              input.onchange = (e) => {
                Array.from(e.target.files).forEach(file => {
                  sendFile(file.path);
                });
              };
              input.click();
            }}
          >
            📎 选择文件
          </button>
          <button
            className="btn btn-secondary"
            onClick={() => {
              const input = document.createElement('input');
              input.type = 'file';
              input.webkitdirectory = true;
              input.onchange = (e) => {
                Array.from(e.target.files).forEach(file => {
                  sendFile(file.path);
                });
              };
              input.click();
            }}
          >
            📁 选择文件夹
          </button>
          <button
            className="btn"
            disabled={!selectedDevice}
            onClick={() => {
              const input = document.createElement('input');
              input.type = 'file';
              input.multiple = true;
              input.onchange = (e) => {
                Array.from(e.target.files).forEach(file => {
                  sendFile(file.path);
                });
              };
              input.click();
            }}
          >
            📤 发送给 {selectedDevice ? devices.find(d => d.id === selectedDevice)?.name : '选中设备'}
          </button>
        </div>

        {transfers.length > 0 && (
          <div style={{ marginTop: '30px' }}>
            <h3 style={{ fontSize: '16px', marginBottom: '15px' }}>📊 传输进度</h3>
            <div className="transfer-list">
              {transfers.map(transfer => (
                <div key={transfer.id} className={`transfer-item ${transfer.status}`}>
                  <div className="transfer-header">
                    <div className="transfer-file-name">
                      {transfer.fileName}
                      {transfer.targetName && (
                        <span style={{ fontSize: '12px', color: '#666', marginLeft: '10px' }}>
                          → {transfer.targetName}
                        </span>
                      )}
                    </div>
                    <div className={`transfer-status ${transfer.status}`}>
                      {transfer.status === 'in-progress' && '传输中'}
                      {transfer.status === 'completed' && '已完成'}
                      {transfer.status === 'failed' && '失败'}
                      {transfer.status === 'paused' && '已暂停'}
                    </div>
                  </div>
                  <div className="transfer-info">
                    <span>大小: {formatFileSize(transfer.totalSize || 0)}</span>
                    <span>已传输: {formatFileSize(transfer.bytesTransferred || 0)}</span>
                    <span>速度: {formatSpeed(transfer.speed || 0)}</span>
                    <span>剩余时间: {formatTime(calculateRemainingTime(transfer))}</span>
                  </div>
                  <div className="transfer-progress">
                    <div
                      className="transfer-progress-bar"
                      style={{ width: `${transfer.progress || 0}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div style={{ marginTop: '30px', padding: '20px', background: '#f9f9f9', borderRadius: '12px' }}>
          <h3 style={{ marginBottom: '15px', fontSize: '16px' }}>💡 功能说明</h3>
          <ul style={{ fontSize: '13px', color: '#666', lineHeight: '1.8', paddingLeft: '20px' }}>
            <li><strong>拖拽发送</strong>: 直接拖拽文件或文件夹到上传区域</li>
            <li><strong>断点续传</strong>: 传输中断后会自动续传，无需重新开始</li>
            <li><strong>实时进度</strong>: 显示传输速度、剩余时间等详细信息</li>
            <li><strong>批量传输</strong>: 支持同时传输多个文件</li>
            <li><strong>文件确认</strong>: 接收方可以查看并选择接受或拒绝文件</li>
          </ul>
        </div>
      </div>
    </div>
  );
}

export default FileTransfer;
