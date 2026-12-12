/* Pastel Pad — World tab. A pastel island you explore as your Doodle.
   Rolling hills, five places to visit (Doopie Garden, Space Port, Viral Cinema, Arcade, Art Studio),
   bounce pads up to a sky island, a rocket to ride, day and night, other Doodles wandering about, and 12 stars to find.
   Characters are flat paper puppets so they match the Doodles artwork.
   The 3D library only loads when someone steps in.
   Uses globals from the main script: state, show, getMeta, thumbUrl, cutout, $, load, store, toast, FONT,
   rankOf, tierOf, GATEWAYS, MAX_ID. */
(() => {
  const host = $("world"); if (!host) return;
  const THREE_URL = "https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.min.js";
  const STAR_KEY = "pastelpad.worldStars2", PLACE_KEY = "pastelpad.worldPlaces", NIGHT_KEY = "pastelpad.worldNight";
  const ISLAND = 84, SEA = -1.2;

  const PLACES = [
    { k: "garden", name: "Doopie Garden", icon: "🐾", x: 0, z: -55, color: "#ffd9ec", verb: "Visit the Doopie Garden" },
    { k: "pad", name: "Space Port", icon: "🚀", x: 54, z: -13, color: "#d9d4ff", verb: "Visit the Space Port" },
    { k: "cinema", name: "Viral Cinema", icon: "🎬", x: -54, z: -13, color: "#ffe9a8", verb: "Visit the Viral Cinema" },
    { k: "arcade", name: "Arcade", icon: "🕹️", x: -35, z: 45, color: "#c9ecff", verb: "Visit the Arcade" },
    { k: "studio", name: "Art Studio", icon: "🎨", x: 35, z: 45, color: "#ffd6c2", verb: "Visit the Art Studio" },
  ];
  PLACES.forEach((p) => { const d = Math.hypot(p.x, p.z); p.door = { x: p.x - (p.x / d) * 8, z: p.z - (p.z / d) * 8 }; });

  const FILMS = [
    ["Feline Hungry", "bafybeigigftqebcvcpu4dfxys3nj5qp3tazwwoderpxk3jshsrwab6to5m"],
    ["You Blow Me Away", "bafybeib3gpwugljukx2zmxr2roypqzfmcprlwmgogp3ghgmvoap2impdxy"],
    ["Coffee Me", "bafybeidgtjjjtjw72yd6ycsztsymjafuxcw4wvuarwpynuqc36kkislzgy"],
    ["Virtual Reality Check", "bafybeibs7txdqd4mhy42inwe2zqgb7mvbzxqfgtp3v23aqzmqv5f7sc5tu"],
    ["Bite-Sized", "bafybeihmde4wn225o4tw2up5bukvzblv7sfbaijiymg7b3cxwgtu3cglk4"],
    ["Pareidolia", "bafybeicv6n7bgaccuine3vjsnhlrmgbiro5yoltp47b6tesweuxwwhi53q"],
    ["Dog People", "bafybeiczquocec6jzirshcch2trjincice77pjeujrqlywhunp5qm6xp74"],
  ];

  /* ---------- the shape of the land ---------- */
  const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const HILL_A = { x: -47, z: -45 }, HILL_B = { x: 57, z: 28 };      // lighthouse hill, lookout hill
  const rawH = (x, z) => 1.7 + 2.1 * Math.sin(x * 0.075 + 1.3) * Math.cos(z * 0.062 - 0.4) + 1.3 * Math.sin((x + z) * 0.043 + 2) + 0.45 * Math.sin(x * 0.21) * Math.sin(z * 0.19)
    + 12 * Math.exp(-((x - HILL_A.x) ** 2 + (z - HILL_A.z) ** 2) / 340) + 8 * Math.exp(-((x - HILL_B.x) ** 2 + (z - HILL_B.z) ** 2) / 260);
  const FLATS = [{ x: 0, z: 0, r: 13, h: 1.4 }];
  PLACES.forEach((p) => { p.h = Math.max(1, Math.round(rawH(p.x, p.z) * 2) / 2); FLATS.push({ x: p.x, z: p.z, r: 15, h: p.h }); });
  // height of the ground at any spot: rolling hills, flat where the places stand, sloping into the sea at the rim
  function gy(x, z) {
    let h = rawH(x, z);
    for (const f of FLATS) { const d = Math.hypot(x - f.x, z - f.z); if (d < f.r + 10) h = f.h + (h - f.h) * smooth(f.r, f.r + 10, d); }
    const r = Math.hypot(x, z);
    h += (0.6 - h) * smooth(68, 80, r);
    return h + (-3.4 - h) * smooth(80, 93, r);
  }
  // floating platforms you can land on, and the bounce pads that get you there
  const P1 = { x: 27, z: 8, r: 4.6, y: gy(27, 8) + 9 }, P2 = { x: 39.5, z: 6, r: 7, y: gy(27, 8) + 19 };
  const PIER = { x: 4, z0: 76.5, z1: 99, w: 1.7, y: 0.78 };
  const onPier = (x, z, pad = 0) => Math.abs(x - PIER.x) <= PIER.w + pad && z >= PIER.z0 && z <= PIER.z1 + pad;
  const platforms = [P1, P2], bouncers = [];
  function groundAt(x, z, fromY) {
    let g = gy(x, z);
    for (const p of platforms) if (fromY >= p.y - 0.15 && Math.hypot(x - p.x, z - p.z) < p.r) g = Math.max(g, p.y);
    if (onPier(x, z) && fromY >= PIER.y - 0.7) g = Math.max(g, PIER.y);
    return g;
  }

  // Where the 12 stars hide: [x, z, height above the ground] or [x, z, height, platform]. The high ones need a jump.
  const STAR_SPOTS = [
    [0, 4.6, 3.4], [2, -58, 1.5], [63, -19, 1.5], [-66, -17, 1.5], [-47, 50, 1.5], [45, 53, 1.5],
    [HILL_A.x + 4, HILL_A.z + 4, 1.6], [HILL_B.x, HILL_B.z, 1.6], [P1.x - 2, P1.z - 2, 1.6, P1], [P2.x + 3, P2.z, 1.6, P2], [PIER.x, PIER.z1 - 2, 1.5, PIER], [54, -55, 3.4],
  ];

  /* ---------- page furniture ---------- */
  host.innerHTML = `
    <div class="title-row"><h2>Pastel World</h2><span class="hint">Explore as your Doodle · visit 5 places · find 12 stars</span></div>
    <div class="world-stage" id="worldStage" tabindex="0" aria-label="Pastel World, a 3D island">
      <canvas id="worldCanvas"></canvas>
      <div class="world-fx" id="worldFx" aria-hidden="true"></div>
      <div class="world-top">
        <button type="button" class="world-pill" id="worldStars" title="Stars found">⭐ 0 / 12</button>
        <span class="world-pill" id="worldPlaces" title="Places visited">📍 0 / 5</span>
        <span class="world-gap"></span>
        <button type="button" class="world-pill" id="worldNight" aria-label="Switch between day and night">🌙</button>
        <button type="button" class="world-pill" id="worldDance" aria-label="Dance">💃</button>
        <button type="button" class="world-pill" id="worldWho">Change Doodle</button>
        <button type="button" class="world-pill" id="worldFull" aria-label="Full screen">⛶</button>
      </div>
      <button type="button" class="world-prompt" id="worldPrompt" hidden></button>
      <div class="world-stick" id="worldStick" hidden><i></i></div>
      <button type="button" class="world-jump" id="worldJump" hidden>Jump</button>
      <div class="world-panel" id="worldPanel" hidden></div>
      <div class="world-cover" id="worldCover">
        <div class="world-card">
          <h3>Step into Pastel World</h3>
          <p>An island for the whole Doodles family. Walk in as your Doodle, climb the hills, bounce up to the sky island, ride the rocket, meet the Doopies and hunt for stars.</p>
          <form class="world-enter" id="worldEnter">
            <label for="worldNum">Walk in as Doodle number</label>
            <div class="world-enter-row">
              <input id="worldNum" type="number" inputmode="numeric" min="0" max="${MAX_ID}" placeholder="0 to ${MAX_ID}">
              <button class="btn" type="submit" id="worldGo">Enter the world</button>
            </div>
            <p class="hint" id="worldMsg" role="status"></p>
          </form>
        </div>
      </div>
    </div>
    <p class="hint world-help" id="worldHelp">Walk: W A S D or arrow keys · Run: Shift · Look: drag · Jump: Space · Visit: E · Dance: F</p>`;

  { const c = document.createElement("canvas"); c.width = c.height = 160; const x = c.getContext("2d"), d = x.createImageData(160, 160); for (let i = 0; i < d.data.length; i += 4) { const v = 110 + Math.random() * 145; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } x.putImageData(d, 0, 0); $("worldFx").style.setProperty("--grain", `url(${c.toDataURL()})`); }
  const stage = $("worldStage"), canvas = $("worldCanvas"), cover = $("worldCover"), panel = $("worldPanel"), prompt = $("worldPrompt");
  const touchy = matchMedia("(pointer: coarse)").matches;
  if (touchy) $("worldHelp").textContent = "Walk: left thumb · Look around: right thumb · Tap the button that pops up to visit a place";
  if (!stage.requestFullscreen) $("worldFull").hidden = true;
  const fillNum = () => { if (state.id != null && !$("worldNum").value) $("worldNum").value = state.id; };
  fillNum(); document.addEventListener("pp:found", fillNum);

  /* ---------- state ---------- */
  let T = null, renderer, scene, camera, built = false, running = false, raf = 0, viewOpen = false, time = 0, last = 0;
  const keys = {};
  const stick = { x: 0, y: 0, id: null, ox: 0, oy: 0 };
  const look = { id: null, x: 0, y: 0 };
  const cam = { yaw: 0, pitch: 0.3, dist: 13 };
  const colliders = [];
  const player = { x: 0, z: 10, y: 0, vy: 0, face: Math.PI, moving: false, ground: true, dance: 0, ch: null };
  const npcs = [], doopies = [], stars = [], clouds = [], puffs = [], blockers = [], drops = [], floaters = [], blinkers = [], birds = [], beams = [], ripples = [], smokers = [];
  let found = load(STAR_KEY, []), visited = load(PLACE_KEY, []);
  let target = null, openFor = null, ride = null;
  let night = load(NIGHT_KEY, false) ? 1 : 0, nightNow = night;
  const rocket = { g: null, flame: null };
  const film = { video: null, tex: null, screen: null, i: 0, on: false, sound: false };
  const ball = { x: -9, z: 17, y: 0, vx: 0, vy: 0, vz: 0, r: 0.9, m: null };
  let easel = null, sun, hemi, lamp, water, foam, foam2, motes, skyNight, skyStars, beam, rays, moon, glints = [];

  /* ---------- small helpers ---------- */
  function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const INK = "#2b2540";
  const mats = {};
  let ramp = null, inkMat = null, puffGeo = null, post = null, addons = null;
  const OUTLINE = false, stds = new Set(), windT = { value: 0 };
  let SkyClass = null;
  // Fine physical texture on every painted surface: tiny bumps and patches of gloss, worked out in the graphics card
  // from where each point sits in the world, so nothing needs unwrapping and nothing looks perfectly smooth.
  const grainShader = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vGrainPos;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\n#ifdef USE_INSTANCING\nvGrainPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;\n#else\nvGrainPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#endif");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
varying vec3 vGrainPos;
float gHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float gNoise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(gHash(i), gHash(i + vec3(1.0, 0.0, 0.0)), f.x), mix(gHash(i + vec3(0.0, 1.0, 0.0)), gHash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(gHash(i + vec3(0.0, 0.0, 1.0)), gHash(i + vec3(1.0, 0.0, 1.0)), f.x), mix(gHash(i + vec3(0.0, 1.0, 1.0)), gHash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z); }`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
float gFade = smoothstep(34.0, 4.0, length(vViewPosition));
float gH = gNoise(vGrainPos * 6.0) * 0.65 + gNoise(vGrainPos * 17.0) * 0.35;
roughnessFactor = clamp(roughnessFactor + (gNoise(vGrainPos * 1.9) - 0.5) * 0.25 * gFade, 0.1, 1.0);`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
{ vec3 gSx = normalize(dFdx(-vViewPosition)), gSy = normalize(dFdy(-vViewPosition)); vec2 gD = vec2(dFdx(gH), dFdy(gH)) * 2.6 * gFade;
  vec3 gR1 = cross(gSy, normal), gR2 = cross(normal, gSx); float gDet = dot(gSx, gR1);
  normal = normalize(abs(gDet) * normal - sign(gDet) * (gD.x * gR1 + gD.y * gR2)); }`);
  };
  // cel-shaded colour: three flat bands of light, like the Doodles artwork
  function mat(c) {
    if (!ramp) { ramp = new T.DataTexture(new Uint8Array([165, 215, 255]), 3, 1, T.RedFormat); ramp.minFilter = ramp.magFilter = T.NearestFilter; ramp.needsUpdate = true; }
    return mats[c] || (mats[c] = new T.MeshToonMaterial({ color: c, gradientMap: ramp }));
  }
  const glow = (c) => mats["g" + c] || (mats["g" + c] = new T.MeshBasicMaterial({ color: c }));
  const NO_LINE = /^(Plane|Circle|Ring|Torus|Extrude)Geometry$/;
  // Adds a shape to the scene. Solid shapes get a dark outline (a slightly larger inside-out copy) and cast a shadow.
  function mesh(geo, color, x = 0, y = 0, z = 0, parent = scene, o = {}) {
    const m = new T.Mesh(geo, typeof color === "string" ? mat(color) : color);
    m.position.set(x, y, z); parent.add(m);
    m.userData.bake = typeof color === "string" && !o.live;
    const flatShape = NO_LINE.test(geo.type);
    m.castShadow = !flatShape && !o.noShadow; m.receiveShadow = !!o.receive;
    if (OUTLINE && !flatShape && o.line !== false) {
      if (!geo.boundingBox) geo.computeBoundingBox();
      const s = geo.boundingBox.getSize(new T.Vector3()), t = (o.t || 0.07) * 2;
      const line = new T.Mesh(geo, inkMat || (inkMat = new T.MeshBasicMaterial({ color: INK, side: T.BackSide })));
      line.scale.set(1 + t / Math.max(s.x, 0.2), 1 + t / Math.max(s.y, 0.2), 1 + t / Math.max(s.z, 0.2));
      m.add(line);
    }
    return m;
  }
  const faceted = (geo) => { const g = geo.index ? geo.toNonIndexed() : geo; g.computeVertexNormals(); return g; };
  const at = (x, z, parent = scene) => { const g = new T.Group(); g.position.set(x, gy(x, z), z); parent.add(g); return g; };
  const sfx = (k) => { try { window.PPFun && window.PPFun.sfx[k](); } catch {} };
  const tex = (src) => { const t = src instanceof HTMLCanvasElement ? new T.CanvasTexture(src) : new T.Texture(src); t.colorSpace = T.SRGBColorSpace; t.anisotropy = renderer ? renderer.capabilities.getMaxAnisotropy() : 8; t.needsUpdate = true; return t; };
  const HD = touchy ? 2 : 3;   // every painted texture is drawn this many times larger than its design size
  function paint(w, h, draw) { const c = document.createElement("canvas"); c.width = w * HD; c.height = h * HD; const x = c.getContext("2d"); x.scale(HD, HD); draw(x, w, h); return c; }
  const rr = (x, a, b, w, h, r) => { x.beginPath(); if (x.roundRect) x.roundRect(a, b, w, h, r); else x.rect(a, b, w, h); };
  const stripes = (a, b, n = 8, w = 256, h = 64) => new T.MeshToonMaterial({ gradientMap: (mat("#fff"), ramp), map: tex(paint(w, h, (x) => { for (let k = 0; k < n; k++) { x.fillStyle = k % 2 ? a : b; x.fillRect(k * w / n, 0, w / n + 1, h); } })) });

  const tone = (hex, l) => { const c = new T.Color(hex); c.offsetHSL(0, 0, l); return "#" + c.getHexString(); };
  const pts = (a, b) => { const s = new T.Shape(); for (let i = 0; i < 10; i++) { const an = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? a : b; s[i ? "lineTo" : "moveTo"](Math.cos(an) * r, Math.sin(an) * r); } return s; };
  // hand-painted surfaces: wooden planks, wall boards, roof shingles, speckled ground
  const txs = {};
  function tx(kind, color, rx = 1, ry = 1) {
    const key = kind + color + rx + "," + ry; if (txs[key]) return txs[key];
    const dark = tone(color, -0.1), lite = tone(color, 0.05);
    const t = tex(paint(256, 256, (x) => {
      const g = rng(kind.length * 31 + color.charCodeAt(2));
      x.fillStyle = color; x.fillRect(0, 0, 256, 256); x.strokeStyle = dark; x.lineCap = "round";
      if (kind === "planks") {
        for (let i = 0; i < 4; i++) { x.fillStyle = i % 2 ? lite : color; x.fillRect(i * 64, 0, 64, 256); }
        x.lineWidth = 4; for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(i * 64 + 2, 0); x.lineTo(i * 64 + 2, 256); x.stroke(); }
        x.lineWidth = 2.5; for (let i = 0; i < 18; i++) { const a = g() * 256, b = g() * 256; x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo(a + 4, b + 14, a, b + 26 + g() * 20); x.stroke(); }
        for (let i = 0; i < 4; i++) { x.beginPath(); x.ellipse(i * 64 + 34, 40 + g() * 180, 6, 9, 0, 0, 7); x.stroke(); }
      } else if (kind === "siding") {
        for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? lite : color; x.fillRect(0, i * 32, 256, 32); }
        x.lineWidth = 3.5; for (let i = 0; i < 8; i++) { x.beginPath(); x.moveTo(0, i * 32 + 2); x.lineTo(256, i * 32 + 2); x.stroke(); }
        x.lineWidth = 2; for (let i = 0; i < 14; i++) { const a = g() * 256, b = Math.floor(g() * 8) * 32 + 8 + g() * 16; x.beginPath(); x.moveTo(a, b); x.lineTo(a + 14 + g() * 22, b); x.stroke(); }
      } else if (kind === "shingles") {
        x.lineWidth = 4;
        for (let r = 0; r < 7; r++) for (let i = -1; i < 6; i++) { const cx = i * 51.2 + (r % 2 ? 25.6 : 0) + 25.6, cy = r * 40 - 6; x.fillStyle = (i + r) % 3 ? color : lite; x.beginPath(); x.moveTo(cx - 25.6, cy); x.lineTo(cx - 25.6, cy + 22); x.arc(cx, cy + 22, 25.6, Math.PI, 0, true); x.lineTo(cx + 25.6, cy); x.closePath(); x.fill(); x.stroke(); }
      } else {   // speckle
        for (let i = 0; i < 90; i++) { x.fillStyle = i % 3 ? lite : dark; x.globalAlpha = i % 3 ? 0.9 : 0.35; x.beginPath(); x.arc(g() * 256, g() * 256, 2 + g() * 5, 0, 7); x.fill(); } x.globalAlpha = 1;
      }
    }));
    t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry);
    return (txs[key] = new T.MeshToonMaterial({ map: t, gradientMap: (mat("#fff"), ramp) }));
  }
  // Batching: every plain-coloured still shape is welded into one big mesh (and one outline mesh), so the island
  // costs a few dozen draws instead of a thousand. Groups marked "own" (trees, clouds, the rocket) are welded on
  // their own so they can still move or hide. Colours travel with the corners.
  function weld(list, inv, colored) {
    let nv = 0, ni = 0; list.forEach(([g]) => { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; });
    const pos = new Float32Array(nv * 3), nor = colored ? new Float32Array(nv * 3) : null, col = colored ? new Float32Array(nv * 3) : null, idx = new Uint32Array(ni);
    const v = new T.Vector3(), nm = new T.Matrix3(), mx = new T.Matrix4(); let vo = 0, io = 0;
    for (const [g, mw, c] of list) {
      mx.copy(mw); if (inv) mx.premultiply(inv); nm.getNormalMatrix(mx);
      const p = g.attributes.position, n = g.attributes.normal;
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(mx); const o = (vo + i) * 3; pos[o] = v.x; pos[o + 1] = v.y; pos[o + 2] = v.z;
        if (colored) { v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); nor[o] = v.x; nor[o + 1] = v.y; nor[o + 2] = v.z; col[o] = c.r; col[o + 1] = c.g; col[o + 2] = c.b; }
      }
      if (g.index) for (let k = 0; k < g.index.count; k++) idx[io++] = g.index.getX(k) + vo; else for (let k = 0; k < p.count; k++) idx[io++] = vo + k;
      vo += p.count;
    }
    const out = new T.BufferGeometry(); out.setAttribute("position", new T.BufferAttribute(pos, 3)); out.setIndex(new T.BufferAttribute(idx, 1));
    if (colored) { out.setAttribute("normal", new T.BufferAttribute(nor, 3)); out.setAttribute("color", new T.BufferAttribute(col, 3)); }
    return out;
  }
  function bake() {
    scene.updateMatrixWorld(true);
    const sets = new Map(), gone = [];
    scene.traverse((m) => {
      if (!m.isMesh || !m.userData.bake || !m.material.isMeshStandardMaterial || m.material.map) return;
      let owner = scene;
      for (let p = m.parent; p; p = p.parent) { if (p.userData.live) return; if (p.userData.own && owner === scene) owner = p; }
      const e = sets.get(owner) || sets.set(owner, { solid: [], ink: [], shade: false }).get(owner);
      e.solid.push([m.geometry, m.matrixWorld.clone(), m.material.color]); if (m.castShadow) e.shade = true;
      m.children.forEach((c) => { if (c.isMesh && c.material === inkMat) e.ink.push([c.geometry, c.matrixWorld.clone()]); });
      gone.push(m);
    });
    const paintMat = new T.MeshToonMaterial({ vertexColors: true, gradientMap: ramp, side: T.DoubleSide });
    sets.forEach((e, owner) => {
      const inv = owner === scene ? null : owner.matrixWorld.clone().invert();
      const a = new T.Mesh(weld(e.solid, inv, true), paintMat); a.castShadow = e.shade; a.receiveShadow = owner === scene; a.frustumCulled = owner !== scene; owner.add(a);
      if (e.ink.length) { const b = new T.Mesh(weld(e.ink, inv, false), inkMat); b.frustumCulled = owner !== scene; owner.add(b); }
    });
    gone.forEach((m) => { if (m.children.every((c) => c.isMesh && c.material === inkMat)) m.parent.remove(m); else { m.geometry = new T.BufferGeometry(); m.children.filter((c) => c.material === inkMat).forEach((c) => m.remove(c)); } });
  }

  function label(text, big) {
    const c = paint(640, 144, (x) => {
      x.font = FONT(800, 64); x.textAlign = "center"; x.textBaseline = "middle";
      const w = Math.min(620, x.measureText(text).width + 70), l = (640 - w) / 2;
      rr(x, l, 14, w, 116, 58); x.fillStyle = "#fff"; x.fill(); x.lineWidth = 9; x.strokeStyle = INK; x.stroke();
      x.fillStyle = INK; x.fillText(text, 320, 76, 560);
    });
    const s = new T.Sprite(new T.SpriteMaterial({ map: tex(c), transparent: true, depthWrite: false }));
    const k = big ? 13 : 2.6; s.scale.set(k, k * 144 / 640, 1); return s;
  }
  // a painted sign board with lettering
  function board(text, w, h, bg, fg, parent, x, y, z, ry = 0) {
    const c = paint(512, Math.round(512 * h / w), (cx, W, H) => {
      cx.fillStyle = bg; cx.fillRect(0, 0, W, H); cx.lineWidth = 14; cx.strokeStyle = INK; cx.strokeRect(0, 0, W, H);
      cx.fillStyle = fg; cx.textAlign = "center"; cx.textBaseline = "middle"; cx.font = FONT(800, H * 0.56); cx.fillText(text, W / 2, H * 0.54, W - 50);
    });
    const g = new T.Group(); g.position.set(x, y, z); g.rotation.y = ry; parent.add(g);
    mesh(new T.BoxGeometry(w + 0.2, h + 0.2, 0.25), INK, 0, 0, -0.14, g, { line: false });
    const face = new T.MeshBasicMaterial({ map: tex(c) });
    mesh(new T.PlaneGeometry(w, h), face, 0, 0, 0, g); mesh(new T.PlaneGeometry(w, h), face, 0, 0, -0.28, g).rotation.y = Math.PI;
    return g;
  }
  // little coloured bits that fly, fade and disappear (smoke, dust, star sparkles)
  function puff(x, y, z, o = {}) {
    const m = new T.Mesh(puffGeo || (puffGeo = new T.SphereGeometry(1, 8, 6)), new T.MeshBasicMaterial({ color: o.color || "#ffffff", transparent: true, opacity: o.alpha || 0.8 }));
    m.position.set(x, y, z); m.scale.setScalar(o.size || 0.9); scene.add(m);
    puffs.push({ m, t: 0, vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0, life: o.life || 1.4, grow: o.grow == null ? 2.2 : o.grow, size: o.size || 0.9, alpha: o.alpha || 0.8 });
  }

  /* =========================================================
     CHARACTERS: paper puppets
     The Doodle picture is the head and shoulders. Under it hangs a hoodie, two arms, two legs and
     sneakers, all drawn flat with the same thick outline as the artwork, and all facing the camera.
     ========================================================= */
  /* ---------- characters: soft 3D figures. The Doodle's own picture is puffed out into a sculpted bust. ---------- */
  const OUTFITS = ["hoodie", "tee", "jacket", "sweater", "fleece"];
  // which outfit a Doodle wears, read from its "body" trait
  function outfitOf(meta, id = 0) {
    const a = ((meta && meta.attributes) || []).find((t) => /body/i.test(t.trait_type || "")); const v = a ? String(a.value).toLowerCase() : "";
    if (/hood/.test(v)) return "hoodie";
    if (/fleece|puff|fur|fluff/.test(v)) return "fleece";
    if (/sweater|turtle|strip|knit|cardigan/.test(v)) return "sweater";
    if (/jacket|coat|suit|blazer|leather|bomber|varsity|tracksuit/.test(v)) return "jacket";
    if (/tee|shirt|tank|jersey|polo/.test(v)) return "tee";
    return OUTFITS[id % OUTFITS.length];
  }
  let cloths = null;
  // cloth surfaces, used both as a faint pattern and as a bump you can see in the light
  function fabrics() {
    if (cloths) return cloths;
    const mk = (rx, ry, draw) => { const t = tex(paint(128, 128, draw)); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); return t; };
    const g = rng(77);
    cloths = {
      knit: mk(10, 8, (x) => {            // rows of V-shaped stitches
        x.fillStyle = "#eeeeee"; x.fillRect(0, 0, 128, 128); x.lineCap = x.lineJoin = "round";
        for (let r = -1; r < 8; r++) for (let c = 0; c < 8; c++) {
          const a = c * 16, b = r * 16;
          x.strokeStyle = "rgba(0,0,0,.16)"; x.lineWidth = 7; x.beginPath(); x.moveTo(a + 1, b + 5); x.lineTo(a + 8, b + 19); x.lineTo(a + 15, b + 5); x.stroke();
          x.strokeStyle = "#ffffff"; x.lineWidth = 4.5; x.beginPath(); x.moveTo(a + 2, b + 3); x.lineTo(a + 8, b + 15); x.lineTo(a + 14, b + 3); x.stroke();
        }
      }),
      rib: mk(26, 1, (x) => { for (let i = 0; i < 8; i++) { const gr = x.createLinearGradient(i * 16, 0, i * 16 + 16, 0); gr.addColorStop(0, "#9a9a9a"); gr.addColorStop(0.5, "#ffffff"); gr.addColorStop(1, "#9a9a9a"); x.fillStyle = gr; x.fillRect(i * 16, 0, 16, 128); } }),
      fuzz: mk(5, 4, (x) => { x.fillStyle = "#d0d0d0"; x.fillRect(0, 0, 128, 128); for (let i = 0; i < 900; i++) { x.fillStyle = i % 2 ? "rgba(255,255,255,.8)" : "rgba(0,0,0,.25)"; x.beginPath(); x.arc(g() * 128, g() * 128, 1.5 + g() * 3.5, 0, 7); x.fill(); } }),
      strands: mk(26, 20, (x) => { x.fillStyle = "#000"; x.fillRect(0, 0, 128, 128); for (let i = 0; i < 520; i++) { const a = g() * 128, b = g() * 128, r = 2.2 + g() * 2.6; for (const [u, v] of [[0, 0], [128, 0], [0, 128], [-128, 0], [0, -128]]) { const gr = x.createRadialGradient(a + u, b + v, 0, a + u, b + v, r); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = gr; x.fillRect(a + u - r, b + v - r, r * 2, r * 2); } } }),
      weave: mk(40, 30, (x) => { x.fillStyle = "#efefef"; x.fillRect(0, 0, 128, 128); x.strokeStyle = "rgba(0,0,0,.1)"; x.lineWidth = 3; for (let i = 0; i <= 128; i += 16) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 128); x.moveTo(0, i); x.lineTo(128, i); x.stroke(); } x.strokeStyle = "rgba(255,255,255,.6)"; x.lineWidth = 2; for (let i = 8; i <= 128; i += 16) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 128); x.moveTo(0, i); x.lineTo(128, i); x.stroke(); } }),
    };
    return cloths;
  }
  const CLOTH_OF = { hoodie: ["weave", 0.95, 0.5, 0], tee: ["weave", 0.9, 0.35, 0], jacket: [null, 0.42, 0, 0], sweater: ["knit", 1, 1.3, 0.03], fleece: ["knit", 1, 1.0, 0.05] };   // pattern, roughness, bump, fuzz length
  const PANTS = ["#5b6bd6", "#3c3558", "#ff8fb8", "#7fd69a", "#ffc978", "#b79cff", "#f4f1ff", "#ff7b6b"], SHOES = ["#ffffff", "#ffffff", "#ffe26e", "#ffb3d1", "#a8dcff", "#d2bfff", "#ffffff"];
  function makeChar(size = 1, pet = false) {
    const F = fabrics();
    const g = new T.Group(); scene.add(g);
    const shadow = new T.Mesh(new T.CircleGeometry(0.85, 20), new T.MeshBasicMaterial({ color: INK, transparent: true, opacity: 0.1, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.07; g.add(shadow);
    const face = new T.Group(); g.add(face);                // turns toward the camera
    const bob = new T.Group(); face.add(bob);               // hops and squashes
    const soft = (color, o = {}) => { const m = o.sheen ? new T.MeshPhysicalMaterial({ color, roughness: 0.9, sheenRoughness: 0.55, sheenColor: new T.Color("#ffffff"), ...o }) : new T.MeshStandardMaterial({ color, roughness: 0.9, ...o }); stds.add(m); return m; };
    const part = (geo, material, parent, x, y, z, sx = 1, sy = 1, sz = 1) => { const m = new T.Mesh(geo, material); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = true; parent.add(m); return m; };
    const cloth = soft("#ffb7d5", { map: F.knit, bumpMap: F.knit, bumpScale: 1.5, roughness: 1, sheen: 0.8 }), sleeve = soft("#ffb7d5", { map: F.knit, bumpMap: F.knit, bumpScale: 1.5, roughness: 1, sheen: 0.8 });
    const trim = soft("#ffb7d5", { map: F.rib, bumpMap: F.rib, bumpScale: 2, roughness: 1, sheen: 0.6 }), skin = soft("#ffe1c4", { roughness: 0.55 });
    const pants = soft(PANTS[0], { map: F.weave, bumpMap: F.weave, bumpScale: 0.6, sheen: 0.4 }), shoeMat = soft("#ffffff", { roughness: 0.4 }), sole = soft("#ffffff", { roughness: 0.65 });
    const ball = new T.SphereGeometry(1, 28, 20), limb = (r, l) => new T.CapsuleGeometry(r, l, 8, 16), arms = [], legs = [], fuzz = []; let collar = null;
    const LAYERS = touchy ? 0 : size >= 1 ? 8 : 5;
    const layerMats = Array.from({ length: LAYERS }, (_, k) => { const m = new T.MeshStandardMaterial({ alphaMap: F.strands, alphaTest: 0.12 + 0.74 * (k + 1) / LAYERS, roughness: 1 }); m.color = cloth.color; stds.add(m); return m; });
    const fluffy = (m, rx, ry, rz) => { layerMats.forEach((lm, k) => { const sh = new T.Mesh(m.geometry, lm); m.add(sh); fuzz.push({ sh, t: (k + 1) / LAYERS, rx, ry, rz }); }); return m; };
    if (pet) {
      [-1, 1].forEach((s) => { const leg = new T.Group(); leg.position.set(s * 0.42, 0.2, 0); bob.add(leg); part(ball, sole, leg, 0, 0, 0.1, 0.3, 0.2, 0.36); legs.push(leg); });
    } else {
      [-1, 1].forEach((s) => {
        const leg = new T.Group(); leg.position.set(s * 0.31, 0.95, 0); bob.add(leg);
        part(limb(0.175, 0.42), pants, leg, 0, -0.36, 0); part(ball, shoeMat, leg, 0, -0.74, 0.1, 0.22, 0.17, 0.36); part(ball, sole, leg, 0, -0.87, 0.1, 0.235, 0.07, 0.38);
        legs.push(leg);
      });
      fluffy(part(ball, cloth, bob, 0, 1.44, 0, 0.92, 0.78, 0.6), 0.92, 0.78, 0.6);                                                   // body
      part(new T.TorusGeometry(0.62, 0.11, 12, 32), trim, bob, 0, 0.92, 0, 1, 0.68, 1).rotation.x = Math.PI / 2;
      collar = part(new T.TorusGeometry(1, 0.26, 14, 36), trim, bob, 0, 2.06, 0); collar.rotation.x = Math.PI / 2;   // ribbed hem
      [-1, 1].forEach((s) => {
        const arm = new T.Group(); arm.position.set(s * 0.93, 1.86, 0); bob.add(arm);
        fluffy(part(limb(0.175, 0.56), sleeve, arm, 0, -0.4, 0), 0.175, 0.46, 0.175); part(new T.TorusGeometry(0.17, 0.06, 10, 20), trim, arm, 0, -0.76, 0).rotation.x = Math.PI / 2; part(ball, skin, arm, 0, -0.95, 0, 0.21, 0.21, 0.21);
        arms.push(arm);
      });
    }
    const card = new T.Group(); card.position.set(0, pet ? 1.42 : 2.68, 0); bob.add(card);
    g.scale.setScalar(size);
    return { g, face, bob, arms, legs, card, cloth, sleeve, trim, skin, pants, shoeMat, shadow, pet, fuzz, collar, flip: 1, turn: 0, step: 0, dust: 0 };
  }
  // Puffs a flat cut-out picture into a rounded shape: the further a point is from the outline, the further it bulges,
  // so heads come out domed and thin bits like hair and ears stay slim. Returns a front shell and a back shell.
  function inflate(source, N, crop) {
    const c = document.createElement("canvas"); c.width = c.height = N; const x = c.getContext("2d"); x.drawImage(source, 0, 0, N, N);
    const a = x.getImageData(0, 0, N, N).data, d = new Float32Array(N * N), BIG = 1e6;
    for (let k = 0; k < N * N; k++) d[k] = a[k * 4 + 3] > 110 ? BIG : 0;
    const get = (i, j) => (i < 0 || i >= N || j < 0 ? 0 : j >= N ? BIG : d[j * N + i]);       // the picture carries on below its bottom edge
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i; if (d[k]) d[k] = Math.min(d[k], get(i - 1, j) + 1, get(i, j - 1) + 1, get(i - 1, j - 1) + 1.414, get(i + 1, j - 1) + 1.414); }
    for (let j = N - 1; j >= 0; j--) for (let i = N - 1; i >= 0; i--) { const k = j * N + i; if (d[k]) d[k] = Math.min(d[k], get(i + 1, j) + 1, get(i, j + 1) + 1, get(i + 1, j + 1) + 1.414, get(i - 1, j + 1) + 1.414); }
    for (let pass = 0; pass < 2; pass++) { const o = d.slice(); for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i; if (o[k]) d[k] = (o[k] * 4 + o[k - 1] + o[k + 1] + o[k - N] + o[k + N]) / 8; } }   // soften the steps
    let cut = N, neck = N;
    if (crop) {   // find the neck: the narrowest row in the lower half of the picture; everything below it is shoulders
      const wide = (j) => { let n = 0; for (let i = 0; i < N; i++) if (d[j * N + i]) n++; return n; };
      let best = N + 1; for (let j = Math.floor(N * 0.52); j < Math.floor(N * 0.94); j++) { const w = wide(j); if (w > 2 && w <= best * 1.04) { if (w < best) best = w; cut = j; neck = w; } }
      cut = Math.min(N - 1, cut + Math.round(N * 0.03));
    }
    const R = N * 0.27, W = 2.7, flat = new Float32Array(N * N * 3), pos = new Float32Array(N * N * 3), back = new Float32Array(N * N * 3), uv = new Float32Array(N * N * 2), idx = [], rev = [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, t = Math.min(1, Math.max(0, d[k] - 0.5) / R), u = 1 - (1 - t) * (1 - t), h = 0.6 * (0.6 * u + 0.4 * Math.sqrt(u)) * Math.min(1, 0.35 + d[k] * 0.33);
      pos[k * 3] = back[k * 3] = ((i + 0.5) / N - 0.5) * W; pos[k * 3 + 1] = back[k * 3 + 1] = (0.5 - (j + 0.5) / N) * W; pos[k * 3 + 2] = h; back[k * 3 + 2] = -h * 0.8; flat[k * 3] = pos[k * 3]; flat[k * 3 + 1] = pos[k * 3 + 1];
      uv[k * 2] = (i + 0.5) / N; uv[k * 2 + 1] = 1 - (j + 0.5) / N;
    }
    for (let j = 0; j < Math.min(N - 1, cut); j++) for (let i = 0; i < N - 1; i++) {
      const p = j * N + i, q = p + 1, r = p + N, s = r + 1; if (!(d[p] || d[q] || d[r] || d[s])) continue;
      idx.push(p, r, s, p, s, q); rev.push(p, s, r, p, q, s);
    }
    const shell = (pp, ii) => { const geo = new T.BufferGeometry(); geo.setAttribute("position", new T.BufferAttribute(pp, 3)); geo.setAttribute("uv", new T.BufferAttribute(uv, 2)); geo.setIndex(ii); geo.computeVertexNormals(); return geo; };
    return { front: shell(pos, idx), back: shell(back, rev), mid: shell(flat, idx), cut: cut / N, neck: (neck / N) * W };
  }
  // the back of the head: the same outline, with the picture smeared into soft patches of its own colours
  function smear(source) {
    const S = 256, tiny = document.createElement("canvas"); tiny.width = tiny.height = 18; tiny.getContext("2d").drawImage(source, 0, 0, 18, 18);
    const c = document.createElement("canvas"); c.width = c.height = S; const x = c.getContext("2d"); x.imageSmoothingEnabled = true;
    for (let k = 0; k < 6; k++) x.drawImage(tiny, 0, 0, S, S);
    x.globalCompositeOperation = "destination-in"; x.drawImage(source, 0, 0, S, S);
    return c;
  }
  // Put a Doodle's picture on a figure. Cut-out pictures also give the figure its colours (outfit from the shoulders,
  // hands from the face), and the Doodle's "body" trait picks the cloth.
  function dress(ch, source, isCut, id = 0, meta = null, N = 64) {
    ch.card.children.forEach((m) => { m.geometry.dispose(); if (m.material.map) m.material.map.dispose(); m.material.dispose(); }); ch.card.clear();
    const front = new T.MeshStandardMaterial({ map: tex(source), alphaTest: 0.5, roughness: 0.58 });
    let shells = null; try { shells = inflate(source, N, isCut && !ch.pet); } catch {}
    if (shells) {
      const rear = new T.MeshStandardMaterial({ map: tex(smear(source)), alphaTest: 0.5, roughness: 0.7, side: T.DoubleSide });
      const a = new T.Mesh(shells.front, front), b = new T.Mesh(shells.back, rear), mid = new T.Mesh(shells.mid, rear);
      if (!ch.pet) { ch.card.position.y = 2.02 - 1.35 + shells.cut * 2.7; const r = Math.min(0.62, Math.max(0.3, shells.neck / 2 + 0.06)); ch.collar.scale.set(r, r * 0.74, r); ch.collar.visible = shells.cut < 0.99; }
      a.castShadow = b.castShadow = true; a.userData.ao = b.userData.ao = true; ch.card.add(a, b, mid);
    } else { front.side = T.DoubleSide; const flat = new T.Mesh(new T.PlaneGeometry(2.7, 2.7), front); flat.castShadow = true; ch.card.add(flat); }
    if (ch.pet) return;
    const kind = outfitOf(meta, id), [weave, rough, bump, fur] = CLOTH_OF[kind], F = fabrics();
    ch.fuzz.forEach(({ sh, t, rx, ry, rz }) => { sh.visible = fur > 0 && !(kind === "tee" && rx < 0.3); sh.scale.set(1 + fur * t / rx, 1 + fur * t / ry, 1 + fur * t / rz); });
    [ch.cloth, ch.sleeve].forEach((m) => { m.map = m.bumpMap = weave ? F[weave] : null; m.roughness = rough; m.bumpScale = bump; m.needsUpdate = true; });
    ch.pants.color.set(PANTS[id % PANTS.length]); ch.shoeMat.color.set(SHOES[(id >> 3) % SHOES.length]);
    if (isCut) {
      try {
        const x = source.getContext("2d"), n = source.width;
        const pick = (spots, ms) => { for (const [fx, fy] of spots) { const p = x.getImageData(Math.round(n * fx), Math.round(n * fy), 1, 1).data; if (p[3] > 200 && p[0] + p[1] + p[2] > 150) { ms.forEach((m) => m.color.setRGB(p[0] / 255, p[1] / 255, p[2] / 255, T.SRGBColorSpace)); return; } } };
        pick([[0.38, 0.985], [0.62, 0.985], [0.32, 0.985], [0.68, 0.985], [0.5, 0.985]], [ch.cloth, ch.trim]);
        pick([[0.5, 0.62], [0.45, 0.6], [0.55, 0.6], [0.5, 0.5]], [ch.skin]);
      } catch {}
    }
    ch.sleeve.color.copy(kind === "tee" ? ch.skin.color : ch.cloth.color); if (kind === "tee") { ch.sleeve.map = ch.sleeve.bumpMap = null; ch.sleeve.roughness = 0.55; ch.sleeve.needsUpdate = true; }
  }
  // mode: "walk", "air", "dance" or "idle"
  function animateChar(ch, dt, mode, speed = 9) {
    const moving = mode === "walk";
    ch.step += dt * (moving ? speed * 1.25 : 0);
    const sw = moving ? Math.sin(ch.step) : 0, id = ch.g.id, ease = Math.min(1, dt * 16);
    let hop = moving ? Math.abs(sw) * 0.16 : 0, tilt = moving ? sw * 0.05 : Math.sin(time * 1.6 + id) * 0.015, swing = sw * 0.8, raiseL = -0.1, raiseR = 0.1, stride = sw * 0.7, kick = 0, sy = 1 + Math.sin(time * 2.2 + id) * 0.012;
    if (mode === "air") { raiseL = -2.5; raiseR = 2.5; swing = 0; stride = 0.35; sy = 1.05; }
    if (mode === "dance") { const d = time * 9; hop = Math.abs(Math.sin(d)) * 0.4; tilt = Math.sin(d) * 0.16; raiseL = -2.3 + Math.sin(d * 2) * 0.6; raiseR = 2.3 + Math.sin(d * 2) * 0.6; swing = 0; stride = 0; kick = Math.sin(d) * 0.4; ch.flip = Math.floor(time * 2.6) % 2 ? 1 : -1; }
    if (ch.pet) hop = moving ? Math.abs(Math.sin(ch.step * 1.3)) * 0.45 : Math.max(0, Math.sin(time * 3 + id)) * 0.06;
    ch.bob.position.y = hop; ch.bob.scale.y = sy;
    if (!ch.pet) {
      ch.legs[0].rotation.x = stride; ch.legs[1].rotation.x = -stride; ch.legs[0].rotation.z = ch.legs[1].rotation.z = kick;
      [[ch.arms[0], -swing, raiseL], [ch.arms[1], swing, raiseR]].forEach(([arm, sx, rz]) => { arm.rotation.x += (sx - arm.rotation.x) * ease; arm.rotation.z += (rz - arm.rotation.z) * ease; });
    }
    // the figure looks toward the camera, turned a little the way it is heading so you see it in the round
    ch.turn += (ch.flip * (moving ? 0.62 : 0.3) - ch.turn) * Math.min(1, dt * 7);
    ch.face.rotation.y = cam.yaw + ch.turn;
    ch.card.rotation.z = tilt;
    if (moving) { ch.dust -= dt; if (ch.dust <= 0) { ch.dust = 0.24; const p = ch.g.position; puff(p.x, p.y + 0.15, p.z, { size: 0.18, alpha: 0.55, life: 0.6, grow: 1.6, vy: 0.5 }); } }
  }
  function dressPlayer() {
    if (!built || !state.img) return;
    if (state.cut) dress(player.ch, state.cut, true, state.id, state.meta, touchy ? 80 : 112); else dress(player.ch, state.img, false, state.id, state.meta, 80);
    if (easel) { if (easel.map) easel.map.dispose(); easel.map = tex(state.img); easel.needsUpdate = true; }
    $("worldWho").textContent = `#${state.id} · change`;
  }

  /* =========================================================
     BUILDING THE ISLAND
     ========================================================= */
  function build() {
    scene = new T.Scene();
    scene.fog = new T.Fog("#d5e6f6", 150, 560);
    camera = new T.PerspectiveCamera(58, 1, 0.3, 1200);
    hemi = new T.HemisphereLight("#ffffff", "#ffc9e2", HEMI); scene.add(hemi);
    {   // a photo studio wrapped round the whole island: pale sky above, warm floor below, and big soft lamps
      const studio = new T.Scene(), pm = new T.PMREMGenerator(renderer);
      studio.add(new T.Mesh(new T.SphereGeometry(60, 32, 16), new T.MeshBasicMaterial({ side: T.BackSide, map: tex(paint(4, 256, (x) => { const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, "#bcdcff"); g.addColorStop(0.45, "#f4f8ff"); g.addColorStop(0.55, "#ffeede"); g.addColorStop(1, "#cfe3c4"); x.fillStyle = g; x.fillRect(0, 0, 4, 256); })) })));
      [[0, 40, 0, 22, "#ffffff", 2.2], [34, 18, -24, 12, "#fff0d2", 3.2], [-36, 12, 22, 12, "#dfe9ff", 1.8]].forEach(([x, y, z, r, c, k]) => { const m = new T.Mesh(new T.SphereGeometry(r, 20, 14), new T.MeshBasicMaterial({ color: c })); m.material.color.multiplyScalar(k); m.position.set(x, y, z); studio.add(m); });
      if (!SkyClass) scene.environment = pm.fromScene(studio, 0.03).texture; pm.dispose();
    }
    sun = new T.DirectionalLight("#fff3d6", SUN); sun.castShadow = true;
    sun.shadow.mapSize.set(touchy ? 2048 : 4096, touchy ? 2048 : 4096);
    Object.assign(sun.shadow.camera, { left: -52, right: 52, top: 52, bottom: -52, near: 1, far: 220 }); sun.shadow.camera.updateProjectionMatrix(); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.06;
    scene.add(sun, sun.target);
    lamp = new T.PointLight("#ffe2a8", 0, 26, 1.6); scene.add(lamp);       // a warm glow that follows you at night
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = EXPO;      // film-style exposure: bright things roll off softly instead of clipping

    const R = rng(9369);
    const lay = (geo, material, x, z, y) => { const m = mesh(geo, material, x, y, z, scene, { receive: true }); m.rotation.x = -Math.PI / 2; return m; };

    // sky: a day dome, a night dome that fades in over it, real stars, and the sun
    const dome = (stops) => new T.Mesh(new T.SphereGeometry(900, 24, 16), new T.MeshBasicMaterial({ side: T.BackSide, fog: false, depthWrite: false, transparent: true,
      map: tex(paint(4, 256, (x) => { const g = x.createLinearGradient(0, 0, 0, 256); stops.forEach(([a, c]) => g.addColorStop(a, c)); x.fillStyle = g; x.fillRect(0, 0, 4, 256); })) }));
    const SUN_AT = new T.Vector3(260, 200, -420).normalize();
    const realSky = (r, dim = 1) => { const k = new SkyClass(); if (dim !== 1) k.material.fragmentShader = k.material.fragmentShader.replace("vec4( retColor, 1.0 )", `vec4( retColor * ${dim.toFixed(2)}, 1.0 )`); k.geometry = new T.SphereGeometry(r, 32, 16); const u = k.material.uniforms; u.turbidity.value = 1.8; u.rayleigh.value = 2.1; u.mieCoefficient.value = 0.0035; u.mieDirectionalG.value = 0.84; u.sunPosition.value.copy(SUN_AT); k.material.depthWrite = false; return k; };
    const day = SkyClass ? realSky(900, 0.46) : dome([[0, "#7cc0ff"], [0.42, "#bfe0ff"], [0.5, "#ffe4f1"], [0.56, "#fff1d6"], [1, "#fff1d6"]]); day.renderOrder = -3; scene.add(day);
    if (SkyClass) {   // light the island with the sky itself, so reflections and shade take their colour from it
      const studio = new T.Scene(), pm = new T.PMREMGenerator(renderer); studio.add(realSky(60));
      const floor = new T.Mesh(new T.CircleGeometry(60, 24), new T.MeshBasicMaterial({ color: "#9bbf8c" })); floor.rotation.x = -Math.PI / 2; floor.position.y = -1; studio.add(floor);
      scene.environment = pm.fromScene(studio, 0.02).texture; pm.dispose();
    }
    skyNight = dome([[0, "#17143a"], [0.38, "#3a2f7a"], [0.5, "#8a5cc0"], [0.56, "#ff9ec7"], [1, "#ff9ec7"]]); skyNight.renderOrder = -2; skyNight.material.opacity = 0; scene.add(skyNight);
    const sp = new Float32Array(500 * 3); for (let i = 0; i < 500; i++) { const a = R() * 6.283, e = 0.12 + R() * 1.3; sp[i * 3] = Math.cos(a) * Math.cos(e) * 800; sp[i * 3 + 1] = Math.sin(e) * 800; sp[i * 3 + 2] = Math.sin(a) * Math.cos(e) * 800; }
    const sg = new T.BufferGeometry(); sg.setAttribute("position", new T.BufferAttribute(sp, 3));
    skyStars = new T.Points(sg, new T.PointsMaterial({ color: "#ffffff", size: 3.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false })); skyStars.renderOrder = -1; scene.add(skyStars);
    const halo = new T.Sprite(new T.SpriteMaterial({ map: tex(paint(256, 256, (x) => { const g = x.createRadialGradient(128, 128, 20, 128, 128, 128); g.addColorStop(0, "rgba(255,252,225,1)"); g.addColorStop(0.28, "rgba(255,240,170,.95)"); g.addColorStop(0.32, "rgba(255,240,170,.35)"); g.addColorStop(1, "rgba(255,240,170,0)"); x.fillStyle = g; x.fillRect(0, 0, 256, 256); })), transparent: true, depthWrite: false, fog: false }));
    halo.scale.set(150, 150, 1); halo.position.set(260, 200, -420); halo.visible = !SkyClass; scene.add(halo);

    // sea with drifting wave lines and a foamy shoreline
    const rip = document.createElement("canvas"); rip.width = rip.height = 256;
    {
      const x = rip.getContext("2d"), im = x.createImageData(256, 256), waves = [[1, 2, 0], [3, 1, 1.3], [2, -3, 2.1], [5, 4, 0.7], [-4, 6, 3.3], [9, -7, 1.9]];
      for (let v = 0; v < 256; v++) for (let u = 0; u < 256; u++) {
        let dx = 0, dy = 0; for (const [a, b, p] of waves) { const c = Math.cos(((a * u + b * v) / 256) * 6.2832 + p) / (Math.abs(a) + Math.abs(b)); dx += a * c; dy += b * c; }
        const l = Math.hypot(dx, dy, 1), o = (v * 256 + u) * 4; im.data[o] = (-dx / l * 0.5 + 0.5) * 255; im.data[o + 1] = (-dy / l * 0.5 + 0.5) * 255; im.data[o + 2] = (1 / l * 0.5 + 0.5) * 255; im.data[o + 3] = 255;
      }
      x.putImageData(im, 0, 0);
    }
    const waveTex = new T.CanvasTexture(rip); waveTex.wrapS = waveTex.wrapT = T.RepeatWrapping; waveTex.repeat.set(57, 57); waveTex.anisotropy = 16;
    water = lay(new T.CircleGeometry(800, 48), new T.MeshStandardMaterial({ color: "#4aa6dd", roughness: 0.07, metalness: 0, normalMap: waveTex, normalScale: new T.Vector2(0.3, 0.3) }), 0, 0, SEA); water.receiveShadow = false;
    foam = lay(new T.RingGeometry(85.2, 88, 80), new T.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.8 }), 0, 0, SEA + 0.04); foam.receiveShadow = false;

    // paler shallows round the shore, a second line of foam, and glints of sun on the water
    lay(new T.RingGeometry(84, 108, 80), new T.MeshBasicMaterial({ transparent: true, depthWrite: false, map: tex(paint(256, 256, (x) => { const g = x.createRadialGradient(128, 128, 98, 128, 128, 128); g.addColorStop(0, "rgba(214,247,255,.75)"); g.addColorStop(1, "rgba(214,247,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 256, 256); })) }), 0, 0, SEA + 0.02).receiveShadow = false;
    foam2 = lay(new T.RingGeometry(89.6, 90.5, 80), new T.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.5 }), 0, 0, SEA + 0.05); foam2.receiveShadow = false;
    for (let k = 0; k < 2; k++) {
      const gp = new Float32Array(110 * 3); for (let i = 0; i < 110; i++) { const a = R() * 6.283, r = 96 + R() * 260; gp[i * 3] = Math.sin(a) * r; gp[i * 3 + 1] = SEA + 0.12; gp[i * 3 + 2] = Math.cos(a) * r; }
      const gg = new T.BufferGeometry(); gg.setAttribute("position", new T.BufferAttribute(gp, 3));
      const pt = new T.Points(gg, new T.PointsMaterial({ color: "#ffffff", size: 1.5, transparent: true, depthWrite: false })); scene.add(pt); glints.push(pt);
    }
    buildPier(); buildBoats();

    // the land: one big sheet pushed up into hills, coloured sand at the edge and greens further in
    const land = new T.PlaneGeometry(200, 200, 200, 200); land.rotateX(-Math.PI / 2);
    const lp = land.attributes.position, lc = new Float32Array(lp.count * 3), c1 = new T.Color(), c2 = new T.Color();
    for (let i = 0; i < lp.count; i++) {
      const x = lp.getX(i), z = lp.getZ(i), h = gy(x, z), r = Math.hypot(x, z); lp.setY(i, h);
      c1.set("#a2e6b4").lerp(c2.set("#c9f4c0"), 0.5 + 0.5 * Math.sin(x * 0.11 + 2) * Math.cos(z * 0.13));
      c1.lerp(c2.set("#c6efff"), 0.35 * smooth(0.5, 1, Math.sin(x * 0.05 - 1) * Math.sin(z * 0.045 + 2)));       // a few minty-blue meadows
      c1.lerp(c2.set("#8cdaa4"), 0.5 * smooth(0.5, 0.9, Math.sin(x * 0.31 + z * 0.17) * Math.cos(z * 0.27 - x * 0.12)));   // darker clumps of grass
      if (h > 5) c1.lerp(c2.set("#e3f9cf"), Math.min(1, (h - 5) / 7) * 0.7);
      // worn footpaths from the plaza to each place, with a wobbly edge and darker grass beside them
      let pd = 99; for (const p of PLACES) pd = Math.min(pd, distToPath(p, x, z));
      const wob = Math.sin(x * 0.9 + z * 0.4) * 0.35 + Math.cos(z * 1.1 - x * 0.3) * 0.3;
      c1.lerp(c2.set("#86d49b"), 0.5 * smooth(4.4, 2.8, pd + wob)); c1.lerp(c2.set("#fbe6c2"), smooth(2.7, 1.7, pd + wob));
      c1.lerp(c2.set("#ffe9bd"), smooth(73, 79, r)); c1.lerp(c2.set("#f0d39c"), 0.65 * smooth(82.3, 85, r));   // sand, then wet sand at the waterline
      lc[i * 3] = c1.r; lc[i * 3 + 1] = c1.g; lc[i * 3 + 2] = c1.b;
    }
    land.setAttribute("color", new T.BufferAttribute(lc, 3)); land.computeVertexNormals();
    const tufts = tex(paint(512, 512, (x) => {
      x.fillStyle = "#e9e9e9"; x.fillRect(0, 0, 512, 512); const g = rng(7); x.lineCap = "round";
      for (let i = 0; i < 60; i++) { x.fillStyle = i % 2 ? "rgba(255,255,255,.35)" : "rgba(40,70,40,.1)"; x.beginPath(); x.ellipse(g() * 512, g() * 512, 20 + g() * 50, 14 + g() * 30, g() * 3, 0, 7); x.fill(); }
      for (let i = 0; i < 9000; i++) { const a = g() * 512, b = g() * 512, an = g() * 6.28, l = 3 + g() * 8; x.strokeStyle = i % 3 ? "rgba(30,70,35,.22)" : "rgba(255,255,255,.5)"; x.lineWidth = 0.8 + g() * 1.2; x.beginPath(); x.moveTo(a, b); x.lineTo(a + Math.cos(an) * l, b + Math.sin(an) * l); x.stroke(); }
    }));
    tufts.wrapS = tufts.wrapT = T.RepeatWrapping; tufts.repeat.set(34, 34);
    const ground = new T.Mesh(land, new T.MeshToonMaterial({ vertexColors: true, map: tufts, bumpMap: tufts, bumpScale: 1.6, roughness: 0.95, gradientMap: (mat("#fff"), ramp) })); ground.receiveShadow = true; scene.add(ground);

    // a patch of colour under the plaza and each place, with an inked edge
    const tiles = new T.MeshToonMaterial({ gradientMap: ramp, map: tex(paint(512, 512, (x) => {
      x.translate(256, 256); const cols = ["#ffe3f1", "#fff6dc", "#ffd3e8", "#f4e6ff"];
      for (let ring = 6; ring >= 1; ring--) { const r0 = ring * 42, n = ring * 6; for (let k = 0; k < n; k++) { x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, r0, (k / n) * 6.2832 + ring * 0.3, ((k + 1) / n) * 6.2832 + ring * 0.3); x.closePath(); x.fillStyle = cols[(k + ring) % 4]; x.fill(); x.strokeStyle = "rgba(43,37,64,.3)"; x.lineWidth = 2.5; x.stroke(); } }
    })) });
    // the ground under each place carries its own faint pattern: paw prints, stars, film frames, pixels, paint splats
    const themed = (kind, color) => new T.MeshToonMaterial({ gradientMap: ramp, map: tex(paint(512, 512, (x) => {
      x.fillStyle = color; x.fillRect(0, 0, 512, 512); const g = rng(kind.length * 7 + 3), d = tone(color, -0.08), l = tone(color, 0.05);
      for (let i = 0; i < 60; i++) { x.fillStyle = i % 2 ? l : d; x.globalAlpha = 0.5; x.beginPath(); x.arc(g() * 512, g() * 512, 2 + g() * 4, 0, 7); x.fill(); } x.globalAlpha = 1;
      for (let i = 0; i < 20; i++) {
        const a = 30 + g() * 452, b = 30 + g() * 452; x.save(); x.translate(a, b); x.rotate(g() * 6.28); x.fillStyle = d; x.strokeStyle = d; x.lineWidth = 4;
        if (kind === "garden") { x.beginPath(); x.ellipse(0, 6, 11, 9, 0, 0, 7); x.fill(); [[-12, -8], [-4, -15], [5, -15], [13, -8]].forEach(([u, v]) => { x.beginPath(); x.arc(u, v, 4.6, 0, 7); x.fill(); }); }
        else if (kind === "pad") { x.beginPath(); for (let k = 0; k < 10; k++) { const an = k * 0.6283, rr2 = k % 2 ? 6 : 14; x[k ? "lineTo" : "moveTo"](Math.cos(an) * rr2, Math.sin(an) * rr2); } x.fill(); }
        else if (kind === "cinema") { x.strokeRect(-14, -10, 28, 20); x.fillRect(-14, -16, 6, 4); x.fillRect(-3, -16, 6, 4); x.fillRect(8, -16, 6, 4); }
        else if (kind === "arcade") { [[0, 0], [8, 0], [-8, 0], [0, 8], [0, -8]].forEach(([u, v]) => x.fillRect(u - 4, v - 4, 8, 8)); }
        else { x.fillStyle = ["#ff8fb8", "#ffe26e", "#8fc7ff", "#b79cff", "#8fe3b0"][i % 5]; x.globalAlpha = 0.6; x.beginPath(); x.arc(0, 0, 12 + g() * 8, 0, 7); x.fill(); x.beginPath(); x.arc(14, 10, 5, 0, 7); x.fill(); x.beginPath(); x.arc(-12, 13, 3.5, 0, 7); x.fill(); }
        x.restore();
      }
    })) });
    const patch = (x, z, y, r, m) => { lay(new T.CircleGeometry(r, 56), m, x, z, y + 0.05); };
    patch(0, 0, 1.4, 11.5, tiles);
    PLACES.forEach((p) => patch(p.x, p.z, p.h, 13.5, themed(p.k, p.color)));

    // stepping stones from the plaza out to every place (drawn as two cheap batches), and lamp posts beside them
    const spots = [];
    PLACES.forEach((p) => {
      const len = Math.hypot(p.x, p.z), n = Math.floor((len - 25.5) / 2.5), nx = -p.z / len, nz = p.x / len;
      for (let i = 0; i <= n; i++) { const t = (12.8 + i * 2.5) / len, s = i % 2 ? 0.55 : -0.55; spots.push([p.x * t + nx * s, p.z * t + nz * s]); }
      [0.3, 0.5, 0.7].forEach((t, i) => lampPost(p.x * t + nx * (i % 2 ? 3.9 : -3.9), p.z * t + nz * (i % 2 ? 3.9 : -3.9)));
    });
    const stoneGeo = new T.CylinderGeometry(1.05, 1.15, 0.2, 14), dm = new T.Object3D();
    const stones = new T.InstancedMesh(stoneGeo, mat("#fff6dc"), spots.length), stoneInk = new T.InstancedMesh(stoneGeo, new T.MeshBasicMaterial({ color: INK, side: T.BackSide }), spots.length);
    spots.forEach(([x, z], i) => { dm.position.set(x, gy(x, z) + 0.07, z); dm.rotation.y = i * 1.7; dm.scale.set(1, 1, 0.8); dm.updateMatrix(); stones.setMatrixAt(i, dm.matrix); dm.scale.set(1.07, 1.5, 0.87); dm.updateMatrix(); stoneInk.setMatrixAt(i, dm.matrix); });
    stones.receiveShadow = true; scene.add(stones);

    // rainbow behind the plaza, resting on two clouds; the garden path runs under it
    const RB = { z: -13, y: gy(0, -13) - 0.4 };
    ["#ff7b9c", "#ffb35c", "#ffe566", "#7fe0a0", "#7cc4ff", "#b592ff"].forEach((c, i) => mesh(new T.TorusGeometry(15.4 - i * 0.85, 0.45, 10, 64, Math.PI), new T.MeshBasicMaterial({ color: c }), 0, RB.y, RB.z));
    [15.88, 10.68].forEach((r) => mesh(new T.TorusGeometry(r, 0.06, 6, 64, Math.PI), glow(INK), 0, RB.y, RB.z));
    [-13, 13].forEach((x) => {
      const g = at(x, RB.z);
      [[0, 0.7, 0, 3.2], [2.3, 0.3, 0.6, 2.2], [-2.3, 0.3, 0.5, 2.3], [0.6, 0.4, 2, 2]].forEach(([a, b, c, r]) => { const p = mesh(new T.SphereGeometry(r, 16, 12), "#ffffff", a, b, c, g, { t: 0.1 }); p.scale.y = 0.62; });
      colliders.push({ x, z: RB.z, r: 3.6, soft: true });
    });

    // fountain in the plaza: two tiers, a pink ball on top, and water arcing out
    const fo = new T.Group(); fo.position.y = 1.4; scene.add(fo);
    mesh(new T.CylinderGeometry(3.1, 3.4, 0.9, 32), "#fff6dc", 0, 0.45, 0, fo);
    mesh(new T.CircleGeometry(2.75, 32), glow("#8fd6ff"), 0, 0.92, 0, fo).rotation.x = -Math.PI / 2;
    mesh(new T.CylinderGeometry(0.45, 0.6, 1.5, 14), "#fff6dc", 0, 1.6, 0, fo);
    mesh(new T.CylinderGeometry(1.5, 1.1, 0.4, 24), "#ffd9ec", 0, 2.5, 0, fo);
    mesh(new T.CircleGeometry(1.3, 24), glow("#8fd6ff"), 0, 2.72, 0, fo).rotation.x = -Math.PI / 2;
    mesh(new T.CylinderGeometry(0.2, 0.3, 0.9, 10), "#fff6dc", 0, 3.1, 0, fo);
    mesh(new T.SphereGeometry(0.6, 18, 14), "#ff9ec7", 0, 3.9, 0, fo);
    for (let i = 0; i < 18; i++) drops.push({ m: mesh(new T.SphereGeometry(0.13, 8, 6), glow("#d6f1ff"), 0, 3, 0, fo, { line: false, noShadow: true }), a: (i % 6) * Math.PI / 3, ph: i / 18 });
    colliders.push({ x: 0, z: 0, r: 3.5, soft: true });
    [0.8, 2.35, 3.95, 5.5].forEach((a, i) => {
      const g = at(Math.sin(a) * 9.3, Math.cos(a) * 9.3); g.rotation.y = a + Math.PI; const c = ["#ff9ec7", "#9ad8ff", "#c3a6ff", "#ffe26e"][i];
      mesh(new T.BoxGeometry(2.6, 0.22, 0.9), c, 0, 0.75, 0, g); mesh(new T.BoxGeometry(2.6, 0.9, 0.2), c, 0, 1.35, -0.42, g);
      [-1, 1].forEach((s) => mesh(new T.BoxGeometry(0.2, 0.7, 0.7), "#fff6dc", s, 0.35, 0, g, { t: 0.04 }));
      colliders.push({ x: g.position.x, z: g.position.z, r: 1.1 });
    });

    // party flags and lights strung between tall poles round the plaza, and a signpost pointing to every place
    const poles = [1.23, 2.48, 3.8, 5.05].map((a) => { const x = Math.sin(a) * 13.2, z = Math.cos(a) * 13.2, g = at(x, z); mesh(new T.CylinderGeometry(0.14, 0.2, 6.4, 10), "#fff6dc", 0, 3.2, 0, g, { t: 0.05 }); mesh(new T.SphereGeometry(0.34, 12, 10), "#ff7fb0", 0, 6.6, 0, g, { t: 0.05 }); colliders.push({ x, z, r: 0.35 }); return new T.Vector3(x, g.position.y + 6.3, z); });
    const flagGeo = new T.BufferGeometry(); flagGeo.setAttribute("position", new T.BufferAttribute(new Float32Array([-0.3, 0, 0, 0.3, 0, 0, 0, -0.72, 0]), 3)); flagGeo.computeVertexNormals();
    const bulbSpots = [], flagCols = ["#ff7fb0", "#ffe26e", "#7cc4ff", "#8fe3b0", "#c3a6ff", "#ffb35c"];
    poles.forEach((a, i) => {
      const b = poles[(i + 1) % poles.length], pts3 = [];
      for (let k = 0; k <= 16; k++) { const t = k / 16, p = a.clone().lerp(b, t); p.y -= Math.sin(t * Math.PI) * (i === 3 ? 0.9 : 1.7); pts3.push(p); if (k % 2 && k < 16) { const f = mesh(flagGeo, flagCols[(k + i) % 6], p.x, p.y, p.z, scene, { line: false }); f.rotation.y = Math.atan2(b.x - a.x, b.z - a.z) + Math.PI / 2; } else if (k > 0 && k < 16) bulbSpots.push(p); }
      scene.add(new T.Line(new T.BufferGeometry().setFromPoints(pts3), new T.LineBasicMaterial({ color: INK })));
    });
    const bulbs = new T.InstancedMesh(new T.SphereGeometry(0.17, 8, 6), glow("#fff3b0"), bulbSpots.length); bulbSpots.forEach((p, i) => { dm.position.copy(p); dm.position.y -= 0.16; dm.rotation.set(0, 0, 0); dm.scale.setScalar(1); dm.updateMatrix(); bulbs.setMatrixAt(i, dm.matrix); }); scene.add(bulbs);
    const sp0 = at(Math.sin(0.4) * 12.6, Math.cos(0.4) * 12.6); mesh(new T.CylinderGeometry(0.13, 0.17, 5, 8), "#e0b684", 0, 2.5, 0, sp0, { t: 0.05 }); mesh(new T.SphereGeometry(0.26, 10, 8), "#ff9ec7", 0, 5.1, 0, sp0, { t: 0.04 });
    PLACES.forEach((p, i) => board(p.name.toUpperCase(), 2.9, 0.52, ["#ffd9ec", "#d9d4ff", "#ffe9a8", "#c9ecff", "#ffd6c2"][i], INK, sp0, 0, 4.5 - i * 0.62, 0, Math.atan2(p.x - sp0.position.x, p.z - sp0.position.z) - Math.PI / 2).children.forEach((c) => { c.position.x = 1.5; }));
    colliders.push({ x: sp0.position.x, z: sp0.position.z, r: 0.4 });
    // a picnic on the grass
    const pic = at(-17, 27); pic.rotation.y = 0.5;
    lie(mesh(new T.PlaneGeometry(4.4, 4.4), new T.MeshToonMaterial({ gradientMap: ramp, map: tex(paint(128, 128, (x) => { for (let a = 0; a < 8; a++) for (let b = 0; b < 8; b++) { x.fillStyle = (a + b) % 2 ? "#ff9ec7" : "#fff6f9"; x.fillRect(a * 16, b * 16, 16, 16); } x.strokeStyle = INK; x.lineWidth = 6; x.strokeRect(0, 0, 128, 128); })) }), 0, 0.12, 0, pic));
    mesh(new T.BoxGeometry(1.2, 0.7, 0.9), tx("planks", "#e0b684"), 0.8, 0.47, -0.5, pic); mesh(new T.TorusGeometry(0.42, 0.06, 6, 16, Math.PI), INK, 0.8, 0.82, -0.5, pic);
    [[-0.7, 0.5, "#ff5d8f"], [-1.1, 0.1, "#ff5d8f"], [-0.4, -0.9, "#ffe26e"]].forEach(([x, z, c]) => mesh(new T.SphereGeometry(0.2, 10, 8), c, x, 0.32, z, pic, { t: 0.03 }));
    mesh(new T.CylinderGeometry(0.5, 0.5, 0.06, 16), "#ffffff", -0.8, 0.17, -0.4, pic, { t: 0.03 }); mesh(new T.CylinderGeometry(0.34, 0.3, 0.3, 14), "#ffc978", -0.8, 0.34, -0.4, pic, { t: 0.03 });

    // the five places
    PLACES.forEach((p) => {
      const s = label(`${p.icon} ${p.name}`, true); s.position.set(p.x, p.h + 15.5, p.z); scene.add(s); p.sign = s;
      const g = new T.Group(); g.position.set(p.x, p.h, p.z); g.rotation.y = Math.atan2(-p.x, -p.z); scene.add(g); p.g = g;   // +z of the group points at the plaza
      ({ garden: buildGarden, pad: buildPad, cinema: buildCinema, arcade: buildArcade, studio: buildStudio })[p.k](p, g, R);
    });

    buildLighthouse(); buildLookout(); buildSky(); buildBeach(R);
    // a few more bounce pads dotted about, just for fun
    [[-22, -20, 20], [14, 34, 20], [-60, 22, 22], [30, -40, 20]].forEach(([x, z, v], i) => bouncePad(x, z, gy(x, z), v, ["#c3a6ff", "#9ad8ff", "#ffc978", "#8fe3b0"][i]));

    // lollipop trees (some striped), bushes, rocks and flowers; nothing grows on paths, in places or under the sky islands
    const keep = [{ x: P1.x, z: P1.z, r: 9 }, { x: P2.x, z: P2.z, r: 10 }, { x: HILL_A.x, z: HILL_A.z, r: 7 }, { x: HILL_B.x, z: HILL_B.z, r: 7 }, { x: ball.x, z: ball.z, r: 4 }];
    const clear = (x, z, pad) => Math.hypot(x, z) > 14 + pad && Math.hypot(x, z) < 72
      && PLACES.every((p) => Math.hypot(p.x - x, p.z - z) > 15.5 + pad && distToPath(p, x, z) > 4.6 + pad) && keep.every((k) => Math.hypot(k.x - x, k.z - z) > k.r);
    const free = (x, z, pad) => clear(x, z, pad) && !colliders.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + 1.8);
    const treeColors = ["#ff9ec7", "#ffc978", "#9ad8ff", "#c3a6ff", "#8fe3b0", "#ffe26e"], pines = ["#7fd6b0", "#8be0b6", "#93dcc6"];
    const swirls = treeColors.map((c) => new T.MeshToonMaterial({ gradientMap: ramp, map: tex(paint(128, 128, (x) => { x.fillStyle = c; x.fillRect(0, 0, 128, 128); x.fillStyle = "rgba(255,255,255,.75)"; for (let i = -1; i < 5; i++) { x.beginPath(); x.moveTo(i * 32, 0); x.lineTo(i * 32 + 14, 0); x.lineTo(i * 32 + 46, 128); x.lineTo(i * 32 + 32, 128); x.fill(); } })) }));
    // five kinds of tree: puffy fruit trees, lollipops, pines, gem trees and double scoops with a cherry on top
    const growTree = (x, z, n) => {
      const g = at(x, z); g.userData.own = true; const c = treeColors[n % 6], kind = n % 5, h = 3 + R() * 2.6; let r = 1.4 + R() * 0.9, topY = h + r * 0.7;
      const trunk = (hh, r0, col = "#fff3e2", band = "#f0cfa6") => { mesh(new T.CylinderGeometry(r0, r0 * 1.5, hh + 0.6, 10), col, 0, hh / 2 - 0.3, 0, g, { t: 0.05 }); [0.25, 0.5, 0.75].forEach((t) => { const rr2 = r0 * 1.5 - r0 * 0.5 * (hh * t + 0.3) / (hh + 0.6) + 0.02; mesh(new T.CylinderGeometry(rr2, rr2, 0.1, 10), band, 0, hh * t, 0, g, { line: false, noShadow: true }); }); };
      if (kind === 0) {
        trunk(h, 0.26); const hi = tone(c, 0.07);
        [[0, 0, 0, 1], [1.05, -0.3, 0.2, 0.72], [-1, -0.2, -0.3, 0.75], [0.2, 0.85, -0.2, 0.7], [-0.3, 0.1, 0.95, 0.66], [0.3, -0.1, -0.95, 0.6]].forEach(([a, b, d, k]) => mesh(new T.SphereGeometry(r * k, 16, 12), c, a * r, topY + b * r, d * r, g));
        [[-0.4, 0.62, 0.55, 0.36], [0.75, 0.42, 0.5, 0.24], [-0.95, 0.25, -0.1, 0.26]].forEach(([a, b, d, k]) => mesh(new T.SphereGeometry(r * k, 12, 10), hi, a * r, topY + b * r, d * r, g, { line: false, noShadow: true }));
        for (let k = 0; k < 6; k++) { const a = k * 1.05 + n, e = 0.2 + (k % 3) * 0.35; mesh(new T.SphereGeometry(0.2, 10, 8), k % 2 ? "#ff5d8f" : "#fff07a", Math.sin(a) * Math.cos(e) * r * 1.12, topY + Math.sin(e) * r * 0.9 - 0.3, Math.cos(a) * Math.cos(e) * r * 1.12, g, { t: 0.03, noShadow: true }); }
        r *= 1.5;
      } else if (kind === 1) {
        trunk(h, 0.2, "#ffffff", "#ff9ec7"); const head = mesh(new T.SphereGeometry(r * 1.15, 24, 16), swirls[n % 6], 0, topY, 0, g); head.scale.z = 0.42; head.rotation.y = R() * 3;
        mesh(new T.TorusGeometry(0.34, 0.1, 6, 14), "#ff7fb0", 0, h - 0.5, 0.05, g, { noShadow: true });
      } else if (kind === 2) {
        trunk(1.4, 0.3, "#e9c9a4", "#d8b189"); const pc = pines[n % 3];
        [[2.4, 2.6, 1.6], [1.9, 2.4, 3.2], [1.4, 2.2, 4.7], [0.8, 1.6, 6]].forEach(([rad, hh, y], k) => mesh(faceted(new T.ConeGeometry(rad, hh, 8)), k === 3 ? tone(pc, 0.07) : pc, 0, y + 0.6, 0, g));
        topY = 4.5; r = 2.6;
      } else if (kind === 3) {
        trunk(h, 0.24); mesh(new T.IcosahedronGeometry(r, 0), c, 0, topY, 0, g).rotation.set(R(), R() * 3, 0.2); mesh(new T.IcosahedronGeometry(r * 0.55, 0), tone(c, 0.06), r * 0.7, topY + r * 0.75, 0.2, g); mesh(new T.IcosahedronGeometry(r * 0.4, 0), treeColors[(n + 3) % 6], -r * 0.75, topY - r * 0.2, 0.5, g);
      } else {
        trunk(h, 0.24); const s1 = mesh(new T.SphereGeometry(r, 18, 12), c, 0, h + r * 0.55, 0, g); s1.scale.y = 0.8;
        mesh(new T.SphereGeometry(r * 0.72, 16, 12), treeColors[(n + 2) % 6], r * 0.2, h + r * 1.45, 0, g); mesh(new T.SphereGeometry(r * 0.46, 14, 10), treeColors[(n + 4) % 6], r * 0.1, h + r * 2.1, 0, g);
        mesh(new T.SphereGeometry(0.24, 10, 8), "#ff5d8f", r * 0.1, h + r * 2.62, 0, g, { t: 0.03 }); mesh(new T.CylinderGeometry(0.03, 0.03, 0.4, 5), INK, r * 0.1 + 0.08, h + r * 2.62 + 0.3, 0, g, { line: false }).rotation.z = -0.4;
        for (let k = 0; k < 5; k++) mesh(new T.SphereGeometry(0.11, 8, 6), ["#ffffff", "#ffe26e", "#ff7fb0"][k % 3], Math.sin(k * 1.3) * r * 0.6, h + r * 1.45 + r * 0.55 + (k % 2) * 0.1, Math.cos(k * 1.3) * r * 0.55, g, { line: false, noShadow: true });   // sprinkles
        topY = h + r * 1.2; r *= 1.3;
      }
      blockers.push({ x, y: g.position.y + topY, z, r: r + 0.5, parts: [g] }); colliders.push({ x, z, r: 0.7 });
    };
    for (let i = 0, made = 0; i < 1200 && made < 74; i++) { const x = (R() - 0.5) * 146, z = (R() - 0.5) * 146; if (free(x, z, 0.5)) growTree(x, z, made++); }
    // palm trees along the beach
    [0.6, 1.5, 2.3, 3.2, 4.05, 4.9, 5.95].forEach((a, i) => {
      const x = Math.sin(a) * 76.5, z = Math.cos(a) * 76.5, g = at(x, z); g.userData.own = true; g.rotation.y = a * 3;
      let px = 0, py = 0; for (let k = 0; k < 6; k++) { const lean = 0.08 + k * 0.07, seg = mesh(new T.CylinderGeometry(0.3 - k * 0.025, 0.34 - k * 0.025, 1.3, 9), k % 2 ? "#e9c9a4" : "#dfb98f", px + Math.sin(lean) * 0.6, py + 0.6, 0, g, { t: 0.05 }); seg.rotation.z = -lean; px += Math.sin(lean) * 1.2; py += Math.cos(lean) * 1.2; }
      for (let k = 0; k < 7; k++) { const leaf = new T.Group(); leaf.position.set(px, py, 0); leaf.rotation.y = k * 0.9; leaf.rotation.z = -0.35 - (k % 2) * 0.2; g.add(leaf); const b = mesh(new T.SphereGeometry(1, 12, 8), k % 2 ? "#7fd69a" : "#93e3a6", 1.9, 0, 0, leaf, { t: 0.05 }); b.scale.set(2.1, 0.1, 0.62); }
      [[0.3, -0.3, 0.2], [-0.2, -0.35, -0.25], [0.1, -0.4, -0.1]].forEach(([a2, b2, c2]) => mesh(new T.SphereGeometry(0.28, 10, 8), "#c79a6b", px + a2, py + b2, c2, g, { t: 0.04 }));
      blockers.push({ x, y: g.position.y + py, z, r: 3, parts: [g] }); colliders.push({ x, z, r: 0.5 });
    });
    const greens = ["#7fd69a", "#9be5a8", "#6fcf97"];
    for (let i = 0, made = 0; i < 900 && made < 38; i++) {
      const a = R() * Math.PI * 2, r = 14 + R() * 58, x = Math.sin(a) * r, z = Math.cos(a) * r; if (!free(x, z, 0)) continue;
      const g = at(x, z);
      [[0, 0.55, 0, 0.85], [0.8, 0.42, 0.2, 0.62], [-0.7, 0.4, 0.3, 0.58]].forEach(([bx, by, bz, br], j) => mesh(new T.SphereGeometry(br, 14, 10), greens[(made + j) % 3], bx, by, bz, g, { t: 0.05 }));
      for (let j = 0; j < 4; j++) mesh(new T.SphereGeometry(0.13, 8, 6), glow(j % 2 ? "#ff7fb0" : "#fff07a"), Math.sin(j * 1.7) * 0.6, 0.85 + (j % 2) * 0.25, 0.55 + Math.cos(j * 2.1) * 0.25, g, { line: false, noShadow: true });
      colliders.push({ x, z, r: 0.9 }); made++;
    }
    for (let i = 0, made = 0; i < 500 && made < 20; i++) {
      const a = R() * Math.PI * 2, r = 16 + R() * 58, x = Math.sin(a) * r, z = Math.cos(a) * r; if (!free(x, z, 0)) continue;
      const s = 0.5 + R() * 0.7, k = mesh(new T.DodecahedronGeometry(s, 0), made % 2 ? "#d9d4ee" : "#ece8fa", 0, s * 0.4, 0, at(x, z), { t: 0.05 }); k.rotation.set(R(), R() * 3, R()); k.scale.y = 0.7;
      colliders.push({ x, z, r: s * 0.9 }); made++;
    }
    const N = touchy ? 420 : 1100, col = new T.Color();
    const stems = new T.InstancedMesh(new T.CylinderGeometry(0.035, 0.035, 0.5, 5), mat("#5fbf86"), N);
    const petals = new T.InstancedMesh(new T.SphereGeometry(0.13, 8, 6), new T.MeshToonMaterial({ color: "#ffffff", gradientMap: ramp }), N * 5);
    const hearts = new T.InstancedMesh(new T.SphereGeometry(0.1, 8, 6), glow("#ffe26e"), N);
    for (let i = 0, n = 0; n < N && i < 6000; i++) {
      const a = R() * Math.PI * 2, r = 12 + R() * 62, x = Math.sin(a) * r, z = Math.cos(a) * r; if (!clear(x, z, -1.5)) continue;
      const s = 0.8 + R() * 0.7, y = gy(x, z), top = y + 0.5 * s;
      dm.rotation.set(0, 0, 0); dm.scale.setScalar(s); dm.position.set(x, y + 0.25 * s, z); dm.updateMatrix(); stems.setMatrixAt(n, dm.matrix);
      dm.position.set(x, top + 0.02, z); dm.updateMatrix(); hearts.setMatrixAt(n, dm.matrix);
      col.set(["#ff8fc0", "#ffffff", "#b79cff", "#7fd0ff", "#ffb35c"][n % 5]);
      for (let k = 0; k < 5; k++) { const pa = (k / 5) * Math.PI * 2; dm.position.set(x + Math.sin(pa) * 0.16 * s, top, z + Math.cos(pa) * 0.16 * s); dm.scale.set(s, s * 0.45, s); dm.updateMatrix(); petals.setMatrixAt(n * 5 + k, dm.matrix); petals.setColorAt(n * 5 + k, col); }
      n++;
    }
    scene.add(stems, petals, hearts);
    // real grass: tens of thousands of curved, tapered blades that lean with the wind
    const offPath = (x, z) => PLACES.every((p) => Math.hypot(p.x - x, p.z - z) > 13.8 && distToPath(p, x, z) > 2.4) && !onPier(x, z, 1);
    {
      const P = [], U = [], Nn = [], I = [];
      for (let b = 0; b < 4; b++) {
        const a = b * 1.7 + 0.4, ca = Math.cos(a), sa = Math.sin(a), ox = Math.cos(a * 1.7) * 0.1, oz = Math.sin(a * 2.3) * 0.1, lean = 0.14 + b * 0.07, h = 0.5 + b * 0.13, w = 0.032, base = P.length / 3;
        [[-w, 0], [w, 0], [-w * 0.75, 0.45], [w * 0.75, 0.45], [0, 1]].forEach(([px, t]) => { const bend = lean * t * t; P.push(ox + ca * px - sa * bend, h * t, oz + sa * px + ca * bend); U.push(px < 0 ? 0 : 1, t); Nn.push(-sa * 0.35, 0.94, ca * 0.35); });
        I.push(base, base + 1, base + 2, base + 2, base + 1, base + 3, base + 2, base + 3, base + 4);
      }
      const bg = new T.BufferGeometry(); bg.setAttribute("position", new T.Float32BufferAttribute(P, 3)); bg.setAttribute("uv", new T.Float32BufferAttribute(U, 2)); bg.setAttribute("normal", new T.Float32BufferAttribute(Nn, 3)); bg.setIndex(I);
      const gm = new T.MeshStandardMaterial({ color: "#ffffff", roughness: 0.62, side: T.DoubleSide });
      gm.onBeforeCompile = (sh) => {
        sh.uniforms.uWind = windT;
        sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uWind; varying float vBlade;")
          .replace("#include <begin_vertex>", "#include <begin_vertex>\nvBlade = uv.y;\n#ifdef USE_INSTANCING\nfloat gw = sin(uWind * 1.7 + instanceMatrix[3].x * 0.33 + instanceMatrix[3].z * 0.27) * 0.16 + sin(uWind * 3.3 + instanceMatrix[3].x * 1.3 - instanceMatrix[3].z * 0.9) * 0.05;\ntransformed.x += gw * uv.y * uv.y; transformed.z += gw * 0.6 * uv.y * uv.y;\n#endif");
        sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vBlade;").replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= mix(0.55, 1.08, vBlade);").replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal = normalize(vNormal); nonPerturbedNormal = normal;");
      };
      const COUNT = touchy ? 16000 : 64000, turf = new T.InstancedMesh(bg, gm, COUNT), tints = ["#86d08c", "#97dc98", "#74c283", "#a6e39c", "#b9e79a", "#8fd6a2"]; let n = 0;
      for (let i = 0; n < COUNT && i < COUNT * 3; i++) {
        const a = R() * 6.2832, r = 12 + Math.sqrt(R()) * 63, x = Math.sin(a) * r, z = Math.cos(a) * r; if (r > 74 || !offPath(x, z)) continue;
        const sc = 0.55 + R() * R() * 1.5; dm.position.set(x, gy(x, z) - 0.02, z); dm.rotation.set(0, R() * 6.28, 0); dm.scale.set(sc, sc * (0.7 + R() * 0.7), sc); dm.updateMatrix(); turf.setMatrixAt(n, dm.matrix); turf.setColorAt(n, col.set(tints[Math.floor(R() * tints.length)])); n++;
      }
      turf.count = n; turf.receiveShadow = true; turf.frustumCulled = false; scene.add(turf);
    }
    const peb = new T.InstancedMesh(new T.DodecahedronGeometry(0.22, 0), new T.MeshToonMaterial({ color: "#ffffff", gradientMap: ramp }), 260);
    for (let i = 0; i < 260; i++) { const a = R() * 6.283, r = 13 + R() * 70, x = Math.sin(a) * r, z = Math.cos(a) * r; dm.position.set(x, gy(x, z) + 0.05, z); dm.rotation.set(R(), R() * 3, R()); dm.scale.set(0.6 + R(), 0.5 + R() * 0.4, 0.6 + R()); dm.updateMatrix(); peb.setMatrixAt(i, dm.matrix); peb.setColorAt(i, col.set(["#e6e1f5", "#d9d4ee", "#f3efe2", "#ffe1ee"][i % 4])); }
    scene.add(peb);

    // up in the air: clouds, hot-air balloons, birds, far-off islands and drifting specks of light
    for (let i = 0; i < 20; i++) {
      const g = new T.Group(); g.userData.own = true; g.position.set((R() - 0.5) * 460, 40 + R() * 26, (R() - 0.5) * 460); g.scale.setScalar(0.9 + R() * 1.1);
      const base = mesh(new T.SphereGeometry(1, 18, 10), "#dfe5ff", 0, -1.7, 0, g, { t: 0.02, noShadow: true }); base.scale.set(9.4, 1.5, 3.4);        // flat, shaded underside
      [[0, 0, 4.2], [4.4, -0.4, 3.2], [-4.6, -0.5, 3.4], [1.8, 1.9, 3], [-2, 1.4, 2.6], [6.9, -1, 2], [-7, -1.1, 2.1]].forEach(([x, y, r]) => { const p = mesh(new T.SphereGeometry(r, 14, 10), "#ffffff", x, y, 0, g, { t: 0.14, noShadow: true }); p.scale.set(1, 0.72, 0.8); });
      scene.add(g); clouds.push({ g, v: 0.5 + R() * 0.9 });
    }
    // soft far-off hills on the horizon, a sun with turning rays, and a sleepy moon for the night
    for (let i = 0; i < 11; i++) { const a = i * 0.571 + 0.3, r = 330 + (i % 3) * 30, h = mesh(new T.SphereGeometry(60 + (i % 4) * 18, 20, 12), ["#e3d9ff", "#ffd9ea", "#cfeede", "#d6e8ff"][i % 4], Math.sin(a) * r, -22, Math.cos(a) * r, scene, { line: false, noShadow: true }); h.scale.y = 0.62; }
    rays = new T.Sprite(new T.SpriteMaterial({ map: tex(paint(512, 512, (x) => { x.translate(256, 256); for (let k = 0; k < 14; k++) { x.rotate(6.2832 / 14); x.fillStyle = k % 2 ? "rgba(255,240,170,.5)" : "rgba(255,246,200,.32)"; x.beginPath(); x.moveTo(-14, -96); x.lineTo(0, k % 2 ? -250 : -200); x.lineTo(14, -96); x.fill(); } })), transparent: true, depthWrite: false, fog: false }));
    rays.scale.set(330, 330, 1); rays.position.set(260, 200, -421); rays.visible = !SkyClass; scene.add(rays);
    moon = new T.Sprite(new T.SpriteMaterial({ map: tex(paint(256, 256, (x) => { x.fillStyle = "#fff6c8"; x.strokeStyle = INK; x.lineWidth = 9; x.beginPath(); x.arc(128, 128, 96, 0.9, 5.4); x.quadraticCurveTo(110, 128, 188, 203); x.closePath(); x.fill(); x.stroke(); x.lineWidth = 7; x.beginPath(); x.arc(92, 118, 14, 0.2, 2.9); x.stroke(); x.beginPath(); x.arc(84, 164, 12, 0.3, 2.4); x.stroke(); x.fillStyle = "rgba(255,158,199,.7)"; x.beginPath(); x.arc(60, 146, 10, 0, 7); x.fill(); })), transparent: true, opacity: 0, depthWrite: false, fog: false }));
    moon.scale.set(80, 80, 1); moon.position.set(-250, 230, -380); scene.add(moon);
    [["#ff8fb8", "#fff6dc"], ["#8fc7ff", "#ffe26e"], ["#b79cff", "#b9efc6"]].forEach(([a, b], i) => {
      const g = new T.Group(); g.userData.own = true; scene.add(g);
      const bal = mesh(new T.SphereGeometry(3.4, 24, 18), stripes(a, b), 0, 0, 0, g, { t: 0.12, noShadow: true }); bal.scale.y = 1.15;
      mesh(new T.CylinderGeometry(1.3, 0.8, 1.4, 12), a, 0, -4.1, 0, g, { noShadow: true });
      mesh(new T.BoxGeometry(1.4, 1.1, 1.4), "#e0b684", 0, -6.3, 0, g, { noShadow: true });
      [-0.6, 0.6].forEach((x) => mesh(new T.CylinderGeometry(0.04, 0.04, 1.6, 4), INK, x, -5.2, 0, g, { line: false, noShadow: true }));
      floaters.push({ g, a: i * 2.1, r: 100 + i * 12, y: 34 + i * 6, v: 0.03 + i * 0.008 });
    });
    for (let i = 0; i < 5; i++) {
      const a = 0.6 + i * 1.3, r = 135 + (i % 2) * 30, g = new T.Group(); g.userData.own = true; g.position.set(Math.sin(a) * r, 10 + i * 5, Math.cos(a) * r); scene.add(g);
      const rock = mesh(faceted(new T.ConeGeometry(9, 10, 7)), "#e7c9a8", 0, -5, 0, g, { t: 0.18, noShadow: true }); rock.rotation.x = Math.PI;
      mesh(new T.CylinderGeometry(9.4, 9, 1.3, 14), "#9fe3b3", 0, 0.5, 0, g, { t: 0.18, noShadow: true });
      mesh(new T.CylinderGeometry(0.4, 0.5, 4, 8), "#fff3e2", 1, 3, 0, g, { noShadow: true }); mesh(new T.SphereGeometry(2.5, 14, 10), treeColors[i], 1, 6.6, 0, g, { t: 0.14, noShadow: true });
      floaters.push({ g, bob: 10 + i * 5, ph: i });
    }
    const kite = new T.Group(); kite.userData.own = true; scene.add(kite); const kd = mesh(faceted(new T.OctahedronGeometry(1.5, 0)), "#ff7fb0", 0, 0, 0, kite, { noShadow: true }); kd.scale.set(0.8, 1.15, 0.08);
    for (let k = 0; k < 5; k++) mesh(new T.SphereGeometry(0.2, 8, 6), flagCols[k], -0.4 - k * 0.55, -1.9 - k * 0.5, 0, kite, { t: 0.03, noShadow: true });
    floaters.push({ g: kite, kite: true, x: HILL_B.x + 6, y: gy(HILL_B.x, HILL_B.z) + 17, z: HILL_B.z - 4 });
    const wing = new T.BufferGeometry(); wing.setAttribute("position", new T.BufferAttribute(new Float32Array([0, 0, 0.18, 0.85, 0, 0, 0, 0, -0.18]), 3));
    for (let i = 0; i < 8; i++) {
      const g = new T.Group(), inkSide = new T.MeshBasicMaterial({ color: INK, side: T.DoubleSide });
      const l = new T.Mesh(wing, inkSide), r = new T.Mesh(wing, inkSide); r.scale.x = -1; g.add(l, r); scene.add(g);
      birds.push({ g, l, r, a: i * 0.5, rad: 34 + (i % 3) * 5, y: 30 + (i % 4) * 1.5, ph: i });
    }
    const mp = new Float32Array(240 * 3); for (let i = 0; i < 240; i++) { mp[i * 3] = (R() - 0.5) * 170; mp[i * 3 + 2] = (R() - 0.5) * 170; mp[i * 3 + 1] = gy(mp[i * 3], mp[i * 3 + 2]) + 0.5 + R() * 12; }
    const mg = new T.BufferGeometry(); mg.setAttribute("position", new T.BufferAttribute(mp, 3));
    motes = new T.Points(mg, new T.PointsMaterial({ color: "#ffffff", size: 0.24, transparent: true, opacity: 0.85, depthWrite: false })); scene.add(motes);

    // a beach ball to kick around
    ball.m = mesh(new T.SphereGeometry(ball.r, 20, 14), stripes("#ff7fb0", "#ffffff", 6), 0, 0, 0, scene, { t: 0.06 }); ball.y = gy(ball.x, ball.z) + ball.r;

    // stars (never inside something solid), each with a ring of light on the ground under it
    STAR_SPOTS.forEach((spot) => {
      if (spot[3]) return;
      for (let n = 0; n < 30 && colliders.some((c) => Math.hypot(c.x - spot[0], c.z - spot[1]) < c.r + 1.3); n++) { const d = Math.hypot(spot[0], spot[1]); spot[0] -= spot[0] / d; spot[1] -= spot[1] / d; }
    });
    const starGeo = new T.ExtrudeGeometry(pts(0.36, 0.8), { depth: 0.2, bevelEnabled: true, bevelSize: 0.07, bevelThickness: 0.07, bevelSegments: 2 }); starGeo.center();
    const inkGeo = new T.ExtrudeGeometry(pts(0.5, 1), { depth: 0.12, bevelEnabled: false }); inkGeo.center();
    STAR_SPOTS.forEach(([x, z, up, plat], i) => {
      const base = plat ? plat.y : gy(x, z), y = base + up;
      const m = mesh(starGeo, glow("#ffd84a"), x, y, z); m.add(new T.Mesh(inkGeo, glow(INK)));
      const ringGlow = lay(new T.RingGeometry(0.7, 0.95, 24), new T.MeshBasicMaterial({ color: "#ffd84a", transparent: true, opacity: 0.7 }), x, z, base + 0.1);
      m.visible = ringGlow.visible = !found.includes(i); stars.push({ m, halo: ringGlow, i, x, z, y });
    });

    bake();
    if (addons) {
      try {
        const [{ EffectComposer }, { RenderPass }, { GTAOPass }, { OutputPass }] = addons;
        class Contact extends GTAOPass {   // flat cut-out plants, glass and glows are left out of the shading
          overrideVisibility() { super.overrideVisibility(); this.scene.traverse((o) => { const m = o.material; if (o.isSprite || o.userData.noAO || (m && !o.userData.ao && (m.transparent || m.alphaTest > 0))) o.visible = false; }); }
        }
        const composer = new EffectComposer(renderer, new T.WebGLRenderTarget(4, 4, { samples: 4, type: T.HalfFloatType }));
        const ao = new Contact(scene, camera, 4, 4, undefined, { radius: 1.6, distanceExponent: 1.4, thickness: 1.2, scale: 1.25, samples: 8 }); ao.blendIntensity = 0.85;
        const [, , , , { UnrealBloomPass }] = addons;
        composer.addPass(new RenderPass(scene, camera)); composer.addPass(ao); composer.addPass(new UnrealBloomPass(new T.Vector2(256, 256), 0.2, 0.7, 0.95)); composer.addPass(new OutputPass());
        post = { composer };
      } catch (e) { console.warn(e); post = null; }
    }

    // you, and other Doodles out for a walk
    player.ch = makeChar(1); player.y = gy(player.x, player.z);
    for (let i = 0; i < 10; i++) addNpc(R);
    setTimeout(addDoopies, 1200);
    built = true; applyNight();
    dressPlayer(); hud(); setNight(night, true);
  }
  function distToPath(p, x, z) {
    const len2 = p.x * p.x + p.z * p.z, t = Math.max(0, Math.min(1, (x * p.x + z * p.z) / len2));
    return Math.hypot(x - p.x * t, z - p.z * t);
  }
  // colliders are given in a place's own coordinates and turned into world ones
  function solid(g, x, z, r) { const v = new T.Vector3(x, 0, z).applyAxisAngle(new T.Vector3(0, 1, 0), g.rotation.y); colliders.push({ x: g.position.x + v.x, z: g.position.z + v.z, r }); }
  const lie = (m) => { m.rotation.x = -Math.PI / 2; m.receiveShadow = true; return m; };
  function lampPost(x, z) {
    const g = at(x, z);
    mesh(new T.CylinderGeometry(0.11, 0.16, 3.6, 8), INK, 0, 1.8, 0, g, { line: false });
    mesh(new T.SphereGeometry(0.42, 14, 10), glow("#fff3b0"), 0, 3.85, 0, g, { t: 0.06, noShadow: true });
    mesh(new T.ConeGeometry(0.5, 0.35, 10), "#ff9ec7", 0, 4.36, 0, g, { t: 0.05 });
    colliders.push({ x, z, r: 0.25 });
  }
  // a springy mushroom: step on it and it throws you into the air
  function bouncePad(x, z, base, power, color) {
    const g = new T.Group(); g.position.set(x, base, z); scene.add(g);
    mesh(new T.CylinderGeometry(0.5, 0.7, 0.5, 12), "#fff6ee", 0, 0.25, 0, g, { t: 0.05 });
    const cap = new T.Group(); cap.userData.own = true; cap.position.y = 0.45; g.add(cap);
    const top = mesh(new T.SphereGeometry(1.7, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2), color, 0, 0, 0, cap); top.scale.y = 0.42;
    for (let i = 0; i < 6; i++) { const a = i * 1.05; const d = mesh(new T.SphereGeometry(0.24, 8, 6), glow("#ffffff"), Math.sin(a) * 1.05, 0.52, Math.cos(a) * 1.05, cap, { line: false, noShadow: true }); d.scale.y = 0.4; }
    const ringGlow = mesh(new T.RingGeometry(1.9, 2.15, 32), new T.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.8 }), 0, 0.09, 0, g); ringGlow.rotation.x = -Math.PI / 2;
    bouncers.push({ x, z, y: base + 1.15, r: 1.9, power, cap, ring: ringGlow, squash: 0 });
  }
  function buildSky() {
    // first pad by the plaza throws you onto a cloud; the pad on the cloud throws you onto the sky island
    bouncePad(20, 8, gy(20, 8), 25, "#ff8fb8");
    const sign = at(17.4, 10.6); mesh(new T.CylinderGeometry(0.1, 0.1, 1.8, 6), INK, 0, 0.9, 0, sign, { line: false }); board("SKY ISLAND ↑", 2.8, 0.7, "#fff6dc", "#ff5d8f", sign, 0, 2, 0, 0.5);
    const c = new T.Group(); c.position.set(P1.x, P1.y, P1.z); scene.add(c);
    mesh(new T.CylinderGeometry(P1.r, P1.r - 0.6, 0.7, 28), "#ffffff", 0, -0.35, 0, c, { t: 0.1, receive: true });
    [[-3.6, -1.1, 0.5, 2.6], [3.4, -1.2, -0.6, 2.8], [0, -1.6, 2.6, 2.6], [0.4, -1.5, -2.8, 2.5], [0, -2.2, 0, 3.2]].forEach(([x, y, z, r]) => { const p = mesh(new T.SphereGeometry(r, 16, 12), "#ffffff", x, y, z, c, { t: 0.1 }); p.scale.y = 0.6; });
    bouncePad(P1.x + 2.4, P1.z + 0.4, P1.y, 27, "#ffe26e");
    const s = new T.Group(); s.position.set(P2.x, P2.y, P2.z); scene.add(s);
    mesh(new T.CylinderGeometry(P2.r, P2.r - 0.5, 1.4, 28), "#a2e6b4", 0, -0.7, 0, s, { t: 0.12, receive: true });
    const rock = mesh(faceted(new T.ConeGeometry(P2.r - 0.6, 8, 8)), "#e7c9a8", 0, -5.4, 0, s, { t: 0.12 }); rock.rotation.x = Math.PI;
    mesh(new T.CylinderGeometry(0.3, 0.4, 4.4, 10), "#fff3e2", -3.2, 2.2, -2.4, s); mesh(new T.SphereGeometry(2.3, 20, 14), "#ff9ec7", -3.2, 5.6, -2.4, s); mesh(new T.SphereGeometry(1.5, 16, 12), "#ffc978", -1.9, 7.3, -2.4, s);
    mesh(new T.CylinderGeometry(0.09, 0.09, 4.6, 6), INK, 3.6, 2.3, -3.4, s, { line: false }); mesh(new T.BoxGeometry(1.8, 1.1, 0.08), "#ff5d8f", 4.55, 4, -3.4, s, { t: 0.04 });
    mesh(new T.BoxGeometry(2.4, 0.22, 0.9), "#9ad8ff", -1.5, 0.75, 3.6, s); [-1, 1].forEach((k) => mesh(new T.BoxGeometry(0.2, 0.7, 0.7), "#fff6dc", -1.5 + k, 0.35, 3.6, s, { t: 0.04 }));
  }
  function buildLighthouse() {
    const g = at(HILL_A.x, HILL_A.z);
    mesh(new T.CylinderGeometry(2.6, 3, 0.8, 20), "#fff6dc", 0, 0.3, 0, g);
    mesh(new T.CylinderGeometry(1.5, 2.2, 9, 24), new T.MeshToonMaterial({ gradientMap: ramp, map: tex(paint(8, 256, (x) => { for (let k = 0; k < 5; k++) { x.fillStyle = k % 2 ? "#ffffff" : "#ff7fa6"; x.fillRect(0, k * 51.2, 8, 52); } })) }), 0, 5.2, 0, g);
    mesh(new T.CylinderGeometry(2.3, 2.3, 0.3, 20), INK, 0, 9.8, 0, g, { line: false });
    mesh(new T.CylinderGeometry(1.2, 1.2, 1.7, 16), glow("#fff3b0"), 0, 10.8, 0, g, { t: 0.06, noShadow: true });
    mesh(new T.ConeGeometry(1.9, 1.7, 16), "#ff5d8f", 0, 12.5, 0, g); mesh(new T.SphereGeometry(0.3, 10, 8), "#ffe26e", 0, 13.5, 0, g, { t: 0.04 });
    mesh(new T.BoxGeometry(1, 1.8, 0.2), INK, 0, 1.6, 2.1, g, { line: false });
    beam = new T.Group(); beam.position.y = 10.8; g.add(beam);
    const cone = new T.Mesh(new T.ConeGeometry(7, 60, 20, 1, true), new T.MeshBasicMaterial({ color: "#fff3b0", transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide, fog: false }));
    cone.rotation.z = Math.PI / 2; cone.position.x = 30; beam.add(cone); beam.cone = cone;
    colliders.push({ x: HILL_A.x, z: HILL_A.z, r: 3 });
  }
  function buildLookout() {
    const g = at(HILL_B.x + 3, HILL_B.z - 2); g.rotation.y = -1.1;
    mesh(new T.BoxGeometry(2.6, 0.22, 0.9), "#ffe26e", 0, 0.75, 0, g); mesh(new T.BoxGeometry(2.6, 0.9, 0.2), "#ffe26e", 0, 1.35, -0.42, g);
    [-1, 1].forEach((s) => mesh(new T.BoxGeometry(0.2, 0.7, 0.7), "#fff6dc", s, 0.35, 0, g, { t: 0.04 }));
    colliders.push({ x: g.position.x, z: g.position.z, r: 1.2 });
    const t = at(HILL_B.x - 3, HILL_B.z - 3);
    mesh(new T.CylinderGeometry(0.12, 0.2, 2, 8), INK, 0, 1, 0, t, { line: false });
    const scope = mesh(new T.CylinderGeometry(0.3, 0.42, 1.8, 14), "#9ad8ff", 0, 2.3, 0, t, { t: 0.05 }); scope.rotation.set(1.2, 0, 0.6);
    colliders.push({ x: t.position.x, z: t.position.z, r: 0.6 });
    const f = at(HILL_B.x, HILL_B.z + 4); mesh(new T.CylinderGeometry(0.09, 0.09, 5, 6), INK, 0, 2.5, 0, f, { line: false }); mesh(new T.BoxGeometry(2, 1.2, 0.08), "#b79cff", 1.05, 4.3, 0, f, { t: 0.04 });
  }
  function buildPier() {
    const len = PIER.z1 - PIER.z0, zc = (PIER.z0 + PIER.z1) / 2, g = new T.Group(); g.position.set(PIER.x, PIER.y, zc); scene.add(g);
    mesh(new T.BoxGeometry(PIER.w * 2 + 0.3, 0.26, len + 0.4), tx("planks", "#e8c79a", 1, 7), 0, -0.13, 0, g, { receive: true }).material.map.rotation = Math.PI / 2;
    for (let z = -len / 2 + 1; z <= len / 2; z += 3.6) [-1, 1].forEach((s) => {
      mesh(new T.CylinderGeometry(0.2, 0.22, 3.6, 8), "#c79a6b", s * (PIER.w + 0.05), -1.2, z, g, { t: 0.05 }); mesh(new T.SphereGeometry(0.26, 10, 8), "#fff6dc", s * (PIER.w + 0.05), 0.72, z, g, { t: 0.04 });
      if (z + 3.6 <= len / 2) mesh(new T.CylinderGeometry(0.05, 0.05, 3.6, 5), "#fff6dc", s * (PIER.w + 0.05), 0.5, z + 1.8, g, { line: false, noShadow: true }).rotation.x = Math.PI / 2;
    });
    // lantern, life ring and a little rowing boat tied up at the end
    mesh(new T.CylinderGeometry(0.09, 0.12, 2.6, 6), INK, PIER.w - 0.2, 1.3, len / 2 - 0.4, g, { line: false }); mesh(new T.SphereGeometry(0.36, 12, 10), glow("#fff3b0"), PIER.w - 0.2, 2.8, len / 2 - 0.4, g, { t: 0.05, noShadow: true });
    const ringB = mesh(new T.TorusGeometry(0.42, 0.15, 8, 18), "#ff5d8f", -PIER.w + 0.05, 0.9, len / 2 - 4, g); ringB.rotation.y = Math.PI / 2;
    const boat = new T.Group(); boat.userData.own = true; boat.position.set(PIER.x + PIER.w + 2.2, SEA + 0.35, PIER.z1 - 3); scene.add(boat); floaters.push({ g: boat, bobAt: SEA + 0.35, ph: 2 });
    const hull = mesh(new T.SphereGeometry(1, 16, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), "#9ad8ff", 0, 0.35, 0, boat); hull.scale.set(1.1, 0.8, 2.3);
    mesh(new T.BoxGeometry(1.7, 0.12, 0.5), "#e8c79a", 0, 0.3, 0.3, boat, { t: 0.03 }); mesh(new T.BoxGeometry(1.5, 0.12, 0.5), "#e8c79a", 0, 0.3, -0.9, boat, { t: 0.03 });
    [-1, 1].forEach((s) => { const oar = mesh(new T.CylinderGeometry(0.05, 0.05, 2.6, 5), "#c79a6b", s * 1.3, 0.5, 0, boat, { t: 0.03 }); oar.rotation.z = s * 1.1; });
  }
  function buildBoats() {
    [["#ff8fb8", "#ffffff"], ["#ffe26e", "#9ad8ff"], ["#b79cff", "#fff6dc"]].forEach(([a, b], i) => {
      const g = new T.Group(); g.userData.own = true; scene.add(g);
      const hull = mesh(new T.SphereGeometry(1, 18, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), "#fff6dc", 0, 0.8, 0, g, { noShadow: true }); hull.scale.set(1.5, 1.3, 4);
      mesh(new T.BoxGeometry(2.7, 0.2, 7.4), a, 0, 0.85, 0, g, { noShadow: true, t: 0.05 }); mesh(new T.BoxGeometry(1.5, 0.9, 1.8), "#ffffff", 0, 1.4, -1.6, g, { noShadow: true });
      mesh(new T.CylinderGeometry(0.1, 0.12, 7.6, 8), "#c79a6b", 0, 4.7, 0.3, g, { noShadow: true, t: 0.04 });
      const s1 = mesh(new T.ConeGeometry(2.6, 6, 3), a, 0, 4.9, 1.95, g, { noShadow: true }); s1.scale.set(0.06, 1, 1); s1.rotation.y = Math.PI / 6;
      const s2 = mesh(new T.ConeGeometry(1.9, 4.6, 3), b, 0, 4.3, -1.2, g, { noShadow: true }); s2.scale.set(0.06, 1, 1); s2.rotation.y = Math.PI / 2 + Math.PI / 6;
      mesh(new T.BoxGeometry(0.06, 0.5, 0.9), "#ff5d8f", 0, 8.3, -0.2, g, { noShadow: true, t: 0.03 });
      floaters.push({ g, sail: true, a: i * 2.2 + 0.5, r: 118 + i * 24, v: 0.022 - i * 0.004 });
    });
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05 + 0.3, g = new T.Group(); g.userData.own = true; g.position.set(Math.sin(a) * 100, SEA, Math.cos(a) * 100); scene.add(g);
      mesh(new T.SphereGeometry(0.9, 14, 10), i % 2 ? "#ff5d8f" : "#ffe26e", 0, 0.3, 0, g, { noShadow: true }); mesh(new T.CylinderGeometry(0.95, 0.95, 0.3, 14), "#ffffff", 0, 0.4, 0, g, { noShadow: true, line: false });
      mesh(new T.CylinderGeometry(0.07, 0.07, 1.4, 5), INK, 0, 1.6, 0, g, { line: false, noShadow: true }); mesh(new T.SphereGeometry(0.2, 8, 6), glow("#fff3b0"), 0, 2.4, 0, g, { noShadow: true, t: 0.03 });
      floaters.push({ g, bobAt: SEA, ph: i * 1.3, tilt: true });
    }
  }
  function buildBeach(R) {
    [[0.25, "#ff8fb8"], [0.95, "#8fc7ff"], [2.9, "#ffe26e"], [3.5, "#b79cff"], [4.4, "#8fe3b0"], [5.6, "#ff8fb8"]].forEach(([a, c], i) => {
      const x = Math.sin(a) * 79, z = Math.cos(a) * 79, g = at(x, z); g.rotation.y = a;
      mesh(new T.CylinderGeometry(0.09, 0.09, 3.4, 6), "#fff6dc", 0, 1.7, 0, g, { t: 0.03 }).rotation.z = 0.12;
      mesh(new T.ConeGeometry(2.4, 1, 12), stripes(c, "#ffffff", 12, 256, 16), -0.2, 3.6, 0, g).rotation.z = 0.12;
      lie(mesh(new T.PlaneGeometry(1.5, 3), stripes(c, "#ffffff", 6, 64, 64), 1.8, 0.08, 0.4, g)).rotation.z = 0.3;
      if (i % 2) { mesh(new T.CylinderGeometry(0.7, 0.9, 0.7, 12), "#ffdf9e", -2.4, 0.35, 1.2, g, { t: 0.04 }); mesh(new T.ConeGeometry(0.5, 0.7, 10), "#ffdf9e", -2.4, 1.05, 1.2, g, { t: 0.04 }); }
      colliders.push({ x, z, r: 0.4 });
    });
  }

  function buildGarden(p, g, R) {
    for (let i = 0; i < 22; i++) {                       // picket fence with a gap facing the plaza
      const a = (i / 22) * Math.PI * 2; if (a < 0.5 || a > Math.PI * 2 - 0.5) continue;
      const x = Math.sin(a) * 11.4, z = Math.cos(a) * 11.4;
      const post = mesh(new T.BoxGeometry(0.5, 1.5, 0.22), "#ffffff", x, 0.75, z, g, { t: 0.05 }); post.rotation.y = a; mesh(new T.BoxGeometry(0.34, 1.3, 0.24), "#f4eefc", x, 0.72, z, g, { line: false, noShadow: true }).rotation.y = a;
      mesh(faceted(new T.ConeGeometry(0.36, 0.4, 4)), "#ff9ec7", x, 1.72, z, g, { t: 0.04 }).rotation.y = a + Math.PI / 4;
      const rail = mesh(new T.BoxGeometry(3.4, 0.2, 0.12), "#ffffff", Math.sin(a + 0.14) * 11.4, 0.9, Math.cos(a + 0.14) * 11.4, g, { t: 0.04 }); rail.rotation.y = a + 0.14;
    }
    // gate with a sign
    [-2.6, 2.6].forEach((x) => { mesh(new T.CylinderGeometry(0.28, 0.32, 4.4, 10), "#ffffff", x, 2.2, 11.2, g); mesh(new T.SphereGeometry(0.45, 12, 10), "#ff9ec7", x, 4.6, 11.2, g); solid(g, x, 11.2, 0.5); });
    board("DOOPIES", 4.6, 1.25, "#fff6dc", "#ff5d8f", g, 0, 4.3, 11.25);
    // pond with lily pads
    lie(mesh(new T.CircleGeometry(3.9, 32), "#fff6dc", -4, 0.07, -3, g)); lie(mesh(new T.CircleGeometry(3.5, 32), glow("#8fd6ff"), -4, 0.09, -3, g));
    [[-5, -2, 0.7], [-3, -4.4, 0.55], [-2.6, -2, 0.5]].forEach(([x, z, r], i) => { lie(mesh(new T.CircleGeometry(r, 14, 0.4, 5.6), mat("#7fd69a"), x, 0.11, z, g)); if (i < 2) mesh(new T.SphereGeometry(0.2, 8, 6), "#ff9ec7", x, 0.22, z, g, { t: 0.03 }); });
    // spotted mushrooms
    [[5, -5, 1.5, "#ff8fb8"], [7.4, 1, 1, "#ffc978"], [-7, 4, 1.2, "#c3a6ff"], [2, -8.4, 0.9, "#ff8fb8"]].forEach(([x, z, s, c]) => {
      mesh(new T.CylinderGeometry(0.35 * s, 0.5 * s, 1.4 * s, 12), "#fff6ee", x, 0.7 * s, z, g);
      const cap = mesh(new T.SphereGeometry(1.25 * s, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), c, x, 1.3 * s, z, g); cap.scale.y = 0.8;
      lie(mesh(new T.CircleGeometry(1.25 * s, 20), mat("#fff6ee"), x, 1.3 * s, z, g)).rotation.x = Math.PI / 2;
      for (let i = 0; i < 5; i++) { const a = i * 1.26, d = mesh(new T.SphereGeometry(0.2 * s, 8, 6), glow("#ffffff"), x + Math.sin(a) * 0.75 * s, 1.3 * s + 0.72 * s, z + Math.cos(a) * 0.75 * s, g, { line: false, noShadow: true }); d.scale.y = 0.5; }
      solid(g, x, z, 0.6 * s);
    });
    // two little pet houses, a bowl and a ball
    [[6.2, 5.6, "#9ad8ff", -0.7], [-7.6, -5.4, "#ffe26e", 0.9]].forEach(([x, z, c, ry]) => {
      const h = new T.Group(); h.position.set(x, 0, z); h.rotation.y = ry; g.add(h);
      mesh(new T.BoxGeometry(2.4, 1.7, 2.2), tx("siding", c), 0, 0.85, 0, h); const roof = mesh(faceted(new T.ConeGeometry(2.2, 1.3, 4)), tx("shingles", "#ff7fb0", 3, 1), 0, 2.35, 0, h); roof.rotation.y = Math.PI / 4;
      mesh(new T.CircleGeometry(0.62, 16), glow(INK), 0, 0.7, 1.11, h);
      solid(g, x, z, 1.5);
    });
    mesh(new T.CylinderGeometry(0.55, 0.4, 0.3, 14), "#ff7fb0", 3.4, 0.15, 3.6, g, { t: 0.04 }); mesh(new T.SphereGeometry(0.42, 14, 10), "#ffe26e", 1.2, 0.42, 5.4, g, { t: 0.04 });
    // tufts of tall grass
    for (let i = 0; i < 12; i++) { const a = R() * 6.28, r = 3 + R() * 7; mesh(new T.ConeGeometry(0.22, 0.9, 5), "#6fcf97", Math.sin(a) * r, 0.45, Math.cos(a) * r, g, { line: false }); }
    // ripples on the pond, a bone, flower beds by the gate and a water trough
    [0, 0.5].forEach((ph) => { const m = lie(mesh(new T.RingGeometry(1.5, 1.72, 28), new T.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.6, depthWrite: false }), -4, 0.11, -3, g)); m.receiveShadow = false; ripples.push({ m, ph }); });
    const bone = new T.Group(); bone.position.set(-1.6, 0.2, 3.2); bone.rotation.y = 0.7; g.add(bone); mesh(new T.CylinderGeometry(0.1, 0.1, 0.9, 8), "#fffdf6", 0, 0, 0, bone, { t: 0.03 }).rotation.z = Math.PI / 2;
    [[-0.5, 0.11], [-0.5, -0.11], [0.5, 0.11], [0.5, -0.11]].forEach(([a, b]) => mesh(new T.SphereGeometry(0.15, 8, 6), "#fffdf6", a, 0, b, bone, { t: 0.03 }));
    [-5.6, 5.6].forEach((x) => { mesh(new T.BoxGeometry(3.6, 0.5, 1), tx("planks", "#e8c79a"), x, 0.25, 10.4, g, { t: 0.04 }); for (let k = 0; k < 6; k++) { mesh(new T.SphereGeometry(0.3, 10, 8), ["#ff8fb8", "#ffe26e", "#b79cff"][k % 3], x - 1.4 + k * 0.56, 0.72 + (k % 2) * 0.12, 10.4, g, { t: 0.04 }); mesh(new T.SphereGeometry(0.22, 8, 6), "#7fd69a", x - 1.2 + k * 0.56, 0.5, 10.7, g, { line: false }); } });
    mesh(new T.BoxGeometry(2.2, 0.6, 0.9), tx("planks", "#c79a6b"), 4.4, 0.3, -1.4, g, { t: 0.04 }); mesh(new T.BoxGeometry(1.9, 0.06, 0.6), glow("#8fd6ff"), 4.4, 0.62, -1.4, g, { line: false, noShadow: true });
  }
  function buildPad(p, g) {
    mesh(new T.CylinderGeometry(6.6, 7, 0.3, 40), "#efeaff", 0, 0.15, 0, g, { receive: true });
    lie(mesh(new T.RingGeometry(4.9, 5.3, 48), glow("#ff7fb0"), 0, 0.31, 0, g));
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283, b = mesh(new T.SphereGeometry(0.2, 8, 6), new T.MeshBasicMaterial({ color: "#ffe26e" }), Math.sin(a) * 6, 0.36, Math.cos(a) * 6, g, { line: false, noShadow: true }); blinkers.push({ m: b, ph: i }); }
    const r = new T.Group(); r.userData.own = true; g.add(r); rocket.g = r;
    const hull = new T.MeshToonMaterial({ gradientMap: ramp, map: tex(paint(64, 256, (x) => { x.fillStyle = "#ffffff"; x.fillRect(0, 0, 64, 256); x.fillStyle = "#ff7fb0"; x.fillRect(0, 150, 64, 26); x.fillStyle = "#7cc4ff"; x.fillRect(0, 186, 64, 12); })) });
    mesh(new T.CylinderGeometry(1.5, 1.7, 6, 28), hull, 0, 4.4, 0, r);
    mesh(new T.ConeGeometry(1.52, 2.9, 28), "#ff7fb0", 0, 8.85, 0, r);
    mesh(new T.SphereGeometry(0.3, 10, 8), "#ffe26e", 0, 10.4, 0, r, { t: 0.04 });
    mesh(new T.CylinderGeometry(1.25, 1.55, 0.9, 20), "#b9b2e6", 0, 1.1, 0, r);
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 1; const f = mesh(new T.BoxGeometry(0.3, 2.8, 2), "#7cc4ff", Math.sin(a) * 2.1, 2, Math.cos(a) * 2.1, r); f.rotation.y = a; }
    [[0, 5.9], [0, 3.9]].forEach(([x, y]) => {
      mesh(new T.CylinderGeometry(0.72, 0.72, 0.16, 20), INK, x, y, 1.5, r, { line: false }).rotation.x = Math.PI / 2;
      mesh(new T.CylinderGeometry(0.56, 0.56, 0.2, 20), glow("#9be3ff"), x, y, 1.53, r, { line: false, noShadow: true }).rotation.x = Math.PI / 2;
    });
    rocket.flame = new T.Group(); rocket.flame.position.y = 0.5; r.add(rocket.flame); rocket.flame.visible = false;
    mesh(new T.ConeGeometry(1.15, 3.6, 14), new T.MeshBasicMaterial({ color: "#ff8a3d" }), 0, -1.7, 0, rocket.flame, { line: false, noShadow: true }).rotation.x = Math.PI;
    mesh(new T.ConeGeometry(0.65, 2.4, 12), new T.MeshBasicMaterial({ color: "#ffe26e" }), 0, -1.2, 0, rocket.flame, { line: false, noShadow: true }).rotation.x = Math.PI;
    // launch tower with a walkway arm
    mesh(new T.BoxGeometry(0.8, 9.6, 0.8), "#d9d4ff", -4.4, 4.8, -1.5, g);
    for (let i = 0; i < 5; i++) mesh(new T.BoxGeometry(1, 0.16, 1), "#ff9ec7", -4.4, 1.2 + i * 1.9, -1.5, g, { t: 0.04 });
    mesh(new T.BoxGeometry(2.6, 0.3, 0.6), "#d9d4ff", -3, 6.2, -1.5, g); mesh(new T.SphereGeometry(0.3, 10, 8), glow("#ff5d8f"), -4.4, 9.9, -1.5, g, { t: 0.04, noShadow: true });
    // control hut with a dish, and a few crates
    mesh(new T.BoxGeometry(2.8, 2.2, 2.4), tx("siding", "#fff6dc"), 5.6, 1.1, -5.4, g); mesh(new T.BoxGeometry(3.2, 0.3, 2.8), "#7cc4ff", 5.6, 2.35, -5.4, g);
    mesh(new T.PlaneGeometry(1.5, 0.8), glow("#9be3ff"), 5.6, 1.3, -4.18, g);
    mesh(new T.CylinderGeometry(0.08, 0.08, 1.2, 6), INK, 5.6, 3.1, -5.4, g, { line: false });
    const dish = mesh(new T.SphereGeometry(0.95, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2.4), "#ffffff", 5.6, 3.9, -5.4, g); dish.rotation.x = Math.PI + 0.7; dish.material.side = T.DoubleSide;
    solid(g, 5.6, -5.4, 2.1);
    [[-6.2, 4.6, "#ffc978", 0.3], [-7.4, 3.2, "#9ad8ff", 0.9], [-6.4, 3.6, "#ff9ec7", 0.1, 1.2]].forEach(([x, z, c, ry, y]) => { mesh(new T.BoxGeometry(1.1, 1.1, 1.1), tx("planks", c), x, (y || 0) + 0.55, z, g, { t: 0.05 }).rotation.y = ry; });
    solid(g, -6.7, 3.9, 1.4);
    // a ringed planet hanging over the port
    const pl = new T.Group(); pl.userData.own = true; pl.position.set(0, 19.5, -2); g.add(pl); floaters.push({ g: pl, spin: 0.25 });
    mesh(new T.SphereGeometry(1.5, 20, 14), "#ffc978", 0, 0, 0, pl, { noShadow: true }); const rg = mesh(new T.TorusGeometry(2.3, 0.16, 8, 40), glow("#ff7fb0"), 0, 0, 0, pl); rg.rotation.x = 1.2;
    solid(g, 0, 0, 2.6); solid(g, -4.4, -1.5, 0.9);
    // yellow-and-black edge to the pad, fuel tanks with a pipe, and steps up to the rocket
    lie(mesh(new T.RingGeometry(6.0, 6.55, 64), new T.MeshBasicMaterial({ map: tex(paint(512, 512, (x) => { x.translate(256, 256); for (let k = 0; k < 48; k++) { x.fillStyle = k % 2 ? INK : "#ffe26e"; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, 256, k * 0.1309, (k + 1) * 0.1309); x.fill(); } })) }), 0, 0.32, 0, g));
    [[-7.4, -4.6], [-9.3, -3.4]].forEach(([x, z], i) => { mesh(new T.CapsuleGeometry(0.95, 1.9, 6, 14), i ? "#ffc978" : "#ffffff", x, 1.9, z, g); mesh(new T.CylinderGeometry(0.99, 0.99, 0.3, 14), "#ff7fb0", x, 2.2, z, g, { line: false }); mesh(new T.CylinderGeometry(0.5, 0.7, 0.5, 10), "#b9b2e6", x, 0.25, z, g, { t: 0.04 }); solid(g, x, z, 1.2); });
    const pipe = mesh(new T.CylinderGeometry(0.14, 0.14, 4.6, 8), "#b9b2e6", -5.2, 0.5, -3, g, { t: 0.04 }); pipe.rotation.set(Math.PI / 2, 0, 0.95);
    [0, 1, 2].forEach((k) => mesh(new T.BoxGeometry(1.6, 0.22, 0.7), "#d9d4ff", 0, 0.42 + k * 0.22, 3.1 - k * 0.55, g, { t: 0.04 }));
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.78, c = mesh(new T.ConeGeometry(0.34, 0.8, 10), i % 2 ? "#ff8a3d" : "#ffffff", Math.sin(a) * 9.5, 0.4, Math.cos(a) * 9.5, g, { t: 0.04 }); mesh(new T.CylinderGeometry(0.36, 0.36, 0.08, 10), "#ff8a3d", c.position.x, 0.04, c.position.z, g, { line: false }); }
  }
  function buildCinema(p, g) {
    mesh(new T.BoxGeometry(15.8, 10, 0.9), INK, 0, 6.8, -3, g, { line: false });
    const m = new T.MeshBasicMaterial({ color: "#3a3357" });
    film.screen = mesh(new T.PlaneGeometry(14.2, 8.4), m, 0, 6.8, -2.52, g); film.mat = m;
    // marquee with a row of bulbs, and curtains either side
    board("NOW SHOWING", 9, 1.3, "#ffe26e", INK, g, 0, 12.6, -2.6);
    for (let i = 0; i < 15; i++) { const b = mesh(new T.SphereGeometry(0.2, 8, 6), new T.MeshBasicMaterial({ color: "#fff3b0" }), -7.7 + i * 1.1, 11.6, -2.5, g, { line: false, noShadow: true }); blinkers.push({ m: b, ph: i }); }
    [-8.6, 8.6].forEach((x) => { for (let i = 0; i < 3; i++) mesh(new T.CylinderGeometry(0.42, 0.5, 10, 10), i % 2 ? "#ff5d8f" : "#ff7fa6", x + (i - 1) * 0.7 * Math.sign(x), 6.6, -2.6 + (i % 2) * 0.2, g, { t: 0.05 }); solid(g, x, -2.8, 1.3); });
    [-6.6, 6.6].forEach((x) => { mesh(new T.CylinderGeometry(0.4, 0.5, 2, 10), "#ffc978", x, 1, -3, g); solid(g, x, -3, 0.9); });
    solid(g, 0, -3, 0.9); solid(g, -3.3, -3, 0.9); solid(g, 3.3, -3, 0.9);
    lie(mesh(new T.PlaneGeometry(4, 12), mat("#ff7fa6"), 0, 0.08, 5, g));
    for (let row = 0; row < 2; row++) for (let i = 0; i < 4; i++) {   // bean-bag seats either side of the red carpet
      const x = (i < 2 ? -1 : 1) * (3.6 + (i % 2) * 2.5) + row * 0.6, c = ["#ff9ec7", "#9ad8ff", "#c3a6ff", "#ffe26e", "#8fe3b0"][(i + row * 2) % 5];
      const s = mesh(new T.SphereGeometry(0.9, 14, 10), c, x, 0.5, 3.4 + row * 2.8, g, { t: 0.05 }); s.scale.y = 0.62;
      const back = mesh(new T.SphereGeometry(0.7, 12, 10), c, x, 1, 4.1 + row * 2.8, g, { t: 0.05 }); back.scale.set(1.1, 1, 0.6);
    }
    // giant striped popcorn tub and a ticket booth
    const tub = new T.MeshToonMaterial({ gradientMap: ramp, map: tex(paint(256, 64, (x) => { for (let k = 0; k < 12; k++) { x.fillStyle = k % 2 ? "#ffffff" : "#ff5d8f"; x.fillRect(k * 21.4, 0, 21.4, 64); } })) });
    mesh(new T.CylinderGeometry(1.6, 1.15, 2.8, 20), tub, 10.4, 1.4, 3, g);
    for (let i = 0; i < 14; i++) mesh(new T.SphereGeometry(0.5, 8, 6), i % 4 ? "#fff6c8" : "#ffe9a0", 10.4 + Math.sin(i * 2.4) * (0.4 + (i % 3) * 0.35), 3 + (i % 4) * 0.28, 3 + Math.cos(i * 2.4) * (0.4 + (i % 3) * 0.35), g, { t: 0.04 });
    solid(g, 10.4, 3, 1.8);
    mesh(new T.BoxGeometry(2.2, 2.8, 2), tx("siding", "#9ad8ff"), -10.6, 1.4, 3, g); mesh(new T.BoxGeometry(2.7, 0.35, 2.5), "#ff7fb0", -10.6, 3, 3, g);
    mesh(new T.PlaneGeometry(1.4, 1), glow("#fff6dc"), -10.6, 1.8, 4.02, g); board("TICKETS", 2, 0.55, "#fff6dc", "#ff5d8f", g, -10.6, 3.75, 3.6);
    solid(g, -10.6, 3, 1.7);
    // gold stars down the red carpet, rope barriers, and two searchlights that sweep the sky at night
    const walk = new T.ShapeGeometry(pts(0.2, 0.48)); for (let k = 0; k < 5; k++) { const st = lie(mesh(walk, glow("#ffd84a"), (k % 2 ? 0.8 : -0.8), 0.1, 1 + k * 2, g)); st.rotation.z = k; }
    [-2.4, 2.4].forEach((x) => { for (let k = 0; k < 4; k++) { mesh(new T.CylinderGeometry(0.09, 0.13, 1.3, 8), "#ffd84a", x, 0.65, 0.6 + k * 3.2, g, { t: 0.04 }); mesh(new T.SphereGeometry(0.17, 8, 6), "#ffd84a", x, 1.4, 0.6 + k * 3.2, g, { t: 0.03 }); if (k < 3) { const rope = mesh(new T.TorusGeometry(1.6, 0.06, 5, 14, Math.PI), "#ff5d8f", x, 1.3, 2.2 + k * 3.2, g, { line: false, noShadow: true }); rope.rotation.set(Math.PI, Math.PI / 2, 0); rope.scale.y = 0.3; } } });
    [-12.5, 12.5].forEach((x, i) => {
      mesh(new T.CylinderGeometry(0.8, 1, 0.8, 12), "#b9b2e6", x, 0.4, -1, g); const head = new T.Group(); head.position.set(x, 1.2, -1); g.add(head);
      const can = mesh(new T.CylinderGeometry(0.7, 0.5, 1.3, 14), "#3c3558", 0, 0.5, 0, head, { live: true }); mesh(new T.CylinderGeometry(0.62, 0.62, 0.1, 14), glow("#fff3b0"), 0, 1.16, 0, head, { line: false, noShadow: true });
      const cone = new T.Mesh(new T.ConeGeometry(5, 46, 18, 1, true), new T.MeshBasicMaterial({ color: "#fff3b0", transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide, fog: false })); cone.rotation.x = Math.PI; cone.position.y = 24; head.add(cone);
      head.rotation.z = i ? -0.45 : 0.45; beams.push({ g: head, cone, base: 0, sweep: 0.9, v: 0.5 + i * 0.13, ph: i * 2 }); solid(g, x, -1, 1.1);
    });
  }
  function buildArcade(p, g) {
    mesh(new T.BoxGeometry(10.4, 6.6, 7), tx("siding", "#b7a4ff"), 0, 3.3, -1, g);
    mesh(new T.BoxGeometry(11.2, 0.8, 7.8), "#ff7fb0", 0, 6.95, -1, g);
    // door, striped awning, screens in the windows
    mesh(new T.BoxGeometry(2.6, 3.8, 0.2), INK, 0, 1.9, 2.5, g, { line: false }); mesh(new T.PlaneGeometry(2.1, 3.3), glow("#5b4b8a"), 0, 1.85, 2.62, g);
    const awn = new T.MeshToonMaterial({ gradientMap: ramp, map: tex(paint(256, 32, (x) => { for (let k = 0; k < 10; k++) { x.fillStyle = k % 2 ? "#ffffff" : "#ffe26e"; x.fillRect(k * 25.6, 0, 25.6, 32); } })) });
    const a = mesh(new T.BoxGeometry(10.8, 0.25, 2), awn, 0, 4.2, 3.2, g); a.rotation.x = 0.32;
    [-3.3, 3.3].forEach((x, k) => {
      mesh(new T.BoxGeometry(2.7, 2.3, 0.2), INK, x, 2.3, 2.5, g, { line: false });
      mesh(new T.PlaneGeometry(2.3, 1.9), new T.MeshBasicMaterial({ map: tex(paint(64, 52, (c) => { c.fillStyle = "#231c3d"; c.fillRect(0, 0, 64, 52); const px = k ? ["#ffe26e", "#ff5d8f", "#7cc4ff"] : ["#8fe3b0", "#ffe26e", "#ff9ec7"]; [[8, 30, 0], [16, 22, 0], [24, 30, 0], [16, 38, 0], [40, 14, 1], [48, 14, 1], [44, 22, 1], [36, 38, 2], [44, 38, 2], [52, 38, 2]].forEach(([x2, y2, i]) => { c.fillStyle = px[i]; c.fillRect(x2, y2, 7, 7); }); })) }), x, 2.3, 2.62, g).material.map.magFilter = T.NearestFilter;
    });
    board("ARCADE", 6.6, 1.5, "#ffe26e", "#ff5d8f", g, 0, 5.75, 2.75);
    ["#ff5d8f", "#7cc4ff", "#8fe3b0", "#ffe26e", "#c3a6ff"].forEach((c, i) => { const b = mesh(new T.SphereGeometry(0.3, 10, 8), new T.MeshBasicMaterial({ color: c }), -4.4 + i * 2.2, 6.95, 2.95, g, { t: 0.04, noShadow: true }); blinkers.push({ m: b, ph: i * 2 }); });
    // giant joystick on the roof
    mesh(new T.CylinderGeometry(1.8, 2, 0.6, 20), INK, 0, 7.6, -1, g, { line: false });
    mesh(new T.CylinderGeometry(0.28, 0.28, 2.8, 10), "#fff6dc", 0.35, 9.2, -1, g).rotation.z = -0.25;
    mesh(new T.SphereGeometry(1.05, 20, 14), "#ff5d8f", 0.72, 10.8, -1, g);
    // two game cabinets out front
    [[-6.9, 2.4, "#ff9ec7", 0.5], [6.9, 2.4, "#7cc4ff", -0.5]].forEach(([x, z, c, ry]) => {
      const k = new T.Group(); k.position.set(x, 0, z); k.rotation.y = ry; g.add(k);
      mesh(new T.BoxGeometry(1.5, 3.2, 1.3), c, 0, 1.6, 0, k); mesh(new T.BoxGeometry(1.5, 0.2, 0.7), INK, 0, 1.6, 0.9, k, { line: false });
      mesh(new T.PlaneGeometry(1.1, 0.9), glow("#9be3ff"), 0, 2.4, 0.66, k); mesh(new T.SphereGeometry(0.13, 8, 6), glow("#ff5d8f"), -0.3, 1.82, 1, k, { line: false }); mesh(new T.SphereGeometry(0.1, 8, 6), glow("#ffe26e"), 0.3, 1.76, 1.05, k, { line: false });
      solid(g, x, z, 1.2);
    });
    [[-3.4, -1], [0, -1], [3.4, -1], [-3.4, 1], [3.4, 1], [-3.4, -3.4], [3.4, -3.4], [0, -3.4], [0, 0.8]].forEach(([x, z]) => solid(g, x, z, 2.4));
    // chequered floor out front, a gumball machine, a claw-machine prize box and a coin on a spring
    lie(mesh(new T.PlaneGeometry(7, 4), new T.MeshToonMaterial({ gradientMap: ramp, map: tex(paint(112, 64, (x) => { for (let a = 0; a < 7; a++) for (let b = 0; b < 4; b++) { x.fillStyle = (a + b) % 2 ? "#ffffff" : "#b7a4ff"; x.fillRect(a * 16, b * 16, 16, 16); } })) }), 0, 0.09, 5.2, g));
    const gum = new T.Group(); gum.position.set(-4.9, 0, 4.4); g.add(gum);
    mesh(new T.CylinderGeometry(0.5, 0.7, 1.5, 12), "#ff5d8f", 0, 0.75, 0, gum); mesh(new T.SphereGeometry(0.85, 18, 14), new T.MeshBasicMaterial({ color: "#eaf6ff", transparent: true, opacity: 0.55 }), 0, 2.1, 0, gum, { noShadow: true }); mesh(new T.CylinderGeometry(0.3, 0.3, 0.2, 10), "#ff5d8f", 0, 3, 0, gum, { t: 0.03 });
    for (let k = 0; k < 14; k++) mesh(new T.SphereGeometry(0.17, 8, 6), ["#ff7fb0", "#ffe26e", "#7cc4ff", "#8fe3b0", "#c3a6ff"][k % 5], Math.sin(k * 2.4) * 0.45, 1.72 + (k % 4) * 0.17, Math.cos(k * 2.4) * 0.45, gum, { line: false, noShadow: true });
    solid(g, -4.9, 4.4, 0.8);
    mesh(new T.BoxGeometry(1.6, 1.1, 1.6), "#7cc4ff", 4.9, 0.55, 4.6, g); mesh(new T.BoxGeometry(1.5, 1.7, 1.5), new T.MeshBasicMaterial({ color: "#eaf6ff", transparent: true, opacity: 0.45 }), 4.9, 1.95, 4.6, g, { noShadow: true }); mesh(new T.BoxGeometry(1.7, 0.25, 1.7), "#ff7fb0", 4.9, 2.9, 4.6, g, { t: 0.04 });
    [["#ffe26e", -0.3, 0.2], ["#ff9ec7", 0.3, -0.2], ["#8fe3b0", 0.1, 0.35]].forEach(([c, a, b]) => mesh(new T.SphereGeometry(0.3, 10, 8), c, 4.9 + a, 1.4, 4.6 + b, g, { t: 0.03, noShadow: true }));
    solid(g, 4.9, 4.6, 1.2);
  }
  function buildStudio(p, g) {
    mesh(new T.BoxGeometry(7.8, 4.6, 6), tx("planks", "#fff6dc", 2, 1), 0, 2.3, -2, g);
    const roof = mesh(faceted(new T.ConeGeometry(6.6, 3.6, 4)), tx("shingles", "#ff9ec7", 4, 2), 0, 6.4, -2, g); roof.rotation.y = Math.PI / 4;
    mesh(new T.BoxGeometry(0.9, 2.2, 0.9), "#ffc978", 2.4, 6.4, -3, g); mesh(new T.BoxGeometry(1.2, 0.3, 1.2), "#ff7fb0", 2.4, 7.6, -3, g, { t: 0.04 });
    mesh(new T.BoxGeometry(2, 3.1, 0.2), INK, -1.7, 1.55, 1, g, { line: false }); mesh(new T.PlaneGeometry(1.6, 2.7), glow("#7cc4ff"), -1.7, 1.5, 1.12, g); mesh(new T.SphereGeometry(0.12, 8, 6), glow("#ffe26e"), -1.15, 1.5, 1.2, g, { line: false });
    mesh(new T.CylinderGeometry(1.05, 1.05, 0.2, 24), INK, 1.9, 2.8, 1, g, { line: false }).rotation.x = Math.PI / 2; mesh(new T.CircleGeometry(0.85, 24), glow("#bfe9ff"), 1.9, 2.8, 1.12, g);
    mesh(new T.BoxGeometry(1.75, 0.1, 0.05), glow(INK), 1.9, 2.8, 1.13, g, { line: false }); mesh(new T.BoxGeometry(0.1, 1.75, 0.05), glow(INK), 1.9, 2.8, 1.13, g, { line: false });
    board("STUDIO", 3.4, 0.9, "#ff9ec7", "#ffffff", g, 0, 5, 1.2);
    [[-2.4, -2], [0, -2], [2.4, -2], [-2.4, -0.6], [2.4, -0.6], [0, -0.6]].forEach(([x, z]) => solid(g, x, z, 2.2));
    // easel with your Doodle on it
    const e = new T.Group(); e.position.set(6.8, 0, 2.6); e.rotation.y = -0.45; g.add(e);
    mesh(new T.BoxGeometry(4.6, 4.6, 0.22), "#fff6dc", 0, 3.6, 0, e);
    easel = new T.MeshBasicMaterial({ color: "#ffffff" });
    mesh(new T.PlaneGeometry(4.1, 4.1), easel, 0, 3.6, 0.13, e);
    [-1.7, 1.7].forEach((x) => { mesh(new T.CylinderGeometry(0.13, 0.13, 5.8, 8), "#c79a6b", x, 2.8, -0.35, e, { t: 0.04 }).rotation.x = -0.12; });
    mesh(new T.CylinderGeometry(0.13, 0.13, 5, 8), "#c79a6b", 0, 2.4, -1.2, e, { t: 0.04 }).rotation.x = 0.35; mesh(new T.BoxGeometry(4.9, 0.2, 0.5), "#c79a6b", 0, 1.2, 0.15, e, { t: 0.04 });
    solid(g, 6.8, 2.6, 2.1);
    // paint pots, splats on the ground, a palette and a giant pencil
    ["#ff5d8f", "#ffe26e", "#7cc4ff"].forEach((c, i) => {
      mesh(new T.CylinderGeometry(0.6, 0.5, 0.9, 14), "#ffffff", -5.6 + i * 1.5, 0.45, 3, g, { t: 0.05 }); mesh(new T.CylinderGeometry(0.5, 0.5, 0.08, 14), glow(c), -5.6 + i * 1.5, 0.93, 3, g, { line: false, noShadow: true }); solid(g, -5.6 + i * 1.5, 3, 0.7);
      [[1.4, 5.2, 1.1], [2.2, 6, 0.5], [0.7, 6.1, 0.35]].forEach(([x, z, r]) => lie(mesh(new T.CircleGeometry(r, 14), glow(c), (i - 1) * 3.4 + x - 1.5, 0.09, z + (i % 2), g)));
    });
    const pal = mesh(new T.CylinderGeometry(1.2, 1.2, 0.16, 20), "#e0b684", 2.6, 0.5, 4.4, g, { t: 0.05 }); pal.rotation.set(-1.1, 0.4, 0); pal.scale.x = 1.3;
    const pen = new T.Group(); pen.position.set(-6.8, 0, -1.5); pen.rotation.z = -0.2; g.add(pen);
    mesh(faceted(new T.CylinderGeometry(0.55, 0.55, 5.4, 6)), "#ffd84a", 0, 3.9, 0, pen); const tip = mesh(faceted(new T.ConeGeometry(0.55, 1.2, 6)), "#ffe9bd", 0, 0.6, 0, pen); tip.rotation.x = Math.PI;
    mesh(new T.CylinderGeometry(0.57, 0.57, 0.3, 6), "#d9d4ee", 0, 6.7, 0, pen, { t: 0.04 }); mesh(new T.CylinderGeometry(0.55, 0.55, 0.6, 6), "#ff9ec7", 0, 7.1, 0, pen, { t: 0.04 });
    solid(g, -6.8, -1.5, 1);
    // flower box under the window, a striped doormat, smoke from the chimney, a stool and jars of brushes
    mesh(new T.BoxGeometry(2.3, 0.45, 0.5), tx("planks", "#e8c79a"), 1.9, 1.5, 1.3, g, { t: 0.04 }); for (let k = 0; k < 5; k++) { mesh(new T.SphereGeometry(0.24, 10, 8), ["#ff8fb8", "#ffe26e", "#b79cff"][k % 3], 1.1 + k * 0.4, 1.92 + (k % 2) * 0.1, 1.3, g, { t: 0.03 }); mesh(new T.SphereGeometry(0.18, 8, 6), "#7fd69a", 1.3 + k * 0.35, 1.76, 1.5, g, { line: false }); }
    lie(mesh(new T.PlaneGeometry(2.2, 1.2), stripes("#ff9ec7", "#fff6dc", 6, 64, 16), -1.7, 0.09, 1.9, g));
    const chim = new T.Vector3(2.4, 8.1, -3).applyAxisAngle(new T.Vector3(0, 1, 0), g.rotation.y); smokers.push({ x: g.position.x + chim.x, y: g.position.y + chim.y, z: g.position.z + chim.z, t: 0 });
    mesh(new T.CylinderGeometry(0.55, 0.55, 0.16, 14), "#ffc978", 4.2, 1.1, 4.6, g, { t: 0.04 }); [0, 2.1, 4.2].forEach((a) => mesh(new T.CylinderGeometry(0.06, 0.06, 1.1, 5), "#c79a6b", 4.2 + Math.sin(a) * 0.36, 0.55, 4.6 + Math.cos(a) * 0.36, g, { line: false }));
    mesh(new T.CylinderGeometry(0.3, 0.26, 0.6, 12), "#9ad8ff", -3.6, 0.3, 4.4, g, { t: 0.04 }); [["#ff5d8f", -0.1, 0.2], ["#ffe26e", 0.12, -0.1], ["#8fe3b0", 0, 0]].forEach(([c, a, b]) => { mesh(new T.CylinderGeometry(0.035, 0.035, 0.9, 5), "#c79a6b", -3.6 + a, 0.85, 4.4, g, { line: false }).rotation.z = b; mesh(new T.SphereGeometry(0.09, 6, 5), c, -3.6 + a - b * 0.45, 1.32, 4.4, g, { line: false }); });
    for (let k = 0; k < 5; k++) mesh(new T.BoxGeometry(0.35, 1.1, 0.14), "#ffffff", -8.4 + k * 0.62, 0.55, 5.6, g, { t: 0.04 });
    mesh(new T.BoxGeometry(2.9, 0.14, 0.1), "#ffffff", -7.16, 0.75, 5.5, g, { t: 0.03 });
  }

  /* ---------- other Doodles and Doopies ---------- */
  function pictureFrom(url) {
    return new Promise((resolve, reject) => { const im = new Image(); im.crossOrigin = "anonymous"; im.onload = () => resolve(im); im.onerror = reject; im.src = url; });
  }
  async function addNpc(R) {
    const id = Math.floor(Math.random() * (MAX_ID + 1));
    const a = R() * Math.PI * 2, r = 16 + R() * 48;
    const n = { id, ch: makeChar(0.92), x: Math.sin(a) * r, z: Math.cos(a) * r, tx: 0, tz: 0, wait: R() * 3, ready: false, dance: 0 };
    n.tx = n.x; n.tz = n.z; n.ch.g.visible = false; npcs.push(n);
    try {
      const meta = await getMeta(id);
      const im = await pictureFrom(thumbUrl(meta.image, 900)).catch(() => pictureFrom(GATEWAYS[0] + meta.image.replace("ipfs://", "")));
      const c = cutout(im);
      if (c.cut) dress(n.ch, c.cut, true, id, meta); else dress(n.ch, im, false, id, meta);
      const tag = label(`#${id}`); tag.position.y = 4.9; n.ch.g.add(tag);
      n.ch.g.visible = true; n.ready = true;
    } catch { /* this one stays home */ }
  }
  async function addDoopies() {
    if (!window.PPDoopies) return;
    let D; try { D = await window.PPDoopies(); } catch { return; }
    const gp = PLACES[0];
    for (let k = 0; k < 6; k++) {
      let i; do { i = Math.floor(Math.random() * D.num.length); } while (D.rank[i] === 0);
      const d = { ch: makeChar(0.6, true), x: gp.x + (Math.random() - 0.5) * 12, z: gp.z + (Math.random() - 0.5) * 12, tx: 0, tz: 0, wait: Math.random() * 2, ready: false, home: gp };
      d.tx = d.x; d.tz = d.z; d.ch.g.visible = false; doopies.push(d);
      pictureFrom(window.PPDoopieUrl(D, i)).then((im) => {
        // a smaller copy keeps memory down; cut the background away when it comes out cleanly
        const small = document.createElement("canvas"); small.width = small.height = 512; small.getContext("2d").drawImage(im, 0, 0, 512, 512);
        const c = cutout(small); let ok = false;
        if (c.cut) { const px = c.cut.getContext("2d").getImageData(0, 0, 900, 900).data; let n = 0; for (let j = 3; j < px.length; j += 400) if (px[j] > 128) n++; const f = n / (px.length / 400); ok = f > 0.12 && f < 0.85; }
        dress(d.ch, ok ? c.cut : small, false);
        d.ch.g.visible = true; d.ready = true;
      }).catch(() => {});
    }
  }
  function wander(list, dt, speed, range) {
    list.forEach((n) => {
      if (!n.ready) return;
      const dx = n.tx - n.x, dz = n.tz - n.z, d = Math.hypot(dx, dz);
      let moving = false;
      if (n.dance > 0) n.dance -= dt;
      else if (d > 0.4 && n.wait <= 0) {
        moving = true; n.x += (dx / d) * speed * dt; n.z += (dz / d) * speed * dt;
        const before = n.x + n.z; push(n, 0.6); if (Math.abs(n.x + n.z - before) > 0.001) n.stuck = (n.stuck || 0) + dt;
        if (n.stuck > 0.8) { n.tx = n.x; n.tz = n.z; n.stuck = 0; }
        const side = dx * Math.cos(cam.yaw) - dz * Math.sin(cam.yaw); if (Math.abs(side) > 0.3 * d) n.ch.flip = side > 0 ? 1 : -1;
      } else {
        n.wait -= dt;
        if (n.wait <= 0 && d <= 0.4) {
          n.wait = 1 + Math.random() * 4;
          const cx = n.home ? n.home.x : 0, cz = n.home ? n.home.z : 0, a = Math.random() * Math.PI * 2, r = Math.random() * range;
          n.tx = cx + Math.sin(a) * r; n.tz = cz + Math.cos(a) * r;
        }
      }
      n.ch.g.position.set(n.x, gy(n.x, n.z), n.z); animateChar(n.ch, dt, n.dance > 0 ? "dance" : moving ? "walk" : "idle", speed * 2.6);
    });
  }

  /* =========================================================
     MOVING AROUND
     ========================================================= */
  function push(o, rad) {
    for (const c of colliders) {
      const dx = o.x - c.x, dz = o.z - c.z, d = Math.hypot(dx, dz), min = c.r + rad;
      if (d < min && d > 0.0001) { o.x = c.x + (dx / d) * min; o.z = c.z + (dz / d) * min; }
    }
    const d = Math.hypot(o.x, o.z);
    if (d > ISLAND) {
      if (o === player && o.z > 0 && onPier(o.x, o.z, 1.2)) { o.x = Math.max(PIER.x - PIER.w + 0.3, Math.min(PIER.x + PIER.w - 0.3, o.x)); o.z = Math.min(o.z, PIER.z1 - 0.4); }
      else { o.x *= ISLAND / d; o.z *= ISLAND / d; }
    }
  }
  function updatePlayer(dt) {
    let ix = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0) + stick.x;
    let iz = (keys.w || keys.arrowup ? 1 : 0) - (keys.s || keys.arrowdown ? 1 : 0) - stick.y;
    const m = Math.hypot(ix, iz); if (m > 1) { ix /= m; iz /= m; }
    player.moving = m > 0.12;
    const sp = keys.shift ? 14 : 9.5;
    if (player.moving) {
      player.dance = 0;
      const fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw), rx = Math.cos(cam.yaw), rz = -Math.sin(cam.yaw);
      const vx = fx * iz + rx * ix, vz = fz * iz + rz * ix;
      player.x += vx * sp * dt; player.z += vz * sp * dt; player.vx = vx * sp; player.vz = vz * sp;
      if (Math.abs(ix) > 0.25) player.ch.flip = ix > 0 ? 1 : -1;
      if (player.y < gy(player.x, player.z) + 6) push(player, 0.7); else { const d = Math.hypot(player.x, player.z); if (d > ISLAND) { player.x *= ISLAND / d; player.z *= ISLAND / d; } }
    } else player.vx = player.vz = 0;
    // gravity, landing (on the ground or a platform), and bounce pads
    const was = player.y;
    player.vy -= 26 * dt; player.y += player.vy * dt;
    const g = groundAt(player.x, player.z, was);
    if (player.y <= g) { if (!player.ground && player.vy < -8) puff(player.x, g + 0.2, player.z, { size: 0.5, alpha: 0.6, life: 0.5, grow: 2 }); player.y = g; player.vy = 0; player.ground = true; } else player.ground = player.y - g < 0.05;
    for (const b of bouncers) {
      b.squash = Math.max(0, b.squash - dt * 3); b.cap.scale.y = 1 - Math.sin(b.squash * Math.PI) * 0.45; b.ring.scale.setScalar(1 + Math.sin(time * 3) * 0.06);
      if (player.vy <= 0 && Math.hypot(b.x - player.x, b.z - player.z) < b.r && player.y <= b.y + 0.2 && player.y >= b.y - 1.6) {
        player.y = b.y; player.vy = b.power; player.ground = false; b.squash = 1; sfx("pop"); sfx("sparkle");
        for (let k = 0; k < 8; k++) puff(b.x, b.y, b.z, { size: 0.2, grow: 0.5, life: 0.6, alpha: 1, color: "#ffffff", vx: Math.sin(k * 0.8) * 5, vy: 3, vz: Math.cos(k * 0.8) * 5 });
      }
    }
    if (player.dance > 0) player.dance -= dt;
    player.ch.g.position.set(player.x, player.y, player.z);
    const under = groundAt(player.x, player.z, player.y);
    player.ch.shadow.position.y = 0.07 - (player.y - under); player.ch.shadow.scale.setScalar(Math.max(0.35, 1 - (player.y - under) * 0.06));
    animateChar(player.ch, dt, !player.ground ? "air" : player.moving ? "walk" : player.dance > 0 ? "dance" : "idle", sp);

    stars.forEach((s) => {
      if (!s.m.visible) return;
      s.m.rotation.y = time * 2 + s.i; s.halo.scale.setScalar(1 + Math.sin(time * 3 + s.i) * 0.15); s.m.position.y = s.y + Math.sin(time * 2.4 + s.i) * 0.18;
      if (Math.hypot(s.x - player.x, s.z - player.z) < 1.8 && Math.abs(s.y - (player.y + 2)) < 2.2) {
        s.m.visible = s.halo.visible = false;
        for (let k = 0; k < 12; k++) puff(s.x, s.m.position.y, s.z, { color: k % 2 ? "#ffd84a" : "#ffffff", size: 0.16, grow: 0.4, life: 0.8, alpha: 1, vx: Math.sin(k * 0.52) * 5, vy: 2 + (k % 3) * 1.5, vz: Math.cos(k * 0.52) * 5 });
        found.push(s.i); store(STAR_KEY, found); sfx("sparkle"); hud();
        if (found.length === STAR_SPOTS.length) { toast("You found every star!"); window.PPFun && window.PPFun.unlock("stars"); }
        else toast(`Star ${found.length} of ${STAR_SPOTS.length}`);
      }
    });
  }
  function jump() { if (player.ground && !ride) { player.vy = 11; player.ground = false; sfx("pop"); } }
  function dance() {
    if (ride) return;
    player.dance = 4; sfx("fanfare");
    npcs.forEach((n) => { if (n.ready && Math.hypot(n.x - player.x, n.z - player.z) < 9) n.dance = 3.5 + Math.random(); });   // nearby Doodles join in
    for (let k = 0; k < 10; k++) puff(player.x, player.y + 3, player.z, { color: ["#ff7fb0", "#ffe26e", "#7cc4ff", "#8fe3b0"][k % 4], size: 0.2, grow: 0.3, life: 1, alpha: 1, vx: Math.sin(k * 0.63) * 4, vy: 4, vz: Math.cos(k * 0.63) * 4 });
  }
  function updateBall(dt) {
    const b = ball; b.vy -= 22 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    const g = gy(b.x, b.z) + b.r;
    if (b.y <= g) {
      b.y = g; b.vy = b.vy < -3 ? -b.vy * 0.55 : 0;
      b.vx -= (gy(b.x + 0.5, b.z) - gy(b.x - 0.5, b.z)) * 9 * dt; b.vz -= (gy(b.x, b.z + 0.5) - gy(b.x, b.z - 0.5)) * 9 * dt;   // rolls downhill
      const f = Math.max(0, 1 - dt * 0.9); b.vx *= f; b.vz *= f;
    }
    for (const c of colliders) {
      const dx = b.x - c.x, dz = b.z - c.z, d = Math.hypot(dx, dz), min = c.r + b.r;
      if (d < min && d > 0.001 && b.y - g < 3) { const nx = dx / d, nz = dz / d, dot = b.vx * nx + b.vz * nz; b.x = c.x + nx * min; b.z = c.z + nz * min; if (dot < 0) { b.vx -= 1.7 * dot * nx; b.vz -= 1.7 * dot * nz; } }
    }
    const dx = b.x - player.x, dz = b.z - player.z, d = Math.hypot(dx, dz);
    if (d < b.r + 0.8 && d > 0.001 && Math.abs(b.y - player.y - 1) < 2.2) {
      const kick = 8 + Math.hypot(player.vx || 0, player.vz || 0) * 1.1; b.vx = (dx / d) * kick; b.vz = (dz / d) * kick; b.vy = 5 + kick * 0.25; b.x = player.x + (dx / d) * (b.r + 0.85); b.z = player.z + (dz / d) * (b.r + 0.85); sfx("pop");
    }
    const r = Math.hypot(b.x, b.z); if (r > ISLAND + 1) { b.x = player.x + 2; b.z = player.z + 2; b.y = gy(b.x, b.z) + 6; b.vx = b.vz = 0; toast("Splash! The ball washed back to you."); }
    const sp = Math.hypot(b.vx, b.vz); if (sp > 0.05) b.m.rotateOnWorldAxis(new T.Vector3(b.vz / sp, 0, -b.vx / sp), (sp * dt) / b.r);
    b.m.position.set(b.x, b.y, b.z);
  }

  /* ---------- camera ---------- */
  const camPos = { x: 0, y: 0, z: 0 }, camLook = { x: 0, y: 0, z: 0 };
  function followCam() {
    const tx = player.x, ty = player.y + 2.9, tz = player.z, cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch), sy = Math.sin(cam.yaw), cy0 = Math.cos(cam.yaw);
    // the camera slides closer instead of ending up inside a building
    let want = cam.dist;
    for (let d = 2.5; d <= cam.dist; d += 0.5) {
      const px = tx + sy * cp * d, pz = tz + cy0 * cp * d;
      if (ty + sp * d < gy(px, pz) + 11 && colliders.some((c) => c.r >= 1.6 && !c.soft && Math.hypot(c.x - px, c.z - pz) < c.r + 1.3)) { want = Math.max(2.5, d - 0.5); break; }
    }
    cam.now = cam.now == null ? want : cam.now + (want - cam.now) * (want < cam.now ? 0.5 : 0.08);
    const ch = cp * cam.now;
    camPos.x = tx + sy * ch; camPos.z = tz + cy0 * ch; camPos.y = Math.max(ty + sp * cam.now, gy(camPos.x, camPos.z) + 1.4);
    camLook.x = tx; camLook.y = ty; camLook.z = tz;
  }
  function updateCamera(dt) {
    followCam();
    if (ride) {      // the rocket trip: watch the lift-off, then swing right round the island from high up, then come home
      const p = PLACES[1], t = ride.t, d = Math.hypot(p.x, p.z), a = ride.a0 + Math.max(0, t - 4) * 0.42;
      const k1 = smooth(0, 1.2, t), k2 = smooth(3.6, 6, t), k3 = smooth(13.5, 16, t), ry = p.h + rocket.g.position.y + 5;
      let x = p.x - (p.x / d) * 26, y = p.h + 5 + Math.min(34, rocket.g.position.y * 0.55), z = p.z - (p.z / d) * 26, lx = p.x, ly = Math.min(ry, p.h + 40), lz = p.z;
      x += (Math.sin(a) * 128 - x) * k2; y += (74 - y) * k2; z += (Math.cos(a) * 128 - z) * k2; lx += (0 - lx) * k2; ly += (6 - ly) * k2; lz += (0 - lz) * k2;
      const mix = k1 * (1 - k3);
      camPos.x += (x - camPos.x) * mix; camPos.y += (y - camPos.y) * mix; camPos.z += (z - camPos.z) * mix; camLook.x += (lx - camLook.x) * mix; camLook.y += (ly - camLook.y) * mix; camLook.z += (lz - camLook.z) * mix;
    }
    camera.position.set(camPos.x, camPos.y, camPos.z); camera.lookAt(camLook.x, camLook.y, camLook.z);
    // trees that would sit between the camera and you step out of the way
    const cx = camPos.x, cy = camPos.y, cz = camPos.z, ax = camLook.x - cx, ay = camLook.y - cy, az = camLook.z - cz, al = ax * ax + ay * ay + az * az;
    for (const b of blockers) {
      const t = Math.max(0, Math.min(0.92, ((b.x - cx) * ax + (b.y - cy) * ay + (b.z - cz) * az) / al));
      const hide = !ride && (Math.hypot(b.x - cx - ax * t, b.y - cy - ay * t, b.z - cz - az * t) < b.r + 1.2 || Math.hypot(b.x - cx, b.y - cy, b.z - cz) < b.r + 4);
      if (hide !== !!b.hidden) { b.hidden = hide; b.parts.forEach((m) => { m.visible = !hide; }); }
    }
  }

  /* ---------- everything that moves by itself ---------- */
  const NIGHT = { fog: ["#d5e6f6", "#3b2f72"], hemi: ["#ffffff", "#8f9cff"], sun: ["#fff3d6", "#9fb4ff"], water: ["#4aa6dd", "#2b3684"] };
  const HEMI = 0.14, SUN = 5.2, ENV = 0.55, EXPO = 0.7;
  const tmpA = { c: null, d: null };
  function setNight(on, instant) {
    night = on ? 1 : 0; store(NIGHT_KEY, !!on); $("worldNight").textContent = on ? "☀️" : "🌙";
    if (instant) { nightNow = night; if (built) applyNight(); }
  }
  function applyNight() {
    const n = nightNow, mixc = (target, [a, b]) => { tmpA.c = tmpA.c || new T.Color(); tmpA.d = tmpA.d || new T.Color(); target.copy(tmpA.c.set(a)).lerp(tmpA.d.set(b), n); };
    mixc(scene.fog.color, NIGHT.fog); mixc(hemi.color, NIGHT.hemi); mixc(sun.color, NIGHT.sun); mixc(water.material.color, NIGHT.water);
    hemi.intensity = HEMI * (1 - n * 0.6); sun.intensity = SUN * (1 - n * 0.74); lamp.intensity = n * 60; renderer.toneMappingExposure = EXPO * (1 - n * 0.25); const env = ENV * (1 - n * 0.8); stds.forEach((m) => { m.envMapIntensity = env; });
    skyNight.material.opacity = n; skyStars.material.opacity = n; beam.cone.material.opacity = n * 0.22; beams.forEach((b) => { b.cone.material.opacity = n * 0.2; }); moon.material.opacity = n; rays.material.opacity = 1 - n;
    motes.material.color.set(n > 0.5 ? "#fff3a0" : "#ffffff"); motes.material.size = 0.24 + n * 0.16;
  }
  function updateWorld(dt) {
    windT.value = time;
    if (Math.abs(nightNow - night) > 0.001) { nightNow += Math.sign(night - nightNow) * Math.min(Math.abs(night - nightNow), dt * 0.9); applyNight(); }
    clouds.forEach((c) => { c.g.position.x += c.v * dt; if (c.g.position.x > 220) c.g.position.x = -220; });
    PLACES.forEach((p) => { p.sign.position.y = p.h + 15.5 + Math.sin(time * 1.5 + p.x) * 0.25; });
    water.material.normalMap.offset.set(time * 0.02, time * 0.011); foam.scale.setScalar(1 + Math.sin(time * 1.3) * 0.006); foam.material.opacity = 0.6 + Math.sin(time * 1.3) * 0.25; foam2.scale.setScalar(1 + Math.sin(time * 1.3 + 1.6) * 0.012); foam2.material.opacity = 0.3 + Math.sin(time * 1.3 + 1.6) * 0.25;
    glints.forEach((g, i) => { g.material.opacity = 0.5 + 0.5 * Math.sin(time * 2.2 + i * Math.PI); }); rays.material.rotation = time * 0.04;
    ripples.forEach((r) => { const t = (time * 0.4 + r.ph) % 1; r.m.scale.setScalar(0.3 + t * 1.2); r.m.material.opacity = 0.7 * (1 - t); });
    smokers.forEach((k) => { k.t -= dt; if (k.t <= 0) { k.t = 0.55; puff(k.x, k.y, k.z, { size: 0.28, grow: 1.6, life: 2.4, alpha: 0.7, vy: 1.3, vx: 0.4 }); } });
    beams.forEach((b) => { b.g.rotation.y = b.base + Math.sin(time * b.v + b.ph) * b.sweep; });
    sun.position.set(player.x + 40, player.y + 70, player.z + 26); sun.target.position.set(player.x, player.y, player.z); lamp.position.set(player.x, player.y + 5, player.z);
    drops.forEach((d) => { const t = (time * 0.7 + d.ph) % 1, r = 0.3 + t * 2.1; d.m.position.set(Math.sin(d.a) * r, 4.1 + t * 2.4 - t * t * 5.6, Math.cos(d.a) * r); });
    floaters.forEach((f) => { if (f.sail) { f.a += f.v * dt; f.g.position.set(Math.sin(f.a) * f.r, SEA - 0.1 + Math.sin(time * 1.1 + f.a * 9) * 0.18, Math.cos(f.a) * f.r); f.g.rotation.set(Math.sin(time * 0.9 + f.r) * 0.05, f.a + Math.PI / 2, Math.sin(time * 1.3 + f.r) * 0.07); }
      else if (f.kite) { f.g.position.set(f.x + Math.sin(time * 0.7) * 3, f.y + Math.sin(time * 1.1) * 1.4, f.z + Math.cos(time * 0.5) * 2.5); f.g.rotation.set(0.4, time * 0.2, Math.sin(time * 1.4) * 0.3); }
      else if (f.bobAt != null) { f.g.position.y = f.bobAt + Math.sin(time * 1.2 + f.ph) * 0.16; if (f.tilt) f.g.rotation.z = Math.sin(time * 1.5 + f.ph) * 0.2; else f.g.rotation.z = Math.sin(time * 1.1 + f.ph) * 0.06; }
      else if (f.r) { f.a += f.v * dt; f.g.position.set(Math.sin(f.a) * f.r, f.y + Math.sin(time * 0.6 + f.a) * 1.2, Math.cos(f.a) * f.r); } else if (f.spin) { f.g.rotation.y += f.spin * dt; f.g.position.y = 19.5 + Math.sin(time) * 0.4; } else f.g.position.y = f.bob + Math.sin(time * 0.5 + f.ph) * 1.5; });
    blinkers.forEach((b) => { b.m.visible = Math.floor(time * 3 + b.ph) % 3 !== 0; });
    birds.forEach((b) => { b.a += dt * 0.35; b.g.position.set(Math.sin(b.a) * b.rad + 10, b.y + Math.sin(time + b.ph), Math.cos(b.a) * b.rad - 8); b.g.rotation.y = b.a + Math.PI / 2; const fl = Math.sin(time * 9 + b.ph) * 0.7; b.l.rotation.z = fl; b.r.rotation.z = -fl; });
    beam.rotation.y = time * 0.5;
    const mp = motes.geometry.attributes.position; for (let i = 0; i < mp.count; i++) { let y = mp.getY(i) + dt * 0.5; if (y > 22) y = gy(mp.getX(i), mp.getZ(i)) + 0.5; mp.setY(i, y); } mp.needsUpdate = true;
    // the rocket trip
    if (ride) {
      ride.t += dt; const r = rocket.g, t = ride.t;
      if (t < 6.5) {
        r.visible = true; r.position.y = Math.pow(Math.max(0, t - 0.6), 2.2) * 2.2; r.position.x = Math.sin(time * 40) * (t < 0.6 ? 0.06 : 0.02);
        rocket.flame.visible = true; rocket.flame.scale.set(1, 0.8 + Math.random() * 0.5, 1); if (Math.random() < 0.7) smoke(r);
      } else if (t < 13.5) { r.visible = false; rocket.flame.visible = false; }
      else { r.visible = true; r.position.x = 0; r.position.y = 110 * Math.pow(1 - smooth(13.5, 16.4, t), 2); rocket.flame.visible = t < 16.2; if (t < 16.2 && Math.random() < 0.4) smoke(r); }
      if (t >= 16.6) { r.position.y = 0; rocket.flame.visible = false; ride = null; player.ch.g.visible = true; sfx("sparkle"); toast("Back on the ground. What a view!"); }
    }
    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i]; p.t += dt; p.m.scale.setScalar(p.size * (1 + p.t * p.grow)); p.m.material.opacity = Math.max(0, p.alpha * (1 - p.t / p.life)); p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt;
      if (p.t > p.life) { scene.remove(p.m); p.m.material.dispose(); puffs.splice(i, 1); }
    }
    // the cinema only plays while you're close enough to see it
    const cp = PLACES[2], near = Math.hypot(cp.x - player.x, cp.z - player.z) < 52;
    if (near && !film.video) startFilm();
    if (film.video) { if (near && film.video.paused && film.on) film.video.play().catch(() => {}); if (!near && !film.video.paused) film.video.pause(); }
  }
  function smoke(r) {
    const w = new T.Vector3(); r.getWorldPosition(w);
    puff(w.x + (Math.random() - 0.5), Math.max(PLACES[1].h + 0.6, w.y - 1), w.z + (Math.random() - 0.5), { size: 0.9, vx: (Math.random() - 0.5) * 7, vz: (Math.random() - 0.5) * 7, vy: 0.6, color: Math.random() < 0.3 ? "#ffe9c2" : "#ffffff" });
  }
  function launch() {
    if (ride) return;
    closePanel(); prompt.hidden = true;
    ride = { t: 0, a0: Math.atan2(PLACES[1].x, PLACES[1].z) - 0.5 }; player.ch.g.visible = false; player.dance = 0;
    sfx("fanfare"); toast("3… 2… 1… lift off!");
  }

  /* ---------- cinema ---------- */
  function startFilm() {
    const v = document.createElement("video");
    v.crossOrigin = "anonymous"; v.muted = true; v.playsInline = true; v.preload = "auto";
    v.addEventListener("ended", () => nextFilm());
    v.addEventListener("error", () => { film.fail = (film.fail || 0) + 1; if (film.fail < FILMS.length) nextFilm(); });
    v.addEventListener("loadeddata", () => {
      const a = v.videoWidth / v.videoHeight || 1, bw = 14.2, bh = 8.4;
      film.screen.scale.set(a > bw / bh ? 1 : (bh * a) / bw, a > bw / bh ? bw / a / bh : 1, 1);
      if (!film.tex) { film.tex = new T.VideoTexture(v); film.tex.colorSpace = T.SRGBColorSpace; film.mat.map = film.tex; film.mat.color.set("#ffffff"); film.mat.needsUpdate = true; }
    });
    film.video = v; film.on = true; film.i = Math.floor(Math.random() * FILMS.length); playFilm();
  }
  function playFilm() { const v = film.video; v.src = GATEWAYS[0] + FILMS[film.i][1]; v.muted = !film.sound; v.play().catch(() => {}); if (openFor === "cinema") openPlace(PLACES[2]); }
  function nextFilm() { film.i = (film.i + 1) % FILMS.length; playFilm(); }

  /* =========================================================
     VISITING PLACES, MEETING DOODLES
     ========================================================= */
  function hud() {
    $("worldStars").textContent = found.length >= STAR_SPOTS.length ? "⭐ All 12 · hide again" : `⭐ ${found.length} / ${STAR_SPOTS.length}`;
    $("worldPlaces").textContent = `📍 ${visited.length} / ${PLACES.length}`;
  }
  $("worldStars").onclick = () => {
    if (found.length < STAR_SPOTS.length) { toast(`${STAR_SPOTS.length - found.length} stars still hiding. Try the hilltops, the beach and the sky island.`); return; }
    found = []; store(STAR_KEY, found); stars.forEach((s) => { s.m.visible = s.halo.visible = true; }); hud(); toast("The stars are hidden again.");
  };
  $("worldNight").onclick = () => { if (built) { setNight(!night); sfx("sparkle"); toast(night ? "Night falls over the island." : "Good morning, Pastel World."); } };
  $("worldDance").onclick = () => { if (running) dance(); };
  function updatePrompt() {
    if (ride) { prompt.hidden = true; return; }
    let best = null, bd = 1e9;
    PLACES.forEach((p) => { const d = Math.hypot(p.door.x - player.x, p.door.z - player.z); if (d < 8 && d < bd) { bd = d; best = { type: "place", p }; } });
    npcs.forEach((n) => { if (!n.ready) return; const d = Math.hypot(n.x - player.x, n.z - player.z); if (d < 3.4 && d < bd + 4) { bd = d - 4; best = { type: "npc", n }; } });
    const key = best ? (best.type === "place" ? best.p.k : "npc" + best.n.id) : null;
    if (openFor && openFor !== key) closePanel();
    target = best;
    const show = best && openFor !== key;
    prompt.hidden = !show;
    if (show) { const t = best.type === "place" ? `${best.p.icon} ${best.p.verb}` : `👋 Say hi to Doodle #${best.n.id}`; if (prompt.textContent !== t) prompt.textContent = t; }
  }
  function interact() {
    if (!target || ride) return;
    sfx("click");
    if (target.type === "place") {
      const p = target.p;
      if (!visited.includes(p.k)) { visited.push(p.k); store(PLACE_KEY, visited); hud(); if (visited.length === PLACES.length) window.PPFun && window.PPFun.unlock("tour"); }
      openPlace(p);
    } else openNpc(target.n);
  }
  prompt.onclick = interact;
  function closePanel() { panel.hidden = true; openFor = null; }
  function showPanel(key, title, text, buttons) {
    openFor = key;
    panel.innerHTML = `<button type="button" class="world-x" data-act="close" aria-label="Close">✕</button><h3>${title}</h3><p>${text}</p>
      <div class="world-acts">${buttons.map(([act, lbl, ghost]) => `<button type="button" class="btn${ghost ? " ghost" : ""}" data-act="${act}">${lbl}</button>`).join("")}</div>`;
    panel.hidden = false; prompt.hidden = true;
  }
  function openPlace(p) {
    const id = state.id;
    if (p.k === "garden") showPanel(p.k, "🐾 Doopie Garden", "Doopies are the Doodles' pets: 8,883 of them, living on Solana. The ones hopping around here are picked at random each visit.", [["gal:doopies", "See all the Doopies"]]);
    if (p.k === "pad") showPanel(p.k, "🚀 Space Port", "Climb aboard for a trip right round the island, or go and see the Space Doodle that belongs to yours.", [["launch", "Ride the rocket"], ["ship", `See #${id}'s Space Doodle`, 1]]);
    if (p.k === "cinema") showPanel(p.k, "🎬 Viral Cinema", `Now showing: <b>${film.video ? FILMS[film.i][0] : "starting soon"}</b>, one of the Certified Viral films.`, [["sound", film.sound ? "Turn sound off" : "Turn sound on"], ["next", "Next film", 1], ["gal:viral", "See all the films", 1]]);
    if (p.k === "arcade") showPanel(p.k, "🕹️ Arcade", "Higher or Lower, Memory Match, Scramble and Name That Doopie are all inside.", [["go:play", "Go and play"]]);
    if (p.k === "studio") showPanel(p.k, "🎨 Art Studio", `That's Doodle #${id} on the easel. Inside you can turn it into wallpapers, banners and profile pictures.`, [["go:studio", "Open the Studio"]]);
  }
  function openNpc(n) {
    const rk = rankOf(n.id);
    showPanel("npc" + n.id, `👋 Doodle #${n.id}`, rk != null ? `${tierOf(rk).name} · rank ${rk.toLocaleString()} of 10,000. Out for a walk.` : "Out for a walk.", [["dance", "Dance together"], ["lookup:" + n.id, "Look up this Doodle", 1]]);
  }
  panel.addEventListener("click", (e) => {
    const b = e.target.closest("[data-act]"); if (!b) return;
    const [act, arg] = b.dataset.act.split(":");
    if (act === "close") closePanel();
    if (act === "launch") launch();
    if (act === "dance") { closePanel(); dance(); }
    if (act === "go") window.PPGo(arg);
    if (act === "gal") { const s = document.querySelector(`#galSwitch [data-panel="${arg}"]`); if (s) s.click(); window.PPGo("gallery"); }
    if (act === "ship") { const l = $("spaceLink"); if (l) l.click(); else window.PPGo("gallery"); }
    if (act === "sound" && film.video) { film.sound = !film.sound; film.video.muted = !film.sound; film.video.play().catch(() => {}); openPlace(PLACES[2]); }
    if (act === "next" && film.video) nextFilm();
    if (act === "lookup") { show(Number(arg)); window.PPGo("home"); }
  });

  /* =========================================================
     CONTROLS
     ========================================================= */
  const typing = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
  addEventListener("keydown", (e) => {
    if (!running || typing(e) || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
    if (ride) return;
    if (k === " ") { if (!e.repeat) jump(); return; }
    if ((k === "e" || k === "enter") && !e.repeat) { if (e.target.closest && e.target.closest("button")) return; interact(); return; }
    if (k === "f" && !e.repeat) { dance(); return; }
    if (k === "n" && !e.repeat) { $("worldNight").click(); return; }
    if (k === "escape") closePanel();
    keys[k] = true;
  });
  addEventListener("keyup", (e) => { keys[e.key.toLowerCase()] = false; });
  addEventListener("blur", () => { Object.keys(keys).forEach((k) => { keys[k] = false; }); });

  const stickEl = $("worldStick"), knob = stickEl.firstElementChild;
  canvas.addEventListener("pointerdown", (e) => {
    stage.focus({ preventScroll: true });
    const r = stage.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (e.pointerType === "touch" && x < r.width * 0.45 && stick.id == null) {
      stick.id = e.pointerId; stick.ox = x; stick.oy = y;
      stickEl.hidden = false; stickEl.style.left = x + "px"; stickEl.style.top = y + "px"; knob.style.transform = "";
    } else if (look.id == null) { look.id = e.pointerId; look.x = e.clientX; look.y = e.clientY; }
    try { canvas.setPointerCapture(e.pointerId); } catch {}
  });
  canvas.addEventListener("pointermove", (e) => {
    if (e.pointerId === stick.id) {
      const r = stage.getBoundingClientRect(); let dx = e.clientX - r.left - stick.ox, dy = e.clientY - r.top - stick.oy;
      const d = Math.hypot(dx, dy), max = 46; if (d > max) { dx *= max / d; dy *= max / d; }
      stick.x = dx / max; stick.y = dy / max; knob.style.transform = `translate(${dx}px, ${dy}px)`;
    } else if (e.pointerId === look.id) {
      cam.yaw -= (e.clientX - look.x) * 0.006; cam.pitch = Math.max(0.06, Math.min(1.15, cam.pitch + (e.clientY - look.y) * 0.004));
      look.x = e.clientX; look.y = e.clientY;
    }
  });
  const release = (e) => {
    if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; stickEl.hidden = true; }
    if (e.pointerId === look.id) look.id = null;
  };
  canvas.addEventListener("pointerup", release); canvas.addEventListener("pointercancel", release);
  canvas.addEventListener("wheel", (e) => { if (!running || !document.fullscreenElement) return; e.preventDefault(); cam.dist = Math.max(7, Math.min(22, cam.dist + e.deltaY * 0.01)); }, { passive: false });
  $("worldJump").onclick = jump;
  $("worldFull").onclick = () => { if (document.fullscreenElement) document.exitFullscreen(); else stage.requestFullscreen().catch(() => {}); };
  $("worldWho").onclick = () => { if (ride) return; cover.hidden = false; setRunning(false); $("worldNum").value = state.id ?? ""; $("worldMsg").textContent = ""; };

  /* =========================================================
     STARTING, STOPPING, RESIZING
     ========================================================= */
  const cost = { sum: 0, n: 0, avg: 0, lite: false, level: 0, slow: 0, frames: 0, ratio: 1 };
  function resize() {
    if (!renderer) return;
    const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return;
    const dpr = devicePixelRatio || 1, want = [touchy ? Math.min(dpr, 3) : Math.min(3, Math.max(2, dpr * 1.5)), Math.min(dpr, 2), Math.min(dpr, 1.5), 1][cost.level];
    cost.ratio = Math.max(1, Math.min(want, Math.sqrt((touchy ? 5e6 : 9e6) / (w * h))));     // never more than about a 4K picture
    if (post && cost.level === 0) cost.ratio = Math.max(1, Math.min(cost.ratio, Math.sqrt(3.4e6 / (w * h))));
    renderer.setPixelRatio(cost.ratio); renderer.setSize(w, h, false); if (post) { post.composer.setPixelRatio(cost.ratio); post.composer.setSize(w, h); }
    camera.aspect = w / h; camera.fov = w < h ? 72 : 58; if (cam.dist === 13 || cam.dist === 14.5) cam.dist = w < h ? 14.5 : 13; camera.updateProjectionMatrix();
  }
  function draw() { if (post && cost.level === 0) post.composer.render(); else renderer.render(scene, camera); }
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const gap = now - last; if (gap > 0 && gap < 120) { cost.frames++; if (gap > 27) cost.slow++; }
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now; time += dt;
    if (!ride) updatePlayer(dt);
    wander(npcs, dt, 2.6, 62); wander(doopies, dt, 2, 8); updateBall(dt); updateWorld(dt); updateCamera(dt); updatePrompt();
    const t0 = performance.now(); draw();
    // if drawing a frame is heavy on this device, drop the shadows and the extra sharpness
    cost.sum += performance.now() - t0; cost.n++;
    if (cost.n === 90) {
      cost.avg = cost.sum / 90;
      if ((cost.avg > 13 || (cost.frames > 45 && cost.slow > cost.frames * 0.6)) && cost.level < 3) { cost.level++; if (cost.level === 3) { cost.lite = true; sun.castShadow = false; renderer.shadowMap.enabled = false; } resize(); }
      cost.sum = cost.n = cost.slow = cost.frames = 0;
    }
  }
  function setRunning(on) {
    on = on && built && viewOpen && cover.hidden && !document.hidden;
    if (on === running) return;
    running = on; cancelAnimationFrame(raf);
    $("worldJump").hidden = !(on && touchy);
    if (on) { last = performance.now(); resize(); raf = requestAnimationFrame(frame); }
    else { if (film.video) film.video.pause(); Object.keys(keys).forEach((k) => { keys[k] = false; }); stick.x = stick.y = 0; }
  }
  document.addEventListener("pp:view", (e) => { viewOpen = e.detail.view === "world"; setRunning(viewOpen); });
  document.addEventListener("visibilitychange", () => setRunning(true));
  document.addEventListener("fullscreenchange", () => setTimeout(resize, 60));
  if ("ResizeObserver" in window) new ResizeObserver(resize).observe(stage); else addEventListener("resize", resize);
  document.addEventListener("pp:found", dressPlayer);

  const msg = (t) => { $("worldMsg").textContent = t; };
  $("worldEnter").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = $("worldGo"), raw = $("worldNum").value.trim(), n = raw === "" ? state.id : Number(raw);
    if (!Number.isInteger(n) || n < 0 || n > MAX_ID) { msg(`Doodle numbers go from 0 to ${MAX_ID}.`); return; }
    btn.disabled = true;
    try {
      if (n !== state.id || !state.img) { msg(`Fetching Doodle #${n}…`); await show(n); if (state.id !== n) { msg("Couldn't fetch that Doodle just now. Try again in a moment."); return; } }
      if (!built) {
        msg("Building the island…");
        if (!T) {
          let ns = null;
          try { ns = await import("three"); } catch {}
          if (ns) {
            try { SkyClass = (await import("three/addons/objects/Sky.js")).Sky; } catch { SkyClass = null; }
            if (!touchy) try { addons = await Promise.all(["EffectComposer", "RenderPass", "GTAOPass", "OutputPass", "UnrealBloomPass"].map((n) => import(`three/addons/postprocessing/${n}.js`))); } catch { addons = null; }
          }
          if (!ns) ns = await import(THREE_URL);
          const k = touchy ? 1 : 1.3, up = (n, min) => (n >= min ? Math.round(n * k) : n);
          T = { ...ns,
            MeshStandardMaterial: class extends ns.MeshStandardMaterial { constructor(p) { super(p); stds.add(this); } },
            MeshToonMaterial: class extends ns.MeshStandardMaterial { constructor(p = {}) { const { gradientMap, ...rest } = p; super({ roughness: 0.8, metalness: 0, ...rest }); stds.add(this); this.onBeforeCompile = grainShader; } },
            SphereGeometry: class extends ns.SphereGeometry { constructor(r, w = 32, h = 16, ...rest) { super(r, r > 100 ? w : Math.max(14, up(w, 8)), r > 100 ? h : Math.max(10, up(h, 6)), ...rest); } },
            CylinderGeometry: class extends ns.CylinderGeometry { constructor(a, b, h, seg = 32, ...rest) { super(a, b, h, up(seg, 8), ...rest); } },
            ConeGeometry: class extends ns.ConeGeometry { constructor(r, h, seg = 32, ...rest) { super(r, h, up(seg, 10), ...rest); } },
            CapsuleGeometry: class extends ns.CapsuleGeometry { constructor(r, l, cap = 4, seg = 8) { super(r, l, up(cap, 4), up(seg, 8)); } },
            TorusGeometry: class extends ns.TorusGeometry { constructor(r, t, rs = 12, ts = 48, arc) { super(r, t, up(rs, 6), up(ts, 12), arc); } },
            CircleGeometry: class extends ns.CircleGeometry { constructor(r, seg = 32, ...rest) { super(r, up(seg, 16), ...rest); } },
          };
        }
        try { renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" }); }
        catch { msg("This browser can't show 3D graphics, so the island can't open here."); return; }
        build(); resize();
      }
      dressPlayer(); msg(""); cover.hidden = true; setRunning(true); stage.focus({ preventScroll: true });
    } catch (err) {
      console.error(err); msg("Couldn't load the island. Check your connection and try again.");
    } finally { btn.disabled = false; }
  });

  // small handle for checking things from the console
  window.PPWorld = { cost, info: () => renderer.info.render, player, cam, ball, gy, places: PLACES, stars: STAR_SPOTS, bouncers, platforms, go(x, z, y) { player.x = x; player.z = z; player.y = y == null ? gy(x, z) : y; player.vy = 0; }, interact, jump, dance, launch, night: setNight, step(n = 1, dt = 1 / 30) { for (let i = 0; i < n; i++) { time += dt; if (!ride) updatePlayer(dt); updateBall(dt); updateWorld(dt); updateCamera(dt); updatePrompt(); } draw(); } };
})();
