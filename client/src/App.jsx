import { useEffect, useMemo, useRef, useState } from 'react';
import { useChat } from '@ai-sdk/react';
import { TextStreamChatTransport } from 'ai';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';
const authHeaders = (token) => ({ Authorization: 'Bearer ' + token });
const readJson = async (response) => { const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Request failed'); return data; };

function Icon({ name }) {
  const paths = {
    spark: <><path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-2-5.8L4 11l6-2.2L12 3Z"/></>,
    paperclip: <><path d="m21.4 11.1-8.5 8.5a5 5 0 0 1-7.1-7.1l9.2-9.2a3.5 3.5 0 0 1 5 5l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5"/></>,
    upload: <><path d="M12 16V4m-4 4 4-4 4 4"/><path d="M20 16.5v3A1.5 1.5 0 0 1 18.5 21h-13A1.5 1.5 0 0 1 4 19.5v-3"/></>,
    file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8M8 17h8"/></>,
    send: <><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></>,
    trash: <><path d="M3 6h18M8 6V4h8v2m3 0-1 15H6L5 6m4 4v7m6-7v7"/></>,
    bot: <><rect x="4" y="7" width="16" height="13" rx="3"/><path d="M12 3v4m-4 5h.01M16 12h.01M8 16h8"/></>,
    plus: <><path d="M12 5v14M5 12h14"/></>,
    logout: <><path d="M10 17l5-5-5-5m5 5H3"/><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6"/></>,
  };
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const response = await fetch(API_URL + '/api/auth/' + (mode === 'login' ? 'login' : 'signup'), {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password }),
      });
      onAuthenticated(await readJson(response));
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  return <main className="auth-screen"><form className="auth-card" onSubmit={submit}>
    <div className="auth-logo"><Icon name="spark"/> atlas<span>.ai</span></div>
    <h1>{mode === 'login' ? 'Welcome back' : 'Create your account'}</h1>
    <p>Sign in to access your saved conversations and shared knowledge.</p>
    {mode === 'signup' && <label>Your name<input value={name} onChange={e=>setName(e.target.value)} required autoComplete="name"/></label>}
    <label>Email address<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required autoComplete="email"/></label>
    <label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required minLength={mode === 'signup' ? 10 : 1} autoComplete={mode === 'login' ? 'current-password' : 'new-password'}/></label>
    {mode === 'signup' && <small className="auth-hint">Use at least 10 characters. New accounts are regular users.</small>}
    {error && <div className="error-banner">{error}</div>}
    <button className="auth-submit" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}</button>
    <button type="button" className="auth-switch" onClick={()=>{setMode(mode==='login'?'signup':'login');setError('');}}>{mode==='login' ? 'New here? Create an account' : 'Already registered? Sign in'}</button>
  </form></main>;
}

function MessageText({ message, onAsk, busy }) {
  const text = (message.parts || []).filter((part) => part.type === 'text').map((part) => part.text).join('');
  const suggestions = message.role === 'assistant'
    ? (/economy|premium|first|insurance plan/i.test(text)
      ? ['Compare the plans', 'What add-ons can I choose?', 'Explain the deductibles']
      : ['Can you explain that more simply?', 'What should I know next?']) : [];
  return <div className="message-content">{message.attachments?.length > 0 && <div className="message-attachments">{message.attachments.map(file=><span className="message-attachment" key={file.id || file.filename}><Icon name="file"/>{file.filename}</span>)}</div>}<div className="message-text">{text}</div>{suggestions.length > 0 && <div className="follow-up-actions">{suggestions.map(s=><button type="button" key={s} disabled={busy} onClick={()=>onAsk(s)}>{s} ↗</button>)}</div>}</div>;
}

export default function App() {
  const [session, setSession] = useState(() => {
    try { return JSON.parse(localStorage.getItem('atlas-session') || 'null'); } catch { return null; }
  });
  const [authChecked, setAuthChecked] = useState(false);
  const [conversations, setConversations] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [input, setInput] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [uploadMessage, setUploadMessage] = useState('');
  const [uploading, setUploading] = useState(false);
  const [pendingAttachments, setPendingAttachments] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const fileInput = useRef(null);
  const chatFileInput = useRef(null);
  const pendingAttachmentsRef = useRef([]);
  const bottomRef = useRef(null);
  const activeIdRef = useRef(null);
  activeIdRef.current = activeId;
  const token = session?.token;
  const user = session?.user;
  const isAdmin = user?.role === 'admin';

  const transport = useMemo(() => new TextStreamChatTransport({
    api: API_URL + '/api/chat',
    headers: authHeaders(token),
    prepareSendMessagesRequest: ({ messages }) => ({ body: { messages, conversationId: activeIdRef.current, attachmentIds: pendingAttachmentsRef.current.map(file => file.id) } }),
  }), [token]);
  const { messages, sendMessage, status, setMessages, error, stop } = useChat({ transport });
  const busy = status === 'submitted' || status === 'streaming';

  useEffect(() => {
    let cancelled = false;
    async function validate() {
      if (!token) { setAuthChecked(true); return; }
      try {
        const response = await fetch(API_URL + '/api/auth/me', { headers: authHeaders(token) });
        const data = await readJson(response);
        if (!cancelled) setSession(current => ({ ...current, user: data.user }));
      } catch { localStorage.removeItem('atlas-session'); if (!cancelled) setSession(null); }
      finally { if (!cancelled) setAuthChecked(true); }
    }
    validate();
    return () => { cancelled = true; };
  }, []);

  async function api(path, options = {}) {
    const response = await fetch(API_URL + path, { ...options, headers: { ...authHeaders(token), ...(options.headers || {}) } });
    return readJson(response);
  }
  async function loadConversations() {
    const data = await api('/api/conversations');
    setConversations(data.conversations || []);
  }
  async function loadDocuments() {
    if (!isAdmin) return;
    const data = await api('/api/documents');
    setDocuments(data.documents || []);
  }
  useEffect(() => {
    if (!token || !user) return;
    loadConversations().catch(e=>setErrorMessage(e.message));
    loadDocuments().catch(e=>setErrorMessage(e.message));
  }, [token, user?.id, user?.role]);
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  function authenticate(data) {
    const next = data;
    localStorage.setItem('atlas-session', JSON.stringify(next));
    setSession(next); setAuthChecked(true);
  }
  function logout() {
    stop(); localStorage.removeItem('atlas-session'); setSession(null);
    setConversations([]); setDocuments([]); setActiveId(null); activeIdRef.current = null; setMessages([]); setPendingAttachments([]); pendingAttachmentsRef.current = [];
  }
  async function newConversation() {
    try {
      if (busy) return;
      const data = await api('/api/conversations', { method: 'POST' });
      const conversation = data.conversation;
      setConversations(items => [conversation, ...items]);
      setActiveId(conversation._id); activeIdRef.current = conversation._id;
      setMessages([]); setInput(''); setPendingAttachments([]); pendingAttachmentsRef.current = []; setErrorMessage('');
    } catch (e) { setErrorMessage(e.message); }
  }
  async function openConversation(id) {
    if (busy || id === activeId) return;
    setLoadingHistory(true); setErrorMessage('');
    try {
      const data = await api('/api/conversations/' + id);
      activeIdRef.current = id; setActiveId(id); setMessages(data.messages || []);
      setPendingAttachments([]); pendingAttachmentsRef.current = [];
    } catch (e) { setErrorMessage(e.message); }
    finally { setLoadingHistory(false); }
  }
  async function submit(event) {
    event.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    setErrorMessage('');
    try {
      let id = activeIdRef.current;
      if (!id) {
        const created = await api('/api/conversations', { method: 'POST' });
        id = created.conversation._id;
        activeIdRef.current = id; setActiveId(id);
        setConversations(items => [created.conversation, ...items]);
      }
      pendingAttachmentsRef.current = pendingAttachments;
      sendMessage({ text });
      setPendingAttachments([]);
      window.setTimeout(() => { pendingAttachmentsRef.current = []; }, 1000);
      setInput('');
      setTimeout(() => loadConversations().catch(()=>{}), 1500);
    } catch (e) { setErrorMessage(e.message); }
  }

  async function handleChatFileSelect(event) {
    const selected = Array.from(event.target.files || []);
    event.target.value = '';
    if (!selected.length) return;
    const remaining = 3 - pendingAttachments.length;
    if (remaining <= 0 || selected.length > remaining) {
      setErrorMessage('You can attach up to 3 files to one question.');
      return;
    }
    setUploading(true); setErrorMessage('');
    try {
      let conversationId = activeIdRef.current;
      if (!conversationId) {
        const created = await api('/api/conversations', { method: 'POST' });
        conversationId = created.conversation._id;
        activeIdRef.current = conversationId;
        setActiveId(conversationId);
        setConversations(items => [created.conversation, ...items]);
      }
      const uploaded = [];
      for (const file of selected) {
        const form = new FormData();
        form.append('file', file);
        form.append('conversationId', conversationId);
        const data = await api('/api/chat/attachments', { method: 'POST', body: form });
        uploaded.push(data.attachment);
      }
      setPendingAttachments(current => [...current, ...uploaded]);
    } catch (error) { setErrorMessage(error.message); }
    finally { setUploading(false); }
  }

  async function removePendingAttachment(id) {
    try {
      await api('/api/chat/attachments/' + id, { method: 'DELETE' });
      setPendingAttachments(current => current.filter(file => file.id !== id));
    } catch (error) { setErrorMessage(error.message); }
  }

  async function handleUpload(event) {
    const selected = Array.from(event.target.files || []);
    if (!selected.length) return;
    setUploading(true); setUploadMessage('Processing and indexing documents…'); setErrorMessage('');
    try {
      for (const file of selected) {
        const form = new FormData(); form.append('file', file);
        const data = await api('/api/documents', { method: 'POST', body: form });
        setUploadMessage('Added ' + file.name + ' (' + data.chunks + ' searchable chunks)');
      }
      await loadDocuments();
    } catch (e) { setErrorMessage(e.message); setUploadMessage(''); }
    finally { setUploading(false); event.target.value = ''; }
  }
  async function removeDocument(id) {
    if (!window.confirm('Remove this document from the shared knowledge base?')) return;
    try { await api('/api/documents/' + id, { method: 'DELETE' }); await loadDocuments(); }
    catch (e) { setErrorMessage(e.message); }
  }

  if (!authChecked) return <div className="auth-screen"><div className="auth-card">Loading your Atlas AI session…</div></div>;
  if (!session || !user) return <AuthScreen onAuthenticated={authenticate}/>;

  return <main className="app-shell">
    <aside className="sidebar">
      <a className="brand" href="#"><span className="brand-mark"><Icon name="spark"/></span><span>atlas<span className="brand-light">.ai</span></span></a>
      <button className="new-chat" onClick={newConversation}><Icon name="plus"/> New conversation</button>
      <div className="side-label">YOUR CONVERSATIONS <span>{conversations.length}</span></div>
      <div className="conversation-list">
        {conversations.length === 0 && <div className="empty-docs">Your saved conversations will appear here.</div>}
        {conversations.map(c=><button key={c._id} className={'conversation-item '+(c._id===activeId?'active':'')} onClick={()=>openConversation(c._id)} disabled={busy || loadingHistory} title={c.title}>{c.title || 'New conversation'}</button>)}
      </div>
      {isAdmin && <>
        <div className="side-label admin-label">ADMIN · KNOWLEDGE BASE <span>{documents.length}</span></div>
        <div className="document-list">
          {documents.map(doc=><div className="document-row" key={doc._id}><span className="doc-icon"><Icon name="file"/></span><span className="doc-meta"><strong title={doc.filename}>{doc.filename}</strong><small>{doc.chunks} indexed chunks</small></span><button className="icon-button delete-button" title="Delete document" onClick={()=>removeDocument(doc._id)}><Icon name="trash"/></button></div>)}
          {documents.length===0 && <div className="empty-docs">No shared documents yet. Add approved knowledge for all users.</div>}
        </div>
        <div className="sidebar-bottom"><button className="upload-button" onClick={()=>fileInput.current?.click()} disabled={uploading}><Icon name="upload"/>{uploading?'Processing…':'Add knowledge documents'}</button><input ref={fileInput} type="file" accept=".pdf,.txt,.md,.docx" multiple hidden onChange={handleUpload}/><p>Shared knowledge · PDF, DOCX, TXT, MD · 10 MB max</p></div>
      </>}
      <div className="account-panel"><div><strong>{user.name}</strong><small>{user.email} · {user.role}</small></div><button title="Sign out" onClick={logout}><Icon name="logout"/></button></div>
    </aside>
    <section className="main-panel">
      <header className="topbar"><div><span className="online-dot"/> ATLAS AI WORKSPACE</div><div className="model-pill"><span/> Shared knowledge assistant</div></header>
      <div className="chat-area">
        {messages.length===0 ? <div className="welcome compact-welcome"><div className="welcome-icon"><Icon name="spark"/></div><div className="eyebrow">ATLAS AI</div><h1>How can I help<br/><span>you today?</span></h1><p>Ask a question and I’ll use the approved knowledge available to your workspace.</p></div> :
          <div className="messages">{messages.map(message=><article className={'message '+(message.role==='user'?'user-message':'assistant-message')} key={message.id}><div className="avatar">{message.role==='user'?'YOU':<Icon name="bot"/>}</div><div className="message-body"><div className="message-author">{message.role==='user'?'You':'Atlas AI'}</div><MessageText message={message} busy={busy} onAsk={text=>sendMessage({text})}/></div></article>)}{busy&&<div className="thinking"><span/><span/><span/><small>Thinking…</small></div>}<div ref={bottomRef}/></div>}
      </div>
      {(errorMessage||error)&&<div className="error-banner">{errorMessage||error?.message}</div>}
      {uploadMessage&&<div className="upload-status">{uploadMessage}</div>}
      <div className="composer-wrap">{pendingAttachments.length > 0 && <div className="pending-attachments">{pendingAttachments.map(file=><span className="pending-attachment" key={file.id}><Icon name="file"/>{file.filename}<button type="button" onClick={()=>removePendingAttachment(file.id)} aria-label={'Remove '+file.filename}>×</button></span>)}</div>}<form className="composer" onSubmit={submit}><input ref={chatFileInput} type="file" accept=".pdf,.docx,.txt,.md" multiple hidden onChange={handleChatFileSelect}/><button type="button" className="attach-button" title="Attach files" onClick={()=>chatFileInput.current?.click()} disabled={busy || uploading}><Icon name="paperclip"/></button><textarea value={input} onChange={e=>setInput(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();submit(e);}}} placeholder={uploading ? 'Reading your file…' : 'Ask Atlas AI anything…'} rows={1} disabled={busy || uploading}/>{busy?<button type="button" className="send-button stop-button" onClick={stop}>Stop</button>:<button type="submit" className="send-button" disabled={!input.trim()}><Icon name="send"/></button>}</form><div className="composer-caption">Attach up to 3 PDF, DOCX, TXT or MD files (10 MB each). Files stay private to this conversation.</div></div>
    </section>
  </main>;
}
