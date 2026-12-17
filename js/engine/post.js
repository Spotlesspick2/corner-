// Post-processing for the 3D views: the scene is rendered in HDR (half float, MSAA), then
// bloom (light glow from lamps and shiny leather), a soft background depth of field,
// colour grade, ACES tone mapping, lens vignette, a touch of chromatic aberration and film grain.
// All plain three.js core: no add-ons, no external files.
import * as THREE from '../../vendor/three.min.js';

const VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// bright-pass + 4-tap downsample (soft knee threshold)
const FS_PRE = `
uniform sampler2D tSrc; uniform vec2 texel; uniform float threshold, knee;
varying vec2 vUv;
vec3 tap(vec2 o){ return texture2D(tSrc, vUv + o * texel).rgb; }
void main(){
  vec3 c = (tap(vec2(-1.0,-1.0)) + tap(vec2(1.0,-1.0)) + tap(vec2(-1.0,1.0)) + tap(vec2(1.0,1.0))) * 0.25;
  float br = max(c.r, max(c.g, c.b));
  float soft = clamp(br - threshold + knee, 0.0, 2.0 * knee);
  soft = soft * soft / (4.0 * knee + 1e-4);
  float w = max(soft, br - threshold) / max(br, 1e-4);
  gl_FragColor = vec4(min(c * w, vec3(40.0)), 1.0);
}`;
// plain 4-tap downsample
const FS_DOWN = `
uniform sampler2D tSrc; uniform vec2 texel; varying vec2 vUv;
void main(){
  vec3 c = texture2D(tSrc, vUv + vec2(-1.0,-1.0) * texel).rgb + texture2D(tSrc, vUv + vec2(1.0,-1.0) * texel).rgb
         + texture2D(tSrc, vUv + vec2(-1.0,1.0) * texel).rgb + texture2D(tSrc, vUv + vec2(1.0,1.0) * texel).rgb;
  gl_FragColor = vec4(c * 0.25, 1.0);
}`;
// separable gaussian (9 taps via linear filtering)
const FS_BLUR = `
uniform sampler2D tSrc; uniform vec2 dir; varying vec2 vUv;
void main(){
  vec3 c = texture2D(tSrc, vUv).rgb * 0.2270270270;
  c += texture2D(tSrc, vUv + dir * 1.3846153846).rgb * 0.3162162162;
  c += texture2D(tSrc, vUv - dir * 1.3846153846).rgb * 0.3162162162;
  c += texture2D(tSrc, vUv + dir * 3.2307692308).rgb * 0.0702702703;
  c += texture2D(tSrc, vUv - dir * 3.2307692308).rgb * 0.0702702703;
  gl_FragColor = vec4(c, 1.0);
}`;
const FS_COMP = `
uniform sampler2D tScene, tB1, tB2, tB3, tDof, tDepth;
uniform float bloom, vignette, grain, ca, time, dof, focus, range, cnear, cfar, sat, contrast;
uniform vec2 res; uniform vec3 tint, shadowTint;
varying vec2 vUv;
float linZ(float d){ float z = d * 2.0 - 1.0; return 2.0 * cnear * cfar / (cfar + cnear - z * (cfar - cnear)); }
float hash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
void main(){
  vec2 uv = vUv; vec2 c = uv - 0.5;
  vec2 off = c * ca;
  vec3 col = vec3(texture2D(tScene, uv + off).r, texture2D(tScene, uv).g, texture2D(tScene, uv - off).b);
  if (dof > 0.0) {
    float z = linZ(texture2D(tDepth, uv).x);
    float coc = clamp((z - focus) / range, 0.0, 1.0) * dof;
    col = mix(col, texture2D(tDof, uv).rgb, coc);
  }
  if (bloom > 0.0) {
    vec3 b = texture2D(tB1, uv).rgb * 0.45 + texture2D(tB2, uv).rgb * 0.35 + texture2D(tB3, uv).rgb * 0.4;
    col += b * bloom;
  }
  // grade: split tint (cool shadows, warm highlights), saturation, contrast around mid-grey
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col *= mix(shadowTint, tint, smoothstep(0.02, 0.6, l));
  col = mix(vec3(l), col, sat);
  col = 0.18 * pow(max(col, vec3(0.0)) / 0.18, vec3(contrast));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  float r = length(c * vec2(res.x / res.y, 1.0)) / length(vec2(res.x / res.y, 1.0) * 0.5);
  gl_FragColor.rgb *= 1.0 - vignette * smoothstep(0.35, 1.05, r);
  float n = hash(uv * res + fract(time * 7.13) * 431.0) + hash(uv * res * 1.37 - fract(time * 3.7) * 211.0) - 1.0;
  gl_FragColor.rgb += n * grain * (1.0 - 0.6 * gl_FragColor.rgb);
}`;

export const POST_DEFAULTS = {
  bloom: 0, threshold: 1.8, knee: 0.9, vignette: 0.26, grain: 0.022, ca: 0,
  dof: 0, focus: 300, range: 600, sat: 1.04, contrast: 1.04, tint: [1.03, 1.0, 0.96], shadowTint: [0.95, 0.99, 1.05],
};

export class Post {
  constructor(renderer) {
    this.r = renderer;
    this.w = 0; this.h = 0;
    this.s = { ...POST_DEFAULTS };
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.qs = new THREE.Scene();
    this.qs.add(this.quad);
    const sm = (fs, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false });
    this.mPre = sm(FS_PRE, { tSrc: { value: null }, texel: { value: new THREE.Vector2() }, threshold: { value: 1 }, knee: { value: 0.5 } });
    this.mDown = sm(FS_DOWN, { tSrc: { value: null }, texel: { value: new THREE.Vector2() } });
    this.mBlur = sm(FS_BLUR, { tSrc: { value: null }, dir: { value: new THREE.Vector2() } });
    const U = {};
    for (const k of ['tScene', 'tB1', 'tB2', 'tB3', 'tDof', 'tDepth']) U[k] = { value: null };
    for (const k of ['bloom', 'vignette', 'grain', 'ca', 'time', 'dof', 'focus', 'range', 'cnear', 'cfar', 'sat', 'contrast']) U[k] = { value: 0 };
    U.res = { value: new THREE.Vector2() };
    U.tint = { value: new THREE.Vector3(1, 1, 1) };
    U.shadowTint = { value: new THREE.Vector3(1, 1, 1) };
    this.mComp = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS_COMP, uniforms: U, depthTest: false, depthWrite: false });
    this.t0 = performance.now();
    this.time = null; // fixed grain seed for still frames, else wall clock
  }

  set(opts) { this.s = { ...POST_DEFAULTS, ...opts }; }

  _alloc(w, h) {
    const bloom = this.s.bloom > 0 ? (this.lite ? 2 : 3) : 0;
    const blur = this.s.dof > 0 && !this.lite;
    const gl = this.r.getContext();
    const ms = (typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext) ? (this.samples ?? 4) : 0;
    // At density one the first step down can keep exactly the same size.
    if (w === this.w && h === this.h && this.rtScene?.samples === ms &&
        this.lv?.length === bloom && !!this.dof === blur) return;
    this.dispose(true);
    this.w = w; this.h = h;
    const hf = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.rtScene = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: ms, depthBuffer: true });
    if (blur) this.rtScene.depthTexture = new THREE.DepthTexture(w, h);
    const sz = (d) => [Math.max(1, Math.round(w / d)), Math.max(1, Math.round(h / d))];
    this.lv = [2, 4, 8].slice(0, bloom).map((d) => { const [a, b] = sz(d); return [new THREE.WebGLRenderTarget(a, b, hf), new THREE.WebGLRenderTarget(a, b, hf)]; });
    if (!blur) return;
    const [a, b] = sz(2);
    this.dof = [new THREE.WebGLRenderTarget(a, b, hf), new THREE.WebGLRenderTarget(a, b, hf)];
    const [c, d] = sz(4);
    this.dofQ = [new THREE.WebGLRenderTarget(c, d, hf), new THREE.WebGLRenderTarget(c, d, hf)];
  }

  _pass(mat, target) {
    this.quad.material = mat;
    this.r.setRenderTarget(target);
    this.r.render(this.qs, this.cam);
  }

  _blur(pair, spread) {
    const [A, B] = pair;
    this.mBlur.uniforms.tSrc.value = A.texture;
    this.mBlur.uniforms.dir.value.set(spread / A.width, 0);
    this._pass(this.mBlur, B);
    this.mBlur.uniforms.tSrc.value = B.texture;
    this.mBlur.uniforms.dir.value.set(0, spread / A.height);
    this._pass(this.mBlur, A);
  }

  render(scene, camera) {
    const r = this.r;
    const size = r.getDrawingBufferSize(new THREE.Vector2());
    this._alloc(size.x, size.y);
    const s = this.s;
    r.setRenderTarget(this.rtScene);
    r.render(scene, camera);
    // Colour grading is independent of bloom. Avoid the entire downsample
    // and blur chain for the unlit highlights used in training rooms.
    if (this.lv.length) {
      this.mPre.uniforms.tSrc.value = this.rtScene.texture;
      this.mPre.uniforms.texel.value.set(0.5 / this.w, 0.5 / this.h);
      this.mPre.uniforms.threshold.value = s.threshold;
      this.mPre.uniforms.knee.value = s.knee;
      this._pass(this.mPre, this.lv[0][0]);
      this._blur(this.lv[0], 1.0);
      for (let i = 1; i < (this.lite ? 2 : 3); i++) {
        const src = this.lv[i - 1][0];
        this.mDown.uniforms.tSrc.value = src.texture;
        this.mDown.uniforms.texel.value.set(0.5 / src.width, 0.5 / src.height);
        this._pass(this.mDown, this.lv[i][0]);
        this._blur(this.lv[i], 1.0 + i * 0.5);
      }
    }
    // background blur for depth of field (quarter res, two blur passes)
    if (s.dof > 0 && !this.lite) {
      this.mDown.uniforms.tSrc.value = this.rtScene.texture;
      this.mDown.uniforms.texel.value.set(0.5 / this.w, 0.5 / this.h);
      this._pass(this.mDown, this.dof[0]);
      this.mDown.uniforms.tSrc.value = this.dof[0].texture;
      this.mDown.uniforms.texel.value.set(0.5 / this.dof[0].width, 0.5 / this.dof[0].height);
      this._pass(this.mDown, this.dofQ[0]);
      this._blur(this.dofQ, 1.0);
      this._blur(this.dofQ, 1.6);
    }
    const U = this.mComp.uniforms;
    U.tScene.value = this.rtScene.texture;
    U.tDepth.value = this.rtScene.depthTexture;
    U.tB1.value = this.lv[0]?.[0].texture ?? null;
    U.tB2.value = this.lv[1]?.[0].texture ?? null;
    U.tB3.value = this.lv.at(-1)?.[0].texture ?? null;
    U.tDof.value = this.dofQ?.[0].texture ?? null;
    for (const k of ['bloom', 'vignette', 'grain', 'ca', 'dof', 'focus', 'range', 'sat', 'contrast']) U[k].value = s[k];
    if (this.lite) U.dof.value = 0;
    U.cnear.value = camera.near; U.cfar.value = camera.far;
    U.time.value = this.time ?? (performance.now() - this.t0) / 1000;
    U.res.value.set(this.w, this.h);
    U.tint.value.set(...s.tint);
    U.shadowTint.value.set(...s.shadowTint);
    this._pass(this.mComp, null);
  }

  dispose(keepMats) {
    const all = [this.rtScene, ...(this.lv || []).flat(), ...(this.dof || []), ...(this.dofQ || [])];
    for (const t of all) if (t) t.dispose();
    if (this.rtScene?.depthTexture) this.rtScene.depthTexture.dispose();
    this.rtScene = null; this.lv = null; this.dof = null; this.dofQ = null; this.w = 0; this.h = 0;
    if (!keepMats) this.quad.geometry.dispose();
    if (!keepMats) for (const m of [this.mPre, this.mDown, this.mBlur, this.mComp]) m.dispose();
  }
}
