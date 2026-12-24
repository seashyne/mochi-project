# Mochi Studio 26.1.31-creator

รายงานสำหรับทีมพัฒนาและผู้สร้างฉาก รุ่นแพ็กเกจ 0.2.42 ใช้ร่วมกับ Web 26.2.34 และ Engine 26.2.34-engine

## ควรใช้รุ่นพีซีเมื่อใด

แนะนำรุ่นพีซีสำหรับการสร้างพื้นผิวและการหมุนภูมิประเทศซ้ำหลายครั้ง โดยเฉพาะเมื่อต้องการให้โปรแกรมแบ่งงานประมวลผลไปยังหลายคอร์
รุ่นเว็บยังเปิดฉากเดียวกันได้ ใช้สำหรับการแก้ฉากและทดลองเล่นผ่านเบราว์เซอร์ได้สะดวก
ตัวติดตั้งพีซีใช้ Tauri กับ WebView ร่วมกับ Rust ส่วนการแสดงผลใช้ WebGL การเปรียบเทียบ FPS และเวลาแฝงขณะลากเมาส์ต้องทดสอบเพิ่มเติมในแอปที่ลงชื่อเข้าใช้แล้ว

| งานบนตาราง 64 × 64 × 32 | Rust หลายคอร์ | WASM ใน Chrome | อัตราส่วนเวลาเว็บต่อพีซี |
| --- | ---: | ---: | ---: |
| สร้างพื้นผิว 14,736 หน้าสี่เหลี่ยม | 0.4114 ms | 2.675 ms | 6.50 เท่า |
| คำนวณช่องใหม่เมื่อหมุน 33° รอบแกน Y | 0.3310 ms | 1.302 ms | 3.93 เท่า |

วัดบน Linux x64, Intel Core i5-13400F, Chrome 159.0.8154.112 โดยจองบัฟเฟอร์ก่อนเริ่มจับเวลา ใช้ค่ามัธยฐานจาก 5 ชุด ชุดละ 100 ครั้งหลังอุ่นเครื่อง 5 ครั้ง
เวลานี้ไม่รวมการสื่อสารระหว่างโปรเซส การคัดลอกผลผ่าน Tauri หรือการวาดภาพ การหมุนทั้งกระบวนการบนเว็บอาจเสียเวลาแปลงข้อมูลมากกว่าค่าคำนวณ
ดูวิธีวัดและผลที่รวมการคัดลอกข้อมูลใน [บันทึกการวัดเคอร์เนล](KERNEL_AUDIT.md#terrain-editor-26131)

## ทดลองเล่น Lantern Cove

จากหน้าแรกของ Studio ให้กด **Open .mochi** แล้วเปิดไฟล์ `examples/Lantern-Cove.mochi` ในโปรเจกต์ตัวอย่าง
ถ้ามีงานที่กำลังแก้ ให้บันทึกและกลับหน้าแรกก่อน การนำเข้าจากเมนู File ภายในฉากจะเปลี่ยนเนื้อหาของฉากที่เปิดอยู่

- กด F5 แล้วเดินไปตามเหรียญบนสะพานไม้ เมื่อถึงฝั่งประภาคารให้เลี้ยวขวาตามทางเข้าไปในโพรง มีเหรียญทั้งหมด 6 เหรียญ
- กด Shift+F5 เพื่อกลับไปแก้ฉาก เลือก Lantern Cove ใน Explorer เพื่อปรับเนื้อดินถ้าอยากลองเจาะช่องใหม่
- แผนที่นี้ใช้กริด 64 × 64 ช่อง ขนาดช่องละ 1.5 หน่วย พื้นดินอยู่ที่ระดับโลก Y เท่ากับ 0 ส่วนพื้นบ่อและทะเลมีระดับผิวน้ำต่างกัน
- ไฟล์มี 176 วัตถุ ใช้รูปทรงและลายจากคลังในแอป ไม่มีสคริปต์หรือไฟล์ที่ต้องดาวน์โหลดจากภายนอกเพิ่ม

## วิธีใช้งานกับฉากจริง

1. เลือกภูมิประเทศในแถบเครื่องมือ เข้า **สร้าง** แล้วเลือกภูเขาหรือเกาะ เปิด **พื้นผิวโค้งมน** ได้ตั้งแต่สร้างเลเยอร์ เลือก **สร้างโพรงใต้ดิน** สำหรับภูเขาที่สูงพอ
2. ใน **แก้ไข** เลือก **ถ้ำ** ใช้ช่อง **ระดับขุดโพรง** กำหนดความสูง ลองขุดที่ 2 และ 7 บนภูเขาที่สูงอย่างน้อย 12 ช่อง เพื่อตรวจช่องว่างซ้อนกันสองระดับ
3. ใช้ **เลือกพื้นที่** ลากกรอบ เปิด **จำกัดช่วงความสูง** กำหนดฐาน Y และยอด Y การเติมเนื้อดินเฉพาะช่วงต้องเปิดตัวเลือกเติมเนื้อดิน การระบายวัสดุมีผลต่อทั้งคอลัมน์
4. ใช้ Ctrl+C และ Ctrl+V เพื่อทำสำเนา จากนั้นเลือก **แปลงพื้นที่** ลากแกนหรือพิมพ์ค่า X, Y, Z ได้ เลือกมุมขั้นละ 5, 15, 30, 45 หรือ 90 องศา หรือเลือกอิสระ
5. กด Enter ในช่องตัวเลขเพื่อปรับภาพกรอบ กด **ยืนยัน** หรือ **วาง** เพื่อเปลี่ยนข้อมูลจริง กด Esc เพื่อยกเลิกการแปลง หรือ Ctrl+Z เพื่อย้อนกลับ
6. ใช้ **ระดับทะเล** เพื่อปรับน้ำเฉพาะกรอบ ระบายน้ำ หรือกลับไปใช้ระดับของเลเยอร์ สี ความทึบ การสะท้อน ความสูงคลื่น และความเร็วคลื่นใช้ร่วมกันทั้งเลเยอร์
7. เปิด **พื้นผิว** เพื่อเลือกสีและชุดลายของวัสดุ แปรงกับเครื่องมือเติมพื้นที่จะแสดงสีของเลเยอร์นั้น เลือกสีของน้ำใน **ลักษณะผิวน้ำ**
8. กด Save จากนั้นใช้ F5 และ Shift+F5 เพื่อเข้าและออกจากการเล่นทดสอบ ตรวจจุดเกิด ทางลอด และทางลาดหลังแก้ไข

## เทียบกับกระบวนการทำงานอ้างอิง

เทียบขั้นตอนสร้างและแก้ไขกับ [คู่มือ Terrain Editor](https://create.roblox.com/docs/studio/terrain-editor) จากงานที่ผู้สร้างต้องทำจริง
ยังไม่มีการศึกษาเวลาใช้งานกับผู้สร้างหลายกลุ่มหรือผลทดสอบสมรรถนะของซอฟต์แวร์อ้างอิง

| งาน | ทำได้ในรุ่นนี้ | ข้อจำกัด |
| --- | --- | --- |
| สร้างพื้นที่ | เลือกหรือผสมภูมิประเทศ 2 แบบ ดูตัวอย่าง นำเข้าภาพความสูงและสี ยืนยันก่อนเขียนทับ | เลเยอร์แก้ไขได้ 64 × 64 ช่อง สูง 32 ชั้น |
| ปั้นและขุด | ขุดหลายชั้น สร้างส่วนยื่น ปรับผิวโค้ง ล็อกระนาบ ข้ามน้ำ | ความละเอียดขึ้นกับขนาดช่องและความสูงต่อชั้น |
| เลือกและย้าย | กรอบ 3 มิติ หมุนสามแกน ย่อขยาย จำกัดช่วง Y และรวมพื้นที่ | กรอบแสดงขอบเขตล่วงหน้า การคำนวณจริงปัดตามกริดและตัดส่วนที่เลยขอบเลเยอร์ |
| ระบายวัสดุ | เปลี่ยนสีและเลือกชุดภาพ PBR จากคลังภายใน | ดินหนึ่งคอลัมน์มีวัสดุเดียว สีเพดานถ้ำและผิวด้านบนจึงสัมพันธ์กัน |
| น้ำ | ระดับทั้งแผนที่ ระดับเฉพาะกรอบ ผิวน้ำเคลื่อนไหว | ยังไม่มีการจำลองการไหลระหว่างช่อง |
| โหลดโลก | เปิดการสร้างพื้นที่รอบตัวในระยะ 1 ถึง 5 ช่วง ปิดเพื่อกลับมาแก้กริดเดิม | การแก้พื้นที่ที่สร้างอัตโนมัติขณะเดินยังไม่บันทึกถาวร |
| การชน | การวัดพื้นและยิงรังสีอ้างอิงสามเหลี่ยมเดียวกับพื้นผิว | การสัมผัสวัตถุรูปทรงซับซ้อนยังใช้ค่าประมาณ |

## การทดสอบย้อนกลับ

- `node scripts/e2e_studio_cove.mjs` ใช้เวอร์ชันที่สร้างจาก build:studio เปิดไฟล์ตัวอย่างผ่านหน้าแรก บันทึก ตรวจข้อมูลภูมิประเทศ และทดสอบการเคลื่อนไหว ถ่ายภาพไว้ในโฟลเดอร์ผลทดสอบ
- `mochi/tests/lantern_cove.test.ts` ตรวจจุดเกิด บ่อน้ำ พื้นสะพาน 14 แผ่น พื้นใต้เหรียญและแนวโพรงด้วยรูปแบบ ID ของ Playtest และ Player
- `node scripts/e2e_studio_prod_browser.mjs --preview` ทดสอบเกาะ 40 × 40 ช่องอีกฉากที่มีถ้ำ เปลี่ยนสีหญ้า เลือก Forest Moss และกำหนดระดับน้ำ 4.5 ในกรอบ 5 × 3 ช่อง ตรวจการบันทึก เปิดใหม่ เผยแพร่จำลอง และยืนยันว่า Player โหลดแผนที่สี ความขรุขระ และแนวผิวของวัสดุ

## ผลทดลองเดินจริงใน Chrome

ตัวละครเริ่มบนแผ่นสีฟ้า เดินตรงข้ามสะพานถึงฝั่งประภาคารและเก็บเหรียญบนสะพานได้ 3 เหรียญ รวม 30 คะแนน
ยังไม่ได้เดินเก็บเหรียญที่เหลือครบเส้นทาง การตรวจพื้นและเพดานถ้ำอาศัยการยิงรังสีทดสอบ
ที่ความกว้าง 1,024 พิกเซล ตัวนับเหรียญใน Playtest ทับป้ายสถานะบางส่วน ปุ่มหยุดยังใช้งานได้

## ผลตรวจรุ่น

- สร้าง Studio และ Player จากชุดไฟล์ที่แยกจากงานอื่นทั้งสองโปรเจกต์ ตรวจชนิดข้อมูลและมาตรฐานผ่านในชุดดังกล่าว
- Vitest ผ่าน 2,712 ข้อในแอปและ 838 ข้อใน Cloud ทดสอบ Rust 14 ข้อในเคอร์เนลและ 15 ข้อในแอปเดสก์ท็อป
- WASM ฟิสิกส์ 118,368 ไบต์ ตรวจ 50 ฟังก์ชันส่งออกผ่าน ตรวจใบอนุญาต Rust ผ่าน ไม่มีการเพิ่มไลบรารีใหม่
- ทดสอบเว็บด้วย Chrome และ SwiftShader ผ่าน 5 จาก 5 สถานการณ์ ตั้งแต่ Viewport, Properties, Explorer, เมนูคลิกขวา การบันทึก โหลดซ้ำ สคริปต์ Lua การเผยแพร่จำลอง ไปจนถึง Player ไม่พบข้อผิดพลาดหน้าเว็บหรือคำขอหลุดนอกบริการจำลอง
- ทดสอบหน้าจอ Chrome ทั้งธีมสว่างและมืดที่ความกว้าง 1,024, 1,366 และ 1,920 พิกเซล พร้อมกรณีหมุนพื้นที่ 33 องศา เปลี่ยนระดับน้ำเฉพาะจุด ย้อนกลับ นำเข้าภาพ และเข้าออก Playtest ผ่านครบทั้งสองธีม
- ตัวติดตั้งของทั้งสองระบบมี StudioPage-CnaGkOOL.js ตรงกับเว็บ และรวม glue-Dlydm7r2.wasm สำหรับ Lua การเข้าใช้งานบัญชีและการเผยแพร่จริงยังต้องเชื่อมต่อบริการ
- Linux ทดสอบเปิดแอปจากไฟล์ที่แยกออกจาก .deb ถึงหน้าล็อกอิน ตัวติดตั้ง Windows ผ่านการตรวจแพ็กเกจและเปิดหน้าต้อนรับด้วย Wine ยังไม่ได้ลงลายเซ็นหรือทดสอบบนเครื่อง Windows จริง
- การตรวจทั้งโฟลเดอร์ด้วย npm run verify:standards พบไฟล์นอกชุดงานที่มีจำนวนบรรทัดเกิน 350 ใน mochi-player-native/src/app/ ได้แก่ portal.rs (470), portal/home.rs (417), portal/member.rs (540), portal/member/account_ui.rs (354) เมื่อ 09.10 น. วันที่ 23 ธันวาคม 2026 ตามเวลาเครื่อง ไม่มีการแก้ไฟล์กลุ่มนี้

ไฟล์สำหรับทดลองและรายงานภาพอยู่ในโฟลเดอร์ artifacts/studio-26.1.31 ของเครื่องที่สร้างรุ่น ไฟล์ SHA256SUMS.txt ระบุค่าแฮชของตัวติดตั้งทั้งสองระบบและไฟล์เว็บทั้งสองชุดและฉากตัวอย่าง ไม่มีการเผยแพร่หรืออัปโหลดโครงการภายนอก

## ไฟล์ที่เปลี่ยนในรุ่นนี้

- `crates/mochi-kernel/examples/terrain_bench.rs`
- `crates/mochi-kernel/src/native_api/mod.rs`
- `crates/mochi-kernel/src/terrain/mod.rs`
- `crates/mochi-kernel/src/terrain/resample.rs`
- `crates/mochi-kernel/src/terrain/volume.rs`
- `docs/KERNEL_AUDIT.md`
- `docs/STUDIO_TERRAIN_26_1_31.md`
- `examples/Lantern-Cove.mochi`
- `mochi-native/src-tauri/src/compute_volume.rs`
- `mochi-native/src-tauri/src/lib.rs`
- `mochi-native/src-tauri/tauri.studio.conf.json`
- `mochi-physics-wasm/src/core_ffi.rs`
- `mochi/package.json`
- `mochi/public/wasm/mochi_physics_wasm.wasm`
- `mochi/src/components/studio/StudioTerrainPresetsSection.tsx`
- `mochi/src/components/studio/StudioTerrainTools.tsx`
- `mochi/src/components/studio/editor/luaSyntaxChecker.ts`
- `mochi/src/components/studio/terrain/TerrainBrushTools.tsx`
- `mochi/src/components/studio/terrain/TerrainFields.tsx`
- `mochi/src/components/studio/terrain/TerrainRegionTools.tsx`
- `mochi/src/components/studio/terrain/TerrainSurfaceTools.tsx`
- `mochi/src/components/studio/terrain/TerrainTransformTools.tsx`
- `mochi/src/config/version.ts`
- `mochi/src/engine/lua/luaEngine.ts`
- `mochi/src/engine/physics/body.ts`
- `mochi/src/engine/physics/characterGround.ts`
- `mochi/src/engine/physics/collision.ts`
- `mochi/src/engine/physics/convexCast.ts`
- `mochi/src/engine/physics/wasmBroadphase.ts`
- `mochi/src/engine/physics/wasmExports.ts`
- `mochi/src/engine/runtime/luaTerrainApi.ts`
- `mochi/src/engine/runtime/scriptContext.ts`
- `mochi/src/engine/scene/objectMeshes.ts`
- `mochi/src/engine/studio/advancedRuntime.ts`
- `mochi/src/engine/studio/advancedTypes.ts`
- `mochi/src/engine/studio/studioInteraction.ts`
- `mochi/src/engine/studio/studioScene.ts`
- `mochi/src/engine/studio/studioScenePointer.ts`
- `mochi/src/engine/studio/terrainBiomesAndWater.ts`
- `mochi/src/engine/studio/terrainBodies.ts`
- `mochi/src/engine/studio/terrainBrushOptions.ts`
- `mochi/src/engine/studio/terrainCaveMesh.ts`
- `mochi/src/engine/studio/terrainCodec.ts`
- `mochi/src/engine/studio/terrainCollider.ts`
- `mochi/src/engine/studio/terrainEdit.ts`
- `mochi/src/engine/studio/terrainFill.ts`
- `mochi/src/engine/studio/terrainHandles.ts`
- `mochi/src/engine/studio/terrainLayers.ts`
- `mochi/src/engine/studio/terrainMesh.ts`
- `mochi/src/engine/studio/terrainPointer.ts`
- `mochi/src/engine/studio/terrainRegions.ts`
- `mochi/src/engine/studio/terrainSelection.ts`
- `mochi/src/engine/studio/terrainStreaming.ts`
- `mochi/src/engine/studio/terrainSurface.ts`
- `mochi/src/engine/studio/terrainTexture.ts`
- `mochi/src/engine/studio/terrainTransform.ts`
- `mochi/src/engine/studio/terrainVolume.ts`
- `mochi/src/engine/studio/terrainVolumeData.ts`
- `mochi/src/engine/studio/terrainWaterAndPhysics.ts`
- `mochi/src/i18n/locales/enStudio.ts`
- `mochi/src/i18n/locales/idStudio.ts`
- `mochi/src/i18n/locales/jaStudio.ts`
- `mochi/src/i18n/locales/thStudio.ts`
- `mochi/src/i18n/locales/zhStudio.ts`
- `mochi/src/i18n/studioTypes.ts`
- `mochi/src/pages/studio/useStudioTerrainBrush.ts`
- `mochi/src/styles/studio-terrain.css`
- `mochi/tests/app_version_separation.test.ts`
- `mochi/tests/lantern_cove.test.ts`
- `mochi/tests/terrain_volume.test.ts`
- `package-lock.json`
- `package.json`
- `scripts/benchmark-terrain-pc.mjs`
- `scripts/build-physics-wasm.mjs`
- `scripts/e2e_studio_cove.mjs`
- `scripts/e2e_studio_desktop.mjs`
- `scripts/e2e_studio_prod_scenarios_r4_r5.mjs`
