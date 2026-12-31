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
export const PAINTS = [['Teal', 0x2f7772], ['Rust', 0xa3452a], ['Mustard', 0xc08a2c], ['Navy', 0x2c4468], ['Olive', 0x5c6638], ['Cream', 0xcdbf9c], ['Black', 0x26221f], ['Plum', 0x6a3450]];
export const meta = {
  tokens: 0, own: ['drifter', 'mechanic'], cls: 'drifter', paint: 0, best: 0, km: 0, runs: 0, wins: 0,
  load() { try { Object.assign(this, JSON.parse(localStorage.getItem(KEY)) || {}); } catch { /* storage may be blocked */ } return this; },
  save() { const { tokens, own, cls, paint, best, km, runs, wins } = this; try { localStorage.setItem(KEY, JSON.stringify({ tokens, own, cls, paint, best, km, runs, wins })); } catch { /* storage may be blocked */ } },
  get class() { return CLASSES.find(c => c.id === this.cls) || CLASSES[0]; },
  apply(id) { const c = CLASSES.find(q => q.id === id) || CLASSES[0]; G.cls = c.id; G.mods = { repair: 1, grind: 1, melee: 1, heal: 1, drain: 1, slots: 0, luck: 0, reload: 1, alien: 1, ...c.mods }; return c; },
  /** Tokens a run is worth so far. */
  worth(win) { return Math.floor(Math.min(100, G.day) * .8 + (G.bestS || 0) / 3000 + G.stats.kills / 12) + (win === 'escaped' ? 100 : win ? 50 : 0); },
  award(win) { const t = Math.max(0, this.worth(win) - (G.awarded || 0)); G.awarded = (G.awarded || 0) + t; this.tokens += t; this.best = Math.max(this.best, Math.min(100, G.day)); this.km = Math.max(this.km, (G.bestS || 0) / 1000); if (win) this.wins++; this.save(); return t; },
};
