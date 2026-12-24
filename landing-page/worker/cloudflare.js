// Runs only for /card/* (see wrangler.jsonc); every other path is a static file.
// A work card's QR code points at this site, and the API draws the page.
const API = "https://kaaj-api.onrender.com";
const CARD = /^\/card\/[A-Za-z0-9_-]{1,64}$/;

export default {
  async fetch(request) {
    const { pathname } = new URL(request.url);
    if (!CARD.test(pathname)) return new Response("Not found", { status: 404 });
    if (!["GET", "HEAD"].includes(request.method))
      return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
    // Nothing of the visitor is passed on except what the page needs.
    return fetch(API + pathname, {
      method: request.method,
      headers: { "User-Agent": request.headers.get("User-Agent") ?? "" },
      redirect: "manual",
    });
  },
};
