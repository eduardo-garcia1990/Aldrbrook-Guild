# ⚔️ Alderbrook Guild

**Alderbrook Guild** is a single-player, classic turn-based fantasy RPG built in a **16-bit HD-2D pixel-art 3D diorama** style. Inspired by the party-building and blue-window UI of classic *Final Fantasy* and the painterly lighting and Shield/Break combat of *Octopath Traveler*, it is designed to play seamlessly on both portrait mobile devices and desktop browsers.

---

## ✨ Key Features

- **Classic 4-Hero Party Building:** Forge a custom party from six iconic fantasy classes with customizable names, colors, formation order, and a switchable overworld Party Leader.  
- **Class Promotion & Endgame:** Conquer the three regional Boss Shrines to unlock Level-4 ultimate skills, promote your heroes at the Guild Hall with permanent stat boosts and upgraded pixel sprites, and challenge the **Dark Citadel**.  
- **Tactical Turn-Based Combat:**  
  - Visible speed-based **Turn-Order Bar** and **Boss Charge Telegraphs**.  
  - **Elemental Weaknesses & Shield/Break System** (Fire, Ice, Holy, Poison).  
  - Region-matched 3D battle arenas, `1x` / `2x` battle speed, smart Auto-Battle, and `1`–`5` keyboard hotkeys.  
- **HD-2D Diorama World:**  
  - Explore the walled hub town of **Alderbrook** (Inn, Armory, Apothecary, Guild Bounty Board, wandering NPCs) and venture out through the West, East, and North gates into **Verdant Wilds**, **Whispering Ruins**, and **Cinder Ridge**.  
  - Discover Overworld Treasure Chests, Field Campfires with clickable **Realm Map Fast Travel**, and a full **Bestiary**.  
- **Classic *Final Fantasy* UI & Audio:** Sleek royal-blue gradient menus, unwrapped skill descriptions, persistent `localStorage` Save/Load (with Inn/Campfire Auto-Save), and dynamic 16-bit music and SFX.

---

## 🛡️ Classes & Promotions

| Base Class | Promoted Class | Role | Signature Lv. 4 Skill |
| :---- | :---- | :---- | :---- |
| **Fighter** | **Knight** | Physical Frontliner | Whirlwind |
| **Mage** | **Archmage** | Elemental Nuker | Meteor |
| **Cleric** | **High Priest** | Healer & Support | Mass Heal |
| **Rogue** | **Assassin** | High-Speed Striker | Eviscerate |
| **Paladin** | **Templar** | Tank & Holy Guard | Party Aegis / Holy Guard |
| **Ranger** | **Marksman** | Ranged Crit & Utility | Arrow Volley |

---

## 🎮 Controls

| Action | Desktop (Keyboard / Mouse) | Mobile (Touch) |
| :---- | :---- | :---- |
| **Move** | `W A S D` / Arrow Keys | Virtual Thumbstick |
| **Interact / Confirm** | `Space` / `Enter` / Click | `Act` Button / Tap |
| **Sprint** | Hold `Shift` | `Run` Toggle Button |
| **Main Menu** | `Esc` | Top-Left `Menu` Button |
| **Stats & Gear** | `C` or `I` | Inside `Menu` |
| **Realm Map** | `M` | Inside `Menu` |
| **Combat Commands** | `1`–`5` Hotkeys / Click | Tap Command Buttons |

---

## 🗂️ Project Structure

```
├── App.tsx                       # Main application state, UI windows, and game flow
├── Game.tsx                      # Core 3D game loop, camera, and scene orchestration
├── BattleArena3D.tsx             # Region-matched 3D turn-based battle stage & VFX
├── WorldEnvironment.tsx          # Alderbrook town, overworld regions, and props
├── DungeonEnvironment.tsx        # Interior dungeon/shrine environments
├── PixelWater.tsx                # 16-bit pixel-art water shader & riverbanks
├── HeroVisual.tsx                # Hero 3D sprite rendering & equipment visuals
├── MonsterVisual.tsx             # Enemy & Boss 3D sprite rendering
├── pixelSprites.tsx              # 16-bit pixel-art sprite sheets & portraits
├── battleBackdrops.ts            # Layered regional parallax battle horizons
├── worldTerrain.ts               # Terrain generation & collision helpers
├── worldLights.ts                # HD-2D directional & point-light setup
├── RetroMusicPlayer.tsx          # Dynamic 16-bit music & SFX engine
├── WorldMapModal.tsx             # Interactive Realm Map & Fast Travel UI
├── TouchControls.tsx             # Responsive mobile thumbstick & action buttons
├── constants.ts / types.ts       # Classes, skills, items, monsters, and TS types
├── dungeons.ts                   # Dungeon layouts and encounter definitions
├── design/
│   └── game_design_document.json # Structured Game Design Document data
└── THIRD_PARTY_NOTICES.md        # Third-party attribution & licenses
```

---

## 🚀 Getting Started

This project was developed with **TypeScript**, **React**, and **Three.js** for web deployment (originally built in Google Playground).

```sh
# Install dependencies
npm install

# Start the development server
npm run dev

# Build for production
npm run build
```

---

## 🗺️ Roadmap

- [ ] Frontier outpost towns (**Briargate**, **Port Mire**, **Ashenwatch**)  
- [ ] Multi-room explorable dungeons (**Mossback Hollow**, **Sunken Crypt**, **Volcanic Caldera**)  
- [ ] Overworld vehicles (**Sailing Ship** & **Airship**) and uncharted islands  
- [ ] Multi-step NPC questlines, Lore Monoliths, and optional Secret Superbosses

---

## 📄 License & Notices

See [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md) for third-party library licenses and attributions.
