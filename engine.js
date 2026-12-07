// 核心 WebGL2 引擎：HDR 浮点缓冲、7 级 Bloom 泛光、相机与数学工具
export const TAU = Math.PI * 2;

export function mulberry32(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
export const easeInOutCubic = (t) => {
  t = clamp(t, 0, 1);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};

export const mat4 = {
  perspective(fovDeg, aspect, near, far, out = new Float32Array(16)) {
    const f = 1 / Math.tan((fovDeg * Math.PI) / 360);
    out.fill(0);
    out[0] = f / Math.max(aspect, 0.001);
    out[5] = f;
    out[10] = (far + near) / (near - far);
    out[11] = -1;
    out[14] = (2 * far * near) / (near - far);
    return out;
  },
  lookAt(eye, target, up = [0, 1, 0], out = new Float32Array(16)) {
    let zx = eye[0] - target[0];
    let zy = eye[1] - target[1];
    let zz = eye[2] - target[2];
    let len = Math.hypot(zx, zy, zz) || 1;
    zx /= len; zy /= len; zz /= len;

    let xx = up[1] * zz - up[2] * zy;
    let xy = up[2] * zx - up[0] * zz;
    let xz = up[0] * zy - up[1] * zx;
    len = Math.hypot(xx, xy, xz) || 1;
    xx /= len; xy /= len; xz /= len;

    const yx = zy * xz - zz * xy;
    const yy = zz * xx - zx * xz;
    const yz = zx * xy - zy * xx;

    out[0] = xx; out[4] = xy; out[8] = xz; out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
    out[1] = yx; out[5] = yy; out[9] = yz; out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
    out[2] = zx; out[6] = zy; out[10] = zz; out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
    out[3] = 0; out[7] = 0; out[11] = 0; out[15] = 1;
    return out;
  },
  multiply(a, b, out = new Float32Array(16)) {
    const res = out === a || out === b ? new Float32Array(16) : out;
    for (let c = 0; c < 4; c++) {
      const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
      res[c * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
      res[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
      res[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
      res[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
    }
    if (res !== out) out.set(res);
    return out;
  },
};

export function createProgram(gl, vsSource, fsSource) {
  const compile = (type, src) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw new Error(`Shader 编译失败:\n${log}`);
    }
    return shader;
  };
  const vs = compile(gl.VERTEX_SHADER, vsSource);
  const fs = compile(gl.FRAGMENT_SHADER, fsSource);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    throw new Error(`Program 链接失败:\n${gl.getProgramInfoLog(prog)}`);
  }
  const uniforms = {};
  const count = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i++) {
    const info = gl.getActiveUniform(prog, i);
    if (info) uniforms[info.name] = gl.getUniformLocation(prog, info.name);
  }
  return { program: prog, uniforms };
}

export function createCamera({ fov = 38, near = 0.05, far = 400 } = {}) {
  const eye = [0, 3.6, 12.5];
  const target = [0, 1.8, 0];
  const up = [0, 1, 0];
  const view = new Float32Array(16);
  const proj = new Float32Array(16);
  const viewProj = new Float32Array(16);

  return {
    fov,
    near,
    far,
    eye,
    target,
    up,
    view,
    proj,
    viewProj,
    update(aspect) {
      mat4.perspective(this.fov, aspect, this.near, this.far, proj);
      mat4.lookAt(this.eye, this.target, this.up, view);
      mat4.multiply(proj, view, viewProj);
    },
  };
}

export function createRenderer(gl, { bloomLevels = 7 } = {}) {
  const extFloat = gl.getExtension("EXT_color_buffer_float");
  gl.getExtension("OES_texture_float_linear");
  const useFloat = Boolean(extFloat);

  const quadVAO = gl.createVertexArray();
  gl.bindVertexArray(quadVAO);
  const qb = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, qb);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);

  const quadVS = `#version 300 es
  layout(location = 0) in vec2 aPos;
  out vec2 vUv;
  void main() {
    vUv = aPos * 0.5 + 0.5;
    gl_Position = vec4(aPos, 0.0, 1.0);
  }`;

  const prefilterFS = `#version 300 es
  precision highp float;
  in vec2 vUv;
  uniform sampler2D uTex;
  uniform vec2 uTexel;
  uniform float uThreshold;
  out vec4 fragColor;
  vec3 softThreshold(vec3 c) {
    float br = max(c.r, max(c.g, c.b));
    float knee = uThreshold * 0.55;
    float soft = br - uThreshold + knee;
    soft = clamp(soft, 0.0, 2.0 * knee);
    soft = soft * soft / (4.0 * knee + 1e-4);
    float contrib = max(soft, br - uThreshold) / max(br, 1e-4);
    return c * clamp(contrib, 0.0, 1.0);
  }
  void main() {
    vec3 c = texture(uTex, vUv).rgb * 0.4;
    c += texture(uTex, vUv + vec2(uTexel.x, uTexel.y)).rgb * 0.15;
    c += texture(uTex, vUv + vec2(-uTexel.x, uTexel.y)).rgb * 0.15;
    c += texture(uTex, vUv + vec2(uTexel.x, -uTexel.y)).rgb * 0.15;
    c += texture(uTex, vUv + vec2(-uTexel.x, -uTexel.y)).rgb * 0.15;
    fragColor = vec4(softThreshold(c), 1.0);
  }`;

  const downsampleFS = `#version 300 es
  precision highp float;
  in vec2 vUv;
  uniform sampler2D uTex;
  uniform vec2 uTexel;
  out vec4 fragColor;
  void main() {
    vec3 a = texture(uTex, vUv + uTexel * vec2(-1.0, -1.0)).rgb;
    vec3 b = texture(uTex, vUv + uTexel * vec2( 1.0, -1.0)).rgb;
    vec3 c = texture(uTex, vUv + uTexel * vec2(-1.0,  1.0)).rgb;
    vec3 d = texture(uTex, vUv + uTexel * vec2( 1.0,  1.0)).rgb;
    vec3 e = texture(uTex, vUv).rgb;
    vec3 f = texture(uTex, vUv + uTexel * vec2(-2.0,  0.0)).rgb;
    vec3 g = texture(uTex, vUv + uTexel * vec2( 2.0,  0.0)).rgb;
    vec3 h = texture(uTex, vUv + uTexel * vec2( 0.0, -2.0)).rgb;
    vec3 i = texture(uTex, vUv + uTexel * vec2( 0.0,  2.0)).rgb;
    fragColor = vec4(e * 0.25 + (a + b + c + d) * 0.125 + (f + g + h + i) * 0.0625, 1.0);
  }`;

  const upsampleFS = `#version 300 es
  precision highp float;
  in vec2 vUv;
  uniform sampler2D uTex;
  uniform vec2 uTexel;
  uniform float uWeight;
  out vec4 fragColor;
  void main() {
    vec3 c = texture(uTex, vUv).rgb * 4.0;
    c += (texture(uTex, vUv + vec2(-uTexel.x, 0.0)).rgb +
          texture(uTex, vUv + vec2( uTexel.x, 0.0)).rgb +
          texture(uTex, vUv + vec2(0.0, -uTexel.y)).rgb +
          texture(uTex, vUv + vec2(0.0,  uTexel.y)).rgb) * 2.0;
    c += (texture(uTex, vUv + vec2(-uTexel.x, -uTexel.y)).rgb +
          texture(uTex, vUv + vec2( uTexel.x, -uTexel.y)).rgb +
          texture(uTex, vUv + vec2(-uTexel.x,  uTexel.y)).rgb +
          texture(uTex, vUv + vec2( uTexel.x,  uTexel.y)).rgb);
    fragColor = vec4(c * (1.0 / 16.0) * uWeight, 1.0);
  }`;

  const compositeFS = `#version 300 es
  precision highp float;
  in vec2 vUv;
  uniform sampler2D uScene;
  uniform sampler2D uBloom;
  uniform float uBloomStrength;
  uniform float uExposure;
  out vec4 fragColor;
  vec3 aces(vec3 x) {
    return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
  }
  void main() {
    vec3 hdr = texture(uScene, vUv).rgb;
    vec3 bloom = texture(uBloom, vUv).rgb;
    vec3 col = hdr + bloom * uBloomStrength;
    vec2 p = vUv * 2.0 - 1.0;
    float vig = 1.0 - dot(p * vec2(0.7, 0.85), p * vec2(0.7, 0.85)) * 0.18;
    col *= clamp(vig, 0.65, 1.0);
    col = aces(col * uExposure);
    col = pow(col, vec3(1.0 / 2.2));
    fragColor = vec4(col, 1.0);
  }`;

  const prefilterProg = createProgram(gl, quadVS, prefilterFS);
  const downsampleProg = createProgram(gl, quadVS, downsampleFS);
  const upsampleProg = createProgram(gl, quadVS, upsampleFS);
  const compositeProg = createProgram(gl, quadVS, compositeFS);

  let width = 1;
  let height = 1;
  let sceneFBO = null;
  let sceneTex = null;
  let mips = [];

  function makeTex(w, h) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      useFloat ? gl.RGBA16F : gl.RGBA8,
      w,
      h,
      0,
      gl.RGBA,
      useFloat ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE,
      null
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }

  function resize(w, h) {
    w = Math.max(2, w | 0);
    h = Math.max(2, h | 0);
    if (w === width && h === height && sceneFBO) return;
    width = w;
    height = h;
    if (sceneFBO) gl.deleteFramebuffer(sceneFBO);
    if (sceneTex) gl.deleteTexture(sceneTex);
    for (const m of mips) {
      gl.deleteFramebuffer(m.fbo);
      gl.deleteTexture(m.tex);
    }
    mips = [];

    sceneTex = makeTex(w, h);
    sceneFBO = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, sceneFBO);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sceneTex, 0);

    let mw = w;
    let mh = h;
    for (let i = 0; i < bloomLevels; i++) {
      mw = Math.max(2, (mw / 2) | 0);
      mh = Math.max(2, (mh / 2) | 0);
      const tex = makeTex(mw, mh);
      const fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      mips.push({ w: mw, h: mh, tex, fbo });
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  function beginScene() {
    gl.bindFramebuffer(gl.FRAMEBUFFER, sceneFBO);
    gl.viewport(0, 0, width, height);
    gl.clearColor(0.001, 0.0008, 0.0005, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  function endScene({ bloomStrength = 0.65, bloomThreshold = 0.72, exposure = 1.05 } = {}) {
    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(quadVAO);

    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, mips[0].fbo);
    gl.viewport(0, 0, mips[0].w, mips[0].h);
    gl.useProgram(prefilterProg.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, sceneTex);
    gl.uniform1i(prefilterProg.uniforms.uTex, 0);
    gl.uniform2f(prefilterProg.uniforms.uTexel, 1 / width, 1 / height);
    gl.uniform1f(prefilterProg.uniforms.uThreshold, bloomThreshold);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    gl.useProgram(downsampleProg.program);
    for (let i = 1; i < mips.length; i++) {
      const prev = mips[i - 1];
      const curr = mips[i];
      gl.bindFramebuffer(gl.FRAMEBUFFER, curr.fbo);
      gl.viewport(0, 0, curr.w, curr.h);
      gl.bindTexture(gl.TEXTURE_2D, prev.tex);
      gl.uniform1i(downsampleProg.uniforms.uTex, 0);
      gl.uniform2f(downsampleProg.uniforms.uTexel, 1 / prev.w, 1 / prev.h);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(upsampleProg.program);
    for (let i = mips.length - 1; i > 0; i--) {
      const src = mips[i];
      const dst = mips[i - 1];
      gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fbo);
      gl.viewport(0, 0, dst.w, dst.h);
      gl.bindTexture(gl.TEXTURE_2D, src.tex);
      gl.uniform1i(upsampleProg.uniforms.uTex, 0);
      gl.uniform2f(upsampleProg.uniforms.uTexel, 1 / src.w, 1 / src.h);
      gl.uniform1f(upsampleProg.uniforms.uWeight, 0.85);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    gl.useProgram(compositeProg.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, sceneTex);
    gl.uniform1i(compositeProg.uniforms.uScene, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, mips[0].tex);
    gl.uniform1i(compositeProg.uniforms.uBloom, 1);
    gl.uniform1f(compositeProg.uniforms.uBloomStrength, bloomStrength);
    gl.uniform1f(compositeProg.uniforms.uExposure, exposure);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
  }

  return { resize, beginScene, endScene };
}
