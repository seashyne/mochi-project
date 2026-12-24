# คู่มือ TONNAM Native Player 0.3.8

แอปนี้ใช้ Rust วาดหน้าจอด้วย egui และ wgpu ทั้งบน PC และ Android
ภาพนักสำรวจกับฉากหลังมาจากไฟล์เดียวกับเว็บ แอปทำงานได้โดยไม่ต้องเปิด WebView

## เปิดและสร้างแอปจากโฟลเดอร์หลัก

| ต้องการทำอะไร | คำสั่ง |
| --- | --- |
| เปิด Player บน PC โดยไม่ต้องเปิด Vite | `npm run native:dev:player` |
| สร้างไฟล์ Windows หรือ Linux บนระบบนั้น | `npm run native:build:player` |
| สร้างแพ็กเกจ Debian บน Linux | `npm run native:build:player -- --bundles deb` |
| สร้าง APK บน Linux | `npm run native:build:android` |
| ติดตั้งรุ่นดีบักลงอุปกรณ์ที่เชื่อมผ่าน adb | `npm run native:dev:android` |

ไฟล์รุ่น Release อยู่ใน `mochi-player-native/target/release` หากไม่ได้กำหนด `CARGO_TARGET_DIR`
รุ่น Android ต้องใช้ Vulkan และ Android 8 ขึ้นไป ชื่อแพ็กเกจคือ `com.mochi.player.preview`
จึงติดตั้งคู่กับ Player เดิมได้ APK สำหรับทดสอบในเครื่องใช้กุญแจนักพัฒนา
ดูวิธีสร้างด้วย Cargo และ Android SDK โดยไม่ใช้ Node ได้ใน [คู่มือบิลด์](README.md#build-the-standalone-player)

## ลองใช้โดยไม่ต้องสมัครสมาชิก

เมื่อเปิดแอปจะเจอหน้าเข้าสู่ระบบเต็มหน้าต่าง เลือก **ข้ามไปดูเกม** มุมขวาบนเพื่อเข้าหน้าหลักได้ทันที
ถ้าเปิดหน้าเข้าสู่ระบบจากในแอป กด **ย้อนกลับ** หรือ Esc เพื่อกลับไปยังเกมหรือโปรไฟล์ที่ดูอยู่
ปุ่มภาษาและโหมดสว่างหรือมืดยังใช้งานได้บนหน้านี้
เมื่อแป้นพิมพ์กินพื้นที่จอแนวนอน ฟอร์มจะเรียงเป็นแถวเดียว พับแป้นพิมพ์เพื่อกลับไปเลือกวิธีเข้าสู่ระบบ

1. เปิด **สำรวจ** แล้วแตะชื่อหรือปกเกมเพื่อดูรายละเอียด
2. แตะชื่อผู้สร้างเพื่อดูโปรไฟล์ ตัวละคร และเกมที่เผยแพร่ กด **กลับ** เพื่อกลับไปเกมเดิม
3. เปิด **ค้นหาผู้เล่น** แล้วพิมพ์ชื่อผู้ใช้หรือเลขประจำตัว ใส่ @ หรือ # นำหน้าได้
4. เลือก **เปิดตัวอย่างเกม** เพื่อเดินดูฉากที่รองรับบนเครื่อง ตรวจรุ่นที่โหลดได้ข้างชื่อเกม
5. เลือก **ตั้งค่า** เพื่อเปลี่ยนภาษา โหมดมืดหรือสว่าง และเปิด **ลดการเคลื่อนไหว** ได้ตามต้องการ

PC มีเมนูด้านซ้ายและปุ่มตั้งค่าด้านล่าง บน Android หรือหน้าต่างแคบให้ใช้แถบล่าง
ซึ่งมีหน้าหลัก สำรวจ เพื่อน ข้อความ และเพิ่มเติม เมนูตัวละคร ค้นหาผู้เล่น และตั้งค่าอยู่ใน **เพิ่มเติม**
เมื่อเลือกเข้าสู่ระบบจากหน้าที่ต้องใช้บัญชี แอปจะพากลับมาที่หน้านั้นหลังเข้าสู่ระบบสำเร็จ

**ข้อมูลจริง** แอปอ่านเกมและจำนวนผู้เล่นจากเซิร์ฟเวอร์ ถ้าไม่ได้รับยอดรวม แอปจะเว้นตัวเลขไว้
การส่งข้อความ การเปลี่ยนบัญชี และการซื้อในแอปมีผลกับบัญชีจริง ออกจากระบบเมื่อใช้เครื่องร่วมกัน

**ขอบเขตตัวอย่างเกม** ตัวละครเดินและกระโดดในฉากได้ รันสคริปต์ Luau สำหรับการสัมผัส ขยับวัตถุ คะแนน และข้อความในเกมได้ในเซสชันบนเครื่อง
ฉากใช้ค่าฟ้า เมฆ หมอก ดวงอาทิตย์ และเงาจากข้อมูลที่เผยแพร่ ตัวนักสำรวจใช้รูปทรงและข้อต่อชุดเดียวกับเว็บ
รองรับรูปทรงพื้นฐาน งานตัดรวม CSG และโมเดล GLB แบบนิ่งที่โหลดได้จากแหล่งสาธารณะของ TONNAM
ถ้าโหลดภาพท้องฟ้าเฉพาะเกมไม่ได้ ระบบจะแจ้งบนจอและใช้สีบรรยากาศของฉากแทน
รองรับ Terrain ที่บันทึกเป็นกริด รวมทั้งสีวัสดุ ถ้ำ และน้ำ ตัวละครเดินบนพื้นใต้ผิวน้ำได้ แต่ยังว่ายน้ำไม่ได้
เกมที่ล็อกกล้องบุคคลที่หนึ่งใช้ระยะตาม Studio และปิด Shift Lock
ระบบชนยังใช้กรอบสี่เหลี่ยม วัสดุ เงาสะท้อน เอฟเฟกต์ และพื้นผิวบางชนิดยังต่างจาก Studio ดูรายละเอียดใน [README](README.md)

## เริ่มอ่านโค้ดจากสิ่งที่เห็นบนหน้าจอ

เริ่มจาก [app.rs](src/app.rs) ซึ่งจัดการการสลับระหว่างรายการเกม การโหลด และการเล่น
จากนั้นเปิด [portal.rs](src/app/portal.rs) เพื่อดูการเลือกหน้าและการจัดพื้นที่ตามขนาดหน้าจอ

| ต้องการแก้อะไร | เปิดไฟล์นี้ก่อน |
| --- | --- |
| รายชื่อ 18 หน้า สิทธิ์ผู้ใช้ และลำดับเมนู | [page.rs](src/app/portal/page.rs) ดู `Page`, `NAV`, `COMPACT_NAV` และ `groups` |
| แถบบน เมนูด้านข้าง และแถบล่าง | [shell.rs](src/app/portal/shell.rs) และ [navigation.rs](src/app/portal/navigation.rs) |
| โลโก้และภาพนักสำรวจ | [brand.rs](src/app/portal/brand.rs) และ [art.rs](src/app/portal/art.rs) |
| สี ฟอนต์ และการเคลื่อนไหว | [theme.rs](src/app/portal/theme.rs), [typography.rs](src/app/portal/typography.rs) และ [motion.rs](src/app/portal/motion.rs) |
| การตั้งค่าหน้าแอปและการบันทึก | [settings.rs](src/app/portal/settings.rs) และ [preferences.rs](src/app/preferences.rs) |
| หน้าหลักและเพื่อน | [home.rs](src/app/portal/home.rs) และ [home_friends.rs](src/app/portal/home_friends.rs) |
| การ์ดเกม รายละเอียด และยอดผู้เล่น | [cards.rs](src/app/portal/cards.rs), [worlds.rs](src/app/portal/worlds.rs) และ [world_info.rs](src/app/portal/member/world_info.rs) |
| หน้าเข้าสู่ระบบเต็มหน้าต่าง ปุ่มข้าม และการปรับตามคีย์บอร์ด | [auth.rs](src/app/portal/auth.rs) และ [app.rs](src/app.rs) |
| การรับข้อความบน Android | [PlayerActivity.java](android/PlayerActivity.java) ป้องกันคีย์บอร์ดแบบเต็มหน้าจอบังปุ่มในแนวนอน |
| ฟอร์มเข้าสู่ระบบและช่องกรอก | [login.rs](src/app/portal/member/login.rs) และ [login_fields.rs](src/app/portal/member/login_fields.rs) |
| เปลี่ยนชื่อ รหัสผ่าน และจัดการอุปกรณ์ | [account_ui.rs](src/app/portal/member/account_ui.rs) |
| โปรไฟล์และการค้นหาผู้เล่น | [profile_ui.rs](src/app/portal/member/profile_ui.rs) |
| เพื่อน ข้อความ และตัวเลขแจ้งเตือน | [friends_ui.rs](src/app/portal/member/friends_ui.rs), [messages_ui.rs](src/app/portal/member/messages_ui.rs) และ [social.rs](src/app/portal/member/social.rs) |
| ท้องฟ้า แสง และเงา | [environment.rs](src/environment.rs), [scene.wgsl](src/scene.wgsl) และ [shadow.rs](src/render/shadow.rs) |
| รูปทรงใน Studio และไฟล์ GLB | [parts.rs](src/render/parts.rs), [model.rs](src/render/model.rs) และ [stage.rs](src/render/stage.rs) |
| แต่งตัวและวาดตัวละคร | [avatar_ui.rs](src/app/portal/member/avatar_ui.rs) และ [avatar.rs](src/render/avatar.rs) |
| ร้านค้า คลังไอเทม และแลกเปลี่ยน | [collection_ui.rs](src/app/portal/member/collection_ui.rs) และ [trade_ui.rs](src/app/portal/member/trade_ui.rs) |
| เติมเงินและ Plus | [payments_ui.rs](src/app/portal/member/payments_ui.rs) |
| ชุมชนและข่าวสาร | [community_ui.rs](src/app/portal/member/community_ui.rs) |

### ตัวอย่างแรก จากปุ่มส่งคำขอไปถึงรายชื่อเพื่อน

[member.rs](src/app/portal/member.rs) รวมสถานะของแต่ละฟีเจอร์ไว้ด้วยกัน
[pages.rs](src/app/portal/member/pages.rs) ตรวจการเข้าสู่ระบบแล้วเลือกหน้าที่จะวาด

1. ปุ่มใน `friends_ui.rs` หรือ `profile_ui.rs` เรียก `submit_friend_action` ใน `member/social.rs`
2. [api/social.rs](src/api/social.rs) ส่งคำขอไปที่เซิร์ฟเวอร์ อีกฝ่ายต้องตอบรับก่อนจึงจะเป็นเพื่อนกัน
3. [actions.rs](src/app/portal/member/actions.rs) รับผลผ่าน `finish_action` แล้วเรียก `reload_friends` เมื่อสำเร็จ
4. [resource.rs](src/app/portal/member/resource.rs) เก็บผลล่าสุด โดยทิ้งผลจากคำขอที่ถูกแทนที่ไปแล้ว
5. เมนูอ่านจำนวนคำขอเข้าจากรายชื่อชุดเดียวกัน ระหว่างเปิดหน้าเมนู แอปตรวจเพื่อนและข้อความทุก 40 วินาที

### ตัวอย่างที่สอง จากชื่อเกมไปถึงฉาก

- `portal_detail` ใน `worlds.rs` เปิดข้อมูลเกม เมื่อกดชื่อผู้สร้าง `open_profile` จะจำหน้ากับเกมเดิม และ `close_profile` จะเรียกคืน
- `Counts` ใน `world_info.rs` ขอข้อมูลเกมที่มองเห็นจาก [api/games.rs](src/api/games.rs) แล้วตรวจใหม่ทุก 45 วินาที ค่า 0 แสดงเมื่อเซิร์ฟเวอร์ตอบ 0 เท่านั้น
- เมื่อกดเปิดตัวอย่าง `App::select` เรียก [catalog.rs](src/catalog.rs) เพื่อตรวจเกมกับเวอร์ชันที่เผยแพร่ แล้วให้ [world.rs](src/world.rs) อ่านฉาก
- [game.rs](src/app/game.rs) ดูแลหน้าจอในเกม [play.rs](src/play.rs) ดูแลการเดินและกล้อง [touch.rs](src/touch.rs) รับสัมผัส และ [render.rs](src/render.rs) วาดภาพ

## เมื่อต้องแก้ข้อความหรือการเคลื่อนไหว

ข้อความอยู่ใน [language](src/app/language) แยกตามบัญชี เกม สมาชิก เมนู ร้านค้า และสังคม
เพิ่มข้อความใน `translations!` ตามลำดับไทย อังกฤษ ญี่ปุ่น จีน และอินโดนีเซีย
[language.rs](src/app/language.rs) ตรวจว่ามีครบห้าภาษาตอนคอมไพล์ ชื่อผู้ใช้กับเนื้อหาของผู้สร้างใช้ค่าจาก API โดยตรง

การเปลี่ยนหน้าใช้เวลา 220 มิลลิวินาที แท็บเข้าสู่ระบบ 150 มิลลิวินาที
เมื่อเปิดลดการเคลื่อนไหว เมนูจะแสดงสถานะปลายทางทันทีโดยไม่เปลี่ยนความไวกล้องในเกม

ข้อมูลภูมิประเทศถูกถอดใน [world/terrain.rs](src/world/terrain.rs) แล้วส่งให้ [render/terrain.rs](src/render/terrain.rs)
สร้างพื้นด้วย `mochi-kernel` และส่งค่าคลื่นให้ [scene.wgsl](src/scene.wgsl)

สคริปต์ที่เกินขอบเขต API จะแสดงข้อความในหน้าตั้งค่าเกม คะแนนอยู่ในฉากที่เปิด
ปุ่ม **ห้องออนไลน์** ในฉากเปิดรายชื่อผู้เล่นและแชตในห้องสาธารณะของ TONNAM
เมื่อเข้าออนไลน์ไม่ได้ จะเห็นปุ่ม **เล่นบนเครื่อง** และยังเดินในฉากได้
เสียงใช้ระดับจาก Studio และปรับรวมได้ที่ **ตั้งค่าเกม**
คีย์เฟรมวัตถุ คีย์เฟรมกระดูก และข้อต่อพื้นฐานใช้ข้อมูลที่ผู้สร้างบันทึกไว้
วัตถุฟิสิกส์ส่งตำแหน่งและมุมหมุนรอบแกนตั้งผ่านห้องออนไลน์
เมื่ออัปเดตเซิร์ฟเวอร์ห้อง ผู้เล่นที่เข้าทีหลังจะเห็นชิ้นส่วนที่สคริปต์สร้างไว้และยังอยู่ในฉาก
ใน Studio เลือก **แอนิเมชันโมเดล** ใน Properties ของโมเดล GLB เพื่อบันทึกคลิปที่ต้องการให้เล่นวน
เกมเรียก ModuleScript และ RPC แบบรอผลผ่าน Luau ได้ ห้องส่วนตัว เสียงสนทนา และ API ของ Studio บางส่วนยังต้องเพิ่ม

## ตรวจหลังแก้

รันจากโฟลเดอร์ `mochi-player-native`

```sh
cargo fmt --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked
cargo run --locked
```

สำหรับการทดสอบบัญชี ให้ใช้คำสั่งในหัวข้อ Local integration verification ของ [README](README.md)
ชุดทดสอบนี้ใช้ Worker และฐานข้อมูลในหน่วยความจำแยกจากบัญชีจริง
ตรวจการโหลดทั้ง 18 หน้าที่ความกว้าง 360 และ 1120 จุด แล้วลองหมุนจอและเปิดคีย์บอร์ดบน Android เพิ่มด้วย
