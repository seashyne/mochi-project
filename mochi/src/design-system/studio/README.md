# เปลี่ยนหน้าตา Studio

| งาน | แก้ที่ไหน |
| --- | --- |
| สีพื้น ตัวอักษร และสีที่ใช้บอกสถานะ | [studio-theme.css](../../styles/studio-theme.css) |
| ขนาดฟอนต์ ช่องว่าง และความหนาแน่น | [studio-tokens.css](../../styles/studio-tokens.css) |
| ชุดสีสำเร็จรูป | [studio-presets.css](../../styles/studio-presets.css) |
| เปลี่ยนสีของกลุ่มไอคอน | [iconTokens.ts](icons/iconTokens.ts) เชื่อมชื่อสีกับตัวแปร CSS ของธีม |
| ไอคอน SVG | [เครื่องมือ](icons/StudioToolIcons.tsx) · [ชิ้นส่วน](icons/StudioPartIcons.tsx) · [เมนู](icons/StudioChromeIcons.tsx) · [Explorer](icons/StudioExplorerIcons.tsx) · [คลัง](icons/StudioLibraryIcons.tsx) |
| ภาพตัวอย่างที่อ่านข้อมูลจากคลังโมเดล | [StudioModelPreview.tsx](../../components/studio/StudioModelPreview.tsx) |
| ย้ายแผง เปลี่ยนสัดส่วน | [ผังเริ่มต้น](../../components/studio/layout/layoutDefaults.ts) และ [ผังสำเร็จรูป](../../components/studio/layout/layoutPresets.ts) |
| หน้าจอพีซีและแผงเครื่องมือ | [เดสก์ท็อป](../../styles/studio-desktop.css) · [พื้นที่ทำงาน](../../styles/studio-workspace.css) · [Terrain](../../styles/studio-terrain.css) |

ตัวอย่างเช่น ถ้าต้องการเปลี่ยนสีปุ่มที่เลือก ให้ดู `--studio-accent-rgb` ในไฟล์ธีมก่อน แล้วดูว่าไอคอนใช้ `T.accent` หรือ `currentColor` ตรวจทั้งธีมมืดและสว่าง รวมถึงสถานะปกติ เลือก และปิดใช้งาน

ไฟล์ CSS ยังโหลดตามลำดับใน [จุดเริ่มต้นของ Studio](../../../apps/studio/main.tsx) ส่วน Player โหลดสไตล์ของตัวเอง ตรวจหลังแก้ด้วย `npm run verify:decoupling`

จากโฟลเดอร์หลักให้รันทีละคำสั่งเพื่อทดสอบหน้าจอใน Chrome ด้วย API จำลอง

```sh
npm run build:studio
node scripts/e2e_studio_desktop.mjs --preview
node scripts/e2e_studio_desktop.mjs --preview --light
```

[กลับไปยังคู่มือหลัก](../../../../docs/START_HERE.html)
