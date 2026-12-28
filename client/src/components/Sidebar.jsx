import { useState } from 'react';
import Icon from './Icon.jsx';

export default function Sidebar({
  isAdmin, user, conversations, activeId, documents, busy, loadingHistory,
  newConversation, openConversation, removeDocument, fileInput, handleUpload,
  uploading, logout, renameConversation, exportConversation,
}) {
  const [search, setSearch] = useState("");
  const filtered = conversations.filter(c => (c.title || "New conversation").toLowerCase().includes(search.trim().toLowerCase()));
  return (
  <aside className="sidebar">
    <a className="brand" href="#"><span className="brand-mark"><Icon name="spark"/></span><span>atlas<span className="brand-light">.ai</span></span></a>
    <button className="new-chat" onClick={newConversation} disabled={busy || loadingHistory || uploading}><Icon name="plus"/> New conversation</button>
    <div className="side-label">YOUR CONVERSATIONS <span>{conversations.length}</span></div>
    <div className="conversation-list">
      {conversations.length === 0 && <div className="empty-docs">Your saved conversations will appear here.</div>}
      <input className="conversation-search" aria-label="Search conversations" placeholder="Search conversations" value={search} onChange={e=>setSearch(e.target.value)}/>
      {filtered.length === 0 && conversations.length > 0 && <div className="empty-docs">No matching conversations.</div>}
      {filtered.map(c=><div key={c._id} className="conversation-row"><button className={'conversation-item '+(c._id===activeId?'active':'')} onClick={()=>openConversation(c._id)} disabled={busy || loadingHistory || uploading} title={c.title}>{c.title || 'New conversation'}</button><button className="conversation-action" disabled={busy || loadingHistory || uploading} onClick={()=>renameConversation(c._id,c.title)} aria-label={'Rename '+c.title} title="Rename">✎</button><button className="conversation-action" disabled={busy || loadingHistory || uploading} onClick={()=>exportConversation(c._id)} aria-label={'Export '+c.title} title="Export transcript">↓</button></div>)}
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
  );
}
