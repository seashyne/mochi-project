struct Lighting {
    zenith: vec4f,
    horizon: vec4f,
    ground: vec4f,
    mie: vec4f,
    light: vec4f,
    direct: vec4f,
    fill: vec4f,
    ambient: vec4f,
    outdoor: vec4f,
    fog: vec4f,
    cloud: vec4f,
    shadow: vec4f,
    tint: vec4f,
    moon: vec4f,
    irradiance: array<vec4f,6>,
}
struct Pose {
    bones: array<mat4x4f, 6>,
    colors: array<vec4f, 14>,
    feet: vec4f,
}
struct LocalLight {
    position_range: vec4f,
    color_energy: vec4f,
    direction_cutoff: vec4f,
    cone_decay: vec4f,
}
struct Camera {
    view_projection: mat4x4f,
    eye: vec4f,
    inverse: mat4x4f,
    env: Lighting,
    clock: vec4f,
    poses: array<Pose, 17>,
    lights: array<LocalLight, 16>,
    sun_matrix: mat4x4f,
}
@group(0) @binding(0) var<uniform> camera: Camera;
@group(1) @binding(0) var surface_map: texture_2d<f32>;
@group(1) @binding(1) var surface_sampler: sampler;

@group(2) @binding(0) var shadow_map: texture_depth_2d;
@group(2) @binding(1) var shadow_filter: sampler_comparison;

fn encode(c: vec3f) -> vec3f {
    return select(1.055 * pow(max(c, vec3f(0.)), vec3f(1. / 2.4)) - vec3f(0.055),
                  c * 12.92, c <= vec3f(0.0031308));
}

fn decode(c: vec3f) -> vec3f {
    return select(pow((c + vec3f(0.055)) / 1.055, vec3f(2.4)), c / 12.92, c <= vec3f(0.04045));
}

// ACES filmic fit from Three.js tonemapping_pars_fragment (assets/THREE-LICENSE.txt).
fn aces(color: vec3f) -> vec3f {
    let v = mat3x3f(0.59719,0.07600,0.02840, 0.35458,0.90834,0.13383, 0.04823,0.01566,0.83777)
        * color * (camera.env.direct.w * 1.08 / 0.6);
    let a = v * (v + vec3f(0.0245786)) - vec3f(0.000090537);
    let b = v * (0.983729 * v + vec3f(0.432951)) + vec3f(0.238081);
    let out = mat3x3f(1.60475,-0.10208,-0.00327, -0.53108,1.10813,-0.07276, -0.07367,-0.00605,1.07602);
    return clamp(out * (a / b), vec3f(0.), vec3f(1.));
}

@vertex
fn shadow_vertex(@location(0) position: vec3f, @location(3) uv: vec2f, @location(5) surface: vec2f, @location(6) c0: vec4f, @location(7) c1: vec4f, @location(8) c2: vec4f, @location(9) c3: vec4f, @builtin(instance_index) instance: u32) -> @builtin(position) vec4f {
    var world = mat4x4f(c0,c1,c2,c3) * vec4f(position,1.);
    if surface.y < 0. { world = camera.poses[instance].bones[u32(uv.x)] * world; }
    return camera.sun_matrix * world;
}

fn sunlight(p: vec3f, n: vec3f) -> f32 {
    let q = camera.sun_matrix * vec4f(p + n * 0.02, 1.);
    if any(abs(q.xy) >= vec2f(1.)) || q.z > 1. || q.z < 0. { return 1.; }
    let uv = q.xy * vec2f(0.5,-0.5) + vec2f(0.5);
    let offset = 1.2 / f32(textureDimensions(shadow_map).x);
    var sum = 0.;
    for (var i = -1; i <= 1; i++) {
        for (var j = -1; j <= 1; j++) {
            sum += textureSampleCompareLevel(shadow_map,shadow_filter,uv+vec2f(f32(i),f32(j))*offset,q.z-0.00025);
        }
    }
    return sum / 9.;
}

fn irradiance(n: vec3f) -> vec3f {
    let f = camera.env.irradiance;
    return select(f[1], f[0], n.x > 0.).xyz * n.x * n.x +
           select(f[3], f[2], n.y > 0.).xyz * n.y * n.y +
           select(f[5], f[4], n.z > 0.).xyz * n.z * n.z;
}

// GGX microfacet reflection and Lambert diffuse response.
fn directional(n: vec3f, v: vec3f, l: vec3f, diffuse: vec3f, specular: vec3f, rough: f32) -> vec3f {
    let h = normalize(v + l);
    let nl = max(dot(n,l),0.);
    let nv = max(dot(n,v),0.);
    let nh = max(dot(n,h),0.);
    let vh = clamp(dot(v,h),0.,1.);
    let a2 = pow(rough,4.);
    let q = nh*nh*(a2-1.)+1.;
    let d = a2 / max(q*q, 0.00000001);
    let vis = 0.5 / max(0.000001,nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2));
    let f = mix(specular,vec3f(1.),pow(1.-vh,5.));
    return (diffuse + f * d * vis) * (nl / 3.14159265);
}

struct VertexOut {
    @builtin(position) clip: vec4f,
    @location(0) world: vec3f,
    @location(1) normal: vec3f,
    @location(2) color: vec3f,
    @location(3) uv: vec2f,
    @location(4) @interpolate(flat) surface: vec2f,
    @location(5) @interpolate(flat) pbr: vec3f,
}

@vertex
fn vertex(@location(0) position: vec3f, @location(1) normal: vec3f,
          @location(2) color: vec3f, @location(3) uv: vec2f, @location(4) pbr: vec3f, @location(5) surface: vec2f, @location(6) c0: vec4f, @location(7) c1: vec4f, @location(8) c2: vec4f, @location(9) c3: vec4f, @builtin(instance_index) instance: u32) -> VertexOut {
    var out: VertexOut;

    out.world = (mat4x4f(c0,c1,c2,c3) * vec4f(position,1.)).xyz;
    let cofactors = mat3x3f(cross(c1.xyz,c2.xyz),cross(c2.xyz,c0.xyz),cross(c0.xyz,c1.xyz));
    let handedness = select(-1.,1.,dot(c0.xyz,cofactors[0]) > 0.);
    out.normal = normalize(cofactors * normal) * handedness;
    out.color = color;
    out.uv = uv;
    out.surface = surface;
    out.pbr = pbr;
    if surface.y < 0. {
        let bone = camera.poses[instance].bones[u32(uv.x)];
        out.world = (bone * vec4f(position,1.)).xyz;
        out.normal = (bone * vec4f(normal,0.)).xyz;
        if uv.y >= 0. { out.color = camera.poses[instance].colors[u32(uv.y)].rgb; }
        out.surface = vec2f(1.,0.);
        out.uv = vec2f(0.);
    }
    // Terrain water carries wave height and speed in its unused texture coordinates.
    if pbr.z < 0. {
        let t = camera.clock.x * uv.y;
        let x = out.world.x * 0.65 + t;
        let z = out.world.z * 0.78 - t * 0.85;
        out.world.y += uv.x * (sin(x) * 0.6 + cos(z) * 0.4);
        out.normal = normalize(normal + vec3f(-0.39 * uv.x * cos(x), 0., 0.312 * uv.x * sin(z)));
        out.pbr.z = -pbr.z;
        out.uv = vec2f(0.);
    }
    out.clip = camera.view_projection * vec4f(out.world, 1.);
    return out;
}

@fragment
fn fragment(input: VertexOut) -> @location(0) vec4f {
    let normal = normalize(input.normal);
    if camera.eye.w == 0. {
        let brightness = 0.58 + 0.42 * max(dot(normal, normalize(vec3f(-0.4, 0.7, 0.9))), 0.);
        return vec4f(input.color * brightness, 1.);
    }
    let env = camera.env;
    let texel = textureSampleLevel(surface_map, surface_sampler, input.uv, 0.);
    let base = decode(input.color) * texel.rgb;
    let emission = input.surface.y;
    let albedo = select(base, base*0.25, abs(emission - 0.58) < 0.001);
    let diffuse = albedo * (1. - input.pbr.y);
    let specular = mix(vec3f(0.04), albedo, input.pbr.y);
    let view = normalize(camera.eye.xyz-input.world);
    let rough = clamp(input.pbr.x,0.0525,1.);
    let sky_fill = normalize(vec3f(-env.light.x, 0.7, -env.light.z));
    let ambient = mix(env.outdoor.rgb, env.ambient.rgb, normal.y * 0.5 + 0.5);
    let key = env.direct.rgb * directional(normal,view,env.light.xyz,diffuse,specular,rough) * sunlight(input.world,normal);
    let fill = env.fill.rgb * directional(normal,view,sky_fill,diffuse,specular,rough);
    let bounce = irradiance(normal) * input.pbr.z;
    let reflected = normalize(mix(reflect(-view,normal), normal, pow(rough,4.)));
    let reflection = irradiance(reflected) * input.pbr.z;
    let grazing = pow(1. - clamp(dot(view,normal),0.,1.),5.);
    let fresnel = mix(specular, vec3f(max(1. - rough,0.04)),grazing);
    var local_light = vec3f(0.);
    for (var index = 0u; index < 16u; index++) {
        let lamp = camera.lights[index];
        if lamp.color_energy.w <= 0. { continue; }
        let diff = lamp.position_range.xyz - input.world;
        let distance = length(diff);
        if distance >= lamp.position_range.w || distance < 0.0001 { continue; }
        let light_dir = diff / distance;
        let cone = dot(-light_dir, lamp.direction_cutoff.xyz);
        let cutoff = lamp.direction_cutoff.w;
        let safe_inner = max(cutoff + 0.00001, lamp.cone_decay.x);
        let beam = select(1., smoothstep(cutoff,safe_inner,cone), cutoff >= -1.);
        let range = clamp(1. - pow(distance/lamp.position_range.w,4.),0.,1.);
        let energy = beam * range * range / max(pow(distance,lamp.cone_decay.y),0.01);
        local_light += lamp.color_energy.rgb * lamp.color_energy.w * energy
            * directional(normal,view,light_dir,diffuse,specular,rough);
    }
    let lit = select(diffuse * (ambient / 3.14159265 + bounce) + reflection * fresnel +
                     key + fill + local_light + base * emission, base, emission > 0.99);
    let local = (input.world - camera.poses[0].feet.xyz) / camera.poses[0].feet.w;
    let shadow = (1. - smoothstep(0.08, 0.54, length(local.xz))) * max(normal.y, 0.) *
                 (1. - smoothstep(0.01, 0.17, abs(local.y))) * 0.48;
    let distance_fog = env.fog.w / max(input.clip.w, 0.00001);
    let fog = 1. - exp(-distance_fog * distance_fog);
    return vec4f(mix(encode(aces(lit)), encode(env.fog.rgb), fog) * (1. - shadow), input.surface.x * texel.a);
}

struct SkyOut {
    @builtin(position) clip: vec4f,
    @location(0) ray: vec3f,
}

// Reconstruct a world-space ray without moving the horizon when the player walks.
@vertex
fn sky_vertex(@builtin(vertex_index) i: u32) -> SkyOut {
    let point = array<vec2f, 3>(vec2f(-1., -1.), vec2f(3., -1.), vec2f(-1., 3.))[i];
    let world = camera.inverse * vec4f(point, 1., 1.);
    return SkyOut(vec4f(point, 1., 1.), world.xyz - camera.eye.xyz * world.w);
}

// Port of engine/environment/cloudShaders.ts.
fn hash(p: vec2f) -> f32 {
    let q = fract(p * vec2f(123.34, 456.21));
    let v = q + vec2f(dot(q, q + vec2f(45.32)));
    return fract(v.x * v.y);
}

fn noise(p: vec2f) -> f32 {
    let i = floor(p);
    let f = fract(p);
    let u = f * f * (vec2f(3.) - 2. * f);
    return mix(mix(hash(i), hash(i + vec2f(1., 0.)), u.x),
               mix(hash(i + vec2f(0., 1.)), hash(i + vec2f(1.)), u.x), u.y);
}

fn fbm(coord: vec2f) -> f32 {
    var v = 0.;
    var a = 0.5;
    var p = coord;
    let rot = mat2x2f(0.8, 0.6, -0.6, 0.8);
    for (var i = 0; i < 5; i++) {
        v += a * noise(p);
        p = rot * p * 2.04 + vec2f(17.1, 31.7);
        a *= 0.5;
    }
    return v;
}

fn clouds(dir: vec3f, sun: f32, time: f32, sky: vec3f) -> vec3f {
    let env = camera.env;
    let cover = env.cloud.w;
    if dir.y < -0.01 || cover <= 0.01 { return sky; }
    let uv = dir.xz / (max(dir.y, 0.) + 0.24) * 1.15;
    let drift = time * vec2f(0.018, 0.007);
    let density = mix(fbm(uv + drift), fbm(uv * 2.1 - drift * 1.4), 0.36);
    let threshold = mix(0.80, 0.22, cover);
    let cloud = smoothstep(threshold, threshold + 0.32, density);
    let fade = smoothstep(-0.01, 0.16, dir.y);
    let alpha = cloud * fade * 0.90 * min(cover * 1.35, 1.);
    let silver = pow(sun, 5.) * (1. - cloud * 0.52) * 0.32;
    let shade = smoothstep(threshold, threshold + 0.42, density);
    let color = mix(env.shadow.rgb, env.cloud.rgb, 0.38 + shade * 0.62) + env.tint.rgb * silver;
    return mix(sky, min(color, vec3f(0.95)), alpha);
}

fn atmosphere(dir: vec3f, sun: f32, uv: vec2f) -> vec3f {
    let env = camera.env;
    if env.zenith.w >= 0. {
        return encode(aces(textureSampleLevel(surface_map, surface_sampler, uv, 0.).rgb * env.zenith.w));
    }
    let y = dir.y;
    var sky = mix(env.horizon.rgb, select(env.ground.rgb, env.zenith.rgb, y >= 0.),
                  pow(abs(y), select(0.62, 0.52, y >= 0.)));
    let halo = (y + 0.02) / 0.16;
    sky = mix(sky, env.horizon.rgb * 1.04, exp(-halo * halo) * 0.28);
    let band = 1. - smoothstep(0., 0.48, abs(y));
    let mie = pow(sun, 10.) * 0.6 + pow(sun, 3.) * band * 0.38;
    sky = min(sky + env.mie.rgb * mie * env.mie.w, vec3f(0.96));
    if env.fog.w > 0. {
        sky = mix(sky, env.fog.rgb, (1. - smoothstep(-0.08, 0.28, y)) * 0.92);
    }
    return sky;
}

@fragment
fn sky_fragment(input: SkyOut) -> @location(0) vec4f {
    let env = camera.env;
    let dir = normalize(input.ray);
    let sun = clamp(dot(dir, env.light.xyz), 0., 1.);
    let uv = vec2f(0.5 + atan2(dir.z, dir.x) / 6.2831853, 0.5 - asin(clamp(dir.y,-1.,1.)) / 3.14159265);
    var sky = atmosphere(dir, sun, uv);
    let time = camera.clock.x * env.ground.w;
    if env.horizon.w > 0.01 && dir.y > 0.05 {
        let grid = dir.xz / (1. + dir.y) * 80.;
        let seed = hash(floor(grid));
        if seed > 0.95 {
            let glow = 1. - smoothstep(0., 0.11, length(fract(grid) - vec2f(0.5)));
            sky += vec3f(glow * env.horizon.w * (0.65 + 0.35 * sin(time * 1.9 + seed * 150.)));
        }
    }
    if env.light.w > 0. {
        let r = length(dir - env.light.xyz) / env.light.w;
        let disc = 1. - smoothstep(0.94, 1., r);
        let corona = 0.58 * exp(-r * r * 0.888) + 0.42 * exp(-r * 0.846);
        sky += (vec3f(1., 0.96, 0.85) * disc + vec3f(1., 0.77, 0.44) * corona * 0.55) * env.ambient.w;
    }
    let md = dir - env.moon.xyz;
    if env.moon.w > 0. && length(md) < env.moon.w {
        let p = md / env.moon.w;
        let phase = env.fill.w * 6.2831853;
        let side = normalize(cross(env.moon.xyz, vec3f(0.,1.,0.)));
        let lit = dot(p,side) * sin(phase) - sqrt(max(1. - dot(p,p),0.)) * cos(phase);
        sky = mix(sky,vec3f(0.76,0.85,1.),smoothstep(-0.04,0.04,lit)*env.outdoor.w);
    }
    // Studio atmosphere and cloud ShaderMaterials write their colors directly.
    return vec4f(clouds(dir, sun, time, sky), 1.);
}
