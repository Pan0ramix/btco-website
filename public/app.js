// Live network data from the community explorer (Esplora-style GET /api/blocks).
// Set data-explorer on <body> to the explorer origin, for example https://explorer.getbitcoinoil.org,
// and add the same origin to connect-src in _headers. Without it the page shows "Explorer offline"
// and makes no requests. Nothing is ever invented: bad or old data is shown as such or not at all.
(function () {
  "use strict";
  var base = (document.body.getAttribute("data-explorer") || "").replace(/\/+$/, "");
  if (!/^https?:\/\/[^\/]+$/.test(base)) return;

  var POLL_MS = 60000, MAX_BACKOFF_MS = 600000, TIMEOUT_MS = 8000, TARGET_S = 360;
  var MIN_TS = 1729360335; // mainnet genesis time, 19 Oct 2024
  var KEY = "btco-net-v2:" + base;
  var $ = function (id) { return document.getElementById(id); };
  var last = null, busy = false, failures = 0, timer = null, shownKind = "";

  function fmtInt(n) { return Number(n).toLocaleString("en-US"); }
  function fmtDiff(d) {
    if (d >= 1e12) return (d / 1e12).toFixed(2) + " T";
    if (d >= 1e9) return (d / 1e9).toFixed(2) + " G";
    if (d >= 1e6) return (d / 1e6).toFixed(2) + " M";
    return fmtInt(Math.round(d));
  }
  function fmtHash(hs) {
    var u = ["H/s", "kH/s", "MH/s", "GH/s", "TH/s", "PH/s", "EH/s"], i = 0;
    while (hs >= 1000 && i < u.length - 1) { hs /= 1000; i++; }
    return hs.toFixed(2) + " " + u[i];
  }
  function utc(ms) { return new Date(ms).toISOString().replace("T", " ").slice(0, 16); }
  function ago(ts) {
    var s = Math.max(0, Math.round(Date.now() / 1000 - ts));
    if (s < 90) return s + " s ago";
    if (s < 5400) return Math.round(s / 60) + " min ago";
    return (s / 3600).toFixed(1) + " h ago";
  }
  function text(el, s) { if (el.textContent !== s) el.textContent = s; }

  function validBlocks(list) {
    var maxTs = Date.now() / 1000 + 2 * 3600;
    if (!Array.isArray(list) || list.length === 0) return false;
    for (var i = 0; i < list.length; i++) {
      var b = list[i];
      if (!b || typeof b.id !== "string" || !/^[0-9a-f]{64}$/.test(b.id)) return false;
      if (!Number.isInteger(b.height) || b.height < 0) return false;
      if (!Number.isInteger(b.tx_count) || b.tx_count < 1) return false;
      if (!Number.isFinite(b.difficulty) || b.difficulty <= 0) return false;
      if (!Number.isFinite(b.timestamp) || b.timestamp < MIN_TS || b.timestamp > maxTs) return false;
      if (i > 0 && b.height !== list[i - 1].height - 1) return false;
    }
    return true;
  }
  function validSnap(s) {
    return s && Number.isFinite(s.checked) && s.checked > MIN_TS * 1000 && s.checked <= Date.now() + 60000 && validBlocks(s.blocks);
  }

  // Only announce changes of state, not every refresh.
  function setStatus(kind, msg) {
    var p = $("net-status");
    if (shownKind === kind && kind === "live") return;
    shownKind = kind;
    p.textContent = "";
    var b = document.createElement("span");
    b.className = "badge" + (kind === "live" ? " live" : kind === "stale" ? " stale" : "");
    b.textContent = kind === "live" ? "Explorer responding" : kind === "stale" ? "Showing saved data" : "Explorer unavailable";
    p.appendChild(b);
    p.appendChild(document.createTextNode(" " + msg));
  }

  function row(b) {
    var tr = document.createElement("tr");
    tr.dataset.id = b.id;
    [fmtInt(b.height), utc(b.timestamp * 1000), fmtInt(b.tx_count)].forEach(function (v) {
      var td = document.createElement("td"); td.textContent = v; tr.appendChild(td);
    });
    var td = document.createElement("td"), a = document.createElement("a");
    a.href = base + "/block/" + encodeURIComponent(b.id);
    a.textContent = b.id.slice(0, 12) + "…" + b.id.slice(-6);
    a.setAttribute("aria-label", "Block " + b.height + ", hash " + b.id + ", open in explorer");
    td.appendChild(a); tr.appendChild(td);
    return tr;
  }

  function render(snap) {
    var blocks = snap.blocks.slice(0, 5), tip = blocks[0];
    $("net-live").hidden = false;
    text($("s-height"), fmtInt(tip.height));
    text($("s-diff"), fmtDiff(tip.difficulty));
    text($("s-hash"), fmtHash(tip.difficulty * 4294967296 / TARGET_S));
    text($("s-last"), ago(tip.timestamp));
    // Keep rows that did not change, so keyboard focus on a link survives a refresh.
    var tb = $("blocks"), keep = {};
    Array.prototype.forEach.call(tb.children, function (tr) { keep[tr.dataset.id] = tr; });
    blocks.forEach(function (b, i) {
      var tr = keep[b.id] || row(b);
      delete keep[b.id];
      if (tb.children[i] !== tr) tb.insertBefore(tr, tb.children[i] || null);
    });
    Object.keys(keep).forEach(function (id) { keep[id].remove(); });
    text($("net-checked"), "Explorer last checked " + utc(snap.checked) + " UTC. Latest block time " +
      utc(tip.timestamp * 1000) + " UTC. The hashrate estimate uses the current difficulty and the six-minute target; actual mining power can differ.");
  }

  function schedule() {
    clearTimeout(timer);
    var wait = Math.min(POLL_MS * Math.pow(2, failures), MAX_BACKOFF_MS);
    timer = setTimeout(load, wait);
  }

  function load() {
    if (busy) return;
    if (document.hidden) { schedule(); return; }
    busy = true;
    var ctl = "AbortController" in window ? new AbortController() : null;
    var t = setTimeout(function () { if (ctl) ctl.abort(); }, TIMEOUT_MS);
    fetch(base + "/api/blocks", { signal: ctl ? ctl.signal : undefined, credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (list) {
        if (!validBlocks(list)) throw new Error("unexpected data");
        if (last && list[0].height < last.blocks[0].height) throw new Error("older than shown");
        last = { blocks: list.slice(0, 5), checked: Date.now() };
        try { localStorage.setItem(KEY, JSON.stringify(last)); } catch (e) {}
        failures = 0;
        render(last);
        var age = Date.now() / 1000 - last.blocks[0].timestamp;
        setStatus("live", age > 3600
          ? "No new block for over an hour. That can happen on a small network."
          : "Refreshed every minute while this page is open.");
      })
      .catch(function () {
        failures++;
        if (!last) {
          try { last = JSON.parse(localStorage.getItem(KEY)); } catch (e) { last = null; }
          if (!validSnap(last)) { last = null; try { localStorage.removeItem(KEY); } catch (e) {} }
        }
        if (last) {
          render(last);
          setStatus("stale", "The explorer did not answer. These figures are from " + utc(last.checked) + " UTC.");
        } else {
          $("net-live").hidden = true;
          setStatus("unavailable", "Network data is unavailable right now. Your own node is always the best source.");
        }
      })
      .then(function () { clearTimeout(t); busy = false; schedule(); });
  }

  load();
  setInterval(function () { if (last) text($("s-last"), ago(last.blocks[0].timestamp)); }, 15000);
  document.addEventListener("visibilitychange", function () { if (!document.hidden && !busy) { clearTimeout(timer); load(); } });
})();
