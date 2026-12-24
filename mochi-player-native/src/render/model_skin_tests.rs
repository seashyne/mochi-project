use super::*;

// A regular glTF skin with one joint and one triangle. Generated here so
// the test covers the importer without shipping a test-only model.
fn skinned_triangle() -> Vec<u8> {
    let positions = [[0f32, 0., 0.], [1., 0., 0.], [0., 1., 0.]];
    let joints = [[0u16; 4]; 3];
    let weights = [[1f32, 0., 0., 0.]; 3];
    let inverse = Mat4::IDENTITY.to_cols_array();
    let times = [0f32, 2.];
    let motion = [[0f32, 0., 0.], [0., 0., 2.]];
    let morph = [[0f32, 1., 0.]; 3];
    let weights_over_time = [0f32, 1.];
    let data = [
        bytemuck::cast_slice(&positions),
        bytemuck::cast_slice(&joints),
        bytemuck::cast_slice(&weights),
        bytemuck::cast_slice(&inverse),
        bytemuck::cast_slice(&times),
        bytemuck::cast_slice(&motion),
        bytemuck::cast_slice(&morph),
        bytemuck::cast_slice(&weights_over_time),
    ]
    .concat();
    let mut source = serde_json::to_vec(&serde_json::json!({
        "asset":{"version":"2.0"}, "scene":0, "scenes":[{"nodes":[0,1]}],
        "nodes":[{"name":"Mesh","mesh":0,"skin":0},{"name":"Joint"}],
        "skins":[{"joints":[1],"inverseBindMatrices":3}],"buffers":[{"byteLength":data.len()}],
        "meshes":[{"weights":[0],"primitives":[{"attributes":{"POSITION":0,"JOINTS_0":1,"WEIGHTS_0":2},"targets":[{"POSITION":6}]}]}],
        "animations":[{"name":"Action","samplers":[{"input":4,"output":5},{"input":4,"output":7}],
            "channels":[{"target":{"node":1,"path":"translation"},"sampler":0},{"target":{"node":0,"path":"weights"},"sampler":1}]}],
        "bufferViews":[{"buffer":0,"byteLength":36},{"buffer":0,"byteOffset":36,"byteLength":24},
            {"buffer":0,"byteOffset":60,"byteLength":48},{"buffer":0,"byteOffset":108,"byteLength":64},
            {"buffer":0,"byteOffset":172,"byteLength":8},{"buffer":0,"byteOffset":180,"byteLength":24},
            {"buffer":0,"byteOffset":204,"byteLength":36},{"buffer":0,"byteOffset":240,"byteLength":8}],
        "accessors":[{"bufferView":0,"componentType":5126,"count":3,"type":"VEC3","min":[0,0,0],"max":[1,1,0]},
            {"bufferView":1,"componentType":5123,"count":3,"type":"VEC4"},
            {"bufferView":2,"componentType":5126,"count":3,"type":"VEC4"},
            {"bufferView":3,"componentType":5126,"count":1,"type":"MAT4"},
            {"bufferView":4,"componentType":5126,"count":2,"type":"SCALAR","min":[0],"max":[2]},
            {"bufferView":5,"componentType":5126,"count":2,"type":"VEC3"},
            {"bufferView":6,"componentType":5126,"count":3,"type":"VEC3","min":[0,1,0],"max":[0,1,0]},
            {"bufferView":7,"componentType":5126,"count":2,"type":"SCALAR"}]
    })).unwrap();
    source.resize(source.len().next_multiple_of(4), b' ');
    let mut glb = b"glTF".to_vec();
    glb.extend(2u32.to_le_bytes());
    glb.extend((28u32 + source.len() as u32 + data.len() as u32).to_le_bytes());
    glb.extend((source.len() as u32).to_le_bytes());
    glb.extend(b"JSON");
    glb.extend(&source);
    glb.extend((data.len() as u32).to_le_bytes());
    glb.extend(b"BIN\0");
    glb.extend(&data);
    glb
}

#[test]
fn imports_skin_and_deforms_vertices_when_a_named_bone_moves() {
    let bytes = skinned_triangle();
    let model = load(&bytes, &mut vec![], 500_000).expect("native skinned GLB");
    let (rig, original) = &*model.skin;
    let mut rest = vec![Vertex::white(); original.len()];
    rig.place(
        original,
        &mut rest,
        Pose {
            named: &Default::default(),
            animation: None,
        },
        Mat4::IDENTITY,
        1.,
    );
    let nodes = rig.rest_nodes();
    let mut scratch = rest.clone();
    assert!(nodes.iter().any(|(name, matrix)| {
        let changes = std::collections::BTreeMap::from([(
            name.clone(),
            Mat4::from_rotation_z(0.35) * *matrix,
        )]);
        rig.place(
            original,
            &mut scratch,
            Pose {
                named: &changes,
                animation: None,
            },
            Mat4::IDENTITY,
            1.,
        );
        rest.iter().zip(&scratch).any(|(a, b)| {
            Vec3::from_array(a.position).distance(Vec3::from_array(b.position)) > 0.001
        })
    }));
}

#[test]
fn embedded_clip_poses_a_joint_and_morph_before_skinning() {
    let model = load(&skinned_triangle(), &mut vec![], 100).unwrap();
    let (rig, local) = &*model.skin;
    assert!(rig.has_clip(0));
    let mut scratch = model.vertices.clone();
    let base = Vec3::from_array(model.vertices[0].position);
    for time in [1., 3.] {
        rig.place(
            local,
            &mut scratch,
            Pose {
                named: &Default::default(),
                animation: Some((0, time)),
            },
            Mat4::IDENTITY,
            1.,
        );
        assert!(Vec3::from_array(scratch[0].position)
            .abs_diff_eq(base + Vec3::new(0., 0.5, 1.), 0.0001));
    }
}
