import { useEffect, useMemo, useRef, useState } from 'react';
import { useChat } from '@ai-sdk/react';
import { TextStreamChatTransport } from 'ai';
import Icon from './components/Icon.jsx';
import AuthScreen from './components/AuthScreen.jsx';
import MessageText from './components/MessageText.jsx';
import { API_URL, authHeaders, readJson } from './lib/api.js';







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
