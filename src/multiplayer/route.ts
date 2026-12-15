/** Hash routes, so links work on GitHub Pages: #/play (Lobby) and #/table/<id>. */
import { useEffect, useState } from 'react';

export type Route = { kind: 'home' } | { kind: 'lobby' } | { kind: 'table'; id: string };

export const parseRoute = (hash: string): Route => {
  if (hash === '#/play') return { kind: 'lobby' };
  const m = /^#\/table\/([A-Za-z0-9_-]{22})$/.exec(hash);
  return m ? { kind: 'table', id: m[1] } : { kind: 'home' };
};

export const goTo = (route: Route) => {
  window.location.hash = route.kind === 'lobby' ? '/play' : route.kind === 'table' ? `/table/${route.id}` : '';
};

export const useRoute = (): Route => {
  const [route, setRoute] = useState(() => parseRoute(window.location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseRoute(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
};
