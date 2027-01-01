// What survives between runs: road tokens, unlocked classes, paint and records.
import { G } from '../core/state.js';

const KEY = '100days.profile.v1';
export const CLASSES = [
  { id: 'drifter', name: 'Drifter', look: 'driver', cost: 0, tip: 'A revolver, some wood and no plan.', perk: 'No bonus. No excuses.', kit: { revolver: 1, pistol: 18, wood: 10, scrap: 5, cloth: 3, water: 2, beans: 2, bandage: 2 } },
  { id: 'mechanic', name: 'Mechanic', look: 'mechanic', cost: 0, tip: 'Keeps the wagon alive.', perk: 'Repairs fix twice as much. Starts with a workbench.', kit: { revolver: 1, pistol: 12, wood: 6, scrap: 10, parts: 3, water: 2, beans: 1, bandage: 1 }, mods: { repair: 2 }, pieces: [['bench', 2, 1, 2]] },
  { id: 'butcher', name: 'Butcher', look: 'butcher', cost: 20, tip: 'Waste nothing.', perk: 'Bodies give 60% more fuel. Melee hits 50% harder.', kit: { wood: 6, scrap: 4, meat: 3, water: 2, bandage: 2 }, mods: { grind: 1.6, melee: 1.5 } },
  { id: 'medic', name: 'Medic', look: 'medic', cost: 25, tip: 'Bring your own hospital.', perk: 'Healing is 60% stronger.', kit: { revolver: 1, pistol: 12, bandage: 5, medkit: 2, water: 2, beans: 1, wood: 4 }, mods: { heal: 1.6 } },
  { id: 'cook', name: 'Cook', look: 'cook', cost: 25, tip: 'An army marches on its stomach.', perk: 'Hunger and thirst come 35% slower. Starts with a stove.', kit: { revolver: 1, pistol: 12, meat: 4, corn: 4, water: 4, wood: 4 }, mods: { drain: .65 }, pieces: [['stove', 2, 1, 0]] },
  { id: 'packrat', name: 'Packrat', look: 'packrat', cost: 40, tip: 'It might be useful later.', perk: 'Six extra backpack slots and better finds.', kit: { revolver: 1, pistol: 12, wood: 10, scrap: 8, cloth: 5, water: 2, beans: 2 }, mods: { slots: 6, luck: .14 } },
  { id: 'gunslinger', name: 'Gunslinger', look: 'gunslinger', cost: 60, tip: 'Fast hands.', perk: 'Reloads 40% faster. Starts with a shotgun.', kit: { revolver: 1, shotgun: 1, pistol: 24, shells: 12, water: 2, beans: 1, bandage: 1 }, mods: { reload: .6 } },
  { id: 'agent', name: 'Agent', look: 'agent', cost: 120, tip: 'You did not see them here.', perk: 'Starts with a ray gun. 25% more damage to aliens.', kit: { raygun: 1, water: 2, beans: 2, bandage: 2, medkit: 1 }, mods: { alien: 1.25 } },
];
// One of these, once, from the table in your house.
export const STARTERS = [
  { id: 'gun', icon: 'shotgun', name: 'Grandpa’s shotgun', tip: 'And eight shells.', give: { shotgun: 1, shells: 8 } },
  { id: 'axe', icon: 'axe', name: 'Fire axe', tip: 'Never needs reloading.', give: { axe: 1 } },
  { id: 'med', icon: 'medkit', name: 'Doctor’s bag', tip: 'Two kits and three bandages.', give: { medkit: 2, bandage: 3 } },
  { id: 'pack', icon: 'pack', name: 'Old rucksack', tip: 'Four more backpack slots.', pack: 1 },
  { id: 'tools', icon: 'kit', name: 'Dad’s toolbox', tip: 'Scrap, parts and a repair kit.', give: { scrap: 10, parts: 4, kit: 1 } },
];
// Reward codes are stored as SHA-256 so nobody can read them out of the source.
const CODES = { bf205faa4901f6d9f411bf2d054aa838d79cc809ceb08e055b937788e4239563: { tokens: 200, paint: 'gold', text: '200 road tokens and the Solid Gold paint job' } };
export const PAINTS = [['Teal', 0x2f7772], ['Rust', 0xa3452a], ['Mustard', 0xc08a2c], ['Navy', 0x2c4468], ['Olive', 0x5c6638], ['Cream', 0xcdbf9c], ['Black', 0x26221f], ['Plum', 0x6a3450], ['Solid Gold', 0xe0a21c, 'gold']];
export const meta = {
  tokens: 0, own: ['drifter', 'mechanic'], cls: 'drifter', paint: 0, best: 0, km: 0, runs: 0, wins: 0, codes: [], unlocks: [], name: '', nick: '',
  load() { try { Object.assign(this, JSON.parse(localStorage.getItem(KEY)) || {}); } catch { /* storage may be blocked */ } return this; },
  save() { const { tokens, own, cls, paint, best, km, runs, wins, codes, unlocks, name, nick } = this; try { localStorage.setItem(KEY, JSON.stringify({ tokens, own, cls, paint, best, km, runs, wins, codes, unlocks, name, nick })); } catch { /* storage may be blocked */ } },
  get class() { return CLASSES.find(c => c.id === this.cls) || CLASSES[0]; },
  apply(id) { const c = CLASSES.find(q => q.id === id) || CLASSES[0]; G.cls = c.id; G.mods = { repair: 1, grind: 1, melee: 1, heal: 1, drain: 1, slots: 0, luck: 0, reload: 1, alien: 1, ...c.mods }; return c; },
  /** Next paint this profile may use. */
  nextPaint() { do this.paint = (this.paint + 1) % PAINTS.length; while (PAINTS[this.paint][2] && !this.unlocks.includes(PAINTS[this.paint][2])); this.save(); return PAINTS[this.paint]; },
  /** Try a reward code. Resolves to { ok, text }. */
  async redeem(code) {
    const c = String(code || '').trim().toLowerCase(); if (!c) return { ok: false, text: 'Type a code first.' }; let h; try { h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('100days:' + c)))].map(b => b.toString(16).padStart(2, '0')).join(''); } catch { return { ok: false, text: 'Codes need a secure (https) page.' }; }
    const r = CODES[h]; if (!r) return { ok: false, text: 'That code does not work.' }; const k = h.slice(0, 12); if (this.codes.includes(k)) return { ok: false, text: 'You already used that code.' }; this.codes.push(k); this.tokens += r.tokens || 0; if (r.paint && !this.unlocks.includes(r.paint)) this.unlocks.push(r.paint); if (r.paint) this.paint = PAINTS.findIndex(p => p[2] === r.paint); this.save(); return { ok: true, text: `You got ${r.text}.` };
  },
  /** Tokens a run is worth so far. */
  worth(win) { return Math.floor(Math.min(100, G.day) * .8 + (G.bestS || 0) / 3000 + G.stats.kills / 12) + (win === 'escaped' ? 100 : win ? 50 : 0); },
  award(win) { const t = Math.max(0, this.worth(win) - (G.awarded || 0)); G.awarded = (G.awarded || 0) + t; this.tokens += t; this.best = Math.max(this.best, Math.min(100, G.day)); this.km = Math.max(this.km, (G.bestS || 0) / 1000); if (win) this.wins++; this.save(); return t; },
};

/** Three jobs for a town's board on a given day. */
export function jobsFor(r, day) {
  const k = 1 + day * .02, J = [['kills', 'Put down', 'of the dead', r.int(8, 18), 3.4], ['ground', 'Grind', 'bodies', r.int(3, 8), 8], ['roadkill', 'Run over', 'of the dead', r.int(4, 10), 7], ['km', 'Drive', 'kilometres', r.int(2, 4), 19], ['looted', 'Open', 'containers', r.int(8, 16), 3.6]]; const out = []; while (out.length < 3) { const j = J.splice(Math.floor(r() * J.length), 1)[0]; out.push({ stat: j[0], n: j[3], name: `${j[1]} ${j[3]} ${j[2]}`, pay: Math.round(j[3] * j[4] * k / 5) * 5 }); } return out;
}
