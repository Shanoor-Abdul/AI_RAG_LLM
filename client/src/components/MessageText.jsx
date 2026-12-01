import Icon from './Icon.jsx';

export default function MessageText({ message, onAsk, busy }) {
  const text = (message.parts || []).filter((part) => part.type === 'text').map((part) => part.text).join('');
  const suggestions = message.role === 'assistant'
    ? (/economy|premium|first|insurance plan/i.test(text)
      ? ['Compare the plans', 'What add-ons can I choose?', 'Explain the deductibles']
      : ['Can you explain that more simply?', 'What should I know next?']) : [];
  return <div className="message-content">{message.attachments?.length > 0 && <div className="message-attachments">{message.attachments.map(file=><span className="message-attachment" key={file.id || file.filename}><Icon name="file"/>{file.filename}</span>)}</div>}<div className="message-text">{text}</div>{suggestions.length > 0 && <div className="follow-up-actions">{suggestions.map(s=><button type="button" key={s} disabled={busy} onClick={()=>onAsk(s)}>{s} ↗</button>)}</div>}</div>;
}
