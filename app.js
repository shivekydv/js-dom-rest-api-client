// app.js - DOM logic, filtering, sorting, cart and localStorage caching
import { fetchProducts, ApiError } from './api.js';

const CACHE_KEY = 'rab_products_cache';
const CART_KEY = 'rab_cart';
const PREFS_KEY = 'rab_prefs';
const CACHE_TTL = 10 * 60 * 1000; // 10 minutes

const $ = (sel) => document.querySelector(sel);
const els = {
  grid: $('#grid'),
  tabs: $('#tabs'),
  search: $('#search'),
  sort: $('#sort'),
  status: $('#status'),
  banner: $('#error-banner'),
  bannerMsg: $('#error-message'),
  retry: $('#retry'),
  cartCount: $('#cart-count'),
  cartList: $('#cart-list'),
  cartTotal: $('#cart-total'),
  cartPanel: $('#cart-panel'),
  cartToggle: $('#cart-toggle'),
  clearCart: $('#clear-cart'),
};

/* ---------- safe localStorage helpers ---------- */
function load(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch { return fallback; }
}
function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full or blocked */ }
}

/* ---------- state ---------- */
const prefs = load(PREFS_KEY, { sort: 'default', category: 'all' });
const state = {
  products: [],
  category: prefs.category,
  sort: prefs.sort,
  query: '',
  cart: load(CART_KEY, []), // [{id, title, price, qty}]
};

/* ---------- small DOM builder (no innerHTML => no XSS) ---------- */
function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v);
  }
  node.append(...children);
  return node;
}
const money = (n) => '$' + n.toFixed(2);

/* ---------- loading skeletons & error banner ---------- */
function showSkeletons(count = 8) {
  els.grid.replaceChildren(
    ...Array.from({ length: count }, () =>
      h('li', { class: 'card skeleton', 'aria-hidden': 'true' },
        h('div', { class: 'sk sk-img' }), h('div', { class: 'sk sk-line' }), h('div', { class: 'sk sk-line short' })))
  );
  els.grid.setAttribute('aria-busy', 'true');
}
function showError(msg) {
  els.bannerMsg.textContent = msg;
  els.banner.hidden = false;
}
function hideError() { els.banner.hidden = true; }

/* ---------- derived list: filter + search + sort ---------- */
function visibleProducts() {
  const q = state.query.trim().toLowerCase();
  let list = state.products.filter((p) =>
    (state.category === 'all' || p.category === state.category) &&
    (!q || p.title.toLowerCase().includes(q)));
  const sorters = {
    'price-asc': (a, b) => a.price - b.price,
    'price-desc': (a, b) => b.price - a.price,
    'rating': (a, b) => b.rating.rate - a.rating.rate,
    'name': (a, b) => a.title.localeCompare(b.title),
  };
  if (sorters[state.sort]) list = [...list].sort(sorters[state.sort]);
  return list;
}

/* ---------- rendering ---------- */
function renderTabs() {
  const cats = ['all', ...new Set(state.products.map((p) => p.category))];
  els.tabs.replaceChildren(...cats.map((c) =>
    h('button', {
      type: 'button', role: 'tab', class: 'tab',
      'aria-selected': String(c === state.category),
      onclick: () => { state.category = c; persistPrefs(); renderTabs(); renderGrid(); },
    }, c === 'all' ? 'All' : c)));
}

function renderGrid() {
  const list = visibleProducts();
  els.grid.removeAttribute('aria-busy');
  els.status.textContent = list.length + (list.length === 1 ? ' product' : ' products');
  if (!list.length) {
    els.grid.replaceChildren(h('li', { class: 'empty' }, 'No products match your search.'));
    return;
  }
  els.grid.replaceChildren(...list.map((p) =>
    h('li', { class: 'card' },
      h('img', { src: p.image, alt: p.title, loading: 'lazy', width: '160', height: '160' }),
      h('h3', {}, p.title),
      h('p', { class: 'meta' }, p.category + ' | rating ' + p.rating.rate),
      h('p', { class: 'price' }, money(p.price)),
      h('button', { type: 'button', class: 'btn', onclick: () => addToCart(p) }, 'Add to cart'))));
}

function renderCart() {
  const count = state.cart.reduce((n, i) => n + i.qty, 0);
  els.cartCount.textContent = count;
  const total = state.cart.reduce((s, i) => s + i.qty * i.price, 0);
  els.cartTotal.textContent = money(total);
  els.cartList.replaceChildren(...(state.cart.length
    ? state.cart.map((i) => h('li', {},
        h('span', {}, i.title + ' x' + i.qty),
        h('button', { type: 'button', class: 'link', 'aria-label': 'Remove ' + i.title, onclick: () => removeFromCart(i.id) }, 'Remove')))
    : [h('li', { class: 'muted' }, 'Your cart is empty.')]));
}

/* ---------- cart + prefs (persisted) ---------- */
function addToCart(p) {
  const item = state.cart.find((i) => i.id === p.id);
  if (item) item.qty += 1;
  else state.cart.push({ id: p.id, title: p.title, price: p.price, qty: 1 });
  save(CART_KEY, state.cart);
  renderCart();
}
function removeFromCart(id) {
  state.cart = state.cart.filter((i) => i.id !== id);
  save(CART_KEY, state.cart);
  renderCart();
}
function persistPrefs() { save(PREFS_KEY, { sort: state.sort, category: state.category }); }

/* ---------- data loading with cache ---------- */
async function loadProducts({ force = false } = {}) {
  hideError();
  const cache = load(CACHE_KEY, null);
  if (!force && cache && Date.now() - cache.time < CACHE_TTL) {
    state.products = cache.data;
    renderTabs(); renderGrid();
    return;
  }
  showSkeletons();
  try {
    const data = await fetchProducts();
    state.products = data;
    save(CACHE_KEY, { time: Date.now(), data });
    renderTabs(); renderGrid();
  } catch (err) {
    const msg = err instanceof ApiError ? err.message : 'Something went wrong.';
    if (cache) { // fall back to stale cache if we have one
      state.products = cache.data;
      renderTabs(); renderGrid();
      showError(msg + ' Showing saved data.');
    } else {
      els.grid.replaceChildren();
      els.grid.removeAttribute('aria-busy');
      els.status.textContent = '';
      showError(msg);
    }
  }
}

/* ---------- events ---------- */
let debounce;
els.search.addEventListener('input', () => {
  clearTimeout(debounce);
  debounce = setTimeout(() => { state.query = els.search.value; renderGrid(); }, 200);
});
els.sort.addEventListener('change', () => { state.sort = els.sort.value; persistPrefs(); renderGrid(); });
els.retry.addEventListener('click', () => loadProducts({ force: true }));
els.cartToggle.addEventListener('click', () => {
  const open = els.cartPanel.hidden;
  els.cartPanel.hidden = !open;
  els.cartToggle.setAttribute('aria-expanded', String(open));
});
els.clearCart.addEventListener('click', () => { state.cart = []; save(CART_KEY, state.cart); renderCart(); });

/* ---------- init ---------- */
els.sort.value = state.sort;
renderCart();
loadProducts();
