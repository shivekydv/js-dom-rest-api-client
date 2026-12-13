// api.js - talks to the public FakeStoreAPI (async/await + fetch)
const BASE_URL = 'https://fakestoreapi.com';

export class ApiError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request(path, timeoutMs = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(BASE_URL + path, { signal: controller.signal });
    if (!res.ok) {
      throw new ApiError('Server responded with ' + res.status, res.status);
    }
    return await res.json();
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err.name === 'AbortError') throw new ApiError('Request timed out. Please try again.');
    throw new ApiError('Network error. Check your internet connection.');
  } finally {
    clearTimeout(timer);
  }
}

export function fetchProducts() {
  return request('/products');
}
