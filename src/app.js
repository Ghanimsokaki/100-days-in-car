// Installed-app behaviour: offline worker, install button, landscape full screen, wake lock, pausing in the background.
import { G } from './core/state.js';

const $ = i => document.getElementById(i), ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const app = {
  offer: null, lock: null, offline: false, ios, get installed() { return matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches && !document.fullscreenElement || navigator.standalone === true || !!this.done; },
  init() {
    addEventListener('beforeinstallprompt', e => { e.preventDefault(); this.offer = e; G.ui?.menuRefresh?.(); });
    addEventListener('appinstalled', () => { this.offer = null; this.done = true; G.ui?.menuRefresh?.(); G.ui?.appDone?.(); });
    document.addEventListener('visibilitychange', () => this.visible(!document.hidden)); addEventListener('pagehide', () => this.store());
    if (/^https?:$/.test(location.protocol) && 'serviceWorker' in navigator && !new URLSearchParams(location.search).has('nosw')) { navigator.serviceWorker.addEventListener('message', e => { if (e.data?.type === 'kept') this.offline = e.data.n >= this.files; }); navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(r => { const files = [...new Set([...performance.getEntriesByType('resource').map(x => x.name.split('?')[0]), new URL('vendor/peerjs.min.js', location.href).href])].filter(u => u.startsWith(location.origin)); this.files = files.length; r.active?.postMessage({ type: 'keep', files }); }).catch(() => { /* works without it, just not offline */ }); }
  },
  /** Show the browser's install dialog if it gave us one. */
  async install() { const o = this.offer; if (!o) return false; this.offer = null; o.prompt(); const r = await o.userChoice; if (r.outcome !== 'accepted') this.offer = null; G.ui.menuRefresh(); return true; },
  /** How to install where no dialog exists. */
  steps() { if (ios) return ['Open this page in Safari.', 'Tap the Share button (the square with an arrow).', 'Choose Add to Home Screen, then Add.']; if (/Android/.test(ua)) return ['Open the browser menu (three dots).', 'Choose Install app or Add to Home screen.']; if (/Macintosh/.test(ua) && /Safari/.test(ua) && !/Chrome|Edg/.test(ua)) return ['In the menu bar choose File.', 'Choose Add to Dock.']; if (/Firefox/.test(ua)) return ['Open this page in Chrome or Edge.', 'Click the install icon at the right end of the address bar.']; return ['Look for the install icon at the right end of the address bar.', 'Or open the browser menu and choose Install, or Apps and then Install this site as an app.']; },
  /** Called from a tap: phones go full screen and sideways. */
  play() { if (document.body.classList.contains('touch') && !this.installed && !document.fullscreenElement) document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).then(() => this.turn(), () => {}); else this.turn(); this.awake(); if (document.body.classList.contains('touch') && !history.state?.game) history.pushState({ game: 1 }, ''); },
  turn() { try { screen.orientation?.lock?.('landscape').catch(() => {}); } catch { /* not supported */ } },
  async awake() { try { if (!document.hidden && !this.lock) { this.lock = await navigator.wakeLock?.request('screen'); this.lock?.addEventListener('release', () => { this.lock = null; }); } } catch { /* battery saver says no */ } },
  store() { if (G.mode === 'play' || G.mode === 'paused' || G.mode === 'panel') G.game?.save(); },
  visible(v) { const solo = !G.net?.on; if (!v) { this.store(); if (solo) { if (G.mode === 'play' && !G.lobby) G.ui.panel('pause'); G.audio?.sleep(true); } } else { G.audio?.sleep(false); if (['play', 'paused', 'panel'].includes(G.mode)) this.awake(); } },
  /** The phone's back button opens the menu instead of leaving the game. */
  back() { if (G.mode === 'play') { G.ui.panel('pause'); history.pushState({ game: 1 }, ''); } else if (G.mode === 'panel' || G.mode === 'paused') { G.ui.panel(null); history.pushState({ game: 1 }, ''); } },
};
addEventListener('popstate', () => { if (document.body.classList.contains('touch')) app.back(); });
app.init();
