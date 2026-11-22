# Roadmap: M21–M26 (R1)

This document outlines the roadmap for the next development cycle (M21–M26) following the completion of physics and engine capability phases.

## Overview
The focus shifts to enabling complex game mechanics in the Studio environment, improving the scripting and authoring experience, and ensuring full feature parity and stability.

## Milestones

| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| M21 | Part Props, Hierarchy, Spawn & Tags | Transparency, canQuery, castShadow, Folder/Model, Spawn, Attributes, CollectionService | M20 | DONE |
| M22 | Lighting, Env & Post-Processing | Ambient/Outdoor colors, brightness, diffuse/specular scale, bloom/grading, Lua `Lighting` | M21 | DONE |
| M23 | 3D World UI, Interaction & VFX | `ProximityPrompt`, `BillboardGui`, `SurfaceGui`, `Highlight` | M21, M22, M24 | DONE |
| M24 | 2D GUI & React Engine Upgrade | `TextBox`, `UIStroke`, `UIGradient`, `CanvasGroup`, GUI events, React hooks/keys improvements | M20 | DONE |
| M25 | Luau Syntax, Stdlib, Raycast & Modules | Luau preprocessor, stdlib, `CFrame`, `RaycastParams`, `ModuleScript`, `game:GetService` | M21 | DONE |
| M26 | Remote Comm, Camera & Input | Coroutine scheduler, `RemoteEvent`/`Function`, `CurrentCamera`, `UserInputService` | M24, M25 | DONE |
| M27 | M21-M26 Integration & E2E | Cross-milestone E2E tests, parity check, performance verification | M21-M26 | DONE |

## Roadmap Details

- **M21 (Completed)**: Core object capabilities and hierarchy management established, providing the foundation for complex game scenes.
- **M22**: Enhances the visual quality and environmental control, essential for creating atmospheric game worlds.
- **M23**: Bridges the gap between 3D objects and interactivity (UI overlays, prompts, and highlight effects).
- **M24**: Upgrades the 2D UI system to support more complex game HUDs and menus with improved React integration.
- **M25**: Expands scripting capabilities, providing a robust environment for logic development closer to Luau standards.
- **M26**: Completes client-server communication, camera control, and input handling, enabling full multiplayer game logic.
- **M27**: Focuses on holistic verification, ensuring the integrated system works seamlessly through comprehensive testing.
