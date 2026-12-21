// Convex continuous collision detection. All times are fractions of a step.
// Layout per shape: kind, three dimensions, centre, displacement, XYZ Euler,
// angular displacement. Double precision keeps thin features at large coordinates.
type V = [f64; 3];
fn add(a: V, b: V) -> V {
    [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
}
fn mul(a: V, k: f64) -> V {
    [a[0] * k, a[1] * k, a[2] * k]
}
fn sub(a: V, b: V) -> V {
    add(a, mul(b, -1.))
}
fn dot(a: V, b: V) -> f64 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
fn len(a: V) -> f64 {
    dot(a, a).sqrt()
}
fn vec(d: &[f64], i: usize) -> V {
    [d[i], d[i + 1], d[i + 2]]
}

fn axes(d: &[f64], t: f64) -> [V; 3] {
    let r = add(vec(d, 10), mul(vec(d, 13), t));
    let (b, a) = r[0].sin_cos();
    let (d, c) = r[1].sin_cos();
    let (f, e) = r[2].sin_cos();
    [
        [c * e, a * f + b * e * d, b * f - a * e * d],
        [-c * f, a * e - b * f * d, b * e + a * f * d],
        [d, -b * c, a * c],
    ]
}

fn support(d: &[f64], m: [V; 3], n: V) -> V {
    if d[0] == 0. {
        return mul(n, d[1]);
    }
    let x = dot(m[0], n);
    let y = dot(m[1], n);
    let z = dot(m[2], n);
    let sign = |v: f64| if v.abs() < 1e-14 { 0. } else { v.signum() };
    let (u, w) = if d[0] == 1. {
        (sign(x) * d[1], sign(z) * d[3])
    } else {
        let r = ((x * d[1]).powi(2) + (z * d[3]).powi(2)).sqrt().max(1e-30);
        (d[1] * d[1] * x / r, d[3] * d[3] * z / r)
    };
    add(add(mul(m[0], u), mul(m[1], sign(y) * d[2])), mul(m[2], w))
}

// Johnson simplex reduction: project onto each feasible vertex, edge and
// triangular face. A separating plane guarantees the origin is outside.
fn reduce(p: &mut [V; 4], count: &mut usize) -> V {
    let mut best = p[0];
    let mut mask = 1;
    let mut take = |v: V, bits: usize| {
        if dot(v, v) < dot(best, best) {
            best = v;
            mask = bits;
        }
    };
    for i in 0..*count {
        let a = p[i];
        take(a, 1 << i);
        for j in 0..i {
            let b = sub(p[j], a);
            let bb = dot(b, b);
            let ab = -dot(a, b);
            let bits = (1 << i) | (1 << j);
            if ab > 0. && ab < bb {
                take(add(a, mul(b, ab / bb)), bits);
            }
            for k in 0..j {
                let c = sub(p[k], a);
                let bc = dot(b, c);
                let cc = dot(c, c);
                let ac = -dot(a, c);
                let det = bb * cc - bc * bc;
                let u = ab * cc - ac * bc;
                let v = ac * bb - ab * bc;
                if u > 0. && v > 0. && u + v < det {
                    take(
                        add(add(a, mul(b, u / det)), mul(c, v / det)),
                        bits | (1 << k),
                    );
                }
            }
        }
    }
    let mut size = 0;
    for i in 0..*count {
        if mask & (1 << i) != 0 {
            p[size] = p[i];
            size += 1;
        }
    }
    *count = size;
    best
}

fn spin(d: &[f64]) -> f64 {
    if d[0] == 0. {
        return 0.;
    }
    len(vec(d, 1)) * (d[13].abs() + d[14].abs() + d[15].abs())
}

pub fn cast(pair: &[f64]) -> [f64; 4] {
    let (a, b) = pair.split_at(16);
    let offset = sub(vec(b, 4), vec(a, 4));
    let travel = sub(vec(a, 7), vec(b, 7));
    let angular = spin(a) + spin(b);
    let miss = [-1., 0., 0., 0.];
    let mut t = 0.;
    let mut last = [0.; 3];
    for _ in 0..128 {
        let centre = sub(offset, mul(travel, t));
        let ma = axes(a, t);
        let mb = axes(b, t);
        let mut p = [[0.; 3]; 4];
        let mut count = 0;
        let mut v = centre;
        let mut gap = f64::NEG_INFINITY;
        let mut axis = last;
        for _ in 0..48 {
            let distance = len(v);
            if distance < 1e-8 {
                break;
            }
            let n = mul(v, 1. / distance);
            let w = sub(add(centre, support(b, mb, mul(n, -1.))), support(a, ma, n));
            let plane = dot(w, n);
            if plane > gap {
                gap = plane;
                axis = n;
            }
            if distance - plane <= 1e-9 || plane > distance * 0.999999 {
                break;
            }
            p[count] = w;
            count += 1;
            v = reduce(&mut p, &mut count);
        }
        // A simplex can reach the origin before its last support plane
        // converges. Recover the exact face normal for a flush start, even
        // far from the centre of a thin plate. Keep any better edge plane.
        if t == 0. && gap <= 1e-7 {
            for (shape, basis) in [(a, ma), (b, mb)] {
                if shape[0] == 0. {
                    continue;
                }
                for dir in basis {
                    let n = if dot(centre, dir) < 0. {
                        mul(dir, -1.)
                    } else {
                        dir
                    };
                    let w = sub(add(centre, support(b, mb, mul(n, -1.))), support(a, ma, n));
                    let plane = dot(w, n);
                    if plane > gap {
                        gap = plane;
                        axis = n;
                    }
                }
            }
        }
        if gap <= 1e-7 {
            if t == 0. && gap < -1e-8 {
                // The world handles existing penetration separately.
                return miss;
            }
            if t > 0. && gap <= 0. {
                axis = last;
            }
            if dot(travel, axis) + angular <= 1e-12 {
                return miss;
            }
            return [t, axis[0], axis[1], axis[2]];
        }
        let closing = dot(travel, axis) + angular;
        if closing <= 0. {
            return miss;
        }
        last = axis;
        t += gap / closing;
        if t > 1. + 1e-12 {
            return miss;
        }
    }
    // Conservatively stop at the last safe bound if angular convergence stalls.
    [t, last[0], last[1], last[2]]
}

#[test]
fn opposing_spheres() {
    let mut pair = [0.; 32];
    pair[1] = 1.;
    pair[17] = 1.;
    pair[20] = 10.;
    pair[7] = 8.;
    pair[23] = -8.;
    assert_eq!(cast(&pair), [0.5, 1., 0., 0.]);
}

#[test]
fn flush_start_off_centre() {
    let mut pair = [0.; 32];
    pair[1] = 0.1;
    pair[4] = 1.895;
    pair[5] = 3.;
    pair[7] = 7.105;
    pair[16..21].copy_from_slice(&[1., 0.005, 5., 1., 2.]);
    assert_eq!(cast(&pair), [0., 1., 0., 0.]);
    pair[7] = -1.;
    assert_eq!(cast(&pair)[0], -1.);
}
