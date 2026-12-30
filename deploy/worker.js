/**
 * NIGHTFALL AIM LAB — static asset worker for Freebuff Sites.
 * Serves the built Vite output from env.ASSETS and falls back to the app shell
 * for navigation requests so the PWA can boot from any in-scope path.
 */
export default {
  async fetch(request, env) {
    const response = await env.ASSETS.fetch(request);
    if (response.status === 404 && request.mode === 'navigate') {
      const url = new URL(request.url);
      url.pathname = '/';
      url.search = '';
      return env.ASSETS.fetch(new Request(url.toString(), request));
    }
    return response;
  },
};
