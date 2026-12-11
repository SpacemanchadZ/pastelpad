/* Pastel Pad — Higher or Lower leaderboard, shared by everyone, stored in Supabase.
   Project: "pastelpad" in the Chad organization on supabase.com. The key below is its publishable key.
   The publishable key is meant to be public; the table's rules only let visitors read scores and add new ones. */
(() => {
  const SUPABASE_URL = "https://pefbavukbyqdizszgblm.supabase.co";
  const SUPABASE_KEY = "sb_publishable_wC2zkzabbsIMn_gUpCpWgw_00TWK9g6";

  const el = document.getElementById("leaders");
  if (!el) return;
  const on = !!(SUPABASE_URL && SUPABASE_KEY);
  const api = SUPABASE_URL.replace(/\/$/, "") + "/rest/v1/scores";
  // a publishable key (sb_publishable_…) goes in apikey only; an old-style anon key also goes in Authorization
  const headers = { apikey: SUPABASE_KEY, "Content-Type": "application/json", ...(SUPABASE_KEY.startsWith("sb_") ? {} : { Authorization: `Bearer ${SUPABASE_KEY}` }) };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const read = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
  const cleanName = (s) => String(s).replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 16);

  let rows = [], loading = true, failed = false, pending = null; // pending: a finished run waiting for a name
  let myName = read("pastelpad.name", "");

  async function refresh() {
    if (!on) { loading = false; render(); return; }
    try {
      const r = await fetch(`${api}?select=name,streak,created_at&order=streak.desc,created_at.asc&limit=300`, { headers });
      if (!r.ok) throw new Error(r.status);
      const all = await r.json(), seen = new Set();
      rows = all.filter((x) => { const k = x.name.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 10);
      failed = false;
    } catch { failed = true; }
    loading = false; render();
  }

  async function save(name, streak) {
    const r = await fetch(api, { method: "POST", headers: { ...headers, Prefer: "return=minimal" }, body: JSON.stringify({ name, streak }) });
    if (!r.ok) throw new Error(r.status);
  }

  function render() {
    const me = myName.toLowerCase();
    const list = !on ? `<p class="hint">The leaderboard isn't connected yet.</p>`
      : loading ? `<p class="hint">Loading the leaders…</p>`
      : failed ? `<p class="hint">Couldn't load the leaderboard. <button class="link" type="button" id="lbRetry">Try again</button></p>`
      : !rows.length ? `<p class="hint">No scores yet. Be the first!</p>`
      : `<ol class="lb-list">${rows.map((x, i) => `<li class="${x.name.toLowerCase() === me ? "me" : ""}"><span class="lb-pos">${["🥇", "🥈", "🥉"][i] || i + 1}</span><span class="lb-name">${esc(x.name)}</span><span class="lb-score">${x.streak}</span></li>`).join("")}</ol>`;
    const form = pending && on ? `
      <form class="lb-save" id="lbForm">
        <p><b>You got a streak of ${pending}!</b> Add your name to the board.</p>
        <div class="lb-row">
          <input id="lbName" maxlength="16" placeholder="Your name" autocomplete="nickname" value="${esc(myName)}" required>
          <button class="btn" type="submit">Save</button>
        </div>
        <button class="link small" type="button" id="lbSkip">No thanks</button>
      </form>` : "";
    el.innerHTML = `<div class="title-row"><h2>Leaderboard</h2><span class="hint">Best streaks</span></div>${form}${list}`;
    const f = document.getElementById("lbForm");
    if (f) {
      f.onsubmit = async (e) => {
        e.preventDefault();
        const name = cleanName(document.getElementById("lbName").value);
        if (!name) return;
        const btn = f.querySelector("button[type=submit]"); btn.disabled = true; btn.textContent = "Saving…";
        try { await save(name, pending); myName = name; keep("pastelpad.name", name); pending = null; await refresh(); if (window.toast) toast("Saved to the leaderboard!"); }
        catch { btn.disabled = false; btn.textContent = "Save"; if (window.toast) toast("Couldn't save. Try again."); }
      };
      document.getElementById("lbSkip").onclick = () => { pending = null; render(); };
    }
    const rt = document.getElementById("lbRetry"); if (rt) rt.onclick = () => { loading = true; render(); refresh(); };
  }

  document.addEventListener("pp:gameover", (e) => { const s = e.detail.streak; if (s >= 1) { pending = s; render(); const i = document.getElementById("lbName"); if (i && !myName) i.focus({ preventScroll: true }); } });
  render(); refresh();
  setInterval(() => { if (!document.hidden && !pending) refresh(); }, 60000);
})();
