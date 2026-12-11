/* Pastel Pad — personality card as a picture.
   Draws your Doodle and its personality onto one card (1080 × 1480, a tall picture close to 3:4)
   that you can save, share or post. fun.js works out the personality and calls PPCard.render().
   Uses globals from the main script: state, $, FONT, BODYFONT, sparkle, toast, emit, load, store. */
(() => {
  const W = 1080, H = 1480, INK = "#2b2540";
  const THEMES = [
    ["#ffc8e1", "#c9e4ff"], ["#c6f2dc", "#fff1b8"], ["#e2d6ff", "#ffc8e1"],
    ["#fff1b8", "#ffd9c2"], ["#c9e4ff", "#c6f2dc"], ["#ffd9c2", "#e2d6ff"],
  ];
  let data = null, theme = 0;

  const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); };
  // Break text into lines that fit; the last allowed line ends with … if there is more
  function wrap(ctx, text, maxW, maxLines) {
    const words = String(text).split(/\s+/), lines = []; let line = "";
    for (const w of words) {
      const test = line ? line + " " + w : w;
      if (ctx.measureText(test).width <= maxW || !line) line = test; else { lines.push(line); line = w; }
    }
    if (line) lines.push(line);
    if (lines.length > maxLines) {
      lines.length = maxLines; let last = lines[maxLines - 1];
      while (last && ctx.measureText(last + "…").width > maxW) last = last.slice(0, -1);
      lines[maxLines - 1] = last.trimEnd() + "…";
    }
    return lines;
  }
  // Rounded label; returns its width so the next one can sit beside it
  function pill(ctx, x, y, text, font, bg, fg, { h = 56, pad = 24, right = false } = {}) {
    ctx.font = font; const w = ctx.measureText(text).width + pad * 2; if (right) x -= w;
    rr(ctx, x, y, w, h, h / 2); ctx.fillStyle = bg; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.stroke();
    ctx.fillStyle = fg; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillText(text, x + pad, y + h / 2 + 2);
    return w;
  }
  function box(ctx, x, y, w, h) {
    rr(ctx, x + 8, y + 8, w, h, 28); ctx.fillStyle = INK; ctx.fill();
    rr(ctx, x, y, w, h, 28); ctx.fillStyle = "#fffdfe"; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.stroke();
  }

  function draw() {
    const cv = $("pCard"); if (!cv || !data || !state.img) return;
    const ctx = cv.getContext("2d"), [c1, c2] = THEMES[theme % THEMES.length];
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.clearRect(0, 0, W, H);

    // backdrop: pastel blend, dots, thick outline
    const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, c1); g.addColorStop(1, c2);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "rgba(43,37,64,.08)";
    for (let y = 40; y < H; y += 54) for (let x = (y / 54) % 2 ? 67 : 40; x < W; x += 54) { ctx.beginPath(); ctx.arc(x, y, 5, 0, 7); ctx.fill(); }
    rr(ctx, 22, 22, W - 44, H - 44, 58); ctx.lineWidth = 12; ctx.strokeStyle = INK; ctx.stroke();

    // top row
    pill(ctx, 70, 62, "PERSONALITY CARD", BODYFONT(800, 25), INK, "#fff", { h: 52 });
    pill(ctx, W - 70, 62, `DOODLE #${data.id}`, BODYFONT(800, 25), "#fff", INK, { h: 52, right: true });

    // the Doodle, in a sticker frame
    const fx = 70, fy = 140, fs = 390;
    rr(ctx, fx + 11, fy + 11, fs, fs, 36); ctx.fillStyle = INK; ctx.fill();
    ctx.save(); rr(ctx, fx, fy, fs, fs, 36); ctx.clip(); ctx.fillStyle = "#fff"; ctx.fillRect(fx, fy, fs, fs);
    ctx.drawImage(state.img, fx, fy, fs, fs); ctx.restore();
    rr(ctx, fx, fy, fs, fs, 36); ctx.lineWidth = 8; ctx.strokeStyle = INK; ctx.stroke();
    [[fx - 6, fy + 36, 24], [fx + fs + 4, fy + fs - 44, 18]].forEach(([x, y, r]) => sparkle(ctx, x, y, r, "#fff"));

    // title and badges, beside the Doodle
    const tx = 506, tw = W - 70 - tx;
    ctx.fillStyle = INK; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    let size = 68; ctx.font = FONT(800, size);
    let lines = wrap(ctx, data.title, tw, 9);
    while (lines.length > 3 || lines.some((l) => ctx.measureText(l).width > tw)) { size -= 4; ctx.font = FONT(800, size); lines = wrap(ctx, data.title, tw, 9); if (size < 36) break; }
    let y = fy + size - 6;
    lines.forEach((l) => { ctx.fillText(l, tx, y); y += size * 1.04; });
    y -= size * .55;
    if (data.tier) {
      const pw = pill(ctx, tx, y, data.tier.toUpperCase(), BODYFONT(800, 24), data.tierColor || "#e2d6ff", INK, { h: 50 });
      if (data.rank != null) { ctx.fillStyle = INK; ctx.font = BODYFONT(800, 26); ctx.textBaseline = "middle"; ctx.fillText(`Rank ${data.rank.toLocaleString()} of 10,000`, tx + pw + 16, y + 27); }
      y += 66;
    }
    pill(ctx, tx, y, `Sign: ${data.sign}`, BODYFONT(800, 24), INK, "#fff", { h: 50 }); y += 66;
    if (data.vibe && y + 40 < fy + fs + 12) pill(ctx, tx, y, data.vibe, BODYFONT(800, ctxFit(ctx, data.vibe, tw - 44, 24)), "#fff", INK, { h: 50, pad: 22 });

    // stats
    let sy = 566;
    data.stats.forEach(([name, v]) => {
      ctx.fillStyle = INK; ctx.font = BODYFONT(800, 26); ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillText(name, 70, sy + 13);
      const bx = 400, bw = 530, bh = 24;
      rr(ctx, bx, sy, bw, bh, 12); ctx.fillStyle = "#fff"; ctx.fill();
      ctx.save(); rr(ctx, bx, sy, bw, bh, 12); ctx.clip();
      const sg = ctx.createLinearGradient(bx, 0, bx + bw, 0);
      ["#ffc8e1", "#fff1b8", "#c6f2dc", "#c9e4ff", "#a48cff"].forEach((c, i) => sg.addColorStop(i / 4, c));
      ctx.fillStyle = sg; ctx.fillRect(bx, sy, Math.max(14, bw * v / 100), bh); ctx.restore();
      rr(ctx, bx, sy, bw, bh, 12); ctx.lineWidth = 4.5; ctx.strokeStyle = INK; ctx.stroke();
      ctx.fillStyle = INK; ctx.font = FONT(800, 27); ctx.textAlign = "right"; ctx.fillText(String(v), W - 70, sy + 14);
      sy += 46;
    });

    // every fact from the personality, as little tiles (3 across)
    const COLS = 3, gap = 14, tw2 = (W - 140 - gap * (COLS - 1)) / COLS, th = 106, top = 812;
    data.facts.slice(0, 12).forEach(([label, value], k) => {
      const x = 70 + (k % COLS) * (tw2 + gap), ty = top + Math.floor(k / COLS) * (th + gap);
      rr(ctx, x + 5, ty + 5, tw2, th, 20); ctx.fillStyle = INK; ctx.fill();
      rr(ctx, x, ty, tw2, th, 20); ctx.fillStyle = "#fffdfe"; ctx.fill(); ctx.lineWidth = 4.5; ctx.strokeStyle = INK; ctx.stroke();
      ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
      ctx.fillStyle = "#5d5577"; ctx.font = BODYFONT(800, 16); ctx.fillText(label.toUpperCase(), x + 18, ty + 28);
      ctx.fillStyle = INK;
      let fsz = 23, ls; ctx.font = BODYFONT(800, fsz); ls = wrap(ctx, value, tw2 - 36, 9);
      while (ls.length > 2 && fsz > 17) { fsz -= 1; ctx.font = BODYFONT(800, fsz); ls = wrap(ctx, value, tw2 - 36, 9); }
      ls = wrap(ctx, value, tw2 - 36, fsz <= 19 ? 3 : 2);
      const lh = fsz * 1.18, y0 = ls.length >= 3 ? ty + 50 : ty + 58;
      ls.forEach((l, n) => ctx.fillText(l, x + 18, y0 + n * lh));
    });

    // quote
    const qy = top + 4 * (th + gap) + 4;
    rr(ctx, 76, qy + 6, W - 140, 78, 22); ctx.fillStyle = INK; ctx.fill();
    rr(ctx, 70, qy, W - 140, 78, 22); ctx.fillStyle = "#fff1b8"; ctx.fill(); ctx.lineWidth = 4.5; ctx.strokeStyle = INK; ctx.stroke();
    const qt = `“${data.quote}”`;
    ctx.fillStyle = INK; ctx.font = FONT(800, ctxFit(ctx, qt, W - 200, 30, FONT)); ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(qt, W / 2, qy + 41);

    ctx.fillStyle = INK; ctx.globalAlpha = .7; ctx.font = BODYFONT(800, 23); ctx.fillText("pastelpad.com", W / 2, qy + 78 + (H - 28 - qy - 78) / 2 + 3); ctx.globalAlpha = 1;
  }
  // biggest font size (down from "start") that lets one line of text fit a width
  function ctxFit(ctx, text, maxW, start, font = BODYFONT) {
    let s = start; ctx.font = font(800, s);
    while (ctx.measureText(text).width > maxW && s > 14) { s -= 1; ctx.font = font(800, s); }
    return s;
  }

  const blob = () => new Promise((resolve) => $("pCard").toBlob(resolve, "image/png"));
  const postText = () => `My Doodle #${data.id} is “${data.title}” ✨ Sign: ${data.sign}. Find your Doodle's personality card on Pastel Pad https://pastelpad.com`;
  const celebrate = () => { try { window.PPFun.sfx.sparkle(); window.PPFun.burstAt($("pCard"), 90); } catch {} };

  window.PPCard = {
    // the buttons that sit under the card
    html: `
      <div class="pcard-pic">
        <canvas id="pCard" width="${W}" height="${H}" role="img"></canvas>
        <div class="actions">
          <button class="btn" type="button" id="pSave">Save card</button>
          <button class="btn ghost" type="button" id="pX">Post on X</button>
          <button class="chip" type="button" id="pColors">Change colors</button>
        </div>
      </div>`,
    render(d) {
      data = d;
      const cv = $("pCard"); if (!cv) return;
      theme = load("pastelpad.cardTheme", null) ?? d.seed % THEMES.length;
      cv.setAttribute("aria-label", `Personality card for Doodle #${d.id}: ${d.title}`);
      $("pSave").onclick = async () => {
        try {
          const a = document.createElement("a"); a.href = URL.createObjectURL(await blob()); a.download = `pastelpad-card-${data.id}.png`; a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 4000);
          celebrate(); emit("download"); toast("Card saved. Go show it off!");
        } catch { toast("Couldn't save the card here. Try pressing and holding the picture instead."); }
      };
      $("pColors").onclick = () => { theme = (theme + 1) % THEMES.length; store("pastelpad.cardTheme", theme); draw(); };
      // Post on X with the picture. X doesn't let a website attach a picture by itself, so:
      //  · phones: the share sheet sends the picture and the words straight to the X app
      //  · computers: the picture is copied, X opens with the words ready, and you paste it in
      let canShareFiles = false;
      try {
        const probe = new File([new Blob(["x"], { type: "image/png" })], "probe.png", { type: "image/png" });
        canShareFiles = !!(navigator.canShare && navigator.canShare({ files: [probe] })) && matchMedia("(pointer: coarse)").matches;
      } catch {}
      const xUrl = () => "https://x.com/intent/post?text=" + encodeURIComponent(postText());
      const pasteKey = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? "⌘V" : "Ctrl+V";
      $("pX").onclick = async () => {
        if (canShareFiles) {
          try { await navigator.share({ files: [new File([await blob()], `pastelpad-card-${data.id}.png`, { type: "image/png" })], text: postText() }); celebrate(); emit("download"); return; }
          catch (e) { if (e && e.name === "AbortError") return; }
        }
        let copied = false;
        try {
          // handing the clipboard a promise keeps this working in Safari
          await navigator.clipboard.write([new ClipboardItem({ "image/png": blob() })]);
          copied = true;
        } catch {}
        if (!copied) { // can't copy here: save the picture instead so it can be attached
          try { const a = document.createElement("a"); a.href = URL.createObjectURL(await blob()); a.download = `pastelpad-card-${data.id}.png`; a.click(); } catch {}
        }
        showXHelp(copied);
        celebrate(); emit("download");
      };
      function showXHelp(copied) {
        let tip = $("pXTip");
        if (!tip) { tip = document.createElement("p"); tip.id = "pXTip"; tip.className = "pcard-tip"; $("pX").closest(".pcard-pic").appendChild(tip); }
        tip.innerHTML = copied
          ? `<b>Card copied!</b> Open X, click in the post and press <kbd>${pasteKey}</kbd> to drop the picture in. <a class="btn" href="${xUrl()}" target="_blank" rel="noopener">Open X</a>`
          : `<b>Card saved to your downloads.</b> Open X and attach that picture to the post. <a class="btn" href="${xUrl()}" target="_blank" rel="noopener">Open X</a>`;
      }
      draw();
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw); // redraw once the fonts are in
    },
  };
})();
