(function () {
  var script = document.currentScript;
  if (!script) return;
  var key = script.getAttribute('data-write-key') || '';
  var endpoint = script.getAttribute('data-endpoint') || '/api/v1/analytics/ingest';
  if (!key) return;

  var storageKey = 'va_vid';
  var visitorId = '';
  try {
    visitorId = localStorage.getItem(storageKey) || '';
    if (!visitorId) {
      visitorId = 'v_' + Math.random().toString(16).slice(2) + Date.now().toString(16);
      localStorage.setItem(storageKey, visitorId);
    }
  } catch (e) {
    visitorId = 'v_anon';
  }

  function send(eventName, extra) {
    var payload = {
      events: [
        {
          event_name: eventName || 'pageview',
          path: location.pathname + location.search,
          referrer: document.referrer || '',
          visitor_id: visitorId,
          properties: extra || {},
        },
      ],
    };
    fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-VaultAnalytics-Key': key,
      },
      body: JSON.stringify(payload),
      keepalive: true,
      credentials: 'omit',
    }).catch(function () {});
  }

  send('pageview');
  window.VaultAnalytics = { track: send };
})();
