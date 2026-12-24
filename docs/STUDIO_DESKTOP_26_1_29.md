# Mochi Studio บน PC รุ่น 26.1.29-creator

รายงานการพัฒนาและทดสอบวันที่ 22 ธันวาคม 2026 | รุ่นทดสอบ | SemVer 0.2.40

## ผลที่ผู้สร้างเกมจะเห็น

เริ่มจากหน้า Flat Terrain ในภาพตัวอย่างทั้งสาม แล้วทดสอบกับตัวแก้ไขจริงในโปรเจกต์ เป้าหมายคือให้ผู้ใช้หาโมเดล วางของ เปลี่ยนพื้นผิว ปั้นฉาก และทดสอบเกมได้จากโต๊ะทำงานเดียว จุดที่เปลี่ยนมากที่สุดอยู่ในคลังโมเดล คลังวัสดุ เครื่องมือภูมิประเทศ และการจัดพื้นที่จอ PC

- แถบด้านข้างใช้ไอคอน SVG รูปทรงสามมิติ ภูเขา และพัดตัวอย่างสี เลือกเครื่องมือแล้วเห็นสถานะ ไอคอนและขนาดใช้โทเคนของ Studio แถบทีมอยู่ด้านบนเพื่อลดการบังแผงด้านขวา
- คลังโมเดลและวัสดุค้นหาหลายคำ กรองหมวด ติดดาว และสลับตารางกับรายการได้ ระบบเก็บดาวและรูปแบบมุมมองแยกตามบัญชีในอุปกรณ์นี้ ภาพ SVG ของโมเดลคำนวณจากรูปทรงโดยประมาณ ไม่โหลดโมเดลภายนอกมารันในตัวอย่าง
- กด + เพื่อวางที่จุดกำเนิด หรือลากไปยังตำแหน่งที่ต้องการในฉาก ใช้ปุ่มตราประทับของชุดโมเดลเพื่อวางซ้ำ กด R หมุนและ Esc จบ การเพิ่มบ้าน 9 ชิ้นพร้อมโหนดแม่ย้อนกลับได้ด้วย Ctrl+Z ครั้งเดียว
- เมื่อเลือกวัตถุ คลังวัสดุแสดงเป้าหมายและซิงก์กับ Texture ใน Properties มีตัวกรองแหล่งที่มาเมื่อมีรายการ CDN และยังเลือกชุด PBR ที่อัปโหลดได้
- เปิดแผงภูมิประเทศ เลือกชั้นที่มองเห็นและแก้ไขได้ เลือกแปรงเพื่อเริ่ม ปรับรัศมีด้วย [ และ ] หรือกรอกตัวเลข ใช้ Esc เพื่อหยุด หากยังไม่มีชั้น ระบบสร้างชั้น 24 × 24 เมื่อเริ่มแปรง การแทนที่ไบโอมและการเปลี่ยนวัสดุทั้งชั้นมีหน้าต่างยืนยัน
- กด F5 เพื่อเริ่ม Playtest และ Shift+F5 เพื่อจบ การแสดงบันทึกใช้ตัวรับเหตุการณ์เดิม จึงไม่ย้อนส่งข้อความเก่าซ้ำทุกครั้งที่ React วาดหน้าใหม่
- ขยายแล้วคืนแผง 3D โดยยังคงแคนวาสเดิม เมนู Part เปิดข้ามขอบริบบอนได้ และเปิดแผงที่ไม่มีในเลย์เอาต์สำเร็จรูปได้โดยไม่รีเซ็ตสัดส่วนทั้งหมด
- เพิ่มข้อความ 102 คีย์ต่อภาษาใน en, th, ja, zh และ id ครอบคลุมแท็บหลัก แถบเครื่องมือด้านข้าง คลัง และภูมิประเทศ คำสั่งเดิมบางส่วน เช่น Properties และเมนู File ยังคงใช้ภาษาอังกฤษ

## ผลวัดเลย์เอาต์

ทดสอบจากพื้นที่เนื้อหาหน้าเว็บใน Chrome ด้วย Flat Terrain และ Balanced Studio เริ่มต้น ขนาดเป็น CSS px ตัวเลขก่อนปรับมาจากการเปิดโปรเจกต์ฐานในเครื่องเดียวกัน การจัดแผงที่ผู้ใช้บันทึกไว้เองอาจให้ขนาดต่างออกไป

| พื้นที่หน้าต่าง | แคนวาสก่อน | แคนวาสหลัง | ผลการใช้งาน |
| --- | --- | --- | --- |
| 1024 × 680 | 588 × 367 | 469 × 365 | ยอมลดความกว้างฉากเพื่อขยาย Toolbox จาก 181 เป็น 242 และเห็นรายการใน Explorer |
| 1366 × 768 | 799 × 441 | 782 × 453 | เห็นการ์ดสองคอลัมน์และปุ่มนำเข้า GLB |
| 1920 × 947 | 1140 × 594 | 1140 × 615 | ได้ความสูงฉากคืน 21 พิกเซล คลังวัสดุแสดงสี่คอลัมน์ |

ที่ 1024 × 680 แถบปรับวัตถุและกล้องเดิมกว้างประมาณ 508 และ 221 พิกเซลและซ้อนกัน หลังปรับเหลือ 250 และ 104 พิกเซลโดยใช้ไอคอนพร้อมคำอธิบายเมื่อชี้ พื้นที่เนื้อหา Output สูงขึ้นจาก 33 เป็น 78 พิกเซล

## เกณฑ์เทียบและงานต่อ

ใช้แนวทางในเอกสาร Creator Hub เรื่อง Toolbox, Terrain Editor, Studio Overview และ Testing Modes เป็นเกณฑ์เทียบขั้นตอนการทำงาน แหล่งอ้างอิงแบบคลิกได้อยู่ในรายงาน PDF การทดสอบรอบนี้ยังไม่ใช่หลักฐานความเทียบเท่าทั้งแพลตฟอร์ม

| งาน | ผลที่ยืนยันได้ | งานก่อนขยายการใช้งาน |
| --- | --- | --- |
| ค้นหาและวางโมเดล | ค้นหา ติดดาว วางซ้ำ ย้อนกลับ | เพิ่มประวัติใช้ล่าสุดและตรวจความแม่นยำของตัวอย่างโมเดลซับซ้อน |
| ปั้นฉาก | เลือกชั้น ปรับแปรง สร้างไบโอม ยืนยันก่อนทับ | ทดสอบพื้นที่ใหญ่และการทำงานบนชั้นที่มีผู้แก้พร้อมกัน |
| จัดพื้นที่ | หน้าจอสามขนาด สองธีม แผงขยายและคืนค่า | ทดสอบจอความละเอียดสูงและการปรับสเกลระบบ 125% และ 150% |
| เล่นและเผยแพร่ | ตรวจ Luau, Save, Publish, Playtest และ Player ผ่าน API จำลอง | ทดสอบหลายผู้เล่นและเครือข่ายจริงในระบบทดสอบก่อนเปิดให้ผู้ใช้ทั่วไป |

## ความพร้อมของตัวติดตั้ง PC

ไฟล์ส่งมอบอยู่ใน `artifacts/studio-26.1.29/` ในเครื่องนี้ ไฟล์ขนาดใหญ่และภาพหน้าจออยู่นอก Git

- Windows x64 ใช้ `Mochi-Studio-26.1.29-Windows-x64-Setup.exe` ขนาด 20.83 MiB สร้างบน Linux ด้วย Tauri, MinGW และ NSIS ตรวจโครงสร้างด้วย 7z และไฟล์ x64 ของแอปกับ WebView2Loader แล้ว ยังไม่มีลายเซ็นและยังไม่ได้ติดตั้งบน Windows จริง
- Ubuntu/Debian amd64 ใช้ `Mochi-Studio-26.1.29-Linux-amd64.deb` ขนาด 21.88 MiB ตรวจรายการแพ็กเกจและผลรวมไฟล์ครบ เปิดไบนารีที่แตกจากแพ็กเกจบนจอ Xvfb ได้ที่ 1280 × 760 ระบบจอจำลองแจ้งเตือน D-Bus และ AT-SPI จึงยังไม่สรุปผลการเข้าถึงผ่านโปรแกรมอ่านหน้าจอ
- ตัวแอปตั้งให้ขยายหน้าต่างเมื่อเริ่ม เปิดคืนขนาด 1280 × 760 และกำหนดขั้นต่ำ 1024 × 680 แถบควบคุมหน้าต่างมีในหน้าเข้าสู่ระบบและหน้าเผยแพร่ด้วย ตรวจพบไฟล์ StudioPage-DXje3yzu.js ของเว็บบิลด์ล่าสุดในไบนารีทั้งสอง
- ตรวจค่า SHA-256 กับ `SHA256SUMS.txt` ในโฟลเดอร์เดียวกันก่อนส่งต่อ ยังไม่ได้อัปโหลดตัวติดตั้งหรือเปลี่ยนระบบใช้งานจริง

## หลักฐานการทดสอบ

| รายการ | ผล |
| --- | --- |
| npm run typecheck | ผ่านทั้ง mochi และ mochi-cloud |
| npm run lint:lines และ npm run verify:standards | ผ่านทั้งบรรทัด ประกาศลิขสิทธิ์ การแยกแอป และโฮสต์ไฟล์ |
| npx vitest run ใน mochi | ผ่าน 2,792 ข้อใน 343 ไฟล์ รวม 6 ข้อที่เพิ่มใหม่ |
| npx vitest run ใน mochi-cloud | ผ่าน 837 ข้อ อีก 5 ข้อติดการอ่านโฟลเดอร์สำรองทั้งก่อนและหลังแก้ |
| Vitest ในสำเนา Git index | ผ่าน 2,694 ข้อใน mochi และ 838 ข้อใน mochi-cloud ไม่มีชุดทดสอบของงานอื่นที่ยังไม่เข้า Git |
| npm run build:player และ npm run build:studio | ผ่าน มีคำเตือนขนาดไฟล์ JavaScript เกิน 500 kB |
| node scripts/e2e_studio_desktop.mjs --preview --shots | ผ่านไทยธีมมืดและอังกฤษธีมสว่างเมื่อเพิ่ม --light ตรวจการวางด้วยตราประทับ การ Undo วัสดุ การยกเลิกและยืนยันไบโอม ข้อมูลในฉบับร่าง และคีย์ลัดทดสอบ |
| node scripts/e2e_studio_prod_browser.mjs --preview | ผ่าน 5/5 ด้วย SwiftShader และ API จำลอง ไม่พบ page error, console error หรือคำขอภายนอกที่หลุดจากตัวจำลอง ก่อนแก้พบ console error 7 ครั้ง |
| Native | npm run native:build:studio -- --bundles deb --skip-web และ Tauri build --target x86_64-pc-windows-gnu --bundles nsis ด้วย tauri.studio.conf.json ผ่าน |

ข้อผิดพลาด Cloud เดิมเกิดที่ `scandir .git-ntfs-corrupt-bak/objects/00` รหัส -116 ใน `mochi-cloud/tests/challenge_leak_cors.test.ts` บรรทัด 50 (242 บรรทัด แก้ล่าสุด 20 ธ.ค. 2026 เวลา 18:27:32) และ `mochi-cloud/tests/challenge_srp_emoji.test.ts` บรรทัด 37 (95 บรรทัด แก้ล่าสุด 22 ธ.ค. 2026 เวลา 08:59:46) ตามเวลาไทย คงโฟลเดอร์สำรองและไฟล์ทดสอบเดิมไว้ครบ

คอมไพเลอร์ Windows เตือนเรื่อง import ที่ไม่ได้ใช้ใน `mochi-native/src-tauri/src/platform.rs` บรรทัด 4 (89 บรรทัด แก้ล่าสุด 19 พ.ย. 2026 เวลา 21:34:23) ไฟล์นี้ไม่ได้เปลี่ยนในงานนี้ ไม่มีการเพิ่ม dependency หรือเปลี่ยน Rust/WASM การกรองคลังและฉายรูปทรงตัวอย่างขนาดเล็กเป็นงาน UI ใน TypeScript ภาระประมวลผลภูมิประเทศและฟิสิกส์ยังใช้ระบบเดิม

## ไฟล์ในคอมมิต

- `docs/STUDIO_DESKTOP_26_1_29.md`
- `mochi-native/src-tauri/tauri.studio.conf.json`
- `mochi/apps/studio/main.tsx`
- `mochi/package.json`
- `mochi/src/apps/studio/StudioApp.tsx`
- `mochi/src/components/studio/StudioLibraryControls.tsx`
- `mochi/src/components/studio/StudioMaterialLibraryPanel.tsx`
- `mochi/src/components/studio/StudioModelsPanel.tsx`
- `mochi/src/components/studio/StudioPlaytestStage.tsx`
- `mochi/src/components/studio/StudioTerrainPresetsSection.tsx`
- `mochi/src/components/studio/StudioTerrainTools.tsx`
- `mochi/src/components/studio/StudioViewportOverlay.tsx`
- `mochi/src/components/studio/icons/StudioLibraryIcons.tsx`
- `mochi/src/components/studio/icons/StudioModelPreview.tsx`
- `mochi/src/components/studio/layout/StudioDockContainer.tsx`
- `mochi/src/components/studio/layout/StudioSplitNode.tsx`
- `mochi/src/components/studio/layout/revealStudioPanel.ts`
- `mochi/src/components/studio/shell/ExplorerSearchBar.tsx`
- `mochi/src/components/studio/shell/StudioActivityRail.tsx`
- `mochi/src/components/studio/shell/StudioEditorShell.tsx`
- `mochi/src/components/studio/shell/StudioExplorerActions.tsx`
- `mochi/src/components/studio/shell/StudioOutputPanel.tsx`
- `mochi/src/components/studio/shell/StudioPartScriptsSection.tsx`
- `mochi/src/components/studio/shell/StudioRibbon.tsx`
- `mochi/src/components/studio/shell/StudioShell.tsx`
- `mochi/src/components/studio/shell/StudioToolboxPanel.tsx`
- `mochi/src/components/studio/shell/ribbonCatalog.tsx`
- `mochi/src/components/studio/shell/ribbonPrimitives.tsx`
- `mochi/src/components/studio/team/StudioTeamControls.tsx`
- `mochi/src/components/studio/useStudioCanvasLifecycle.ts`
- `mochi/src/components/studio/useStudioCopy.ts`
- `mochi/src/components/studio/useStudioDocument.ts`
- `mochi/src/components/studio/useStudioShortcuts.ts`
- `mochi/src/config/version.ts`
- `mochi/src/engine/studio/advancedTypes.ts`
- `mochi/src/engine/studio/studioInteraction.ts`
- `mochi/src/engine/studio/studioScenePointer.ts`
- `mochi/src/engine/studio/terrainTarget.ts`
- `mochi/src/i18n/locales/enStudio.ts`
- `mochi/src/i18n/locales/idStudio.ts`
- `mochi/src/i18n/locales/jaStudio.ts`
- `mochi/src/i18n/locales/thStudio.ts`
- `mochi/src/i18n/locales/zhStudio.ts`
- `mochi/src/i18n/studioTypes.ts`
- `mochi/src/pages/StudioPage.tsx`
- `mochi/src/pages/studio/StudioModals.tsx`
- `mochi/src/pages/studio/studioPageActions.ts`
- `mochi/src/pages/studio/useStudioMapDesigner.ts`
- `mochi/src/pages/studio/useStudioPageOps.ts`
- `mochi/src/pages/studio/useStudioPanels.ts`
- `mochi/src/pages/studio/useStudioTerrainBrush.ts`
- `mochi/src/styles/studio-desktop.css`
- `mochi/src/styles/studio-library.css`
- `mochi/tests/app_version_separation.test.ts`
- `mochi/tests/studio_desktop_creator.test.tsx`
- `package-lock.json`
- `package.json`
- `scripts/e2e_studio_desktop.mjs`
