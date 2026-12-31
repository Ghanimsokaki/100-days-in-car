# Drive in a Car for 100 Days

A 3D survival road trip that runs in the browser. You drive a beat-up station wagon towing a wooden platform along a desert highway to Area 51. Search the buildings by day, build on the platform, and stay alive at night. Inspired by Dead Rails and A Dusty Trip, with a car.

Everything you see and hear (models, textures, animation, sound, music) is generated in code. There are no image, model or audio files.

## Play locally

```bash
node tools/serve.mjs
```

Then open http://localhost:5173. There is no build step and nothing to install: three.js and the fonts are in `vendor/`. Any static host works.

## What is in it

- **The lobby:** walk around Last Stop Garage, pick one of eight classes, repaint the car, shoot bottles, then get in and go. Runs pay road tokens that unlock classes.
- **Real loot:** containers spill onto the floor. Pick things up into a backpack with slots, carry big finds by hand, or throw them on the platform, where they ride along.
- **The grinder:** bodies are fuel. Carry a dead walker to the platform, feed it in, and the tank fills.
- **The road:** 48, 80 or 120 km through five regions, from Dust Flats to the Restricted Zone, with a black storm behind you.
- **Towns:** walled safe ground across the road, with a general store, gunsmith, doctor, motor works, saloon, salvage buyer and a sheriff who pays for bandits.
- **The platform:** 17 buildable pieces (walls, doors, spikes, stove, bed, workbench, turret, planter, grinder, radio and more). It can be extended twice.
- **Structures:** gas stations, motels, diners, farms, garages, chapels, crash sites, checkpoints, labs, radio towers and Area 51.
- **Threats:** six kinds of undead, coyotes, bandits, raider bikes, aliens and a saucer, plus a blood moon every tenth night.
- **Cruise control:** let the car drive itself while you grind, cook, craft and shoot from the moving platform.
- **Two endings:** outlast day 100 on the road, or be at Area 51 when the saucer unlocks.

The game saves at every dawn and in every town, in your browser.

## Controls

| Key | Action |
| --- | --- |
| W A S D, mouse | Move or drive, look |
| Shift, Space | Sprint, jump or handbrake |
| E | Use, open, pick up into the backpack |
| F | Carry by hand or put down, pour fuel, repair |
| G | Drop the last thing from the backpack |
| Click, right click, R | Attack or throw what you carry, aim, reload |
| 1 to 6, Q | Switch weapon |
| B | Build on the platform (R rotates, X removes, F repairs) |
| Tab | Backpack |
| C, V | Cruise control, change camera |
| Z, X, H | Eat, drink, heal |
| L, P | Flashlight, pause |

Phones and tablets get on-screen controls.

## Code map

- `src/core`: materials, geometry tools, post-processing, particles, physics, audio, input
- `src/world`: route and terrain, sky and weather, props, structures, streaming
- `src/entities`: car and platform, characters, enemies, player, weapons
- `src/game`: run logic, loose items, building, classes and records, items, interface

three.js is MIT licensed. Barlow is licensed under the SIL Open Font License. Both licences are in `vendor/`.
