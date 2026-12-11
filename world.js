/* Pastel Pad — World tab. A small pastel island you walk around as your Doodle.
   Five places to visit (Doopie Garden, Space Port, Viral Cinema, Arcade, Art Studio),
   other Doodles wandering about, and 12 stars to find.
   The 3D library only loads when someone steps in.
   Uses globals from the main script: state, show, getMeta, thumbUrl, cutout, $, load, store, toast, FONT,
   rankOf, tierOf, GATEWAYS, MAX_ID. */
(() => {
  const host = $("world"); if (!host) return;
  const THREE_URL = "https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.min.js";
  const STAR_KEY = "pastelpad.worldStars", PLACE_KEY = "pastelpad.worldPlaces";
  const ISLAND = 57;

  const PLACES = [
    { k: "garden", name: "Doopie Garden", icon: "🐾", x: 0, z: -38, color: "#ffd9ec", verb: "Visit the Doopie Garden" },
    { k: "pad", name: "Space Port", icon: "🚀", x: 37, z: -9, color: "#d9d4ff", verb: "Visit the Space Port" },
    { k: "cinema", name: "Viral Cinema", icon: "🎬", x: -37, z: -9, color: "#ffe9a8", verb: "Visit the Viral Cinema" },
    { k: "arcade", name: "Arcade", icon: "🕹️", x: -24, z: 31, color: "#c9ecff", verb: "Visit the Arcade" },
    { k: "studio", name: "Art Studio", icon: "🎨", x: 24, z: 31, color: "#ffd6c2", verb: "Visit the Art Studio" },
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

  // Where the 12 stars hide: [x, z, height]. The high ones need a jump.
  const STAR_SPOTS = [
    [0, 3.6, 3.3], [0, -30, 1.4], [44, -14, 1.4], [-30, -17, 1.4], [-17, 27, 1.4], [31, 26, 1.4],
    [18, -1, 3.3], [-46, 20, 1.4], [47, 17, 1.4], [-21, -43, 1.4], [3, 50, 1.4], [24, -44, 3.3],
  ];

  /* ---------- page furniture ---------- */
  host.innerHTML = `
    <div class="title-row"><h2>Pastel World</h2><span class="hint">Walk around as your Doodle · visit 5 places · find 12 stars</span></div>
    <div class="world-stage" id="worldStage" tabindex="0" aria-label="Pastel World, a 3D island">
      <canvas id="worldCanvas"></canvas>
      <div class="world-top">
        <button type="button" class="world-pill" id="worldStars" title="Stars found">⭐ 0 / 12</button>
        <span class="world-pill" id="worldPlaces" title="Places visited">📍 0 / 5</span>
        <span class="world-gap"></span>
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
          <p>A little island for the whole Doodles family. Walk in as your Doodle, meet the Doopies, launch a rocket, catch a film and hunt for stars.</p>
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
    <p class="hint world-help" id="worldHelp">Walk: W A S D or the arrow keys · Look around: drag · Jump: Space · Visit a place: E</p>`;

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
  const cam = { yaw: 0, pitch: 0.34, dist: 12 };
  const colliders = [];
  const player = { x: 0, z: 10, y: 0, vy: 0, face: Math.PI, moving: false, ch: null };
  const npcs = [], doopies = [], stars = [], clouds = [], puffs = [], blockers = [];
  let found = load(STAR_KEY, []), visited = load(PLACE_KEY, []);
  let target = null, openFor = null;
  const rocket = { g: null, flame: null, mode: "idle", t: 0 };
  const film = { video: null, tex: null, screen: null, i: 0, on: false, sound: false };
  let easel = null;

  /* ---------- small helpers ---------- */
  function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const INK = "#2b2540";
  const mats = {};
  let ramp = null, inkMat = null;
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
    const flatShape = NO_LINE.test(geo.type);
    m.castShadow = !flatShape && !o.noShadow; m.receiveShadow = !!o.receive;
    if (!flatShape && o.line !== false) {
      if (!geo.boundingBox) geo.computeBoundingBox();
      const s = geo.boundingBox.getSize(new T.Vector3()), t = (o.t || 0.07) * 2;
      const line = new T.Mesh(geo, inkMat || (inkMat = new T.MeshBasicMaterial({ color: INK, side: T.BackSide })));
      line.scale.set(1 + t / Math.max(s.x, 0.2), 1 + t / Math.max(s.y, 0.2), 1 + t / Math.max(s.z, 0.2));
      m.add(line);
    }
    return m;
  }
  const faceted = (geo) => { const g = geo.index ? geo.toNonIndexed() : geo; g.computeVertexNormals(); return g; };
  const sfx = (k) => { try { window.PPFun && window.PPFun.sfx[k](); } catch {} };
  const tex = (src) => { const t = src instanceof HTMLCanvasElement ? new T.CanvasTexture(src) : new T.Texture(src); t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true; return t; };
  function paint(w, h, draw) { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); return c; }
  const rr = (x, a, b, w, h, r) => { x.beginPath(); if (x.roundRect) x.roundRect(a, b, w, h, r); else x.rect(a, b, w, h); };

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
    mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: tex(c) }), 0, 0, 0, g);
    return g;
  }
  // little coloured bits that fly, fade and disappear (smoke, dust, star sparkles)
  function puff(x, y, z, o = {}) {
    const m = new T.Mesh(puffGeo || (puffGeo = new T.SphereGeometry(1, 8, 6)), new T.MeshBasicMaterial({ color: o.color || "#ffffff", transparent: true, opacity: o.alpha || 0.8 }));
    m.position.set(x, y, z); m.scale.setScalar(o.size || 0.9); scene.add(m);
    puffs.push({ m, t: 0, vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0, life: o.life || 1.4, grow: o.grow == null ? 2.2 : o.grow, size: o.size || 0.9, alpha: o.alpha || 0.8 });
  }
  let puffGeo = null;

  /* ---------- characters: a cut-out picture on a little body with arms, legs and shoes ---------- */
  function makeChar(size = 1, pet = false) {
    const g = new T.Group(); scene.add(g);
    const shadow = new T.Mesh(new T.CircleGeometry(0.95, 20), new T.MeshBasicMaterial({ color: INK, transparent: true, opacity: 0.16, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.06; g.add(shadow);
    const bob = new T.Group(); g.add(bob);
    const rig = new T.Group(); bob.add(rig);
    const bodyMat = new T.MeshToonMaterial({ color: "#ffb7d5", gradientMap: (mat("#fff"), ramp) });
    const skinMat = new T.MeshToonMaterial({ color: "#ffe1c4", gradientMap: ramp });
    const body = mesh(new T.SphereGeometry(0.64, 20, 16), bodyMat, 0, pet ? 0.72 : 1.02, 0, rig, { t: 0.06 }); body.scale.set(1.28, pet ? 0.9 : 1.02, 0.82);
    const arms = [], legs = [];
    [-1, 1].forEach((s) => {
      const leg = new T.Group(); leg.position.set(s * 0.33, pet ? 0.3 : 0.56, 0); rig.add(leg);
      if (!pet) mesh(new T.CylinderGeometry(0.15, 0.15, 0.42, 10), INK, 0, -0.2, 0, leg, { line: false });
      const shoe = mesh(new T.SphereGeometry(0.25, 14, 10), pet ? INK : "#ffffff", 0, pet ? -0.14 : -0.42, 0.1, leg, { t: 0.05, line: !pet }); shoe.scale.set(1, 0.62, 1.5);
      legs.push(leg);
      if (pet) return;
      const arm = new T.Group(); arm.position.set(s * 0.82, 1.28, 0); arm.rotation.z = s * 0.25; rig.add(arm);
      mesh(new T.CapsuleGeometry(0.15, 0.42, 4, 10), bodyMat, 0, -0.3, 0, arm, { t: 0.05 });
      mesh(new T.SphereGeometry(0.19, 12, 10), skinMat, 0, -0.68, 0, arm, { t: 0.05 });
      arms.push(arm);
    });
    const cardMat = new T.MeshBasicMaterial({ transparent: true, alphaTest: 0.4, side: T.DoubleSide });
    const card = new T.Mesh(new T.PlaneGeometry(2.6, 2.6), cardMat); card.position.y = pet ? 1.95 : 2.42; card.visible = false; card.castShadow = true; bob.add(card);
    g.scale.setScalar(size);
    return { g, bob, rig, body, bodyMat, skinMat, arms, legs, card, cardMat, shadow, flip: 1, step: 0, dust: 0 };
  }
  // Put a picture on a character. Cut-out canvases also give the body its colours (clothes from the shoulders, hands from the face).
  function dress(ch, source, isCut) {
    if (ch.cardMat.map) ch.cardMat.map.dispose();
    ch.cardMat.map = tex(source); ch.cardMat.needsUpdate = true; ch.card.visible = true;
    if (!isCut) return;
    try {
      const x = source.getContext("2d"), N = source.width;
      const pick = (spots, m) => { for (const [fx, fy] of spots) { const p = x.getImageData(Math.round(N * fx), Math.round(N * fy), 1, 1).data; if (p[3] > 200 && p[0] + p[1] + p[2] > 150) { m.color.setRGB(p[0] / 255, p[1] / 255, p[2] / 255, T.SRGBColorSpace); return; } } };
      pick([[0.38, 0.985], [0.62, 0.985], [0.32, 0.985], [0.68, 0.985], [0.5, 0.985]], ch.bodyMat);
      pick([[0.5, 0.62], [0.45, 0.6], [0.55, 0.6], [0.5, 0.5]], ch.skinMat);
    } catch {}
  }
  function animateChar(ch, dt, moving, speed, yaw) {
    ch.step += dt * (moving ? speed * 1.5 : 0);
    const sw = moving ? Math.sin(ch.step) : 0;
    ch.bob.position.y = moving ? Math.abs(sw) * 0.2 : Math.sin(time * 2 + ch.g.id) * 0.03;
    ch.legs[0].rotation.x = sw * 0.9; ch.legs[1].rotation.x = -sw * 0.9;
    if (ch.arms.length) { ch.arms[0].rotation.x = -sw * 0.9; ch.arms[1].rotation.x = sw * 0.9; }
    ch.card.rotation.y = cam.yaw;                         // the picture always faces the camera
    ch.card.rotation.z = moving ? sw * 0.05 : Math.sin(time * 1.6 + ch.g.id) * 0.015;
    ch.card.scale.x += (ch.flip - ch.card.scale.x) * Math.min(1, dt * 14);
    let d = yaw - ch.rig.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); ch.rig.rotation.y += d * Math.min(1, dt * 12);
    if (moving) { ch.dust -= dt; if (ch.dust <= 0) { ch.dust = 0.22; const p = ch.g.position; puff(p.x, 0.15, p.z, { size: 0.18, alpha: 0.55, life: 0.6, grow: 1.6, vy: 0.5 }); } }
  }
  function dressPlayer() {
    if (!built || !state.img) return;
    if (state.cut) dress(player.ch, state.cut, true); else dress(player.ch, state.img, false);
    if (easel) { if (easel.map) easel.map.dispose(); easel.map = tex(state.img); easel.needsUpdate = true; }
    $("worldWho").textContent = `Doodle #${state.id} · change`;
  }

  /* =========================================================
     BUILDING THE ISLAND
     ========================================================= */
  let sun, water, foam, motes, drops = [], floaters = [], blinkers = [];
  function build() {
    scene = new T.Scene();
    scene.background = tex(paint(4, 256, (x) => { const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, "#8ecbff"); g.addColorStop(0.5, "#cfe8ff"); g.addColorStop(0.8, "#ffe4f1"); g.addColorStop(1, "#fff1d6"); x.fillStyle = g; x.fillRect(0, 0, 4, 256); }));
    scene.fog = new T.Fog("#ffe9f3", 80, 300);
    camera = new T.PerspectiveCamera(58, 1, 0.3, 700);
    scene.add(new T.HemisphereLight("#ffffff", "#ffc9e2", 1.55));
    sun = new T.DirectionalLight("#fff3d6", 2.1); sun.castShadow = true;
    sun.shadow.mapSize.set(touchy ? 1024 : 2048, touchy ? 1024 : 2048);
    Object.assign(sun.shadow.camera, { left: -42, right: 42, top: 42, bottom: -42, near: 1, far: 170 }); sun.shadow.camera.updateProjectionMatrix(); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05;
    scene.add(sun, sun.target);
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;

    const R = rng(9369), Y = new T.Vector3(0, 1, 0);
    const flat = (geo, material, x, z, y) => { const m = mesh(geo, material, x, y, z, scene, { receive: true }); m.rotation.x = -Math.PI / 2; return m; };
    const ring = (r, x, z, y, w = 0.07) => flat(new T.RingGeometry(r - w, r + w, 72), glow(INK), x, z, y);

    // the sun, with a soft halo
    const halo = new T.Sprite(new T.SpriteMaterial({ map: tex(paint(256, 256, (x) => { const g = x.createRadialGradient(128, 128, 20, 128, 128, 128); g.addColorStop(0, "rgba(255,250,210,1)"); g.addColorStop(0.28, "rgba(255,238,160,.95)"); g.addColorStop(0.32, "rgba(255,238,160,.35)"); g.addColorStop(1, "rgba(255,238,160,0)"); x.fillStyle = g; x.fillRect(0, 0, 256, 256); })), transparent: true, depthWrite: false, fog: false }));
    halo.scale.set(110, 110, 1); halo.position.set(150, 130, -260); scene.add(halo);

    // sea with drifting wave lines, sand, and a foamy shoreline
    const waveTex = tex(paint(256, 256, (x) => {
      x.fillStyle = "#86d0ff"; x.fillRect(0, 0, 256, 256); x.strokeStyle = "rgba(255,255,255,.75)"; x.lineWidth = 5; x.lineCap = "round";
      [[20, 40], [150, 90], [60, 150], [180, 210], [10, 230]].forEach(([a, b]) => { x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo(a + 16, b - 12, a + 32, b); x.quadraticCurveTo(a + 48, b + 12, a + 64, b); x.stroke(); });
    }));
    waveTex.wrapS = waveTex.wrapT = T.RepeatWrapping; waveTex.repeat.set(46, 46);
    water = flat(new T.CircleGeometry(520, 48), new T.MeshBasicMaterial({ map: waveTex }), 0, 0, -1.6); water.receiveShadow = false;
    foam = flat(new T.RingGeometry(69.5, 72.5, 72), new T.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.8 }), 0, 0, -1.55); foam.receiveShadow = false;
    mesh(new T.CylinderGeometry(65, 70, 1.4, 64), "#ffe9bd", 0, -1.25, 0, scene, { receive: true, noShadow: true, t: 0.12 });
    mesh(new T.CylinderGeometry(60, 61.5, 2, 64), "#8fdba6", 0, -1.02, 0, scene, { noShadow: true, t: 0.12 });
    // grass, with painted tufts and speckles so the ground isn't one flat colour
    const grassTex = tex(paint(512, 512, (x) => {
      x.fillStyle = "#b4eec3"; x.fillRect(0, 0, 512, 512); const g = rng(7);
      for (let i = 0; i < 26; i++) { x.fillStyle = i % 2 ? "rgba(255,255,255,.16)" : "rgba(120,210,150,.2)"; x.beginPath(); x.ellipse(g() * 512, g() * 512, 30 + g() * 50, 18 + g() * 30, g() * 3, 0, 7); x.fill(); }
      x.strokeStyle = "rgba(60,150,100,.5)"; x.lineWidth = 3.5; x.lineCap = "round";
      for (let i = 0; i < 46; i++) { const a = g() * 512, b = g() * 512; x.beginPath(); x.moveTo(a - 7, b); x.lineTo(a - 9, b - 10); x.moveTo(a, b); x.lineTo(a, b - 14); x.moveTo(a + 7, b); x.lineTo(a + 9, b - 10); x.stroke(); }
    }));
    grassTex.wrapS = grassTex.wrapT = T.RepeatWrapping; grassTex.repeat.set(9, 9);
    flat(new T.CircleGeometry(60, 72), new T.MeshToonMaterial({ map: grassTex, gradientMap: (mat("#fff"), ramp) }), 0, 0, 0.0);

    // a soft patch of colour (with an inked edge) under each place, and stepping stones back to the plaza
    flat(new T.CircleGeometry(11.5, 56), mat("#ffe3f1"), 0, 0, 0.04); ring(11.5, 0, 0, 0.05);
    flat(new T.RingGeometry(6.2, 7, 56), mat("#fff6dc"), 0, 0, 0.06);
    PLACES.forEach((p) => {
      flat(new T.CircleGeometry(13.5, 56), mat(p.color), p.x, p.z, 0.04); ring(13.5, p.x, p.z, 0.05);
      const len = Math.hypot(p.x, p.z), n = Math.floor((len - 25) / 2.5);
      for (let i = 0; i <= n; i++) {
        const t = (12.6 + i * 2.5) / len, side = (i % 2 ? 0.55 : -0.55), nx = -p.z / len, nz = p.x / len;
        const s = mesh(new T.CylinderGeometry(1.05, 1.15, 0.16, 14), i % 2 ? "#fff6dc" : "#ffeccb", p.x * t + nx * side, 0.06, p.z * t + nz * side, scene, { receive: true, t: 0.05, noShadow: true }); s.scale.z = 0.8; s.rotation.y = R() * 3;
      }
      // lamp posts beside the path
      [0.36, 0.58].forEach((t, i) => {
        const s = i ? 3.8 : -3.8, x = p.x * t + (-p.z / len) * s, z = p.z * t + (p.x / len) * s;
        mesh(new T.CylinderGeometry(0.11, 0.16, 3.6, 8), INK, x, 1.8, z, scene, { line: false });
        mesh(new T.SphereGeometry(0.42, 14, 10), glow("#fff3b0"), x, 3.85, z, scene, { t: 0.06, noShadow: true });
        mesh(new T.ConeGeometry(0.5, 0.35, 10), "#ff9ec7", x, 4.36, z, scene, { t: 0.05 });
        colliders.push({ x, z, r: 0.25 });
      });
    });

    // rolling hills around the rim
    const hillColors = ["#9fe3b3", "#c4f0bd", "#ffd0e4", "#d5ceff", "#bce6ff"];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + 0.2, r = 50 + R() * 5, s = 5 + R() * 5;
      const x = Math.sin(a) * r, z = Math.cos(a) * r;
      if (PLACES.some((p) => Math.hypot(p.x - x, p.z - z) < 15 + s)) continue;
      const h = mesh(new T.SphereGeometry(s, 28, 18), hillColors[i % 5], x, -s * 0.25, z, scene, { t: 0.1 }); h.scale.y = 0.75;
      colliders.push({ x, z, r: s * 0.82, soft: true }); blockers.push({ x, y: 0, z, r: s, parts: [h] });
    }

    // rainbow behind the plaza, resting on two clouds; the garden path runs under it
    ["#ff7b9c", "#ffb35c", "#ffe566", "#7fe0a0", "#7cc4ff", "#b592ff"].forEach((c, i) => mesh(new T.TorusGeometry(14.4 - i * 0.8, 0.42, 10, 64, Math.PI), new T.MeshBasicMaterial({ color: c }), 0, -0.3, -12.5));
    [14.86, 9.94].forEach((r) => mesh(new T.TorusGeometry(r, 0.06, 6, 64, Math.PI), glow(INK), 0, -0.3, -12.5));
    [-12.2, 12.2].forEach((x) => {
      [[0, 0.7, 0, 3.2], [2.3, 0.3, 0.6, 2.2], [-2.3, 0.3, 0.5, 2.3], [0.6, 0.4, 2, 2]].forEach(([a, b, c, r]) => { const p = mesh(new T.SphereGeometry(r, 16, 12), "#ffffff", x + a, b, -12.5 + c, scene, { t: 0.1 }); p.scale.y = 0.62; });
      colliders.push({ x, z: -12.5, r: 3.6, soft: true });
    });

    // lollipop trees (some striped), bushes, rocks and flowers
    const treeColors = ["#ff9ec7", "#ffc978", "#9ad8ff", "#c3a6ff", "#8fe3b0", "#ffe26e"];
    const swirl = (c) => new T.MeshToonMaterial({ gradientMap: ramp, map: tex(paint(128, 128, (x) => { x.fillStyle = c; x.fillRect(0, 0, 128, 128); x.fillStyle = "rgba(255,255,255,.75)"; for (let i = -1; i < 5; i++) { x.beginPath(); x.moveTo(i * 32, 0); x.lineTo(i * 32 + 14, 0); x.lineTo(i * 32 + 46, 128); x.lineTo(i * 32 + 32, 128); x.fill(); } })) });
    const swirls = treeColors.map(swirl);
    const clear = (x, z, pad) => Math.hypot(x, z) > 13 + pad && Math.hypot(x, z) < 50
      && PLACES.every((p) => Math.hypot(p.x - x, p.z - z) > 15 + pad && distToPath(p, x, z) > 3.8 + pad);
    const free = (x, z, pad) => clear(x, z, pad) && !colliders.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + 1.6);
    for (let i = 0, made = 0; i < 500 && made < 40; i++) {
      const x = (R() - 0.5) * 100, z = (R() - 0.5) * 100; if (!free(x, z, 0.5)) continue;
      const h = 2.8 + R() * 2.4, r = 1.3 + R() * 0.9, kind = made % 3;
      const trunk = mesh(new T.CylinderGeometry(0.2, 0.3, h, 10), "#fff3e2", x, h / 2, z, scene, { t: 0.05 });
      const top = kind === 0 ? mesh(new T.SphereGeometry(r, 20, 14), swirls[made % 6], x, h + r * 0.7, z)
        : kind === 1 ? mesh(new T.IcosahedronGeometry(r, 0), treeColors[made % 6], x, h + r * 0.7, z)
        : mesh(new T.SphereGeometry(r, 18, 12), treeColors[made % 6], x, h + r * 0.55, z);
      const parts = [trunk, top];
      if (kind === 2) { top.scale.y = 0.8; const t2 = mesh(new T.SphereGeometry(r * 0.68, 16, 12), treeColors[(made + 2) % 6], x + r * 0.35, h + r * 1.5, z); parts.push(t2); }
      if (kind === 0) top.rotation.set(R(), R() * 3, 0.3);
      blockers.push({ x, y: h + r * 0.7, z, r: r + 0.4, parts }); colliders.push({ x, z, r: 0.7 }); made++;
    }
    const greens = ["#7fd69a", "#9be5a8", "#6fcf97"];
    for (let i = 0, made = 0; i < 500 && made < 26; i++) {
      const a = R() * Math.PI * 2, r = 13 + R() * 40, x = Math.sin(a) * r, z = Math.cos(a) * r; if (!free(x, z, 0)) continue;
      const g = new T.Group(); g.position.set(x, 0, z); scene.add(g);
      [[0, 0.55, 0, 0.85], [0.8, 0.42, 0.2, 0.62], [-0.7, 0.4, 0.3, 0.58]].forEach(([bx, by, bz, br], j) => mesh(new T.SphereGeometry(br, 14, 10), greens[(made + j) % 3], bx, by, bz, g, { t: 0.05 }));
      for (let j = 0; j < 4; j++) mesh(new T.SphereGeometry(0.13, 8, 6), glow(j % 2 ? "#ff7fb0" : "#fff07a"), Math.sin(j * 1.7) * 0.6, 0.85 + (j % 2) * 0.25, 0.55 + Math.cos(j * 2.1) * 0.25, g, { line: false, noShadow: true });
      colliders.push({ x, z, r: 0.9 }); made++;
    }
    for (let i = 0, made = 0; i < 300 && made < 14; i++) {
      const a = R() * Math.PI * 2, r = 16 + R() * 38, x = Math.sin(a) * r, z = Math.cos(a) * r; if (!free(x, z, 0)) continue;
      const s = 0.5 + R() * 0.6, k = mesh(new T.DodecahedronGeometry(s, 0), made % 2 ? "#d9d4ee" : "#ece8fa", x, s * 0.45, z, scene, { t: 0.05 }); k.rotation.set(R(), R() * 3, R()); k.scale.y = 0.7;
      colliders.push({ x, z, r: s * 0.9 }); made++;
    }
    // flowers: a stem, five petals and a middle, repeated cheaply
    const N = 170, dummy = new T.Object3D(), col = new T.Color();
    const stems = new T.InstancedMesh(new T.CylinderGeometry(0.035, 0.035, 0.5, 5), mat("#5fbf86"), N);
    const petals = new T.InstancedMesh(new T.SphereGeometry(0.13, 8, 6), new T.MeshToonMaterial({ color: "#ffffff", gradientMap: ramp }), N * 5);
    const hearts = new T.InstancedMesh(new T.SphereGeometry(0.1, 8, 6), glow("#ffe26e"), N);
    for (let i = 0, n = 0; n < N && i < 4000; i++) {
      const a = R() * Math.PI * 2, r = 12 + R() * 45, x = Math.sin(a) * r, z = Math.cos(a) * r;
      if (!clear(x, z, -1.5)) continue;
      const s = 0.8 + R() * 0.7, top = 0.5 * s;
      dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(s); dummy.position.set(x, 0.25 * s, z); dummy.updateMatrix(); stems.setMatrixAt(n, dummy.matrix);
      dummy.position.set(x, top + 0.02, z); dummy.updateMatrix(); hearts.setMatrixAt(n, dummy.matrix);
      col.set(["#ff8fc0", "#ffffff", "#b79cff", "#7fd0ff", "#ffb35c"][n % 5]);
      for (let k = 0; k < 5; k++) { const pa = (k / 5) * Math.PI * 2; dummy.position.set(x + Math.sin(pa) * 0.16 * s, top, z + Math.cos(pa) * 0.16 * s); dummy.scale.set(s, s * 0.45, s); dummy.updateMatrix(); petals.setMatrixAt(n * 5 + k, dummy.matrix); petals.setColorAt(n * 5 + k, col); }
      n++;
    }
    scene.add(stems, petals, hearts);

    // sky: puffy clouds, hot-air balloons, and little islands floating far away
    for (let i = 0; i < 16; i++) {
      const g = new T.Group(); g.position.set((R() - 0.5) * 300, 26 + R() * 18, (R() - 0.5) * 300); g.scale.setScalar(0.8 + R() * 0.8);
      [[0, 0, 4.2], [4.4, -0.4, 3.2], [-4.6, -0.5, 3.4], [1.8, 1.9, 3], [-2, 1.4, 2.6]].forEach(([x, y, r]) => { const p = mesh(new T.SphereGeometry(r, 14, 10), "#ffffff", x, y, 0, g, { t: 0.14, noShadow: true }); p.scale.set(1, 0.72, 0.8); });
      scene.add(g); clouds.push({ g, v: 0.5 + R() * 0.9 });
    }
    [["#ff8fb8", "#fff6dc"], ["#8fc7ff", "#ffe26e"], ["#b79cff", "#b9efc6"]].forEach(([a, b], i) => {
      const g = new T.Group(); scene.add(g);
      const stripes = new T.MeshToonMaterial({ gradientMap: ramp, map: tex(paint(256, 64, (x) => { for (let k = 0; k < 8; k++) { x.fillStyle = k % 2 ? a : b; x.fillRect(k * 32, 0, 32, 64); } })) });
      const bal = mesh(new T.SphereGeometry(3.4, 24, 18), stripes, 0, 0, 0, g, { t: 0.12, noShadow: true }); bal.scale.y = 1.15;
      mesh(new T.CylinderGeometry(1.3, 0.8, 1.4, 12), a, 0, -4.1, 0, g, { noShadow: true });
      mesh(new T.BoxGeometry(1.4, 1.1, 1.4), "#e0b684", 0, -6.3, 0, g, { noShadow: true });
      [-0.6, 0.6].forEach((x) => mesh(new T.CylinderGeometry(0.04, 0.04, 1.6, 4), INK, x, -5.2, 0, g, { line: false, noShadow: true }));
      floaters.push({ g, a: i * 2.1, r: 74 + i * 9, y: 24 + i * 5, v: 0.035 + i * 0.01 });
    });
    for (let i = 0; i < 4; i++) {
      const a = 0.6 + i * 1.6, r = 105 + (i % 2) * 22, g = new T.Group(); g.position.set(Math.sin(a) * r, 8 + i * 4, Math.cos(a) * r); scene.add(g);
      const rock = mesh(faceted(new T.ConeGeometry(8, 9, 7)), "#e7c9a8", 0, -4.6, 0, g, { t: 0.16, noShadow: true }); rock.rotation.x = Math.PI;
      mesh(new T.CylinderGeometry(8.4, 8, 1.2, 14), "#9fe3b3", 0, 0.4, 0, g, { t: 0.16, noShadow: true });
      mesh(new T.CylinderGeometry(0.4, 0.5, 4, 8), "#fff3e2", 1, 3, 0, g, { noShadow: true }); mesh(new T.SphereGeometry(2.3, 14, 10), treeColors[i], 1, 6.4, 0, g, { t: 0.12, noShadow: true });
      floaters.push({ g, bob: 8 + i * 4, ph: i });
    }
    // glittery specks drifting in the air
    const mp = new Float32Array(180 * 3); for (let i = 0; i < 180; i++) { mp[i * 3] = (R() - 0.5) * 120; mp[i * 3 + 1] = 0.5 + R() * 13; mp[i * 3 + 2] = (R() - 0.5) * 120; }
    const mg = new T.BufferGeometry(); mg.setAttribute("position", new T.BufferAttribute(mp, 3));
    motes = new T.Points(mg, new T.PointsMaterial({ color: "#ffffff", size: 0.22, transparent: true, opacity: 0.85, depthWrite: false })); scene.add(motes);

    // fountain: two tiers, a pink ball on top, and water arcing out
    mesh(new T.CylinderGeometry(3.1, 3.4, 0.9, 32), "#fff6dc", 0, 0.45, 0);
    flat(new T.CircleGeometry(2.75, 32), glow("#8fd6ff"), 0, 0, 0.92);
    mesh(new T.CylinderGeometry(0.45, 0.6, 1.5, 14), "#fff6dc", 0, 1.6, 0);
    mesh(new T.CylinderGeometry(1.5, 1.1, 0.4, 24), "#ffd9ec", 0, 2.5, 0);
    flat(new T.CircleGeometry(1.3, 24), glow("#8fd6ff"), 0, 0, 2.72);
    mesh(new T.CylinderGeometry(0.2, 0.3, 0.9, 10), "#fff6dc", 0, 3.1, 0);
    mesh(new T.SphereGeometry(0.6, 18, 14), "#ff9ec7", 0, 3.9, 0);
    for (let i = 0; i < 18; i++) drops.push({ m: mesh(new T.SphereGeometry(0.13, 8, 6), glow("#d6f1ff"), 0, 3, 0, scene, { line: false, noShadow: true }), a: (i % 6) * Math.PI / 3, ph: i / 18 });
    colliders.push({ x: 0, z: 0, r: 3.5, soft: true });
    // benches around the plaza
    [0.8, 2.35, 3.95, 5.5].forEach((a, i) => {
      const g = new T.Group(); g.position.set(Math.sin(a) * 9.3, 0, Math.cos(a) * 9.3); g.rotation.y = a + Math.PI; scene.add(g);
      mesh(new T.BoxGeometry(2.6, 0.22, 0.9), ["#ff9ec7", "#9ad8ff", "#c3a6ff", "#ffe26e"][i], 0, 0.75, 0, g); mesh(new T.BoxGeometry(2.6, 0.9, 0.2), ["#ff9ec7", "#9ad8ff", "#c3a6ff", "#ffe26e"][i], 0, 1.35, -0.42, g);
      [-1, 1].forEach((s) => mesh(new T.BoxGeometry(0.2, 0.7, 0.7), "#fff6dc", s, 0.35, 0, g, { t: 0.04 }));
      colliders.push({ x: g.position.x, z: g.position.z, r: 1.1 });
    });

    PLACES.forEach((p) => {
      const s = label(`${p.icon} ${p.name}`, true); s.position.set(p.x, 15.5, p.z); scene.add(s); p.sign = s;
      const g = new T.Group(); g.position.set(p.x, 0, p.z); g.rotation.y = Math.atan2(-p.x, -p.z); scene.add(g); p.g = g;   // +z of the group points at the plaza
      ({ garden: buildGarden, pad: buildPad, cinema: buildCinema, arcade: buildArcade, studio: buildStudio })[p.k](p, g, R);
    });

    // stars (never inside a hill or a building), each with a soft ring of light under it
    STAR_SPOTS.forEach((spot) => {
      for (let n = 0; n < 30 && colliders.some((c) => Math.hypot(c.x - spot[0], c.z - spot[1]) < c.r + 1.3); n++) { const d = Math.hypot(spot[0], spot[1]); spot[0] -= spot[0] / d; spot[1] -= spot[1] / d; }
    });
    const shape = new T.Shape();
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.36 : 0.8; shape[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r); }
    const starGeo = new T.ExtrudeGeometry(shape, { depth: 0.2, bevelEnabled: true, bevelSize: 0.07, bevelThickness: 0.07, bevelSegments: 2 }); starGeo.center();
    const inkShape = new T.Shape();
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.5 : 1; inkShape[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r); }
    const inkGeo = new T.ExtrudeGeometry(inkShape, { depth: 0.12, bevelEnabled: false }); inkGeo.center();
    STAR_SPOTS.forEach(([x, z, y], i) => {
      const m = mesh(starGeo, glow("#ffd84a"), x, y, z); m.add(new T.Mesh(inkGeo, glow(INK)));
      const halo2 = flat(new T.RingGeometry(0.7, 0.95, 24), new T.MeshBasicMaterial({ color: "#ffd84a", transparent: true, opacity: 0.7 }), x, z, 0.09);
      m.visible = halo2.visible = !found.includes(i); stars.push({ m, halo: halo2, i, x, z, y });
    });

    // you, and a few other Doodles out for a walk
    player.ch = makeChar(1);
    for (let i = 0; i < 7; i++) addNpc(R);
    setTimeout(addDoopies, 1200);
    built = true;
    dressPlayer(); hud();
  }
  function distToPath(p, x, z) {
    const len2 = p.x * p.x + p.z * p.z, t = Math.max(0, Math.min(1, (x * p.x + z * p.z) / len2));
    return Math.hypot(x - p.x * t, z - p.z * t);
  }
  // colliders are given in a place's own coordinates and turned into world ones
  function solid(g, x, z, r) { const v = new T.Vector3(x, 0, z).applyAxisAngle(new T.Vector3(0, 1, 0), g.rotation.y); colliders.push({ x: g.position.x + v.x, z: g.position.z + v.z, r }); }
  const lie = (m) => { m.rotation.x = -Math.PI / 2; m.receiveShadow = true; return m; };

  function buildGarden(p, g, R) {
    for (let i = 0; i < 22; i++) {                       // picket fence with a gap facing the plaza
      const a = (i / 22) * Math.PI * 2; if (a < 0.5 || a > Math.PI * 2 - 0.5) continue;
      const x = Math.sin(a) * 11.4, z = Math.cos(a) * 11.4;
      const post = mesh(new T.BoxGeometry(0.5, 1.5, 0.22), "#ffffff", x, 0.75, z, g, { t: 0.05 }); post.rotation.y = a;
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
      mesh(new T.BoxGeometry(2.4, 1.7, 2.2), c, 0, 0.85, 0, h); const roof = mesh(faceted(new T.ConeGeometry(2.2, 1.3, 4)), "#ff7fb0", 0, 2.35, 0, h); roof.rotation.y = Math.PI / 4;
      mesh(new T.CircleGeometry(0.62, 16), glow(INK), 0, 0.7, 1.11, h);
      solid(g, x, z, 1.5);
    });
    mesh(new T.CylinderGeometry(0.55, 0.4, 0.3, 14), "#ff7fb0", 3.4, 0.15, 3.6, g, { t: 0.04 }); mesh(new T.SphereGeometry(0.42, 14, 10), "#ffe26e", 1.2, 0.42, 5.4, g, { t: 0.04 });
    // tufts of tall grass
    for (let i = 0; i < 12; i++) { const a = R() * 6.28, r = 3 + R() * 7; mesh(new T.ConeGeometry(0.22, 0.9, 5), "#6fcf97", Math.sin(a) * r, 0.45, Math.cos(a) * r, g, { line: false }); }
  }
  function buildPad(p, g) {
    mesh(new T.CylinderGeometry(6.6, 7, 0.3, 40), "#efeaff", 0, 0.15, 0, g, { receive: true });
    lie(mesh(new T.RingGeometry(4.9, 5.3, 48), glow("#ff7fb0"), 0, 0.31, 0, g));
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283, b = mesh(new T.SphereGeometry(0.2, 8, 6), new T.MeshBasicMaterial({ color: "#ffe26e" }), Math.sin(a) * 6, 0.36, Math.cos(a) * 6, g, { line: false, noShadow: true }); blinkers.push({ m: b, ph: i }); }
    const r = new T.Group(); g.add(r); rocket.g = r;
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
    mesh(new T.BoxGeometry(2.8, 2.2, 2.4), "#fff6dc", 5.6, 1.1, -5.4, g); mesh(new T.BoxGeometry(3.2, 0.3, 2.8), "#7cc4ff", 5.6, 2.35, -5.4, g);
    mesh(new T.PlaneGeometry(1.5, 0.8), glow("#9be3ff"), 5.6, 1.3, -4.18, g);
    mesh(new T.CylinderGeometry(0.08, 0.08, 1.2, 6), INK, 5.6, 3.1, -5.4, g, { line: false });
    const dish = mesh(new T.SphereGeometry(0.95, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2.4), "#ffffff", 5.6, 3.9, -5.4, g); dish.rotation.x = Math.PI + 0.7; dish.material.side = T.DoubleSide;
    solid(g, 5.6, -5.4, 2.1);
    [[-6.2, 4.6, "#ffc978", 0.3], [-7.4, 3.2, "#9ad8ff", 0.9], [-6.4, 3.6, "#ff9ec7", 0.1, 1.2]].forEach(([x, z, c, ry, y]) => { mesh(new T.BoxGeometry(1.1, 1.1, 1.1), c, x, (y || 0) + 0.55, z, g, { t: 0.05 }).rotation.y = ry; });
    solid(g, -6.7, 3.9, 1.4);
    // a ringed planet hanging over the port
    const pl = new T.Group(); pl.position.set(0, 19.5, -2); g.add(pl); floaters.push({ g: pl, spin: 0.25 });
    mesh(new T.SphereGeometry(1.5, 20, 14), "#ffc978", 0, 0, 0, pl, { noShadow: true }); const rg = mesh(new T.TorusGeometry(2.3, 0.16, 8, 40), glow("#ff7fb0"), 0, 0, 0, pl); rg.rotation.x = 1.2;
    solid(g, 0, 0, 2.6); solid(g, -4.4, -1.5, 0.9);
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
    mesh(new T.BoxGeometry(2.2, 2.8, 2), "#9ad8ff", -10.6, 1.4, 3, g); mesh(new T.BoxGeometry(2.7, 0.35, 2.5), "#ff7fb0", -10.6, 3, 3, g);
    mesh(new T.PlaneGeometry(1.4, 1), glow("#fff6dc"), -10.6, 1.8, 4.02, g); board("TICKETS", 2, 0.55, "#fff6dc", "#ff5d8f", g, -10.6, 3.75, 3.6);
    solid(g, -10.6, 3, 1.7);
  }
  function buildArcade(p, g) {
    mesh(new T.BoxGeometry(10.4, 6.6, 7), "#b7a4ff", 0, 3.3, -1, g);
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
  }
  function buildStudio(p, g) {
    mesh(new T.BoxGeometry(7.8, 4.6, 6), "#fff6dc", 0, 2.3, -2, g);
    const roof = mesh(faceted(new T.ConeGeometry(6.6, 3.6, 4)), "#ff9ec7", 0, 6.4, -2, g); roof.rotation.y = Math.PI / 4;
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
  }

  /* ---------- other Doodles and Doopies ---------- */
  function pictureFrom(url) {
    return new Promise((resolve, reject) => { const im = new Image(); im.crossOrigin = "anonymous"; im.onload = () => resolve(im); im.onerror = reject; im.src = url; });
  }
  async function addNpc(R) {
    const id = Math.floor(Math.random() * (MAX_ID + 1));
    const a = R() * Math.PI * 2, r = 14 + R() * 30;
    const n = { id, ch: makeChar(0.92), x: Math.sin(a) * r, z: Math.cos(a) * r, tx: 0, tz: 0, wait: R() * 3, face: 0, ready: false };
    n.tx = n.x; n.tz = n.z; n.ch.g.visible = false; npcs.push(n);
    try {
      const meta = await getMeta(id);
      const im = await pictureFrom(thumbUrl(meta.image, 420)).catch(() => pictureFrom(GATEWAYS[0] + meta.image.replace("ipfs://", "")));
      const c = cutout(im);
      if (c.cut) dress(n.ch, c.cut, true); else dress(n.ch, im, false);
      const tag = label(`#${id}`); tag.position.y = 4.1; n.ch.g.add(tag);
      n.ch.g.visible = true; n.ready = true;
    } catch { /* this one stays home */ }
  }
  async function addDoopies() {
    if (!window.PPDoopies) return;
    let D; try { D = await window.PPDoopies(); } catch { return; }
    const gp = PLACES[0];
    for (let k = 0; k < 5; k++) {
      let i; do { i = Math.floor(Math.random() * D.num.length); } while (D.rank[i] === 0);
      const d = { ch: makeChar(0.62, true), x: gp.x + (Math.random() - 0.5) * 12, z: gp.z + (Math.random() - 0.5) * 12, tx: 0, tz: 0, wait: Math.random() * 2, face: 0, ready: false, home: gp };
      d.tx = d.x; d.tz = d.z; d.ch.g.visible = false; doopies.push(d);
      pictureFrom(window.PPDoopieUrl(D, i)).then((im) => {
        // a smaller copy keeps memory down; cut the background away when it comes out cleanly
        const small = document.createElement("canvas"); small.width = small.height = 512; small.getContext("2d").drawImage(im, 0, 0, 512, 512);
        const c = cutout(small); let ok = false;
        if (c.cut) { const px = c.cut.getContext("2d").getImageData(0, 0, 900, 900).data; let n = 0; for (let j = 3; j < px.length; j += 400) if (px[j] > 128) n++; const f = n / (px.length / 400); ok = f > 0.12 && f < 0.85; }
        dress(d.ch, ok ? c.cut : small, ok);
        d.ch.g.visible = true; d.ready = true;
      }).catch(() => {});
    }
  }
  function wander(list, dt, speed, range) {
    list.forEach((n) => {
      if (!n.ready) return;
      const dx = n.tx - n.x, dz = n.tz - n.z, d = Math.hypot(dx, dz);
      let moving = false;
      if (d > 0.4 && n.wait <= 0) {
        moving = true; n.x += (dx / d) * speed * dt; n.z += (dz / d) * speed * dt; n.face = Math.atan2(dx, dz);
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
      n.ch.g.position.set(n.x, 0, n.z); animateChar(n.ch, dt, moving, speed * 2.2, n.face);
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
    const d = Math.hypot(o.x, o.z); if (d > ISLAND) { o.x *= ISLAND / d; o.z *= ISLAND / d; }
  }
  function updatePlayer(dt) {
    let ix = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0) + stick.x;
    let iz = (keys.w || keys.arrowup ? 1 : 0) - (keys.s || keys.arrowdown ? 1 : 0) - stick.y;
    const m = Math.hypot(ix, iz); if (m > 1) { ix /= m; iz /= m; }
    player.moving = m > 0.12;
    if (player.moving) {
      const fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw), rx = Math.cos(cam.yaw), rz = -Math.sin(cam.yaw);
      const vx = fx * iz + rx * ix, vz = fz * iz + rz * ix, sp = keys.shift ? 13 : 9;
      player.x += vx * sp * dt; player.z += vz * sp * dt; player.face = Math.atan2(vx, vz);
      if (Math.abs(ix) > 0.25) player.ch.flip = ix > 0 ? 1 : -1;
      push(player, 0.7);
    }
    player.vy -= 26 * dt; player.y += player.vy * dt;
    if (player.y <= 0) { player.y = 0; player.vy = 0; }
    player.ch.g.position.set(player.x, player.y, player.z);
    player.ch.shadow.position.y = 0.05 - player.y; player.ch.shadow.scale.setScalar(Math.max(0.5, 1 - player.y * 0.2));
    animateChar(player.ch, dt, player.moving && player.y === 0, 9, player.face);

    stars.forEach((s) => {
      if (!s.m.visible) return;
      s.m.rotation.y = time * 2 + s.i; s.halo.scale.setScalar(1 + Math.sin(time * 3 + s.i) * 0.15); s.m.position.y = s.y + Math.sin(time * 2.4 + s.i) * 0.18;
      if (Math.hypot(s.x - player.x, s.z - player.z) < 1.7 && Math.abs(s.y - (player.y + 1.7)) < 1.9) {
        s.m.visible = s.halo.visible = false; for (let k = 0; k < 12; k++) puff(s.x, s.m.position.y, s.z, { color: k % 2 ? "#ffd84a" : "#ffffff", size: 0.16, grow: 0.4, life: 0.8, alpha: 1, vx: Math.sin(k * 0.52) * 5, vy: 2 + (k % 3) * 1.5, vz: Math.cos(k * 0.52) * 5 }); found.push(s.i); store(STAR_KEY, found); sfx("sparkle"); hud();
        if (found.length === STAR_SPOTS.length) { toast("You found every star!"); window.PPFun && window.PPFun.unlock("stars"); }
        else toast(`Star ${found.length} of ${STAR_SPOTS.length}`);
      }
    });
  }
  function jump() { if (player.y === 0) { player.vy = 10.5; sfx("pop"); } }
  function updateCamera() {
    const tx = player.x, ty = player.y * 0.5 + 2.4, tz = player.z, cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch), sy = Math.sin(cam.yaw), cy0 = Math.cos(cam.yaw);
    // the camera slides closer instead of ending up inside a building
    let want = cam.dist;
    for (let d = 2.5; d <= cam.dist; d += 0.5) {
      const px = tx + sy * cp * d, pz = tz + cy0 * cp * d;
      if (ty + sp * d < 11 && colliders.some((c) => c.r >= 1.6 && !c.soft && Math.hypot(c.x - px, c.z - pz) < c.r + 1.3)) { want = Math.max(2.5, d - 0.5); break; }
    }
    cam.now = cam.now == null ? want : cam.now + (want - cam.now) * (want < cam.now ? 0.5 : 0.08);
    const ch = cp * cam.now;
    camera.position.set(tx + sy * ch, ty + sp * cam.now, tz + cy0 * ch);
    camera.lookAt(tx, ty, tz);
    // anything that would sit between the camera and you steps out of the way
    const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z, ax = tx - cx, ay = ty - cy, az = tz - cz, al = ax * ax + ay * ay + az * az;
    for (const b of blockers) {
      const t = Math.max(0, Math.min(0.92, ((b.x - cx) * ax + (b.y - cy) * ay + (b.z - cz) * az) / al));
      const hide = Math.hypot(b.x - cx - ax * t, b.y - cy - ay * t, b.z - cz - az * t) < b.r + 1.2 || Math.hypot(b.x - cx, b.y - cy, b.z - cz) < b.r + 4;
      if (hide !== !!b.hidden) { b.hidden = hide; b.parts.forEach((m) => { m.visible = !hide; }); }
    }
  }
  function updateWorld(dt) {
    clouds.forEach((c) => { c.g.position.x += c.v * dt; if (c.g.position.x > 160) c.g.position.x = -160; });
    PLACES.forEach((p) => { p.sign.position.y = 15.5 + Math.sin(time * 1.5 + p.x) * 0.25; });
    water.material.map.offset.set(time * 0.012, Math.sin(time * 0.3) * 0.02); foam.scale.setScalar(1 + Math.sin(time * 1.3) * 0.008); foam.material.opacity = 0.6 + Math.sin(time * 1.3) * 0.25;
    sun.position.set(player.x + 34, 62, player.z + 22); sun.target.position.set(player.x, 0, player.z);
    drops.forEach((d) => { const t = (time * 0.7 + d.ph) % 1, r = 0.3 + t * 2.1; d.m.position.set(Math.sin(d.a) * r, 4.1 + t * 2.4 - t * t * 5.6, Math.cos(d.a) * r); });
    floaters.forEach((f) => { if (f.r) { f.a += f.v * dt; f.g.position.set(Math.sin(f.a) * f.r, f.y + Math.sin(time * 0.6 + f.a) * 1.2, Math.cos(f.a) * f.r); } else if (f.spin) { f.g.rotation.y += f.spin * dt; f.g.position.y = 19.5 + Math.sin(time) * 0.4; } else f.g.position.y = f.bob + Math.sin(time * 0.5 + f.ph) * 1.5; });
    blinkers.forEach((b) => { b.m.visible = Math.floor(time * 3 + b.ph) % 3 !== 0; });
    const mp = motes.geometry.attributes.position; for (let i = 0; i < mp.count; i++) { let y = mp.getY(i) + dt * 0.5; if (y > 14) y = 0.5; mp.setY(i, y); } mp.needsUpdate = true;
    // rocket
    if (rocket.mode !== "idle") {
      rocket.t += dt; const r = rocket.g;
      if (rocket.mode === "up") {
        r.position.y = Math.pow(Math.max(0, rocket.t - 0.6), 2.2) * 2.2; r.position.x = Math.sin(time * 40) * (rocket.t < 0.6 ? 0.06 : 0.02);
        rocket.flame.visible = true; rocket.flame.scale.set(1, 0.8 + Math.random() * 0.5, 1);
        if (Math.random() < 0.7) smoke(r);
        if (rocket.t > 6) { rocket.mode = "down"; rocket.t = 0; rocket.flame.visible = false; r.position.y = 120; }
      } else {
        r.position.y = Math.max(0, 120 * Math.pow(1 - Math.min(1, rocket.t / 3), 2)); r.position.x = 0;
        if (rocket.t > 3) { rocket.mode = "idle"; r.position.y = 0; }
      }
    }
    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i]; p.t += dt; p.m.scale.setScalar(p.size * (1 + p.t * p.grow)); p.m.material.opacity = Math.max(0, p.alpha * (1 - p.t / p.life)); p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt;
      if (p.t > p.life) { scene.remove(p.m); p.m.material.dispose(); puffs.splice(i, 1); }
    }
    // the cinema only plays while you're close enough to see it
    const cp = PLACES[2], near = Math.hypot(cp.x - player.x, cp.z - player.z) < 48;
    if (near && !film.video) startFilm();
    if (film.video) { if (near && film.video.paused && film.on) film.video.play().catch(() => {}); if (!near && !film.video.paused) film.video.pause(); }
  }
  function smoke(r) {
    const w = new T.Vector3(); r.getWorldPosition(w);
    puff(w.x + (Math.random() - 0.5), Math.max(0.6, w.y - 1), w.z + (Math.random() - 0.5), { size: 0.9, vx: (Math.random() - 0.5) * 7, vz: (Math.random() - 0.5) * 7, vy: 0.6, color: Math.random() < 0.3 ? "#ffe9c2" : "#ffffff" });
  }
  function launch() {
    if (rocket.mode !== "idle") return;
    rocket.mode = "up"; rocket.t = 0; sfx("fanfare"); toast("3… 2… 1… lift off!");
    closePanel();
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
    $("worldStars").textContent = found.length >= STAR_SPOTS.length ? "⭐ All 12 found · hide them again" : `⭐ ${found.length} / ${STAR_SPOTS.length}`;
    $("worldPlaces").textContent = `📍 ${visited.length} / ${PLACES.length}`;
  }
  $("worldStars").onclick = () => {
    if (found.length < STAR_SPOTS.length) { toast(`${STAR_SPOTS.length - found.length} stars still hiding. Some need a jump.`); return; }
    found = []; store(STAR_KEY, found); stars.forEach((s) => { s.m.visible = s.halo.visible = true; }); hud(); toast("The stars are hidden again.");
  };
  function updatePrompt() {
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
    if (!target) return;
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
    if (p.k === "pad") showPanel(p.k, "🚀 Space Port", "Every Doodle has its own spaceship, a Space Doodle. Send the rocket up, or go and see yours.", [["launch", "Launch the rocket"], ["ship", `See #${id}'s Space Doodle`, 1]]);
    if (p.k === "cinema") showPanel(p.k, "🎬 Viral Cinema", `Now showing: <b>${film.video ? FILMS[film.i][0] : "starting soon"}</b>, one of the Certified Viral films.`, [["sound", film.sound ? "Turn sound off" : "Turn sound on"], ["next", "Next film", 1], ["gal:viral", "See all the films", 1]]);
    if (p.k === "arcade") showPanel(p.k, "🕹️ Arcade", "Higher or Lower, Memory Match, Scramble and Name That Doopie are all inside.", [["go:play", "Go and play"]]);
    if (p.k === "studio") showPanel(p.k, "🎨 Art Studio", `That's Doodle #${id} on the easel. Inside you can turn it into wallpapers, banners and profile pictures.`, [["go:studio", "Open the Studio"]]);
  }
  function openNpc(n) {
    const rk = rankOf(n.id);
    showPanel("npc" + n.id, `👋 Doodle #${n.id}`, rk != null ? `${tierOf(rk).name} · rank ${rk.toLocaleString()} of 10,000. Out for a walk.` : "Out for a walk.", [["lookup:" + n.id, "Look up this Doodle"], ["close", "Wave goodbye", 1]]);
  }
  panel.addEventListener("click", (e) => {
    const b = e.target.closest("[data-act]"); if (!b) return;
    const [act, arg] = b.dataset.act.split(":");
    if (act === "close") closePanel();
    if (act === "launch") launch();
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
    if (k === " ") { if (!e.repeat) jump(); return; }
    if ((k === "e" || k === "enter") && !e.repeat) { if (e.target.closest && e.target.closest("button")) return; interact(); return; }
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
      cam.yaw -= (e.clientX - look.x) * 0.006; cam.pitch = Math.max(0.08, Math.min(1.15, cam.pitch + (e.clientY - look.y) * 0.004));
      look.x = e.clientX; look.y = e.clientY;
    }
  });
  const release = (e) => {
    if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; stickEl.hidden = true; }
    if (e.pointerId === look.id) look.id = null;
  };
  canvas.addEventListener("pointerup", release); canvas.addEventListener("pointercancel", release);
  $("worldJump").onclick = jump;
  $("worldFull").onclick = () => { if (document.fullscreenElement) document.exitFullscreen(); else stage.requestFullscreen().catch(() => {}); };
  $("worldWho").onclick = () => { cover.hidden = false; setRunning(false); $("worldNum").value = state.id ?? ""; $("worldMsg").textContent = ""; };

  /* =========================================================
     STARTING, STOPPING, RESIZING
     ========================================================= */
  function resize() {
    if (!renderer) return;
    const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return;
    renderer.setPixelRatio(cost.lite ? 1 : Math.min(devicePixelRatio || 1, 2)); renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.fov = w < h ? 72 : 58; cam.dist = w < h ? 13.5 : 12; camera.updateProjectionMatrix();
  }
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now; time += dt;
    updatePlayer(dt); wander(npcs, dt, 2.6, 44); wander(doopies, dt, 2, 8); updateWorld(dt); updateCamera(); updatePrompt();
    const t0 = performance.now(); renderer.render(scene, camera);
    // if drawing a frame is heavy on this device, drop the shadows and the extra sharpness
    cost.sum += performance.now() - t0; cost.n++;
    if (cost.n === 90) { cost.avg = cost.sum / 90; if (cost.avg > 13 && !cost.lite) { cost.lite = true; sun.castShadow = false; renderer.shadowMap.enabled = false; resize(); } cost.sum = cost.n = 0; }
  }
  const cost = { sum: 0, n: 0, avg: 0, lite: false };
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
        if (!T) T = await import(THREE_URL);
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
  window.PPWorld = { cost, info: () => renderer.info.render, player, cam, places: PLACES, stars: STAR_SPOTS, go(x, z) { player.x = x; player.z = z; }, interact, jump };
})();
