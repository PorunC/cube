// Start the app promptly even when a browser disallows registration or the
// network is slow. A late controller can take effect on the next navigation.
export async function preparePagesIsolation() {
  const pages = import.meta.env.MODE === 'pages' || location.hostname.endsWith('.github.io') || import.meta.env.VITE_PAGES_ISOLATION === '1';
  // The account-level Pages domain redirects github.io links to HTTP.
  if (pages && location.protocol === 'http:' && location.hostname === 'www.misaka-9982.com') {
    const secure = new URL(location.href);
    secure.protocol = 'https:';
    location.replace(secure.href);
    return true;
  }
  if (!import.meta.env.PROD || !pages || !window.isSecureContext || window.crossOriginIsolated) return false;
  const workers = navigator.serviceWorker;
  if (!workers || workers.controller) return false;

  const scope = new URL(import.meta.env.BASE_URL, document.baseURI);
  const script = new URL('pages-isolation-sw.js', scope);
  const key = 'cube:pages-isolation:' + scope.pathname;
  try {
    if (sessionStorage.getItem(key)) return false;
  } catch { return false; }

  return new Promise(resolve => {
    let finished = false;
    const finish = reload => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      workers.removeEventListener('controllerchange', controlled);
      if (reload) {
        try {
          sessionStorage.setItem(key, '1');
          location.reload();
        } catch { reload = false; }
      }
      resolve(reload);
    };
    const controlled = () => {
      if (workers.controller?.scriptURL === script.href) finish(true);
    };
    const timer = setTimeout(() => finish(false), 2200);
    workers.addEventListener('controllerchange', controlled);
    workers.register(script.href, { scope: scope.pathname }).then(controlled, () => finish(false));
  });
}
