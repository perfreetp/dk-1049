import React, { useState, useEffect } from 'react';

function BulletinBoard() {
  const [announcements, setAnnouncements] = useState([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newAnnouncement, setNewAnnouncement] = useState({
    title: '',
    content: '',
    priority: 'normal',
    expiresAt: '',
    requireReceipt: false
  });

  useEffect(() => {
    loadAnnouncements();

    window.electronAPI.onAnnouncementReceived((announcement) => {
      setAnnouncements(prev => [announcement, ...prev]);
    });
  }, []);

  const loadAnnouncements = async () => {
    try {
      const list = await window.electronAPI.getAnnouncements();
      setAnnouncements(list);
    } catch (error) {
      console.error('Failed to load announcements:', error);
    }
  };

  const handleCreateAnnouncement = async () => {
    if (!newAnnouncement.title.trim() || !newAnnouncement.content.trim()) {
      alert('请填写标题和内容');
      return;
    }

    try {
      const announcement = await window.electronAPI.createAnnouncement({
        title: newAnnouncement.title,
        content: newAnnouncement.content,
        priority: newAnnouncement.priority,
        expiresAt: newAnnouncement.expiresAt || null,
        requireReceipt: newAnnouncement.requireReceipt
      });

      setAnnouncements(prev => [announcement, ...prev]);
      setShowCreateModal(false);
      setNewAnnouncement({
        title: '',
        content: '',
        priority: 'normal',
        expiresAt: '',
        requireReceipt: false
      });
    } catch (error) {
      console.error('Failed to create announcement:', error);
    }
  };

  const handleAcknowledge = async (announcementId) => {
    try {
      await window.electronAPI.acknowledgeAnnouncement({ announcementId });
      loadAnnouncements();
    } catch (error) {
      console.error('Failed to acknowledge announcement:', error);
    }
  };

  const formatDate = (timestamp) => {
    const date = new Date(timestamp);
    return date.toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const getPriorityClass = (priority) => {
    switch (priority) {
      case 'urgent':
        return 'urgent';
      case 'important':
        return 'pinned';
      default:
        return '';
    }
  };

  const getPriorityLabel = (priority) => {
    switch (priority) {
      case 'urgent':
        return '紧急';
      case 'important':
        return '重要';
      default:
        return '普通';
    }
  };

  const sortedAnnouncements = [...announcements].sort((a, b) => {
    if (a.priority === 'urgent' && b.priority !== 'urgent') return -1;
    if (b.priority === 'urgent' && a.priority !== 'urgent') return 1;
    if (a.priority === 'important' && b.priority !== 'important') return -1;
    if (b.priority === 'important' && a.priority !== 'important') return 1;
    return b.createdAt - a.createdAt;
  });

  return (
    <div className="panel">
      <div className="panel-header">
        <h2>📢 公告板</h2>
        <button className="btn" onClick={() => setShowCreateModal(true)}>
          ➕ 发布公告
        </button>
      </div>

      <div className="panel-content">
        {sortedAnnouncements.length === 0 ? (
          <div className="empty-state">
            <div className="icon">📢</div>
            <h3>暂无公告</h3>
            <p>点击右上角按钮发布新公告</p>
          </div>
        ) : (
          sortedAnnouncements.map(announcement => (
            <div
              key={announcement.id}
              className={`announcement-card ${getPriorityClass(announcement.priority)}`}
            >
              <div className="announcement-header">
                <div className="announcement-title">{announcement.title}</div>
                <div className="announcement-meta">
                  <span className={`announcement-badge ${announcement.priority === 'urgent' ? 'urgent' : ''} ${announcement.priority === 'important' ? 'pinned' : ''}`}>
                    {getPriorityLabel(announcement.priority)}
                  </span>
                  {announcement.requireReceipt && (
                    <span className="announcement-badge receipt">需要回执</span>
                  )}
                </div>
              </div>
              <div className="announcement-content">{announcement.content}</div>
              <div className="announcement-footer">
                <div>
                  <span>发布时间: {formatDate(announcement.createdAt)}</span>
                  {announcement.expiresAt && (
                    <span style={{ marginLeft: '15px' }}>
                      有效期至: {formatDate(announcement.expiresAt)}
                    </span>
                  )}
                  {announcement.acknowledgedBy && announcement.acknowledgedBy.length > 0 && (
                    <span style={{ marginLeft: '15px' }}>
                      已回执: {announcement.acknowledgedBy.length}人
                    </span>
                  )}
                </div>
                {announcement.requireReceipt && (
                  <button
                    className="btn btn-small"
                    onClick={() => handleAcknowledge(announcement.id)}
                  >
                    ✅ 我已知晓
                  </button>
                )}
              </div>
            </div>
          ))
        )}

        <div style={{ marginTop: '30px', padding: '20px', background: '#f9f9f9', borderRadius: '12px' }}>
          <h3 style={{ marginBottom: '15px', fontSize: '16px' }}>💡 公告板功能</h3>
          <ul style={{ fontSize: '13px', color: '#666', lineHeight: '1.8', paddingLeft: '20px' }}>
            <li><strong>紧急公告</strong>: 红色标识，优先显示在最上方</li>
            <li><strong>重要公告</strong>: 黄色标识，重要性仅次于紧急公告</li>
            <li><strong>有效期设置</strong>: 可以设置公告的过期时间</li>
            <li><strong>回执功能</strong>: 开启后，成员需要确认阅读</li>
            <li><strong>已读统计</strong>: 查看有多少人已经确认阅读公告</li>
          </ul>
        </div>
      </div>

      {showCreateModal && (
        <div className="modal" onClick={() => setShowCreateModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>发布新公告</h3>
              <button className="modal-close" onClick={() => setShowCreateModal(false)}>
                ×
              </button>
            </div>

            <div className="form-group">
              <label>标题 *</label>
              <input
                type="text"
                value={newAnnouncement.title}
                onChange={(e) => setNewAnnouncement({ ...newAnnouncement, title: e.target.value })}
                placeholder="输入公告标题"
              />
            </div>

            <div className="form-group">
              <label>内容 *</label>
              <textarea
                value={newAnnouncement.content}
                onChange={(e) => setNewAnnouncement({ ...newAnnouncement, content: e.target.value })}
                placeholder="输入公告内容"
                rows={5}
                style={{
                  width: '100%',
                  padding: '10px 15px',
                  border: '2px solid #f0f0f0',
                  borderRadius: '8px',
                  fontSize: '14px',
                  resize: 'vertical',
                  fontFamily: 'inherit'
                }}
              />
            </div>

            <div className="form-group">
              <label>优先级</label>
              <select
                value={newAnnouncement.priority}
                onChange={(e) => setNewAnnouncement({ ...newAnnouncement, priority: e.target.value })}
                className="filter-select"
                style={{ width: '100%' }}
              >
                <option value="normal">普通</option>
                <option value="important">重要</option>
                <option value="urgent">紧急</option>
              </select>
            </div>

            <div className="form-group">
              <label>有效期至 (可选)</label>
              <input
                type="datetime-local"
                value={newAnnouncement.expiresAt}
                onChange={(e) => setNewAnnouncement({ ...newAnnouncement, expiresAt: e.target.value })}
              />
            </div>

            <div className="form-group">
              <div className="checkbox-group">
                <input
                  type="checkbox"
                  id="requireReceipt"
                  checked={newAnnouncement.requireReceipt}
                  onChange={(e) => setNewAnnouncement({ ...newAnnouncement, requireReceipt: e.target.checked })}
                />
                <label htmlFor="requireReceipt">需要回执</label>
              </div>
            </div>

            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setShowCreateModal(false)}>
                取消
              </button>
              <button className="btn" onClick={handleCreateAnnouncement}>
                发布
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default BulletinBoard;
