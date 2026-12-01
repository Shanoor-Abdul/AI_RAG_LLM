import { useEffect, useMemo, useRef, useState } from 'react';
import { useChat } from '@ai-sdk/react';
import { TextStreamChatTransport } from 'ai';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';

function Icon({ name }) {
  const paths = {
    spark: <><path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-2-5.8L4 11l6-2.2L12 3Z"/><path d="m19 14 1.2 2.8L23 18l-2.8 1.2L19 22l-1.2-2.8L15 18l2.8-1.2L19 14Z"/></>,
    upload: <><path d="M12 16V4m-4 4 4-4 4 4"/><path d="M20 16.5v3A1.5 1.5 0 0 1 18.5 21h-13A1.5 1.5 0 0 1 4 19.5v-3"/></>,
    file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8M8 17h8"/></>,
    send: <><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></>,
    trash: <><path d="M3 6h18M8 6V4h8v2m3 0-1 15H6L5 6m4 4v7m6-7v7"/></>,
    bot: <><rect x="4" y="7" width="16" height="13" rx="3"/><path d="M12 3v4m-4 5h.01M16 12h.01M8 16h8"/></>,
    plus: <><path d="M12 5v14M5 12h14"/></>,
    book: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22Z"/><path d="M4 5v17"/></>,
  };
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

function MessageText({ message, onAsk }) {
  const text = (message.parts || []).filter((part) => part.type === 'text').map((part) => part.text).join('');
  const isAssistant = message.role === 'assistant';
  const isPlanAnswer = isAssistant && /economy|premium|first|insurance plan/i.test(text);
  const suggestions = isPlanAnswer
    ? ['Compare the plans in a simple way', 'What add-ons can I choose?', 'Help me understand the deductibles']
    : isAssistant
      ? ['Can you explain that more simply?', 'What should I know next?']
      : [];

  return (
    <div className="message-content">
      <div className="message-text">{text}</div>
      {suggestions.length > 0 && (
        <div className="follow-up-actions" aria-label="Suggested follow-up questions">
          {suggestions.map((suggestion) => (
            <button type="button" key={suggestion} onClick={() => onAsk(suggestion)}>{suggestion}<span aria-hidden="true"> ↗</span></button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function App() {
  const [documents, setDocuments] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [uploadMessage, setUploadMessage] = useState('');
  const [input, setInput] = useState('');
  const [apiError, setApiError] = useState('');
  const fileInput = useRef(null);
  const bottomRef = useRef(null);

  const transport = useMemo(() => new TextStreamChatTransport({
    api: API_URL + '/api/chat',
  }), []);
  const { messages, sendMessage, status, setMessages, error, stop } = useChat({ transport });

  async function loadDocuments() {
    try {
      const response = await fetch(API_URL + '/api/documents');
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not load documents');
      setDocuments(data.documents || []);
    } catch (err) {
      setApiError(err.message);
    }
  }

  useEffect(() => { loadDocuments(); }, []);
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  async function handleUpload(event) {
    const selected = Array.from(event.target.files || []);
    if (!selected.length) return;
    setUploading(true);
    setUploadMessage('Reading, chunking and embedding your files…');
    setApiError('');
    try {
      for (const file of selected) {
        const form = new FormData();
        form.append('file', file);
        const response = await fetch(API_URL + '/api/documents', { method: 'POST', body: form });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Upload failed');
        setUploadMessage('Added ' + file.name + ' (' + data.chunks + ' searchable chunks)');
      }
      await loadDocuments();
    } catch (err) {
      setApiError(err.message);
      setUploadMessage('');
    } finally {
      setUploading(false);
      event.target.value = '';
    }
  }

  async function removeDocument(id) {
    if (!window.confirm('Delete this document and its indexed chunks?')) return;
    try {
      const response = await fetch(API_URL + '/api/documents/' + id, { method: 'DELETE' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Delete failed');
      await loadDocuments();
    } catch (err) { setApiError(err.message); }
  }

  function submit(event) {
    event.preventDefault();
    const text = input.trim();
    if (!text || status === 'submitted' || status === 'streaming') return;
    setApiError('');
    sendMessage({ text });
    setInput('');
  }

  const busy = status === 'submitted' || status === 'streaming';

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#"><span className="brand-mark"><Icon name="spark" /></span><span>atlas<span className="brand-light">.ai</span></span></a>
        <button className="new-chat" onClick={() => { setMessages([]); setApiError(''); }}><Icon name="plus" /> New conversation</button>
        <div className="side-label">KNOWLEDGE BASE <span>{documents.length}</span></div>
        <div className="document-list">
          {documents.length === 0 && <div className="empty-docs">Your knowledge base is empty. Upload a document to get started.</div>}
          {documents.map((doc) => (
            <div className="document-row" key={doc._id}>
              <span className="doc-icon"><Icon name="file" /></span>
              <span className="doc-meta"><strong title={doc.filename}>{doc.filename}</strong><small>{doc.chunks} chunks</small></span>
              <button className="icon-button delete-button" title="Delete document" onClick={() => removeDocument(doc._id)}><Icon name="trash" /></button>
            </div>
          ))}
        </div>
        <div className="sidebar-bottom">
          <button className="upload-button" onClick={() => fileInput.current?.click()} disabled={uploading}><Icon name="upload" /> {uploading ? 'Processing…' : 'Add documents'}</button>
          <input ref={fileInput} type="file" accept=".pdf,.txt,.md,.docx" multiple hidden onChange={handleUpload} />
          <p>PDF, DOCX, TXT and Markdown · 10 MB max per file</p>
          <div className="privacy-note"><span className="status-dot" /> Local embeddings · Your MongoDB</div>
        </div>
      </aside>

      <section className="main-panel">
        <header className="topbar">
          <div><span className="online-dot" /> AI WORKSPACE</div>
          <div className="model-pill"><span /> OpenRouter · Free models</div>
        </header>
        <div className="chat-area">
          {messages.length === 0 ? (
            <div className="welcome">
              <div className="welcome-icon"><Icon name="spark" /></div>
              <div className="eyebrow">YOUR PRIVATE KNOWLEDGE ASSISTANT</div>
              <h1>Answers grounded in<br /><span>what you know.</span></h1>
              <p>Upload your documents, ask questions, and get helpful answers with relevant context retrieved from your own knowledge base.</p>
              <div className="suggestions">
                <button onClick={() => setInput('Summarize the documents I uploaded.')}> <Icon name="file" /><span><b>Summarize my files</b><small>Get the key ideas from your documents</small></span></button>
                <button onClick={() => setInput('What are the most important topics in my knowledge base?')}><Icon name="book" /><span><b>Explore my knowledge</b><small>Discover the main themes and topics</small></span></button>
              </div>
              <div className="welcome-hint">Start by adding a document from the left panel, or ask a general question.</div>
            </div>
          ) : (
            <div className="messages">
              {messages.map((message) => (
                <article className={'message ' + (message.role === 'user' ? 'user-message' : 'assistant-message')} key={message.id}>
                  <div className="avatar">{message.role === 'user' ? 'YOU' : <Icon name="bot" />}</div>
                  <div className="message-body"><div className="message-author">{message.role === 'user' ? 'You' : 'Atlas AI'}</div><MessageText message={message} onAsk={(text) => { if (!busy) sendMessage({ text }); }} /></div>
                </article>
              ))}
              {busy && <div className="thinking"><span /><span /><span /> <small>Thinking with your knowledge base…</small></div>}
              <div ref={bottomRef} />
            </div>
          )}
        </div>
        {(apiError || error) && <div className="error-banner">{apiError || error?.message || 'Something went wrong.'}</div>}
        {uploadMessage && <div className="upload-status">{uploadMessage}</div>}
        <div className="composer-wrap">
          <form className="composer" onSubmit={submit}>
            <textarea value={input} onChange={(event) => setInput(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); submit(event); } }} placeholder="Ask anything about your documents…" rows={1} disabled={busy} />
            {busy ? <button type="button" className="send-button stop-button" onClick={stop}>Stop</button> : <button type="submit" className="send-button" disabled={!input.trim()}><Icon name="send" /></button>}
          </form>
          <div className="composer-caption">AI can make mistakes. Verify important information in your source documents.</div>
        </div>
      </section>
    </main>
  );
}
