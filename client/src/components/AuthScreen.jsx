import { useState } from 'react';
import Icon from './Icon.jsx';
import { API_URL, readJson } from '../lib/api.js';

export default function AuthScreen({ onAuthenticated }) {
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
