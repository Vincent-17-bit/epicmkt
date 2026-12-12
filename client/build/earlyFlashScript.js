// The inline script index.html carries, which asks for the flash sales the moment the page is parsed, before the app has downloaded.
// Which sales depends on the address, known at that moment:
//   a store page (/b/<slug>)  only that store's sales: a small read that runs beside the store's own reads, instead of waiting for the
//                             store to load, the page to render and the strip to mount. Left on window.__epicFlashShop with its slug.
//   a short link (/s/<code>)  nothing: it only forwards to a store page, which asks for its own
//   every other page          every shop's sales, as before. Left on window.__epicFlash.
// Before this a store page also paid for the all-shops read, which it never used, and then asked again for its own sales much later.
// client/src/api/flash/early.js uses each answer once, if it is fresh and is for the right store; otherwise the app asks as it always did.
export function earlyFlashScript({ url, key }) {
  const target = `${url}/rest/v1/public_flash_sales?select=*&order=ends_at.asc&limit=500`;
  return String.raw`<script>(function(){try{var p=location.pathname;if(/^\/s\//.test(p))return;var m=/^\/b\/([^\/]+)\/?$/.exec(p);var slug=m?decodeURIComponent(m[1]):null;var s=Date.now();var u=${JSON.stringify(target)}+(slug?"&business_slug=eq."+encodeURIComponent(slug):"");window[slug?"__epicFlashShop":"__epicFlash"]={sent:s,slug:slug,promise:fetch(u,{headers:{apikey:${JSON.stringify(key)},Authorization:"Bearer "+${JSON.stringify(key)}}}).then(function(r){if(!r.ok)throw 0;return r.json()}).then(function(rows){return{rows:rows,receivedAt:Date.now()}}).catch(function(){return null})}}catch(e){}})();</script>`;
}
