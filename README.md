# game — DUNGEON RUNNER

> **RUN. FIGHT. SURVIVE.**

A fast-paced 2D Dark Fantasy Anime Action Runner built with pure vanilla JavaScript (ES modules), HTML5 Canvas, procedural Web Audio API, and Tailwind CSS.

---

## ⚔️ Overview

**DUNGEON RUNNER** is an atmospheric dark fantasy endless runner where you take control of the *Shadow Walker*—a crimson-caped warrior traversing gothic dungeon depths, battling cursed creatures, unlocking upgrades, and confronting demonic bosses.

---

## 🎮 Controls

| Action | Primary Key | Secondary / Alternative |
| :--- | :--- | :--- |
| **Jump / Leap** | `W` | `↑` (Up Arrow) |
| **Crouch / Slide** | `S` | `↓` (Down Arrow) |
| **Melee Sword Slash** | `Space` | `Z`, `J`, or Left Mouse Click |
| **Abyss Magic Blast** | `X` | `K`, `Shift`, or Right Mouse Click |
| **Pause / Resume** | `Escape` | `P` |

---

## ✨ Features

- **Fluid Anime Action Animations**: High-frame-rate custom sprite cycles for Running, Jumping, Melee Sword Slashing, Arcane Magic Blasting, and Death.
- **Synthesized Web Audio Engine**: Zero-dependency procedural sound effects powered by the Web Audio API (wind whoosh jump, razor blade steel slash, sub-bass abyss magic blast, and gothic doom toll on game over).
- **Seamless Gothic Dungeon World**: Multi-layered parallax backdrop featuring gothic pillars, glowing purple runic crystals, torches, and ambient floating embers with zero visible seams.
- **Dynamic Monster Bestiary**:
  - Slimes, Bats, Skeleton Warriors, Dark Goblins, Ghost Wraiths, Fire Demons.
  - Formidable Boss encounters (Dark Knight, Necromancer, Demon Lord) with dedicated health bars.
- **Progression & Upgrades**: Collect Soul Coins during runs to purchase permanent stat enhancements (Health, Sword Damage, Magic Damage, Cooldown Reduction).
- **Responsive Dark Fantasy UI**: Sleek Sanctum Gate Home Screen with hero showcase pedestal, limited-time event tracker, statistics display, and interactive modal drawers.

---

## 🚀 How to Run Locally

You can run the game using any standard static file server:

### Using Python:
```bash
python -m http.server 8080
```
Then open your browser and navigate to:
```
http://127.0.0.1:8080/
```

### Using Node.js (npx):
```bash
npx serve .
```

---

## 📁 Project Structure

```
DUNGEON RUNNER/
├── index.html                  # Main game document & screen containers
├── assets/                     # Sprites, backgrounds, audio & UI assets
│   ├── sprites/
│   │   ├── player/             # 30-frame character animation sets
│   │   └── enemies/            # Bestiary monster sprites
│   └── background_seamless.png # Seamless looping dungeon backdrop
└── src/                        # Source code
    ├── core/                   # EventBus, GameState & persistence
    ├── game/                   # Player, Enemies, Projectiles, Background, Audio
    ├── ui/                     # UI Manager, Home Screen, HUD, Modals, Shop
    └── main.js                 # Application bootstrap & asset preloader
```

---

## 📜 License

MIT License. Created by AbdurRhaman-Dev-AI.
