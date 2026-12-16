// renders glove.frag to a PNG: node render.cjs out.png size ss rollDeg yawDeg pitchDeg scale offx offy [bg=1] [colour]
const { chromium } = require('playwright');
const fs = require('fs');
const [out, size = '512', ss = '2', roll = '35', yaw = '-25', pitch = '10', scale = '0.06', ox = '0', oy = '0', bg = '1', col = '#b3141c'] = process.argv.slice(2);
(async () => {
  const frag = fs.readFileSync(__dirname + '/glove.frag', 'utf8');
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage();
  p.on('console', (m) => console.log('page:', m.text().slice(0, 2000)));
  await p.setContent('<canvas id=c></canvas>');
  const t0 = Date.now();
  const url = await p.evaluate(async ({ frag, size, ss, rot, scale, off, bg, col }) => {
    const c = document.getElementById('c'); c.width = c.height = size;
    const gl = c.getContext('webgl', { preserveDrawingBuffer: true, alpha: true, premultipliedAlpha: false });
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 a; void main(){ gl_Position = vec4(a,0.,1.); }'));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, frag));
    gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    gl.useProgram(pr);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const U = (n) => gl.getUniformLocation(pr, n);
    const hex = (h) => [1, 3, 5].map((i) => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2));
    gl.uniform2f(U('uRes'), size, size); gl.uniform1f(U('uSS'), ss);
    gl.uniform3f(U('uRot'), ...rot.map((d) => d * Math.PI / 180)); gl.uniform1f(U('uScale'), scale);
    gl.uniform2f(U('uOff'), ...off); gl.uniform1f(U('uBg'), bg); gl.uniform3f(U('uCol'), ...hex(col));
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.SCISSOR_TEST);
    const T = 64;
    for (let y = 0; y < size; y += T) for (let x = 0; x < size; x += T) {
      gl.scissor(x, y, T, T); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.finish();
      await new Promise((r) => setTimeout(r, 0));
    }
    return c.toDataURL('image/png');
  }, { frag, size: +size, ss: +ss, rot: [+roll, +yaw, +pitch], scale: +scale, off: [+ox, +oy], bg: +bg, col });
  fs.writeFileSync(out, Buffer.from(url.split(',')[1], 'base64'));
  console.log('wrote', out, (Date.now() - t0) / 1000 + 's');
  await b.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
