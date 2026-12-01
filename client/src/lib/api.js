export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';

export const authHeaders = (token) => ({ Authorization: `Bearer ${token}` });

export async function readJson(response) {
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Request failed');
  return data;
}
