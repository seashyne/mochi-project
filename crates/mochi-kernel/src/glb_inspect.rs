// GLB inspector (M-F): parses the GLB header + JSON chunk far enough to count
// meshes, triangles and embedded images, with no allocation.

// ---- GLB inspector (M-F) ----
// Parses the GLB header + JSON chunk far enough to count meshes, triangles and
// the largest embedded image, with no allocation: the JSON chunk is scanned
// token-wise and counts are accumulated in fixed locals.

fn glb_json_chunk(bytes: &[u8]) -> Option<&[u8]> {
    // 12-byte header: magic 0x46546C67, version, total length.
    if bytes.len() < 20 || glb_le_u32(bytes, 0) != 0x46546C67 {
        return None;
    }
    let mut at = 12;
    while at + 8 <= bytes.len() {
        let chunk_len = glb_le_u32(bytes, at) as usize;
        let chunk_type = glb_le_u32(bytes, at + 4);
        if at + 8 + chunk_len > bytes.len() {
            return None;
        }
        if chunk_type == 0x4E4F534A {
            return Some(&bytes[at + 8..at + 8 + chunk_len]);
        }
        at += 8 + chunk_len;
    }
    None
}

/// Depth-first token scan for `"meshes"` / `"images"` arrays. Sums accessor
/// counts referenced by mesh primitives and reports the largest image
/// `bufferView.byteLength` as a texture-size proxy (the bytes themselves are
/// inspected separately by `image_dimensions`).
fn glb_le_u32(bytes: &[u8], at: usize) -> u32 {
    (bytes[at] as u32)
        | ((bytes[at + 1] as u32) << 8)
        | ((bytes[at + 2] as u32) << 16)
        | ((bytes[at + 3] as u32) << 24)
}

fn glb_json_is_space(byte: u8) -> bool {
    matches!(byte, b' ' | b'\n' | b'\r' | b'\t')
}

pub fn glb_inspect(data: *const u8, len: usize, out: *mut u32) -> u32 {
    if data.is_null() || out.is_null() || len < 20 {
        return 0;
    }
    let bytes = unsafe { std::slice::from_raw_parts(data, len) };
    let Some(json) = glb_json_chunk(bytes) else {
        return 0;
    };

    let mut triangles: u32 = 0;
    let mut meshes: u32 = 0;
    let mut images: u32 = 0;

    // Find "accessors" array and stash (index -> count) by a two-pass flat scan:
    // pass 1 counts elements, pass 2 fills a stack scratch range. To avoid
    // dynamic allocation we cap tracked accessors at 1024 and clamp beyond.
    const MAX_ACCESSORS: usize = 1024;
    let mut accessor_counts = [0u32; MAX_ACCESSORS];
    let mut accessor_total: usize = 0;

    if let Some((start, end)) = json_array_range(json, b"accessors") {
        collect_accessor_counts(&json[start..end], &mut accessor_counts, &mut accessor_total);
    }

    if let Some((start, end)) = json_array_range(json, b"meshes") {
        let mut cursor = start;
        while cursor < end {
            let Some((prim_start, prim_end)) = next_object_range(json, cursor, end) else {
                break;
            };
            count_mesh_primitives(
                &json[prim_start..prim_end],
                &accessor_counts,
                accessor_total,
                &mut triangles,
            );
            meshes += 1;
            cursor = prim_end;
        }
    }

    if let Some((start, end)) = json_array_range(json, b"images") {
        images = count_array_elements(&json[start..end]);
    }

    unsafe {
        *out = triangles;
        *out.add(1) = meshes;
        *out.add(2) = images;
    }
    1
}

/// Returns the [start, end) range of the JSON array whose key equals `name`.
fn json_array_range(json: &[u8], name: &[u8]) -> Option<(usize, usize)> {
    let mut i = 0;
    while i < json.len() {
        if json[i] == b'"' {
            let (key_start, key_end) = (i + 1, string_end(json, i + 1)?);
            let is_match = json[key_start..key_end] == *name;
            let mut after = key_end + 1;
            while after < json.len() && glb_json_is_space(json[after]) {
                after += 1;
            }
            if is_match && after < json.len() && json[after] == b':' {
                let mut value = after + 1;
                while value < json.len() && glb_json_is_space(json[value]) {
                    value += 1;
                }
                if value < json.len() && json[value] == b'[' {
                    let close = matching_bracket(json, value)?;
                    return Some((value + 1, close));
                }
            }
            i = key_end + 1;
        } else {
            i += 1;
        }
    }
    None
}

fn string_end(json: &[u8], from: usize) -> Option<usize> {
    let mut i = from;
    while i < json.len() {
        match json[i] {
            b'\\' => i += 2,
            b'"' => return Some(i),
            _ => i += 1,
        }
    }
    None
}

fn matching_bracket(json: &[u8], open: usize) -> Option<usize> {
    let mut depth = 0usize;
    let mut i = open;
    while i < json.len() {
        match json[i] {
            b'"' => i = string_end(json, i + 1)?,
            b'[' => depth += 1,
            b']' => {
                depth -= 1;
                if depth == 0 {
                    return Some(i);
                }
            }
            _ => {}
        }
        i += 1;
    }
    None
}

/// Fills flat accessor counts from the `accessors` array: elements look like
/// `{"componentType":5123,"count":123,...}`. Counts beyond the flat table are
/// still tracked via `total`.
fn collect_accessor_counts(array: &[u8], table: &mut [u32; 1024], total: &mut usize) {
    let mut cursor = 0;
    let mut index = 0usize;
    while cursor < array.len() {
        let Some((obj_start, obj_end)) = next_object_range(array, cursor, array.len()) else {
            break;
        };
        let body = &array[obj_start..obj_end];
        if let Some(count) = numeric_field(body, b"count") {
            if index < table.len() {
                table[index] = count;
            }
            *total += 1;
        }
        index += 1;
        cursor = obj_end;
    }
}

fn count_mesh_primitives(array: &[u8], accessor_counts: &[u32; 1024], _accessor_total: usize, triangles: &mut u32) {
    // Inside one mesh object: either a single `primitives` array or (for
    // non-standard files) the object itself may be a primitive carrier.
    let Some((prim_start, prim_end)) = json_array_range(array, b"primitives") else {
        return;
    };
    let mut cursor = prim_start;
    while cursor < prim_end {
        let Some((obj_start, obj_end)) = next_object_range(array, cursor, prim_end) else {
            break;
        };
        let prim = &array[obj_start..obj_end];
        if let Some(indices) = numeric_field(prim, b"indices") {
            if (indices as usize) < accessor_counts.len() {
                *triangles += accessor_counts[indices as usize] / 3;
            }
        } else if let Some(position) = attributes_position(prim) {
            if (position as usize) < accessor_counts.len() {
                *triangles += accessor_counts[position as usize] / 3;
            }
        }
        cursor = obj_end;
    }
}

fn attributes_position(prim: &[u8]) -> Option<u32> {
    let (start, end) = json_array_range(prim, b"attributes")?;
    let body = &prim[start..end];
    numeric_field(body, b"POSITION")
}

fn numeric_field(object: &[u8], name: &[u8]) -> Option<u32> {
    let mut i = 0;
    while i < object.len() {
        if object[i] == b'"' {
            let key_start = i + 1;
            let key_end = string_end(object, key_start)?;
            let is_match = object[key_start..key_end] == *name;
            let mut after = key_end + 1;
            while after < object.len() && glb_json_is_space(object[after]) {
                after += 1;
            }
            if is_match && after < object.len() && object[after] == b':' {
                let mut value = after + 1;
                while value < object.len() && glb_json_is_space(object[value]) {
                    value += 1;
                }
                let mut number_end = value;
                let mut parsed: u32 = 0;
                while number_end < object.len() && object[number_end].is_ascii_digit() {
                    parsed = parsed.saturating_mul(10).saturating_add((object[number_end] - b'0') as u32);
                    number_end += 1;
                }
                if number_end > value {
                    return Some(parsed);
                }
            }
            i = key_end + 1;
        } else {
            i += 1;
        }
    }
    None
}

/// Next balanced `{...}` object starting at or after `from`, bounded by `limit`.
fn next_object_range(json: &[u8], from: usize, limit: usize) -> Option<(usize, usize)> {
    let mut i = from;
    while i < limit {
        match json[i] {
            b'{' => {
                let mut depth = 0usize;
                let start = i;
                while i < limit {
                    match json[i] {
                        b'"' => i = string_end(json, i + 1)?,
                        b'{' => depth += 1,
                        b'}' => {
                            depth -= 1;
                            if depth == 0 {
                                return Some((start, i + 1));
                            }
                        }
                        _ => {}
                    }
                    i += 1;
                }
                return None;
            }
            _ => i += 1,
        }
    }
    None
}

fn count_array_elements(array: &[u8]) -> u32 {
    let mut count = 0u32;
    let mut cursor = 0;
    while cursor < array.len() {
        let Some((_start, end)) = next_object_range(array, cursor, array.len()) else {
            break;
        };
        count += 1;
        cursor = end;
    }
    count
}
