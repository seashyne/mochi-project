use crate::render::assets::Downloads;
use serde::Deserialize;
use serde_json::{Map, Value};
use std::collections::HashSet;

const OBJECT_LIMIT: usize = 20_000;
const CHUNK_LIMIT: usize = 96;
const CHUNK_BYTES: u64 = 8 * 1024 * 1024;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Reference {
    url: String,
    size_bytes: u64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Chunk {
    id: String,
    object_count: usize,
    #[serde(flatten)]
    file: Reference,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Payload {
    chunk_id: String,
    objects: Vec<Value>,
}

pub(super) fn hydrate(mut data: Map<String, Value>) -> Result<Map<String, Value>, String> {
    if data.get("manifestVersion").and_then(Value::as_str) != Some("2.0") {
        return Ok(data);
    }
    let mut downloads = Downloads::chunks();
    let mut read = |reference: Reference, limit: u64| -> Result<Vec<u8>, String> {
        if reference.size_bytes == 0 || reference.size_bytes > limit {
            return Err("A published world chunk exceeds the supported size.".into());
        }
        downloads
            .get(&reference.url, reference.size_bytes)
            .filter(|bytes| bytes.len() as u64 == reference.size_bytes)
            .ok_or_else(|| "A published world chunk could not be loaded.".into())
    };
    let chunks = if let Some(chunks) = data
        .remove("chunks")
        .filter(|c| c.as_array().is_some_and(|c| !c.is_empty()))
    {
        chunks
    } else {
        let reference =
            serde_json::from_value::<Reference>(data.remove("chunkIndex").unwrap_or_default())
                .map_err(|_| "Invalid published chunk index.")?;
        let mut index: Value = serde_json::from_slice(&read(reference, CHUNK_BYTES)?)
            .map_err(|_| "Invalid published chunk index.")?;
        if index.is_array() {
            index
        } else {
            index["chunks"].take()
        }
    };
    let chunks: Vec<Chunk> =
        serde_json::from_value(chunks).map_err(|_| "Invalid published chunk list.")?;
    if chunks.is_empty() || chunks.len() > CHUNK_LIMIT {
        return Err("This world exceeds the native scene chunk budget.".into());
    }
    let mut seen = HashSet::new();
    let mut objects = Vec::new();
    for chunk in chunks {
        if chunk.object_count > OBJECT_LIMIT - objects.len() || !seen.insert(chunk.id.clone()) {
            return Err("Invalid or oversized published world chunk list.".into());
        }
        let payload: Payload = serde_json::from_slice(&read(chunk.file, CHUNK_BYTES)?)
            .map_err(|_| "Invalid published world chunk payload.")?;
        if payload.chunk_id != chunk.id || payload.objects.len() != chunk.object_count {
            return Err("Published chunk data does not match the manifest.".into());
        }
        objects.extend(payload.objects);
    }
    data.insert("objects".into(), Value::Array(objects));
    Ok(data)
}
