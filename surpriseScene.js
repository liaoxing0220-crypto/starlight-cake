// 星光背景、流光彗星轨迹、双层粒子奶油蛋糕（托盘蕾丝/珍珠/贝壳/六齿螺旋挤花/草莓/数字蜡烛）
import {
  TAU,
  clamp,
  createProgram,
  easeInOutCubic,
  lerp,
  mulberry32,
  smoothstep,
} from "./engine.js";

// ---------------------------------------------------------------------------
// 1. 星光背景：深黑夜空 + 水平香槟金银河星云光带 + 满屏柔和星尘
// ---------------------------------------------------------------------------
export class StarlightBackdrop {
  constructor(gl, seed = 2026) {
    this.gl = gl;
    const rand = mulberry32(seed);

    this.skyVAO = gl.createVertexArray();
    gl.bindVertexArray(this.skyVAO);
    const qb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, qb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    this.skyProg = createProgram(
      gl,
      `#version 300 es
      layout(location = 0) in vec2 aPos;
      out vec2 vUv;
      void main() {
        vUv = aPos * 0.5 + 0.5;
        gl_Position = vec4(aPos, 0.0, 1.0);
      }`,
      `#version 300 es
      precision highp float;
      in vec2 vUv;
      uniform float uTime;
      out vec4 fragColor;

      float hash(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = p * 2.04 + vec2(1.7, 9.2);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        // 精致细长的香槟金色水平银河光带（深黑底色对比更高级）
        float dy = vUv.y - 0.65;
        float band = exp(-dy * dy * 64.0);
        float wideGlow = exp(-dy * dy * 9.0);
        float cloud = fbm(vec2(vUv.x * 4.2 + uTime * 0.012, vUv.y * 5.0));

        vec3 base = vec3(0.0005, 0.0004, 0.0003);
        vec3 amber = vec3(0.022, 0.014, 0.005);
        vec3 deepGold = vec3(0.008, 0.005, 0.002);
        vec3 col = base + amber * band * (0.55 + 0.85 * cloud) + deepGold * wideGlow * (0.35 + 0.5 * cloud);
        fragColor = vec4(col, 1.0);
      }`
    );

    // 1600 颗宇宙空间星尘（前 2 秒会有向中心坍缩的光晕感）
    this.starCount = 1600;
    const pos = new Float32Array(this.starCount * 3);
    const meta = new Float32Array(this.starCount * 4);
    for (let i = 0; i < this.starCount; i++) {
      const r = 4.5 + rand() * 34.0;
      const a = rand() * TAU;
      const y = (rand() - 0.35) * 20.0;
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = Math.sin(a) * r - 4.0;
      meta[i * 4] = 1.4 + Math.pow(rand(), 3.0) * 6.5;
      meta[i * 4 + 1] = rand() * TAU;
      meta[i * 4 + 2] = 0.55 + rand() * 0.65;
      meta[i * 4 + 3] = rand();
    }

    this.starVAO = gl.createVertexArray();
    gl.bindVertexArray(this.starVAO);
    const pb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, pb);
    gl.bufferData(gl.ARRAY_BUFFER, pos, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

    const mb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, mb);
    gl.bufferData(gl.ARRAY_BUFFER, meta, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    this.starProg = createProgram(
      gl,
      `#version 300 es
      layout(location = 0) in vec3 aPos;
      layout(location = 1) in vec4 aMeta;
      uniform mat4 uViewProj;
      uniform float uTime;
      out float vAlpha;
      out float vWarm;
      void main() {
        vec3 p = aPos;
        p.x += sin(uTime * 0.12 + aMeta.y) * 0.25;
        p.y += cos(uTime * 0.10 + aMeta.y) * 0.18;
        gl_Position = uViewProj * vec4(p, 1.0);
        float tw = 0.55 + 0.45 * sin(uTime * (1.4 + aMeta.w * 2.2) + aMeta.y);
        vAlpha = tw * aMeta.z;
        vWarm = aMeta.w;
        gl_PointSize = clamp((aMeta.x * 16.0) / max(gl_Position.w, 1.0), 1.4, 9.0);
      }`,
      `#version 300 es
      precision highp float;
      in float vAlpha;
      in float vWarm;
      out vec4 fragColor;
      void main() {
        vec2 d = gl_PointCoord * 2.0 - 1.0;
        float r2 = dot(d, d);
        if (r2 > 1.0) discard;
        float g = exp(-r2 * 4.0);
        vec3 col = mix(vec3(0.92, 0.85, 0.72), vec3(1.15, 0.96, 0.65), vWarm);
        fragColor = vec4(col * g, g * vAlpha);
      }`
    );
  }

  draw(camera, time) {
    const gl = this.gl;
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.skyVAO);
    gl.useProgram(this.skyProg.program);
    gl.uniform1f(this.skyProg.uniforms.uTime, time);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.bindVertexArray(this.starVAO);
    gl.useProgram(this.starProg.program);
    gl.uniformMatrix4fv(this.starProg.uniforms.uViewProj, false, camera.viewProj);
    gl.uniform1f(this.starProg.uniforms.uTime, time);
    gl.drawArrays(gl.POINTS, 0, this.starCount);
    gl.bindVertexArray(null);
  }
}

// ---------------------------------------------------------------------------
// 2. 蛋糕粒子几何生成器（1:1 复刻视频里展示的 surpriseScene.js > buildCake 架构）
// ---------------------------------------------------------------------------
const CREAM = [1.0, 0.94, 0.84];
const GOLD = [1.15, 0.92, 0.56];
const PLATE_COL = [0.95, 0.90, 0.80];
const BERRY = [0.92, 0.16, 0.24];
const BERRY_SEED = [1.05, 0.88, 0.45];
const LEAF = [0.42, 0.56, 0.34];

function sampleDigitGlyphs(text, rng) {
  const clean = (text || "25").trim().slice(0, 5) || "25";
  const w = 520;
  const h = 220;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  ctx.clearRect(0, 0, w, h);

  const fontSize = clean.length <= 2 ? 155 : clean.length === 3 ? 128 : 104;
  ctx.font = `700 ${fontSize}px "Georgia", "Times New Roman", serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#ffffff";
  ctx.fillText(clean, w / 2, h / 2);

  const img = ctx.getImageData(0, 0, w, h).data;
  const points = [];
  let minX = w, maxX = 0, minY = h, maxY = 0;

  for (let y = 0; y < h; y += 3) {
    for (let x = 0; x < w; x += 3) {
      const a = img[(y * w + x) * 4 + 3];
      if (a > 75) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        points.push({ x, y, a: a / 255 });
      }
    }
  }

  const heightPx = Math.max(1, maxY - minY);
  const scale = 0.96 / heightPx;
  const cx = (minX + maxX) * 0.5;

  // 自动识别每个独立字符顶部的蜡烛芯位置，用来摆放火焰
  const flameAnchors = [];
  let inSegment = false;
  let segMinY = h;
  let segXSum = 0;
  let segCount = 0;
  for (let x = Math.max(0, minX - 2); x <= Math.min(w - 1, maxX + 2); x++) {
    let colTop = h;
    for (let y = minY; y <= maxY; y++) {
      if (img[(y * w + x) * 4 + 3] > 110) {
        colTop = y;
        break;
      }
    }
    if (colTop < h) {
      if (!inSegment) {
        inSegment = true;
        segMinY = colTop;
        segXSum = x;
        segCount = 1;
      } else {
        if (colTop < segMinY) {
          segMinY = colTop;
          segXSum = x;
          segCount = 1;
        } else if (colTop <= segMinY + 4) {
          segXSum += x;
          segCount++;
        }
      }
    } else if (inSegment) {
      const fx = (segXSum / segCount - cx) * scale;
      const fy = (maxY - segMinY) * scale;
      flameAnchors.push([fx, fy]);
      inSegment = false;
    }
  }
  if (inSegment) {
    flameAnchors.push([(segXSum / segCount - cx) * scale, (maxY - segMinY) * scale]);
  }

  const pts = [];
  for (const p of points) {
    // 为 3D 数字蜡烛厚度前后各加两层粒子
    for (const dz of [-0.045, 0, 0.045]) {
      pts.push({
        x: (p.x - cx) * scale + (rng() - 0.5) * 0.015,
        y: (maxY - p.y) * scale + (rng() - 0.5) * 0.015,
        z: dz + (rng() - 0.5) * 0.025,
        bright: dz === 0 ? 1.05 : 0.82,
      });
    }
  }

  return { pts, flameAnchors };
}

export function buildCake(gl, { digits = "25", seed = 1126 } = {}) {
  const rng = mulberry32(seed);
  const rand = (lo, hi) => lo + rng() * (hi - lo);

  const P = []; // target position (x,y,z)
  const S = []; // start position (x,y,z)
  const C = []; // color (r,g,b)
  const Z = []; // size
  const D = []; // delay (0..1)
  const N = []; // normal (nx,ny,nz)

  const TL = {
    PLATE: [0.00, 0.24],
    TIER1: [0.16, 0.58],
    TIER2: [0.50, 0.82],
    CANDLE: [0.78, 0.96],
  };

  const wrapA = (a) => ((a % TAU) + TAU) % TAU;
  const sweepTime = (win, u) => lerp(win[0], win[1], clamp(u, 0, 1));
  const mul = (c, m) => [c[0] * m, c[1] * m, c[2] * m];
  const cyl = (a, y, r) => [Math.cos(a) * r, y, Math.sin(a) * r];
  const out = (a, up = 0) => [Math.cos(a), up, Math.sin(a)];

  // 连续的彗星螺旋飞行曲线（0..1 覆盖 托盘 -> 第一层 -> 第二层 -> 顶部蜡烛）
  const cometAt = (tNorm) => {
    const t = clamp(tNorm, 0, 1);
    if (t < TL.PLATE[1]) {
      const u = clamp((t - TL.PLATE[0]) / (TL.PLATE[1] - TL.PLATE[0]), 0, 1);
      const a = u * TAU * 1.25;
      const r = lerp(0.2, 3.88, smoothstep(0.0, 0.28, u));
      const y = lerp(1.85, 0.06, smoothstep(0.0, 0.28, u));
      return [Math.cos(a) * r, y, Math.sin(a) * r];
    }
    if (t < TL.TIER1[1]) {
      const u = clamp((t - TL.TIER1[0]) / (TL.TIER1[1] - TL.TIER1[0]), 0, 1);
      const a = u * TAU * 2.5 + 1.25 * TAU;
      const r = lerp(3.4, 2.86, smoothstep(0.0, 0.18, u));
      const y = lerp(0.08, 1.72, u);
      return [Math.cos(a) * r, y, Math.sin(a) * r];
    }
    if (t < TL.TIER2[1]) {
      const u = clamp((t - TL.TIER2[0]) / (TL.TIER2[1] - TL.TIER2[0]), 0, 1);
      const a = u * TAU * 2.0 + 3.75 * TAU;
      const r = lerp(2.6, 1.88, smoothstep(0.0, 0.22, u));
      const y = lerp(1.72, 3.04, u);
      return [Math.cos(a) * r, y, Math.sin(a) * r];
    }
    const u = clamp((t - TL.CANDLE[0]) / (1.0 - TL.CANDLE[0]), 0, 1);
    const a = u * TAU * 1.6 + 5.75 * TAU;
    const r = lerp(1.65, 0.12, smoothstep(0.0, 0.75, u));
    const y = lerp(3.05, 4.45, u);
    return [Math.cos(a) * r, y, Math.sin(a) * r];
  };

  const randDir = () => {
    const u = rng() * TAU;
    const z = rng() * 2 - 1;
    const r = Math.sqrt(Math.max(0, 1 - z * z));
    return [Math.cos(u) * r, z, Math.sin(u) * r];
  };

  const add = (x, y, z, col, size, delay, norm = [0, 1, 0], start = null) => {
    P.push(x, y, z);
    C.push(col[0], col[1], col[2]);
    Z.push(size);
    D.push(delay);
    const l = Math.hypot(norm[0], norm[1], norm[2]) || 1;
    N.push(norm[0] / l, norm[1] / l, norm[2] / l);
    if (start) {
      S.push(start[0], start[1], start[2]);
    } else {
      // 从彗星掠过这位置时的轨迹点甩出，再微散开一点
      const cPos = cometAt(delay + 0.025);
      const j = randDir();
      const spread = 0.16 + rng() * 0.34;
      S.push(cPos[0] + j[0] * spread, cPos[1] + j[1] * spread, cPos[2] + j[2] * spread);
    }
  };

  // 一颗珍珠：球面上散点，朝上朝前亮一点
  const bead = (cx, cy, cz, r, cnt, m, delay) => {
    for (let j = 0; j < cnt; j++) {
      const v = randDir();
      const shade = 0.68 + 0.42 * Math.max(0, v[1] * 0.7 + v[2] * 0.5);
      add(cx + v[0] * r, cy + v[1] * r, cz + v[2] * r, mul(CREAM, m * shade), 0.75 + rng() * 0.5, delay, v);
    }
  };

  // 一个小贝壳（裙边用）：沿切线拉长的水滴形鼓包
  const shell = (ac, R, y, len, w, cnt, m, delay) => {
    for (let j = 0; j < cnt; j++) {
      const u = rand(-1, 1);
      const p = rand(0, Math.PI);
      const ww = w * Math.sqrt(Math.max(0, 1 - u * u)) * (u < 0 ? 1 : 0.5 + 0.5 * (1 - u));
      const a = ac + (u * len) / R;
      const ridge = 0.8 + 0.2 * Math.sin(u * 9 + p * 3);
      add(
        ...cyl(a, y + Math.sin(p) * ww, R + Math.cos(p) * ww * 0.85),
        mul(CREAM, m * ridge),
        0.72 + rng() * 0.45,
        delay,
        out(a, Math.sin(p))
      );
    }
  };

  // 一朵尖顶螺旋挤花（像冰淇淋顶）：一根细「绳」盘着往上绕，表面有六齿花嘴挤出的肋条
  const swirl = (cx, cy, cz, rb, h, cnt, m, delay) => {
    const turns = 2.6;
    for (let j = 0; j < cnt; j++) {
      const t = 1 - Math.sqrt(rng()); // 底下粗、点多，越往上越细
      const ang = t * turns * TAU;
      const rr = rb * Math.pow(1 - t, 0.85);
      const tube = (0.075 + (1 - 0.7 * t) * rb) * 0.24;
      const p = rng() * TAU;
      const ridge = 0.78 + 0.22 * Math.cos(p * 6);
      const ox = Math.cos(ang) * (rr + Math.cos(p) * tube);
      const oz = Math.sin(ang) * (rr + Math.cos(p) * tube);
      const y = cy + t * h + Math.sin(p) * tube * 0.8;
      add(
        cx + ox,
        y,
        cz + oz,
        mul(CREAM, m * ridge * (0.8 + 0.25 * t)),
        0.78 + rng() * 0.48,
        delay,
        [Math.cos(ang), 0.65, Math.sin(ang)]
      );
    }
  };

  // 颗粒草莓：圆锥果体 + 浅金籽点 + 顶部小绿叶萼
  const strawberry = (cx, cy, cz, s, delay) => {
    for (let j = 0; j < 130; j++) {
      const t = Math.pow(rng(), 0.68); // 0=底, 1=尖
      const a = rng() * TAU;
      const r = s * 0.48 * Math.sin(t * Math.PI * 0.88 + 0.25) * (1 - t * 0.55);
      const y = cy + t * s * 0.95;
      const isSeed = rng() < 0.08;
      add(
        cx + Math.cos(a) * r,
        y,
        cz + Math.sin(a) * r,
        isSeed ? BERRY_SEED : mul(BERRY, 0.72 + 0.38 * (1 - t * 0.3)),
        isSeed ? 0.85 : 0.92 + rng() * 0.4,
        delay,
        [Math.cos(a), 0.3, Math.sin(a)]
      );
    }
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * TAU + 0.3;
      for (let j = 0; j < 7; j++) {
        const u = j / 6;
        add(
          cx + Math.cos(a) * u * s * 0.36,
          cy + 0.02 + Math.sin(u * Math.PI) * 0.03,
          cz + Math.sin(a) * u * s * 0.36,
          LEAF,
          0.75,
          delay
        );
      }
    }
  };

  // -------------------------------------------------------------------------
  // 1. 托盘：淡淡底盘、两道细圈、波浪蕾丝花边
  const PLATE_R = 3.65;
  const plateD = (a) => sweepTime(TL.PLATE, wrapA(a) / TAU);

  for (let i = 0; i < 3200; i++) {
    const a = rng() * TAU;
    const r = Math.sqrt(rand(0.08, 1.0)) * 3.22;
    add(...cyl(a, rand(-0.015, 0.015), r), mul(PLATE_COL, 0.55 + 0.35 * (r / 3.3)), 0.78, plateD(a));
  }
  for (const [r, m] of [[3.28, 1.25], [3.48, 1.15]]) {
    const cnt = Math.floor(r * 190);
    for (let i = 0; i < cnt; i++) {
      const a = (i / cnt) * TAU;
      add(...cyl(a, rand(-0.01, 0.01), r + rand(-0.015, 0.015)), mul(PLATE_COL, m), 1.05, plateD(a));
    }
  }
  for (let i = 0; i < 3400; i++) {
    const a = rng() * TAU;
    const sc = Math.abs(Math.sin(a * 18));
    const r = PLATE_R - 0.07 + Math.pow(sc, 0.6) * 0.22 + rand(-0.018, 0.018);
    add(...cyl(a, rand(-0.015, 0.015), r), mul(PLATE_COL, 0.92 + 0.55 * sc), 0.98, plateD(a));
  }

  // -------------------------------------------------------------------------
  // 2. 第一层蛋糕（R1 = 2.65, y = 0.04 .. 1.66）
  // -------------------------------------------------------------------------
  const R1 = 2.65, Y1_0 = 0.04, Y1_1 = 1.66;
  const t1Delay = (a, yFrac) => {
    const base = yFrac * 0.6 + (wrapA(a) / TAU) * 0.4;
    return sweepTime(TL.TIER1, base);
  };

  for (let i = 0; i < 5600; i++) {
    const a = rng() * TAU;
    const yf = rng();
    const y = lerp(Y1_0, Y1_1, yf);
    const r = R1 + rand(-0.03, 0.03);
    add(...cyl(a, y, r), mul(CREAM, 0.75 + 0.48 * yf + rand(-0.08, 0.14)), 0.95 + rng() * 0.48, t1Delay(a, yf), out(a));
  }
  for (let i = 0; i < 2800; i++) {
    const a = rng() * TAU;
    const r = Math.sqrt(rng()) * R1;
    const rim = smoothstep(0.60, 1.0, r / R1);
    add(...cyl(a, Y1_1 + rand(-0.02, 0.02), r), mul(CREAM, 0.78 + 0.68 * rim), 0.98, t1Delay(a, 0.88));
  }
  // 第一层顶边高亮环
  for (let i = 0; i < 640; i++) {
    const a = (i / 640) * TAU;
    add(...cyl(a, Y1_1, R1 + rand(-0.015, 0.015)), mul(GOLD, 1.85), 1.32, t1Delay(a, 0.92), out(a, 0.5));
  }
  // 第一层底座珍珠环
  for (let i = 0; i < 42; i++) {
    const a = (i / 42) * TAU;
    bead(...cyl(a, Y1_0 + 0.08, R1 + 0.05), 0.074, 30, 1.55, t1Delay(a, 0.1));
  }
  // 8 条波浪垂挂珍珠花边（垂坠在第一层壁面）
  for (let s = 0; s < 8; s++) {
    const a0 = (s / 8) * TAU;
    const a1 = ((s + 1) / 8) * TAU;
    for (let j = 0; j < 26; j++) {
      const u = j / 25;
      const a = lerp(a0, a1, u);
      const sag = Math.sin(u * Math.PI) * 0.46;
      const y = Y1_1 - 0.16 - sag;
      bead(...cyl(a, y, R1 + 0.055), j % 4 === 0 ? 0.056 : 0.034, 20, j % 4 === 0 ? 1.75 : 1.35, t1Delay(a, 0.65));
    }
  }
  // 第一层顶缘贝壳裱花边
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * TAU;
    shell(a, R1 + 0.02, Y1_1 - 0.02, 0.19, 0.095, 48, 1.65, t1Delay(a, 0.9));
  }
  // 第一层平台上的螺旋奶油挤花 + 小草莓
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU + 0.18;
    const pos = cyl(a, Y1_1 + 0.02, 2.18);
    swirl(pos[0], pos[1], pos[2], 0.24, 0.34, 180, 1.72, t1Delay(a, 0.95));
    if (i % 2 === 0) {
      const sb = cyl(a + Math.PI / 10, Y1_1 + 0.02, 2.20);
      strawberry(sb[0], sb[1], sb[2], 0.26, t1Delay(a, 0.97));
    }
  }

  // -------------------------------------------------------------------------
  // 3. 第二层蛋糕（R2 = 1.68, y = 1.66 .. 2.96）
  // -------------------------------------------------------------------------
  const R2 = 1.68, Y2_0 = 1.66, Y2_1 = 2.96;
  const t2Delay = (a, yFrac) => sweepTime(TL.TIER2, yFrac * 0.6 + (wrapA(a) / TAU) * 0.4);

  for (let i = 0; i < 4000; i++) {
    const a = rng() * TAU;
    const yf = rng();
    const y = lerp(Y2_0, Y2_1, yf);
    const r = R2 + rand(-0.025, 0.025);
    add(...cyl(a, y, r), mul(CREAM, 0.78 + 0.50 * yf + rand(-0.08, 0.12)), 0.94 + rng() * 0.45, t2Delay(a, yf), out(a));
  }
  for (let i = 0; i < 1800; i++) {
    const a = rng() * TAU;
    const r = Math.sqrt(rng()) * R2;
    const rim = smoothstep(0.58, 1.0, r / R2);
    add(...cyl(a, Y2_1 + rand(-0.015, 0.015), r), mul(CREAM, 0.80 + 0.70 * rim), 0.96, t2Delay(a, 0.88));
  }
  for (let i = 0; i < 460; i++) {
    const a = (i / 460) * TAU;
    add(...cyl(a, Y2_1, R2 + rand(-0.012, 0.012)), mul(GOLD, 1.88), 1.32, t2Delay(a, 0.92), out(a, 0.5));
  }
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * TAU;
    bead(...cyl(a, Y2_0 + 0.07, R2 + 0.045), 0.064, 24, 1.55, t2Delay(a, 0.12));
  }
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    shell(a, R2 + 0.02, Y2_1 - 0.02, 0.16, 0.085, 44, 1.68, t2Delay(a, 0.9));
  }
  // 第二层顶圈：8 朵螺旋挤花 + 8 颗草莓交替环绕
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    const pos = cyl(a, Y2_1 + 0.02, 1.26);
    swirl(pos[0], pos[1], pos[2], 0.21, 0.30, 170, 1.75, t2Delay(a, 0.95));
    const sb = cyl(a + Math.PI / 8, Y2_1 + 0.02, 1.30);
    strawberry(sb[0], sb[1], sb[2], 0.25, t2Delay(a, 0.97));
  }

  // -------------------------------------------------------------------------
  // 4. 顶部数字蜡烛（根据 digits 动态生成粒子字体与火焰锚点）
  // -------------------------------------------------------------------------
  const { pts: digitPts, flameAnchors } = sampleDigitGlyphs(digits, rng);
  for (const dp of digitPts) {
    const u = clamp((dp.x + 0.7) / 1.4, 0, 1);
    const delay = sweepTime(TL.CANDLE, u * 0.75 + rng() * 0.2);
    add(dp.x, Y2_1 + 0.06 + dp.y, dp.z, mul(GOLD, dp.bright), 0.95 + rng() * 0.35, delay, [0, 0, 1]);
  }

  // -------------------------------------------------------------------------
  // 5. 开场聚拢的星尘云（0..2s 向心坍缩成一颗耀眼恒星，2s 之后变成彗星散开背景）
  // -------------------------------------------------------------------------
  const ambientDustCount = 900;
  for (let i = 0; i < ambientDustCount; i++) {
    const d = randDir();
    const r0 = 2.5 + rng() * 9.5;
    const r1 = 3.2 + rng() * 11.0;
    const a = rng() * TAU;
    add(
      Math.cos(a) * r1,
      rand(-0.5, 6.2),
      Math.sin(a) * r1,
      mul(GOLD, 0.55 + rng() * 0.55),
      0.7 + rng() * 0.8,
      rng() * 0.85,
      [0, 1, 0],
      [d[0] * r0, 1.8 + d[1] * r0 * 0.65, d[2] * r0]
    );
  }

  const count = P.length / 3;
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const addAttr = (loc, arr, size) => {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
  };
  addAttr(0, P, 3);
  addAttr(1, S, 3);
  addAttr(2, C, 3);
  addAttr(3, Z, 1);
  addAttr(4, D, 1);
  addAttr(5, N, 3);
  gl.bindVertexArray(null);

  const cakeProg = createProgram(
    gl,
    `#version 300 es
    layout(location = 0) in vec3 aTarget;
    layout(location = 1) in vec3 aStart;
    layout(location = 2) in vec3 aColor;
    layout(location = 3) in float aSize;
    layout(location = 4) in float aDelay;
    layout(location = 5) in vec3 aNorm;

    uniform mat4 uViewProj;
    uniform float uBuild;   // 0..1.25 彗星建造进度
    uniform float uTime;
    uniform float uRotY;
    uniform vec3 uOffset;
    out vec3 vColor;
    out float vAlpha;

    void main() {
      float t = clamp((uBuild - aDelay) / 0.16, 0.0, 1.0);
      float ease = 1.0 - pow(1.0 - t, 3.0);
      vec3 pos = mix(aStart, aTarget, ease);

      // 旋转与平移偏移（供展示与鼠标交互拖动）
      float c = cos(uRotY), s = sin(uRotY);
      pos.xz = mat2(c, -s, s, c) * pos.xz;
      pos += uOffset;

      // 朝向镜头那一面粒子略微更亮，提升立体轮廓感
      vec2 rnXZ = mat2(c, -s, s, c) * aNorm.xz;
      vec3 rotNorm = vec3(rnXZ.x, aNorm.y, rnXZ.y);
      float frontShade = 0.72 + 0.42 * max(rotNorm.z, 0.0) + 0.22 * max(rotNorm.y, 0.0);

      gl_Position = uViewProj * vec4(pos, 1.0);
      float inFlight = smoothstep(0.0, 0.15, t) * (1.0 - ease);
      float tw = 0.85 + 0.15 * sin(uTime * 3.8 + aTarget.x * 5.0 + aTarget.z * 7.0);
      vColor = aColor * frontShade * (1.0 + inFlight * 1.15);
      vAlpha = smoothstep(0.0, 0.08, t) * tw;
      gl_PointSize = clamp((aSize * 32.0 * (1.0 + inFlight * 0.55)) / max(gl_Position.w, 1.0), 1.6, 11.0);
    }`,
    `#version 300 es
    precision highp float;
    in vec3 vColor;
    in float vAlpha;
    out vec4 fragColor;
    void main() {
      if (vAlpha <= 0.005) discard;
      vec2 d = gl_PointCoord * 2.0 - 1.0;
      float r2 = dot(d, d);
      if (r2 > 1.0) discard;
      float g = exp(-r2 * 4.2);
      fragColor = vec4(vColor * g, g * vAlpha);
    }`
  );

  // -------------------------------------------------------------------------
  // 6. 数字蜡烛顶部摇曳火焰 + 开场聚拢恒星与彗星拖尾
  // -------------------------------------------------------------------------
  const flamePositions = new Float32Array(Math.max(1, flameAnchors.length) * 3);
  flameAnchors.forEach((fa, i) => {
    flamePositions[i * 3] = fa[0];
    flamePositions[i * 3 + 1] = Y2_1 + 0.09 + fa[1];
    flamePositions[i * 3 + 2] = 0;
  });

  const flameVAO = gl.createVertexArray();
  gl.bindVertexArray(flameVAO);
  const fqb = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, fqb);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-0.5, 0, 0, 1, 0.5, 0, 1, 1, -0.5, 1, 0, 0, 0.5, 1, 1, 0]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 16, 8);

  const fib = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, fib);
  gl.bufferData(gl.ARRAY_BUFFER, flamePositions, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 0, 0);
  gl.vertexAttribDivisor(2, 1);
  gl.bindVertexArray(null);

  const flameProg = createProgram(
    gl,
    `#version 300 es
    layout(location = 0) in vec2 aLocal;
    layout(location = 1) in vec2 aUv;
    layout(location = 2) in vec3 aAnchor;
    uniform mat4 uViewProj;
    uniform vec3 uCamRight;
    uniform float uTime;
    uniform float uRotY;
    uniform vec3 uOffset;
    uniform float uAlpha;
    out vec2 vUv;
    void main() {
      float flick = 0.90 + 0.14 * sin(uTime * 13.0 + aAnchor.x * 8.0) + 0.08 * cos(uTime * 21.0);
      float sway = sin(uTime * 8.0 + aAnchor.x * 5.0) * 0.025 * aLocal.y;
      vec3 base = aAnchor;
      float c = cos(uRotY), s = sin(uRotY);
      base.xz = mat2(c, -s, s, c) * base.xz;
      base += uOffset;
      vec3 world = base + uCamRight * (aLocal.x * 0.32 * uAlpha + sway) + vec3(0.0, aLocal.y * 0.56 * flick * uAlpha - 0.03, 0.0);
      vUv = aUv;
      gl_Position = uViewProj * vec4(world, 1.0);
    }`,
    `#version 300 es
    precision highp float;
    in vec2 vUv;
    uniform float uAlpha;
    out vec4 fragColor;
    void main() {
      vec2 p = vec2((vUv.x - 0.5) * 2.1, (1.0 - vUv.y) * 1.45 - 0.32);
      float pinch = mix(0.65, 1.65, clamp(p.y * 0.8 + 0.3, 0.0, 1.0));
      float d = length(vec2(p.x * pinch, p.y * 0.68));
      float core = exp(-d * d * 24.0);
      float mid = exp(-d * d * 7.5);
      float halo = exp(-length(p) * length(p) * 3.0) * 0.52;
      vec3 col = vec3(2.8, 2.2, 1.35) * core + vec3(1.4, 0.82, 0.34) * mid + vec3(1.0, 0.52, 0.18) * halo;
      fragColor = vec4(col, clamp(core + mid * 0.8 + halo, 0.0, 1.0) * uAlpha);
    }`
  );

  // 彗星流光头部 + 尾迹
  const TRAIL_LEN = 64;
  const cometData = new Float32Array(TRAIL_LEN * 4);
  const cometVAO = gl.createVertexArray();
  gl.bindVertexArray(cometVAO);
  const cometVBO = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, cometVBO);
  gl.bufferData(gl.ARRAY_BUFFER, cometData.byteLength, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);

  const cometProg = createProgram(
    gl,
    `#version 300 es
    layout(location = 0) in vec4 aPosSize;
    uniform mat4 uViewProj;
    out float vSize;
    void main() {
      vSize = aPosSize.w;
      gl_Position = uViewProj * vec4(aPosSize.xyz, 1.0);
      gl_PointSize = clamp((210.0 * aPosSize.w) / max(gl_Position.w, 1.0), 2.0, 72.0);
    }`,
    `#version 300 es
    precision highp float;
    in float vSize;
    uniform float uAlpha;
    out vec4 fragColor;
    void main() {
      if (vSize <= 0.002) discard;
      vec2 d = gl_PointCoord * 2.0 - 1.0;
      float r2 = dot(d, d);
      if (r2 > 1.0) discard;
      float core = exp(-r2 * 9.0);
      float halo = exp(-r2 * 2.2) * 0.55;
      vec3 col = vec3(2.4, 2.1, 1.65) * core + vec3(1.2, 0.92, 0.52) * halo;
      fragColor = vec4(col, (core + halo) * uAlpha);
    }`
  );

  // 开场向心坍缩粒子（0..2.1s：错落螺旋流向中心恒星）
  const implCount = 2200;
  const implSeeds = new Float32Array(implCount * 4);
  for (let i = 0; i < implCount; i++) {
    const dir = randDir();
    const dist = 2.5 + rng() * 11.5;
    implSeeds[i * 4] = dir[0] * dist;
    implSeeds[i * 4 + 1] = 1.8 + dir[1] * dist * 0.65;
    implSeeds[i * 4 + 2] = dir[2] * dist;
    implSeeds[i * 4 + 3] = rng();
  }
  const implVAO = gl.createVertexArray();
  gl.bindVertexArray(implVAO);
  const imb = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, imb);
  gl.bufferData(gl.ARRAY_BUFFER, implSeeds, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);

  const implProg = createProgram(
    gl,
    `#version 300 es
    layout(location = 0) in vec4 aSeed;
    uniform mat4 uViewProj;
    uniform float uImplode; // 0..1 向中心聚拢
    uniform float uBurst;   // 0..1 炸开消散
    uniform float uTime;
    out float vAlpha;
    void main() {
      float stagger = clamp((uImplode - aSeed.w * 0.25) / 0.75, 0.0, 1.0);
      float ease = stagger * stagger * (3.0 - 2.0 * stagger);
      float ang = (1.0 - ease) * 2.2 * (0.5 + aSeed.w);
      vec3 start = aSeed.xyz;
      start.xz = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * start.xz;
      vec3 core = vec3(0.0, 1.85, 0.0);
      vec3 p = mix(start, core, ease) + normalize(aSeed.xyz - core + vec3(0.001)) * (uBurst * uBurst * 9.0 * (0.4 + aSeed.w));
      vAlpha = (1.0 - smoothstep(0.2, 1.0, uBurst)) * (0.68 + 0.32 * sin(uTime * 4.0 + aSeed.w * 20.0));
      gl_Position = uViewProj * vec4(p, 1.0);
      gl_PointSize = clamp((36.0 * (0.6 + aSeed.w * 0.8)) / max(gl_Position.w, 1.0), 1.8, 11.0);
    }`,
    `#version 300 es
    precision highp float;
    in float vAlpha;
    out vec4 fragColor;
    void main() {
      vec2 d = gl_PointCoord * 2.0 - 1.0;
      float r2 = dot(d, d);
      if (r2 > 1.0) discard;
      float g = exp(-r2 * 3.8);
      fragColor = vec4(vec3(1.15, 0.96, 0.72) * g, g * vAlpha);
    }`
  );

  function draw(camera, { elapsed = 0, rotY = 0, offset = [0, 0, 0] } = {}) {
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);

    // Phase 1: 0.0 ~ 2.2s 星尘坍缩成明亮恒星光球
    if (elapsed < 2.8) {
      const implode = easeInOutCubic(elapsed / 1.9);
      const burst = smoothstep(1.9, 2.75, elapsed);
      gl.bindVertexArray(implVAO);
      gl.useProgram(implProg.program);
      gl.uniformMatrix4fv(implProg.uniforms.uViewProj, false, camera.viewProj);
      gl.uniform1f(implProg.uniforms.uImplode, implode);
      gl.uniform1f(implProg.uniforms.uBurst, burst);
      gl.uniform1f(implProg.uniforms.uTime, elapsed);
      gl.drawArrays(gl.POINTS, 0, implCount);
    }

    // Phase 2: 2.0s ~ 10.6s 彗星画蛋糕（build 0..1.18）
    const build = clamp((elapsed - 2.0) / 8.4, 0, 1.2);
    if (build > 0.001) {
      gl.bindVertexArray(vao);
      gl.useProgram(cakeProg.program);
      gl.uniformMatrix4fv(cakeProg.uniforms.uViewProj, false, camera.viewProj);
      gl.uniform1f(cakeProg.uniforms.uBuild, build);
      gl.uniform1f(cakeProg.uniforms.uTime, elapsed);
      gl.uniform1f(cakeProg.uniforms.uRotY, rotY);
      gl.uniform3fv(cakeProg.uniforms.uOffset, offset);
      gl.drawArrays(gl.POINTS, 0, count);
    }

    // 彗星头部 + 光轨
    const cometFade = elapsed < 1.85
      ? smoothstep(1.35, 1.9, elapsed)
      : 1.0 - smoothstep(0.95, 1.12, build);
    if (cometFade > 0.005) {
      const cosR = Math.cos(rotY);
      const sinR = Math.sin(rotY);
      for (let i = 0; i < TRAIL_LEN; i++) {
        let p;
        if (elapsed < 2.0) {
          p = [0, 1.85, 0];
        } else {
          const sampleT = clamp(build - i * 0.0022, 0, 1);
          p = cometAt(sampleT);
        }
        const rx = p[0] * cosR - p[2] * sinR + offset[0];
        const rz = p[0] * sinR + p[2] * cosR + offset[2];
        cometData[i * 4] = rx;
        cometData[i * 4 + 1] = p[1] + offset[1];
        cometData[i * 4 + 2] = rz;
        cometData[i * 4 + 3] = i === 0 ? 1.15 : Math.pow(1 - i / TRAIL_LEN, 2.0) * 0.28;
      }
      gl.bindVertexArray(cometVAO);
      gl.bindBuffer(gl.ARRAY_BUFFER, cometVBO);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, cometData);
      gl.useProgram(cometProg.program);
      gl.uniformMatrix4fv(cometProg.uniforms.uViewProj, false, camera.viewProj);
      gl.uniform1f(cometProg.uniforms.uAlpha, cometFade);
      gl.drawArrays(gl.POINTS, 0, TRAIL_LEN);
    }

    // Phase 3: 数字蜡烛火焰点亮（9.5s+）
    const flameAlpha = smoothstep(9.4, 10.4, elapsed);
    if (flameAlpha > 0.005 && flameAnchors.length > 0) {
      const camRight = [camera.view[0], camera.view[4], camera.view[8]];
      gl.bindVertexArray(flameVAO);
      gl.useProgram(flameProg.program);
      gl.uniformMatrix4fv(flameProg.uniforms.uViewProj, false, camera.viewProj);
      gl.uniform3fv(flameProg.uniforms.uCamRight, camRight);
      gl.uniform1f(flameProg.uniforms.uTime, elapsed);
      gl.uniform1f(flameProg.uniforms.uRotY, rotY);
      gl.uniform3fv(flameProg.uniforms.uOffset, offset);
      gl.uniform1f(flameProg.uniforms.uAlpha, flameAlpha);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, flameAnchors.length);
    }

    gl.bindVertexArray(null);
  }

  return { draw, count };
}
