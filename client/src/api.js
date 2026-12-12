export class ApiError extends Error {
  constructor(message, status, details) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details || [];
  }
}

async function request(path, options = {}) {
  const res = await fetch(path, {
    credentials: 'same-origin',
    ...options,
    headers: {
      Accept: 'application/json',
      ...(options.body && !(options.body instanceof FormData)
        ? { 'Content-Type': 'application/json' }
        : {}),
      ...(options.headers || {}),
    },
  });

  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    throw new ApiError(
      data?.error || `Request failed (${res.status})`,
      res.status,
      data?.errors || [],
    );
  }
  return data;
}

/** Upload with real progress reporting (fetch cannot report upload progress). */
function upload(path, method, formData, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, path, true);
    xhr.withCredentials = true;
    xhr.responseType = 'text';

    xhr.upload.onprogress = (event) => {
      if (!onProgress) return;
      if (event.lengthComputable) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      } else {
        onProgress(null);
      }
    };

    xhr.onload = () => {
      let data = null;
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        data = null;
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100);
        resolve(data);
      } else {
        reject(
          new ApiError(
            data?.error || `Upload failed (${xhr.status})`,
            xhr.status,
            data?.errors || [],
          ),
        );
      }
    };

    xhr.onerror = () => reject(new ApiError('Network error while uploading. Please try again.', 0));
    xhr.onabort = () => reject(new ApiError('Upload cancelled.', 0));
    xhr.send(formData);
  });
}

export const api = {
  me: () => request('/api/auth/me'),
  login: (username, password) =>
    request('/api/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) }),
  logout: () => request('/api/auth/logout', { method: 'POST' }),

  listMovies: ({ q = '', page = 1, limit = 12 } = {}) =>
    request(`/api/movies?${new URLSearchParams({ q, page: String(page), limit: String(limit) })}`),
  getMovie: (id) => request(`/api/movies/${encodeURIComponent(id)}`),

  adminMovies: ({ q = '', status = '' } = {}) =>
    request(`/api/admin/movies?${new URLSearchParams({ q, status })}`),
  createMovie: (formData, onProgress) => upload('/api/admin/movies', 'POST', formData, onProgress),
  updateMovie: (id, formData, onProgress) =>
    upload(`/api/admin/movies/${encodeURIComponent(id)}`, 'PUT', formData, onProgress),
  setStatus: (id, status) =>
    request(`/api/admin/movies/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  deleteMovie: (id) =>
    request(`/api/admin/movies/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};
