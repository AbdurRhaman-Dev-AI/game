# STRIKEFORCE TDM

A lightweight, web-native **3D First-Person Tactical Team Deathmatch (TDM)** shooter built with **Babylon.js (WebGL2)**, **Rapier3D WASM**, **Web Audio API**, and **Vite + TypeScript**—optimized to run smoothly on integrated GPUs (such as AMD Ryzen 5 5600G).

## Features (Milestone 1 — Solo vs Tactical Bots)
* **First-Person Perspective (FPP)** with smooth ADS (Aim Down Sights), weapon sway, recoil kick, and camera lean (`Q` / `E`).
* **Tactical Movement:** Sprint (`Shift`), Crouch (`C`, toggle or hold), **Tactical Slide** (`Shift + C`), Jump (`Space`), and Rapier3D capsule collision.
* **Weapons & Procedural Animations:**
  * **M416 Tactical** (`1`) — Auto / Single fire modes (`B`), 30-rd mag, 750 RPM, Red Dot ADS.
  * **P92 Tactical Pistol** (`2`) — Semi-auto high-impact sidearm, fast ADS & swap.
  * **Gun Switch** (`1` / `2` / `X` / Mouse Wheel) with lower/raise animation.
  * **Procedural Reload** (`R`) — Tilt-and-dip + mag drop/snap + chamber kick + circular crosshair progress ring + synced Web Audio click/rack SFX.
* **Solo vs Tactical AI Bots:** 1v1 up to 4v4 Team Deathmatch with ally and enemy bots (patrolling, cover engagement, line-of-sight firing, head/chest/limb hitboxes, respawn).
* **Competitive HUD:** Team score & match timer, **Live Tactical Minimap / Radar**, Killfeed (`HS` headshot badges), HP / Vest Armor / Stance bar, Hitmarkers, `Tab` Scoreboard, `M` Pause/Settings Menu.
* **Zero-Blender Custom Model Support:** Drop your own `.glb` / `.gltf` files into `public/assets/models/` (`map.glb`, `character.glb`, `m416_fpp.glb`, `pistol_fpp.glb`)—or play immediately with the built-in procedural low-poly models.

## Controls
| Key | Action |
| :--- | :--- |
| `W A S D` | Move |
| `Shift` | Sprint |
| `C` | Crouch (Toggle / Hold in Settings) |
| `Shift + C` | Tactical Slide |
| `Space` | Jump |
| `Q / E` | Lean Left / Right |
| `LMB` | Fire |
| `RMB` | Aim Down Sights (ADS) |
| `R` | Reload |
| `1 / 2 / X / Scroll` | Switch Primary / Sidearm |
| `B` | Toggle Fire Mode (`AUTO` / `SINGLE`) |
| `Tab` | Hold for Scoreboard |
| `F2` / Click | Lock Mouse Aim (`Esc` to release) |
| `M` | Match Menu & Settings |

## Quick Start
```bash
npm install
npm run dev
```
Open the local URL shown in the terminal (e.g. `http://localhost:5173`) in Chrome.

## Production Build
```bash
npm run build
npm run preview
```
