import Icon from './Icon.jsx';

export default function Sidebar({
  isAdmin, user, conversations, activeId, documents, busy, loadingHistory,
  newConversation, openConversation, removeDocument, fileInput, handleUpload,
  uploading, logout,
}) {
  return (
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
  );
}
