translations! {
    game_volume: "ระดับเสียงเกม", "Game volume", "ゲーム音量", "游戏音量", "Volume game";
    room: "ห้องออนไลน์", "Online room", "オンラインルーム", "在线房间", "Ruang daring";
    room_connecting: "กำลังเข้าห้อง", "Joining room", "接続中", "正在加入房间", "Bergabung";
    room_offline: "เล่นบนเครื่อง", "Playing locally", "ローカルプレイ", "本地游玩", "Bermain lokal";
    room_players: "ผู้เล่น", "Players", "プレイヤー", "玩家", "Pemain";
    room_chat: "พิมพ์ข้อความ", "Type a message", "メッセージを入力", "输入消息", "Ketik pesan";
    room_send: "ส่ง", "Send", "送信", "发送", "Kirim";
    opening: "กำลังเปิด", "Opening", "読み込み中", "正在打开", "Membuka";
    games: "เกม", "Games", "ゲーム", "游戏", "Game";
    game_settings: "ตั้งค่าเกม", "Game settings", "ゲーム設定", "游戏设置", "Pengaturan game";
    controls: "WASD เดิน   Space กระโดด   ลากเมาส์ขวาหมุนกล้อง   ล้อเมาส์ซูม", "WASD · Move   Space · Jump   Right drag · Look   Wheel · Zoom", "WASD 移動  Space ジャンプ  右ドラッグ 視点  ホイール ズーム", "WASD 移动  空格跳跃  右键拖动视角  滚轮缩放", "WASD jalan   Space lompat   Seret kanan lihat   Roda zum";
    resume: "เล่นต่อ", "Resume", "再開", "继续", "Lanjut";
    respawn: "เกิดใหม่", "Respawn", "リスポーン", "重生", "Muncul lagi";
    jump: "กระโดด", "Jump", "ジャンプ", "跳跃", "Lompat";
    geometry: "ตัวอย่างฉาก", "Geometry preview", "シーンプレビュー", "场景预览", "Pratinjau adegan";
    materials: "วัสดุและแสงตัวอย่าง", "Preview materials and lighting", "仮の材質と照明", "预览材质与光照", "Material dan cahaya pratinjau";
    sky_unavailable: "โหลดท้องฟ้าไม่ได้", "Sky unavailable", "空を読み込めません", "天空加载失败", "Langit tidak tersedia";
    script_messages: "ข้อความจากสคริปต์", "Script messages", "スクリプトメッセージ", "脚本消息", "Pesan skrip";
    skipped: "วัตถุที่ไม่รองรับ", "Unsupported objects", "未対応オブジェクト", "不支持的物体", "Objek tak didukung";
    head: "ศีรษะ", "Head", "頭", "头", "Kepala";
    torso: "ลำตัว", "Torso", "胴体", "躯干", "Badan";
    left_arm: "แขนซ้าย", "Left arm", "左腕", "左臂", "Lengan kiri";
    right_arm: "แขนขวา", "Right arm", "右腕", "右臂", "Lengan kanan";
    left_leg: "ขาซ้าย", "Left leg", "左脚", "左腿", "Kaki kiri";
    right_leg: "ขาขวา", "Right leg", "右脚", "右腿", "Kaki kanan";
    hair: "ผม", "Hair", "髪", "头发", "Rambut";
    face: "ใบหน้า", "Face", "顔", "脸", "Wajah";
    shirt: "เสื้อ", "Shirt", "シャツ", "上衣", "Baju";
    pants: "กางเกง", "Pants", "ズボン", "裤子", "Celana";
    hat: "หมวก", "Hat", "帽子", "帽子", "Topi";
    back_slot: "หลัง", "Back", "背中", "背部", "Punggung";
    skin: "ผิว", "Skin", "肌", "皮肤", "Kulit";
    head_decal: "ลายบนหัว", "Head decal", "頭のデカール", "头部贴花", "Stiker kepala";
    wrist: "ข้อมือ", "Wrist", "手首", "手腕", "Pergelangan";
    waist: "เอว", "Waist", "腰", "腰", "Pinggang";
}

impl super::Language {
    pub(in crate::app) fn part(self, key: &str) -> &str {
        match key {
            "headColor" => self.head(),
            "torsoColor" => self.torso(),
            "leftArmColor" => self.left_arm(),
            "rightArmColor" => self.right_arm(),
            "leftLegColor" => self.left_leg(),
            "rightLegColor" => self.right_leg(),
            "hair" => self.hair(),
            "face" => self.face(),
            "shirt" => self.shirt(),
            "pants" => self.pants(),
            "hat" => self.hat(),
            "back" => self.back_slot(),
            "skin" => self.skin(),
            "headDecal" => self.head_decal(),
            "wrist" => self.wrist(),
            "waist" => self.waist(),
            _ => key,
        }
    }
}
