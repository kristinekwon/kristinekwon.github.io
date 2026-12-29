/* ==========================================================================
   network.js — "What I'm working on" research network.
   Built automatically from publication keywords + topics (data/publications.bib).
   Hubs   = research topics (data/site.json → topics)
   Nodes  = keywords; size = number of publications using the keyword
   Links  = keyword ↔ topic of the same paper, and keyword ↔ keyword when they
            appear together in at least `minCooccur` papers.
   No external libraries; a small deterministic force layout runs once (no animation).
   ========================================================================== */
(function () {
  "use strict";
  const K = window.K;

  function build(pubs, site, opts) {
    const topicIds = (site.topics || []).map((t) => t.id);
    const kw = new Map(); // key -> {label,count,topicScore}
    const kwLinks = new Map();
    const hubLinks = new Map();
    const norm = (s) => s.toLowerCase();

    pubs.forEach((p) => {
      const keys = [];
      p.keywords.forEach((label) => {
        const k = norm(label);
        if (!kw.has(k)) kw.set(k, { id: "k:" + k, label, count: 0, score: {} });
        const node = kw.get(k);
        node.count++;
        p.topics.forEach((t, i) => (node.score[t] = (node.score[t] || 0) + (i === 0 ? 1.5 : 1)));
        keys.push(k);
        p.topics.forEach((t) => {
          if (!topicIds.includes(t)) return;
          const id = `t:${t}|k:${k}`;
          hubLinks.set(id, (hubLinks.get(id) || 0) + 1);
        });
      });
      for (let a = 0; a < keys.length; a++)
        for (let b = a + 1; b < keys.length; b++) {
          const id = [keys[a], keys[b]].sort().map((x) => "k:" + x).join("|");
          kwLinks.set(id, (kwLinks.get(id) || 0) + 1);
        }
    });

    const nodes = [];
    const usedTopics = new Set();
    [...hubLinks.keys()].forEach((id) => usedTopics.add(id.split("|")[0].slice(2)));
    topicIds.filter((t) => usedTopics.has(t)).forEach((t) =>
      nodes.push({ id: "t:" + t, label: opts.small ? ((site.topics.find((x) => x.id === t) || {}).short || K.topicLabel(site, t)) : K.topicLabel(site, t), full: K.topicLabel(site, t), hub: true, topic: t, count: 0 })
    );
    kw.forEach((n) => {
      if (n.count < (opts.minCount || 1)) return;
      const topic = Object.entries(n.score).sort((a, b) => b[1] - a[1])[0];
      nodes.push({ id: n.id, label: n.label, hub: false, topic: topic ? topic[0] : topicIds[0], count: n.count });
    });
    const ids = new Set(nodes.map((n) => n.id));
    const links = [];
    hubLinks.forEach((w, id) => { const [s, t] = id.split("|"); if (ids.has(s) && ids.has(t)) links.push({ s, t, w, hub: true }); });
    kwLinks.forEach((w, id) => { const [s, t] = id.split("|"); if (w >= (opts.minCooccur || 2) && ids.has(s) && ids.has(t)) links.push({ s, t, w, hub: false }); });
    nodes.forEach((n) => { if (n.hub) n.count = links.filter((l) => l.s === n.id).length; });
    return { nodes, links };
  }

  // Label box of a node (keywords: label to the right; hubs: label centered below)
  const textW = (n) => n.label.length * (n.hub ? 7.1 : 6.1);
  function box(n) {
    const r = radius(n);
    if (n.hub) { const hw = Math.max(r, textW(n) / 2) + 2; return { x1: n.x - hw, x2: n.x + hw, y1: n.y - r - 2, y2: n.y + r + 18 }; }
    return { x1: n.x - r - 2, x2: n.x + r + 5 + textW(n), y1: n.y - 9, y2: n.y + 9 };
  }

  function layout(g, W, H) {
    let seed = 11; // deterministic pseudo-random => same picture every load
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const N = g.nodes;
    const hubs = N.filter((n) => n.hub);
    const kws = N.filter((n) => !n.hub);
    // Hubs are pinned on an ellipse
    hubs.forEach((n, i) => {
      const a = (i / hubs.length) * Math.PI * 2 - Math.PI / 2;
      n.x = W / 2 + Math.cos(a) * W * (W < 600 ? 0.3 : 0.36) - textW(n) * 0.1;
      n.y = H / 2 + Math.sin(a) * H * 0.33;
    });
    const hubOf = Object.fromEntries(hubs.map((h) => [h.topic, h]));
    kws.forEach((n) => {
      const h = hubOf[n.topic] || { x: W / 2, y: H / 2 };
      n.x = h.x + (W / 2 - h.x) * 0.3 + (rnd() - 0.5) * 140;
      n.y = h.y + (H / 2 - h.y) * 0.3 + (rnd() - 0.5) * 100;
    });
    const byId = Object.fromEntries(N.map((n) => [n.id, n]));
    const L = g.links.map((l) => {
      const a = byId[l.s], b = byId[l.t];
      const primary = l.hub && a.topic === b.topic;
      return { a, b, len: l.hub ? (primary ? 70 : 150) : 80, k: l.hub ? (primary ? 0.06 : 0.008) : 0.01 };
    });
    const ITER = 500;
    for (let it = 0; it < ITER; it++) {
      const cool = 1 - it / ITER;
      kws.forEach((n) => { n.vx = 0; n.vy = 0; });
      hubs.forEach((n) => { n.vx = 0; n.vy = 0; });
      for (let i = 0; i < N.length; i++)
        for (let j = i + 1; j < N.length; j++) {
          const a = N[i], b = N[j];
          let dx = a.x - b.x, dy = a.y - b.y;
          const d2 = dx * dx + dy * dy || 0.01, d = Math.sqrt(d2);
          const rep = (a.hub || b.hub ? 2200 : 1100) / d2;
          dx /= d; dy /= d;
          a.vx += dx * rep; a.vy += dy * rep; b.vx -= dx * rep; b.vy -= dy * rep;
        }
      L.forEach((l) => {
        const dx = l.b.x - l.a.x, dy = l.b.y - l.a.y;
        const d = Math.sqrt(dx * dx + dy * dy) || 0.01;
        const f = (d - l.len) * l.k;
        l.a.vx += (dx / d) * f; l.a.vy += (dy / d) * f; l.b.vx -= (dx / d) * f; l.b.vy -= (dy / d) * f;
      });
      const cap = 10 * cool + 0.4;
      kws.forEach((n) => {
        n.vx += (W / 2 - n.x) * 0.003; n.vy += (H / 2 - n.y) * 0.004;
        n.x += Math.max(-cap, Math.min(cap, n.vx)); n.y += Math.max(-cap, Math.min(cap, n.vy));
      });
    }
    // Remove label overlaps (hubs stay fixed) and keep everything inside the box
    const pad = 10;
    const clamp = (n) => {
      const b = box(n);
      if (b.x1 < pad) n.x += pad - b.x1;
      if (b.x2 > W - pad) n.x -= b.x2 - (W - pad);
      if (b.y1 < pad) n.y += pad - b.y1;
      if (b.y2 > H - pad) n.y -= b.y2 - (H - pad);
    };
    for (let pass = 0; pass < 300; pass++) {
      let moved = false;
      for (let i = 0; i < N.length; i++)
        for (let j = i + 1; j < N.length; j++) {
          const a = N[i], b = N[j];
          if (a.hub && b.hub) continue;
          const A = box(a), B = box(b);
          const ox = Math.min(A.x2, B.x2) - Math.max(A.x1, B.x1);
          const oy = Math.min(A.y2, B.y2) - Math.max(A.y1, B.y1);
          if (ox <= 0 || oy <= 0) continue;
          moved = true;
          const wa = a.hub ? 0 : b.hub ? 1 : 0.5, wb = 1 - wa;
          if (oy < ox) { const s = (a.y < b.y ? -1 : 1) * (oy + 1); a.y += s * wa; b.y -= s * wb; }
          else { const s = (a.x < b.x ? -1 : 1) * (ox + 1); a.x += s * wa; b.x -= s * wb; }
        }
      kws.forEach(clamp);
      if (!moved) break;
    }
    hubs.forEach(clamp);
  }

  const radius = (n) => (n.hub ? 12 : 4.5 + Math.sqrt(n.count) * 2.6);

  function draw(el, pubs, site, opts) {
    const small = el.clientWidth < 600;
    // Small screens: draw at real pixel width and keep only keywords used in 2+ papers
    const W = small ? Math.max(300, Math.round(el.clientWidth)) : 860;
    const H = small ? (opts.heightSmall || 470) : (opts.height || 520);
    if (small) opts = Object.assign({}, opts, { small: true, minCount: Math.max(2, opts.minCount || 1) });
    const g = build(pubs, site, opts);
    layout(g, W, H);
    const byId = Object.fromEntries(g.nodes.map((n) => [n.id, n]));
    const neighbors = {};
    g.links.forEach((l) => {
      (neighbors[l.s] = neighbors[l.s] || new Set()).add(l.t);
      (neighbors[l.t] = neighbors[l.t] || new Set()).add(l.s);
    });

    const linkSvg = g.links
      .map((l, i) => {
        const a = byId[l.s], b = byId[l.t];
        return `<line class="link${l.hub ? " hub-link" : ""}" data-i="${i}" x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke-width="${Math.min(3, 0.8 + l.w * 0.5)}"/>`;
      })
      .join("");
    const nodeSvg = g.nodes
      .map((n) => {
        const r = radius(n);
        const c = K.topicColor(n.topic);
        const desc = n.hub ? `${n.full || n.label}: research topic` : `${n.label}: ${n.count} publication${n.count > 1 ? "s" : ""}`;
        return `<g class="node${n.hub ? " hub" : ""}" data-id="${K.esc(n.id)}" tabindex="0" role="button" aria-label="${K.esc(desc)}">
          <circle cx="${n.x.toFixed(1)}" cy="${n.y.toFixed(1)}" r="${r.toFixed(1)}" fill="${c}" ${n.hub ? "" : 'fill-opacity="0.85"'}/>
          ${n.hub ? `<text x="${n.x.toFixed(1)}" y="${(n.y + r + 14).toFixed(1)}" text-anchor="middle">` : `<text x="${(n.x + r + 4).toFixed(1)}" y="${(n.y + 4).toFixed(1)}">`}${K.esc(n.label)}</text>
        </g>`;
      })
      .join("");

    const legend = (site.topics || [])
      .filter((t) => g.nodes.some((n) => n.hub && n.topic === t.id))
      .map((t) => `<span><i style="--c:${K.topicColor(t.id)}"></i>${K.esc(t.label)}</span>`)
      .join("");

    el.innerHTML = `
      <svg class="network-svg" viewBox="0 0 ${W} ${H}" role="group" aria-label="Network of research topics and keywords drawn from my publications">
        <g>${linkSvg}</g><g>${nodeSvg}</g>
      </svg>
      <div class="network-legend" aria-hidden="true">${legend}</div>
      <p class="network-info" aria-live="polite">${small ? "Tap a keyword to see related topics; tap again to view the publications. Showing keywords used in 2+ papers." : (opts.hint || "Hover over a keyword to see related topics. Click to view the publications.")}</p>`;

    const svgEl = K.$("svg", el);
    const info = K.$(".network-info", el);
    const defaultInfo = info.innerHTML;
    const links = K.$$(".link", svgEl);

    function focusNode(id) {
      const nb = neighbors[id] || new Set();
      svgEl.classList.add("dim");
      K.$$(".node", svgEl).forEach((g2) => g2.classList.toggle("on", g2.dataset.id === id || nb.has(g2.dataset.id)));
      links.forEach((ln) => { const l = g.links[ln.dataset.i]; ln.classList.toggle("on", l.s === id || l.t === id); });
      const n = byId[id];
      const related = [...nb].map((x) => byId[x]).filter(Boolean);
      const topics = related.filter((x) => x.hub).map((x) => x.label);
      const kws = related.filter((x) => !x.hub).map((x) => x.label);
      info.innerHTML = n.hub
        ? `<strong>${K.esc(n.full || n.label)}</strong> · ${n.count} linked keywords. Click to see publications in this area.`
        : `<strong>${K.esc(n.label)}</strong> · ${n.count} publication${n.count > 1 ? "s" : ""}${topics.length ? ` · ${K.esc(topics.join(", "))}` : ""}${kws.length ? `<br><span class="small">Often with: ${K.esc(kws.join(", "))}</span>` : ""}`;
    }
    function clear() {
      svgEl.classList.remove("dim");
      K.$$(".on", svgEl).forEach((x) => x.classList.remove("on"));
      info.innerHTML = defaultInfo;
    }
    function go(id) {
      const n = byId[id];
      if (opts.onSelect) return opts.onSelect(n);
      location.href = n.hub ? `publications.html?topic=${encodeURIComponent(n.topic)}` : `publications.html?q=${encodeURIComponent(n.label)}`;
    }
    let touched = null;
    K.$$(".node", svgEl).forEach((node) => {
      const id = node.dataset.id;
      node.addEventListener("mouseenter", () => focusNode(id));
      node.addEventListener("mouseleave", clear);
      node.addEventListener("focus", () => focusNode(id));
      node.addEventListener("blur", clear);
      node.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(id); } });
      node.addEventListener("click", (e) => {
        // on touch: first tap shows details, second tap navigates
        if (e.pointerType === "touch" || (window.matchMedia && matchMedia("(hover: none)").matches)) {
          if (touched !== id) { touched = id; focusNode(id); return; }
        }
        go(id);
      });
    });

    // Text alternative for screen readers
    const list = (site.topics || []).map((t) => {
      const kws = g.links.filter((l) => l.hub && l.s === "t:" + t.id).map((l) => byId[l.t].label);
      return kws.length ? `<li>${K.esc(t.label)}: ${K.esc(kws.join(", "))}</li>` : "";
    }).join("");
    el.insertAdjacentHTML("beforeend", `<ul class="sr-only">${list}</ul>`);
  }

  K.network = (el, pubs, site, opts = {}) => {
    if (!el) return;
    let lastSmall = null;
    const render = () => {
      const small = el.clientWidth < 600;
      if (small === lastSmall) return;
      lastSmall = small;
      draw(el, pubs, site, opts);
    };
    render();
    let t;
    window.addEventListener("resize", () => { clearTimeout(t); t = setTimeout(render, 150); });
  };
})();

/* ==========================================================================
   K.paperNetwork — "Research Area" graph on the Home page.
   Two kinds of nodes, built automatically from data/publications.bib:
     • keyword nodes (from each paper's `keywords`), sized by how many papers use them
     • publication nodes (small dots)
   Each paper is linked to its keywords. Nothing is hard-coded: edit the
   keywords in the .bib file and the picture updates itself.
   No permanent labels; hovering (or tapping) shows a tooltip with the related papers.
   ========================================================================== */
(function () {
  "use strict";
  const K = window.K;
  const esc = K.esc;

  function build(pubs, opts) {
    const types = opts.types; // e.g. ["peer-reviewed"]; undefined = all
    const papers = pubs.filter((p) => p.inNetwork && p.keywords.length && (!types || types.includes(p.pubtype)));
    const kw = new Map();
    const nodes = [], links = [];
    papers.forEach((p) => {
      const pn = { id: "p:" + p.key, kind: "paper", pub: p, r: 4.5 };
      nodes.push(pn);
      const seen = new Set();
      p.keywords.forEach((label) => {
        const k = label.toLowerCase().trim();
        if (seen.has(k)) return;
        seen.add(k);
        if (!kw.has(k)) { const n = { id: "k:" + k, kind: "keyword", label, papers: [] }; kw.set(k, n); nodes.push(n); }
        kw.get(k).papers.push(p);
        links.push({ s: pn.id, t: "k:" + k });
      });
    });
    kw.forEach((n) => (n.r = Math.min(30, 4 + 3 * n.papers.length))); // radius grows with paper count
    return { nodes, links };
  }

  function layout(g, W, H) {
    let seed = 3;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const N = g.nodes;
    N.forEach((n, i) => {
      const a = i * 2.399963; // golden-angle spiral start => even spread, deterministic
      const rad = 12 * Math.sqrt(i + 1);
      n.x = W / 2 + Math.cos(a) * rad + (rnd() - 0.5) * 4;
      n.y = H / 2 + Math.sin(a) * rad + (rnd() - 0.5) * 4;
    });
    const byId = Object.fromEntries(N.map((n) => [n.id, n]));
    const L = g.links.map((l) => ({ a: byId[l.s], b: byId[l.t] }));
    const ITER = 600;
    for (let it = 0; it < ITER; it++) {
      const cool = 1 - it / ITER;
      N.forEach((n) => { n.vx = 0; n.vy = 0; });
      for (let i = 0; i < N.length; i++)
        for (let j = i + 1; j < N.length; j++) {
          const a = N[i], b = N[j];
          let dx = a.x - b.x, dy = a.y - b.y;
          const d2 = dx * dx + dy * dy || 0.01, d = Math.sqrt(d2);
          dx /= d; dy /= d;
          const rep = 420 / d2 + 0;
          a.vx += dx * rep; a.vy += dy * rep; b.vx -= dx * rep; b.vy -= dy * rep;
          const minD = a.r + b.r + 6;
          if (d < minD) { const push = (minD - d) * 0.5; a.vx += dx * push; a.vy += dy * push; b.vx -= dx * push; b.vy -= dy * push; }
        }
      L.forEach(({ a, b }) => {
        const dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.sqrt(dx * dx + dy * dy) || 0.01;
        const len = 26 + a.r + b.r;
        const f = (d - len) * 0.05;
        a.vx += (dx / d) * f; a.vy += (dy / d) * f; b.vx -= (dx / d) * f; b.vy -= (dy / d) * f;
      });
      const cap = 8 * cool + 0.3;
      N.forEach((n) => {
        n.vx += (W / 2 - n.x) * 0.006 * (H / W) * 1.6; n.vy += (H / 2 - n.y) * 0.02;
        n.x += Math.max(-cap, Math.min(cap, n.vx)); n.y += Math.max(-cap, Math.min(cap, n.vy));
      });
    }
    // fit positions into the drawing area (radii are not scaled)
    const pad = Math.max(...N.map((n) => n.r)) + 6;
    const minX = Math.min(...N.map((n) => n.x)), maxX = Math.max(...N.map((n) => n.x));
    const minY = Math.min(...N.map((n) => n.y)), maxY = Math.max(...N.map((n) => n.y));
    const s = Math.min((W - 2 * pad) / (maxX - minX || 1), (H - 2 * pad) / (maxY - minY || 1), 2.2);
    const ox = (W - (maxX - minX) * s) / 2, oy = (H - (maxY - minY) * s) / 2;
    N.forEach((n) => { n.x = ox + (n.x - minX) * s; n.y = oy + (n.y - minY) * s; });
  }

  const shortTitle = (t, n = 90) => (t.length > n ? t.slice(0, n - 1).trimEnd() + "…" : t);

  function draw(el, pubs, site, opts) {
    const small = el.clientWidth < 600;
    const W = small ? Math.max(300, Math.round(el.clientWidth - 16)) : 860;
    const H = small ? (opts.heightSmall || 330) : (opts.height || 480);
    const g = build(pubs, opts);
    if (!g.nodes.length) { el.innerHTML = '<p class="muted">Add keywords to publications to draw this graph.</p>'; return; }
    layout(g, W, H);
    const byId = Object.fromEntries(g.nodes.map((n) => [n.id, n]));
    const nb = {};
    g.links.forEach((l) => { (nb[l.s] = nb[l.s] || new Set()).add(l.t); (nb[l.t] = nb[l.t] || new Set()).add(l.s); });

    const lines = g.links.map((l, i) => {
      const a = byId[l.s], b = byId[l.t];
      return `<line class="link" data-i="${i}" x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}"/>`;
    }).join("");
    // draw keywords first so the small paper dots stay visible on top
    const order = g.nodes.slice().sort((a, b) => (a.kind === b.kind ? 0 : a.kind === "keyword" ? -1 : 1));
    const circles = order.map((n) => {
      const label = n.kind === "keyword"
        ? `${n.label}: ${n.papers.length} paper${n.papers.length > 1 ? "s" : ""}`
        : `${n.pub.title} (${n.pub.year})`;
      return `<g class="node ${n.kind}" data-id="${esc(n.id)}" tabindex="0" role="button" aria-label="${esc(label)}"><circle cx="${n.x.toFixed(1)}" cy="${n.y.toFixed(1)}" r="${n.r.toFixed(1)}"/></g>`;
    }).join("");

    el.innerHTML = `
      <svg class="network-svg paper-net" viewBox="0 0 ${W} ${H}" role="group" aria-label="Graph of my publications and their keywords. Larger circles are keywords shared by more papers.">
        <g>${lines}</g><g>${circles}</g>
      </svg>
      <div class="net-tip" role="status" aria-live="polite" hidden></div>
      <div class="net-foot">
        <div class="network-legend" aria-hidden="true">
          <span><i class="lg-keyword"></i>Keyword (larger = more papers)</span>
          <span><i class="lg-paper"></i>Publication</span>
        </div>
        <span class="small muted">${small ? "Tap a circle to see related papers" : "Hover over a circle to see related papers"}</span>
      </div>`;

    const svgEl = K.$("svg", el), tip = K.$(".net-tip", el);
    const lineEls = K.$$(".link", svgEl);
    let active = null;

    function show(id) {
      active = id;
      const n = byId[id], set = nb[id] || new Set();
      svgEl.classList.add("dim");
      K.$$(".node", svgEl).forEach((x) => x.classList.toggle("on", x.dataset.id === id || set.has(x.dataset.id)));
      lineEls.forEach((ln) => { const l = g.links[ln.dataset.i]; ln.classList.toggle("on", l.s === id || l.t === id); });
      if (n.kind === "keyword") {
        const ps = n.papers, max = 5;
        tip.innerHTML = `<div class="tip-head"># ${esc(n.label)}</div><div class="tip-sub">${ps.length} paper${ps.length > 1 ? "s" : ""} connected</div>
          <ul>${ps.slice(0, max).map((p) => `<li>${esc(shortTitle(p.title))} <span>(${p.year})</span></li>`).join("")}</ul>
          ${ps.length > max ? `<div class="tip-sub">+ ${ps.length - max} more</div>` : ""}`;
      } else {
        const p = n.pub;
        tip.innerHTML = `<div class="tip-head">${esc(p.title)}</div><div class="tip-sub"><em>${esc(p.venue)}</em> · ${p.year}</div>
          <div class="tip-kws">${p.keywords.map((k) => `<span>#${esc(k)}</span>`).join(" ")}</div>`;
      }
      tip.hidden = false;
      // position next to the node, kept inside the box
      const box = svgEl.getBoundingClientRect(), wrap = el.getBoundingClientRect();
      const sc = box.width / W;
      const nx = box.left - wrap.left + n.x * sc, ny = box.top - wrap.top + n.y * sc;
      const tw = tip.offsetWidth, th = tip.offsetHeight;
      let left = nx + n.r * sc + 12, top = ny - th / 2;
      if (left + tw > wrap.width - 8) left = nx - n.r * sc - 12 - tw;
      if (left < 8) left = Math.max(8, Math.min(wrap.width - tw - 8, nx - tw / 2));
      if (left === Math.max(8, Math.min(wrap.width - tw - 8, nx - tw / 2))) top = ny + n.r * sc + 10;
      top = Math.max(8, Math.min(top, wrap.height - th - 8));
      tip.style.left = left + "px"; tip.style.top = top + "px";
    }
    function hide() {
      active = null;
      svgEl.classList.remove("dim");
      K.$$(".on", svgEl).forEach((x) => x.classList.remove("on"));
      tip.hidden = true;
    }
    function go(id) {
      const n = byId[id];
      if (n.kind === "keyword") location.href = `publications.html?q=${encodeURIComponent(n.label)}`;
      else {
        const p = n.pub, url = p.url || (p.doi ? `https://doi.org/${p.doi}` : "");
        if (url) window.open(url, "_blank", "noopener"); else location.href = `publications.html#pub-${p.key}`;
      }
    }
    const touch = () => window.matchMedia && matchMedia("(hover: none)").matches;
    K.$$(".node", svgEl).forEach((node) => {
      const id = node.dataset.id;
      node.addEventListener("mouseenter", () => { if (!touch()) show(id); });
      node.addEventListener("mouseleave", () => { if (!touch()) hide(); });
      node.addEventListener("focus", () => show(id));
      node.addEventListener("blur", () => { if (!touch()) hide(); });
      node.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(id); } if (e.key === "Escape") { hide(); node.blur(); } });
      node.addEventListener("click", (e) => {
        e.stopPropagation();
        if (touch() && active !== id) { show(id); return; } // first tap = preview, second tap = open
        go(id);
      });
    });
    svgEl.addEventListener("click", () => hide());

    // text alternative
    const kws = g.nodes.filter((n) => n.kind === "keyword").sort((a, b) => b.papers.length - a.papers.length);
    el.insertAdjacentHTML("beforeend", `<ul class="sr-only">${kws.map((k) => `<li>${esc(k.label)}: ${k.papers.length} papers</li>`).join("")}</ul>`);
  }

  K.paperNetwork = (el, pubs, site, opts = {}) => {
    if (!el) return;
    let last = null;
    const render = () => {
      const key = el.clientWidth < 600 ? "s" + Math.round(el.clientWidth / 40) : "l";
      if (key === last) return;
      last = key;
      draw(el, pubs, site, opts);
    };
    render();
    let t;
    window.addEventListener("resize", () => { clearTimeout(t); t = setTimeout(render, 150); });
  };
})();
