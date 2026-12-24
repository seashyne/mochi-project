'use strict';

// Paths start at the repository root so they can be pasted into VS Code Quick Open.
const ui = 'mochi/src/components/studio/';
const icons = 'mochi/src/design-system/studio/icons/';
const engine = 'mochi/src/engine/';
const terrain = engine + 'terrain/';
const groups = {
  studio: {
    name: 'Studio', label: 'สร้างฉาก', title: 'Studio • หน้าจอสร้างเกม',
    info: 'เริ่มจากหน้าหลัก แล้วเลือกส่วนที่อยากปรับ เช่น แถบเครื่องมือหรือผังหน้าต่าง',
    files: [
      ['หน้าหลักของ Studio', 'mochi/src/apps/studio/StudioApp.tsx', 'เริ่มต้น แอป'],
      ['จัดแผงและขนาดเริ่มต้น', ui + 'layout/layoutDefaults.ts', 'layout ตำแหน่ง หน้าต่าง'],
      ['จัดแผงตามรูปแบบที่เลือก', ui + 'layout/layoutPresets.ts', 'layout preset จอกว้าง'],
      ['ปุ่มบนแถบเครื่องมือ', ui + 'shell/StudioRibbon.tsx', 'toolbar เมนู'],
      ['แผงแก้ไขภูมิประเทศ', ui + 'StudioTerrainTools.tsx', 'ปุ่ม terrain editor'],
      ['แผงรายการวัตถุ', ui + 'shell/StudioExplorerPanel.tsx', 'explorer'],
      ['แผงคุณสมบัติวัตถุ', ui + 'shell/StudioPropertiesPanel.tsx', 'inspector'],
      ['จุดเริ่มต้นและลำดับโหลด CSS', 'mochi/apps/studio/main.tsx'],
      ['คำสั่งและปุ่มลัด', ui + 'shell/commandPaletteCatalog.ts', 'shortcut'],
      ['เชื่อมเครื่องมือกับฉาก 3 มิติ', engine + 'studio/studioScene.ts', 'viewport']
    ]
  },
  cloud: {
    name: 'Cloud', label: 'เก็บและเผยแพร่', title: 'Cloud • บริการออนไลน์',
    info: 'ตรวจค่าของ API และบัญชีที่กำลังใช้ก่อนบันทึกหรือเผยแพร่เกม',
    files: [
      ['รับคำขอเข้าเซิร์ฟเวอร์', 'mochi-cloud/src/index.ts', 'api worker'],
      ['บันทึกและโหลดฉบับร่าง', 'mochi-cloud/src/routes/drafts.ts', 'save เกม'],
      ['ข้อมูลเกมที่เปิดให้เล่น', 'mochi-cloud/src/routes/games.ts', 'เผยแพร่ publish'],
      ['ไฟล์โมเดลและภาพ', 'mochi-cloud/src/routes/assets.ts', 'upload อัปโหลด'],
      ['ทำงานร่วมกันใน Studio', 'mochi-cloud/src/routes/studioTeam.ts', 'team create']
    ]
  },
  player: {
    name: 'Player', label: 'เปิดเล่น', title: 'Player • เกมและหน้าเว็บ',
    info: 'หน้าเว็บค้นหาเกม (Portal) และหน้าจอเล่นบนเว็บเริ่มจากแอปเดียวกัน ตัวเล่นรุ่นทดลองบน PC และ Android แยกอยู่ใน mochi-player-native',
    files: [
      ['เปิดแอปผู้เล่น', 'mochi/src/apps/player/main.tsx', 'เริ่มต้น'],
      ['หน้าหลักและเส้นทางของเว็บ', 'mochi/src/App.tsx', 'portal หน้าแรก'],
      ['รายการเกมให้เลือก', 'mochi/src/components/GameCatalog.tsx', 'portal ค้นหา'],
      ['พื้นที่แสดงเกม', 'mochi/src/components/PlayerViewport.tsx', 'viewport 3d'],
      ['ปุ่มและข้อมูลบนหน้าจอเกม', 'mochi/src/components/player/FloatingPlayerHud.tsx', 'hud'],
      ['หน้าดาวน์โหลด', 'mochi/src/pages/DownloadPage.tsx', 'ตัวติดตั้ง pc'],
      ['ตัวเล่นรุ่นทดลองที่วาดหน้าจอด้วย Rust', 'mochi-player-native/src/main.rs', 'native pc android wgpu'],
      ['คู่มือแอปผู้เล่นแบบ Native', 'mochi-player-native/GUIDE_TH.md', 'rust pc android']
    ]
  },
  engine: {
    name: 'Engine', label: 'ระบบเกมที่ Studio และ Player ใช้ร่วมกัน', title: 'Engine • การทำงานของเกม',
    info: 'ถ้าภาพตอนสร้างกับตอนเล่นต่างกัน ให้เริ่มดูการโหลดฉากก่อนตรวจระบบวาดภาพหรือฟิสิกส์',
    files: [
      ['อ่านวัตถุในฉาก', engine + 'scene/sceneLoader.ts', 'โหลด บันทึก'],
      ['ลำดับการทำงานขณะเล่น', engine + 'runtimeEngine.ts', 'runtime'],
      ['แสงและเอฟเฟกต์ภาพ', engine + 'rendering/PostProcessingPipeline.ts', 'render'],
      ['โลกฟิสิกส์และการชน', engine + 'physics/world.ts', 'physics collision'],
      ['เล่นแอนิเมชัน', engine + 'animation/animationPlayer.ts'],
      ['สคริปต์แก้พื้นดินขณะเล่น', engine + 'runtime/luaTerrainApi.ts', 'lua'],
      ['ส่งสถานะให้ผู้เล่นอื่น', engine + 'multiplayer/replication.ts', 'network เครือข่าย']
    ]
  },
  terrain: {
    name: 'Terrain', label: 'ดิน ถ้ำ และน้ำ', title: 'Terrain Editor',
    info: 'เริ่มที่ปุ่มแปรงถ้าจะเปลี่ยนหน้าจอ ดูวิธีคำนวณถ้าจะเปลี่ยนรูปทรงดิน',
    files: [
      ['ปุ่มแปรงและค่าที่ปรับได้', ui + 'terrain/TerrainBrushTools.tsx', 'ความแรง รัศมี'],
      ['ยก ลด และเกลี่ยพื้นดิน', terrain + 'brushes/sculpt.ts', 'แปรง ปั้น smooth raise'],
      ['ขุดถ้ำและทางลอดด้วยแปรง', terrain + 'brushes/volume.ts', 'เจาะ อุโมงค์ cave'],
      ['ปรับระดับน้ำเฉพาะพื้นที่', terrain + 'water/levels.ts', 'ทะเล บ่อ sea'],
      ['สร้างภูเขา เกาะ และแม่น้ำ', terrain + 'generation/biomes.ts', 'สุ่ม biome'],
      ['หมุน ย้าย และย่อขยายพื้นที่', terrain + 'regions/transform.ts', 'เลือก transform'],
      ['นำเข้าภาพความสูง', terrain + 'generation/heightmap.ts', 'import'],
      ['ลวดลายและวัสดุผิวดิน', terrain + 'materials/textures.ts', 'texture'],
      ['สร้างพื้นผิว 3 มิติ', terrain + 'meshing/geometry.ts', 'mesh'],
      ['ตรวจจุดยืนและเพดานถ้ำ', terrain + 'collision/sample.ts', 'ฟิสิกส์ ตกพื้น ชน'],
      ['แสดงน้ำในฉาก', terrain + 'water/surface.ts', 'ทะเล water'],
      ['โหลดพื้นที่เป็นส่วน ๆ', terrain + 'streaming/chunks.ts', 'แผนที่ใหญ่'],
      ['อ่านและบันทึกข้อมูลพื้นดิน', terrain + 'data/codec.ts', 'save'],
      ['รับการลากเมาส์ในฉาก', engine + 'studio/terrain/pointer.ts', 'คลิก เลือก'],
      ['ทดสอบขุดถ้ำและระดับน้ำ', 'mochi/tests/terrain_volume.test.ts', 'test'],
      ['ตรวจการอ้างไฟล์วนกัน', 'mochi/tests/terrain_architecture.test.ts', 'test โครงสร้าง']
    ]
  },
  design: {
    name: 'Design', label: 'สีและไอคอน', title: 'Design • หน้าตา Studio',
    info: 'เปลี่ยนสีส่วนกลางที่ธีม ปรับเส้นและรูปทรงที่ไฟล์ไอคอน SVG ของแต่ละกลุ่ม',
    files: [
      ['เปลี่ยนสีพื้นและสีข้อความ', 'mochi/src/styles/studio-theme.css', 'ธีม dark light'],
      ['ขนาดตัวอักษร ระยะห่าง และความหนาแน่น', 'mochi/src/styles/studio-tokens.css', 'ฟอนต์ font'],
      ['เปลี่ยนสีไอคอนตามธีม', icons + 'iconTokens.ts', 'svg'],
      ['ไอคอนแปรงและเครื่องมือ', icons + 'StudioToolIcons.tsx', 'svg'],
      ['ไอคอนเมนูและหน้าต่าง', icons + 'StudioChromeIcons.tsx', 'svg'],
      ['ไอคอนวัตถุ 3 มิติ', icons + 'StudioPartIcons.tsx', 'svg'],
      ['ไอคอนคลังโมเดล', icons + 'StudioLibraryIcons.tsx', 'svg'],
      ['ไอคอนรายการวัตถุ', icons + 'StudioExplorerIcons.tsx', 'svg'],
      ['จัดหน้าจอ Terrain', 'mochi/src/styles/studio-terrain.css', 'layout'],
      ['จัดหน้าจอบนพีซี', 'mochi/src/styles/studio-desktop.css', 'layout pc']
    ]
  },
  desktop: {
    name: 'Studio PC', label: 'แอปเดสก์ท็อป', title: 'Studio PC • แอปบนเครื่อง',
    info: 'Studio ใช้หน้าจอเว็บใน Tauri ส่วน Rust ดูแลไฟล์ หน้าต่าง และงานคำนวณบางส่วน',
    files: [
      ['ตั้งค่าหน้าต่างและตัวติดตั้ง', 'mochi-native/src-tauri/tauri.studio.conf.json', 'ติดตั้ง windows linux'],
      ['สร้างตัวติดตั้งและเลือกแพลตฟอร์ม', 'scripts/build-native.mjs', 'แพ็ก deb exe'],
      ['เชื่อม TypeScript กับ Rust', 'mochi/src/native/tauriBridge.ts', 'webview'],
      ['เปิดและบันทึกไฟล์บนเครื่อง', 'mochi-native/src-tauri/src/studio_io.rs', 'save'],
      ['ส่งงานภูมิประเทศให้ Rust', 'mochi-native/src-tauri/src/compute_volume.rs', 'ประสิทธิภาพ'],
      ['ตั้งค่าเครื่องสำหรับพัฒนาแอป', 'docs/NATIVE_RUST_CLIENTS.md', 'ติดตั้ง']
    ]
  },
  kernel: {
    name: 'Rust', label: 'งานคำนวณ', title: 'Rust • คำนวณร่วมกัน',
    info: 'เว็บเรียกผ่าน WebAssembly ส่วนแอปพีซีเรียกผ่าน Tauri ในงานที่รองรับ ควรเทียบผลทั้งสองทางเมื่อแก้สูตร',
    files: [
      ['สร้างผิวดินและผนังถ้ำ', 'crates/mochi-kernel/src/terrain/volume.rs', 'mesh'],
      ['คำนวณช่องใหม่หลังหมุนพื้นที่', 'crates/mochi-kernel/src/terrain/resample.rs'],
      ['ส่งฟังก์ชันให้เว็บเรียก', 'mochi-physics-wasm/src/core_ffi.rs', 'wasm'],
      ['เรียกงานสร้างพื้นผิวจาก TypeScript', terrain + 'compute/mesh.ts', 'wasm'],
      ['วัดเวลาคำนวณ', 'crates/mochi-kernel/examples/terrain_bench.rs', 'benchmark เร็ว ช้า'],
      ['อ่านผลวัดและข้อจำกัด', 'docs/KERNEL_AUDIT.md', 'benchmark']
    ]
  }
};

const stages = [
  ['เปิดแอป', 'ติดตั้งแพ็กเกจด้วย npm ci ที่โฟลเดอร์หลักก่อนใช้งานครั้งแรก เปิดแต่ละบริการคนละเทอร์มินัล และตรวจค่า API ใน .env ก่อนใช้ข้อมูลจริง', [
    ['Studio บนเว็บ', 'npm run dev:studio'], ['Player และ Portal', 'npm run dev:player'],
    ['Cloud บนเครื่อง', 'npm run dev:cloud'], ['Studio บนพีซี หลังเปิดเว็บ Studio แล้ว', 'npm run native:dev:studio']
  ]],
  ['ตรวจงาน', 'ตรวจชนิดข้อมูล ตรวจโครงสร้าง แล้วทดสอบแอปและ Cloud ถ้าแก้ Rust ให้รันการทดสอบของเคอร์เนลด้วย', [
    ['ตรวจ TypeScript', 'npm run typecheck'], ['ตรวจมาตรฐานโปรเจกต์', 'npm run verify:standards'],
    ['ทดสอบเว็บและ Cloud', 'npm test'], ['ทดสอบ Rust', 'cargo test -p mochi-kernel']
  ]],
  ['สร้างเว็บ', 'สร้าง WASM ใหม่เมื่อแก้ Rust จากนั้นสร้างทั้งสองแอปก่อนทดสอบผ่าน Chrome ด้วย API จำลองบนเครื่อง', [
    ['คอมไพล์ Rust สำหรับเว็บ', 'npm run build:wasm'], ['สร้าง Studio', 'npm run build:studio'],
    ['สร้าง Player', 'npm run build:player'], ['ทดสอบจาก Studio ถึง Player', 'node scripts/e2e_studio_prod_browser.mjs --preview'],
    ['ลองเล่นฉากตัวอย่าง', 'node scripts/e2e_studio_cove.mjs']
  ]],
  ['แพ็ก PC', 'เลือกคำสั่งตามระบบปฏิบัติการที่ใช้สร้างแพ็กเกจ ต้องติดตั้ง Rust และเครื่องมือ Tauri ก่อน ทดสอบติดตั้ง เปิด บันทึก และเล่นบนเครื่องเป้าหมายก่อนเผยแพร่แยกต่างหาก', [
    ['Debian หรือ Ubuntu', 'npm run native:build:studio -- --bundles deb'],
    ['Windows', 'npm run native:build:studio -- --bundles nsis']
  ]]
];
