// CORNER app icon: a ray-marched boxing glove (club hook-and-loop glove: attached thumb, side-panel seam
// with stitching, strap with a white band, bound cuff), lit like a product shot. Original artwork.
// Distance functions after Inigo Quilez's articles and shaders (MIT). Rendered by tools/icon/render.cjs:
//   node tools/icon/render.cjs out.png 1024 3 48 -15 15 1.04 0.05 0.03 1 '#b8141e'   (maskable: scale 0.8)
// then scaled down to 512/192/180 with Lanczos.
precision highp float;
uniform vec2 uRes;
uniform vec4 uTile; // x0 y0 w h in pixels
uniform float uSS;
uniform vec3 uRot;   // roll (z), yaw (y), pitch (x) of the glove
uniform float uScale; // glove size in the frame
uniform vec2 uOff;   // glove centre in the frame (picture units)
uniform vec3 uCol;   // leather colour (linear)
uniform float uBg;   // 1 = draw the background
#define PIPING 0.0

// ---------- shape (cm). Glove frame: x = forward to the knuckles, y = up (back of the hand), z = thumb side ----------
float sdEll(vec3 p, vec3 r) { float k0 = length(p / r); float k1 = length(p / (r * r)); return k0 * (k0 - 1.0) / k1; }
float smin(float a, float b, float k) { float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
float smax(float a, float b, float k) { return -smin(-a, -b, k); }
float sdRoundCone(vec3 p, vec3 a, vec3 b, float r1, float r2) {
  vec3 ba = b - a; float l2 = dot(ba, ba); float rr = r1 - r2; float a2 = l2 - rr * rr; float il2 = 1.0 / l2;
  vec3 pa = p - a; float y = dot(pa, ba); float z = y - l2; vec3 xv = pa * l2 - ba * y; float x2 = dot(xv, xv); float y2 = y * y * l2; float z2 = z * z * l2;
  float k = sign(rr) * rr * rr * x2;
  if (sign(z) * a2 * z2 > k) return sqrt(x2 + z2) * il2 - r2;
  if (sign(y) * a2 * y2 < k) return sqrt(x2 + y2) * il2 - r1;
  return (sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
}
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}

// the hand compartment: a long back of the hand, the fingers rolled into a full fist at the front, the palm
// drawn in underneath where the curled fingertips meet it
float handBody(vec3 p) {
  float back = sdEll(p - vec3(-0.6, 1.0, 0.0), vec3(8.8, 6.3, 5.55));
  float fist = sdEll(p - vec3(5.8, 1.0, 0.0), vec3(6.6, 7.5, 6.0));
  float d = smin(back, fist, 3.2);
  // knuckle line: a slightly squarer front face
  // under the palm, between the fingertips and the cuff, the glove is drawn in
  d = smax(d, -sdEll(p - vec3(-1.2, -8.6, 0.0), vec3(4.8, 2.9, 8.0)), 2.2);
  // a little flatter on the sides than on top
  d += 0.18 * smoothstep(3.0, 5.5, abs(p.z));
  // the side panel seam: a fine groove
  float pz0 = 3.75 + 0.35 * smoothstep(4.0, 11.0, p.x);
  d += 0.09 * (1.0 - smoothstep(0.0, 0.16, abs(abs(p.z) - pz0))) * smoothstep(-3.5, -2.0, p.x);
  return d;
}
float cuffBody(vec3 p) {
  float c = sdRoundCone(p, vec3(-4.0, -0.8, 0.0), vec3(-15.6, -1.6, 0.0), 5.1, 4.75);
  c = smax(c, -(p.x + 15.8), 0.5); // cut square at the opening, edge rounded
  return c;
}
// the thumb: one curved tube (a quadratic curve), thick at the base, its tip turned in to the fist
vec3 thumbA = vec3(-3.8, -3.9, 3.6), thumbB = vec3(2.6, -4.3, 6.3), thumbC = vec3(6.5, -1.3, 4.7);
float dot2(vec3 v) { return dot(v, v); }
// distance to a quadratic Bezier curve and where along it (after Inigo Quilez, MIT)
vec2 sdBezier(vec3 pos, vec3 A, vec3 B, vec3 C) {
  vec3 a = B - A, b = A - 2.0 * B + C, c = a * 2.0, d = A - pos;
  float kk = 1.0 / dot(b, b), kx = kk * dot(a, b), ky = kk * (2.0 * dot(a, a) + dot(d, b)) / 3.0, kz = kk * dot(d, a);
  vec2 res;
  float p = ky - kx * kx, p3 = p * p * p, q = kx * (2.0 * kx * kx - 3.0 * ky) + kz, h = q * q + 4.0 * p3;
  if (h >= 0.0) {
    h = sqrt(h);
    vec2 x = (vec2(h, -h) - q) / 2.0;
    vec2 uv = sign(x) * pow(abs(x), vec2(1.0 / 3.0));
    float t = clamp(uv.x + uv.y - kx, 0.0, 1.0);
    res = vec2(dot2(d + (c + b * t) * t), t);
  } else {
    float z = sqrt(-p), v = acos(q / (p * z * 2.0)) / 3.0, m = cos(v), n = sin(v) * 1.732050808;
    vec3 t = clamp(vec3(m + m, -n - m, n - m) * z - kx, 0.0, 1.0);
    float dis = dot2(d + (c + b * t.x) * t.x);
    res = vec2(dis, t.x);
    dis = dot2(d + (c + b * t.y) * t.y);
    if (dis < res.x) res = vec2(dis, t.y);
  }
  return vec2(sqrt(res.x), res.y);
}
float thumb(vec3 p) {
  vec2 b = sdBezier(p, thumbA, thumbB, thumbC);
  return b.x - mix(2.55, 2.2, b.y);
}
// region: 0 leather, 1 piping, 2 strap, 3 binding (white), 4 lining (inside the cuff), 5 thumb
float gid;
float map(vec3 p) {
  float h = handBody(p);
  float c = cuffBody(p);
  float th = thumb(p);
  float body = smin(h, c, 3.4);
  // piping cord where the back panel meets the side panel (both sides), on the hand compartment only
  float pz = 3.75 + 0.35 * smoothstep(4.0, 11.0, p.x);
  float pip = length(vec2(h, abs(p.z) - pz)) - 0.27;
  pip = max(pip, -p.x - 3.5);
  float d = smin(body, th, 0.55);
  float bridge = sdRoundCone(p, thumbC + vec3(0.6, 0.4, -0.4), vec3(8.6, 0.2, 3.6), 1.3, 1.2);
  d = smin(d, bridge, 0.8);
  if (PIPING > 0.5) d = smin(d, pip, 0.12);
  gid = PIPING > 0.5 && pip < body - 0.02 && pip < th ? 1.0 : (th < body + 0.05 ? 5.0 : 0.0);
  // hook-and-loop strap wrapped round the cuff, its ends cut at an angle
  vec3 n = normalize(vec3(1.0, 0.32, 0.0));
  float band = abs(dot(p - vec3(-9.6, -1.1, 0.0), n)) - 2.3;
  float strap = smax(c - 0.42, band, 0.22);
  if (strap < d) { d = strap; gid = 2.0; }
  // the opening: hollow, lined, with a bound edge
  float hollow = max(length(p.yz - vec2(-1.6, 0.0)) - 3.85, p.x + 14.5);
  d = smax(d, -hollow, 0.25);
  if (hollow > -0.05 && p.x < -14.3 && length(p.yz - vec2(-1.6, 0.0)) < 3.95) gid = 4.0;
  vec3 q = p - vec3(-15.65, -1.6, 0.0);
  float bind = length(vec2(length(q.yz) - 4.35, q.x)) - 0.42;
  if (bind < d) { d = smin(d, bind, 0.1); gid = 3.0; }
  return d;
}

mat3 tr3(mat3 m) { return mat3(m[0][0], m[1][0], m[2][0], m[0][1], m[1][1], m[2][1], m[0][2], m[1][2], m[2][2]); }
mat3 rotZ(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0, -s, c, 0, 0, 0, 1); }
mat3 rotY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0, -s, 0, 1, 0, s, 0, c); }
mat3 rotX(float a) { float c = cos(a), s = sin(a); return mat3(1, 0, 0, 0, c, s, 0, -s, c); }

vec3 calcNormal(vec3 p) {
  const vec2 k = vec2(1, -1); float e = 0.003;
  return normalize(k.xyy * map(p + k.xyy * e) + k.yyx * map(p + k.yyx * e) + k.yxy * map(p + k.yxy * e) + k.xxx * map(p + k.xxx * e));
}
float softShadow(vec3 ro, vec3 rd) {
  float res = 1.0, t = 0.08;
  for (int i = 0; i < 48; i++) {
    float h = map(ro + rd * t);
    res = min(res, 9.0 * h / t);
    t += clamp(h, 0.05, 1.2);
    if (res < 0.002 || t > 40.0) break;
  }
  return clamp(res, 0.0, 1.0);
}
float softShadowK(vec3 ro, vec3 rd, float k) {
  float res = 1.0, t = 0.5;
  for (int i = 0; i < 64; i++) {
    float h = map(ro + rd * t);
    res = min(res, k * h / t);
    t += clamp(h, 0.2, 3.0);
    if (res < 0.002 || t > 90.0) break;
  }
  return clamp(res, 0.0, 1.0);
}
float ao(vec3 p, vec3 n) {
  float o = 0.0, s = 1.0;
  for (int i = 1; i <= 6; i++) { float h = 0.25 * float(i); o += (h - map(p + n * h)) * s; s *= 0.72; }
  return clamp(1.0 - 0.55 * o, 0.0, 1.0);
}
// studio surroundings: a big soft box up and to the left, a strip behind on the right, a dim floor
vec3 env(vec3 r) {
  vec3 c = vec3(0.012, 0.013, 0.016) + 0.02 * max(r.y, 0.0);
  float box = smoothstep(0.55, 0.85, dot(r, normalize(vec3(-0.55, 0.65, 0.55))));
  c += vec3(1.0, 0.97, 0.92) * 3.2 * box;
  float strip = smoothstep(0.9, 0.97, dot(r, normalize(vec3(-0.75, 0.55, -0.45))));
  c += vec3(0.75, 0.85, 1.0) * 2.0 * strip;
  return c;
}
float D_GGX(float NoH, float a) { float a2 = a * a; float d = NoH * NoH * (a2 - 1.0) + 1.0; return a2 / (3.14159 * d * d); }
float V_SmithGGX(float NoV, float NoL, float a) { float a2 = a * a; float gv = NoL * sqrt(NoV * NoV * (1.0 - a2) + a2); float gl = NoV * sqrt(NoL * NoL * (1.0 - a2) + a2); return 0.5 / max(gv + gl, 1e-4); }

mat3 gR, gRi; // glove to camera, camera to glove
vec3 shade(vec3 p, vec3 rd) {
  map(p); float id = gid;
  vec3 n = calcNormal(p);
  vec3 alb = uCol; float rough = 0.42, coat = 0.28, grain = 1.0;
  if (id == 1.0) { alb = uCol * 0.82; rough = 0.3; }
  if (id == 2.0) { alb = uCol * 0.92; rough = 0.42; }
  if (id == 3.0) { alb = vec3(0.78, 0.78, 0.76); rough = 0.45; coat = 0.3; }
  if (id == 4.0) { alb = vec3(0.02, 0.02, 0.022); rough = 0.8; coat = 0.0; grain = 0.0; }
  // leather grain: a fine pebbled bump, and a soft sheen variation
  vec3 gp = p * 16.0;
  float g1 = noise(gp), g2 = noise(gp * 2.3 + 7.1);
  vec3 gn = vec3(noise(gp + vec3(3.1, 0, 0)) - g1, noise(gp + vec3(0, 3.1, 0)) - g1, noise(gp + vec3(0, 0, 3.1)) - g1);
  n = normalize(n + grain * 0.022 * gn);
  rough += grain * 0.04 * (g2 - 0.5);
  // stitching: a row each side of the piping, and round the strap and the cuff
  float pz = 3.75 + 0.35 * smoothstep(4.0, 11.0, p.x);
  float along = atan(p.y - 0.2, p.x - 2.5) * 6.5;
  float st = 0.0;
  if (p.x > -3.0 && id != 5.0) st = max(st, (1.0 - smoothstep(0.03, 0.08, abs(abs(abs(p.z) - pz) - 0.42))) * step(0.45, fract(along * 1.35)));
  vec3 nn = normalize(vec3(1.0, 0.32, 0.0));
  float bd = dot(p - vec3(-9.6, -1.1, 0.0), nn);
  if (id == 2.0) st = max(st, (1.0 - smoothstep(0.03, 0.08, abs(abs(bd) - 1.9))) * step(0.45, fract(atan(p.y + 1.0, p.z) * 4.6 * 1.35)));
  if (id == 2.0 && abs(bd) < 0.42) { alb = vec3(0.8, 0.8, 0.78); rough = 0.5; }
  alb *= 1.0 - 0.45 * st;
  if (id == 0.0) {
    float m = smoothstep(-6.5, -4.5, p.x) * (1.0 - smoothstep(-2.0, 0.0, p.x)) * smoothstep(0.0, 3.0, p.y);
    float w = sin(p.x * 3.4 + 2.0 * noise(p * 0.7)) * m;
    n = normalize(n + 0.06 * w * normalize(vec3(1.0, 0.0, 0.0)));
    alb *= 1.0 - 0.06 * max(w, 0.0);
  }
  // a crease where the thumb meets the body
  float crease = smoothstep(0.9, 0.0, abs(thumb(p))) * (id == 0.0 ? 1.0 : 0.0);
  float occ = ao(p, n) * (1.0 - 0.35 * crease);
  vec3 v = -rd;
  float NoV = max(dot(n, v), 1e-3);
  vec3 col = vec3(0.0);
  // lights: key (soft box, up left front), fill (right), rim (behind right)
  vec3 Ls[3]; vec3 Cs[3];
  Ls[0] = gRi * normalize(vec3(-0.55, 0.65, 0.55)); Cs[0] = vec3(1.0, 0.96, 0.9) * 3.0;
  Ls[1] = gRi * normalize(vec3(0.8, -0.1, 0.6)); Cs[1] = vec3(0.6, 0.65, 0.75) * 0.55;
  Ls[2] = gRi * normalize(vec3(-0.75, 0.55, -0.45)); Cs[2] = vec3(0.85, 0.9, 1.0) * 3.2;
  for (int i = 0; i < 3; i++) {
    vec3 L = Ls[i];
    float NoL = max(dot(n, L), 0.0);
    if (NoL <= 0.0) continue;
    float sh = i == 0 ? softShadow(p + n * 0.05, L) : 1.0;
    vec3 H = normalize(L + v); float NoH = max(dot(n, H), 0.0), VoH = max(dot(v, H), 0.0);
    float a = rough * rough;
    float F = 0.04 + 0.96 * pow(1.0 - VoH, 5.0);
    float spec = D_GGX(NoH, a) * V_SmithGGX(NoV, NoL, a) * F;
    float ac = 0.2 * 0.2;
    float Fc = 0.04 + 0.96 * pow(1.0 - VoH, 5.0);
    float specC = coat * D_GGX(NoH, ac) * V_SmithGGX(NoV, NoL, ac) * Fc;
    // a little light scatters into the leather (wrap), so the terminator is soft like the real thing
    float wrap = max((dot(n, L) + 0.25) / 1.25, 0.0);
    col += Cs[i] * sh * (alb * wrap / 3.14159 * (1.0 - F) + (spec + specC) * NoL);
  }
  // reflections of the studio and a dim ambient
  vec3 r = reflect(rd, n);
  float Fv = 0.04 + 0.96 * pow(1.0 - NoV, 5.0);
  col += env(gR * r) * (Fv * (0.35 + coat * 0.6)) * occ * (id == 4.0 ? 0.1 : 1.0);
  col += alb * vec3(0.05, 0.055, 0.065) * occ;
  return col;
}

vec3 aces(vec3 x) { const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14; return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0); }

vec3 background(vec2 uv, vec3 rdC) {
  float r = length(uv - vec2(-0.15, 0.3));
  vec3 c = mix(vec3(0.016, 0.017, 0.021), vec3(0.0035, 0.0037, 0.0045), smoothstep(0.0, 1.35, r));
  // the glove's soft shadow on a backdrop behind it
  float t = (75.0 + 16.0) / -rdC.z;
  vec3 P = vec3(0.0, 0.0, 75.0) + rdC * t;
  float sh = softShadowK(gRi * P, gRi * normalize(vec3(-0.45, 0.6, 0.65)), 2.2);
  return c * mix(0.35, 1.0, sh);
}

void main() {
  vec3 acc = vec3(0.0); float aacc = 0.0;
  mat3 R = rotZ(uRot.x) * rotY(uRot.y) * rotX(uRot.z);
  mat3 Ri = tr3(R);
  gR = R; gRi = Ri;
  float ss = uSS;
  for (float sy = 0.0; sy < 4.0; sy++) for (float sx = 0.0; sx < 4.0; sx++) {
    if (sx >= ss || sy >= ss) continue;
    vec2 px = gl_FragCoord.xy + (vec2(sx, sy) + 0.5) / ss - 0.5;
    vec2 uv = (px / uRes) * 2.0 - 1.0; // -1..1, y up
    // camera: 75 cm in front, a long lens (little distortion, like a product shot)
    vec3 ro = vec3(0.0, 0.0, 75.0);
    vec3 rdC = normalize(vec3((uv - uOff) / uScale * 0.235, -1.0));
    ro = Ri * ro; vec3 rd = Ri * rdC;
    float t = 40.0; bool hit = false;
    for (int i = 0; i < 220; i++) {
      float h = map(ro + rd * t);
      if (h < 0.0006) { hit = true; break; }
      t += h * 0.9;
      if (t > 110.0) break;
    }
    vec3 c;
    if (hit) { c = shade(ro + rd * t, rd); aacc += 1.0; }
    else c = uBg > 0.5 ? background(uv, rdC) : vec3(0.0);
    acc += hit ? aces(c * 1.2) : c;
  }
  float n = ss * ss;
  vec3 col = acc / n;
  gl_FragColor = vec4(pow(col, vec3(1.0 / 2.2)), uBg > 0.5 ? 1.0 : aacc / n);
}
