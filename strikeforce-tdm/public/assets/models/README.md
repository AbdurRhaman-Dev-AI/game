# Custom 3D Models Drop-In Guide

Drop your `.glb` or `.gltf` files into this folder (`public/assets/models/`) with these filenames and the game will automatically load them instead of the built-in procedural 3D models:

| File Name | Used For | Notes |
| :--- | :--- | :--- |
| `map.glb` | Low-Poly TDM Arena | Static physics colliders are auto-generated from meshes. |
| `character.glb` | Enemy & Ally Bots | Scaled to tactical human height (~1.8m). |
| `m416_fpp.glb` | M416 FPP Viewmodel | Hands + M416 viewmodel. If a child mesh is named `mag` or `magazine`, reload animates the mag drop automatically! |
| `pistol_fpp.glb` | Pistol FPP Viewmodel | Hands + Pistol viewmodel. Supports automatic `mag` drop animation if named `mag` / `magazine`. |

## Adjusting Scale / Position / Rotation
Edit `models.json` in this same folder to tweak `scale`, hipfire `position`, `adsPosition`, or `rotationDeg` without touching any TypeScript code.
