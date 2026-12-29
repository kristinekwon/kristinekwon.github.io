/* ==========================================================================
   pages.js — renders each page from the data files.
   Which renderer runs is decided by <body data-page="...">.
   ========================================================================== */
(function () {
  "use strict";
  const K = window.K;
  const esc = K.esc;

  const pages = {};

  /* ------------------------------------------------------------------ HOME */
  pages.home = async (site) => {
    const [profile, news, pubs] = await Promise.all([K.load("data/profile.json"), (site.home || {}).showNews ? K.load("data/news.json") : Promise.resolve([]), K.publications()]);
    const h = site.home || {};

    // Hero: photo, name, short bio, icon links (data/site.json → home.heroLinks)
    const linkFor = (id) => {
      if (id === "email") return site.emails && site.emails.primary ? { url: `mailto:${site.emails.primary}`, label: "Email", id } : null;
      const l = (site.links || []).find((x) => x.id === id);
      return l && l.url ? l : null;
    };
    const heroLinks = (h.heroLinks || ["scholar", "linkedin", "email"]).map(linkFor).filter(Boolean);
    K.html(K.$("#hero"), `
      <img class="hero-photo" src="${esc(site.photo)}" alt="${esc(site.photoAlt)}" width="480" height="640" fetchpriority="high">
      <div>
        <h1>${esc(h.heroTitle || site.name)}</h1>
        <div class="bio">${profile.bio.map((p) => `<p class="lead">${esc(p).replace(/\*([^*]+)\*/g, "<em>$1</em>")}</p>`).join("")}</div>
        <ul class="icon-links">${heroLinks.map((l) => `<li><a href="${esc(l.url)}" ${l.id === "email" ? "" : 'target="_blank" rel="noopener"'} >${(l.id === "email" ? K.icon.mail : K.icon[l.id]) || K.icon.external}<span>${esc(l.label)}</span></a></li>`).join("")}</ul>
      </div>`);

    // Research Area network (papers <-> keywords)
    const netSection = K.$("#network-section");
    if (h.showNetwork === false) netSection.hidden = true;
    else {
      if (h.networkTitle) K.html(K.$("#work-title"), esc(h.networkTitle));
      const pills = K.$("#research-pills");
      if (h.researchPills && h.researchPills.length) K.html(pills, h.researchPills.map((p) => `<li>${esc(p)}</li>`).join(""));
      else pills.hidden = true;
      K.paperNetwork(K.$("#network"), pubs, site, { height: 420 });
    }

    // About (hidden unless home.showAbout is true)
    const about = K.$("#about");
    about.hidden = !(h.showAbout && profile.about);
    if (!about.hidden) {
      K.html(K.$("#about-title"), esc(profile.about.title || "About Me"));
      K.html(K.$("#about-text"), profile.about.paragraphs.map((p) => `<p>${esc(p)}</p>`).join(""));
      K.html(K.$("#about-timeline"), (profile.about.timeline || [])
        .map((t) => `<li><div class="years">${esc(t.years)}</div><div class="what">${esc(t.label)}</div><div class="muted small">${esc(t.place)}</div></li>`)
        .join(""));
    }

    // Selected publications
    const sel = K.$("#selected");
    const featured = pubs.filter((p) => p.featured);
    if (h.showSelectedPublications === false || !featured.length) sel.hidden = true;
    else {
      const list = K.$("#selected-list");
      K.html(list, featured.map((p) => K.renderPub(p, site, { compact: true })).join(""));
    }

    // News
    const newsBox = K.$("#news");
    newsBox.hidden = !(h.showNews && news.length);
    if (!newsBox.hidden) {
      const sorted = sortNews(news);
      const n = h.newsCount || 6;
      const list = K.$("#news-list");
      const render = (all) => K.html(list, (all ? sorted : sorted.slice(0, n)).map(newsItem).join(""));
      render(false);
      const more = K.$("#news-more");
      if (sorted.length > n) {
        more.hidden = false;
        more.addEventListener("click", () => {
          const all = more.getAttribute("aria-expanded") !== "true";
          render(all);
          more.setAttribute("aria-expanded", all);
          more.textContent = all ? "Show fewer" : `Show all (${sorted.length})`;
        });
        more.textContent = `Show all (${sorted.length})`;
      }
    }
  };

  function sortNews(news) {
    const yr = (d) => parseInt(String(d.date).slice(0, 4), 10) || 0;
    const mo = (d) => parseInt(String(d.date).split("-")[1], 10) || 0;
    // Newer year first; inside a year, items with months are ordered by month;
    // year-only items keep their order from news.json.
    return news.map((x, i) => ({ x, i })).sort((a, b) =>
      yr(b.x) - yr(a.x) || (mo(a.x) && mo(b.x) ? mo(b.x) - mo(a.x) : 0) || a.i - b.i
    ).map((o) => o.x);
  }
  function newsItem(n) {
    const text = n.link ? `${esc(n.text)} <a href="${esc(n.link)}" target="_blank" rel="noopener" aria-label="Read more: ${esc(n.text)}">${K.icon.external}</a>` : esc(n.text);
    return `<li><span class="news-date">${esc(K.fmtDate(n.date))}</span><div>${n.category ? `<span class="news-cat">${esc(n.category)}</span>` : ""}${text}</div></li>`;
  }

  /* -------------------------------------------------------------- RESEARCH */
  pages.research = async (site) => {
    const [r, pubs] = await Promise.all([K.load("data/research.json"), K.publications()]);
    K.html(K.$("#research-intro"), esc(r.intro || ""));

    const countFor = (t) => pubs.filter((p) => p.topics.includes(t)).length;
    K.html(K.$("#areas"), r.areas.map((a) => `
      <article class="card area-card" style="--c:${K.topicColor(a.topic)}">
        <h3><span class="chip-dot" aria-hidden="true"></span>${esc(a.title)}</h3>
        <p>${esc(a.summary)}</p>
        ${a.methods && a.methods.length ? `<div class="methods chips">${a.methods.map((m) => `<span class="tag">${esc(m)}</span>`).join("")}</div>` : ""}
        <p style="margin:1rem 0 0"><a class="link-more" href="publications.html?topic=${esc(a.topic)}">${countFor(a.topic)} publications →</a></p>
      </article>`).join(""));

    K.network(K.$("#network"), pubs, site, { minCooccur: 2, height: 540 });

    const statusClass = (s) => (/submit/i.test(s) ? "submitted" : /ongoing/i.test(s) ? "ongoing" : "");
    const cur = K.$("#current");
    if (!r.current || !r.current.length) cur.closest("section").hidden = true;
    else K.html(cur, r.current.map((w) => `
      <li class="work-item">
        <span class="status ${statusClass(w.status)}">${esc(w.status)}</span>
        <h3>${w.project ? `<a href="projects.html#${esc(w.project)}">${esc(w.title)}</a>` : esc(w.title)}</h3>
        <div class="small muted pub-authors">${esc(w.authors || "").replace(/\b(Kwon KN|Kwon N)\b/g, '<span class="me">$1</span>')}</div>
      </li>`).join(""));

    const byKey = Object.fromEntries(pubs.map((p) => [p.key, p]));
    const fnd = K.$("#findings");
    if (!r.findings || !r.findings.length) fnd.closest("section").hidden = true;
    else K.html(fnd, r.findings.map((f) => `
      <li class="finding" style="--c:${K.topicColor(f.topic)}">
        <span class="bar" aria-hidden="true"></span>
        <div>
          <p>${esc(f.finding)}</p>
          ${(f.pubs || []).map((k) => byKey[k]).filter(Boolean).map((p) =>
            `<div class="small muted">${p.url || p.doi ? `<a href="${esc(p.url || "https://doi.org/" + p.doi)}" target="_blank" rel="noopener">${esc(p.title)}</a>` : esc(p.title)} · <em>${esc(p.venue)}</em> (${p.year})</div>`).join("")}
        </div>
      </li>`).join(""));
  };

  /* ---------------------------------------------------------- PUBLICATIONS */
  pages.publications = async (site) => {
    const pubs = await K.publications();
    const params = new URLSearchParams(location.search);
    const types = site.publicationTypes || [];
    // type: one selected pill, or "" = everything. q: keyword sent from the Home graph (no search box).
    const state = { type: params.get("type") || "", q: params.get("q") || "" };

    K.html(K.$("#pub-toolbar"), `
      <div class="type-pills" role="group" aria-label="Publication type">
        <button type="button" class="type-pill" data-type="" aria-pressed="${!state.type}">All</button>
        ${types.map((t) => `<button type="button" class="type-pill" data-type="${esc(t.id)}" aria-pressed="${state.type === t.id}">${esc(t.label)}</button>`).join("")}
      </div>`);

    const listEl = K.$("#pub-list");
    const statusEl = K.$("#pub-status");
    const matchesQ = (p) => !state.q || [p.title, p.venue, p.keywords.join(" ")].join(" ").toLowerCase().includes(state.q.toLowerCase());

    function apply() {
      const shown = pubs.filter((p) => (!state.type || p.pubtype === state.type) && matchesQ(p));
      const years = [...new Set(shown.map((p) => p.year))];
      const typeLabel = (types.find((t) => t.id === state.type) || {}).label || "";
      K.html(listEl, shown.length
        ? years.map((y) => `
            <section class="year-group" aria-labelledby="y-${y}">
              <h2 class="year-heading" id="y-${y}">${y}</h2>
              <ul class="pub-list pub-compact">${shown.filter((p) => p.year === y).map((p) => K.renderPub(p, site, { compact: true, venueOnly: true })).join("")}</ul>
            </section>`).join("")
        : `<p class="empty-state">No ${esc(typeLabel.toLowerCase() || "publications")} yet.</p>`);
      statusEl.innerHTML = state.q
        ? `Keyword: <strong>${esc(state.q)}</strong> · ${shown.length} ${shown.length === 1 ? "item" : "items"} <button type="button" class="link-btn" id="clear-q">Show all</button>`
        : "";
      statusEl.hidden = !state.q;
      const clear = K.$("#clear-q");
      if (clear) clear.addEventListener("click", () => { state.q = ""; apply(); });

      const qs = new URLSearchParams();
      if (state.type) qs.set("type", state.type);
      if (state.q) qs.set("q", state.q);
      history.replaceState(null, "", location.pathname + (qs.toString() ? "?" + qs : ""));
    }

    K.$$("[data-type]").forEach((b) => b.addEventListener("click", () => {
      state.type = b.dataset.type;   // "" = All
      K.$$("[data-type]").forEach((x) => x.setAttribute("aria-pressed", x.dataset.type === state.type));
      apply();
    }));
    apply();
  };

  /* -------------------------------------------------------------- PROJECTS */
  pages.projects = async (site) => {
    const [projects, pubs] = await Promise.all([K.load("data/projects.json"), K.publications()]);
    const byKey = Object.fromEntries(pubs.map((p) => [p.key, p]));
    const render = (p) => {
      const rows = [];
      if (p.methods && p.methods.length) rows.push(["Methods", p.methods.map(esc).join(" · ")]);
      if (p.outputs) rows.push(["Outputs", esc(p.outputs)]);
      if (p.people && p.people.length) rows.push(["Collaborators", p.people.map(esc).join("; ")]);
      if (p.funder) rows.push(["Funding", esc(p.funder)]);
      const rel = (p.pubs || []).map((k) => byKey[k]).filter(Boolean);
      if (rel.length) rows.push(["Related work", `<ul class="related">${rel.map((r) => `<li>${r.url || r.doi ? `<a href="${esc(r.url || "https://doi.org/" + r.doi)}" target="_blank" rel="noopener">${esc(r.title)}</a>` : esc(r.title)} <span class="muted small">(${esc(r.venue)}, ${r.year})</span></li>`).join("")}</ul>`]);
      if (p.links && p.links.length) rows.push(["Links", p.links.map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)}</a>`).join(" · ")]);
      return `
        <article class="project" id="${esc(p.id)}">
          <div class="project-side">
            <div class="period">${esc(p.period)}</div>
            <div>${esc(p.organization)}</div>
            <div>${esc(p.location || "")}</div>
          </div>
          <div>
            <h3>${esc(p.title)}</h3>
            <div class="chips" style="margin-bottom:.6rem">${(p.topics || []).map((t) => `<span class="tag tag-topic" style="--c:${K.topicColor(t)}">${esc(K.topicLabel(site, t))}</span>`).join("")}</div>
            ${p.role ? `<div class="small muted">${esc(p.role)}</div>` : ""}
            ${p.background ? `<p style="margin:.5rem 0 0">${esc(p.background)}</p>` : ""}
            ${p.image ? `<img src="${esc(p.image)}" alt="${esc(p.imageAlt || "")}" loading="lazy" style="margin-top:1rem;border-radius:8px">` : ""}
            ${rows.length ? `<dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl>` : ""}
          </div>
        </article>`;
    };
    const ongoing = projects.filter((p) => p.status === "ongoing");
    const done = projects.filter((p) => p.status !== "ongoing");
    K.html(K.$("#projects-ongoing"), ongoing.map(render).join(""));
    K.html(K.$("#projects-done"), done.map(render).join(""));
    if (!ongoing.length) K.$("#projects-ongoing").closest("section").hidden = true;
    if (!done.length) K.$("#projects-done").closest("section").hidden = true;
    if (location.hash) { const el = document.getElementById(location.hash.slice(1)); if (el) el.scrollIntoView(); }
  };

  /* -------------------------------------------------------------- TEACHING */
  pages.teaching = async () => {
    const t = await K.load("data/teaching.json");
    if (t.intro) K.html(K.$("#teaching-intro"), esc(t.intro));
    const groups = {};
    t.courses.forEach((c) => (groups[c.institution] = groups[c.institution] || []).push(c));
    K.html(K.$("#courses"), Object.entries(groups).map(([inst, cs]) => `
      <h3 class="cv-sub">${esc(inst)}</h3>
      <ul class="pub-list">${cs.map((c) => `
        <li class="course">
          <div class="term">${esc(c.term)}</div>
          <div><h3>${c.code ? `${esc(c.code)} · ` : ""}${esc(c.title)}</h3>
          <div class="small muted">${esc(c.role)}${c.instructor ? `, with ${esc(c.instructor)}` : ""}</div>
          ${c.materials ? `<div class="small"><a href="${esc(c.materials)}">Course materials</a></div>` : ""}</div>
        </li>`).join("")}</ul>`).join(""));
    const simple = (id, items) => {
      const sec = K.$(id);
      if (!items || !items.length) { sec.hidden = true; return; }
      K.html(K.$("ul", sec), items.map((w) => `<li class="course"><div class="term">${esc(w.date || "")}</div><div><h3>${w.url ? `<a href="${esc(w.url)}">${esc(w.title)}</a>` : esc(w.title)}</h3><div class="small muted">${esc(w.description || "")}</div></div></li>`).join(""));
    };
    simple("#workshops", t.workshops);
    simple("#resources", t.resources);
  };

  /* -------------------------------------------------------------------- CV */
  pages.cv = async (site) => {
    const cvp = site.cvPage || {};
    if (site.cv) K.html(K.$("#cv-download"), `<a class="btn btn-primary btn-lg" href="${esc(site.cv)}" download>${K.icon.download} Download CV PDF</a>`);
    if (site.cv && cvp.showPdfViewer) K.html(K.$("#cv-viewer"), `<iframe class="cv-frame" src="${esc(site.cv)}#view=FitH" title="CV (PDF)"></iframe>`);
    if (!cvp.showDetails) return;   // detailed CV from data/cv.json is kept but hidden (site.json → cvPage.showDetails)
    const [cv, pubs, projects, teaching] = await Promise.all([K.load("data/cv.json"), K.publications(), K.load("data/projects.json"), K.load("data/teaching.json")]);
    K.$("#cv-body").hidden = false;

    const row = (when, what) => `<div class="cv-row"><div class="when">${when}</div><div class="what">${what}</div></div>`;
    const section = (title, body) => (body ? `<section class="cv-section"><h2>${title}</h2>${body}</section>` : "");
    const cite = (p) => `${K.formatAuthors(p.authors)} (${p.year}). ${p.url || p.doi ? `<a href="${esc(p.url || "https://doi.org/" + p.doi)}" target="_blank" rel="noopener">${esc(p.title)}</a>` : esc(p.title)}. <em>${esc(p.venue)}</em>${p.volume ? `, ${esc(p.volume)}${p.number ? `(${esc(p.number)})` : ""}` : ""}${p.pages ? `, ${esc(p.pages)}` : ""}.`;
    const peer = pubs.filter((p) => p.pubtype === "peer-reviewed");
    const briefs = pubs.filter((p) => p.pubtype === "policy-brief");

    let html = "";
    if (cv.summary) html += section("Summary", `<p>${esc(cv.summary)}</p>`);
    html += section("Education", cv.education.map((e) => row(esc(e.years), `<strong>${esc(e.degree)}</strong>, ${esc(e.institution)}${e.detail ? `<div class="small muted">${esc(e.detail)}</div>` : ""}`)).join(""));
    html += section("Publications",
      (peer.length ? `<h3 class="cv-sub">Peer-reviewed</h3><ol class="cv-pubs" reversed>${peer.map((p) => `<li>${cite(p)}</li>`).join("")}</ol>` : "") +
      (briefs.length ? `<h3 class="cv-sub">Policy briefs</h3><ol class="cv-pubs" reversed>${briefs.map((p) => `<li>${cite(p)}</li>`).join("")}</ol>` : "") +
      `<p class="small"><a href="publications.html">Search and filter all publications →</a></p>`);
    html += section("Research Experience", projects.map((p) => row(esc(p.period), `<strong>${esc(p.title)}</strong><div class="small muted">${esc(p.organization)} · ${esc(p.role || "")}${p.people && p.people.length ? ` · ${esc(p.people.join("; "))}` : ""}</div>`)).join(""));
    html += section("Teaching Experience", teaching.courses.map((c) => row(esc(c.term), `<strong>${c.code ? esc(c.code) + " " : ""}${esc(c.title)}</strong> <span class="small muted">(${esc(c.role)}${c.instructor ? `, ${esc(c.instructor)}` : ""}) · ${esc(c.institution)}</span>`)).join(""));
    html += section("Presentations", (cv.presentations || []).map((p) => row(esc(p.date || p.year), `${esc(p.authors)} “${esc(p.title)}.” <em>${esc(p.venue)}</em>. ${esc(p.type)}. ${esc(p.place)}.`)).join(""));
    html += section("Awards &amp; Scholarships", (cv.awards || []).map((a) => row(esc(a.year), `<strong>${esc(a.title)}</strong><div class="small muted">${esc(a.org)}</div>`)).join(""));
    html += section("Grants", (cv.grants || []).map((g) => row(esc(g.year), `<strong>${esc(g.title)}</strong><div class="small muted">${esc(g.org || "")}</div>`)).join(""));
    html += section("Academic Service", (cv.service || []).map((s) => row(esc(s.label), esc(s.text))).join(""));
    html += section("Professional Affiliations", (cv.affiliations || []).map((s) => row(esc(s.years), esc(s.text))).join(""));
    html += section("Leadership &amp; Volunteering", (cv.leadership || []).map((s) => row(esc(s.years), esc(s.text))).join(""));
    html += section("Industry Experience", (cv.industry || []).map((s) => row(esc(s.years), esc(s.text))).join(""));
    html += section("Skills", (cv.skills || []).map((s) => row(esc(s.label), esc(s.text))).join(""));
    K.html(K.$("#cv-body"), html);
  };

  /* --------------------------------------------------------------- CONTACT */
  pages.contact = async (site) => {
    const profile = await K.load("data/profile.json");
    if (profile.collaboration) K.html(K.$("#collab"), esc(profile.collaboration));
    const items = [];
    if (site.emails.primary) items.push(`<li>${K.icon.mail}<div><a href="mailto:${esc(site.emails.primary)}">${esc(site.emails.primary)}</a><div class="small muted">University (preferred)</div></div></li>`);
    if (site.emails.personal) items.push(`<li>${K.icon.mail}<div><a href="mailto:${esc(site.emails.personal)}">${esc(site.emails.personal)}</a><div class="small muted">Personal</div></div></li>`);
    if ((site.contactPage || {}).showAffiliation) items.push(`<li>${K.icon.building}<div>${esc(site.position)}<br>${esc(site.department || "")}<br>${esc(site.affiliation)}</div></li>`);
    if (site.address && site.address.show) items.push(`<li>${K.icon.pin}<div>${site.address.lines.map(esc).join("<br>")}</div></li>`);
    K.html(K.$("#contact-list"), items.join(""));
    if ((site.contactPage || {}).showProfiles) { K.$("#contact-profiles").hidden = false; K.html(K.$("#contact-links"), K.profileLinks(site, { includeEmail: false })); }

    const cfg = site.contactForm || {};
    const form = K.$("#contact-form");
    if (!cfg.enabled) { K.$("#form-card").hidden = true; return; }
    const note = K.$("#form-note");
    if (cfg.provider === "mailto" || !cfg.endpoint) {
      note.hidden = true;
    } else {
      note.textContent = "Your message will be delivered to my university inbox.";
    }
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const msg = K.$("#form-msg");
      if (!form.checkValidity()) { form.reportValidity(); return; }
      const data = Object.fromEntries(new FormData(form));
      if (data._gotcha) return; // spam honeypot
      if (cfg.provider === "mailto" || !cfg.endpoint) {
        const subject = `Website message from ${data.name}`;
        const body = `${data.message}\n\n— ${data.name} (${data.email})`;
        location.href = `mailto:${cfg.to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
        msg.className = "form-msg ok";
        msg.textContent = "Your email app should open with the message ready to send. If nothing happens, email " + cfg.to + " directly.";
        return;
      }
      const btn = K.$("button[type=submit]", form);
      btn.disabled = true;
      try {
        const res = await fetch(cfg.endpoint, { method: "POST", headers: { Accept: "application/json" }, body: new FormData(form) });
        if (!res.ok) throw new Error(res.status);
        form.reset();
        msg.className = "form-msg ok";
        msg.textContent = "Thank you! Your message has been sent.";
      } catch (err) {
        msg.className = "form-msg err";
        msg.textContent = `Sorry, the message could not be sent. Please email ${cfg.to} directly.`;
      } finally { btn.disabled = false; }
    });
  };

  /* ------------------------------------------------------------------ BOOT */
  document.addEventListener("DOMContentLoaded", async () => {
    try {
      const site = await K.site();
      const page = K.layout(site);
      if (pages[page]) await pages[page](site);
    } catch (err) {
      K.fail(K.$("main"), err);
    }
  });
})();
