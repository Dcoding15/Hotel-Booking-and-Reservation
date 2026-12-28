import { useEffect, useRef, useState } from 'react';
import { MessageCircle, Send } from 'lucide-react';
import { io } from 'socket.io-client';
import { get, post, getToken } from '../services/api';

export default function SupportConsole() {
  const [threads, setThreads] = useState([]);
  const [selected, setSelected] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [socket, setSocket] = useState(null);
  const endRef = useRef(null);
  const selectedRef = useRef(null);
  useEffect(() => { selectedRef.current = selected; }, [selected]);

  useEffect(() => {
    get('/chat/threads').then((list) => { setThreads(list); if (list.length) setSelected(list[0]); }).catch(console.error);
    const connection = io(import.meta.env.VITE_SOCKET_URL || '/', { auth: { token: getToken() }, transports: ['websocket', 'polling'] });
    setSocket(connection);
    connection.on('chat:message', (message) => {
      setMessages((current) => String(message.customerId) === String(selectedRef.current?.customerId)
        ? (current.some((item) => item._id === message._id) ? current : [...current, message]) : current);
      setThreads((current) => {
        const exists = current.some((item) => String(item.customerId) === String(message.customerId));
        if (!exists) return [{ customerId: message.customerId, customerName: message.senderRole === 'customer' ? 'New customer' : 'Customer', customerEmail: '', lastMessage: message.text, lastAt: message.createdAt, unreadForAdmin: message.senderRole === 'customer' ? 1 : 0 }, ...current];
        return current.map((item) => String(item.customerId) === String(message.customerId) ? { ...item, lastMessage: message.text, lastAt: message.createdAt, unreadForAdmin: message.senderRole === 'customer' ? (item.unreadForAdmin || 0) + 1 : 0 } : item).sort((a,b) => new Date(b.lastAt) - new Date(a.lastAt));
      });
    });
    return () => connection.disconnect();
    // Socket lifetime is tied to the admin console mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selected) return;
    get(`/chat/threads/${selected.customerId}`).then(setMessages).catch(console.error);
    post(`/chat/threads/${selected.customerId}/read`).catch(() => {});
    socket?.emit('chat:read', { customerId: selected.customerId });
    setThreads((current) => current.map((item) => String(item.customerId) === String(selected.customerId) ? { ...item, unreadForAdmin: 0 } : item));
  }, [selected?.customerId, socket]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  function send(event) {
    event.preventDefault();
    const clean = text.trim();
    if (!clean || !selected || !socket?.connected) return;
    socket.emit('chat:send', { text: clean, customerId: selected.customerId }, (result) => {
      if (!result?.ok) console.error(result?.message);
      else setMessages((current) => current.some((item) => item._id === result.message._id) ? current : [...current, result.message]);
    });
    setText('');
  }

  return <div className="support-console"><aside className="support-thread-list"><div className="support-list-head"><strong>Conversations</strong><span>{threads.length}</span></div>{threads.length ? threads.map((thread) => <button key={thread.customerId} className={`thread-item ${String(selected?.customerId) === String(thread.customerId) ? 'active' : ''}`} onClick={() => setSelected(thread)}><span className="thread-avatar">{thread.customerName?.slice(0,1).toUpperCase() || 'C'}</span><span className="thread-copy"><strong>{thread.customerName}</strong><small>{thread.lastMessage}</small></span>{thread.unreadForAdmin > 0 && <i>{thread.unreadForAdmin}</i>}</button>) : <div className="thread-empty">No conversations yet.</div>}</aside><section className="support-conversation">{selected ? <><div className="conversation-head"><span className="thread-avatar">{selected.customerName?.slice(0,1).toUpperCase() || 'C'}</span><div><strong>{selected.customerName}</strong><small>{selected.customerEmail}</small></div></div><div className="conversation-messages">{messages.length ? messages.map((message) => <div key={message._id} className={`chat-bubble ${message.senderRole === 'admin' ? 'mine' : ''}`}><p>{message.text}</p><time>{new Date(message.createdAt).toLocaleString()}</time></div>) : <div className="chat-welcome"><MessageCircle size={24} /><p>Start the conversation with this customer.</p></div>}<div ref={endRef} /></div><form className="conversation-form" onSubmit={send}><input value={text} onChange={(e) => setText(e.target.value)} placeholder="Reply to customer…" maxLength={2000} /><button disabled={!text.trim() || !socket?.connected}><Send size={17} /> Send</button></form></> : <div className="support-no-selection"><MessageCircle size={30} /><strong>Select a conversation</strong><p>Customer messages will appear here.</p></div>}</section></div>;
}
