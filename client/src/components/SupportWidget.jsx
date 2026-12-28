import { useEffect, useRef, useState } from 'react';
import { MessageCircle, Send, X } from 'lucide-react';
import { io } from 'socket.io-client';
import { get, getToken } from '../services/api';

export default function SupportWidget() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [connected, setConnected] = useState(false);
  const socketRef = useRef(null);
  const endRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    get('/chat/me').then(setMessages).catch(() => {});
    const socket = io(import.meta.env.VITE_SOCKET_URL || '/', { auth: { token: getToken() }, transports: ['websocket', 'polling'] });
    socketRef.current = socket;
    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));
    socket.on('chat:message', (message) => setMessages((current) => current.some((item) => item._id === message._id) ? current : [...current, message]));
    return () => { socket.disconnect(); socketRef.current = null; };
  }, [open]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages, open]);

  function sendMessage(event) {
    event.preventDefault();
    const clean = text.trim();
    if (!clean || !socketRef.current?.connected) return;
    socketRef.current.emit('chat:send', { text: clean }, (result) => {
      if (!result?.ok) return;
      setMessages((current) => current.some((item) => item._id === result.message._id) ? current : [...current, result.message]);
    });
    setText('');
  }

  return <>
    <button className="support-launcher" onClick={() => setOpen((value) => !value)} aria-label={open ? 'Close support chat' : 'Open support chat'}>{open ? <X size={20} /> : <MessageCircle size={20} />}<span>Need a hand?</span></button>
    {open && <section className="support-widget"><div className="support-widget-head"><div><strong>A note to Roomkey</strong><span>{connected ? 'We’re here with you' : 'Connecting to support…'}</span></div><button onClick={() => setOpen(false)}><X size={17} /></button></div><div className="support-widget-messages">{messages.length ? messages.map((message) => <div key={message._id} className={`chat-bubble ${message.senderRole === 'customer' ? 'mine' : ''}`}><p>{message.text}</p><time>{new Date(message.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time></div>) : <div className="chat-welcome"><MessageCircle size={24} /><strong>How can we help?</strong><p>Send us a message and our team will get back to you here.</p></div>}<div ref={endRef} /></div><form className="support-widget-form" onSubmit={sendMessage}><input value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a message…" maxLength={2000} /><button disabled={!text.trim() || !connected} aria-label="Send message"><Send size={17} /></button></form></section>}
  </>;
}
