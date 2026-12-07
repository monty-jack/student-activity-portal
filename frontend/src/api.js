// Iframe-safe storage (never crashes in Safari / Incognito inside Apps Script)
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

// Lightweight client-side cache for instant tab switching
const tabCache = new Map();

export function getCached(key) {
  return tabCache.get(key) || null;
}

export function setCached(key, data) {
  tabCache.set(key, data);
}

export function clearAllCache() {
  tabCache.clear();
}

let unauthorizedHandler = null;
export function onUnauthorized(fn) {
  unauthorizedHandler = fn;
}

export function callApi(fnName, ...args) {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.google?.script?.run) {
      reject(new Error('Open this portal via your deployed Google Apps Script Web App URL.'));
      return;
    }
    const runner = window.google.script.run
      .withSuccessHandler((res) => {
        if (!res) return reject(new Error('Empty response from server.'));
        if (!res.success) {
          if (res.error?.code === 'UNAUTHORIZED' && unauthorizedHandler) {
            unauthorizedHandler();
          }
          return reject(new Error(res.error?.message || 'Request failed.'));
        }
        resolve(res.data);
      })
      .withFailureHandler((err) => {
        reject(new Error(err?.message || 'Network or server error.'));
      });
    runner[fnName](...args);
  });
}
