/* Unlock rules. No page code here, so the same file is tested in Node.
   pack = what the private script sends: { total, reasons, holidays: { date: clip }, items: { clip: { n: name, t: text, p: plant, v: YouTube id } } } */
(function (root) {
  const REPEAT = [1, 2, 3, 4, 5].map(n => "repeat " + n);
  const LAST_DAY = "2027-12-25";   /* the ending never plays before the last holiday */
  const dayNo = d => Math.round(Date.parse(d + "T00:00:00Z") / 864e5);
  const dayStr = n => new Date(n * 864e5).toISOString().slice(0, 10);
  const today = (d = new Date()) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const fresh = () => ({ v: 1, e: 0, history: [], repeats: 0, lastRepeat: "" });
  const inLine = c => /^reason \d+$/.test(c) || c === "ending";

  /* total = everything she collects in the year: the numbered reasons plus the holidays, which take their own day. */
  /* The opener already holds reason 1, so the line runs from reason 2 to the last one, then the ending. */
  /* Which clip is next in line. The place is counted from the history, so a rewind can never leave it wrong. */
  function nextInLine(s, last) {
    const n = s.history.filter(h => inLine(h.c)).length % last;
    return n === last - 1 ? "ending" : "reason " + (n + 2);
  }

  /* One real tag scan. Returns the new state and the clip to play. missing = a clip that should have been up. */
  function scan(old, date, pack) {
    const s = JSON.parse(JSON.stringify(old || fresh())), up = c => !!(pack.items[c] && pack.items[c].v);
    const add = (kind, c, missing) => { s.history.push({ d: date, c }); delete s.fresh; return { state: s, kind, play: c, missing } };
    if (!s.history.length) return up("intro") ? add("first", "intro") : { state: s, kind: "wait", play: null, missing: "intro" };
    const last = s.history[s.history.length - 1];
    if (!s.fresh && dayNo(date) <= dayNo(last.d)) {
      const have = REPEAT.filter(up);
      if (!have.length) return { state: s, kind: "again", play: last.c };   /* repeat clips are optional: without them, today's plays again */
      if (s.lastRepeat !== date) { s.repeats++; s.lastRepeat = date }
      return { state: s, kind: "repeat", play: have[(s.repeats - 1) % have.length] };
    }
    const holiday = pack.holidays[date];
    if (holiday && up(holiday)) return add("holiday", holiday);
    const c = nextInLine(s, pack.reasons), early = c === "ending" && date < LAST_DAY;
    if (up(c) && !early) return add(c === "ending" ? "ending" : "today", c, holiday);
    /* Not uploaded yet: an old one plays as a favorite and nothing moves, so the next scan tries again. */
    const seen = [...new Set(s.history.map(h => h.c))].filter(up), said = seen.filter(x => /^reason /.test(x));
    const from = said.length ? said : seen;
    return { state: s, kind: "favorite", play: from.length ? from[dayNo(date) % from.length] : null, missing: early ? undefined : c };
  }

  /* Everything unlocked, once each, in the order it was unlocked. */
  const unlocked = s => [...new Set((s ? s.history : []).map(h => h.c))];

  /* The field: one plant per unlocked video. The spot depends only on its number, so it never moves. */
  const hills = [x => 118 + 12 * Math.sin(x / 55), x => 152 + 8 * Math.sin(x / 45 + 1), x => 188 + 5 * Math.sin(x / 60 + 2), () => 222];
  function field(s, items) {
    return unlocked(s).map((c, i) => {
      let h = Math.imul((i + 1) ^ ((i + 1) >>> 3), 0x9E3779B1);
      h ^= h >>> 15; h = Math.imul(h, 0x85EBCA6B); h ^= h >>> 13; h = h >>> 0;
      const layer = [2, 1, 0][i % 3], x = 12 + (h % 326), top = hills[layer](x), bottom = hills[layer + 1](x);
      const y = Math.round(top + 10 + ((h >>> 9) % Math.max(1, Math.floor(bottom - top - 8))));
      const size = [16, 22, 30][layer];
      return { c, i, x, y, plant: (items[c] && items[c].p) || "rose", s: i === 0 ? 44 : inLine(c) ? size : Math.round(size * 1.4) };
    }).sort((a, b) => a.y - b.y);
  }
  const api = { REPEAT, fresh, scan, nextInLine, unlocked, field, today, dayNo, dayStr };
  if (typeof module !== "undefined") module.exports = api; else root.Logic = api;
})(this);
