# Browsing without an account

For the browser app before sign-up. No token needed; answers may be cached
for a minute; 300 requests a minute per address, then 429 `RATE_LIMITED`.

- `GET /browse/jobs?categoryId&cursor&limit` (limit at most 30):
  `{ openCount, items, nextCursor }`. Open paid work that has not started.
- `GET /browse/courses`: `{ items }`, published courses. Empty while the
  Learn feature is switched off.

A job has only `id`, `title`, `status`, the times, the budget, the category,
the area and the skills. The poster, business, description, area label,
address and map pin are never sent, and phone numbers and email addresses are
removed from the title. Add a field to `guestJobSelect` only if anyone on the
internet may collect it.

Everything else, including a job's own page, needs an account.

Browsers may call the API only from the origin of `PUBLIC_SITE_URL` (and from
localhost outside production).
