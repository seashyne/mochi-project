# Terrain อยู่ตรงไหน

Studio และ Player อ่านภูมิประเทศจากโค้ดชุดนี้ ถ้าเป็นเรื่องปุ่ม เมาส์ หรือกรอบเลือกพื้นที่ ให้เริ่มที่ฝั่ง Studio

| สิ่งที่ต้องการแก้ | ไฟล์แรกที่ควรเปิด |
| --- | --- |
| เพิ่มปุ่มหรือปรับตัวเลือกแปรง | [StudioTerrainTools](../../components/studio/StudioTerrainTools.tsx) และ [TerrainBrushTools](../../components/studio/terrain/TerrainBrushTools.tsx) |
| เมาส์ชี้พื้นผิดตำแหน่ง | [pointer](../studio/terrain/pointer.ts) รับเหตุการณ์ แล้ว [hit](../studio/terrain/hit.ts) แปลงจุดชนเป็นช่อง |
| กรอบเลือกหรือมือจับผิดตำแหน่ง | [selection](../studio/terrain/selection.ts) และ [handles](../studio/terrain/handles.ts) |
| ย้อนการลากแปรงในครั้งเดียว | [useTerrainTransaction](../../components/studio/useTerrainTransaction.ts) |
| เปลี่ยนชนิดดินหรือขนาดสูงสุด | [types](types.ts) และ [ตัวอ่านข้อมูล](data/codec.ts) ตรวจข้อจำกัดของ Rust และไฟล์เก่าด้วย |
| เปลี่ยนคำสั่งในสคริปต์เกม | [luaTerrainApi](../runtime/luaTerrainApi.ts) |

## ตามรอยหนึ่งครั้งที่ลากแปรง

1. [หน้าตั้งค่า](../../pages/studio/useStudioTerrainBrush.ts) กำหนดเครื่องมือและชั้นที่จะเขียน
2. [Studio](../studio/terrain/pointer.ts) รับเมาส์และส่งจุดให้ [studioInteraction](../studio/studioInteraction.ts)
3. [sculpt](brushes/sculpt.ts) ใช้ [codec](data/codec.ts) แปลงข้อความที่บันทึกไว้เป็นตาราง ตัวเลือกแปรงกำหนดว่าจะคำนวณที่ [volume](brushes/volume.ts), [WASM](compute/brushAndNoise.ts) หรือ TypeScript
4. `encodeEditedTerrain` แปลงตารางกลับเป็นข้อมูลฉาก จากนั้นทั้ง [ตัวสร้างภาพ](meshing/geometry.ts) และ [ตัวสร้างพื้นชน](collision/bodies.ts) อ่านข้อมูลชุดเดียวกัน
5. เมื่อเปิดเล่น [sceneLoader](../scene/sceneLoader.ts) อ่านฉากที่บันทึกไว้ ทดสอบด้วย [Lantern Cove](../../../../examples/Lantern-Cove.mochi)

## หาไฟล์เดิมหลังย้าย

ไฟล์เดิมอยู่ใน `engine/studio` ตารางนี้ตัดคำขึ้นต้น `terrain` และนามสกุล `.ts` ออก เช่น `terrainEdit.ts` ให้ดูแถว Edit

| ชื่อเดิม | หน้าที่และตำแหน่งใหม่ |
| --- | --- |
| Codec, VolumeData | [ข้อมูลฉากและการบีบอัด](data/codec.ts) · [ช่องว่างในแนวดิ่งและระดับน้ำ](data/columns.ts) |
| Edit, BrushOptions | [ปั้นดิน](brushes/sculpt.ts) · [ตัวเลือก](brushes/options.ts) |
| Layers | [แปรงสามมิติ](brushes/volume.ts) · [ระดับน้ำ](water/levels.ts) · [เติมช่วงความสูง](regions/heightBand.ts) · [สร้างทางลอด](generation/tunnels.ts) |
| BiomesAndWater, Blend, Image | [รูปแบบแผนที่](generation/biomes.ts) · [ผสมพื้นที่](generation/blend.ts) · [ภาพความสูง](generation/heightmap.ts) |
| Regions, Fill, Transform | [ขอบเขต](regions/bounds.ts) · [คัดลอกและวาง](regions/operations.ts) · [เติมวัสดุ](regions/fill.ts) · [ย้าย หมุน ย่อขยาย](regions/transform.ts) |
| WaterAndPhysics | [ภาพน้ำ](water/surface.ts) · [ระดับยืนและเพดาน](collision/sample.ts) · [จุดที่เมาส์ชี้](../studio/terrain/hit.ts) |
| Bodies, Collider | [สร้างวัตถุฟิสิกส์](collision/bodies.ts) · [ตรวจพื้นผิว](collision/surface.ts) |
| CaveMesh | [รูในชั้นดิน](data/caves.ts) · [ภาพเพดาน](meshing/caveRoof.ts) · [การชนเพดาน](collision/caveRoof.ts) · [เจาะทางลอด](brushes/tunnel.ts) |
| Mesh, Volume | [ผิวดิน](meshing/geometry.ts) · [พื้นผิวสามมิติ](meshing/volume.ts) |
| Surface, Texture | [แสงและสี](materials/shader.ts) · [ภาพวัสดุ](materials/textures.ts) |
| Streaming, StreamingTypes, StreamingNoise | [โหลดเป็นส่วน ๆ](streaming/chunks.ts) · [ตั้งค่า](streaming/config.ts) · [สุ่มความสูง](streaming/noise.ts) |
| Wasm, WasmOps | [เชื่อมตัวสร้างพื้นผิว](compute/mesh.ts) · [แปรงและการสุ่ม](compute/brushAndNoise.ts) |
| Cursor, Handles, Pointer, Selection, Target | [เครื่องมือเฉพาะ Studio](../studio/terrain/) |

## ข้อตกลงที่ช่วยให้แก้ต่อได้

- ข้อมูลที่เก็บในฉากใช้ `TerrainData` ขณะคำนวณใช้ `TerrainGrid` ลำดับสมาชิกใน `TERRAIN_MATERIALS` มีผลต่อไฟล์ที่เคยบันทึก
- แต่ละคอลัมน์ใช้บิต 32 ตำแหน่งสำหรับช่องว่าง กริดหนึ่งชั้นรองรับ 64 × 64 × 32 ช่อง ระดับน้ำเฉพาะจุดเก็บละเอียดหนึ่งในสิบช่อง ค่า 0 สืบทอดระดับทั้งชั้น ค่า 1 หมายถึงแห้ง
- วงจรเดิม `Edit → Layers → Regions → Edit` หายไปเมื่อแยกการบันทึกผลไปอยู่ใน `data/codec` และแยกการจำกัดขอบเขตไปอยู่ใน `regions/bounds`
- ใช้ `import type` เมื่ออ้างชนิดข้อมูลจาก Studio เท่านั้น เก็บการตอบสนองต่อจอและเมาส์ใน `engine/studio/terrain`
- รัน `npm test --workspace=mochi -- terrain lantern_cove` ที่รากโครงการเพื่อตรวจการแก้ฉาก ตัวอย่าง และ[ข้อห้ามเรื่องการอ้างกันวน](../../../tests/terrain_architecture.test.ts)

[กลับไปยังคู่มือหลัก](../../../../docs/START_HERE.html)
