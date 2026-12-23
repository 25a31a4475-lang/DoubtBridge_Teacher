const TOKEN_KEY = 'doubt_bridge_token';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export async function apiFetch(path, options = {}) {
  const token = getToken();
  const headers = { ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;

  const isFormData = options.body instanceof FormData;
  if (!isFormData && options.body && typeof options.body === 'object' && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const body =
    !isFormData && options.body && typeof options.body === 'object'
      ? JSON.stringify(options.body)
      : options.body;

  const response = await fetch(path, {
    ...options,
    headers,
    body,
  });

  if (response.status === 204) return null;

  let data = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    data = await response.json();
  } else {
    data = await response.text();
  }

  if (!response.ok) {
    let message = 'Something went wrong. Please try again.';
    if (data && typeof data === 'object') {
      if (typeof data.detail === 'string') message = data.detail;
      else if (Array.isArray(data.detail)) {
        message = data.detail.map((e) => e.msg || JSON.stringify(e)).join(' ');
      } else if (data.message) message = data.message;
    } else if (typeof data === 'string' && data.trim()) {
      message = data.slice(0, 220);
    }
    const err = new Error(message);
    err.status = response.status;
    err.data = data;
    throw err;
  }

  return data;
}
