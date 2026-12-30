/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-5fcaf1e8'], (function (workbox) { 'use strict';

  importScripts("/sw-push.js");
  workbox.setCacheNameDetails({
    prefix: "alshams-v2026-fast-v7"
  });
  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "index.html",
    "revision": "29a8775ca8ac21938dae2d9c51566daf"
  }, {
    "url": "alshams_falcon_emblem.png",
    "revision": "f7efc5cd0377524c3e94f82a1c01c30c"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "accdc2f1927ea60f6959180b22c87c3a"
  }, {
    "url": "brand_icon_light.png",
    "revision": "f7efc5cd0377524c3e94f82a1c01c30c"
  }, {
    "url": "favicon.ico",
    "revision": "7b7ba271b78e95e5870010e4027a1106"
  }, {
    "url": "pwa-192x192.png",
    "revision": "b54eb9ba927da4c8e238e89dc4f3cdbf"
  }, {
    "url": "pwa-512x512.png",
    "revision": "13a8c9e847adc7dd58c9892eeec2b705"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "c268e2c3329e5cdeda36c4dd33bea8f5"
  }, {
    "url": "sw-push.js",
    "revision": "5a87cd03d122346f3ef2c0668397f26e"
  }, {
    "url": "manifest.webmanifest",
    "revision": "e9b33f0a90b22b659d27a300ad105f44"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html"), {
    denylist: [/^\/api\//, /^\/ws\//, /^\/go\//, /^\/about/, /^\/our-story/, /^\/story/, /^\/free-calculator/, /^\/calculator-free/, /^\/pricing-calculator/, /^\/product\//, /^\/p\//, /^\/store\//, /^\/s\//, /^\/w\//, /^\/supplier\//, /^\/suppliers-market/, /^\/market/, /^\/c\//, /^\/client/]
  }));
  workbox.registerRoute(/\/assets\/.*\.(?:js|css)$/i, new workbox.StaleWhileRevalidate({
    "cacheName": "alshams-code-chunks-v7",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 80,
      maxAgeSeconds: 1209600
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/\.(?:png|jpg|jpeg|webp|svg|ico)$/i, new workbox.CacheFirst({
    "cacheName": "alshams-images-v7",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 60,
      maxAgeSeconds: 2592000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
