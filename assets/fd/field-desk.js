(function () {
  "use strict";
  var body = document.body;
  if (!body || !body.classList.contains("gd")) return;

  var CFG = {
    site: body.getAttribute("data-gd-site") || "golden-retriever-zone",
    template: body.getAttribute("data-gd-template") || "field-desk",
    version: body.getAttribute("data-gd-template-version") || "1.0.0",
    pageType: body.getAttribute("data-gd-page") || "page",
    contentId: body.getAttribute("data-gd-content") || location.pathname,
    env: /(^|\.)github\.io$/.test(location.hostname) ? "production" : "test"
  };
  var debug = /[?&]gd_debug=1/.test(location.search);
  var seen = Object.create(null);
  var counts = Object.create(null);
  var windowStart = Date.now();

  function consentOk() {
    try {
      if (window.aiosConsent && window.aiosConsent.analytics === false) return false;
      if (localStorage.getItem("gd-consent") === "no") return false;
    } catch (e) {}
    return true;
  }

  function deviceCategory() {
    var w = window.innerWidth || 0;
    if (w < 600) return "mobile";
    if (w < 1024) return "tablet";
    return "desktop";
  }

  function trafficSource() {
    try {
      var u = new URL(location.href);
      var s = u.searchParams.get("utm_source");
      if (s) return s.slice(0, 40).toLowerCase();
    } catch (e) {}
    if (!document.referrer) return "direct";
    try {
      var h = new URL(document.referrer).hostname.replace(/^www\./, "");
      if (/google\./.test(h)) return "google";
      if (/bing\./.test(h)) return "bing";
      if (/reddit\./.test(h)) return "reddit";
      return h.slice(0, 40);
    } catch (e) {
      return "referral";
    }
  }

  var source = trafficSource();

  function track(name, data) {
    if (!consentOk()) return;
    var now = Date.now();
    if (now - windowStart > 60000) {
      counts = Object.create(null);
      windowStart = now;
    }
    counts[name] = (counts[name] || 0) + 1;
    if (counts[name] > 40) return;
    var payload = {
      site_id: CFG.site,
      template_id: CFG.template,
      template_version: CFG.version,
      page_type: CFG.pageType,
      content_id: String(CFG.contentId).slice(0, 160),
      device_category: deviceCategory(),
      traffic_source: source,
      environment: CFG.env,
      schema_version: 1
    };
    if (data) {
      for (var k in data) {
        if (!Object.prototype.hasOwnProperty.call(data, k)) continue;
        var v = data[k];
        if (v === null || v === undefined) continue;
        if (typeof v === "string") v = v.slice(0, 120);
        if (typeof v === "number") v = Math.round(v * 100) / 100;
        if (typeof v === "boolean") v = v ? 1 : 0;
        payload[k] = v;
      }
    }
    payload.event = name;
    try {
      (window.dataLayer = window.dataLayer || []).push(payload);
      if (window.gtag && CFG.env === "production") window.gtag("event", name, payload);
      document.dispatchEvent(new CustomEvent("aios:event", { detail: payload }));
    } catch (e) {}
    if (debug) console.info("[gd]", name, payload);
  }

  function el(tag, attrs, html) {
    var n = document.createElement(tag);
    if (attrs) for (var k in attrs) if (attrs.hasOwnProperty(k)) n.setAttribute(k, attrs[k]);
    if (html != null) n.innerHTML = html;
    return n;
  }

  function text(s) {
    var d = document.createElement("div");
    d.textContent = s == null ? "" : String(s);
    return d.innerHTML;
  }

  function slug(s) {
    return String(s || "section")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "section";
  }

  /* progress bar */
  var bar = el("div", { class: "gd-progress", "aria-hidden": "true" }, '<i></i>');
  body.insertBefore(bar, body.firstChild);
  var barIn = bar.firstChild;
  var ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      var doc = document.documentElement;
      var max = doc.scrollHeight - window.innerHeight;
      var pct = max > 0 ? Math.min(100, Math.max(0, (window.scrollY / max) * 100)) : 0;
      barIn.style.width = pct.toFixed(1) + "%";
      ticking = false;
    });
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* scroll depth + section views */
  var depths = [25, 50, 75, 100];
  var firedDepth = Object.create(null);
  var sections = [];
  function sectionScan() {
    var hs = document.querySelectorAll(".article h1, .article h2");
    for (var i = 0; i < hs.length; i++) {
      var h = hs[i];
      if (!h.id) h.id = slug(h.textContent);
      sections.push({ id: h.id, text: (h.textContent || "").trim().slice(0, 80), seen: false });
    }
  }
  sectionScan();
  var sectionObs = "IntersectionObserver" in window ? new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (!en.isIntersecting) return;
      var idx = sections.findIndex(function (s) { return s.id === en.target.id; });
      if (idx < 0 || sections[idx].seen) return;
      sections[idx].seen = true;
      track("content_section_viewed", { section_id: sections[idx].id, section_title: sections[idx].text });
    });
  }, { rootMargin: "0px 0px -35% 0px", threshold: 0.5 }) : null;
  if (sectionObs) {
    document.querySelectorAll(".article h2").forEach(function (h) { sectionObs.observe(h); });
  }
  window.addEventListener("scroll", function () {
    var doc = document.documentElement;
    var max = doc.scrollHeight - window.innerHeight;
    var pct = max > 0 ? (window.scrollY / max) * 100 : 0;
    depths.forEach(function (d) {
      if (pct >= d && !firedDepth[d]) {
        firedDepth[d] = true;
        track("content_scroll_depth", { percent: d });
      }
    });
  }, { passive: true });

  /* CTA tracking */
  document.addEventListener("click", function (e) {
    var t = e.target.closest && e.target.closest("[data-gd-cta]");
    if (t) {
      track("cta_click", {
        cta_id: t.getAttribute("data-gd-cta"),
        cta_text: (t.textContent || "").trim().slice(0, 60),
        component_family_id: "gd.cta",
        component_id: "gd.cta." + (t.getAttribute("data-gd-cta") || "link")
      });
    }
    var c = e.target.closest && e.target.closest("[data-gd-component]");
    if (c) {
      track("component_click", {
        component_family_id: c.getAttribute("data-gd-family") || c.getAttribute("data-gd-component"),
        component_id: c.getAttribute("data-gd-component"),
        component_type: c.getAttribute("data-gd-type") || "block",
        component_version: c.getAttribute("data-gd-version") || "1",
        placement_id: c.getAttribute("data-gd-placement") || "inline"
      });
    }
  }, true);

  function observeComponent(node) {
    var id = node.getAttribute("data-gd-component");
    if (!id || seen[id]) return;
    seen[id] = true;
    track("component_impression", {
      component_family_id: node.getAttribute("data-gd-family") || id,
      component_id: id,
      component_type: node.getAttribute("data-gd-type") || "block",
      component_version: node.getAttribute("data-gd-version") || "1",
      placement_id: node.getAttribute("data-gd-placement") || "inline"
    });
    if (!("IntersectionObserver" in window)) return;
    var timer = null;
    var obs = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting && en.intersectionRatio >= 0.5) {
          if (!timer) timer = setTimeout(function () {
            track("component_visible", {
              component_family_id: node.getAttribute("data-gd-family") || id,
              component_id: id,
              component_type: node.getAttribute("data-gd-type") || "block",
              component_version: node.getAttribute("data-gd-version") || "1",
              placement_id: node.getAttribute("data-gd-placement") || "inline",
              visible_ratio: Math.round(en.intersectionRatio * 100)
            });
            obs.disconnect();
          }, 1000);
        } else if (timer) {
          clearTimeout(timer);
          timer = null;
        }
      });
    }, { threshold: [0.5] });
    obs.observe(node);
  }

  function mark(node, family, placement) {
    node.setAttribute("data-gd-component", family);
    node.setAttribute("data-gd-family", family.split(".").slice(0, 2).join("."));
    node.setAttribute("data-gd-version", "1.0.0");
    node.setAttribute("data-gd-placement", placement || "inline");
    return node;
  }

  /* article enhancements */
  var article = document.querySelector(".article");
  var column = document.querySelector(".gzs-column");
  var sidebar = document.querySelector(".sidebar");
  var head = document.querySelector(".gzs-post-head");
  var isGroom = /shav|shed|groom|coat|bath|brush|hair|trim/.test(CFG.contentId);

  function makeQuick(anchor) {
    if (!head || document.querySelector(".gd-quick")) return;
    var existing = null;
    var nodes = document.querySelectorAll(".article .callout, .article .note, .article .callout-community");
    for (var i = 0; i < nodes.length; i++) {
      if (/^\s*quick answer/i.test(nodes[i].textContent || "")) { existing = nodes[i]; break; }
    }
    var box;
    if (existing) {
      box = existing;
      box.classList.add("gd-quick");
      if (!box.id) box.id = "gd-quick";
      var hd = el("div", { class: "gd-quick-head" }, '<b>Quick answer</b><span>Reviewed summary</span>');
      box.insertBefore(hd, box.firstChild);
      var p = box.querySelector("p");
      var lead = p && p.querySelector("strong");
      if (lead && /^quick answer/i.test(lead.textContent || "")) lead.remove();
      if (p && !p.querySelector("a")) {
        var see = el("a", { href: "#gd-details" });
        see.textContent = "See the details";
        p.appendChild(see);
      }
    } else {
      var m = document.querySelector('meta[name="description"]');
      var d = m && m.getAttribute("content");
      if (!d) return;
      box = el("div", { class: "gd-quick", id: "gd-quick" },
        '<div class="gd-quick-head"><b>In short</b><span>From the reviewed summary</span></div>' +
        '<p>' + text(d) + '<a href="#gd-details">See the details</a></p>');
    }
    mark(box, "gd.article.quick-answer", "after-lead");
    var hero = column && column.querySelector(".hero-photo");
    if (hero && hero.parentNode) hero.parentNode.insertBefore(box, hero);
    else if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(box, anchor.nextSibling);
    else if (head && head.parentNode) head.parentNode.insertBefore(box, head.nextSibling);
    observeComponent(box);
  }

  function makeTOC() {
    if (!sidebar || !article) return;
    var hs = article.querySelectorAll("h2");
    if (hs.length < 3) return;
    var card = el("div", { class: "gd-rail-card" }, '<b>In this guide</b>');
    mark(card, "gd.article.toc", "sidebar");
    var links = [];
    hs.forEach(function (h) {
      if (!h.id) h.id = slug(h.textContent);
      var a = el("a", { href: "#" + h.id });
      a.textContent = (h.textContent || "").trim().slice(0, 70);
      links.push(a);
      card.appendChild(a);
    });
    if (sidebar.firstChild) sidebar.insertBefore(card, sidebar.firstChild);
    else sidebar.appendChild(card);
    observeComponent(card);
    var active = null;
    if ("IntersectionObserver" in window) {
      var obs = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (!en.isIntersecting) return;
          var id = en.target.id;
          links.forEach(function (a) {
            a.classList.toggle("on", a.getAttribute("href") === "#" + id);
          });
          active = id;
        });
      }, { rootMargin: "-20% 0px -65% 0px", threshold: 0.1 });
      hs.forEach(function (h) { obs.observe(h); });
    }
  }

  function toolHTML() {
    return '' +
      '<div class="gd-tool-head"><div><b>Field kit · free</b><h3>Coat routine builder</h3>' +
      '<p>Two choices build a week of coat care: which brush on which day, how long, and where knots start. No account.</p></div>' +
      '<div style="font:500 9px/1.4 \'IBM Plex Mono\',monospace;letter-spacing:.08em;text-transform:uppercase;color:#5E675F;text-align:right">NO SIGN-UP<br>SAVED ON DEVICE</div></div>' +
      '<div class="gd-tool-body"><div class="gd-tool-form">' +
      '<label>Coat type<select data-gd-field="coat"><option value="field">Field / working</option><option value="show">Show / long feathering</option><option value="long">Long or mixed coat</option></select></label>' +
      '<label>Season<select data-gd-field="season"><option value="calm">Calm coat</option><option value="blowing">Blowing coat</option></select></label>' +
      '<label>Daily time<select data-gd-field="minutes"><option value="10">About 10 minutes</option><option value="20" selected>About 20 minutes</option><option value="30">About 30 minutes</option></select></label>' +
      '<button type="button" data-gd-action="build">Build my week</button>' +
      '</div><div class="gd-tool-out" aria-live="polite">' +
      '<h4>Your week</h4><p class="gd-tool-note">Choose coat type and season, then build the plan. General grooming routine — not veterinary advice.</p>' +
      '</div></div>' +
      '<div class="gd-tool-actions"><button type="button" data-gd-action="print">Print the plan</button><button type="button" data-gd-action="copy">Copy as text</button></div>';
  }

  function planFor(coat, season, minutes) {
    var base = { field: 3, show: 4, long: 5 }[coat] || 3;
    var sessions = Math.min(7, base + (season === "blowing" ? 2 : 0));
    var m = Number(minutes) || 20;
    var brush = coat === "long" ? "Slicker + metal comb, line by line" : coat === "show" ? "Pin brush + comb through feathers" : "Undercoat rake + slicker";
    var blowExtra = season === "blowing" && coat !== "field" ? " + undercoat rake" : "";
    var days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    var order = [0, 1, 3, 5, 6, 2, 4];
    var brushDays = order.slice(0, sessions);
    var tasks = [];
    for (var i = 0; i < 7; i++) {
      var day = days[i];
      if (brushDays.indexOf(i) >= 0) {
        tasks.push([day, brush + blowExtra, m]);
      } else if (i === 2) {
        tasks.push([day, "Feet, feathers and sanitary check", Math.min(10, m)]);
      } else if (i === 4) {
        tasks.push([day, season === "blowing" ? "5-minute coat check, no bath" : "Bath only if due (every 3–4 weeks)", season === "blowing" ? 5 : Math.min(15, m)]);
      } else if (i === 6) {
        tasks.push([day, "Full comb, ears and tail base", Math.min(15, m)]);
      } else {
        tasks.push([day, "Rest or 5-minute hand check", 5]);
      }
    }
    var total = tasks.reduce(function (n, t) { return n + t[2]; }, 0);
    var tools = coat === "long"
      ? "Slicker brush, metal comb, detangling spray, rounded scissors"
      : coat === "show"
      ? "Pin brush, metal comb, trimming scissors, ear cleaner"
      : "Undercoat rake, slicker brush, metal comb, rubber curry";
    if (season === "blowing" && tools.indexOf("Undercoat rake") < 0) tools += ", undercoat rake";
    var knots = "Behind the ears, armpits, tail base and britches.";
    return { tasks: tasks, total: total, tools: tools, knots: knots, sessions: brushDays.length };
  }

  function renderPlan(out, p) {
    var rows = p.tasks.map(function (t) {
      return '<div><b>' + text(t[0]) + '</b><span>' + text(t[1]) + '</span><em>' + t[2] + ' min</em></div>';
    }).join("");
    out.innerHTML = '<h4>Your week · ' + p.total + ' minutes</h4>' +
      '<div class="gd-plan">' + rows + '</div>' +
      '<p class="gd-tool-note"><strong>Tools:</strong> ' + text(p.tools) + '<br><strong>Check first:</strong> ' + text(p.knots) + ' Most matting starts where the harness and collar sit.</p>';
  }

  function bindTool(box) {
    var form = box.querySelector(".gd-tool-form");
    var out = box.querySelector(".gd-tool-out");
    if (!form || !out) return;
    var started = false;
    var last = null;

    function read() {
      return {
        coat: form.querySelector('[data-gd-field="coat"]').value,
        season: form.querySelector('[data-gd-field="season"]').value,
        minutes: form.querySelector('[data-gd-field="minutes"]').value
      };
    }
    function build(action) {
      var v = read();
      var p = planFor(v.coat, v.season, v.minutes);
      renderPlan(out, p);
      last = v;
      try {
        localStorage.setItem("gfd-coat-v1", JSON.stringify(v));
      } catch (e) {}
      track("calculator_completed", { tool: "coat-routine", action: action || "build", coat: v.coat, season: v.season, minutes: Number(v.minutes), total_minutes: p.total, sessions: p.sessions });
    }
    form.addEventListener("change", function () {
      if (!started) {
        started = true;
        track("calculator_started", { tool: "coat-routine" });
      }
    });
    box.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("[data-gd-action]");
      if (!b) return;
      var action = b.getAttribute("data-gd-action");
      if (action === "build") build("build");
      else if (action === "print") {
        build("print");
        var planBox = box.querySelector(".gd-tool-out");
        var w = window.open("", "_blank");
        if (w && planBox) {
          w.document.write("<!doctype html><html><head><meta charset='utf-8'><title>Coat routine</title><style>body{font:16px/1.6 Georgia,serif;margin:32px;color:#1B211C}h4{font:600 20px Georgia,serif;margin:0 0 14px}.gd-plan{display:block}.gd-plan div{display:flex;gap:12px;border-bottom:1px solid #CFD2C4;padding:7px 0}.gd-plan b{width:44px;color:#5E675F}.gd-plan span{flex:1}.gd-plan em{white-space:nowrap}p{font-size:13px;color:#5E675F;margin-top:16px}</style></head><body>" + planBox.innerHTML + "</body></html>");
          w.document.close();
          w.focus();
          w.print();
        } else {
          window.print();
        }
      } else if (action === "copy") {
        var v = read();
        var p = planFor(v.coat, v.season, v.minutes);
        renderPlan(out, p);
        last = v;
        try { localStorage.setItem("gfd-coat-v1", JSON.stringify(v)); } catch (e) {}
        var txt = "Coat routine (" + v.coat + ", " + v.season + ")\n" +
          p.tasks.map(function (t) { return t[0] + ": " + t[1] + " (" + t[2] + " min)"; }).join("\n") +
          "\nTools: " + p.tools + "\nCheck: " + p.knots;
        function ok() {
          b.textContent = "Copied";
          setTimeout(function () { b.textContent = "Copy as text"; }, 1600);
        }
        function fail() {
          var ta = document.createElement("textarea");
          ta.value = txt;
          ta.setAttribute("readonly", "readonly");
          ta.style.position = "fixed";
          ta.style.left = "-9999px";
          document.body.appendChild(ta);
          ta.select();
          var copied = false;
          try { copied = document.execCommand("copy"); } catch (err) {}
          document.body.removeChild(ta);
          b.textContent = copied ? "Copied" : "Select the plan above";
          setTimeout(function () { b.textContent = "Copy as text"; }, 2200);
        }
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(ok).catch(fail);
        else fail();
        track("calculator_completed", { tool: "coat-routine", action: "copy", coat: v.coat, season: v.season, minutes: Number(v.minutes), total_minutes: p.total });
      }
    });
    try {
      var saved = JSON.parse(localStorage.getItem("gfd-coat-v1") || "null");
      if (saved) {
        if (saved.coat) form.querySelector('[data-gd-field="coat"]').value = saved.coat;
        if (saved.season) form.querySelector('[data-gd-field="season"]').value = saved.season;
        if (saved.minutes) form.querySelector('[data-gd-field="minutes"]').value = saved.minutes;
      }
    } catch (e) {}
  }

  function makeTool(anchor) {
    var box = document.querySelector(".gd-tool");
    if (!box) {
      box = el("section", { class: "gd-tool", id: "gd-tool" }, toolHTML());
      var art = document.querySelector(".article");
      var hero = column && column.querySelector(".hero-photo");
      if (art && art.parentNode === column) column.insertBefore(box, art);
      else if (hero && hero.parentNode) hero.parentNode.insertBefore(box, hero.nextSibling);
      else if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(box, anchor.nextSibling);
      else if (head && head.parentNode) head.parentNode.insertBefore(box, head.nextSibling);
      else if (column) column.appendChild(box);
    }
    mark(box, "gd.tool.coat-routine", "after-hero");
    observeComponent(box);
    bindTool(box);
  }

  function makeNextReads() {
    if (!article || document.querySelector(".gd-next")) return;
    var links = [];
    var own = location.pathname;
    article.querySelectorAll('a[href^="/"], a[href^="https://golden-retriever-zone.github.io/"]').forEach(function (a) {
      var href = a.getAttribute("href") || "";
      var path = href.replace("https://golden-retriever-zone.github.io", "");
      if (!/\.html$/.test(path) || path === own || path === "/blog.html" || path === "/care.html") return;
      if (links.some(function (l) { return l.path === path; })) return;
      links.push({ path: path, label: (a.textContent || "").trim().slice(0, 80) });
    });
    if (links.length < 2) return;
    var box = el("div", { class: "gd-next" });
    mark(box, "gd.article.next-reads", "end-of-article");
    links.slice(0, 3).forEach(function (l) {
      var a = el("a", { href: l.path });
      a.innerHTML = "<strong>" + text(l.label || l.path.replace(/^\//, "").replace(/\.html$/, "")) + "</strong><span>Keep reading</span>";
      box.appendChild(a);
    });
    var anchor = article.querySelector(".faq-section") || article.lastElementChild || article;
    if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(box, anchor.nextSibling);
    observeComponent(box);
  }

  function makeSticky(detailTarget) {
    if (document.querySelector(".gd-sticky")) return;
    var target = document.querySelector(".gd-tool") ? "#gd-tool" : detailTarget;
    var isTool = !!document.querySelector(".gd-tool");
    var s = el("div", { class: "gd-sticky" },
      '<div><small>' + (isTool ? "Free tool" : "Free guide") + '</small><b>' +
      (isTool ? "Coat routine builder" : "Puppy first-week checklist") + '</b></div>' +
      '<a href="' + (isTool ? "#gd-tool" : "/golden-retriever-puppy-first-week-checklist.html") + '" data-gd-cta="sticky_mobile">' +
      (isTool ? "Open →" : "Open →") + '</a>');
    mark(s, "gd.cta.sticky-mobile", "sticky-bottom");
    body.appendChild(s);
    observeComponent(s);
  }

  if (article && column) {
    makeQuick(head);
    makeTOC();
    if (isGroom) {
      var quick = document.querySelector(".gd-quick");
      makeTool(quick || head);
    }
    makeNextReads();
    makeSticky("/golden-retriever-puppy-first-week-checklist.html");
    var details = article.querySelector("h2");
    if (details) {
      if (!details.id) details.id = "gd-details";
      var q = document.querySelector('.gd-quick a[href="#gd-details"]');
      if (q) q.href = "#" + details.id;
    }
  }

  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest(".gd-menu a[href^='#']");
    if (a) {
      var d = a.closest("details");
      if (d) d.removeAttribute("open");
    }
  });

  /* observe static components */
  document.querySelectorAll("[data-gd-component]").forEach(observeComponent);

  /* page performance */
  function perf() {
    try {
      var nav = performance.getEntriesByType("navigation")[0] || {};
      var payload = { load_ms: 0, dom_ms: Math.round(nav.domContentLoadedEventEnd || 0), transfer_kb: Math.round(((nav.transferSize || 0) / 1024) * 10) / 10 };
      var lcp = 0;
      var sent = false;
      if ("PerformanceObserver" in window) {
        try {
          var po = new PerformanceObserver(function (list) {
            var entries = list.getEntries();
            if (entries.length) lcp = Math.round(entries[entries.length - 1].startTime);
          });
          po.observe({ type: "largest-contentful-paint", buffered: true });
          setTimeout(function () { try { po.disconnect(); } catch (e) {} }, 3000);
        } catch (e) {}
      }
      setTimeout(function () {
        if (sent) return;
        sent = true;
        var n2 = performance.getEntriesByType("navigation")[0] || {};
        payload.load_ms = Math.round(n2.loadEventEnd || 0);
        payload.dom_ms = Math.round(n2.domContentLoadedEventEnd || payload.dom_ms || 0);
        payload.transfer_kb = Math.round(((n2.transferSize || payload.transfer_kb * 1024 || 0) / 1024) * 10) / 10;
        payload.lcp_ms = lcp;
        payload.metric = lcp ? "lcp" : "navigation";
        track("page_performance", payload);
      }, 2500);
    } catch (e) {}
  }
  window.addEventListener("load", perf, { once: true });

  /* active time on page, once */
  var started = Date.now();
  var timeSent = false;
  function sendTime() {
    if (timeSent) return;
    timeSent = true;
    track("time_on_page", { seconds: Math.round((Date.now() - started) / 1000) });
  }
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) sendTime();
  });
  window.addEventListener("pagehide", sendTime);
})();
