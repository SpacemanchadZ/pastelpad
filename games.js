/* Pastel Pad — more mini games for the Play tab:
   · Memory Match: flip cards to find matching Doodles.
   · Scramble: put your Doodle's picture back together.
   · Name That Doopie: guess the species of a Doopie.
   Uses globals from the main script: state, getMeta, setDoodleImg, $, load, store, MAX_ID,
   plus PPFun (sounds, confetti, badges) from fun.js and PPDoopies from gallery.js. */
(() => {
  const el = $("arcade"); if (!el) return;
  const fun = window.PPFun || { sfx: {}, burstAt() {}, unlock() {} };
  const play = (name) => { try { fun.sfx[name] && fun.sfx[name](); } catch {} };
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const randDoodle = () => Math.floor(Math.random() * (MAX_ID + 1));

  const GAMES = [
    { k: "memory", label: "Memory Match", start: startMemory },
    { k: "scramble", label: "Scramble", start: startScramble },
    { k: "doopie", label: "Name That Doopie", start: startDoopie },
  ];
  let current = load("pastelpad.arcade", "memory");
  if (!GAMES.some((g) => g.k === current)) current = "memory";
  let begun = false;
  let token = 0; // bumps whenever a new game starts, so old timers and loads stop

  el.innerHTML = `
    <div class="title-row"><h2>More games</h2><div class="chips" id="arcadeTabs" role="group" aria-label="Pick a game"></div></div>
    <div class="arcade-body" id="arcadeBody"></div>`;
  $("arcadeTabs").innerHTML = GAMES.map((g) => `<button type="button" class="chip" data-game="${g.k}">${g.label}</button>`).join("");
  $("arcadeTabs").addEventListener("click", (e) => { const b = e.target.closest("[data-game]"); if (b) pick(b.dataset.game); });
  const body = $("arcadeBody");

  function pick(k) {
    current = k; store("pastelpad.arcade", k); token++;
    $("arcadeTabs").querySelectorAll("[data-game]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.game === k));
    GAMES.find((g) => g.k === k).start();
  }

  /* =========================================================
     MEMORY MATCH
     ========================================================= */
  function startMemory() {
    const my = ++token, PAIRS = 6;
    let best = load("pastelpad.memBest", 0), moves = 0, found = 0, open = [], busy = false;
    const ids = new Set(); while (ids.size < PAIRS) ids.add(randDoodle());
    const deck = shuffle([...ids, ...ids]);
    body.innerHTML = `
      <div class="arcade-head"><p class="hint">Flip two cards at a time and find the matching Doodles.</p>
        <div class="score"><span id="mMoves">Moves 0</span><span id="mBest">${best ? `Best ${best}` : "Best –"}</span></div></div>
      <div class="memory" id="mGrid"></div>
      <p class="game-msg" id="mMsg"></p>`;
    const grid = $("mGrid");
    deck.forEach((id, i) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "mcard"; b.dataset.id = id; b.setAttribute("aria-label", `Card ${i + 1}, face down`);
      b.innerHTML = `<span class="mback" aria-hidden="true">?</span><img alt="">`;
      getMeta(id).then((m) => { if (my === token) setDoodleImg(b.querySelector("img"), m); }).catch(() => {});
      b.onclick = () => flip(b, i);
      grid.appendChild(b);
    });
    function flip(b, i) {
      if (busy || b.classList.contains("up")) return;
      b.classList.add("up"); b.setAttribute("aria-label", `Card ${i + 1}, Doodle #${b.dataset.id}`); play("click");
      open.push(b);
      if (open.length < 2) return;
      moves++; $("mMoves").textContent = `Moves ${moves}`;
      const [a, c] = open; open = [];
      if (a.dataset.id === c.dataset.id) {
        a.classList.add("done"); c.classList.add("done"); a.disabled = c.disabled = true; found++; play("right");
        if (found === PAIRS) win();
      } else {
        busy = true;
        setTimeout(() => {
          if (my !== token) return;
          [a, c].forEach((x, k) => { x.classList.remove("up"); x.setAttribute("aria-label", "Card, face down"); });
          busy = false;
        }, 850);
      }
    }
    function win() {
      const record = !best || moves < best;
      if (record) { best = moves; store("pastelpad.memBest", best); $("mBest").textContent = `Best ${best}`; }
      play("fanfare"); fun.burstAt(grid, 110); fun.unlock("mem");
      $("mMsg").innerHTML = `<span class="game-over">All matched in <b>${moves}</b> moves${record ? ". New best!" : "."} <button class="btn" type="button" id="mAgain">Play again</button></span>`;
      $("mAgain").onclick = startMemory;
    }
  }

  /* =========================================================
     SCRAMBLE  (swap tiles to rebuild your Doodle)
     ========================================================= */
  let scrSize = load("pastelpad.scrSize", 3);
  function startScramble() {
    const my = ++token, N = scrSize === 4 ? 4 : 3;
    const bestKey = `pastelpad.scrBest${N}`;
    let best = load(bestKey, 0), moves = 0, sel = null, solved = false;
    if (!state.img) { body.innerHTML = `<p class="hint">Look up a Doodle first, then come back to scramble it.</p>`; return; }
    const id = state.id, src = state.img.src;
    let order = [...Array(N * N).keys()];
    do { shuffle(order); } while (order.every((v, i) => v === i));
    body.innerHTML = `
      <div class="arcade-head"><p class="hint">Doodle #${id} got mixed up. Tap two tiles to swap them and put the picture back together.</p>
        <div class="score"><span id="sMoves">Moves 0</span><span id="sBest">${best ? `Best ${best}` : "Best –"}</span></div></div>
      <div class="scramble-row">
        <div class="scramble" id="sGrid" style="--n:${N}"></div>
        <div class="scramble-side">
          <h3>Goal</h3>
          <img class="scramble-goal" alt="Doodle #${id}">
          <div class="chips" role="group" aria-label="Puzzle size">
            <button type="button" class="chip" data-size="3" aria-pressed="${N === 3}">Easy 3×3</button>
            <button type="button" class="chip" data-size="4" aria-pressed="${N === 4}">Hard 4×4</button>
          </div>
          <button class="btn ghost" type="button" id="sNew">Shuffle again</button>
        </div>
      </div>
      <p class="game-msg" id="sMsg"></p>`;
    body.querySelector(".scramble-goal").src = src;
    const grid = $("sGrid");
    function draw() {
      grid.innerHTML = "";
      order.forEach((piece, pos) => {
        const b = document.createElement("button");
        b.type = "button"; b.className = "stile" + (pos === sel ? " sel" : "") + (piece === pos ? " home" : "");
        b.disabled = solved; b.setAttribute("aria-label", `Tile ${pos + 1}${piece === pos ? ", in place" : ""}`);
        const x = piece % N, y = Math.floor(piece / N);
        b.style.backgroundImage = `url("${src}")`;
        b.style.backgroundSize = `${N * 100}% ${N * 100}%`;
        b.style.backgroundPosition = `${(x / (N - 1)) * 100}% ${(y / (N - 1)) * 100}%`;
        b.onclick = () => tap(pos);
        grid.appendChild(b);
      });
    }
    function tap(pos) {
      if (solved || my !== token) return;
      if (sel == null) { sel = pos; play("click"); draw(); return; }
      if (sel === pos) { sel = null; draw(); return; }
      [order[sel], order[pos]] = [order[pos], order[sel]]; sel = null; moves++;
      $("sMoves").textContent = `Moves ${moves}`; play("pop");
      if (order.every((v, i) => v === i)) { solved = true; draw(); win(); } else draw();
    }
    function win() {
      const record = !best || moves < best;
      if (record) { best = moves; store(bestKey, best); $("sBest").textContent = `Best ${best}`; }
      grid.classList.add("solved"); play("fanfare"); fun.burstAt(grid, 110); fun.unlock("scr");
      $("sMsg").innerHTML = `<span class="game-over">Solved in <b>${moves}</b> moves${record ? ". New best!" : "."} <button class="btn" type="button" id="sAgain">Play again</button></span>`;
      $("sAgain").onclick = startScramble;
    }
    body.querySelectorAll("[data-size]").forEach((b) => { b.onclick = () => { scrSize = Number(b.dataset.size); store("pastelpad.scrSize", scrSize); startScramble(); }; });
    $("sNew").onclick = startScramble;
    startScramble.fresh = () => moves === 0 || solved;
    draw();
  }
  // A new Doodle was looked up: swap the puzzle picture if you haven't started moving tiles
  document.addEventListener("pp:found", () => {
    if (begun && current === "scramble" && (!startScramble.fresh || startScramble.fresh())) startScramble();
  });

  /* =========================================================
     NAME THAT DOOPIE
     ========================================================= */
  function startDoopie() {
    const my = ++token;
    let best = load("pastelpad.doopBest", 0), streak = 0;
    body.innerHTML = `<p class="hint">Loading the Doopies…</p>`;
    if (!window.PPDoopies) { body.innerHTML = `<p class="hint">This game needs the Doopies list (gallery.js) next to this page.</p>`; return; }
    window.PPDoopies().then((D) => { if (my === token) run(D); }).catch(() => {
      if (my !== token) return;
      body.innerHTML = `<p class="err">Couldn't load the Doopies list. Check your connection.</p><div><button class="btn" type="button" id="dRetry">Try again</button></div>`;
      $("dRetry").onclick = startDoopie;
    });

    function run(D) {
      const NT = D.types.length, sk = D.types.indexOf("Species"), ek = D.types.indexOf("Evolution");
      const oneOfOne = D.values.Evolution.indexOf("1/1");
      const pool = D.rank.map((r, i) => i).filter((i) => D.rank[i] > 0 && D.t[i * NT + ek] !== oneOfOne);
      const species = D.values.Species;
      body.innerHTML = `
        <div class="arcade-head"><p class="hint">Doopies come in ${species.length} species. Which one is this?</p>
          <div class="score"><span id="dStreak">Streak 0</span><span id="dBest">Best ${best}</span></div></div>
        <div class="doopie-quiz">
          <div class="doodle-frame"><img id="dImg" alt="A mystery Doopie"></div>
          <div class="doopie-opts" id="dOpts"></div>
        </div>
        <p class="game-msg" id="dMsg"></p>`;
      round();
      function round() {
        const i = pool[Math.floor(Math.random() * pool.length)], answer = species[D.t[i * NT + sk]];
        const opts = new Set([answer]); while (opts.size < 4) opts.add(species[Math.floor(Math.random() * species.length)]);
        const img = $("dImg"); img.removeAttribute("src"); window.PPDoopieImg(img, D, i);
        $("dMsg").textContent = "";
        const box = $("dOpts"); box.innerHTML = "";
        shuffle([...opts]).forEach((name) => {
          const b = document.createElement("button");
          b.type = "button"; b.className = "btn ghost"; b.textContent = name;
          b.onclick = () => answerWith(b, name === answer, answer, i);
          box.appendChild(b);
        });
      }
      function answerWith(btn, right, answer, i) {
        if (my !== token) return;
        $("dOpts").querySelectorAll("button").forEach((b) => { b.disabled = true; if (b.textContent === answer) b.classList.add("right"); });
        const about = `Doopies #${D.num[i]}, rank ${D.rank[i].toLocaleString()} of ${D.n.toLocaleString()}`;
        if (right) {
          streak++; play("right");
          if (streak > best) { best = streak; store("pastelpad.doopBest", best); }
          if (streak >= 5) fun.unlock("doop5");
          if (streak % 5 === 0) { fun.burstAt(body, 90); play("fanfare"); }
          $("dMsg").textContent = `Yes, that's a ${answer}! (${about})`;
          setTimeout(() => { if (my === token) round(); }, 1500);
        } else {
          btn.classList.add("wrong"); play("wrong");
          const final = streak; streak = 0;
          $("dMsg").innerHTML = `<span class="game-over">That one's a <b></b>. Your streak was <b>${final}</b>. <button class="btn" type="button" id="dAgain">Play again</button></span><span class="gap">${about}</span>`;
          $("dMsg").querySelector("b").textContent = answer;
          $("dAgain").onclick = round;
        }
        $("dStreak").textContent = `Streak ${streak}`; $("dBest").textContent = `Best ${best}`;
      }
    }
  }

  // Start the picked game the first time the Play tab opens (saves loading pictures nobody sees)
  document.addEventListener("pp:view", (e) => { if (e.detail.view === "play" && !begun) { begun = true; pick(current); } });
  $("arcadeTabs").querySelectorAll("[data-game]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.game === current));
})();
