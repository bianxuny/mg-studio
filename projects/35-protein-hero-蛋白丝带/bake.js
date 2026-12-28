// 离线烘焙页（仅构建期使用，不进入运行时）
// 复刻 proteinbase 竞赛页 hero 的 three.js 场景：同一份结构数据、同一组灯光与材质、同一条后处理着色器。
// 用法：pnpm bake:protein   （tools/build-protein-hero.mjs 驱动无头 Chrome 逐帧出图）
import * as THREE from 'three';

const SH = {
  seqVS: "\n      attribute float traceTime;\n      varying float vTraceTime;\n      void main() {\n        vTraceTime = traceTime;\n        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);\n      }\n    ",
  seqFS: "\n      uniform float introTime;\n      varying float vTraceTime;\n      void main() {\n        if (introTime < vTraceTime) discard;\n        gl_FragColor = vec4(vTraceTime / 2.0, 0.0, 0.0, 1.0);\n      }\n    ",
  nrmVS: "\n      attribute float traceTime;\n      varying float vTraceTime;\n      varying vec3 vNormal;\n      void main() {\n        vTraceTime = traceTime;\n        vNormal = normalize(normalMatrix * normal);\n        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);\n      }\n    ",
  nrmFS: "\n      uniform float introTime;\n      varying float vTraceTime;\n      varying vec3 vNormal;\n      void main() {\n        if (introTime < vTraceTime) discard;\n        vec3 normal = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);\n        gl_FragColor = vec4(normal * 0.5 + 0.5, 1.0);\n      }\n    ",
  postVS: "\n      varying vec2 vUv;\n      void main() {\n        vUv = uv;\n        gl_Position = vec4(position.xy, 0.0, 1.0);\n      }\n    ",
  postFS: "\n      uniform sampler2D source;\n      uniform sampler2D sequence;\n      uniform sampler2D normals;\n      uniform sampler2D atlas;\n      uniform vec2 resolution;\n      uniform vec2 cell;\n      uniform float pixelRatio;\n      uniform float time;\n      uniform float introTime;\n      uniform float forceMode;\n      varying vec2 vUv;\n      void main() {\n        vec2 pixel = vUv * resolution;\n        vec2 grid = floor(pixel / cell);\n        vec2 center = (grid + 0.5) * cell / resolution;\n        vec4 sampleColor = texture2D(source, center);\n        float residueAge = 1.0;\n        float pixelAge = 1.0;\n        if (introTime < 2.0) {\n          residueAge = introTime - texture2D(sequence, center).r * 2.0;\n          pixelAge = introTime - texture2D(sequence, vUv).r * 2.0;\n        }\n        // The offscreen depth buffer preserves occlusion between ribbon folds.\n        float light = dot(sampleColor.rgb, vec3(0.2126, 0.7152, 0.0722));\n        float glyphLevel = clamp(pow(light, 0.38) * 15.0, 1.0, 15.0);\n        float glyph = floor(glyphLevel);\n        vec2 glyphUv = fract(pixel / cell);\n        float currentInk = texture2D(atlas, vec2((glyph + glyphUv.x) / 16.0, glyphUv.y)).a;\n        float nextInk = texture2D(atlas, vec2((min(glyph + 1.0, 15.0) + glyphUv.x) / 16.0, glyphUv.y)).a;\n        // Interpolate adjacent glyph weights as illumination changes instead\n        // of snapping between characters. This updates on every rendered frame.\n        float ink = mix(currentInk, nextInk, smoothstep(0.15, 0.85, fract(glyphLevel)));\n        // Only the newly drawn residues scramble; completed ribbon stays stable.\n        float randomGlyph = 5.0 + mod(floor(time * 24.0) + grid.x * 7.0 + grid.y * 11.0, 11.0);\n        float scrambledInk = texture2D(atlas, vec2((randomGlyph + glyphUv.x) / 16.0, glyphUv.y)).a;\n        ink = mix(scrambledInk, ink, smoothstep(0.04, 0.24, residueAge));\n        ink = pow(ink, 0.75);\n        // Slowly rock the dividing plane around the molecular center, with\n        // just enough lateral drift to keep the two treatments feeling alive.\n        vec2 centeredUv = vUv - 0.5;\n        centeredUv.x *= resolution.x / resolution.y;\n        float boundaryAngle = 0.34 + sin(time * 0.18) * 0.55;\n        float drift = sin(time * 0.31) * 0.025;\n        float distanceToSweep = dot(centeredUv, vec2(cos(boundaryAngle), sin(boundaryAngle))) - drift;\n        float reveal = smoothstep(-0.12, 0.12, distanceToSweep);\n        float edge = exp(-pow(distanceToSweep / 0.012, 2.0));\n        // Keep the flowing boundary near the center for an approximately equal\n        // balance of characters and continuous molecular contour drawing.\n        vec4 original = texture2D(source, vUv);\n        vec4 normal = texture2D(normals, vUv);\n        vec2 stroke = vec2(0.8 * pixelRatio) / resolution;\n        vec4 normalLeft = texture2D(normals, vUv - vec2(stroke.x, 0.0));\n        vec4 normalRight = texture2D(normals, vUv + vec2(stroke.x, 0.0));\n        vec4 normalDown = texture2D(normals, vUv - vec2(0.0, stroke.y));\n        vec4 normalUp = texture2D(normals, vUv + vec2(0.0, stroke.y));\n        float silhouette = max(max(abs(normal.a - normalLeft.a), abs(normal.a - normalRight.a)),\n          max(abs(normal.a - normalDown.a), abs(normal.a - normalUp.a)));\n        float normalChange = max(max(length(normal.rgb - normalLeft.rgb) * normalLeft.a,\n          length(normal.rgb - normalRight.rgb) * normalRight.a),\n          max(length(normal.rgb - normalDown.rgb) * normalDown.a,\n          length(normal.rgb - normalUp.rgb) * normalUp.a));\n        float contour = max(smoothstep(0.12, 0.65, silhouette), smoothstep(0.16, 0.42, normalChange));\n        // A restrained translucent wash keeps the folded surfaces legible;\n        // the brighter contour strokes carry the drawing, with depth occlusion.\n        float sketchAlpha = original.a * (0.085 + contour * 0.84);\n        float sourcePeak = max(max(original.r, original.g), original.b);\n        vec3 sketchHue = original.rgb / max(sourcePeak, 0.001);\n        vec3 sketchColor = mix(sketchHue, vec3(0.68, 0.93, 1.0), 0.2) * (0.9 + contour * 0.3);\n        // Draw each side in its final medium, including the sequence reveal.\n        float solid = reveal;\n        float peak = max(max(sampleColor.r, sampleColor.g), sampleColor.b);\n        vec3 hue = sampleColor.rgb / max(peak, 0.001);\n        vec3 litInk = hue * (0.5 + 0.5 * sqrt(peak)) * (1.45 + edge * 0.55);\n        float asciiAlpha = ink * sampleColor.a * smoothstep(0.0, 0.12, residueAge);\n        float drawProgress = smoothstep(0.0, 0.06, pixelAge);\n        sketchAlpha *= drawProgress;\n        original *= drawProgress;\n        // Let the contour drawing acquire its real illuminated ribbon surface\n        // toward the far right, following the same slowly moving dividing plane.\n        float ribbonFill = smoothstep(0.04, 0.24, distanceToSweep);\n        // forceMode: -1 blend · 0 ASCII · 1 Sketch contour · 2 solid Ribbon\n        if (forceMode > -0.5) {\n          if (forceMode < 0.5) { solid = 0.0; }\n          else if (forceMode < 1.5) { solid = 1.0; ribbonFill = 0.0; }\n          else { solid = 1.0; ribbonFill = 1.0; }\n        }\n        float structureAlpha = mix(sketchAlpha, original.a, ribbonFill);\n        vec3 structureColor = mix(sketchColor * sketchAlpha, original.rgb, ribbonFill);\n        float alpha = mix(asciiAlpha, structureAlpha, solid);\n        if (alpha < 0.01) discard;\n        // Offscreen transparency stores premultiplied color. Composite before\n        // unpremultiplying to avoid dark fringes at the transition.\n        vec3 color = mix(litInk * asciiAlpha, structureColor * (1.0 + edge * 0.35), solid) / alpha;\n        gl_FragColor = vec4(color, alpha);\n        #include <colorspace_fragment>\n      }\n    ",
};

const params = new URLSearchParams(location.search);
const CSS_W = Number(params.get('w') || 594);
const CSS_H = Number(params.get('h') || 400);
const PR = Number(params.get('pr') || 2);

const canvas = document.createElement('canvas');
canvas.id = 'bake';
document.body.appendChild(canvas);

const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(PR);
renderer.setSize(CSS_W, CSS_H, false);
renderer.setClearColor(0, 0);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.6;

function loadGeometry(buffer) {
  const [v, i] = new Uint32Array(buffer, 0, 2);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(buffer, 8, 3 * v), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(buffer, 8 + 12 * v, 3 * v), 3));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(buffer, 8 + 24 * v, i), 1));
  g.setAttribute('sequence', new THREE.BufferAttribute(new Float32Array(buffer, 8 + 24 * v + 4 * i, v), 1));
  g.computeBoundingBox();
  return g;
}

function applyGradient(geo, colors) {
  const pos = geo.getAttribute('position');
  const n = pos.count;
  const t = new Float32Array(n);
  let mn = Infinity, mx = -Infinity;
  for (let i = 0; i < n; i++) { const v = pos.getY(i) + 0.35 * pos.getX(i); t[i] = v; if (v < mn) mn = v; if (v > mx) mx = v; }
  const cs = colors.map(c => new THREE.Color(c));
  const out = new Float32Array(n * 3);
  const tmp = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const u = Math.min(Math.max((t[i] - mn) / Math.max(mx - mn, 0.001), 0), 1);
    const k = u < 0.5 ? 0 : 1;
    let h = 2 * u - k; h = h <= 0 ? 0 : h >= 1 ? 1 : h * h * (3 - 2 * h);
    tmp.copy(cs[k]).lerp(cs[k + 1], h);
    tmp.toArray(out, 3 * i);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(out, 3));
}

const introUniform = { value: 0 };

function prepareRibbon(geometry, material, binder) {
  const seq = geometry.getAttribute('sequence');
  const tt = new Float32Array(seq.count);
  for (let i = 0; i < seq.count; i++) tt[i] = 1.55 * seq.getX(i) + 0.12 * (binder ? 1 : 0);
  geometry.setAttribute('traceTime', new THREE.BufferAttribute(tt, 1));
  material.onBeforeCompile = (shader) => {
    shader.uniforms.introTime = introUniform;
    shader.vertexShader = ('attribute float traceTime; varying float vTraceTime;\n' + shader.vertexShader)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTraceTime = traceTime;');
    shader.fragmentShader = ('uniform float introTime; varying float vTraceTime;\n' + shader.fragmentShader)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nfloat residueAge = introTime - vTraceTime;\nif (residueAge < 0.0) discard;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(0.05, 0.20, 0.35) * (1.0 - smoothstep(0.01, 0.12, residueAge));');
  };
}

async function init() {
  const [binderBuf, targetBuf] = await Promise.all([
    fetch('./source/hero-binder.bin').then(r => r.arrayBuffer()),
    fetch('./source/hero-target-backbone.bin').then(r => r.arrayBuffer()),
  ]);
  const binder = loadGeometry(binderBuf);
  const target = loadGeometry(targetBuf);

  // 对齐：把「binder 质心 − target 质心」的方向转到 (1, .18, .15)
  const uc = target.boundingBox.getCenter(new THREE.Vector3());
  const d = binder.boundingBox.getCenter(new THREE.Vector3()).sub(uc).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(d, new THREE.Vector3(1, .18, .15).normalize());
  const both = [binder, target];
  for (const g of both) { g.applyQuaternion(q); g.computeBoundingBox(); }
  const box = new THREE.Box3();
  for (const g of both) box.union(g.boundingBox);
  const c = box.getCenter(new THREE.Vector3());
  for (const g of both) g.translate(-c.x, -c.y, -c.z);
  let r2 = 0; const v3 = new THREE.Vector3();
  for (const g of both) { const p = g.getAttribute('position'); for (let i = 0; i < p.count; i++) r2 = Math.max(r2, v3.fromBufferAttribute(p, i).lengthSq()); }
  const radius = Math.sqrt(r2);

  // 顶点色渐变（按 y + .35x 归一化分两段插值）
  applyGradient(target, [0x33c3ff, 0xc8f6ff, 0xeffbff]);
  applyGradient(binder, [0x005bee, 0x33c3ff, 0xc8f6ff]);

  const matTarget = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.2, side: THREE.DoubleSide });
  const matBinder = new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0x033d66, emissiveIntensity: 0.2, roughness: 0.28, metalness: 0.2, side: THREE.DoubleSide });
  prepareRibbon(target, matTarget, false);
  prepareRibbon(binder, matBinder, true);

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xdceeff, 0x394458, 1.7));
  const dir = new THREE.DirectionalLight(0xffffff, 2.5); dir.position.set(-20, 30, 40); scene.add(dir);
  const pt = new THREE.DirectionalLight(0xc8f6ff, 0.9); pt.position.set(35, 10, 5); scene.add(pt);
  const group = new THREE.Group();
  group.add(new THREE.Mesh(target, matTarget));
  group.add(new THREE.Mesh(binder, matBinder));
  scene.add(group);

  const camera = new THREE.PerspectiveCamera(35, CSS_W / CSS_H, 0.1, 500);
  camera.position.set(0, 0, 96);
  camera.zoom = 1.5;
  const halfFov = camera.getEffectiveFOV() * Math.PI / 360;
  const hHalf = Math.atan(Math.tan(halfFov) * camera.aspect);
  const rr = Math.min(halfFov, hHalf);
  camera.position.setLength(1.05 * radius / Math.sin(rr));
  camera.updateProjectionMatrix();

  // ── 后处理：渲染到 RT → 法线 RT → 序列 RT → 全屏着色器 ──
  const atlas = document.createElement('canvas'); atlas.width = 1024; atlas.height = 64;
  const actx = atlas.getContext('2d');
  actx.fillStyle = 'white'; actx.strokeStyle = 'white'; actx.lineWidth = 2.4; actx.lineJoin = 'round';
  actx.font = 'bold 52px monospace'; actx.textAlign = 'center'; actx.textBaseline = 'middle';
  Array.from(' .,:;-=+*ox%#H@M').forEach((ch, i) => { actx.strokeText(ch, 64 * i + 32, 34); actx.fillText(ch, 64 * i + 32, 34); });
  const atlasTex = new THREE.CanvasTexture(atlas);
  atlasTex.minFilter = THREE.LinearFilter; atlasTex.magFilter = THREE.LinearFilter; atlasTex.generateMipmaps = false;

  const rtColor = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: true });
  const rtSeq = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const rtNormals = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: true });

  const normalsMat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { introTime: { value: 2 } }, vertexShader: SH.nrmVS, fragmentShader: SH.nrmFS });
  const postMat = new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false,
    uniforms: {
      source: { value: rtColor.texture }, sequence: { value: rtSeq.texture }, normals: { value: rtNormals.texture },
      atlas: { value: atlasTex }, resolution: { value: new THREE.Vector2(1, 1) }, cell: { value: new THREE.Vector2(4, 5.5) },
      pixelRatio: { value: 1 }, time: { value: 0 }, introTime: { value: 2 }, forceMode: { value: -1 },
    },
    vertexShader: SH.postVS, fragmentShader: SH.postFS,
  });
  const quadScene = new THREE.Scene();
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  quadScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat));

  function resize(width, height, pixelRatio) {
    rtColor.setSize(Math.round(width * pixelRatio), Math.round(height * pixelRatio));
    rtSeq.setSize(Math.round(width * pixelRatio), Math.round(height * pixelRatio));
    rtNormals.setSize(Math.round(width * pixelRatio), Math.round(height * pixelRatio));
    postMat.uniforms.resolution.value.set(width * pixelRatio, height * pixelRatio);
    postMat.uniforms.pixelRatio.value = pixelRatio;
    const n = width < 420 ? 0.8 : 1;
    postMat.uniforms.cell.value.set(4 * n * pixelRatio, 5.5 * n * pixelRatio);
  }
  resize(CSS_W, CSS_H, PR);

  // 与页面一致的旋转：i = 2.25·B
  function pose(B) {
    const i = 2.25 * B;
    group.rotation.set(0.12 * Math.sin(0.22 * i), 0.16 * i, -0.08 + 0.06 * Math.sin(0.16 * i));
  }

  function draw({ time, introTime, poseTime, forceMode = -1 }) {
    pose(poseTime ?? time);
    postMat.uniforms.time.value = time;
    postMat.uniforms.introTime.value = introTime;
    postMat.uniforms.forceMode.value = forceMode;
    normalsMat.uniforms.introTime.value = introTime;
    introUniform.value = introTime;

    let prev = scene.overrideMaterial;
    scene.overrideMaterial = normalsMat;
    renderer.setRenderTarget(rtNormals); renderer.render(scene, camera);
    scene.overrideMaterial = prev;
    if (introTime < 2) {
      scene.overrideMaterial = seqMat;
      renderer.setRenderTarget(rtSeq); renderer.render(scene, camera);
      scene.overrideMaterial = prev;
    }
    renderer.setRenderTarget(rtColor); renderer.render(scene, camera);
    renderer.setRenderTarget(null); renderer.render(quadScene, quadCam);
  }

  const seqMat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { introTime: introUniform }, vertexShader: SH.seqVS, fragmentShader: SH.seqFS });

  // 动画帧：把蛋白层按场景位置 (-140, -16) 摆进 1064×766 画面，裁掉画外部分，出 WebP（带 alpha）
  const cropCanvas = document.createElement('canvas');
  cropCanvas.width = 1064; cropCanvas.height = 766;
  const cctx = cropCanvas.getContext('2d');

  window.__bake = {
    canvas,
    draw,
    size: [canvas.width, canvas.height],
    dataURL: (time, introTime = 2, poseTime = time) => { draw({ time, introTime, poseTime }); return canvas.toDataURL('image/png'); },
    frame: (time, introTime = 2, quality = 0.82, forceMode = -1) => {
      draw({ time, introTime, forceMode });
      cctx.clearRect(0, 0, cropCanvas.width, cropCanvas.height);
      cctx.drawImage(canvas, -140, -16);
      return cropCanvas.toDataURL('image/webp', quality);
    },
    modes: { blend: -1, ascii: 0, sketch: 1, ribbon: 2 },
  };
  window.__ready = true;
}

init().catch(e => { window.__error = String(e && e.stack || e); console.error(e); });
