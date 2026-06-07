// Service Worker for offline support.
// Strategy: precache the entire app shell + content during install, then
// cache-first for same-origin and trusted CDN resources. Anthropic API
// always bypasses cache (it's interactive, and stale responses make no sense).

const CACHE_VERSION = "v1";
const CACHE_NAME = `mmo-exam-${CACHE_VERSION}`;

const TICKETS = [
  "01-stages", "02-hypothesis-ttest", "03-cross-validation", "04-mle",
  "05-gradient-descent", "06-regression-ols-gd", "07-regression-gd-sgd",
  "08-knn", "09-regression-trees", "10-ensembles", "11-bagging-rf",
  "12-regression-l1-l2", "13-logistic-regression", "14-multinomial-lr",
  "15-classification-metrics", "16-naive-bayes-gaussian", "17-svm",
  "18-classification-trees", "19-classification-l1-l2", "20-nb-bernoulli",
  "21-nb-multinomial", "22-mlp", "23-kmeans", "24-hierarchical-clustering",
  "25-pca", "26-cf-user", "27-cf-item", "28-als",
  "29-distributed-mean-std", "30-distributed-cosine", "31-distributed-gd",
  "32-distributed-sgd", "33-distributed-mf",
];

const APP_SHELL = [
  "./",
  "./index.html",
  "./styles.css",
  "./manifest.webmanifest",
  "./icons/icon.svg",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/apple-touch-icon.png",
  "./icons/icon-maskable.png",
  "./js/app.js",
  "./js/content.js",
  "./js/markdown.js",
  "./js/storage.js",
  "./js/srs.js",
  "./js/tutor.js",
  "./js/modes/notes.js",
  "./js/modes/flashcards.js",
  "./js/modes/exam.js",
  "./js/modes/cheatsheet.js",
  "./js/modes/settings.js",
  ...TICKETS.map((slug) => `./content/${slug}.js`),
];

// External (CDN) resources to precache. Versioned URLs are safe to cache long-term.
const CDN_SHELL = [
  "https://cdn.jsdelivr.net/npm/katex@0.16.10/dist/katex.min.css",
  "https://esm.sh/marked@12",
  "https://esm.sh/katex@0.16.10",
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Cache local assets — fail loudly if any are missing
    await cache.addAll(APP_SHELL);
    // Cache CDN assets — tolerate individual failures (e.g. offline at install time)
    await Promise.allSettled(
      CDN_SHELL.map((url) => fetch(url, { mode: "cors" }).then((r) => r.ok && cache.put(url, r)))
    );
    self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Bypass Anthropic API — must always go to network
  if (url.hostname.endsWith("anthropic.com")) {
    return; // default network behavior
  }

  // Only handle GET
  if (request.method !== "GET") return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request, { ignoreSearch: false });
    if (cached) {
      // Update cache in the background for next time (stale-while-revalidate)
      fetch(request).then((response) => {
        if (response.ok) cache.put(request, response.clone());
      }).catch(() => {});
      return cached;
    }
    // Not cached — try network, then cache for next time
    try {
      const response = await fetch(request);
      if (response.ok) {
        const sameOrigin = url.origin === self.location.origin;
        const trustedCdn = url.hostname.includes("esm.sh") || url.hostname.includes("jsdelivr.net");
        if (sameOrigin || trustedCdn) {
          cache.put(request, response.clone());
        }
      }
      return response;
    } catch (err) {
      // Offline + nothing cached. Return a clear fallback for navigation requests.
      if (request.mode === "navigate") {
        const fallback = await cache.match("./index.html");
        if (fallback) return fallback;
      }
      return new Response("Offline и ресурс не в кэше", {
        status: 503,
        statusText: "Offline",
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    }
  })());
});
