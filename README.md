# Drive in a Car for 100 Days

A 3D survival road trip that runs in the browser. You drive a beat-up station wagon towing a wooden platform along a desert highway to Area 51. Search the buildings by day, build on the platform, and stay alive at night. Inspired by Dead Rails and A Dusty Trip, with a car.

Everything you see and hear (models, textures, animation, sound, music) is generated in code. The only image files are the app icon and three screenshots for the install dialog.

## Install it as an app

Open the game and choose **Get the app** on the main menu. It installs from Chrome, Edge or Android with one click, and from Safari with Add to Home Screen. The app opens full screen, has its own icon and plays offline after the first visit. Updates arrive the next time it opens online.

## Play locally

```bash
node tools/serve.mjs
```

Then open http://localhost:5173. The game runs straight from `src/`: three.js and the fonts are in `vendor/`. To try **Play online** on your own computer, run `npm install` once first.

For hosting, `npm run build` packs everything into `public/`. Vercel does this by itself on every push to `main`.

## What is in it

- **Online co-op:** up to four players. Press Play online to join anyone, or share a five-letter code or a link with friends. Everyone rides the same car: one drives, the rest fight, loot, build and grind. Fallen friends can be pulled back up.
- **Your house:** each run starts in your bedroom. Take one starter item from the living-room table.
- **Crafting tables:** at home, in every town, and on the platform. Weapons, ammo, medicine and car upgrades.
- **The lobby:** walk around Last Stop Garage, pick one of eight classes, repaint the car, shoot bottles, then get in and go. Runs pay road tokens that unlock classes.
- **Real loot:** containers spill onto the floor. Pick things up into a backpack with slots, carry big finds by hand, or throw them on the platform, where they ride along.
- **The grinder:** bodies are fuel. Carry a dead walker to the platform, feed it in, and the tank fills.
- **The road:** 48, 80 or 120 km through five regions, from Dust Flats to the Restricted Zone, with a black storm behind you.
- **Towns:** walled safe ground across the road, with a main street, back lanes, a market with daily deals, a town hall with paid jobs, a hotel, outfitters, a gunsmith, a doctor, a motor works, a crafters' hall and a sheriff who pays for bandits.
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
| 1 to 7, Q | Switch weapon |
| B | Build on the platform (R rotates, X removes, F repairs) |
| Tab | Backpack |
| C, V | Cruise control, change camera |
| Z, X, H | Eat, drink, heal |
| L, P | Flashlight, pause |
| T | Chat with your party |

Phones and tablets get on-screen controls.

## Playing together

**Play online** puts you in a game with anyone who is playing, or opens a new one for others to join. Players see nicknames from a fixed list and set phrases only, never each other's IP address, and the host can remove people.

**With friends** gives you a five-letter party code and an invite link. Friends connect straight to each other with WebRTC, so they can see each other's IP address. If a strict network blocks that, the game switches to the online server by itself.

In both cases the host's browser runs the world, so it has to stay open.

### The online server

`api/online.js` is a Vercel Function that speaks WebSocket. It keeps games in memory, and copies of it agree on one leader through the Vercel Runtime Cache, so there is no database to set up. Vercel closes every socket after five minutes; the game replaces its own before that without losing messages. It uses your Vercel plan's function time while people are in online games.

Friend codes are introduced by the public [PeerJS](https://peerjs.com) broker. To use your own, run `npx peerjs --port 9000` and open the game with `?peer=your-host:9000`.

## Code map

- `manifest.webmanifest`, `sw.js`, `src/app.js`: installable app and offline play (`tools/icon.html` is the icon source)
- `src/core`: materials, geometry tools, post-processing, particles, physics, audio, input
- `src/world`: route and terrain, sky and weather, props, structures, streaming
- `src/entities`: car and platform, characters, enemies, player, weapons
- `src/net`: connections, host rules, other players, online games
- `api`: the online server (test it with `node --test tools/hub.test.mjs`)
- `src/game`: run logic, loose items, building, classes and records, items, interface

three.js and PeerJS are MIT licensed. Barlow is licensed under the SIL Open Font License. All licences are in `vendor/`.
