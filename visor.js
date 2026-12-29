// Visualizador 3D em WebGL puro: gira, aproxima e mostra as camadas da impressão.
const VS = 'attribute vec3 p;attribute vec3 n;uniform mat4 m;uniform mat3 r;varying vec3 vn;varying float vz;void main(){vn=r*n;vz=p.z;gl_Position=m*vec4(p,1.);}';
const FS = 'precision highp float;varying vec3 vn;varying float vz;uniform vec3 c;uniform float h;void main(){vec3 n=normalize(vn);float d=max(dot(n,normalize(vec3(-.45,.75,.65))),0.);float e=max(dot(n,normalize(vec3(.8,-.1,.35))),0.);float s=pow(max(dot(n,normalize(vec3(-.3,.5,1.))),0.),28.);float f=abs(fract(vz/h)-.5)*2.;float k=mix(1.,.9+.1*f,step(abs(n.y),.93));gl_FragColor=vec4((c*(.4+.62*d+.2*e)+vec3(.13*s))*k,1.);}';
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
export function visor(tela, { pos, dim }, cor = '#2F6FDE', { girar = true } = {}) {
  const gl = tela.getContext('webgl', { alpha: true, antialias: true, preserveDrawingBuffer: true }); if (!gl) return null;
  const pr = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(pr, x); }
  gl.linkProgram(pr); gl.useProgram(pr); const u = (n) => gl.getUniformLocation(pr, n), U = { m: u('m'), r: u('r'), c: u('c'), h: u('h') };
  const nor = new Int8Array((pos.length / 3) * 4);
  for (let i = 0, k = 0; i < pos.length; i += 9) {
    const ax = pos[i + 3] - pos[i], ay = pos[i + 4] - pos[i + 1], az = pos[i + 5] - pos[i + 2], bx = pos[i + 6] - pos[i], by = pos[i + 7] - pos[i + 1], bz = pos[i + 8] - pos[i + 2];
    const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = Math.hypot(x, y, z) || 1;
    for (let j = 0; j < 3; j++, k += 4) { nor[k] = (x / l) * 127; nor[k + 1] = (y / l) * 127; nor[k + 2] = (z / l) * 127; }
  }
  const B = [pos, nor].map((d) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); return b; });
  [['p', gl.FLOAT, false, 0], ['n', gl.BYTE, true, 4]].forEach(([n, t, nm, st], i) => { const a = gl.getAttribLocation(pr, n); gl.bindBuffer(gl.ARRAY_BUFFER, B[i]); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 3, t, nm, st, 0); });
  gl.enable(gl.DEPTH_TEST);
  const raio = Math.hypot(...dim) / 2 || 1; let yaw = -.65, pit = .42, zoom = 1, atual = cor, solto = girar && !matchMedia('(prefers-reduced-motion: reduce)').matches, vivo = true, sujo = true, t0 = 0;
  function pintar(w, h) {
    gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pit), sp = Math.sin(pit); // mundo com z para cima; câmera olha -z
    const X = [cy, sy, 0], Y = [sy * -sp, cy * sp, cp], Z = [sy * cp, -cy * cp, sp], f = 1 / Math.tan(.26), asp = w / h, d = (raio / Math.sin(.26)) * 1.02 / zoom / Math.min(1, asp), nr = Math.max(d - raio * 1.4, raio * .02), fr = d + raio * 1.4, q = dim[2] / 2;
    const a = f / asp, z1 = (fr + nr) / (nr - fr), z2 = (2 * fr * nr) / (nr - fr), t = [X, Y, Z].map((v) => -v[2] * q);
    gl.uniformMatrix4fv(U.m, false, [X[0] * a, Y[0] * f, Z[0] * z1, -Z[0], X[1] * a, Y[1] * f, Z[1] * z1, -Z[1], X[2] * a, Y[2] * f, Z[2] * z1, -Z[2], t[0] * a, t[1] * f, (t[2] - d) * z1 + z2, d - t[2]]);
    gl.uniformMatrix3fv(U.r, false, [X[0], Y[0], Z[0], X[1], Y[1], Z[1], X[2], Y[2], Z[2]]); gl.uniform3fv(U.c, rgb(atual)); gl.uniform1f(U.h, Math.max(dim[2] / 70, .2)); gl.drawArrays(gl.TRIANGLES, 0, pos.length / 3);
  }
  (function q(t) { if (!vivo) return; if (solto) { yaw += Math.min(50, t - t0 || 0) * .00045; sujo = true; } t0 = t; const k = Math.min(2, devicePixelRatio || 1), w = Math.round(tela.clientWidth * k), h = Math.round(tela.clientHeight * k); if (w && h && (tela.width !== w || tela.height !== h)) { tela.width = w; tela.height = h; sujo = true; } if (sujo && w) { pintar(w, h); sujo = false; } requestAnimationFrame(q); })(0);
  const ded = new Map(); let dist = 0; const mexe = (z) => { zoom = Math.max(.6, Math.min(5, z)); sujo = true; };
  tela.onpointerdown = (e) => { tela.setPointerCapture(e.pointerId); ded.set(e.pointerId, [e.clientX, e.clientY]); solto = false; dist = 0; };
  tela.onpointermove = (e) => { const a = ded.get(e.pointerId); if (!a) return; if (ded.size === 1) { yaw += (e.clientX - a[0]) * .01; pit = Math.max(-1.5, Math.min(1.5, pit + (e.clientY - a[1]) * .01)); sujo = true; } ded.set(e.pointerId, [e.clientX, e.clientY]); if (ded.size === 2) { const [p, q] = [...ded.values()], n = Math.hypot(p[0] - q[0], p[1] - q[1]); if (dist) mexe(zoom * n / dist); dist = n; } };
  tela.onpointerup = tela.onpointercancel = (e) => { ded.delete(e.pointerId); dist = 0; };
  tela.addEventListener('wheel', (e) => { e.preventDefault(); solto = false; mexe(zoom * Math.exp(-e.deltaY * .0012)); }, { passive: false });
  tela.onkeydown = (e) => { const k = { ArrowLeft: [-.15, 0], ArrowRight: [.15, 0], ArrowUp: [0, .12], ArrowDown: [0, -.12] }[e.key]; if (k) { yaw += k[0]; pit = Math.max(-1.5, Math.min(1.5, pit + k[1])); } else if (e.key === '+' || e.key === '=') mexe(zoom * 1.15); else if (e.key === '-') mexe(zoom / 1.15); else return; e.preventDefault(); solto = false; sujo = true; };
  return {
    girar(dx, dy) { yaw += dx * .01; pit = Math.max(-1.5, Math.min(1.5, pit + dy * .01)); sujo = true; },
    cor(c) { atual = c; sujo = true; },
    foto(w, h) { const o = document.createElement('canvas'); o.width = w; o.height = h; const a = [tela.width, tela.height]; tela.width = w; tela.height = h; pintar(w, h); o.getContext('2d').drawImage(tela, 0, 0); [tela.width, tela.height] = a; sujo = true; return o; },
    fechar() { vivo = false; B.forEach((b) => gl.deleteBuffer(b)); gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
}
// Foto do modelo sem mostrar o visualizador na tela.
export function fotografar(malha, cor, w, h) { const v = visor(document.createElement('canvas'), malha, cor, { girar: false }); if (!v) return null; const f = v.foto(w, h); v.fechar(); return f; }
