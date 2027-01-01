// Online play through our own server (api/online.js): finding games, and carrying messages when players are
// strangers or cannot connect directly. The platform cuts every socket after a few minutes, so a Line replaces
// its socket before that happens without losing or reordering anything.
const params = new URLSearchParams(location.search), rnd = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(36)).join('').slice(0, 20), nap = (f, ms) => setTimeout(f, ms);
const url = () => params.get('hub') || `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/online`, ROTATE = (+params.get('rotate') || 225) * 1000;

class Line {
  /** hello(resume) builds the first message; on.ok, on.text, on.ctl and on.end report back. */
  constructor(hello, on) { this.hello = hello; this.on = on; this.q = []; this.tries = 0; this.miss = 0; this.dial(); }
  get up() { return this.ws?.readyState === 1 && !this.swapping; }
  dial() {
    if (this.dead || this.nw) return; clearTimeout(this.rt); let w, done = false; try { w = this.nw = new WebSocket(url()); } catch { return this.fail('offline'); } const t = nap(() => { if (!done) w.close(); }, 9000);
    w.onopen = () => w.send(JSON.stringify({ ...this.hello(!!this.ready), force: this.miss > 7 ? 1 : 0 }));
    w.onmessage = e => {
      if (w === this.ws) return this.take(e.data); if (done) { w.buf.push(e.data); return; } const m = JSON.parse(e.data); done = true; clearTimeout(t); if (m.t === 'ok') { w.buf = []; this.miss = 0; this.swap(w, m); return; }
      w.onclose = null; w.close(); this.nw = null; if (m.t === 'retry' && this.miss++ < 14) { nap(() => this.dial(), 180 + Math.random() * 420); return; }
      if (!this.ready || ['removed', 'taken', 'full', 'version'].includes(m.why)) return this.fail(m.why || 'busy'); if (this.up) { this.ctl({ t: 'stray' }); this.rt = nap(() => this.dial(), 9000); } else this.again();
    };
    w.onclose = () => { clearTimeout(t); if (w === this.ws) { this.ws = null; if (this.nw?.ok) this.promote(this.nw); else this.again(); } else if (!done) { this.nw = null; this.again(); } };
  }
  swap(w, m) { const first = !this.ready; this.ready = true; w.ok = true; if (this.ws?.readyState === 1) { this.swapping = true; this.ws.send('{"t":"swap"}'); nap(() => { if (this.nw === w) this.ws?.close(), this.promote(w); }, 2500); } else this.promote(w); if (first) this.on.ok?.(m); }
  promote(w) { if (this.dead) { w.close(); return; } this.ws = w; this.nw = null; this.swapping = false; this.lost = 0; this.tries = 0; for (const s of w.buf.splice(0)) this.take(s); for (const s of this.q.splice(0)) w.send(s); clearTimeout(this.rt); this.rt = nap(() => this.dial(), ROTATE * (.9 + Math.random() * .15)); }
  again() { if (this.dead) return; const now = performance.now(); this.lost ||= now; if (now - this.lost > (this.ready ? 15000 : 12000)) return this.fail(this.ready ? 'lost' : 'offline'); clearTimeout(this.rt); this.rt = nap(() => this.dial(), Math.min(250 * 2 ** this.tries++, 2500)); }
  take(s) { if (s[0] !== '{') { this.on.text(s); return; } const m = JSON.parse(s); if (m.t === 'rotate' || m.t === 'move') { clearTimeout(this.rt); this.dial(); } else this.on.ctl?.(m); }
  /** Fast messages are dropped rather than queued when the line is busy. */
  send(s) { if (this.dead) return; if (this.up) { if (s[0] !== 'f' || this.ws.bufferedAmount < 120000) this.ws.send(s); } else if (s[0] === 'r' && this.q.length < 800) this.q.push(s); }
  ctl(m) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }
  fail(why) { if (this.dead) return; this.stop(); this.on.end?.(why); }
  stop(quit) { if (quit) this.ctl({ t: 'quit' }); this.dead = true; clearTimeout(this.rt); for (const w of [this.ws, this.nw]) if (w) { w.onclose = w.onmessage = null; nap(() => w.close(), 120); } }
}

/** One player at the other end, shaped like a PeerJS connection so the game code need not care. */
class Wire {
  constructor(id, out, shut) { this.label = 'r'; this.relay = true; this.peer = 'online-' + id; this.m = id; this.open = true; this.out = out; this.shut = shut; this.h = {}; }
  on(k, f) { (this.h[k] ||= []).push(f); } emit(k, d) { for (const f of this.h[k] || []) f(d); }
  send(s) { if (this.open) this.out('r', s); } fast(s) { if (this.open) this.out('f', s); }
  close() { if (!this.open) return; this.open = false; this.shut?.(); this.emit('close'); } gone() { if (!this.open) return; this.open = false; this.emit('close'); }
}

const tok = (() => { try { let t = sessionStorage.getItem('100days.tok'); if (!t) sessionStorage.setItem('100days.tok', t = rnd()); return t; } catch { return rnd(); } })();
export const online = {
  skip: [],
  /**
   * Open a room, join one, or press "find me a game" and get whichever it turns out to be.
   * on: host(room), peer(wire), back(wire), guest(wire, room), end(why)
   */
  enter({ quick, code, host, pub, v, info, on }) {
    const key = rnd(), peers = new Map(); let role = host ? 'host' : 'guest', me = 0, wire, line; const room = { code, pub: !!pub, info,  tell(i) { room.info = i; line.ctl({ t: 'info', info: i }); }, all(k, s) { if (peers.size) line.send(`${k}*|${s}`); }, quit() { line.stop(true); } };
    line = new Line(re => !re && quick ? { t: 'quick', v, key, tok, info, not: this.skip } : role === 'host' ? { t: 'host', code: room.code, key, v, pub: room.pub, info: room.info } : { t: 'join', code: room.code, v, tok, m: me }, {
      ok(m) { role = m.role; room.code = m.code; room.pub = m.pub; if (role === 'host') on.host(room); else { me = m.m; wire = new Wire(0, (k, s) => line.send(k + s), () => line.stop(true)); on.guest(wire, room); } },
      text(s) { if (role === 'guest') { wire.emit('data', s.slice(1)); return; } const at = s.indexOf('|'); peers.get(+s.slice(1, at))?.emit('data', s.slice(at + 1)); },
      ctl(m) {
        if (m.t === 'peer') { const old = peers.get(m.m); if (old && old.tok === m.tok) { if (m.gap) on.back(old); return; } old?.gone(); const w = new Wire(m.m, (k, s) => line.send(`${k}${m.m}|${s}`), () => { peers.delete(m.m); line.ctl({ t: 'drop', m: m.m }); }); w.tok = m.tok; w.ban = () => { peers.delete(m.m); line.ctl({ t: 'kick', m: m.m, tok: m.tok }); w.gone(); }; peers.set(m.m, w); on.peer(w); }
        else if (m.t === 'bye') { const w = peers.get(m.m); peers.delete(m.m); w?.gone(); } else if (m.t === 'gone' || m.t === 'removed') { if (m.t === 'removed') online.skip.push(room.code); line.fail(m.t); }
      },
      end(why) { for (const w of peers.values()) w.gone(); wire?.gone(); on.end(why); },
    }); return room;
  },
  /** The open games right now, or null when the server cannot be reached. */
  list(v) { return new Promise(ok => { let n = 0; const go = () => { let w, done; try { w = new WebSocket(url()); } catch { return ok(null); } const end = r => { if (done) return; done = true; clearTimeout(t); w.close(); ok(r); }, t = setTimeout(() => end(null), 8000); w.onopen = () => w.send(JSON.stringify({ t: 'list', v, force: n > 7 ? 1 : 0 })); w.onmessage = e => { const m = JSON.parse(e.data); if (m.t === 'retry' && n++ < 12) { done = true; clearTimeout(t); w.close(); setTimeout(go, 180 + Math.random() * 400); } else end(m.t === 'list' ? m.rooms : null); }; w.onclose = () => end(null); }; go(); }); },
};
