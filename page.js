(async function () {
  const L = Logic, $ = id => document.getElementById(id), demo = window.DEMO_PACK;
  const q = new URLSearchParams(location.search), testing = !!demo || q.has("test");
  const scanned = q.has("scan") && !testing, admin = testing ? location.hash.slice(1) : "";
  let code = q.get("k") || "";
  if (!demo && (q.has("scan") || q.has("k"))) history.replaceState(null, "", location.pathname);   /* a refresh is not a second scan */
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  const icon = p => (window.ICONS && ICONS[p]) || "icons/" + p + ".svg";

  /* Phone storage. Test mode has its own keys and never touches the real progress. */
  const P = testing ? "reasons-test-" : "reasons-", mem = {};
  const get = k => { try { return JSON.parse(localStorage.getItem(P + k)) } catch (e) { return mem[k] || null } };
  const put = (k, v) => { mem[k] = v; try { localStorage.setItem(P + k, JSON.stringify(v)) } catch (e) {} };
  if (!testing) { if (code) put("code", code); else code = get("code") || "" }

  let state = get("state"), pack = demo || get("pack"), date = testing ? get("date") || CONFIG.FIRST_DAY : L.today(), pretend = true;
  const ask = async (ms) => {
    const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
    try { return await (await fetch(CONFIG.API + (testing ? "?all=1&a=" + encodeURIComponent(admin) : "?k=" + encodeURIComponent(code) + "&d=" + date), { signal: c.signal, cache: "no-store" })).json() }
    finally { clearTimeout(t) }
  };
  const newer = r => r && (!state || (r.e || 0) > (state.e || 0) || ((r.e || 0) === (state.e || 0) && r.history.length > state.history.length));
  function take(r) {
    if (!r || !r.ok) return;
    /* Keep words already on the phone, so an older answer never blanks a watched reason. */
    pack = { total: r.pack.total, reasons: r.pack.reasons, holidays: r.pack.holidays, items: Object.assign({}, pack && pack.items, r.pack.items) }; put("pack", pack);
    if (!testing && newer(r.state)) { state = r.state; put("state", state) }
  }
  if (!demo && CONFIG.API && (code || admin)) {
    try { take(await ask(pack ? 6000 : 25000)) } catch (e) {}
  }
  if (!pack) {
    if (code || admin) throw new Error("no pack");
    pack = { total: 365, reasons: 353, holidays: {}, items: {} };
  }
  /* Saves are queued on the phone until the script says it has them. */
  function save(log) {
    put("state", state);
    if (testing || !CONFIG.API || !code) return;
    fetch(CONFIG.API, { method: "POST", body: JSON.stringify({ k: code, state, log }), keepalive: true }).catch(() => {});
  }

  /* In test mode a clip with no video yet gets a stand-in card, unless "as she'd see it" is on. */
  const view = () => {
    if (!testing || !pretend) return pack;
    const items = {}; for (const c in pack.items) items[c] = Object.assign({}, pack.items[c], { v: pack.items[c].v || "placeholder" });
    return Object.assign({}, pack, { items });
  };
  const item = c => view().items[c] || {}, name = c => item(c).n || c;

  let player = null, ready = false, current = null, resting = null;
  function loadPlayer() {
    if (demo || window.YT) return;
    window.onYouTubeIframeAPIReady = () => { player = new YT.Player("player", {
      playerVars: { playsinline: 1, rel: 0 },
      events: {
        onReady: () => { ready = true; if (current) player.loadVideoById(current) },
        onStateChange: e => { if (e.data === YT.PlayerState.ENDED) cover("Watch it again", true) },
        onError: () => cover("Hmm, that didn't load. Try again in a little while.", false)
      } }) };
    const s = document.createElement("script"); s.src = "https://www.youtube.com/iframe_api"; document.head.appendChild(s);
  }
  function cover(note, can) { $("cover").hidden = false; $("cover").disabled = !can; $("play").hidden = !can; $("note").textContent = note || "" }
  let showing = null;
  function show(clip, tag, title, note) {
    showing = clip; current = null; if (ready) player.stopVideo();
    $("tag").textContent = tag; $("title").textContent = title;
    $("cover").setAttribute("aria-label", "Play " + title);
    cover(note, !!(clip && item(clip).v));
    $("back").hidden = !resting || clip === resting;
  }
  $("cover").onclick = () => {
    const v = item(showing).v; if (!v) return;
    if (v === "placeholder") return cover("“" + showing + "” will play here", true);
    $("cover").hidden = true; current = v; if (ready) player.loadVideoById(v);
  };
  const toVideo = () => $("now").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth", block: "start" });

  let open = false;
  function row(c) {
    const b = document.createElement("button"), d = document.createElement("span"), i = document.createElement("img"), t = document.createElement("span"), h = document.createElement("b");
    b.className = "row"; d.className = "dot"; t.className = "tx"; i.alt = ""; i.src = icon(item(c).p || "rose");
    h.textContent = name(c); t.append(h, item(c).t || "Special video"); d.append(i); b.append(d, t);
    b.onclick = () => { show(c, "Watching again", name(c)); toVideo(); $("cover").onclick() };
    return b;
  }
  function draw(grow) {
    const un = L.unlocked(state), latest = state && state.history.length ? state.history[state.history.length - 1].c : null;
    const said = un.filter(c => c !== "intro" && c !== "ending").length, left = un.includes("ending") ? 0 : pack.total - said;
    $("count").textContent = !un.length ? "One a day, starting with your first scan" : !said ? "The first of many · " + left + " reasons to come" : left ? said + " of " + pack.total + " · " + left + " still to come" : "All " + said + " of them";
    $("field").querySelectorAll("img").forEach(i => i.remove());
    for (const f of L.field(state, pack.items)) {
      const i = document.createElement("img"); i.alt = ""; i.src = icon(f.plant); i.width = i.height = f.s; i.style.left = f.x / 3.5 + "%"; i.style.top = f.y + "px";
      if (grow && f.i === un.length - 1) i.className = "new";
      $("field").append(i);
    }
    $("fieldline").textContent = !un.length ? "Your flowers grow here" : un.length === 1 ? "The first one. One more every day." : un.length + " in your field, one for every video";
    $("field").setAttribute("aria-label", "Flower field with " + un.length + " planted");
    const past = un.filter(c => c !== latest), rows = $("rows"); rows.textContent = ""; $("past").hidden = !past.length;
    const fold = !open && past.length > 7;
    (fold ? past.slice(0, 3) : past).forEach(c => rows.append(row(c)));
    if (fold) {
      const m = document.createElement("button"); m.className = "more"; m.textContent = past.length - 6 + " more you've watched";
      m.onclick = () => { open = true; draw() }; rows.append(m); past.slice(-3).forEach(c => rows.append(row(c)));
    }
    /* Locked tiles come from the plan, never from what is on YouTube. */
    $("next").hidden = !left; $("nexth").textContent = "Coming up · " + left;
    const tiles = $("tiles");
    while (tiles.children.length > left) tiles.lastChild.remove();
    while (tiles.children.length < left) { const d = document.createElement("div"), i = document.createElement("img"); d.className = "tile"; i.alt = ""; i.loading = "lazy"; i.src = icon("rose"); d.append(i); tiles.append(d) }
  }

  function rest() {
    const c = state && state.history.length ? state.history[state.history.length - 1].c : null; resting = c;
    if (!c) return show(null, "Almost", "Scan your tag", "Your first one opens when you scan.");
    show(c, c === "intro" ? "Your first one" : /^reason /.test(c) ? "Latest reason" : "Latest one", name(c));
  }
  $("back").onclick = rest;

  function doScan() {
    const before = L.unlocked(state).length, r = L.scan(state, date, view()); state = r.state;
    save({ kind: r.kind, clip: r.play, missing: r.missing || "", date });
    resting = state.history.length ? state.history[state.history.length - 1].c : null;
    draw(L.unlocked(state).length > before);
    const n = r.play && name(r.play);
    ({
      first: () => show(r.play, "Your first one", n),
      today: () => show(r.play, "Today's reason", n),
      holiday: () => show(r.play, "Today's reason", n),
      ending: () => show(r.play, "The last one", n),
      repeat: () => show(r.play, "Back already?", "See you tomorrow", ""),
      again: () => show(r.play, r.play === "intro" ? "Your first one" : "Today's reason", n, "Your next one comes tomorrow"),
      favorite: () => show(r.play, "A favorite", n + ", one more time"),
      wait: () => show(null, "Hello, you", "Merry Christmas", "Scan again in a little while.")
    })[r.kind]();
    let touched = false; const stop = () => { touched = true };
    addEventListener("touchstart", stop, { once: true, passive: true }); addEventListener("wheel", stop, { once: true, passive: true });
    if (!testing) setTimeout(() => { if (!touched) toVideo() }, 2200);
  }

  loadPlayer();
  if (scanned && !code) throw new Error("no code");
  if (scanned && date < CONFIG.FIRST_DAY) {                  /* trying the tag before Christmas saves nothing */
    draw(); show("intro", "Practice scan", "The tag works", "Nothing is saved until December 25");
    save && CONFIG.API && fetch(CONFIG.API, { method: "POST", body: JSON.stringify({ k: code, log: { kind: "practice", date } }) }).catch(() => {});
  } else if (scanned) doScan(); else { draw(); rest() }

  if (testing) {
    const bar = $("test"); bar.hidden = false;
    const go = d => { date = d; put("date", d) };
    const paint = () => {
      bar.textContent = "Test mode · " + new Date(date + "T12:00").toDateString(); bar.append(document.createElement("br"));
      const b = (t, f) => { const x = document.createElement("button"); x.textContent = t; x.onclick = () => { f(); paint() }; bar.append(x) };
      b("Scan now", doScan);
      b("Next day", () => { go(L.dayStr(L.dayNo(date) + 1)); doScan() });
      b("Skip a week", () => { go(L.dayStr(L.dayNo(date) + 8)); doScan() });
      b("Start over", () => { state = null; put("state", null); go(CONFIG.FIRST_DAY); open = false; draw(); rest() });
      bar.append(document.createElement("br"));
      const n = document.createElement("input"); n.type = "number"; n.min = 1; n.max = 400; n.placeholder = "Day"; n.setAttribute("aria-label", "Day number"); bar.append(n);
      b("Jump to day", () => {
        const to = Math.min(400, Math.max(1, +n.value || 1)); let s = null, v = view(), d0 = L.dayNo(CONFIG.FIRST_DAY);
        for (let i = 0; i < to - 1; i++) s = L.scan(s, L.dayStr(d0 + i), v).state;
        state = s; go(L.dayStr(d0 + to - 1)); open = false; doScan();
      });
      b(pretend ? "Showing stand-ins for missing clips" : "Showing it as she'd see it today", () => { pretend = !pretend; draw(); rest() });
    };
    paint();
  }
})().catch(() => {
  document.getElementById("tag").textContent = "One second"; document.getElementById("note").textContent = "Something didn't load. Try scanning again.";
});
