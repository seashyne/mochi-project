// Media header inspectors (PNG/JPEG dimensions, WAV/MP3 duration) and progressive JSON array scanner.

const MP3_BITRATES: [u32; 14] = [
    32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320,
];

fn be_u16(bytes: &[u8], at: usize) -> u16 {
    ((bytes[at] as u16) << 8) | bytes[at + 1] as u16
}

fn be_u32(bytes: &[u8], at: usize) -> u32 {
    ((bytes[at] as u32) << 24)
        | ((bytes[at + 1] as u32) << 16)
        | ((bytes[at + 2] as u32) << 8)
        | bytes[at + 3] as u32
}

fn le_u32(bytes: &[u8], at: usize) -> u32 {
    (bytes[at] as u32)
        | ((bytes[at + 1] as u32) << 8)
        | ((bytes[at + 2] as u32) << 16)
        | ((bytes[at + 3] as u32) << 24)
}

/// Reads pixel dimensions of a PNG or JPEG header.
pub fn image_dimensions(data: *const u8, len: usize, out: *mut u32) -> u32 {
    if data.is_null() || out.is_null() || len < 24 {
        return 0;
    }
    let bytes = unsafe { std::slice::from_raw_parts(data, len) };

    if bytes[0] == 0x89 && bytes[1] == 0x50 && bytes[2] == 0x4E && bytes[3] == 0x47 {
        let width = be_u32(bytes, 16);
        let height = be_u32(bytes, 20);
        if width == 0 || height == 0 {
            return 0;
        }
        unsafe {
            *out = width;
            *out.add(1) = height;
        }
        return 1;
    }

    if bytes[0] == 0xFF && bytes[1] == 0xD8 {
        let mut index = 2usize;
        while index + 9 < len {
            if bytes[index] != 0xFF {
                index += 1;
                continue;
            }
            let marker = bytes[index + 1];
            if marker == 0xD8 || marker == 0x01 || (0xD0..=0xD7).contains(&marker) {
                index += 2;
                continue;
            }
            if marker == 0xD9 || marker == 0xDA {
                break;
            }
            let segment_len = be_u16(bytes, index + 2) as usize;
            if segment_len < 2 {
                return 0;
            }
            let is_sof = (0xC0..=0xCF).contains(&marker)
                && marker != 0xC4
                && marker != 0xC8
                && marker != 0xCC;
            if is_sof {
                let height = be_u16(bytes, index + 5) as u32;
                let width = be_u16(bytes, index + 7) as u32;
                if width == 0 || height == 0 {
                    return 0;
                }
                unsafe {
                    *out = width;
                    *out.add(1) = height;
                }
                return 1;
            }
            index += 2 + segment_len;
        }
    }

    0
}

/// Duration of a WAV or MP3 file in milliseconds.
pub fn audio_duration_ms(data: *const u8, len: usize) -> u32 {
    if data.is_null() || len < 16 {
        return 0;
    }
    let bytes = unsafe { std::slice::from_raw_parts(data, len) };

    if &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WAVE" {
        let mut index = 12usize;
        let mut byte_rate = 0u32;
        while index + 8 <= len {
            let id = &bytes[index..index + 4];
            let size = le_u32(bytes, index + 4) as usize;
            if id == b"fmt " && index + 20 <= len {
                byte_rate = le_u32(bytes, index + 16);
            } else if id == b"data" && byte_rate > 0 {
                let data_size = size.min(len - (index + 8));
                return ((data_size as u64 * 1000) / byte_rate as u64) as u32;
            }
            index += 8 + size + (size & 1);
        }
        return 0;
    }

    let mut start = 0usize;
    if len > 10 && &bytes[0..3] == b"ID3" {
        let tag_size = ((bytes[6] as usize & 0x7F) << 21)
            | ((bytes[7] as usize & 0x7F) << 14)
            | ((bytes[8] as usize & 0x7F) << 7)
            | (bytes[9] as usize & 0x7F);
        start = 10 + tag_size;
    }
    while start + 4 <= len {
        if bytes[start] == 0xFF && (bytes[start + 1] & 0xE0) == 0xE0 {
            let version = (bytes[start + 1] >> 3) & 0x03;
            let layer = (bytes[start + 1] >> 1) & 0x03;
            let bitrate_index = (bytes[start + 2] >> 4) & 0x0F;
            if layer == 1 && version == 3 && bitrate_index > 0 && bitrate_index < 15 {
                let kbps = MP3_BITRATES[(bitrate_index - 1) as usize];
                if kbps > 0 {
                    let audio_bytes = len - start;
                    return ((audio_bytes as u64 * 8) / kbps as u64) as u32;
                }
            }
            break;
        }
        start += 1;
    }

    0
}

#[inline]
fn json_is_space(byte: u8) -> bool {
    byte == b' ' || byte == b'\t' || byte == b'\n' || byte == b'\r'
}

/// Finds the byte range of every complete element of a JSON array.
pub fn scan_json_array(
    data: *const u8,
    len: usize,
    from: usize,
    out_ranges: *mut u32,
    max_ranges: usize,
) -> u32 {
    if data.is_null() || out_ranges.is_null() || max_ranges == 0 || from >= len {
        return 0;
    }

    let bytes = unsafe { std::slice::from_raw_parts(data, len) };
    let ranges = unsafe { std::slice::from_raw_parts_mut(out_ranges, max_ranges * 2) };
    let mut cursor = from;
    let mut written = 0usize;

    loop {
        while cursor < len && (json_is_space(bytes[cursor]) || bytes[cursor] == b',') {
            cursor += 1;
        }
        if cursor >= len || bytes[cursor] == b']' {
            break;
        }
        if written >= max_ranges {
            break;
        }

        let element_start = cursor;
        let mut depth = 0i32;
        let mut in_string = false;
        let mut escaped = false;
        let mut element_end: Option<usize> = None;

        while cursor < len {
            let byte = bytes[cursor];
            if in_string {
                if escaped {
                    escaped = false;
                } else if byte == b'\\' {
                    escaped = true;
                } else if byte == b'"' {
                    in_string = false;
                }
            } else if byte == b'"' {
                in_string = true;
            } else if byte == b'{' || byte == b'[' {
                depth += 1;
            } else if byte == b'}' {
                if depth == 0 {
                    return written as u32;
                }
                depth -= 1;
            } else if byte == b']' {
                if depth == 0 {
                    element_end = Some(cursor);
                    break;
                }
                depth -= 1;
            } else if byte == b',' && depth == 0 {
                element_end = Some(cursor);
                break;
            }
            cursor += 1;
        }

        let Some(end) = element_end else {
            break;
        };

        let mut trimmed = end;
        while trimmed > element_start && json_is_space(bytes[trimmed - 1]) {
            trimmed -= 1;
        }
        if trimmed > element_start {
            ranges[written * 2] = element_start as u32;
            ranges[written * 2 + 1] = (trimmed - element_start) as u32;
            written += 1;
        }
        cursor = end;
    }

    written as u32
}
