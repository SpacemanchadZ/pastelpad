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
  const platforms = [P1, P2], bouncers = [];
  function groundAt(x, z, fromY) {
    let g = gy(x, z);
    for (const p of platforms) if (fromY >= p.y - 0.15 && Math.hypot(x - p.x, z - p.z) < p.r) g = Math.max(g, p.y);
    return g;
  }

  // Where the 12 stars hide: [x, z, height above the ground] or [x, z, height, platform]. The high ones need a jump.
  const STAR_SPOTS = [
    [0, 4.6, 3.4], [2, -58, 1.5], [63, -19, 1.5], [-66, -17, 1.5], [-47, 50, 1.5], [45, 53, 1.5],
    [HILL_A.x + 4, HILL_A.z + 4, 1.6], [HILL_B.x, HILL_B.z, 1.6], [P1.x - 2, P1.z - 2, 1.6, P1], [P2.x + 3, P2.z, 1.6, P2], [4, 79, 1.5], [54, -55, 3.4],
  ];

  /* ---------- page furniture ---------- */
  host.innerHTML = `
    <div class="title-row"><h2>Pastel World</h2><span class="hint">Explore as your Doodle · visit 5 places · find 12 stars</span></div>
    <div class="world-stage" id="worldStage" tabindex="0" aria-label="Pastel World, a 3D island">
      <canvas id="worldCanvas"></canvas>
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
  const npcs = [], doopies = [], stars = [], clouds = [], puffs = [], blockers = [], drops = [], floaters = [], blinkers = [], birds = [];
  let found = load(STAR_KEY, []), visited = load(PLACE_KEY, []);
  let target = null, openFor = null, ride = null;
  let night = load(NIGHT_KEY, false) ? 1 : 0, nightNow = night;
  const rocket = { g: null, flame: null };
  const film = { video: null, tex: null, screen: null, i: 0, on: false, sound: false };
  const ball = { x: -9, z: 17, y: 0, vx: 0, vy: 0, vz: 0, r: 0.9, m: null };
  let easel = null, sun, hemi, lamp, water, foam, motes, skyNight, skyStars, beam;

  /* ---------- small helpers ---------- */
  function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const INK = "#2b2540";
  const mats = {};
  let ramp = null, inkMat = null, puffGeo = null;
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
  const at = (x, z, parent = scene) => { const g = new T.Group(); g.position.set(x, gy(x, z), z); parent.add(g); return g; };
  const sfx = (k) => { try { window.PPFun && window.PPFun.sfx[k](); } catch {} };
  const tex = (src) => { const t = src instanceof HTMLCanvasElement ? new T.CanvasTexture(src) : new T.Texture(src); t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true; return t; };
  function paint(w, h, draw) { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); return c; }
  const rr = (x, a, b, w, h, r) => { x.beginPath(); if (x.roundRect) x.roundRect(a, b, w, h, r); else x.rect(a, b, w, h); };
  const stripes = (a, b, n = 8, w = 256, h = 64) => new T.MeshToonMaterial({ gradientMap: (mat("#fff"), ramp), map: tex(paint(w, h, (x) => { for (let k = 0; k < n; k++) { x.fillStyle = k % 2 ? a : b; x.fillRect(k * w / n, 0, w / n + 1, h); } })) });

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

  /* =========================================================
     CHARACTERS: paper puppets
     The Doodle picture is the head and shoulders. Under it hangs a hoodie, two arms, two legs and
     sneakers, all drawn flat with the same thick outline as the artwork, and all facing the camera.
     ========================================================= */
  let doll = null;
  function dollArt() {
    if (doll) return doll;
    const ink = (x, w = 9) => { x.lineWidth = w; x.strokeStyle = INK; x.lineJoin = x.lineCap = "round"; x.stroke(); };
    doll = {
      torso: tex(paint(160, 160, (x) => {
        x.beginPath(); x.moveTo(18, 46); x.quadraticCurveTo(80, 0, 142, 46); x.lineTo(136, 136); x.quadraticCurveTo(136, 153, 119, 153); x.lineTo(41, 153); x.quadraticCurveTo(24, 153, 24, 136); x.closePath();
        x.fillStyle = "#fff"; x.fill(); ink(x);
        x.beginPath(); x.moveTo(27, 130); x.lineTo(133, 130); ink(x, 5);                                  // hem
        x.beginPath(); x.moveTo(52, 118); x.quadraticCurveTo(54, 88, 80, 88); x.quadraticCurveTo(106, 88, 108, 118); ink(x, 5);   // pocket
        x.beginPath(); x.moveTo(70, 44); x.lineTo(68, 70); x.moveTo(90, 44); x.lineTo(92, 70); ink(x, 4);  // hood strings
      })),
      limb: tex(paint(56, 160, (x) => { rr(x, 8, 6, 40, 148, 20); x.fillStyle = "#fff"; x.fill(); ink(x, 8); })),
      hand: tex(paint(64, 64, (x) => { x.beginPath(); x.arc(32, 32, 23, 0, 7); x.fillStyle = "#fff"; x.fill(); ink(x, 8); })),
      shoe: tex(paint(128, 84, (x) => {
        x.beginPath(); x.moveTo(12, 14); x.lineTo(56, 14); x.quadraticCurveTo(64, 36, 96, 40); x.quadraticCurveTo(120, 46, 120, 62); x.lineTo(120, 72); x.lineTo(12, 72); x.closePath();
        x.fillStyle = "#fff"; x.fill(); ink(x);
        x.fillStyle = "#ff9ec7"; x.fillRect(14, 60, 104, 11); x.beginPath(); x.moveTo(12, 60); x.lineTo(120, 60); ink(x, 5);
        x.beginPath(); x.moveTo(62, 34); x.lineTo(74, 24); x.moveTo(74, 42); x.lineTo(86, 32); ink(x, 5);   // laces
      })),
      paw: tex(paint(64, 48, (x) => { x.beginPath(); x.ellipse(32, 24, 24, 15, 0, 0, 7); x.fillStyle = INK; x.fill(); })),
    };
    return doll;
  }
  const PANTS = ["#5b6bd6", "#3c3558", "#ff8fb8", "#7fd69a", "#ffc978", "#b79cff", "#f4f1ff", "#ff7b6b"];
  function makeChar(size = 1, pet = false) {
    const art = dollArt();
    const g = new T.Group(); scene.add(g);
    const shadow = new T.Mesh(new T.CircleGeometry(0.85, 20), new T.MeshBasicMaterial({ color: INK, transparent: true, opacity: 0.2, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.07; g.add(shadow);
    const face = new T.Group(); g.add(face);                // turns to face the camera
    const bob = new T.Group(); face.add(bob);               // hops, squashes and flips left / right
    const sheet = (map, color) => new T.MeshBasicMaterial({ map, color, transparent: true, alphaTest: 0.5, side: T.DoubleSide });
    const piece = (material, w, h, parent, x, y, z, hang) => { const geo = new T.PlaneGeometry(w, h); if (hang) geo.translate(0, -h / 2 + 0.07, 0); const m = new T.Mesh(geo, material); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
    const cloth = sheet(art.limb, "#ffb7d5"), body = sheet(art.torso, "#ffb7d5"), skin = sheet(art.hand, "#ffe1c4"), pants = sheet(art.limb, PANTS[0]), shoeMat = sheet(art.shoe, "#ffffff");
    const arms = [], legs = [], LEG = 0.82, TOR = 1.02;
    if (pet) {
      [-1, 1].forEach((s) => { const leg = new T.Group(); leg.position.set(s * 0.42, 0.2, -0.05); bob.add(leg); piece(sheet(art.paw, "#ffffff"), 0.6, 0.42, leg, 0, 0, 0); legs.push(leg); });
    } else {
      [-1, 1].forEach((s) => {
        const leg = new T.Group(); leg.position.set(s * 0.25, LEG + 0.08, s * 0.05); bob.add(leg);
        piece(pants, 0.36, 0.86, leg, 0, 0, 0, true); piece(shoeMat, 0.66, 0.43, leg, 0.12, -0.78, 0.02);
        legs.push(leg);
      });
      piece(body, 1.34, 1.34 * TOR / 1.0 * 0.8, bob, 0, LEG + 0.5, 0);
      [-1, 1].forEach((s) => {
        const arm = new T.Group(); arm.position.set(s * 0.56, LEG + 0.86, s * 0.1); bob.add(arm);
        piece(cloth, 0.32, 0.8, arm, 0, 0, 0, true); piece(skin, 0.36, 0.36, arm, 0, -0.74, 0.02);
        arms.push(arm);
      });
    }
    const cardMat = new T.MeshBasicMaterial({ transparent: true, alphaTest: 0.4, side: T.DoubleSide });
    const card = piece(cardMat, 2.7, 2.7, bob, 0, pet ? 1.42 : LEG + TOR + 0.84, 0.16); card.visible = false;
    g.scale.setScalar(size);
    return { g, face, bob, arms, legs, card, cardMat, cloth, body, skin, pants, shadow, pet, flip: 1, step: 0, dust: 0, tall: pet ? 2.9 : 4.2 };
  }
  // Put a picture on a character. Cut-out canvases also give the puppet its colours (hoodie from the shoulders, hands from the face).
  function dress(ch, source, isCut, id = 0) {
    if (ch.cardMat.map) ch.cardMat.map.dispose();
    ch.cardMat.map = tex(source); ch.cardMat.needsUpdate = true; ch.card.visible = true;
    ch.pants.color.set(PANTS[id % PANTS.length]);
    if (!isCut) return;
    try {
      const x = source.getContext("2d"), N = source.width;
      const pick = (spots, ms) => { for (const [fx, fy] of spots) { const p = x.getImageData(Math.round(N * fx), Math.round(N * fy), 1, 1).data; if (p[3] > 200 && p[0] + p[1] + p[2] > 150) { ms.forEach((m) => m.color.setRGB(p[0] / 255, p[1] / 255, p[2] / 255, T.SRGBColorSpace)); return; } } };
      pick([[0.38, 0.985], [0.62, 0.985], [0.32, 0.985], [0.68, 0.985], [0.5, 0.985]], [ch.cloth, ch.body]);
      pick([[0.5, 0.62], [0.45, 0.6], [0.55, 0.6], [0.5, 0.5]], [ch.skin]);
    } catch {}
  }
  // mode: "walk", "air", "dance" or "idle"
  function animateChar(ch, dt, mode, speed = 9) {
    const moving = mode === "walk";
    ch.step += dt * (moving ? speed * 1.25 : 0);
    const sw = moving ? Math.sin(ch.step) : 0, id = ch.g.id;
    let hop = moving ? Math.abs(sw) * 0.16 : 0, tilt = moving ? sw * 0.05 : Math.sin(time * 1.6 + id) * 0.015, armL = -0.14 - sw * 0.75, armR = 0.14 + sw * 0.75, legL = sw * 0.6, legR = -sw * 0.6, sy = 1 + Math.sin(time * 2.2 + id) * 0.012;
    if (mode === "air") { armL = -2.5; armR = 2.5; legL = -0.35; legR = 0.35; sy = 1.05; }
    if (mode === "dance") { const d = time * 9; hop = Math.abs(Math.sin(d)) * 0.4; tilt = Math.sin(d) * 0.16; armL = -2.3 + Math.sin(d * 2) * 0.6; armR = 2.3 + Math.sin(d * 2) * 0.6; legL = Math.sin(d) * 0.4; legR = Math.sin(d) * 0.4; ch.flip = Math.floor(time * 2.6) % 2 ? 1 : -1; }
    if (ch.pet) hop = moving ? Math.abs(Math.sin(ch.step * 1.3)) * 0.45 : Math.max(0, Math.sin(time * 3 + id)) * 0.06;
    ch.bob.position.y = hop; ch.bob.scale.y = sy;
    ch.legs[0].rotation.z = ch.pet ? 0 : legL; ch.legs[1].rotation.z = ch.pet ? 0 : legR;
    if (ch.arms.length) { ch.arms[0].rotation.z += (armL - ch.arms[0].rotation.z) * Math.min(1, dt * 16); ch.arms[1].rotation.z += (armR - ch.arms[1].rotation.z) * Math.min(1, dt * 16); }
    ch.face.rotation.y = cam.yaw;                          // the whole puppet faces the camera
    ch.card.rotation.z = tilt;
    ch.bob.scale.x += (ch.flip - ch.bob.scale.x) * Math.min(1, dt * 14);
    if (moving) { ch.dust -= dt; if (ch.dust <= 0) { ch.dust = 0.24; const p = ch.g.position; puff(p.x, p.y + 0.15, p.z, { size: 0.18, alpha: 0.55, life: 0.6, grow: 1.6, vy: 0.5 }); } }
  }
  function dressPlayer() {
    if (!built || !state.img) return;
    if (state.cut) dress(player.ch, state.cut, true, state.id); else dress(player.ch, state.img, false, state.id);
    if (easel) { if (easel.map) easel.map.dispose(); easel.map = tex(state.img); easel.needsUpdate = true; }
    $("worldWho").textContent = `#${state.id} · change`;
  }

  /* =========================================================
     BUILDING THE ISLAND
     ========================================================= */
  function build() {
    scene = new T.Scene();
    scene.fog = new T.Fog("#ffe9f3", 110, 420);
    camera = new T.PerspectiveCamera(58, 1, 0.3, 1200);
    hemi = new T.HemisphereLight("#ffffff", "#ffc9e2", 1.55); scene.add(hemi);
    sun = new T.DirectionalLight("#fff3d6", 2.1); sun.castShadow = true;
    sun.shadow.mapSize.set(touchy ? 1024 : 2048, touchy ? 1024 : 2048);
    Object.assign(sun.shadow.camera, { left: -52, right: 52, top: 52, bottom: -52, near: 1, far: 220 }); sun.shadow.camera.updateProjectionMatrix(); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.06;
    scene.add(sun, sun.target);
    lamp = new T.PointLight("#ffe2a8", 0, 26, 1.6); scene.add(lamp);       // a warm glow that follows you at night
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;

    const R = rng(9369);
    const lay = (geo, material, x, z, y) => { const m = mesh(geo, material, x, y, z, scene, { receive: true }); m.rotation.x = -Math.PI / 2; return m; };

    // sky: a day dome, a night dome that fades in over it, real stars, and the sun
    const dome = (stops) => new T.Mesh(new T.SphereGeometry(900, 24, 16), new T.MeshBasicMaterial({ side: T.BackSide, fog: false, depthWrite: false, transparent: true,
      map: tex(paint(4, 256, (x) => { const g = x.createLinearGradient(0, 0, 0, 256); stops.forEach(([a, c]) => g.addColorStop(a, c)); x.fillStyle = g; x.fillRect(0, 0, 4, 256); })) }));
    const day = dome([[0, "#7cc0ff"], [0.42, "#bfe0ff"], [0.5, "#ffe4f1"], [0.56, "#fff1d6"], [1, "#fff1d6"]]); day.renderOrder = -3; scene.add(day);
    skyNight = dome([[0, "#17143a"], [0.38, "#3a2f7a"], [0.5, "#8a5cc0"], [0.56, "#ff9ec7"], [1, "#ff9ec7"]]); skyNight.renderOrder = -2; skyNight.material.opacity = 0; scene.add(skyNight);
    const sp = new Float32Array(500 * 3); for (let i = 0; i < 500; i++) { const a = R() * 6.283, e = 0.12 + R() * 1.3; sp[i * 3] = Math.cos(a) * Math.cos(e) * 800; sp[i * 3 + 1] = Math.sin(e) * 800; sp[i * 3 + 2] = Math.sin(a) * Math.cos(e) * 800; }
    const sg = new T.BufferGeometry(); sg.setAttribute("position", new T.BufferAttribute(sp, 3));
    skyStars = new T.Points(sg, new T.PointsMaterial({ color: "#ffffff", size: 3.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false })); skyStars.renderOrder = -1; scene.add(skyStars);
    const halo = new T.Sprite(new T.SpriteMaterial({ map: tex(paint(256, 256, (x) => { const g = x.createRadialGradient(128, 128, 20, 128, 128, 128); g.addColorStop(0, "rgba(255,252,225,1)"); g.addColorStop(0.28, "rgba(255,240,170,.95)"); g.addColorStop(0.32, "rgba(255,240,170,.35)"); g.addColorStop(1, "rgba(255,240,170,0)"); x.fillStyle = g; x.fillRect(0, 0, 256, 256); })), transparent: true, depthWrite: false, fog: false }));
    halo.scale.set(150, 150, 1); halo.position.set(260, 200, -420); scene.add(halo);

    // sea with drifting wave lines and a foamy shoreline
    const waveTex = tex(paint(256, 256, (x) => {
      x.fillStyle = "#86d0ff"; x.fillRect(0, 0, 256, 256); x.strokeStyle = "rgba(255,255,255,.75)"; x.lineWidth = 5; x.lineCap = "round";
      [[20, 40], [150, 90], [60, 150], [180, 210], [10, 230]].forEach(([a, b]) => { x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo(a + 16, b - 12, a + 32, b); x.quadraticCurveTo(a + 48, b + 12, a + 64, b); x.stroke(); });
    }));
    waveTex.wrapS = waveTex.wrapT = T.RepeatWrapping; waveTex.repeat.set(70, 70);
    water = lay(new T.CircleGeometry(800, 48), new T.MeshBasicMaterial({ map: waveTex }), 0, 0, SEA); water.receiveShadow = false;
    foam = lay(new T.RingGeometry(85.2, 88, 80), new T.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.8 }), 0, 0, SEA + 0.04); foam.receiveShadow = false;

    // the land: one big sheet pushed up into hills, coloured sand at the edge and greens further in
    const land = new T.PlaneGeometry(200, 200, 140, 140); land.rotateX(-Math.PI / 2);
    const lp = land.attributes.position, lc = new Float32Array(lp.count * 3), c1 = new T.Color(), c2 = new T.Color();
    for (let i = 0; i < lp.count; i++) {
      const x = lp.getX(i), z = lp.getZ(i), h = gy(x, z); lp.setY(i, h);
      c1.set("#a2e6b4").lerp(c2.set("#c9f4c0"), 0.5 + 0.5 * Math.sin(x * 0.11 + 2) * Math.cos(z * 0.13));
      c1.lerp(c2.set("#c6efff"), 0.35 * smooth(0.5, 1, Math.sin(x * 0.05 - 1) * Math.sin(z * 0.045 + 2)));       // a few minty-blue meadows
      if (h > 5) c1.lerp(c2.set("#e3f9cf"), Math.min(1, (h - 5) / 7) * 0.7);
      c1.lerp(c2.set("#ffe9bd"), smooth(73, 79, Math.hypot(x, z)));
      lc[i * 3] = c1.r; lc[i * 3 + 1] = c1.g; lc[i * 3 + 2] = c1.b;
    }
    land.setAttribute("color", new T.BufferAttribute(lc, 3)); land.computeVertexNormals();
    const tufts = tex(paint(512, 512, (x) => {
      x.fillStyle = "#ffffff"; x.fillRect(0, 0, 512, 512); const g = rng(7);
      for (let i = 0; i < 22; i++) { x.fillStyle = i % 2 ? "rgba(255,255,255,.5)" : "rgba(120,190,150,.13)"; x.beginPath(); x.ellipse(g() * 512, g() * 512, 30 + g() * 50, 18 + g() * 30, g() * 3, 0, 7); x.fill(); }
      x.strokeStyle = "rgba(70,140,110,.42)"; x.lineWidth = 3.5; x.lineCap = "round";
      for (let i = 0; i < 40; i++) { const a = g() * 512, b = g() * 512; x.beginPath(); x.moveTo(a - 7, b); x.lineTo(a - 9, b - 10); x.moveTo(a, b); x.lineTo(a, b - 14); x.moveTo(a + 7, b); x.lineTo(a + 9, b - 10); x.stroke(); }
    }));
    tufts.wrapS = tufts.wrapT = T.RepeatWrapping; tufts.repeat.set(15, 15);
    const ground = new T.Mesh(land, new T.MeshToonMaterial({ vertexColors: true, map: tufts, gradientMap: (mat("#fff"), ramp) })); ground.receiveShadow = true; scene.add(ground);

    // a patch of colour under the plaza and each place, with an inked edge
    const patch = (x, z, y, r, c) => { lay(new T.CircleGeometry(r, 56), mat(c), x, z, y + 0.05); lay(new T.RingGeometry(r - 0.07, r + 0.07, 72), glow(INK), x, z, y + 0.06); };
    patch(0, 0, 1.4, 11.5, "#ffe3f1"); lay(new T.RingGeometry(6.2, 7, 56), mat("#fff6dc"), 0, 0, 1.47);
    PLACES.forEach((p) => patch(p.x, p.z, p.h, 13.5, p.color));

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
    stones.receiveShadow = true; scene.add(stones, stoneInk);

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
    const treeColors = ["#ff9ec7", "#ffc978", "#9ad8ff", "#c3a6ff", "#8fe3b0", "#ffe26e"];
    const swirls = treeColors.map((c) => new T.MeshToonMaterial({ gradientMap: ramp, map: tex(paint(128, 128, (x) => { x.fillStyle = c; x.fillRect(0, 0, 128, 128); x.fillStyle = "rgba(255,255,255,.75)"; for (let i = -1; i < 5; i++) { x.beginPath(); x.moveTo(i * 32, 0); x.lineTo(i * 32 + 14, 0); x.lineTo(i * 32 + 46, 128); x.lineTo(i * 32 + 32, 128); x.fill(); } })) }));
    for (let i = 0, made = 0; i < 900 && made < 64; i++) {
      const x = (R() - 0.5) * 146, z = (R() - 0.5) * 146; if (!free(x, z, 0.5)) continue;
      const g = at(x, z), h = 3 + R() * 2.8, r = 1.4 + R() * 1.1, kind = made % 3;
      const trunk = mesh(new T.CylinderGeometry(0.22, 0.32, h + 0.6, 10), "#fff3e2", 0, h / 2 - 0.3, 0, g, { t: 0.05 });
      const top = kind === 0 ? mesh(new T.SphereGeometry(r, 20, 14), swirls[made % 6], 0, h + r * 0.7, 0, g)
        : kind === 1 ? mesh(new T.IcosahedronGeometry(r, 0), treeColors[made % 6], 0, h + r * 0.7, 0, g)
        : mesh(new T.SphereGeometry(r, 18, 12), treeColors[made % 6], 0, h + r * 0.55, 0, g);
      if (kind === 2) { top.scale.y = 0.8; mesh(new T.SphereGeometry(r * 0.68, 16, 12), treeColors[(made + 2) % 6], r * 0.35, h + r * 1.5, 0, g); }
      if (kind === 0) top.rotation.set(R(), R() * 3, 0.3);
      blockers.push({ x, y: g.position.y + h + r * 0.7, z, r: r + 0.5, parts: [g] }); colliders.push({ x, z, r: 0.7 }); made++;
    }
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
    const N = 260, col = new T.Color();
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

    // up in the air: clouds, hot-air balloons, birds, far-off islands and drifting specks of light
    for (let i = 0; i < 18; i++) {
      const g = new T.Group(); g.position.set((R() - 0.5) * 420, 40 + R() * 22, (R() - 0.5) * 420); g.scale.setScalar(0.9 + R() * 0.9);
      [[0, 0, 4.2], [4.4, -0.4, 3.2], [-4.6, -0.5, 3.4], [1.8, 1.9, 3], [-2, 1.4, 2.6]].forEach(([x, y, r]) => { const p = mesh(new T.SphereGeometry(r, 14, 10), "#ffffff", x, y, 0, g, { t: 0.14, noShadow: true }); p.scale.set(1, 0.72, 0.8); });
      scene.add(g); clouds.push({ g, v: 0.5 + R() * 0.9 });
    }
    [["#ff8fb8", "#fff6dc"], ["#8fc7ff", "#ffe26e"], ["#b79cff", "#b9efc6"]].forEach(([a, b], i) => {
      const g = new T.Group(); scene.add(g);
      const bal = mesh(new T.SphereGeometry(3.4, 24, 18), stripes(a, b), 0, 0, 0, g, { t: 0.12, noShadow: true }); bal.scale.y = 1.15;
      mesh(new T.CylinderGeometry(1.3, 0.8, 1.4, 12), a, 0, -4.1, 0, g, { noShadow: true });
      mesh(new T.BoxGeometry(1.4, 1.1, 1.4), "#e0b684", 0, -6.3, 0, g, { noShadow: true });
      [-0.6, 0.6].forEach((x) => mesh(new T.CylinderGeometry(0.04, 0.04, 1.6, 4), INK, x, -5.2, 0, g, { line: false, noShadow: true }));
      floaters.push({ g, a: i * 2.1, r: 100 + i * 12, y: 34 + i * 6, v: 0.03 + i * 0.008 });
    });
    for (let i = 0; i < 5; i++) {
      const a = 0.6 + i * 1.3, r = 135 + (i % 2) * 30, g = new T.Group(); g.position.set(Math.sin(a) * r, 10 + i * 5, Math.cos(a) * r); scene.add(g);
      const rock = mesh(faceted(new T.ConeGeometry(9, 10, 7)), "#e7c9a8", 0, -5, 0, g, { t: 0.18, noShadow: true }); rock.rotation.x = Math.PI;
      mesh(new T.CylinderGeometry(9.4, 9, 1.3, 14), "#9fe3b3", 0, 0.5, 0, g, { t: 0.18, noShadow: true });
      mesh(new T.CylinderGeometry(0.4, 0.5, 4, 8), "#fff3e2", 1, 3, 0, g, { noShadow: true }); mesh(new T.SphereGeometry(2.5, 14, 10), treeColors[i], 1, 6.6, 0, g, { t: 0.14, noShadow: true });
      floaters.push({ g, bob: 10 + i * 5, ph: i });
    }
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
    const pts = (a, b) => { const s = new T.Shape(); for (let i = 0; i < 10; i++) { const an = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? a : b; s[i ? "lineTo" : "moveTo"](Math.cos(an) * r, Math.sin(an) * r); } return s; };
    const starGeo = new T.ExtrudeGeometry(pts(0.36, 0.8), { depth: 0.2, bevelEnabled: true, bevelSize: 0.07, bevelThickness: 0.07, bevelSegments: 2 }); starGeo.center();
    const inkGeo = new T.ExtrudeGeometry(pts(0.5, 1), { depth: 0.12, bevelEnabled: false }); inkGeo.center();
    STAR_SPOTS.forEach(([x, z, up, plat], i) => {
      const base = plat ? plat.y : gy(x, z), y = base + up;
      const m = mesh(starGeo, glow("#ffd84a"), x, y, z); m.add(new T.Mesh(inkGeo, glow(INK)));
      const ringGlow = lay(new T.RingGeometry(0.7, 0.95, 24), new T.MeshBasicMaterial({ color: "#ffd84a", transparent: true, opacity: 0.7 }), x, z, base + 0.1);
      m.visible = ringGlow.visible = !found.includes(i); stars.push({ m, halo: ringGlow, i, x, z, y });
    });

    // you, and other Doodles out for a walk
    player.ch = makeChar(1); player.y = gy(player.x, player.z);
    for (let i = 0; i < 10; i++) addNpc(R);
    setTimeout(addDoopies, 1200);
    built = true;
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
    const cap = new T.Group(); cap.position.y = 0.45; g.add(cap);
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
    const a = R() * Math.PI * 2, r = 16 + R() * 48;
    const n = { id, ch: makeChar(0.92), x: Math.sin(a) * r, z: Math.cos(a) * r, tx: 0, tz: 0, wait: R() * 3, ready: false, dance: 0 };
    n.tx = n.x; n.tz = n.z; n.ch.g.visible = false; npcs.push(n);
    try {
      const meta = await getMeta(id);
      const im = await pictureFrom(thumbUrl(meta.image, 420)).catch(() => pictureFrom(GATEWAYS[0] + meta.image.replace("ipfs://", "")));
      const c = cutout(im);
      if (c.cut) dress(n.ch, c.cut, true, id); else dress(n.ch, im, false, id);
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
    const d = Math.hypot(o.x, o.z); if (d > ISLAND) { o.x *= ISLAND / d; o.z *= ISLAND / d; }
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
  const NIGHT = { fog: ["#ffe9f3", "#3b2f72"], hemi: ["#ffffff", "#8f9cff"], sun: ["#fff3d6", "#9fb4ff"], water: ["#ffffff", "#6470c4"] };
  const tmpA = { c: null, d: null };
  function setNight(on, instant) {
    night = on ? 1 : 0; store(NIGHT_KEY, !!on); $("worldNight").textContent = on ? "☀️" : "🌙";
    if (instant) { nightNow = night; if (built) applyNight(); }
  }
  function applyNight() {
    const n = nightNow, mixc = (target, [a, b]) => { tmpA.c = tmpA.c || new T.Color(); tmpA.d = tmpA.d || new T.Color(); target.copy(tmpA.c.set(a)).lerp(tmpA.d.set(b), n); };
    mixc(scene.fog.color, NIGHT.fog); mixc(hemi.color, NIGHT.hemi); mixc(sun.color, NIGHT.sun); mixc(water.material.color, NIGHT.water);
    hemi.intensity = 1.55 - n * 0.95; sun.intensity = 2.1 - n * 1.55; lamp.intensity = n * 60;
    skyNight.material.opacity = n; skyStars.material.opacity = n; beam.cone.material.opacity = n * 0.22;
    motes.material.color.set(n > 0.5 ? "#fff3a0" : "#ffffff"); motes.material.size = 0.24 + n * 0.16;
  }
  function updateWorld(dt) {
    if (Math.abs(nightNow - night) > 0.001) { nightNow += Math.sign(night - nightNow) * Math.min(Math.abs(night - nightNow), dt * 0.9); applyNight(); }
    clouds.forEach((c) => { c.g.position.x += c.v * dt; if (c.g.position.x > 220) c.g.position.x = -220; });
    PLACES.forEach((p) => { p.sign.position.y = p.h + 15.5 + Math.sin(time * 1.5 + p.x) * 0.25; });
    water.material.map.offset.set(time * 0.012, Math.sin(time * 0.3) * 0.02); foam.scale.setScalar(1 + Math.sin(time * 1.3) * 0.006); foam.material.opacity = 0.6 + Math.sin(time * 1.3) * 0.25;
    sun.position.set(player.x + 40, player.y + 70, player.z + 26); sun.target.position.set(player.x, player.y, player.z); lamp.position.set(player.x, player.y + 5, player.z);
    drops.forEach((d) => { const t = (time * 0.7 + d.ph) % 1, r = 0.3 + t * 2.1; d.m.position.set(Math.sin(d.a) * r, 4.1 + t * 2.4 - t * t * 5.6, Math.cos(d.a) * r); });
    floaters.forEach((f) => { if (f.r) { f.a += f.v * dt; f.g.position.set(Math.sin(f.a) * f.r, f.y + Math.sin(time * 0.6 + f.a) * 1.2, Math.cos(f.a) * f.r); } else if (f.spin) { f.g.rotation.y += f.spin * dt; f.g.position.y = 19.5 + Math.sin(time) * 0.4; } else f.g.position.y = f.bob + Math.sin(time * 0.5 + f.ph) * 1.5; });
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
  const cost = { sum: 0, n: 0, avg: 0, lite: false };
  function resize() {
    if (!renderer) return;
    const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return;
    renderer.setPixelRatio(cost.lite ? 1 : Math.min(devicePixelRatio || 1, 2)); renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.fov = w < h ? 72 : 58; if (cam.dist === 13 || cam.dist === 14.5) cam.dist = w < h ? 14.5 : 13; camera.updateProjectionMatrix();
  }
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now; time += dt;
    if (!ride) updatePlayer(dt);
    wander(npcs, dt, 2.6, 62); wander(doopies, dt, 2, 8); updateBall(dt); updateWorld(dt); updateCamera(dt); updatePrompt();
    const t0 = performance.now(); renderer.render(scene, camera);
    // if drawing a frame is heavy on this device, drop the shadows and the extra sharpness
    cost.sum += performance.now() - t0; cost.n++;
    if (cost.n === 90) { cost.avg = cost.sum / 90; if (cost.avg > 13 && !cost.lite) { cost.lite = true; sun.castShadow = false; renderer.shadowMap.enabled = false; resize(); } cost.sum = cost.n = 0; }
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
  window.PPWorld = { cost, info: () => renderer.info.render, player, cam, ball, gy, places: PLACES, stars: STAR_SPOTS, bouncers, platforms, go(x, z, y) { player.x = x; player.z = z; player.y = y == null ? gy(x, z) : y; player.vy = 0; }, interact, jump, dance, launch, night: setNight, step(n = 1, dt = 1 / 30) { for (let i = 0; i < n; i++) { time += dt; if (!ride) updatePlayer(dt); updateBall(dt); updateWorld(dt); updateCamera(dt); updatePrompt(); } renderer.render(scene, camera); } };
})();
