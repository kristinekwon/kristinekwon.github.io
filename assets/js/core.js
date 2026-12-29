/* ==========================================================================
   core.js — shared helpers: data loading, header/footer, BibTeX parsing,
   publication rendering. Content lives in /data; do not hard-code it here.
   ========================================================================== */
(function () {
  "use strict";

  const K = (window.K = {});

  /* ---------- tiny DOM helpers ---------- */
  K.$ = (sel, root = document) => root.querySelector(sel);
  K.$$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  K.esc = (s) =>
    String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  K.html = (el, markup) => { if (el) el.innerHTML = markup; return el; };

  /* ---------- data loading ---------- */
  const cache = {};
  K.load = (path, type = "json") => {
    if (!cache[path]) {
      cache[path] = fetch(path, { cache: "no-cache" }).then((r) => {
        if (!r.ok) throw new Error(`Could not load ${path} (${r.status})`);
        return type === "json" ? r.json() : r.text();
      });
    }
    return cache[path];
  };
  K.site = () => K.load("data/site.json");
  K.publications = () =>
    Promise.all([K.load("data/publications.bib", "text"), K.site()]).then(([bib, site]) =>
      K.sortPubs(K.parseBibTeX(bib).map((e) => K.toPub(e, site)))
    );

  /* ---------- icons (inline SVG, currentColor) ---------- */
  const svg = (d, size = 16) =>
    `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${d}</svg>`;
  K.icon = {
    mail: svg('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>'),
    scholar: svg('<path d="M12 4 2 9l10 5 10-5-10-5Z"/><path d="M6 11.5V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-4.5"/>'),
    orcid: svg('<circle cx="12" cy="12" r="9"/><path d="M9 8.5v7"/><path d="M12.5 8.5h1.8a3.5 3.5 0 0 1 0 7h-1.8z"/>'),
    linkedin: svg('<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 10v6M8 7.5v.01M12 16v-6M12 13c0-2 1.2-3 2.5-3S17 11 17 13v3"/>'),
    researchgate: svg('<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M9 16V8h2.5a2 2 0 0 1 0 4H9m2.5 0L14 16"/>'),
    github: svg('<path d="M9 19c-4 1.3-4-2-6-2.5M15 21v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.2 4.2 0 0 0-.1-3.2s-1-.3-3.4 1.3a11.6 11.6 0 0 0-6.2 0C6.6 2.8 5.6 3.1 5.6 3.1a4.2 4.2 0 0 0-.1 3.2A4.6 4.6 0 0 0 4.2 9.5c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21"/>'),
    download: svg('<path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14"/>'),
    external: svg('<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>', 13),
    search: svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>', 18),
    menu: svg('<path d="M4 7h16M4 12h16M4 17h16"/>', 20),
    copy: svg('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a1 1 0 0 1 1-1h10"/>', 13),
    building: svg('<path d="M4 21V5l8-2 8 2v16M9 21v-4h6v4M8 8h.01M12 8h.01M16 8h.01M8 12h.01M12 12h.01M16 12h.01"/>'),
    pin: svg('<path d="M12 21s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12Z"/><circle cx="12" cy="9" r="2.5"/>'),
    star: '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/></svg>',
  };

  /* ---------- topics ---------- */
  K.topicColor = (id) =>
    getComputedStyle(document.documentElement).getPropertyValue(`--topic-${id}`).trim() || "#4275C2";
  K.topicLabel = (site, id) => ((site.topics || []).find((t) => t.id === id) || { label: id }).label;

  /* ---------- profile links ---------- */
  K.profileLinks = (site, { includeEmail = true } = {}) => {
    const items = [];
    if (includeEmail && site.emails && site.emails.primary)
      items.push(`<li><a href="mailto:${K.esc(site.emails.primary)}">${K.icon.mail}<span>Email</span></a></li>`);
    (site.links || [])
      .filter((l) => l.url)
      .forEach((l) =>
        items.push(`<li><a href="${K.esc(l.url)}" target="_blank" rel="noopener">${K.icon[l.id] || K.icon.external}<span>${K.esc(l.label)}</span></a></li>`)
      );
    return `<ul class="profile-links">${items.join("")}</ul>`;
  };

  /* ---------- header & footer (shared on every page) ---------- */
  K.layout = (site) => {
    const page = document.body.dataset.page;
    const current = (location.pathname.split("/").pop() || "index.html").replace(/\.html$/, "") || "index";
    const navItems = site.nav.filter((n) => n.enabled);

    // Hidden (disabled) page: keep it out of search engines and show a notice.
    const me = site.nav.find((n) => n.href.replace(/\.html$/, "") === current);
    if (me && !me.enabled) {
      const m = document.createElement("meta");
      m.name = "robots"; m.content = "noindex";
      document.head.appendChild(m);
      const main = K.$("main");
      if (main) main.insertAdjacentHTML("afterbegin", `<div class="container"><p class="notice" style="margin-top:1.5rem">This page is hidden from the menu (draft). Enable it in <code>data/site.json → nav</code>.</p></div>`);
    }

    const header = K.$("#site-header");
    if (header) {
      header.className = "site-header";
      header.innerHTML = `
        <div class="container">
          <a class="brand" href="index.html">${K.esc(site.name)}</a>
          <button class="nav-toggle" aria-expanded="false" aria-controls="site-nav" aria-label="Open menu">${K.icon.menu}</button>
          <nav class="site-nav" id="site-nav" aria-label="Main">
            <ul class="nav-list">
              ${navItems
                .map((n) => {
                  const slug = n.href.replace(/\.html$/, "");
                  const active = slug === current || (current === "index" && slug === "index") ? ' aria-current="page"' : "";
                  return `<li><a href="${n.href}"${active}>${K.esc(n.label)}</a></li>`;
                })
                .join("")}
            </ul>
          </nav>
        </div>`;
      const btn = K.$(".nav-toggle", header);
      const nav = K.$(".site-nav", header);
      btn.addEventListener("click", () => {
        const open = nav.classList.toggle("open");
        btn.setAttribute("aria-expanded", open);
        btn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
      });
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && nav.classList.contains("open")) { nav.classList.remove("open"); btn.setAttribute("aria-expanded", "false"); btn.focus(); }
      });
    }

    const footer = K.$("#site-footer");
    if (footer) {
      footer.className = "site-footer";
      footer.innerHTML = `
        <div class="container">
          <div>© ${K.esc(site.name)}</div>
          ${site.footer && site.footer.lastUpdated ? `<div>Last Updated ${K.esc(site.footer.lastUpdated)}</div>` : ""}
          ${site.footer && site.footer.showLinks ? K.profileLinks(site) : ""}
        </div>`;
    }
    return page;
  };

  /* ---------- BibTeX parsing ---------- */
  K.parseBibTeX = (src) => {
    // drop full-line comments (lines starting with %)
    src = src.split(/\r?\n/).filter((l) => !/^\s*%/.test(l)).join("\n");
    const out = [];
    let i = 0;
    const n = src.length;
    const ws = () => { while (i < n && /\s/.test(src[i])) i++; };
    while (i < n) {
      const at = src.indexOf("@", i);
      if (at < 0) break;
      i = at + 1;
      let type = "";
      while (i < n && /[A-Za-z]/.test(src[i])) type += src[i++];
      ws();
      if (src[i] !== "{" && src[i] !== "(") continue;
      const close = src[i] === "{" ? "}" : ")";
      i++;
      type = type.toLowerCase();
      if (["comment", "string", "preamble"].includes(type)) {
        let depth = 1;
        while (i < n && depth > 0) { if (src[i] === "{") depth++; else if (src[i] === "}") depth--; i++; }
        continue;
      }
      const ks = i;
      while (i < n && src[i] !== ",") i++;
      const key = src.slice(ks, i).trim();
      i++;
      const fields = {};
      while (i < n) {
        while (i < n && /[\s,]/.test(src[i])) i++;
        if (src[i] === close || i >= n) { i++; break; }
        const fs = i;
        while (i < n && /[^=\s]/.test(src[i])) i++;
        const name = src.slice(fs, i).trim().toLowerCase();
        ws();
        if (src[i] !== "=") { while (i < n && src[i] !== "," && src[i] !== close) i++; continue; }
        i++; ws();
        let val = "";
        if (src[i] === "{") {
          let depth = 0; const s = i;
          do { if (src[i] === "{") depth++; else if (src[i] === "}") depth--; i++; } while (i < n && depth > 0);
          val = src.slice(s + 1, i - 1);
        } else if (src[i] === '"') {
          i++; const s = i; let depth = 0;
          while (i < n && !(src[i] === '"' && depth === 0)) { if (src[i] === "{") depth++; if (src[i] === "}") depth--; i++; }
          val = src.slice(s, i); i++;
        } else {
          const s = i;
          while (i < n && /[^,\s})]/.test(src[i])) i++;
          val = src.slice(s, i);
        }
        fields[name] = val.replace(/\s+/g, " ").trim();
      }
      if (key) out.push({ type, key, fields });
    }
    return out;
  };

  // LaTeX-ish text -> plain text
  K.cleanTeX = (s) =>
    String(s || "")
      .replace(/---/g, "—").replace(/--/g, "–")
      .replace(/``/g, "“").replace(/''/g, "”")
      .replace(/\\&/g, "&").replace(/\\%/g, "%").replace(/\\_/g, "_").replace(/\\\$/g, "$")
      .replace(/\\textit\{([^}]*)\}|\\emph\{([^}]*)\}/g, "$1$2")
      .replace(/[{}]/g, "")
      .trim();

  const HANGUL = /[ㄱ-힝]/;
  const initials = (first) =>
    first.replace(/\./g, " ").split(/[\s-]+/).filter(Boolean)
      .map((p) => (p.length <= 3 && p === p.toUpperCase() ? p : p[0].toUpperCase())).join("");

  K.parseAuthors = (str, aliases) => {
    const norm = (s) => s.replace(/\s+/g, " ").trim().toLowerCase();
    const al = (aliases || []).map(norm);
    return String(str || "").split(/\s+and\s+/i).map((raw) => {
      raw = K.cleanTeX(raw);
      let last, first;
      if (raw.includes(",")) { [last, first] = raw.split(",").map((s) => s.trim()); }
      else if (HANGUL.test(raw)) { last = raw; first = ""; }
      else { const parts = raw.split(" "); last = parts.pop(); first = parts.join(" "); }
      const display = first ? `${last} ${initials(first)}` : last;
      const full = first ? `${last}, ${first}` : last;
      return { display, full, me: al.includes(norm(full)) || al.includes(norm(raw)) };
    });
  };

  K.formatAuthors = (authors, q) => {
    const parts = authors.map((a) => {
      const t = K.mark(a.display, q);
      return a.me ? `<span class="me">${t}</span>` : t;
    });
    if (parts.length <= 1) return parts.join("");
    return parts.slice(0, -1).join(", ") + ", & " + parts[parts.length - 1];
  };

  const CUSTOM_FIELDS = ["pubtype", "topics", "featured", "titleen", "network"];
  K.toBibTeX = (e) => {
    const keys = Object.keys(e.fields).filter((f) => !CUSTOM_FIELDS.includes(f));
    const w = Math.max(...keys.map((k) => k.length));
    return `@${e.type}{${e.key},\n` + keys.map((k) => `  ${k.padEnd(w)} = {${e.fields[k]}}`).join(",\n") + "\n}";
  };

  K.toPub = (e, site) => {
    const f = e.fields;
    const list = (s, sep) => String(s || "").split(sep).map((x) => x.trim()).filter(Boolean);
    return {
      key: e.key,
      type: e.type,
      title: K.cleanTeX(f.title),
      titleEn: K.cleanTeX(f.titleen),
      authors: K.parseAuthors(f.author, site.authorAliases),
      year: parseInt(f.year, 10) || 0,
      month: parseInt(f.month, 10) || 0,
      venue: K.cleanTeX(f.journal || f.booktitle || f.institution || f.publisher || ""),
      volume: f.volume || "", number: f.number || "", pages: K.cleanTeX(f.pages),
      doi: f.doi || "", url: f.url || "",
      abstract: K.cleanTeX(f.abstract),
      note: K.cleanTeX(f.note),
      pubtype: f.pubtype || (e.type === "techreport" ? "policy-brief" : "peer-reviewed"),
      topics: list(f.topics, ","),
      keywords: list(f.keywords, /[;,]/),
      featured: /^(true|yes|1)$/i.test(f.featured || ""),
      inNetwork: !/^(false|no|0)$/i.test(f.network || ""),
      bibtex: K.toBibTeX(e),
    };
  };

  K.sortPubs = (pubs) =>
    pubs.slice().sort((a, b) => b.year - a.year || b.month - a.month || (b.featured - a.featured) || a.title.localeCompare(b.title));

  /* ---------- search highlight ---------- */
  K.mark = (text, q) => {
    const safe = K.esc(text);
    if (!q) return safe;
    const terms = q.trim().split(/\s+/).filter((t) => t.length > 1).map((t) => K.esc(t).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    if (!terms.length) return safe;
    return safe.replace(new RegExp(`(${terms.join("|")})`, "gi"), "<mark>$1</mark>");
  };

  /* ---------- publication item ---------- */
  K.renderPub = (p, site, { q = "", compact = false, showTopics = true, venueOnly = false } = {}) => {
    const link = p.url || (p.doi ? `https://doi.org/${p.doi}` : "");
    const title = link
      ? `<a href="${K.esc(link)}" target="_blank" rel="noopener">${K.mark(p.title, q)}</a>`
      : K.mark(p.title, q);
    let venue = `<em>${K.mark(p.venue, q)}</em>`;
    if (venueOnly) { /* journal / publisher name only */ }
    else {
    if (p.volume) venue += `, ${K.esc(p.volume)}${p.number ? `(${K.esc(p.number)})` : ""}`;
    if (p.pages) venue += `, ${K.esc(p.pages)}`;
    venue += ` (${p.year})`;
    if (p.note) venue += ` · ${K.esc(p.note)}`;
    }

    const meta = [];
    if (p.featured && !compact) meta.push(`<span class="badge-featured">${K.icon.star} Selected</span>`);
    if (!compact) {
      if (p.doi) meta.push(`<a class="btn btn-ghost btn-sm" href="https://doi.org/${K.esc(p.doi)}" target="_blank" rel="noopener">DOI</a>`);
      if (link) meta.push(`<a class="btn btn-ghost btn-sm" href="${K.esc(link)}" target="_blank" rel="noopener">${p.pubtype === "policy-brief" ? "Read brief" : "Article"} ${K.icon.external}</a>`);
      if (p.abstract) meta.push(`<button class="btn btn-ghost btn-sm" type="button" data-abstract="${K.esc(p.key)}" aria-expanded="false" aria-controls="abs-${K.esc(p.key)}">Abstract</button>`);
      meta.push(`<button class="btn btn-ghost btn-sm" type="button" data-bibtex="${K.esc(p.key)}">${K.icon.copy} BibTeX</button>`);
      if (showTopics) p.topics.forEach((t) => meta.push(`<span class="tag tag-topic" style="--c:${K.topicColor(t)}">${K.esc(K.topicLabel(site, t))}</span>`));
    }
    return `
      <li class="pub${p.featured && !compact ? " featured" : ""}" id="pub-${K.esc(p.key)}">
        <div class="pub-title">${title}</div>
        ${p.titleEn ? `<div class="pub-alt-title">${K.mark(p.titleEn, q)}</div>` : ""}
        <div class="pub-authors">${K.formatAuthors(p.authors, q)}</div>
        <div class="pub-venue">${venue}</div>
        ${meta.length ? `<div class="pub-meta">${meta.join("")}</div>` : ""}
        ${p.abstract && !compact ? `<div class="pub-abstract" id="abs-${K.esc(p.key)}" hidden>${K.mark(p.abstract, q)}</div>` : ""}
      </li>`;
  };

  // Delegated handlers for Abstract / BibTeX buttons
  K.bindPubActions = (root, pubs) => {
    root.addEventListener("click", (e) => {
      const abs = e.target.closest("[data-abstract]");
      if (abs) {
        const box = document.getElementById(`abs-${abs.dataset.abstract}`);
        const open = box.hidden;
        box.hidden = !open;
        abs.setAttribute("aria-expanded", open);
        return;
      }
      const bib = e.target.closest("[data-bibtex]");
      if (bib) {
        const p = pubs.find((x) => x.key === bib.dataset.bibtex);
        if (p) K.copy(p.bibtex, "BibTeX copied to clipboard");
      }
    });
  };

  K.copy = (text, msg) => {
    const done = () => K.toast(msg || "Copied");
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done, () => fallback());
    } else fallback();
    function fallback() {
      const ta = document.createElement("textarea");
      ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); done(); } catch (_) { K.toast("Copy failed"); }
      ta.remove();
    }
  };

  K.download = (filename, text, type = "text/plain") => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  K.toast = (msg) => {
    const t = document.createElement("div");
    t.className = "toast"; t.setAttribute("role", "status"); t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2200);
  };

  /* ---------- dates ---------- */
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  K.fmtDate = (d) => {
    const [y, m] = String(d).split("-");
    return m ? `${MONTHS[parseInt(m, 10) - 1]} ${y}` : y;
  };
  K.dateKey = (d) => { const [y, m] = String(d).split("-"); return (parseInt(y, 10) || 0) * 100 + (parseInt(m, 10) || 0); };

  K.fail = (el, err) => {
    console.error(err);
    if (el) el.innerHTML = `<div class="container"><p class="empty-state">Content could not be loaded. If you opened the file directly, run a local server (see README).<br><small>${K.esc(err.message)}</small></p></div>`;
  };
})();
