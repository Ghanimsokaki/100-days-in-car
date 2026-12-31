// Keyboard, mouse (pointer lock) and touch, merged into one set of actions.
import { G } from './state.js';
import { clamp } from './util.js';

export const input = {
  keys: new Set(), mx: 0, my: 0, fire: false, aim: false, wheel: 0, pressed: new Set(), jx: 0, jy: 0, touch: matchMedia('(pointer: coarse)').matches, locked: false, tk: {}, fallback: false,
  init(el) {
    this.el = el;
    addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') { if (e.code === 'Escape') this.onKey?.(e.code, e); return; } if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Slash', 'Quote'].includes(e.code)) e.preventDefault(); if (e.repeat) return; this.keys.add(e.code); this.pressed.add(e.code); this.onKey?.(e.code, e); });
    addEventListener('keyup', e => this.keys.delete(e.code)); addEventListener('blur', () => { this.keys.clear(); this.fire = this.aim = false; });
    document.addEventListener('mousemove', e => { if (this.locked || (this.fallback && G.mode === 'play' && !this.touch)) { this.mx += clamp(e.movementX, -160, 160); this.my += clamp(e.movementY, -160, 160); } });
    el.addEventListener('mousedown', e => { if (this.touch) return; if (G.mode === 'play' && !this.locked && !this.fallback) { this.click = true; this.lock(); setTimeout(() => { this.click = false; }, 400); return; } if (e.button === 0) { this.fire = true; this.pressed.add('Fire'); } if (e.button === 2) this.aim = true; });
    addEventListener('mouseup', e => { if (e.button === 0) this.fire = false; if (e.button === 2) this.aim = false; }); el.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('wheel', e => { if (G.mode === 'play') { this.wheel += Math.sign(e.deltaY); } }, { passive: true });
    // `want` rejects a lock the browser grants late, after a panel or the death screen has opened
    document.addEventListener('pointerlockchange', () => { const l = document.pointerLockElement === el; if (l && !this.want) { this.quiet = true; document.exitPointerLock(); return; } if (this.locked && !l && G.mode === 'play' && !this.quiet) this.onUnlock?.(); this.locked = l; this.quiet = false; });
    this.initTouch();
  },
  lock() { this.want = true; if (this.touch) return; try { const p = this.el.requestPointerLock?.(); p?.catch?.(() => { if (this.click) this.fallback = true; }); if (!this.el.requestPointerLock) this.fallback = true; } catch { this.fallback = true; } },
  unlock() { this.want = false; this.quiet = true; if (document.pointerLockElement) document.exitPointerLock(); else this.quiet = false; },
  down(...c) { return c.some(k => this.keys.has(k)); },
  hit(k) { const h = this.pressed.has(k); this.pressed.delete(k); return h; },
  endFrame() { this.mx = this.my = this.wheel = 0; this.pressed.clear(); },
  get moveX() { return clamp((this.down('KeyD', 'ArrowRight') ? 1 : 0) - (this.down('KeyA', 'ArrowLeft') ? 1 : 0) + this.jx, -1, 1); },
  get moveY() { return clamp((this.down('KeyW', 'ArrowUp') ? 1 : 0) - (this.down('KeyS', 'ArrowDown') ? 1 : 0) + this.jy, -1, 1); },
  initTouch() {
    const stick = document.getElementById('stick'), nub = stick?.firstElementChild, look = document.getElementById('look'); if (!stick) return; let sid = null, lid = null, lx = 0, ly = 0;
    const mv = t => { const b = stick.getBoundingClientRect(), dx = (t.clientX - b.left - b.width / 2) / (b.width / 2), dy = (t.clientY - b.top - b.height / 2) / (b.height / 2), l = Math.max(1, Math.hypot(dx, dy)); this.jx = dx / l; this.jy = -dy / l; nub.style.transform = `translate(${dx / l * 38}px,${dy / l * 38}px)`; };
    stick.addEventListener('touchstart', e => { e.preventDefault(); sid = e.changedTouches[0].identifier; mv(e.changedTouches[0]); }, { passive: false });
    look.addEventListener('touchstart', e => { e.preventDefault(); const t = e.changedTouches[0]; lid = t.identifier; lx = t.clientX; ly = t.clientY; }, { passive: false });
    addEventListener('touchmove', e => { for (const t of e.changedTouches) { if (t.identifier === sid) mv(t); else if (t.identifier === lid) { this.mx += (t.clientX - lx) * 2.6; this.my += (t.clientY - ly) * 2.6; lx = t.clientX; ly = t.clientY; } } }, { passive: true });
    const end = e => { for (const t of e.changedTouches) { if (t.identifier === sid) { sid = null; this.jx = this.jy = 0; nub.style.transform = ''; } if (t.identifier === lid) lid = null; } }; addEventListener('touchend', end); addEventListener('touchcancel', end);
    for (const b of document.querySelectorAll('[data-tk]')) { const k = b.dataset.tk; b.addEventListener('touchstart', e => { e.preventDefault(); if (k === 'Fire') this.fire = true; if (k === 'Aim') { this.aim = !this.aim; return; } this.keys.add(k); this.pressed.add(k); this.onKey?.(k, e); }, { passive: false }); b.addEventListener('touchend', e => { e.preventDefault(); if (k === 'Fire') this.fire = false; this.keys.delete(k); }, { passive: false }); }
  },
};
