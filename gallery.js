/* Pastel Pad — Gallery tab: the wider Doodles universe.
   · Doopies (Solana): look up any Doopie, see its rank, rarity and traits, browse by trait.
   · Space Doodles: the spaceship that belongs to each Doodle number, with its stats.
   · Certified Viral: the Doodles video art drops. Just for watching, no ranks.
   Uses globals from the main script: state, show, $, GATEWAYS, thumbUrl, TIERS, CHIP_COLORS, load, store, toast. */
(() => {
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const cap = (s) => String(s).replace(/^./, (c) => c.toUpperCase());
  const pct = (c, n) => { const p = (c / n) * 100; return p < 1 ? p.toFixed(2) : p < 10 ? p.toFixed(1) : String(Math.round(p)); };

  /* ---------- media helpers ---------- */
  const AR = "https://arweave.net/";
  // "ipfs://…", "ar://…", a bare Arweave id or a full https link → a list of links to try in order
  function mediaUrls(uri) {
    if (/^https?:/.test(uri)) return [uri];
    if (uri.startsWith("ar://")) return [AR + uri.slice(5)];
    if (uri.startsWith("ipfs://")) return GATEWAYS.map((g) => g + uri.slice(7));
    return [AR + uri];
  }
  // Point an <img> or <video> at a file, moving on to the next server if one fails
  // thumb: a width in pixels asks for a small quick copy first (only possible for ipfs:// pictures)
  function setMedia(el, uri, i = 0, thumb = 0) {
    const urls = mediaUrls(uri);
    if (thumb && uri.startsWith("ipfs://")) urls.unshift(thumbUrl(uri, thumb));
    el.onerror = () => { if (i + 1 < urls.length) setMedia(el, uri, i + 1, thumb); else el.classList.add("failed"); };
    el.src = urls[i];
  }

  /* =========================================================
     SWITCHER
     ========================================================= */
  const PANELS = [
    { k: "doopies", label: "Doopies", el: "galDoopies" },
    { k: "space", label: "Space Doodles", el: "galSpace" },
    { k: "viral", label: "Certified Viral", el: "galViral" },
  ];
  const started = {};
  let panel = "doopies", galleryOpen = false;
  const sw = $("galSwitch");
  sw.innerHTML = PANELS.map((p) => `<button type="button" class="chip" data-panel="${p.k}">${p.label}</button>`).join("");
  sw.addEventListener("click", (e) => { const b = e.target.closest("[data-panel]"); if (b) openPanel(b.dataset.panel); });

  function openPanel(k) {
    panel = k;
    PANELS.forEach((p) => { $(p.el).hidden = p.k !== k; });
    sw.querySelectorAll("[data-panel]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.panel === k));
    document.querySelectorAll("#views video").forEach((v) => { if (!v.closest(`#${PANELS.find((p) => p.k === k).el}`)) v.pause(); });
    if (!galleryOpen) return;
    if (!started[k]) { started[k] = true; ({ doopies: startDoopies, space: startSpace, viral: startViral })[k](); }
    else if (k === "viral") resumeViral();
  }
  document.addEventListener("pp:view", (e) => {
    galleryOpen = e.detail.view === "gallery";
    if (galleryOpen) { openPanel(panel); if (panel === "viral") resumeViral(); }
    else document.querySelectorAll('[data-view="gallery"] video').forEach((v) => v.pause());
  });

  // Coming back to the videos: start the ones that are on screen again
  function resumeViral() {
    document.querySelectorAll("#viralGrid video").forEach((v) => {
      const r = v.getBoundingClientRect();
      if (r.bottom > 0 && r.top < innerHeight && v.dataset.started) v.play().catch(() => {});
    });
  }

  /* =========================================================
     DOOPIES  (data file is big, so it only loads when needed)
     ========================================================= */
  let dpPromise = null;
  window.PPDoopies = () => dpPromise || (dpPromise = new Promise((resolve, reject) => {
    if (window.DOOPIES) return resolve(window.DOOPIES);
    const s = document.createElement("script");
    s.src = "doopies.js?v=1";
    s.onload = () => (window.DOOPIES ? resolve(window.DOOPIES) : reject(new Error("empty")));
    s.onerror = () => { dpPromise = null; reject(new Error("load")); };
    document.head.appendChild(s);
  }));
  window.PPDoopieImg = (img, D, i) => setMedia(img, D.img[i]);
  window.PPDoopieUrl = (D, i) => mediaUrls(D.img[i])[0];

  function startDoopies() {
    const el = $("galDoopies");
    el.innerHTML = `<div class="card gal-load"><h2>Doopies</h2><p class="hint">Loading all the Doopies…</p></div>`;
    window.PPDoopies().then(buildDoopies).catch(() => {
      started.doopies = false;
      el.innerHTML = `<div class="card gal-load"><h2>Doopies</h2><p class="err">Couldn't load the Doopies list. Check your connection.</p><div><button class="btn" type="button" id="dpRetry">Try again</button></div></div>`;
      $("dpRetry").onclick = () => { started.doopies = true; startDoopies(); };
    });
  }

  function buildDoopies(D) {
    const el = $("galDoopies"), NT = D.types.length, PAGE = 24;
    const indexOf = new Map(D.num.map((n, i) => [n, i]));
    const byRank = D.rank.map((r, i) => [r, i]).filter(([r]) => r > 0).sort((a, b) => a[0] - b[0]).map(([, i]) => i);
    const minNum = D.num[0], maxNum = D.num[D.num.length - 1];
    const evoK = D.types.indexOf("Evolution"), oneOfOne = D.values.Evolution.indexOf("1/1");
    const isOneOfOne = (i) => D.t[i * NT + evoK] === oneOfOne;
    const traitsOf = (i) => D.types.map((type, k) => { const v = D.t[i * NT + k]; return v < 0 ? null : { type, value: D.values[type][v], count: D.counts[type][v] }; }).filter(Boolean);
    const tierOfDoopie = (i) => {
      if (!D.rank[i]) return { name: "Not revealed", color: "#e7e0f3" };
      if (isOneOfOne(i)) return { name: "1 of 1", color: "#ffd66b" };
      return TIERS.find((t) => D.rank[i] / D.n <= t.max);
    };

    el.innerHTML = `
      <section class="search gal-search">
        <div class="title-row"><h2>Doopies</h2><span class="hint">The companion collection on Solana · ${D.total.toLocaleString()} Doopies</span></div>
        <form id="dpForm">
          <label class="field"><span>#</span>
            <input id="dpQ" inputmode="numeric" autocomplete="off" placeholder="Type a Doopie number" aria-label="Doopie number">
          </label>
          <button class="btn" type="submit">Find it</button>
          <button class="btn ghost" type="button" id="dpRandom">Surprise me</button>
        </form>
        <p class="hint" id="dpStatus"></p>
      </section>
      <div class="gal-stage">
        <div class="card doodle-card">
          <div class="doodle-frame" id="dpFrame"><img id="dpImg" alt=""></div>
          <div class="doodle-actions" id="dpActions"></div>
        </div>
        <div class="card info">
          <div class="title-row"><h2 id="dpName"></h2></div>
          <div class="rank" id="dpRank">
            <span class="tier" id="dpTier"></span>
            <span id="dpRankText"></span>
            <div class="meter" aria-hidden="true"><i id="dpMeter"></i></div>
          </div>
          <h3>Traits</h3>
          <div class="traits" id="dpTraits"></div>
          <div class="links">
            <a id="dpOs" href="#" target="_blank" rel="noopener">View on OpenSea ↗</a>
            <a id="dpMe" href="#" target="_blank" rel="noopener">View on Magic Eden ↗</a>
          </div>
        </div>
      </div>
      <section class="card explore gal-browse">
        <div class="title-row"><h2>Browse Doopies</h2><span class="hint">Tap any trait to see every Doopie that has it</span></div>
        <div class="tabs" id="dpTabs" role="group" aria-label="Browse by"></div>
        <div class="values" id="dpValues" hidden></div>
        <div class="results-head"><h3 id="dpTitle"></h3><span class="hint" id="dpCount"></span></div>
        <div class="ex-grid" id="dpGrid"></div>
        <div class="more-row"><button class="btn ghost" type="button" id="dpMore" hidden>Show more</button></div>
        <p class="hint">Ranks are worked out by Pastel Pad from every Doopie's traits (rarer traits count for more), so they can differ a little from marketplace ranks.</p>
      </section>`;

    /* ----- one Doopie ----- */
    let current = -1;
    function setStatus(msg, isErr) { const s = $("dpStatus"); s.textContent = msg; s.className = isErr ? "err" : "hint"; }
    function showDoopie(i, { scroll } = {}) {
      current = i;
      const num = D.num[i], rank = D.rank[i], t = tierOfDoopie(i);
      $("dpName").textContent = `Doopies #${num}`;
      $("dpQ").value = num;
      // picture (and animation, for the Doopies that have one)
      const frame = $("dpFrame");
      frame.innerHTML = `<img id="dpImg" alt="Doopies #${num}">`;
      setMedia($("dpImg"), D.img[i]);
      const vid = D.vid[i];
      $("dpActions").innerHTML = vid ? `<button class="btn" type="button" id="dpPlay">▶ Play animation</button>` : "";
      if (vid) $("dpPlay").onclick = () => {
        const playing = frame.querySelector("video");
        if (playing) { frame.innerHTML = `<img id="dpImg" alt="Doopies #${num}">`; setMedia($("dpImg"), D.img[i]); $("dpPlay").textContent = "▶ Play animation"; return; }
        frame.innerHTML = `<video autoplay loop muted playsinline controls aria-label="Doopies #${num} animation"></video>`;
        const v = frame.querySelector("video"); v.poster = mediaUrls(D.img[i])[0]; setMedia(v, vid);
        $("dpPlay").textContent = "Show still picture";
      };
      // rank
      $("dpTier").textContent = t.name; $("dpTier").style.setProperty("--tier", t.color);
      if (rank) {
        $("dpRankText").innerHTML = `<b>#${rank.toLocaleString()}</b> <span class="muted">rarest of ${D.n.toLocaleString()}</span>`;
        $("dpMeter").parentElement.hidden = false;
        $("dpMeter").style.width = `${Math.max(3, 100 - ((rank - 1) / D.n) * 100)}%`;
      } else {
        $("dpRankText").innerHTML = `<span class="muted">This Doopie hasn't been revealed yet, so it has no rank.</span>`;
        $("dpMeter").parentElement.hidden = true;
      }
      // traits
      const traits = traitsOf(i), rarest = traits.length ? Math.min(...traits.map((x) => x.count)) : 0;
      const box = $("dpTraits"); box.innerHTML = traits.length ? "" : `<p class="hint">No traits yet.</p>`;
      traits.forEach((a, k) => {
        const d = document.createElement("div");
        d.className = "trait" + (a.count === rarest ? " star" : ""); d.style.setProperty("--chip", CHIP_COLORS[k % CHIP_COLORS.length]);
        d.tabIndex = 0; d.setAttribute("role", "button"); d.dataset.type = a.type; d.dataset.value = a.value;
        d.setAttribute("aria-label", `See every Doopie with ${a.value} ${a.type}`);
        d.title = `${a.count.toLocaleString()} of ${D.n.toLocaleString()} Doopies`;
        d.innerHTML = `<small>${esc(a.type)}</small><b>${esc(a.value)}</b><em>${pct(a.count, D.n)}% have this</em>`;
        box.appendChild(d);
      });
      $("dpOs").href = `https://opensea.io/item/solana/${D.mint[i]}`;
      $("dpMe").href = `https://magiceden.io/item-details/${D.mint[i]}`;
      store("pastelpad.myDoopie", num);
      setStatus(`Showing Doopies #${num}.`);
      if (scroll) el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    $("dpForm").onsubmit = (e) => {
      e.preventDefault();
      const n = Number($("dpQ").value.trim().replace(/^#/, ""));
      if (!Number.isInteger(n) || !indexOf.has(n)) {
        setStatus(`There's no Doopie with that number. Numbers run from ${minNum} to ${maxNum.toLocaleString()}, but only ${D.total.toLocaleString()} of them exist. Try another, or tap Surprise me.`, true);
        return;
      }
      showDoopie(indexOf.get(n));
    };
    $("dpRandom").onclick = () => showDoopie(byRank[Math.floor(Math.random() * byRank.length)]);

    /* ----- browse ----- */
    const br = { tab: "rarest", type: null, value: null, ids: [], shown: 0 };
    function renderTabs() {
      const tabs = [["rarest", "Rarest 100"], ["ones", "1 of 1s"], ...D.types.map((t) => [t, t])];
      $("dpTabs").innerHTML = "";
      tabs.forEach(([k, name]) => {
        const b = document.createElement("button");
        b.type = "button"; b.className = "chip"; b.textContent = name; b.setAttribute("aria-pressed", br.tab === k);
        b.onclick = () => (k === "rarest" ? showRarest() : k === "ones" ? showOnes() : pickType(k));
        $("dpTabs").appendChild(b);
      });
    }
    function renderValues() {
      const box = $("dpValues"); box.hidden = !br.type; box.innerHTML = "";
      if (!br.type) return;
      const t = br.type;
      D.values[t].map((v, k) => [v, D.counts[t][k]]).sort((a, b) => a[1] - b[1]).forEach(([v, c]) => {
        const b = document.createElement("button");
        b.type = "button"; b.className = "val"; b.setAttribute("aria-pressed", v === br.value);
        b.innerHTML = `<span>${esc(v)}</span><small>${c.toLocaleString()}</small>`;
        b.title = `${c.toLocaleString()} Doopies (${pct(c, D.n)}%)`;
        b.onclick = () => pickValue(t, v);
        box.appendChild(b);
      });
      const sel = box.querySelector('[aria-pressed="true"]');
      if (sel) box.scrollTop = Math.max(0, sel.offsetTop - box.offsetTop - 40);
    }
    function showRarest() {
      Object.assign(br, { tab: "rarest", type: null, value: null, ids: byRank.slice(0, 100) });
      $("dpTitle").textContent = "The 100 rarest Doopies";
      $("dpCount").textContent = "Ranked by how rare all their traits are together";
      renderTabs(); renderValues(); resetGrid();
    }
    function showOnes() {
      Object.assign(br, { tab: "ones", type: null, value: null, ids: byRank.filter(isOneOfOne) });
      $("dpTitle").textContent = "The 1 of 1s";
      $("dpCount").textContent = `${br.ids.length} hand-made Doopies, each the only one of its kind`;
      renderTabs(); renderValues(); resetGrid();
    }
    function pickType(t) {
      const rarestVal = D.values[t][D.counts[t].indexOf(Math.min(...D.counts[t]))];
      pickValue(t, rarestVal);
    }
    function pickValue(t, v) {
      const k = D.types.indexOf(t), vi = D.values[t].indexOf(v);
      Object.assign(br, { tab: t, type: t, value: v, ids: byRank.filter((i) => D.t[i * NT + k] === vi) });
      $("dpTitle").textContent = `${t}: ${v}`;
      const c = br.ids.length;
      $("dpCount").textContent = `${c.toLocaleString()} Doopie${c === 1 ? "" : "s"} · ${pct(c, D.n)}% · rarest first`;
      renderTabs(); renderValues(); resetGrid();
    }
    function resetGrid() { $("dpGrid").innerHTML = ""; br.shown = 0; addTiles(); }
    function addTiles() {
      const grid = $("dpGrid");
      br.ids.slice(br.shown, br.shown + PAGE).forEach((i) => {
        const t = tierOfDoopie(i);
        const b = document.createElement("button");
        b.type = "button"; b.className = "tile";
        b.innerHTML = `<img alt="Doopies #${D.num[i]}" loading="lazy"><b>#${D.num[i]}</b><small><span class="dot" style="--tier:${t.color}"></span>Rank ${D.rank[i].toLocaleString()}</small>`;
        setMedia(b.querySelector("img"), D.img[i]);
        b.onclick = () => showDoopie(i, { scroll: true });
        grid.appendChild(b);
      });
      br.shown = Math.min(br.ids.length, br.shown + PAGE);
      $("dpMore").hidden = br.shown >= br.ids.length;
      $("dpMore").textContent = `Show more (${(br.ids.length - br.shown).toLocaleString()} left)`;
    }
    $("dpMore").onclick = addTiles;
    const openTrait = (chip) => {
      if (!chip || !D.values[chip.dataset.type]) return;
      pickValue(chip.dataset.type, chip.dataset.value);
      el.querySelector(".gal-browse").scrollIntoView({ behavior: "smooth", block: "start" });
    };
    $("dpTraits").addEventListener("click", (e) => openTrait(e.target.closest(".trait")));
    $("dpTraits").addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openTrait(e.target.closest(".trait")); } });

    const saved = indexOf.get(load("pastelpad.myDoopie", null));
    showDoopie(saved != null ? saved : byRank[Math.floor(Math.random() * 100)]);
    setStatus("Type a Doopie number above, or tap Surprise me.");
    showRarest();
  }

  /* =========================================================
     SPACE DOODLES  (every Doodle number has its own spaceship)
     ========================================================= */
  const SPACE_CONTRACT = "0x620b70123fb810f6c653da7644b5dd0b6312e4d8";
  const SPACE_MAX = 9999, FLEET = 6;
  const spaceCache = new Map();
  let wantedShip = null;
  async function spaceMeta(id) {
    if (spaceCache.has(id)) return spaceCache.get(id);
    const r = await fetch(`https://api.spacedoodles.xyz/${id}`);
    if (!r.ok) throw new Error(r.status);
    const m = await r.json(); spaceCache.set(id, m); return m;
  }

  function startSpace() {
    const el = $("galSpace");
    el.innerHTML = `
      <section class="search gal-search">
        <div class="title-row"><h2>Space Doodles</h2><span class="hint">Every Doodle has its own spaceship. Same number, 0 to ${SPACE_MAX.toLocaleString()}.</span></div>
        <form id="spForm">
          <label class="field"><span>#</span>
            <input id="spQ" inputmode="numeric" autocomplete="off" placeholder="Type a Doodle number" aria-label="Doodle number">
          </label>
          <button class="btn" type="submit">Launch</button>
          <button class="btn ghost" type="button" id="spRandom">Surprise me</button>
        </form>
        <p class="hint" id="spStatus"></p>
      </section>
      <div class="gal-stage">
        <div class="card doodle-card space-card">
          <div class="doodle-frame" id="spFrame"></div>
          <div class="doodle-actions"><button class="btn ghost" type="button" id="spDoodle">See the Doodle that flies it</button></div>
        </div>
        <div class="card info">
          <div class="title-row"><h2 id="spName">Space Doodle</h2></div>
          <div class="traits" id="spTraits"></div>
          <h3>Pilot stats</h3>
          <div class="stats" id="spStats"></div>
          <div class="links"><a id="spOs" href="#" target="_blank" rel="noopener">View on OpenSea ↗</a></div>
        </div>
      </div>
      <section class="card explore">
        <div class="title-row"><h2>Fleet</h2><button class="chip" type="button" id="spShuffle">Shuffle</button></div>
        <div class="ex-grid fleet" id="spFleet"></div>
      </section>`;
    const setStatus = (msg, isErr) => { const s = $("spStatus"); s.textContent = msg; s.className = isErr ? "err" : "hint"; };
    let shipId = null;

    async function showShip(id, { scroll } = {}) {
      id = Number(id);
      if (!Number.isInteger(id) || id < 0 || id > SPACE_MAX) { setStatus(`Space Doodle numbers go from 0 to ${SPACE_MAX.toLocaleString()}. Try another number.`, true); return; }
      setStatus(`Launching Space Doodle #${id}…`);
      try {
        const m = await spaceMeta(id);
        shipId = id; $("spQ").value = id;
        $("spName").textContent = m.name || `Space Doodle #${id}`;
        const frame = $("spFrame");
        if (m.animation_url) {
          frame.innerHTML = `<video autoplay loop muted playsinline controls aria-label="Space Doodle #${id}"></video>`;
          const v = frame.querySelector("video"); if (m.image) v.poster = mediaUrls(m.image)[0]; setMedia(v, m.animation_url);
        } else { frame.innerHTML = `<img alt="Space Doodle #${id}">`; setMedia(frame.querySelector("img"), m.image); }
        const attrs = m.attributes || [];
        const tags = attrs.filter((a) => a.max_value == null), stats = attrs.filter((a) => a.max_value != null);
        $("spTraits").innerHTML = tags.map((a, k) => `<div class="trait" style="--chip:${CHIP_COLORS[k % CHIP_COLORS.length]}"><small>${esc(a.trait_type)}</small><b>${esc(a.value)}</b></div>`).join("");
        $("spStats").innerHTML = stats.map((a) => `
          <div class="stat"><span>${esc(cap(a.trait_type))}</span><b>${esc(a.value)}<small> / ${esc(a.max_value)}</small></b>
            <div class="meter" role="img" aria-label="${esc(a.value)} out of ${esc(a.max_value)}"><i style="width:${Math.max(4, (a.value / a.max_value) * 100)}%"></i></div></div>`).join("") || `<p class="hint">No stats listed.</p>`;
        $("spOs").href = `https://opensea.io/assets/ethereum/${SPACE_CONTRACT}/${id}`;
        setStatus(`Space Doodle #${id}. Turn the sound on in the video to hear its engine.`);
        if (scroll) el.scrollIntoView({ behavior: "smooth", block: "start" });
      } catch {
        setStatus("Couldn't reach the Space Doodles server just now. Check your connection and press Launch again.", true);
      }
    }
    function fillFleet() {
      const grid = $("spFleet"); grid.innerHTML = "";
      const ids = new Set(); while (ids.size < FLEET) ids.add(Math.floor(Math.random() * (SPACE_MAX + 1)));
      ids.forEach((id) => {
        const b = document.createElement("button");
        b.type = "button"; b.className = "tile";
        b.innerHTML = `<img alt="Space Doodle #${id}" loading="lazy"><b>#${id}</b><small>&nbsp;</small>`;
        b.onclick = () => showShip(id, { scroll: true });
        grid.appendChild(b);
        spaceMeta(id).then((m) => {
          setMedia(b.querySelector("img"), m.image, 0, 360);
          const ship = (m.attributes || []).find((a) => a.trait_type === "spaceship");
          if (ship) b.querySelector("small").textContent = ship.value;
        }).catch(() => {});
      });
    }
    $("spForm").onsubmit = (e) => { e.preventDefault(); showShip($("spQ").value.trim().replace(/^#/, "")); };
    $("spRandom").onclick = () => showShip(Math.floor(Math.random() * (SPACE_MAX + 1)));
    $("spShuffle").onclick = fillFleet;
    $("spDoodle").onclick = () => { if (shipId != null) { show(shipId); window.PPGo && window.PPGo("home"); } };
    window.PPShowShip = showShip;
    showShip(wantedShip != null ? wantedShip : state.id); wantedShip = null;
    fillFleet();
  }
  // "See its Space Doodle" link on the My Doodle card
  const spaceLink = $("spaceLink");
  if (spaceLink) spaceLink.onclick = (e) => {
    e.preventDefault();
    if (started.space) window.PPShowShip(state.id); else wantedShip = state.id;
    panel = "space"; window.PPGo && window.PPGo("gallery");
  };

  /* =========================================================
     CERTIFIED VIRAL  (video art, no ranks)
     ========================================================= */
  const VIRAL_CONTRACT = "0xfe9117d6d0b973faae61d9a85a741ce41bd4bc80";
  const VIRAL = [
    { id: 1, name: "Feline Hungry", img: "ipfs://bafybeiaargaujqdid5gzziycsb3oc73da3dbs6c2ybpq4cmca5mnmm476a", vid: "ipfs://bafybeigigftqebcvcpu4dfxys3nj5qp3tazwwoderpxk3jshsrwab6to5m" },
    { id: 2, name: "You Blow Me Away", img: "ipfs://bafybeiggm7mpviuho43jlvrnqbzlls35k72ypqgzpyjqzdpoj3gwxrg5hi", vid: "ipfs://bafybeib3gpwugljukx2zmxr2roypqzfmcprlwmgogp3ghgmvoap2impdxy" },
    { id: 3, name: "Coffee Me", img: "ipfs://bafybeic5mby4mmiapyvabb6rbc23ae7q3rprcy5bob6em54uc5akldb37e", vid: "ipfs://bafybeidgtjjjtjw72yd6ycsztsymjafuxcw4wvuarwpynuqc36kkislzgy" },
    { id: 4, name: "Virtual Reality Check", img: "ipfs://bafybeifwijg7luszvb65cvi2fanupqzw6l4p5tmbawxloqkuvknpctbfda", vid: "ipfs://bafybeibs7txdqd4mhy42inwe2zqgb7mvbzxqfgtp3v23aqzmqv5f7sc5tu" },
    { id: 5, name: "Bite-Sized", img: "ipfs://bafybeibdewban5dit7mlvqbnswsbwfpccpifowbmxa5eufz2vmjz7wt5ja", vid: "ipfs://bafybeihmde4wn225o4tw2up5bukvzblv7sfbaijiymg7b3cxwgtu3cglk4" },
    { id: 6, name: "Pareidolia", img: "ipfs://bafybeiawkq2tz4eqsrumuaelflxjo5qqw77etmjhzwqpm2m5bjaiusg62y", vid: "ipfs://bafybeicv6n7bgaccuine3vjsnhlrmgbiro5yoltp47b6tesweuxwwhi53q" },
    { id: 7, name: "Spooky SZN Ready", img: "ipfs://bafybeihbix6n2cbqieswalf2gjqjcilintxmrgntbj7bud3okiwdxt2ff4", vid: "ar://iOmtnCPARyqhMZ07WT_wGYFA4_bgjs0BWuHENcqXZGw" },
    { id: 8, name: "Dog People", img: "ipfs://bafybeig5lv7grxos7trfn2625c3skdupemvdz7ii3263qjq3so7pirwdju", vid: "ipfs://bafybeiczquocec6jzirshcch2trjincice77pjeujrqlywhunp5qm6xp74" },
  ];
  function startViral() {
    const el = $("galViral");
    el.innerHTML = `
      <section class="card viral">
        <div class="title-row"><h2>Certified Viral</h2><span class="hint">Doodles video art · ${VIRAL.length} pieces · tap a video for sound</span></div>
        <div class="viral-grid" id="viralGrid"></div>
      </section>`;
    const grid = $("viralGrid");
    // Videos play (silently) while they're on screen and pause when scrolled away
    const io = "IntersectionObserver" in window ? new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        const video = en.target;
        if (en.isIntersecting && galleryOpen && panel === "viral") {
          if (!video.dataset.started) { video.dataset.started = "1"; setMedia(video, video.dataset.uri); }
          video.play().catch(() => {});
        } else video.pause();
      });
    }, { threshold: 0.35 }) : null;
    const setSound = (video, on) => {
      grid.querySelectorAll("video").forEach((o) => { o.muted = o !== video || !on; o.closest(".viral-card").querySelector(".viral-sound").textContent = !o.muted ? "🔊 Sound on" : "🔇 Tap for sound"; });
    };
    VIRAL.forEach((v) => {
      const card = document.createElement("article");
      card.className = "viral-card";
      card.innerHTML = `
        <div class="viral-media">
          <video muted loop playsinline preload="none" aria-label="${esc(v.name)}"></video>
          <button type="button" class="viral-sound">🔇 Tap for sound</button>
        </div>
        <div class="viral-info"><b>${esc(v.name)}</b>
          <span><button type="button" class="viral-full">Full screen</button>
          <a href="https://opensea.io/item/base/${VIRAL_CONTRACT}/${v.id}" target="_blank" rel="noopener">OpenSea ↗</a></span></div>`;
      const video = card.querySelector("video");
      video.poster = thumbUrl(v.img, 560); video.dataset.uri = v.vid;
      const toggle = () => { if (!video.dataset.started) { video.dataset.started = "1"; setMedia(video, v.vid); } setSound(video, video.muted); video.play().catch(() => {}); };
      video.onclick = toggle; card.querySelector(".viral-sound").onclick = toggle;
      card.querySelector(".viral-full").onclick = () => { const f = video.requestFullscreen || video.webkitEnterFullscreen || video.webkitRequestFullscreen; if (f) f.call(video); };
      grid.appendChild(card);
      if (io) io.observe(video); else { video.controls = true; video.preload = "metadata"; setMedia(video, v.vid); }
    });
  }

  openPanel("doopies");
})();
