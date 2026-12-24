use super::{Room, Status};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

#[derive(Clone, Deserialize, Serialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum WorldOp {
    Spawn { object: Value },
    Destroy { id: String },
}

impl Room {
    pub fn take_objects(&mut self) -> Vec<WorldOp> {
        std::mem::take(&mut self.objects)
    }

    pub fn send_object(&self, op: &WorldOp) -> bool {
        self.status == Status::Online && self.send(json!({"type":"world_op", "data":op}))
    }
}
