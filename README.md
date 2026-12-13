# RabStore - Dynamic JavaScript DOM Logic & RESTful API Client (Task 05)

Product browser built with vanilla ES6+ modules and the public FakeStoreAPI.

- `api.js`: async/await fetch client with timeout and custom `ApiError`
- `app.js`: DOM rendering, real-time search, category tabs, sorting (no page reloads)
- localStorage: cart, sort/category preferences, and a 10-minute product cache
- Error banner with Retry (falls back to cached data) and loading skeleton cards
- No `innerHTML`: all DOM built safely with `createElement`

Run via GitHub Pages (ES modules need http/https, not file://).
