import React, { useState, useEffect, useRef } from 'react';

const EMOJIS = ['😀', '😃', '😄', '😁', '😅', '😂', '🤣', '😊', '😇', '🙂', '😉', '😌', '😍', '🥰', '😘', '😗', '😙', '😚', '😋', '😛', '😜', '🤪', '😝', '🤑', '🤗', '🤭', '🤫', '🤔', '🤐', '🤨', '😐', '😑', '😶', '😏', '😒', '🙄', '😬', '🤥', '😔', '😪', '🤤', '😴', '😷', '🤒', '🤕', '🤢', '🤮', '🤧', '🥵', '🥶', '🥴', '😵', '🤯', '🤠', '🥳', '😎', '🤓', '🧐', '😕', '😟', '🙁', '😮', '😯', '😲', '😳', '🥺', '😦', '😧', '😨', '😰', '😥', '😢', '😭', '😱', '😖', '😣', '😞', '😓', '😩', '😫', '🥱', '😤', '😡', '😠', '🤬', '😈', '👿', '💀', '☠️', '💩', '🤡', '👹', '👺', '👻', '👽', '👾', '🤖', '👍', '👎', '👌', '✌️', '🤞', '🤟', '🤘', '🤙', '👈', '👉', '👆', '👇', '☝️', '✋', '🤚', '🖐️', '🖖', '👋', '🤏', '✍️', '👏', '🙌', '🤲', '🙏', '💪', '🎉', '🎊', '❤️', '💔', '⭐', '🌟', '✨', '💫', '🔥', '💥', '💢', '💦', '💨', '📢', '📣'];

function GroupChat() {
  const [messages, setMessages] = useState([]);
  const [inputMessage, setInputMessage] = useState('');
  const [selectedDevice, setSelectedDevice] = useState(null);
  const [devices, setDevices] = useState([]);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [showMentions, setShowMentions] = useState(false);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    loadDevices();
    loadMessages('broadcast');

    const interval = setInterval(loadDevices, 5000);

    window.electronAPI.onMessageReceived((message) => {
      if (message.targetId === 'broadcast' || message.targetId === selectedDevice) {
        setMessages(prev => [...prev, message]);
        scrollToBottom();
      }
    });

    return () => clearInterval(interval);
  }, [selectedDevice]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const loadDevices = async () => {
    try {
      const deviceList = await window.electronAPI.getDevices();
      setDevices(deviceList);
    } catch (error) {
      console.error('Failed to load devices:', error);
    }
  };

  const loadMessages = async (roomId) => {
    try {
      const msgs = await window.electronAPI.getMessages({ roomId });
      setMessages(msgs);
    } catch (error) {
      console.error('Failed to load messages:', error);
    }
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSendMessage = async () => {
    if (!inputMessage.trim()) return;

    try {
      const mentions = extractMentions(inputMessage);
      
      if (selectedDevice) {
        await window.electronAPI.sendMessage({
          targetId: selectedDevice,
          message: inputMessage,
          type: 'text',
          mentions
        });
      } else {
        await window.electronAPI.broadcastMessage({
          message: inputMessage,
          type: 'text',
          mentions
        });
      }

      setInputMessage('');
      setShowMentions(false);
      loadMessages(selectedDevice || 'broadcast');
    } catch (error) {
      console.error('Failed to send message:', error);
    }
  };

  const extractMentions = (text) => {
    const mentions = [];
    const regex = /@(\S+)/g;
    let match;
    while ((match = regex.exec(text)) !== null) {
      const mentionedName = match[1];
      const device = devices.find(d => d.name === mentionedName);
      if (device) {
        mentions.push(device.id);
      }
    }
    return mentions;
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleEmojiSelect = (emoji) => {
    setInputMessage(prev => prev + emoji);
    inputRef.current?.focus();
  };

  const handleSearch = async () => {
    if (!searchQuery.trim()) return;

    try {
      const results = await window.electronAPI.searchMessages({ query: searchQuery });
      setSearchResults(results);
    } catch (error) {
      console.error('Failed to search messages:', error);
    }
  };

  const handleScreenshotPaste = async (e) => {
    const items = e.clipboardData.items;
    for (let item of items) {
      if (item.type.indexOf('image') !== -1) {
        const blob = item.getAsFile();
        const reader = new FileReader();
        reader.onload = (event) => {
          const base64 = event.target.result;
          setInputMessage(prev => prev + `\n[图片: ${base64.substring(0, 50)}...]\n`);
        };
        reader.readAsDataURL(blob);
      }
    }
  };

  const handleInputChange = (e) => {
    const value = e.target.value;
    setInputMessage(value);

    if (value.includes('@')) {
      setShowMentions(true);
    } else {
      setShowMentions(false);
    }
  };

  const filteredMentions = showMentions && inputMessage.includes('@')
    ? devices.filter(d => 
        d.name.toLowerCase().includes(inputMessage.split('@').pop().toLowerCase())
      )
    : devices;

  const formatTime = (timestamp) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
  };

  const getReadCount = (message) => {
    const otherDevices = devices.length;
    const readCount = message.readBy ? message.readBy.length - 1 : 0;
    return `${readCount}/${otherDevices}`;
  };

  return (
    <div className="panel">
      <div className="panel-header">
        <h2>💬 {selectedDevice ? '私聊' : '群聊'}</h2>
        <div className="header-actions" style={{ display: 'flex', gap: '10px' }}>
          <select
            value={selectedDevice || ''}
            onChange={(e) => {
              setSelectedDevice(e.target.value || null);
              loadMessages(e.target.value || 'broadcast');
            }}
            className="filter-select"
          >
            <option value="">群聊 (所有人)</option>
            {devices.map(device => (
              <option key={device.id} value={device.id}>
                私聊: {device.name}
              </option>
            ))}
          </select>
          <button
            className="btn btn-secondary"
            onClick={() => setShowSearch(!showSearch)}
          >
            🔍 搜索消息
          </button>
        </div>
      </div>

      {showSearch && (
        <div style={{ padding: '15px 20px', borderBottom: '1px solid #f0f0f0', background: '#f9f9f9' }}>
          <div className="search-box">
            <input
              type="text"
              className="search-input"
              placeholder="输入关键词搜索消息..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
            />
            <button className="btn" onClick={handleSearch}>搜索</button>
          </div>
          {searchResults.length > 0 && (
            <div style={{ maxHeight: '200px', overflowY: 'auto' }}>
              {searchResults.map(result => (
                <div key={result.id} style={{ padding: '10px', borderBottom: '1px solid #f0f0f0' }}>
                  <div style={{ fontWeight: '600', fontSize: '13px' }}>
                    {result.senderName} - {formatTime(result.timestamp)}
                  </div>
                  <div style={{ fontSize: '14px', marginTop: '5px' }}>{result.content}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="chat-messages">
        {messages.length === 0 ? (
          <div className="empty-state">
            <div className="icon">💬</div>
            <h3>暂无消息</h3>
            <p>开始发送消息吧！</p>
          </div>
        ) : (
          messages.map(message => (
            <div
              key={message.id}
              className={`message ${message.senderId === 'local' ? 'sent' : 'received'}`}
            >
              <div className="message-sender">{message.senderName}</div>
              <div className="message-content">{message.content}</div>
              <div className="message-time">{formatTime(message.timestamp)}</div>
              {message.targetId !== 'broadcast' && (
                <div className="message-reads">已读: {getReadCount(message)}</div>
              )}
            </div>
          ))
        )}
        <div ref={messagesEndRef} />
      </div>

      <div className="chat-input-area">
        {showMentions && filteredMentions.length > 0 && (
          <div style={{
            background: 'white',
            border: '1px solid #f0f0f0',
            borderRadius: '8px',
            marginBottom: '10px',
            maxHeight: '150px',
            overflowY: 'auto'
          }}>
            {filteredMentions.map(device => (
              <div
                key={device.id}
                style={{
                  padding: '8px 12px',
                  cursor: 'pointer',
                  borderBottom: '1px solid #f0f0f0'
                }}
                onClick={() => {
                  const atIndex = inputMessage.lastIndexOf('@');
                  const newMessage = inputMessage.substring(0, atIndex) + '@' + device.name + ' ';
                  setInputMessage(newMessage);
                  setShowMentions(false);
                  inputRef.current?.focus();
                }}
              >
                <span style={{ fontWeight: '600' }}>{device.name}</span>
                <span style={{ marginLeft: '10px', fontSize: '12px', color: '#666' }}>
                  {device.department}
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="chat-toolbar">
          <div style={{ position: 'relative' }}>
            <button
              className="toolbar-btn"
              onClick={() => setShowEmojiPicker(!showEmojiPicker)}
              title="表情"
            >
              😊
            </button>
            {showEmojiPicker && (
              <div className="emoji-picker">
                {EMOJIS.map((emoji, index) => (
                  <button
                    key={index}
                    className="emoji-btn"
                    onClick={() => {
                      handleEmojiSelect(emoji);
                      setShowEmojiPicker(false);
                    }}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}
          </div>
          <button className="toolbar-btn" onClick={() => inputRef.current?.focus()} title="截图粘贴">
            🖼️
          </button>
          <button className="toolbar-btn" title="发送文件">
            📎
          </button>
        </div>

        <div className="chat-input-wrapper">
          <textarea
            ref={inputRef}
            className="chat-input"
            placeholder={selectedDevice ? "输入私信..." : "输入群消息... (按 Enter 发送，@ 提及成员)"}
            value={inputMessage}
            onChange={handleInputChange}
            onKeyDown={handleKeyPress}
            onPaste={handleScreenshotPaste}
            rows={1}
          />
          <button className="btn" onClick={handleSendMessage}>
            发送
          </button>
        </div>
      </div>
    </div>
  );
}

export default GroupChat;
