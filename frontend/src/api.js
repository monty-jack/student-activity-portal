// Set VITE_GAS_URL in Cloudflare Pages Environment Variables OR paste your /exec URL below:
const GAS_API_URL = import.meta.env.VITE_GAS_URL || 'https://script.google.com/macros/s/AKfycbwPjTZafpfYIGb6wwKmL8WtluSj3JWzo1zvkv69ozE0DJyzjmQRIVajTd8LYMR47nbS/exec';

export const safeStore = {
  get(key) {
    try {
      return window.localStorage.getItem(key) || window.sessionStorage.getItem(key) || '';
    } catch {
      return '';
    }
  },
  set(key, val) {
    try { window.sessionStorage.setItem(key, val); } catch {}
    try { window.localStorage.setItem(key, val); } catch {}
  },
  del(key) {
    try { window.sessionStorage.removeItem(key); } catch {}
    try { window.localStorage.removeItem(key); } catch {}
  }
};

const tabCache = new Map();
export function getCached(key) { return tabCache.get(key) || null; }
export function setCached(key, data) { tabCache.set(key, data); }
export function clearAllCache() { tabCache.clear(); }

let unauthorizedHandler = null;
export function onUnauthorized(fn) { unauthorizedHandler = fn; }

function handleResponse(res) {
  if (!res) throw new Error('Empty response from server.');
  if (!res.success) {
    if (res.error?.code === 'UNAUTHORIZED' && unauthorizedHandler) {
      unauthorizedHandler();
    }
    throw new Error(res.error?.message || 'Request failed.');
  }
  return res.data;
}

export async function callApi(fnName, ...args) {
  // 1. Inside Google Apps Script HtmlService
  if (typeof window !== 'undefined' && window.google?.script?.run) {
    return new Promise((resolve, reject) => {
      const runner = window.google.script.run
        .withSuccessHandler((res) => {
          try { resolve(handleResponse(res)); } catch (e) { reject(e); }
        })
        .withFailureHandler((err) => {
          reject(new Error(err?.message || 'Network or server error.'));
        });
      runner[fnName](...args);
    });
  }

  // 2. Hosted on Cloudflare Pages / GitHub Pages / Localhost -> fetch Apps Script doPost
  if (!GAS_API_URL || GAS_API_URL.includes('PASTE_YOUR')) {
    throw new Error('Backend URL missing. Set VITE_GAS_URL in Cloudflare Pages.');
  }

  // Send as plain text (no custom headers) so browser skips CORS preflight OPTIONS
  const resp = await fetch(GAS_API_URL, {
    method: 'POST',
    redirect: 'follow',
    body: JSON.stringify({ fn: fnName, args })
  });

  if (!resp.ok) {
    throw new Error(`Server returned HTTP ${resp.status}`);
  }
  const json = await resp.json();
  return handleResponse(json);
}
