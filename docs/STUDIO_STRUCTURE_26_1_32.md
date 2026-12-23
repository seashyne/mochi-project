# รายงานการจัดโครงสร้าง Mochi Studio 26.1.32

[แผนผังภาษาไทย](START_HERE.html) · [พื้นที่ทำงาน VS Code](../Mochi.code-workspace) · [ฉากทดลอง](../examples/Lantern-Cove.mochi)

Studio 26.1.32-creator และแพ็กเกจ 0.2.43 ใช้ร่วมกับ Web 26.2.35 และ Engine 26.2.35-engine รุ่นแพ็กเกจย่อยของสองส่วนหลังคือ 0.2.44
งานก่อนหน้า [Studio 26.1.31](STUDIO_TERRAIN_26_1_31.md) อยู่ใน commit `05538bc` แยกจากการย้ายโค้ดรอบนี้

## อ่านจากงานที่อยากทำ

| งาน | จุดเริ่มต้น | ดูอะไรต่อ |
| --- | --- | --- |
| ปุ่มแปรงเล็กเกินไป | [แผงแปรง](../mochi/src/components/studio/terrain/TerrainBrushTools.tsx) | [ขนาดและระยะห่าง](../mochi/src/styles/studio-tokens.css) |
| ต้องการให้ขุดถ้ำได้ลึกขึ้น | [การปรับช่องว่าง](../mochi/src/engine/terrain/brushes/volume.ts) | [ทดสอบพื้นและเพดาน](../mochi/tests/terrain_volume.test.ts) |
| กดแล้วแก้ดินผิดชั้น | [ชั้นที่แก้ไขได้](../mochi/src/engine/studio/terrain/target.ts) | [จุดที่เมาส์ชี้](../mochi/src/engine/studio/terrain/hit.ts) |
| ขยับแผง Properties หรือ Explorer | [ผังหน้าต่าง](../mochi/src/components/studio/layout/layoutDefaults.ts) | [การจัดวางแบบต่าง ๆ](../mochi/src/components/studio/layout/layoutPresets.ts) |
| สีไอคอนอ่านยากในธีมสว่าง | [คู่มือออกแบบ](../mochi/src/design-system/studio/README.md) | [สีไอคอน](../mochi/src/design-system/studio/icons/iconTokens.ts) |
| สงสัยว่า PC เร็วขึ้นตรงไหน | [งานที่ Tauri ส่งให้ Rust](../mochi-native/src-tauri/src/compute_volume.rs) | [วิธีวัดและข้อจำกัด](KERNEL_AUDIT.md#terrain-editor-26131) |

## ผลที่ได้

- แยกไฟล์ Terrain เดิม 29 ไฟล์ในโฟลเดอร์ Studio ตามงานจริง เครื่องมือชี้ เลือก และลากอยู่ใน `engine/studio/terrain` ส่วนที่ Studio กับ Player ใช้ร่วมกันอยู่ใน [engine/terrain](../mochi/src/engine/terrain/README.md)
- แยกการบันทึกผลแก้ไขและการจำกัดกรอบออกจากแปรง ตัดวงจรเดิม `terrainEdit → terrainLayers → terrainRegions → terrainEdit` เพิ่มการทดสอบที่ตรวจการอ้างกันวนในโค้ด Terrain ที่ทำงานจริง
- รวมไอคอน SVG กับตัวแปรสีไว้ใน Design System ภาพตัวอย่างโมเดลอยู่กับหน้าคลังเพราะต้องอ่านข้อมูลโมเดล
- คงชื่อแพ็กเกจ จุดเปิดแอป เส้นทาง CSS และรูปแบบไฟล์ฉากเดิม ใช้พื้นที่ทำงาน VS Code จัดกลุ่มโฟลเดอร์เพิ่มเติม
- คู่มือภายในทีมเปิดออฟไลน์จากโฟลเดอร์โปรเจกต์ได้ มี 8 หมวดและ 68 ลิงก์ซอร์สโค้ด ใช้ / เพื่อค้นหาและ Escape เพื่อล้างคำค้น

## ผลตรวจ

| การตรวจ | ผล |
| --- | --- |
| TypeScript, lint:lines, verify:standards | ผ่านในโครงการจริง |
| Vitest จากไฟล์เตรียม commit | แอปและเอนจิน 2,714 ข้อ Cloud 838 ข้อ ผ่านทั้งหมด |
| Vitest รวมงานอื่นที่ยังแก้อยู่ | แอป 2,812 ข้อผ่าน Cloud ผ่าน 842 ข้อในสำเนาซอร์ส และข้าม 1 ข้อที่ต้องเปิดโหมดทดสอบ Native Player |
| Rust และ WASM | เคอร์เนลแบบขนานผ่าน 14 ข้อ แอปเดสก์ท็อปผ่าน 15 ข้อ ตรวจ WASM 50 ฟังก์ชัน ขนาด 118,368 ไบต์ |
| ใบอนุญาต | ตรวจ Rust ผ่าน มีคำเตือน MPL เดิมในรายงานเครื่องมือ ไม่มีการเพิ่ม dependency |
| เว็บ | สร้าง Studio และ Player สำเร็จ มีคำเตือนขนาดไฟล์ JavaScript บางส่วนเกิน 500 kB |
| แผนผัง | ตรวจด้วย `node scripts/verify-project-guide.mjs` ที่ความกว้าง 320, 390, 768, 841, 1024 และ 1440 พิกเซล |
| หน้าต่างแก้ไข | Chrome ผ่านธีมมืดและสว่างที่ความกว้าง 1024, 1366 และ 1920 พิกเซล รวมการหมุน การเติมน้ำ การคัดลอก การนำเข้าภาพ และ Undo |
| เส้นทางการสร้างเกม | Chrome กับ API จำลองผ่าน 5 สถานการณ์ รวมการบันทึก เผยแพร่จำลอง สคริปต์ และเปิดใน Player |
| ฉากตัวอย่าง | เปิดและบันทึก Lantern Cove ครบ 176 วัตถุ เข้าโหมดเล่น เดินไปข้างหน้า 75 เฟรม และกลับหน้าแก้ไข |
| Linux x64 | สร้าง .deb แล้วแยกไฟล์เปิดแอปในจอจำลองถึงหน้าเข้าสู่ระบบภาษาไทย |
| Windows x64 | สร้าง NSIS จาก Linux ตรวจแพ็กเกจและเปิดหน้าต้อนรับของตัวติดตั้งผ่าน Wine |

เมื่อ 23 ธันวาคม 2026 เวลา 09:44 น. ตามเวลาเครื่อง การทดสอบ Cloud จากโฟลเดอร์ต้นฉบับติดข้อผิดพลาด -116 ที่ `.git-ntfs-corrupt-bak/objects/00`
เกิดกับ `challenge_leak_cors.test.ts` 3 ข้อและ `challenge_srp_emoji.test.ts` 2 ข้อ แม้แต่การอ่านโฟลเดอร์โดยตรงก็เกิดข้อผิดพลาดเดียวกัน
รันซ้ำจากซอร์สโดยไม่รวมโฟลเดอร์สำรองที่อยู่นอก Git ผ่านทั้ง 5 ข้อ เก็บข้อมูลสำรองและเงื่อนไขการทดสอบไว้ตามเดิม

## ข้อจำกัดก่อนนำไปใช้จริง

- รุ่นนี้จัดโครงสร้างภายใน รูปแบบปุ่มและความสามารถในตัวแก้ไขยังอิงรุ่น 26.1.31 ระดับน้ำแยกพื้นที่ได้ แต่ยังไม่จำลองการไหล กริดต่อชั้นจำกัดที่ 64 × 64 × 32 ช่อง
- คงการคำนวณหนักใน Rust ที่มีอยู่ งานแปรงเฉพาะจุดและการจัดข้อมูลฉากยังใช้ TypeScript ตามผลวัดเดิม ยังไม่ได้วัดความเร็วหน้าจอหลังการย้ายไฟล์
- ตัวติดตั้ง Windows ยังไม่มีลายเซ็นและยังไม่ได้ทดสอบบน Windows จริง การทดสอบบน Linux ยังไม่ครอบคลุมการใช้งานหลังเข้าสู่ระบบ
- ไม่มีการเผยแพร่เว็บหรือส่งเกมไปยังเซิร์ฟเวอร์จริง

## รายการไฟล์ในรอบจัดโครงสร้าง

แสดงชื่อเดิมและชื่อใหม่ตามที่ Git ตรวจพบ รวมไฟล์ที่แยกเป็นหลายส่วน ดูตารางเทียบหน้าที่ได้ใน [คู่มือ Terrain](../mochi/src/engine/terrain/README.md)

| การเปลี่ยนแปลง | พาธในโครงการ |
| --- | --- |
| เพิ่ม | `Mochi.code-workspace` |
| แก้ | `PROJECT.md` |
| แก้ | `README.md` |
| แก้ | `docs/ARCHITECTURE.md` |
| เพิ่ม | `docs/START_HERE.html` |
| เพิ่ม | `docs/STUDIO_STRUCTURE_26_1_32.md` |
| เพิ่ม | `docs/guide/catalog.js` |
| เพิ่ม | `docs/guide/guide.css` |
| เพิ่ม | `docs/guide/guide.js` |
| เพิ่ม | `docs/guide/lantern.svg` |
| แก้ | `mochi-native/src-tauri/tauri.studio.conf.json` |
| แก้ | `mochi/package.json` |
| แก้ | `mochi/src/components/studio/Studio3DCanvas.tsx` |
| แก้ | `mochi/src/components/studio/StudioAdvancedInspector.tsx` |
| แก้ | `mochi/src/components/studio/StudioHubRecentList.tsx` |
| แก้ | `mochi/src/components/studio/StudioHubSidebar.tsx` |
| ย้าย | `mochi/src/components/studio/icons/StudioModelPreview.tsx` → `mochi/src/components/studio/StudioModelPreview.tsx` |
| แก้ | `mochi/src/components/studio/StudioModelsPanel.tsx` |
| แก้ | `mochi/src/components/studio/StudioProjectManagerModal.tsx` |
| แก้ | `mochi/src/components/studio/StudioTerrainPresetsSection.tsx` |
| แก้ | `mochi/src/components/studio/StudioTerrainStreamingSection.tsx` |
| แก้ | `mochi/src/components/studio/StudioTerrainTools.tsx` |
| แก้ | `mochi/src/components/studio/StudioViewportOverlay.tsx` |
| แก้ | `mochi/src/components/studio/TemplatePreviewGraphic.tsx` |
| แก้ | `mochi/src/components/studio/layout/StudioTabBar.tsx` |
| แก้ | `mochi/src/components/studio/shell/StudioActivityRail.tsx` |
| แก้ | `mochi/src/components/studio/shell/StudioExplorerActions.tsx` |
| แก้ | `mochi/src/components/studio/shell/StudioExplorerRow.tsx` |
| แก้ | `mochi/src/components/studio/shell/StudioExplorerServiceRow.tsx` |
| แก้ | `mochi/src/components/studio/shell/StudioToolboxPanel.tsx` |
| แก้ | `mochi/src/components/studio/shell/objectIcons.tsx` |
| แก้ | `mochi/src/components/studio/shell/ribbonCatalog.tsx` |
| แก้ | `mochi/src/components/studio/shell/ribbonGroups.tsx` |
| แก้ | `mochi/src/components/studio/shell/ribbonTypes.ts` |
| แก้ | `mochi/src/components/studio/studioObjectFactory.ts` |
| แก้ | `mochi/src/components/studio/terrain/TerrainArtwork.tsx` |
| แก้ | `mochi/src/components/studio/terrain/TerrainBrushTools.tsx` |
| แก้ | `mochi/src/components/studio/terrain/TerrainFields.tsx` |
| แก้ | `mochi/src/components/studio/terrain/TerrainHud.tsx` |
| แก้ | `mochi/src/components/studio/terrain/TerrainPreview.tsx` |
| แก้ | `mochi/src/components/studio/terrain/TerrainRegionTools.tsx` |
| แก้ | `mochi/src/components/studio/terrain/TerrainSurfaceTools.tsx` |
| แก้ | `mochi/src/components/studio/useStudioCanvasLifecycle.ts` |
| แก้ | `mochi/src/components/studio/useStudioCopy.ts` |
| แก้ | `mochi/src/components/studio/useTerrainTransaction.ts` |
| แก้ | `mochi/src/config/version.ts` |
| เพิ่ม | `mochi/src/design-system/studio/README.md` |
| ย้าย | `mochi/src/components/studio/icons/StudioChromeIcons.tsx` → `mochi/src/design-system/studio/icons/StudioChromeIcons.tsx` |
| ย้าย | `mochi/src/components/studio/icons/StudioExplorerIcons.tsx` → `mochi/src/design-system/studio/icons/StudioExplorerIcons.tsx` |
| ย้าย | `mochi/src/components/studio/icons/StudioLibraryIcons.tsx` → `mochi/src/design-system/studio/icons/StudioLibraryIcons.tsx` |
| ย้าย | `mochi/src/components/studio/icons/StudioPartIcons.tsx` → `mochi/src/design-system/studio/icons/StudioPartIcons.tsx` |
| ย้าย | `mochi/src/components/studio/icons/StudioToolIcons.tsx` → `mochi/src/design-system/studio/icons/StudioToolIcons.tsx` |
| ย้าย | `mochi/src/components/studio/icons/iconTokens.ts` → `mochi/src/design-system/studio/icons/iconTokens.ts` |
| ย้าย | `mochi/src/components/studio/icons/index.ts` → `mochi/src/design-system/studio/icons/index.ts` |
| แก้ | `mochi/src/engine/runtime/luaTerrainApi.ts` |
| แก้ | `mochi/src/engine/scene/objectMeshes.ts` |
| แก้ | `mochi/src/engine/scene/sceneLoader.ts` |
| แก้ | `mochi/src/engine/studio/advancedRuntime.ts` |
| แก้ | `mochi/src/engine/studio/advancedTypes.ts` |
| แก้ | `mochi/src/engine/studio/mapBlueprints.ts` |
| แก้ | `mochi/src/engine/studio/mapPlacement.ts` |
| แก้ | `mochi/src/engine/studio/studioInteraction.ts` |
| แก้ | `mochi/src/engine/studio/studioMeshBuilder.ts` |
| แก้ | `mochi/src/engine/studio/studioScene.ts` |
| แก้ | `mochi/src/engine/studio/studioSceneFx.ts` |
| แก้ | `mochi/src/engine/studio/studioSceneObjects.ts` |
| แก้ | `mochi/src/engine/studio/studioScenePointer.ts` |
| ย้าย | `mochi/src/engine/studio/terrainCursor.ts` → `mochi/src/engine/studio/terrain/cursor.ts` |
| ย้าย | `mochi/src/engine/studio/terrainHandles.ts` → `mochi/src/engine/studio/terrain/handles.ts` |
| เพิ่ม | `mochi/src/engine/studio/terrain/hit.ts` |
| ย้าย | `mochi/src/engine/studio/terrainPointer.ts` → `mochi/src/engine/studio/terrain/pointer.ts` |
| ย้าย | `mochi/src/engine/studio/terrainSelection.ts` → `mochi/src/engine/studio/terrain/selection.ts` |
| ย้าย | `mochi/src/engine/studio/terrainTarget.ts` → `mochi/src/engine/studio/terrain/target.ts` |
| แยกงานไปยังไฟล์ใหม่ | `mochi/src/engine/studio/terrainCaveMesh.ts` |
| แยกงานไปยังไฟล์ใหม่ | `mochi/src/engine/studio/terrainLayers.ts` |
| เพิ่ม | `mochi/src/engine/terrain/README.md` |
| ย้าย | `mochi/src/engine/studio/terrainBrushOptions.ts` → `mochi/src/engine/terrain/brushes/options.ts` |
| ย้าย | `mochi/src/engine/studio/terrainEdit.ts` → `mochi/src/engine/terrain/brushes/sculpt.ts` |
| เพิ่ม | `mochi/src/engine/terrain/brushes/tunnel.ts` |
| เพิ่ม | `mochi/src/engine/terrain/brushes/volume.ts` |
| ย้าย | `mochi/src/engine/studio/terrainBodies.ts` → `mochi/src/engine/terrain/collision/bodies.ts` |
| เพิ่ม | `mochi/src/engine/terrain/collision/caveRoof.ts` |
| เพิ่ม | `mochi/src/engine/terrain/collision/sample.ts` |
| ย้าย | `mochi/src/engine/studio/terrainCollider.ts` → `mochi/src/engine/terrain/collision/surface.ts` |
| ย้าย | `mochi/src/engine/studio/terrainWasmOps.ts` → `mochi/src/engine/terrain/compute/brushAndNoise.ts` |
| ย้าย | `mochi/src/engine/studio/terrainWasm.ts` → `mochi/src/engine/terrain/compute/mesh.ts` |
| เพิ่ม | `mochi/src/engine/terrain/data/caves.ts` |
| ย้าย | `mochi/src/engine/studio/terrainCodec.ts` → `mochi/src/engine/terrain/data/codec.ts` |
| ย้าย | `mochi/src/engine/studio/terrainVolumeData.ts` → `mochi/src/engine/terrain/data/columns.ts` |
| ย้าย | `mochi/src/engine/studio/terrainBiomesAndWater.ts` → `mochi/src/engine/terrain/generation/biomes.ts` |
| ย้าย | `mochi/src/engine/studio/terrainBlend.ts` → `mochi/src/engine/terrain/generation/blend.ts` |
| ย้าย | `mochi/src/engine/studio/terrainImage.ts` → `mochi/src/engine/terrain/generation/heightmap.ts` |
| เพิ่ม | `mochi/src/engine/terrain/generation/tunnels.ts` |
| ย้าย | `mochi/src/engine/studio/terrainSurface.ts` → `mochi/src/engine/terrain/materials/shader.ts` |
| ย้าย | `mochi/src/engine/studio/terrainTexture.ts` → `mochi/src/engine/terrain/materials/textures.ts` |
| เพิ่ม | `mochi/src/engine/terrain/meshing/caveRoof.ts` |
| ย้าย | `mochi/src/engine/studio/terrainMesh.ts` → `mochi/src/engine/terrain/meshing/geometry.ts` |
| ย้าย | `mochi/src/engine/studio/terrainVolume.ts` → `mochi/src/engine/terrain/meshing/volume.ts` |
| เพิ่ม | `mochi/src/engine/terrain/regions/bounds.ts` |
| ย้าย | `mochi/src/engine/studio/terrainFill.ts` → `mochi/src/engine/terrain/regions/fill.ts` |
| เพิ่ม | `mochi/src/engine/terrain/regions/heightBand.ts` |
| ย้าย | `mochi/src/engine/studio/terrainRegions.ts` → `mochi/src/engine/terrain/regions/operations.ts` |
| ย้าย | `mochi/src/engine/studio/terrainTransform.ts` → `mochi/src/engine/terrain/regions/transform.ts` |
| ย้าย | `mochi/src/engine/studio/terrainStreaming.ts` → `mochi/src/engine/terrain/streaming/chunks.ts` |
| ย้าย | `mochi/src/engine/studio/terrainStreamingTypes.ts` → `mochi/src/engine/terrain/streaming/config.ts` |
| ย้าย | `mochi/src/engine/studio/terrainStreamingNoise.ts` → `mochi/src/engine/terrain/streaming/noise.ts` |
| เพิ่ม | `mochi/src/engine/terrain/types.ts` |
| เพิ่ม | `mochi/src/engine/terrain/water/levels.ts` |
| ย้าย | `mochi/src/engine/studio/terrainWaterAndPhysics.ts` → `mochi/src/engine/terrain/water/surface.ts` |
| แก้ | `mochi/src/pages/studio/studioPageActions.ts` |
| แก้ | `mochi/src/pages/studio/useStudioTerrainBrush.ts` |
| แก้ | `mochi/tests/app_version_separation.test.ts` |
| แก้ | `mochi/tests/caves_vehicles_ui_toolbox.test.tsx` |
| แก้ | `mochi/tests/kernel_benchmark_r2_r4.ts` |
| แก้ | `mochi/tests/lantern_cove.test.ts` |
| แก้ | `mochi/tests/map_designer.test.tsx` |
| แก้ | `mochi/tests/navigation_artwork.test.tsx` |
| แก้ | `mochi/tests/openworld_rig_fx.test.tsx` |
| แก้ | `mochi/tests/rust_kernel_r1_r4.test.ts` |
| แก้ | `mochi/tests/rust_kernel_r7_core_systems.test.ts` |
| แก้ | `mochi/tests/rust_kernel_r9_expansion.test.ts` |
| แก้ | `mochi/tests/rust_native_compute_bridge.test.ts` |
| แก้ | `mochi/tests/shellFixtures.ts` |
| แก้ | `mochi/tests/studio_activity_rail.test.tsx` |
| แก้ | `mochi/tests/studio_desktop_creator.test.tsx` |
| แก้ | `mochi/tests/studio_icons_ux_overhaul.test.tsx` |
| แก้ | `mochi/tests/studio_models_drag_drop.test.tsx` |
| แก้ | `mochi/tests/studio_shell_panels.test.tsx` |
| แก้ | `mochi/tests/studio_terrain_constraints.test.ts` |
| แก้ | `mochi/tests/studio_terrain_editor.test.ts` |
| แก้ | `mochi/tests/tauri_bridge.test.ts` |
| เพิ่ม | `mochi/tests/terrain_architecture.test.ts` |
| แก้ | `mochi/tests/terrain_volume.test.ts` |
| แก้ | `mochi/tests/terrain_water_dirt_biomes.test.tsx` |
| แก้ | `package-lock.json` |
| แก้ | `package.json` |
| แก้ | `scripts/e2e_studio_cove.mjs` |
| แก้ | `scripts/e2e_studio_desktop.mjs` |
| เพิ่ม | `scripts/verify-project-guide.mjs` |
