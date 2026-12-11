/* Pastel Pad — more mini games for the Play tab:
   · Memory Match: flip cards to find matching pieces of your Doodle (or matching Doodles).
   · Scramble: put your Doodle's picture back together.
   · Name That Doopie: guess the species of a Doopie.
   Uses globals from the main script: state, show, getMeta, imageUrl, thumbUrl, $, load, store, MAX_ID,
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
     TYPE-YOUR-DOODLE BOX (shared by Memory Match and Scramble)
     ========================================================= */
  const pickerHtml = () => `
    <form class="arcade-pick" id="arcadePick">
      <label class="field"><span>#</span>
        <input id="arcadeQ" inputmode="numeric" autocomplete="off" placeholder="Your Doodle number" aria-label="Doodle number for this game" value="${state.img ? state.id : ""}">
      </label>
      <button class="btn" type="submit">Use this Doodle</button>
      <span class="hint" id="arcadePickMsg"></span>
    </form>`;
  function bindPicker() {
    $("arcadePick").onsubmit = async (e) => {
      e.preventDefault();
      const msg = $("arcadePickMsg"), n = Number($("arcadeQ").value.trim().replace(/^#/, ""));
      if ($("arcadeQ").value.trim() === "" || !Number.isInteger(n) || n < 0 || n > MAX_ID) { msg.textContent = `Doodle numbers go from 0 to ${MAX_ID}.`; msg.className = "err"; return; }
      msg.className = "hint"; msg.textContent = `Fetching Doodle #${n}…`;
      forceNew = true;
      await show(n);            // the normal lookup; it announces pp:found, which rebuilds the game
      forceNew = false;
      const m = $("arcadePickMsg"); if (m && state.id !== n) { m.textContent = "Couldn't fetch that Doodle just now. Try again."; m.className = "err"; }
    };
  }
  let forceNew = false, isFresh = () => true;
  // A new Doodle was looked up: rebuild the game with it, unless you're in the middle of one
  document.addEventListener("pp:found", () => {
    if (!begun || !usesMyDoodle()) return;
    if (forceNew || isFresh()) pick(current);
  });
  const usesMyDoodle = () => current === "scramble" || (current === "memory" && memMode === "mine");

  /* =========================================================
     MEMORY MATCH
     "mine": the cards are pieces cut from your own Doodle. "mix": six different Doodles.
     ========================================================= */
  let memMode = load("pastelpad.memMode", "mine");
  function startMemory() {
    const my = ++token, PAIRS = 6, mine = memMode !== "mix";
    const bestKey = mine ? "pastelpad.memBestMine" : "pastelpad.memBest";
    let best = load(bestKey, 0), moves = 0, found = 0, open = [], busy = false, ready = false;
    isFresh = () => moves === 0 || found === PAIRS;
    const modeChips = `
      <div class="chips" role="group" aria-label="Cards">
        <button type="button" class="chip" data-mem="mine" aria-pressed="${mine}">Pieces of my Doodle</button>
        <button type="button" class="chip" data-mem="mix" aria-pressed="${!mine}">Mixed Doodles</button>
      </div>`;
    body.innerHTML = `
      <div class="arcade-head">${modeChips}
        <div class="score"><span id="mMoves">Moves 0</span><span id="mBest">${best ? `Best ${best}` : "Best –"}</span></div></div>
      ${mine ? pickerHtml() : ""}
      <p class="hint" id="mHint"></p>
      <div class="memory" id="mGrid"></div>
      <p class="game-msg" id="mMsg"></p>`;
    body.querySelectorAll("[data-mem]").forEach((b) => { b.onclick = () => { memMode = b.dataset.mem; store("pastelpad.memMode", memMode); startMemory(); }; });
    if (mine) bindPicker();
    const grid = $("mGrid"), hint = $("mHint");
    if (mine && !state.img) { hint.textContent = "Type your Doodle number above to make the cards."; return; }

    // What goes on the cards: 6 pieces of one Doodle, or 6 different Doodles
    let keys, paint, label;
    if (mine) {
      const N = 3, src = state.img.src;
      keys = shuffle([1, 3, 4, 5, 6, 7, 8]).slice(0, PAIRS); // squares of a 3×3 cut (the plain top corners are left out)
      paint = (face, piece) => {
        face.style.backgroundImage = `url("${src}")`;
        face.style.backgroundSize = `${N * 100}% ${N * 100}%`;
        face.style.backgroundPosition = `${((piece % N) / (N - 1)) * 100}% ${(Math.floor(piece / N) / (N - 1)) * 100}%`;
      };
      label = (piece) => `piece ${piece + 1} of Doodle #${state.id}`;
      hint.textContent = `Doodle #${state.id} was cut into pieces. Flip two cards at a time and find the matching pieces.`;
      ready = true;
    } else {
      const ids = new Set(); while (ids.size < PAIRS) ids.add(randDoodle());
      keys = [...ids];
      label = (id) => `Doodle #${id}`;
      hint.textContent = "Getting the pictures ready…";
      // Fetch every picture first, so no card is ever blank when you flip it
      const urls = new Map(); let left = PAIRS;
      const oneDone = () => { if (--left > 0 || my !== token || ready) return; go(); };
      const go = () => { ready = true; grid.classList.remove("waiting"); hint.textContent = "Flip two cards at a time and find the matching Doodles."; };
      keys.forEach((id) => getMeta(id).then((m) => {
        let fails = 0;
        [thumbUrl(m.image, 360), imageUrl(m)].forEach((src) => {
          const im = new Image();
          im.onload = () => { if (!urls.has(id)) { urls.set(id, im); oneDone(); } };
          im.onerror = () => { if (++fails === 2) oneDone(); };
          im.src = src;
        });
      }).catch(oneDone));
      setTimeout(() => { if (my === token && !ready) go(); }, 9000); // don't wait forever on a slow connection
      paint = (face, id) => { const set = () => { const im = urls.get(id); if (im && im.complete && im.naturalWidth) face.style.backgroundImage = `url("${im.src}")`; else setTimeout(() => { if (my === token) set(); }, 300); }; set(); face.style.backgroundSize = "cover"; };
      grid.classList.add("waiting");
    }

    shuffle([...keys, ...keys]).forEach((key, i) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "mcard"; b.dataset.key = key; b.setAttribute("aria-label", `Card ${i + 1}, face down`);
      b.innerHTML = `<span class="mface"></span><span class="mback" aria-hidden="true">?</span>`;
      paint(b.querySelector(".mface"), key);
      b.onclick = () => flip(b, i);
      grid.appendChild(b);
    });
    function flip(b, i) {
      if (!ready || busy || b.classList.contains("up")) return;
      b.classList.add("up"); b.setAttribute("aria-label", `Card ${i + 1}, ${label(Number(b.dataset.key))}`); play("click");
      open.push(b);
      if (open.length < 2) return;
      moves++; $("mMoves").textContent = `Moves ${moves}`;
      const [a, c] = open; open = [];
      if (a.dataset.key === c.dataset.key) {
        a.classList.add("done"); c.classList.add("done"); a.disabled = c.disabled = true; found++; play("right");
        if (found === PAIRS) win();
      } else {
        busy = true;
        setTimeout(() => {
          if (my !== token) return;
          [a, c].forEach((x) => { x.classList.remove("up"); x.setAttribute("aria-label", "Card, face down"); });
          busy = false;
        }, 850);
      }
    }
    function win() {
      const record = !best || moves < best;
      if (record) { best = moves; store(bestKey, best); $("mBest").textContent = `Best ${best}`; }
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
    isFresh = () => moves === 0 || solved;
    if (!state.img) { body.innerHTML = `${pickerHtml()}<p class="hint">Type your Doodle number above to make a puzzle out of it.</p>`; bindPicker(); return; }
    const id = state.id, src = state.img.src;
    let order = [...Array(N * N).keys()];
    do { shuffle(order); } while (order.every((v, i) => v === i));
    body.innerHTML = `
      <div class="arcade-head"><p class="hint">Doodle #${id} got mixed up. Tap two tiles to swap them and put the picture back together.</p>
        <div class="score"><span id="sMoves">Moves 0</span><span id="sBest">${best ? `Best ${best}` : "Best –"}</span></div></div>
      ${pickerHtml()}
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
    bindPicker();
    draw();
  }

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
      // The Doopie picture server is slow, so the next few pictures are fetched ahead of time
      const queue = [];
      const fill = () => { while (queue.length < 3) { const i = pool[Math.floor(Math.random() * pool.length)]; const im = new Image(); im.src = window.PPDoopieUrl(D, i); queue.push({ i, im }); } };
      fill(); round();
      function round() {
        const { i, im } = queue.shift(); fill();
        const answer = species[D.t[i * NT + sk]];
        const opts = new Set([answer]); while (opts.size < 4) opts.add(species[Math.floor(Math.random() * species.length)]);
        const img = $("dImg"), box = $("dOpts"); img.removeAttribute("src"); box.innerHTML = "";
        $("dMsg").textContent = im.complete ? "" : "Fetching the next Doopie…";
        const reveal = () => { if (my !== token || box.childElementCount) return; img.src = im.src; $("dMsg").textContent = ""; fillOpts(); };
        if (im.complete && im.naturalWidth) reveal(); else { im.addEventListener("load", reveal); im.addEventListener("error", () => { if (my === token && !box.childElementCount) round(); }); }
        function fillOpts() {
        shuffle([...opts]).forEach((name) => {
          const b = document.createElement("button");
          b.type = "button"; b.className = "btn ghost"; b.textContent = name;
          b.onclick = () => answerWith(b, name === answer, answer, i);
          box.appendChild(b);
        });
        }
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
