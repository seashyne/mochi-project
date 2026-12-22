# Mochi Studio 26.1.30-creator บนพีซี

รุ่นแพ็กเกจ 0.2.41 สำหรับผู้สร้างฉากบนเว็บและเดสก์ท็อป

## ทำไมหน้าจอเดิมจึงใช้งานยาก

เทียบจากภาพที่ผู้ใช้ส่งมาและคู่มือ Terrain Editor ที่แนบในคำขอ การสร้างฉากเสียพื้นที่ให้แถบเครื่องมือหลายชั้น ปุ่มหลายสีแย่งความสนใจกับวัตถุที่เลือก และการเปิด Properties กับ Explorer ข้างกันทำให้ฉากแคบลงอีก
อีกปัญหาคือปุ่มสร้างโลกอยู่ต่อจากการตั้งค่าแปรง ผู้ใช้แยกได้ยากว่าการกดครั้งต่อไปจะเปลี่ยนทั้งเลเยอร์หรือเฉพาะจุด
ข้อสังเกตเหล่านี้มาจากการตรวจหน้าจอและทดลองทำงาน ยังไม่มีผลการศึกษาเวลาทำงานกับกลุ่มผู้ใช้จริง

| งาน | สิ่งที่เปลี่ยน | สิ่งที่ผู้ใช้ควรเห็น |
| --- | --- | --- |
| จัดฉาก | ลดความสูง Ribbon และความกว้างแถบซ้าย วาง Properties ใต้ Explorer ในผังมาตรฐาน | มีพื้นที่ตรงกลางสำหรับดูและลากวัตถุ ยังคงเลื่อน แยก และปรับขนาดแผงได้ |
| หาปุ่ม | ใช้ SVG เส้นเรียบ พื้นเทากราไฟต์ และสีน้ำเงินสำหรับสถานะที่เลือก | หาปุ่มที่เปิดอยู่ได้จากสี กรอบ และชื่อเครื่องมือ |
| สร้างโลก | แยกแท็บสร้างกับแก้ไข วาดภาพตัวอย่าง SVG ของแปดภูมิประเทศ | เห็นหน้าตาแต่ละแบบก่อนเลือก และดูข้อมูลที่จะใช้จริงก่อนเขียนทับเลเยอร์ |
| แก้ฉาก | แสดงวงแปรงหรือกรอบพื้นที่บนฉาก พร้อมค่าปัจจุบัน | เห็นขอบเขตก่อนลงมือ เปลี่ยนขนาดได้จากคีย์บอร์ด |
| ทดลองเล่น | เปิด Output เมื่อต้องใช้สคริปต์ ยกจุดเกิดที่ถูกฝังพร้อมบันทึกประวัติของเลเยอร์ | ย้อนการแก้ไขเลเยอร์และจุดเกิดได้พร้อมกัน |

เครื่องมือใหม่มีข้อความภาษาไทย อังกฤษ ญี่ปุ่น จีน และอินโดนีเซีย ใช้สีตามธีมที่ตั้งไว้ ข้อความเดิมบางส่วนของ Studio เช่นชื่อคำสั่งบน Ribbon ยังเป็นภาษาอังกฤษ

## ลองสร้างเกาะในโปรเจกต์ใหม่

1. เปิด Flat Terrain แล้วเลือก **Home > Terrain** หรือไอคอนภูเขาทางซ้าย พื้นฐานของเทมเพลตเป็นชิ้นงาน เลเยอร์ภูมิประเทศจะปรากฏใน Explorer เมื่อสร้าง
2. เลือก **สร้าง > เกาะและทะเล** ตั้ง X และ Z อย่างละ 40 ช่อง ขนาดช่อง 2 จะได้พื้นที่ 80 × 80 หน่วย เลือกผสมกับภูเขาหิมะและปรับแนวต่อได้ จดค่าเริ่มต้นไว้เมื่อต้องการสร้างซ้ำ
3. กด **สร้างพื้นที่** หากมีเลเยอร์อยู่แล้ว ให้ตรวจภาพตัวอย่างและขอบเขตก่อนยืนยัน กดยกเลิกได้โดยคงข้อมูลเดิม หรือสร้างเลเยอร์ใหม่ด้วยปุ่มบวก
4. เลือก **แก้ไข > ปั้น** แล้วลากบนพื้น เลือก **เกลี่ย** เพื่อให้ระดับข้างเคียงใกล้กันขึ้น ใช้ **ปรับเรียบ** เมื่อต้องการพื้นที่สร้างบ้าน ตั้งให้ยกอย่างเดียว ลดอย่างเดียว หรือทั้งสองทิศ
5. ใช้ **เลือกพื้นที่** ลากกรอบรอบชายหาด แล้วเลือก **เติมพื้นที่** เปลี่ยนหญ้าเป็นทรายโดยกรองวัสดุเดิมได้ หากสร้างแบบใหม่เฉพาะกรอบ ให้กลับไปแท็บสร้างและตรวจช่อง **เฉพาะพื้นที่ที่เลือก**
6. กด **Save** แล้ว **Play** เพื่อตรวจจุดเกิดและระดับน้ำ หากมีแผ่นพื้นหรือชิ้นงานเดิมโผล่ในภูมิประเทศ ให้เลือกจัดการแยกใน Explorer การล้างเลเยอร์มีหน้าต่างยืนยันและคงชิ้นงานอื่นไว้

### เมื่อต้องใช้แผนที่ของตัวเอง

เปิด **สร้าง > นำเข้า** แล้วเลือกภาพความสูง PNG, JPEG หรือ WebP ขนาดไม่เกิน 16 MiB ต่อภาพ สีสว่างคือพื้นที่สูง ความโปร่งใสลดความสูง
เลือกภาพสีวัสดุเพิ่มเติมเพื่อจับคู่กับสีที่ใกล้ที่สุดจากชุด 11 วัสดุ หรือเลือกวัสดุหลักเพียงชนิดเดียว ภาพจะถูกปรับขนาดให้พอดีกับจำนวนช่องที่กำหนด
หากนำเข้าเฉพาะกรอบ ระบบรักษาระดับน้ำทะเลเดิมของเลเยอร์ การเปลี่ยนระดับทะเลด้วยเครื่องมือระดับน้ำมีผลทั้งเลเยอร์

### เครื่องมือแก้ไขและปุ่มลัด

| กลุ่ม | การทำงาน |
| --- | --- |
| เลือกพื้นที่ แปลงพื้นที่ เติมพื้นที่ | ลากกรอบและตำแหน่งในฉาก ปรับขนาด X และ Z ด้วยตัวเลข หมุนทีละ 90 องศา เลื่อนระดับสูงต่ำ เลือกข้ามช่องว่างเมื่อวาง |
| วาด ปั้น เกลี่ย ระบาย ปรับเรียบ ลบ | เลือกทรงกลม กล่อง หรือทรงกระบอก รัศมีสูงสุด 32 ช่อง กรองวัสดุต้นทางสำหรับการระบายทับ |
| ถ้ำ น้ำ ระดับน้ำทะเล | สร้างโพรง วาดน้ำ ปรับระดับหรือระบายน้ำทั้งเลเยอร์ |
| `[` และ `]` หรือ `B` ค้างพร้อมหมุนล้อเมาส์ | ปรับรัศมีขณะเปิดแปรง |
| `Shift+B` ค้างพร้อมหมุนล้อ | ปรับแรงแปรง |
| `Ctrl` หรือ `Cmd` ค้างระหว่างปั้น | สลับยกกับลดชั่วคราว |
| `Shift` ค้าง หรือตัวเลือก `Alt` ขณะคลิก | เกลี่ยชั่วคราว หรืออ่านวัสดุและความสูงจากพื้นตามลำดับ |
| `Ctrl+A/C/X/V/D` และ `Delete` | เมื่อเปิดการเลือกพื้นที่ ใช้เพื่อเลือกทั้งหมด คัดลอก ตัด วาง ทำสำเนา หรือลบ คลิปบอร์ดนี้อยู่ในเครื่องมือของเลเยอร์ปัจจุบัน |
| `Esc` | ยกเลิกการแปลงที่ยังไม่ยืนยัน หรือหยุดใช้แปรง |

## ขอบเขตและงานที่ยังเหลือ

- รูปทรงที่บันทึกเป็นตารางความสูงแบบขั้น สูงสุด 64 × 64 ช่องต่อเลเยอร์ สูง 32 ระดับ และเก็บโพรงได้หนึ่งช่วงต่อคอลัมน์ ขอบภูเขายังเป็นขั้นแม้ใช้แปรงเกลี่ย
- การเลือกครอบคลุมคอลัมน์ในระนาบ XZ การย้ายขึ้นลงเป็นการปรับความสูง การหมุนอิสระและการเลือกกล่องสามมิติพร้อมมือจับทุกแกนยังต้องพัฒนาต่อ
- ผสมภูมิประเทศได้สองแบบต่อครั้ง น้ำทะเลใช้ระดับเดียวต่อเลเยอร์ ยังไม่มีการจำลองปริมาตรน้ำที่ไหลระหว่างแอ่ง
- หากจะขยายไปสู่หน้าผาโค้งหรือถ้ำซ้อนหลายชั้น ต้องปรับข้อมูลการบันทึก การสร้างผิว การชน และตัวอ่านของ Player ไปด้วยกัน เพื่อให้พื้นตรงกับตำแหน่งที่เดินได้
- ขั้นถัดไปสำหรับการใช้งานจริงคือวัดเวลาและอัตราทำสำเร็จของผู้ใช้ใหม่ในการสร้างเกาะ ทำที่ราบ และคืนงานหลังเลือกผิดพื้นที่ รวมถึงทดลองบนเครื่อง Windows ที่ใช้กราฟิกในตัว

## ขั้นตอนประมวลผล

งานแปลงภาพและผสมภูมิประเทศใช้ Rust ร่วมกันผ่าน Tokio และ Rayon บนพีซี และ WASM บนเว็บ มี TypeScript สำรอง แปรงแบบโต้ตอบใช้ WASM ในกระบวนการเดียวกัน
การเปลี่ยนพื้นที่ตอนยืนยันคงไว้ใน TypeScript เพราะเป็นการทำงานครั้งเดียวสูงสุด 4,096 ช่อง การหมุนรวมถอดและบีบอัดข้อมูลใช้เวลาเฉลี่ย 0.338 มิลลิวินาที รายละเอียดการวัดอยู่ใน [รายงาน kernel](KERNEL_AUDIT.md#terrain-editor-26130)
ลายพื้นผิวทำใน GPU ผ่านวัสดุที่ใช้ร่วมกันใน Studio และ Player ตัวเลขต่อไปนี้วัดเฉพาะการคำนวณ ไม่รวมเวลาอ่านไฟล์ สื่อสารระหว่างโปรเซส วาดฉาก หรือรอเครือข่าย

| งานขนาด 64 × 64 | WASM เฉลี่ย (ms) | TypeScript เฉลี่ย (ms) |
| --- | ---: | ---: |
| แปลงภาพความสูงและสี | 0.067 | 0.128 |
| ผสมสองภูมิประเทศ | 0.028 | 0.082 |
| เกลี่ยด้วยกล่องรัศมี 32 รวมเข้ารหัส | 0.201 | 0.257 |

## ผลตรวจและการติดตั้ง

ไฟล์แจกสำหรับการตรวจในเครื่องอยู่ใน `artifacts/studio-26.1.30/` และอยู่นอก Git ตามการตั้งค่าโครงการ เก็บรายงานต้นฉบับฉบับนี้ใน Git พร้อมโค้ด

- เปิด `Mochi-Studio-26.1.30-Windows-x64-setup.exe` บน Windows x64 เป็นไฟล์ NSIS ที่สร้างจาก Linux ยังไม่ได้เซ็นด้วยใบรับรองหรือทดสอบติดตั้งบนเครื่อง Windows จริง
- เปิด `Mochi-Studio-26.1.30-Linux-amd64.deb` ด้วยโปรแกรมจัดการแพ็กเกจของระบบที่รองรับ Debian amd64 โปรแกรมใช้ WebKitGTK 4.1 และ GTK 3 ตรวจรุ่นแล้วแตกไฟล์เปิดหน้าต่างผ่าน Xvfb ในโปรไฟล์ทดสอบแยก โดยไม่ติดตั้งทับแอปในเครื่อง
- เทียบค่า SHA-256 ของตัวติดตั้งกับ `SHA256SUMS.txt` ก่อนแจกภายในทีม อ่านคู่มือพร้อมภาพได้ใน `Mochi-Studio-26.1.30-Terrain-TH.pdf` หรือดูภาพขนาดจริงจากไฟล์ `dark-*.png` และ `light-*.png`
- ยังไม่ได้ส่งรุ่นนี้ไปที่เว็บสาธารณะหรือเซิร์ฟเวอร์อัปเดต การทดลองบันทึกและเผยแพร่ใช้ API จำลองกับไฟล์จริงของแอป ตัวทดสอบส่งไฟล์ WASM ของ Wasmoon จากแพ็กเกจในเครื่องแทน CDN จึงยังไม่ยืนยันว่า Lua ใช้งานออฟไลน์ได้บนเครื่องใหม่

| รายการ | หลักฐาน |
| --- | --- |
| `npm run typecheck`, `npm run lint:lines`, `npm run verify:standards` | ผ่านทั้งสองเวิร์กสเปซ ตรวจจำนวนบรรทัด รายการลิขสิทธิ์ การแยกแอป และที่อยู่สินทรัพย์ |
| `npx vitest run` | ในสำเนาเฉพาะไฟล์ที่เตรียมเข้า Git แอปผ่าน 2,702 ข้อใน 326 ไฟล์ Cloud ผ่าน 838 ข้อใน 104 ไฟล์ รวมข้อความห้าภาษา ธีม เวอร์ชัน การแก้ไขภูมิประเทศ การชน และ Lua |
| `npm run build:wasm` | 113,478 ไบต์ ตรวจครบ 48 exports |
| `cargo test -p mochi-kernel --features parallel` และ `cargo test --manifest-path mochi-native/src-tauri/Cargo.toml --lib` | ผ่าน 12 และ 14 ข้อตามลำดับ |
| `npm run verify:rust-licenses` | ผ่านการตรวจ GPL, LGPL และ AGPL ยังมีคำเตือน MPL-2.0 เดิมห้ารายการ ไม่มีการเพิ่มแพ็กเกจ |
| `npm run build:player` และ `npm run build:studio` | ผ่านทั้งสองแอป มีคำเตือนเรื่องขนาดไฟล์ JavaScript หลังบีบอัดโค้ด |
| `node scripts/e2e_studio_desktop.mjs --preview --shots` และรอบที่เพิ่ม `--light` | ทดสอบแถบเครื่องมือ ซิงก์วัสดุ ลากกรอบ เติม คัดลอก วาง วาด ผสม นำเข้าภาพ ล้าง ย้อนกลับ บันทึกและเล่น |
| `node scripts/e2e_studio_prod_browser.mjs --preview` | ผ่าน 5 จาก 5 เส้นทางใน Chrome เริ่มจาก Explorer, Properties, Toolbox และฉาก 3D ผ่านการเปิดร่างซ้ำ สคริปต์ Lua และ Playtest ถึง Player ตรวจข้อมูลเกาะ 40 × 40 ในแพ็กเกจ 1.0.2 เทียบกับร่าง ไม่พบข้อผิดพลาดหน้าเว็บหรือคอนโซล |

พื้นที่วาดฉากที่วัดได้จากเบราว์เซอร์ทั้งสองธีม

| พื้นที่หน้าต่าง (px) | แผงที่เปิด | ฉาก 3D (px) |
| --- | --- | --- |
| 1024 × 680 | ภูมิประเทศ | 478 × 487 |
| 1366 × 768 | โมเดล | 793 × 575 |
| 1920 × 947 | วัสดุ | 1149 × 754 |

### สภาพแวดล้อมที่มีผลต่อการตรวจ

ในโฟลเดอร์ทำงานที่มีไฟล์อื่นระหว่างพัฒนา แอปผ่าน 2,800 ข้อ ส่วน Cloud ผ่าน 837 ข้อและติด 5 ข้อ เพราะระบบไฟล์คืน `Stale file handle` หมายเลข 116 เมื่ออ่าน `.git-ntfs-corrupt-bak/objects/00` ซึ่งตรวจซ้ำได้ด้วย `ls -ld` โดยตรง
ตำแหน่งที่อ่านไดเรกทอรีคือ `mochi-cloud/tests/challenge_leak_cors.test.ts` บรรทัด 50 (242 บรรทัด แก้ไขล่าสุด 20 ธ.ค. 2026 เวลา 18.27.32 น. UTC+7) และ `mochi-cloud/tests/challenge_srp_emoji.test.ts` บรรทัด 37 (95 บรรทัด แก้ไขล่าสุด 22 ธ.ค. 2026 เวลา 08.59.46 น. UTC+7)
การตรวจซ้ำใช้ `git checkout-index` แยกชุดไฟล์ส่งมอบและรันชุดทดสอบเดิม ไม่ได้แก้โฟลเดอร์สำรองหรือข้อกำหนดของการตรวจ
การสร้าง Windows แสดงคำเตือน import ที่ไม่ได้ใช้ใน `mochi-native/src-tauri/src/platform.rs` บรรทัด 4 (89 บรรทัด แก้ไขล่าสุด 19 พ.ย. 2026 เวลา 21.34.23 น. UTC+7) ไฟล์นี้อยู่นอกการแก้ไขครั้งนี้

## รายชื่อไฟล์ที่เปลี่ยนใน Git

- `crates/mochi-kernel/src/native_api/mod.rs`
- `crates/mochi-kernel/src/terrain/biome_mix.rs`
- `crates/mochi-kernel/src/terrain/mod.rs`
- `crates/mochi-kernel/src/terrain/raster.rs`
- `crates/mochi-kernel/src/terrain/sculpt.rs`
- `docs/KERNEL_AUDIT.md`
- `docs/STUDIO_TERRAIN_26_1_30.md`
- `mochi-native/src-tauri/src/compute.rs`
- `mochi-native/src-tauri/src/lib.rs`
- `mochi-native/src-tauri/tauri.studio.conf.json`
- `mochi-physics-wasm/src/core_ffi.rs`
- `mochi/apps/studio/main.tsx`
- `mochi/package.json`
- `mochi/public/wasm/mochi_physics_wasm.wasm`
- `mochi/src/components/studio/StudioTerrainPresetsSection.tsx`
- `mochi/src/components/studio/StudioTerrainTools.tsx`
- `mochi/src/components/studio/StudioViewportOverlay.tsx`
- `mochi/src/components/studio/shell/StudioActivityRail.tsx`
- `mochi/src/components/studio/shell/StudioPropertiesPanel.tsx`
- `mochi/src/components/studio/shell/StudioShell.tsx`
- `mochi/src/components/studio/shell/StudioToolboxPanel.tsx`
- `mochi/src/components/studio/shell/ribbonCatalog.tsx`
- `mochi/src/components/studio/shell/ribbonGroups.tsx`
- `mochi/src/components/studio/templates/studioTemplates.ts`
- `mochi/src/components/studio/terrain/TerrainArtwork.tsx`
- `mochi/src/components/studio/terrain/TerrainBrushTools.tsx`
- `mochi/src/components/studio/terrain/TerrainFields.tsx`
- `mochi/src/components/studio/terrain/TerrainHud.tsx`
- `mochi/src/components/studio/terrain/TerrainPreview.tsx`
- `mochi/src/components/studio/terrain/TerrainRegionTools.tsx`
- `mochi/src/components/studio/useStudioDocument.ts`
- `mochi/src/components/studio/useTerrainTransaction.ts`
- `mochi/src/config/version.ts`
- `mochi/src/engine/physics/wasmExports.ts`
- `mochi/src/engine/studio/advancedTypes.ts`
- `mochi/src/engine/studio/studioInteraction.ts`
- `mochi/src/engine/studio/studioScene.ts`
- `mochi/src/engine/studio/studioScenePointer.ts`
- `mochi/src/engine/studio/terrainBiomesAndWater.ts`
- `mochi/src/engine/studio/terrainBlend.ts`
- `mochi/src/engine/studio/terrainBrushOptions.ts`
- `mochi/src/engine/studio/terrainCursor.ts`
- `mochi/src/engine/studio/terrainEdit.ts`
- `mochi/src/engine/studio/terrainImage.ts`
- `mochi/src/engine/studio/terrainMesh.ts`
- `mochi/src/engine/studio/terrainPointer.ts`
- `mochi/src/engine/studio/terrainRegions.ts`
- `mochi/src/engine/studio/terrainSelection.ts`
- `mochi/src/engine/studio/terrainSurface.ts`
- `mochi/src/engine/studio/terrainWasmOps.ts`
- `mochi/src/engine/studio/terrainWaterAndPhysics.ts`
- `mochi/src/i18n/locales/enStudio.ts`
- `mochi/src/i18n/locales/idStudio.ts`
- `mochi/src/i18n/locales/jaStudio.ts`
- `mochi/src/i18n/locales/thStudio.ts`
- `mochi/src/i18n/locales/zhStudio.ts`
- `mochi/src/i18n/studioTypes.ts`
- `mochi/src/pages/StudioPage.tsx`
- `mochi/src/pages/studio/studioPageActions.ts`
- `mochi/src/pages/studio/useStudioPanels.ts`
- `mochi/src/pages/studio/useStudioTerrainBrush.ts`
- `mochi/src/styles/studio-authoring.css`
- `mochi/src/styles/studio-terrain.css`
- `mochi/src/styles/studio-theme.css`
- `mochi/tests/app_version_separation.test.ts`
- `mochi/tests/studio_terrain_editor.test.ts`
- `package-lock.json`
- `package.json`
- `scripts/build-physics-wasm.mjs`
- `scripts/e2e_studio_desktop.mjs`
- `scripts/e2e_studio_prod_scenarios_r4_r5.mjs`
