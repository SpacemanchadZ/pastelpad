/* Pastel Pad — pixel version of whichever Doodle is showing on the My Doodle tab.
   Uses globals from the main script: state, $, load, store, toast. */
(() => {
  const KEY = "pastelpad.pixel", GRIDS = [32, 48, 64];
  let on = load(KEY, false) === true, grid = load(KEY + "Grid", 48);
  if (!GRIDS.includes(grid)) grid = 48;

  const frame = document.querySelector(".doodle-frame"), actions = document.querySelector(".doodle-actions");
  const cv = document.createElement("canvas"); cv.id = "doodlePixel"; cv.hidden = true; cv.setAttribute("role", "img"); frame.appendChild(cv);
  const bar = document.createElement("div"); bar.className = "pixel-bar";
  bar.innerHTML = `
    <div class="chips" role="group" aria-label="Picture style">
      <button class="chip" type="button" data-px="off">Original</button>
      <button class="chip" type="button" data-px="on">Pixel</button>
    </div>
    <div class="chips pixel-more" role="group" aria-label="Pixel size">
      ${GRIDS.map((g) => `<button class="chip" type="button" data-grid="${g}">${g}×${g}</button>`).join("")}
      <button class="chip" type="button" id="pixelDl">Download pixel version</button>
    </div>`;
  actions.before(bar);

  const dist = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

  // Turns a picture into an n×n grid of flat colours taken from the artwork itself, keeping the dark outline unbroken.
  function pixelate(img, n) {
    const S = n * 8, c = document.createElement("canvas"); c.width = c.height = S;
    const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0, S, S);
    const d = x.getImageData(0, 0, S, S).data, count = new Map();
    for (let i = 0; i < d.length; i += 4) { const k = ((d[i] >> 3) << 10) | ((d[i + 1] >> 3) << 5) | (d[i + 2] >> 3); count.set(k, (count.get(k) || 0) + 1); }
    const pal = [];
    for (const [k, num] of [...count].sort((a, b) => b[1] - a[1]).slice(0, 200)) {
      if (num < S * S * 0.0006 || pal.length >= 28) break;
      const col = [((k >> 10) & 31) * 8 + 4, ((k >> 5) & 31) * 8 + 4, (k & 31) * 8 + 4];
      if (pal.every((p) => dist(p, col) > 700)) pal.push(col);
    }
    // each palette entry becomes the average of the real pixels nearest to it, so colours match the artwork exactly
    const sums = pal.map(() => [0, 0, 0, 0]), idx = new Uint8Array(S * S), cache = new Map();
    for (let i = 0, p = 0; i < d.length; i += 4, p++) {
      const k = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2]; let b = cache.get(k);
      if (b === undefined) { let best = 1e9; b = 0; for (let j = 0; j < pal.length; j++) { const e = dist(pal[j], [d[i], d[i + 1], d[i + 2]]); if (e < best) { best = e; b = j; } } cache.set(k, b); }
      idx[p] = b; const s = sums[b]; s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; s[3]++;
    }
    const cols = sums.map((s, j) => (s[3] ? [s[0] / s[3], s[1] / s[3], s[2] / s[3]].map(Math.round) : pal[j]));
    let dark = 0; cols.forEach((c2, j) => { if (c2[0] + c2[1] + c2[2] < cols[dark][0] + cols[dark][1] + cols[dark][2]) dark = j; });
    const hasInk = cols[dark][0] + cols[dark][1] + cols[dark][2] < 150;
    const out = [], tally = new Uint16Array(pal.length);
    for (let gy = 0; gy < n; gy++) for (let gx = 0; gx < n; gx++) {
      tally.fill(0);
      for (let yy = 0; yy < 8; yy++) for (let xx = 0; xx < 8; xx++) tally[idx[(gy * 8 + yy) * S + gx * 8 + xx]]++;
      let m = 0; for (let j = 1; j < tally.length; j++) if (tally[j] > tally[m]) m = j;
      if (hasInk && tally[dark] >= 22) m = dark;
      out.push(cols[m]);
    }
    return out;
  }
  function paint(canvas, cells, n, size) {
    const u = Math.round(size / n); canvas.width = canvas.height = u * n;
    const x = canvas.getContext("2d");
    cells.forEach((c2, i) => { x.fillStyle = `rgb(${c2[0]},${c2[1]},${c2[2]})`; x.fillRect((i % n) * u, Math.floor(i / n) * u, u, u); });
  }

  let cells = null, madeFor = "";
  function render() {
    bar.querySelectorAll("[data-px]").forEach((b) => b.setAttribute("aria-pressed", String((b.dataset.px === "on") === on)));
    bar.querySelectorAll("[data-grid]").forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.grid === grid)));
    bar.querySelector(".pixel-more").hidden = !on;
    const img = state.img, show = on && !!img;
    if (show) {
      const key = `${img.src}|${grid}`;
      if (key !== madeFor) {
        try { cells = pixelate(img, grid); madeFor = key; }
        catch { cells = null; on = false; toast("Couldn't make a pixel version of this picture."); return render(); }
      }
      paint(cv, cells, grid, 960); cv.setAttribute("aria-label", `Pixel version of Doodle #${state.id}`);
    }
    cv.hidden = !show; $("doodleImg").hidden = show;
  }

  bar.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.px) { on = b.dataset.px === "on"; store(KEY, on); render(); }
    else if (b.dataset.grid) { grid = +b.dataset.grid; store(KEY + "Grid", grid); render(); }
    else if (b.id === "pixelDl" && cells) {
      const big = document.createElement("canvas"); paint(big, cells, grid, 1920);
      big.toBlob((blob) => {
        const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `pastelpad-doodle-${state.id}-pixel-${grid}.png`;
        a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      });
    }
  });
  document.addEventListener("pp:found", render);
  render();
})();
