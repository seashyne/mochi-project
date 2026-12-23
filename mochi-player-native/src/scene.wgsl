struct Camera {
    view_projection: mat4x4<f32>,
    eye: vec4<f32>,
}
@group(0) @binding(0) var<uniform> camera: Camera;

struct VertexOut {
    @builtin(position) clip: vec4<f32>,
    @location(0) world: vec3<f32>,
    @location(1) normal: vec3<f32>,
    @location(2) color: vec3<f32>,
}

@vertex
fn vertex(@location(0) position: vec3<f32>, @location(1) normal: vec3<f32>,
          @location(2) color: vec3<f32>) -> VertexOut {
    var out: VertexOut;
    out.clip = camera.view_projection * vec4<f32>(position, 1.0);
    out.world = position;
    out.normal = normal;
    out.color = color;
    return out;
}

@fragment
fn fragment(input: VertexOut) -> @location(0) vec4<f32> {
    let portrait = camera.eye.w == 0.0;
    let direction = select(vec3<f32>(-0.4, 0.9, -0.45), vec3<f32>(-0.4, 0.7, 0.9), portrait);
    let brightness = 0.58 + 0.42 * max(dot(normalize(input.normal), normalize(direction)), 0.0);
    let fog = smoothstep(45.0, 240.0, distance(input.world, camera.eye.xyz));
    let sky = vec3<f32>(0.17, 0.23, 0.35);
    return vec4<f32>(mix(input.color * brightness, sky, fog), 1.0);
}
