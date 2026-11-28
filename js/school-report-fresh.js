/* school-report-fresh.js — the redesigned School Report (NEP 2020 Implementation Report).
   Loads after js/school-report.js. It replaces HPCSchool.render with a visual, infographic layout
   and keeps the same data path: every number comes from HPCSchool.build(data), which reads the
   teacher's real marks. Nothing is typed in: no demo values, no fixed school names.
   Charts are drawn as inline SVG, so no extra library or external file is needed. */
(function (root) {
  'use strict';
  var BASE = root.HPCSchool;
  if (!BASE || typeof BASE.build !== 'function') return;   // school-report.js must load first

  // ---------- helpers ----------
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function num(x) { return x === null || x === undefined || isNaN(x); }
  function pct(x, d) { return num(x) ? '–' : (Math.round(x * 1000) / 10).toFixed(d === undefined ? 0 : d) + '%'; }
  function ratio(part, whole) { return whole ? part / whole : null; }
  function score(c) { return c && c.n ? 100 * (1 * c.B + 2 * c.P + 3 * c.A) / c.n : null; }
  function bandOf(s) {
    if (s === null) return '—';
    if (s >= 250) return 'Very Strong';
    if (s >= 200) return 'Strong';
    if (s >= 150) return 'Developing';
    return 'Needs Intervention';
  }
  function bandColor(b) {
    return { 'Very Strong': '#059669', 'Strong': '#0f8f6b', 'Developing': '#d97706', 'Needs Intervention': '#dc2626' }[b] || '#6b7280';
  }
  function domName(k) {
    var H = root.HPC || {}, d = (H.domains && H.domains[k]) || (H.domainNames && H.domainNames[k]);
    return d ? (d.name || d.short || k) : k;
  }
  function cgName(k) {
    var H = root.HPC || {}, g = H.cgs && H.cgs[k];
    return g && g.name ? g.name : '';
  }
  function cgNum(k) { var m = /(\d+)/.exec(k || ''); return m ? parseInt(m[1], 10) : 999; }
  function sortKeys(obj, fn) {
    return Object.keys(obj).filter(function (k) { return k !== 'other'; }).sort(fn || function (a, b) { return a.localeCompare(b); });
  }
  function ap(c) { return c && c.n ? (c.P + c.A) / c.n : null; }   // Proficient + Advanced share
  var C = { B: '#f97316', P: '#16a34a', A: '#14906f', ink: '#1e1b4b', muted: '#64748b', line: '#e2e8f0', brand: '#0f7a5e', teal: '#0f766e' };

  // ---------- SVG charts ----------
  function ring(p, color, size) {
    size = size || 84;
    var r = size / 2 - 7, c = 2 * Math.PI * r, v = num(p) ? 0 : Math.max(0, Math.min(1, p));
    return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '">' +
      '<circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="#eef2f7" stroke-width="9"/>' +
      '<circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="' + color + '" stroke-width="9" stroke-linecap="round"' +
      ' stroke-dasharray="' + (c * v).toFixed(1) + ' ' + c.toFixed(1) + '" transform="rotate(-90 ' + size / 2 + ' ' + size / 2 + ')"/></svg>';
  }
  function stackBar(c, h) {
    h = h || 12;
    if (!c || !c.n) return '<div style="height:' + h + 'px;background:#eef2f7;border-radius:99px;"></div>';
    function seg(k, col) { var w = c[k] / c.n * 100; return w ? '<div style="width:' + w.toFixed(2) + '%;background:' + col + ';"></div>' : ''; }
    return '<div style="display:flex;height:' + h + 'px;border-radius:99px;overflow:hidden;background:#eef2f7;">' +
      seg('B', C.B) + seg('P', C.P) + seg('A', C.A) + '</div>';
  }
  function donut(parts, size) {
    size = size || 150;
    var total = parts.reduce(function (a, p) { return a + p.v; }, 0), r = size / 2 - 14, cx = size / 2, cy = size / 2, c = 2 * Math.PI * r, off = 0;
    var circles = parts.map(function (p) {
      var len = total ? p.v / total * c : 0;
      var el = '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="' + p.color + '" stroke-width="22"' +
        ' stroke-dasharray="' + len.toFixed(2) + ' ' + c.toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) + '" transform="rotate(-90 ' + cx + ' ' + cy + ')"/>';
      off += len; return el;
    }).join('');
    return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '">' +
      '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="#eef2f7" stroke-width="22"/>' + circles + '</svg>';
  }
  // 3D-style pie with percentage labels, drawn as inline SVG
  function pie3d(parts, size) {
    size = size || 240;
    var total = parts.reduce(function (a, p) { return a + p.v; }, 0);
    var cx = size / 2, cy = size / 2 - 10, r = size / 2 - 22, depth = 16, squash = 0.56;
    function ang(f) { return -Math.PI / 2 + f * 2 * Math.PI; }
    function pt(a, rad, yscale) { return [cx + Math.cos(a) * rad, cy + Math.sin(a) * rad * (yscale || 1)]; }
    var acc = 0, shadow = '', top = '', labels = '';
    // depth layer (the thickness of the pie), drawn first
    parts.forEach(function (p) {
      if (!p.v) return;
      var f0 = acc / total, f1 = (acc + p.v) / total; acc += p.v;
      var a0 = ang(f0), a1 = ang(f1), large = (f1 - f0) > 0.5 ? 1 : 0;
      var s0 = pt(a0, r, squash), s1 = pt(a1, r, squash);
      shadow += '<path d="M' + cx + ',' + cy + ' L' + s0[0] + ',' + s0[1] + ' A' + r + ',' + (r * squash) + ' 0 ' + large + ' 1 ' + s1[0] + ',' + s1[1] + ' Z" fill="' + p.dark + '" transform="translate(0,' + depth + ')"/>';
    });
    acc = 0;
    parts.forEach(function (p) {
      if (!p.v) return;
      var f0 = acc / total, f1 = (acc + p.v) / total, fm = (f0 + f1) / 2; acc += p.v;
      var a0 = ang(f0), a1 = ang(f1), large = (f1 - f0) > 0.5 ? 1 : 0;
      var s0 = pt(a0, r, squash), s1 = pt(a1, r, squash);
      top += '<path d="M' + cx + ',' + cy + ' L' + s0[0] + ',' + s0[1] + ' A' + r + ',' + (r * squash) + ' 0 ' + large + ' 1 ' + s1[0] + ',' + s1[1] + ' Z" fill="' + p.color + '" stroke="#ffffff" stroke-width="2"/>';
      var lp = pt(ang(fm), r * 0.62, squash);
      labels += '<text x="' + lp[0].toFixed(1) + '" y="' + lp[1].toFixed(1) + '" text-anchor="middle" dominant-baseline="middle" font-size="15" font-weight="800" fill="#ffffff" style="text-shadow:0 1px 2px rgba(0,0,0,.35);">' + Math.round(p.v / total * 100) + '%</text>';
    });
    return '<svg width="100%" viewBox="0 0 ' + size + ' ' + (size * 0.8 + depth) + '" style="max-width:' + size + 'px;overflow:visible;">' +
      '<ellipse cx="' + cx + '" cy="' + (cy + depth + 6) + '" rx="' + (r + 6) + '" ry="' + (r * squash + 6) + '" fill="#0f172a" opacity=".12"/>' +
      shadow + top + labels + '</svg>';
  }
  function radar(items, size) {
    // items: [{label, v}] with v in 0..1
    size = size || 240;
    var n = items.length, cx = size / 2, cy = size / 2, R = size / 2 - 34;
    function pt(i, f) { var a = -Math.PI / 2 + i * 2 * Math.PI / n; return [cx + Math.cos(a) * R * f, cy + Math.sin(a) * R * f]; }
    var rings = [0.25, 0.5, 0.75, 1].map(function (f) {
      return '<polygon points="' + items.map(function (_, i) { return pt(i, f).join(','); }).join(' ') + '" fill="none" stroke="#e2e8f0"/>';
    }).join('');
    var spokes = items.map(function (_, i) { var p = pt(i, 1); return '<line x1="' + cx + '" y1="' + cy + '" x2="' + p[0] + '" y2="' + p[1] + '" stroke="#e2e8f0"/>'; }).join('');
    var shape = '<polygon points="' + items.map(function (it, i) { return pt(i, Math.max(0.02, it.v)).join(','); }).join(' ') +
      '" fill="rgba(124,58,237,.18)" stroke="#14906f" stroke-width="2.5"/>';
    var dots = items.map(function (it, i) { var p = pt(i, Math.max(0.02, it.v)); return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="4" fill="#14906f"/>'; }).join('');
    var labels = items.map(function (it, i) {
      var p = pt(i, 1.2), anchor = Math.abs(p[0] - cx) < 4 ? 'middle' : (p[0] > cx ? 'start' : 'end');
      return '<text x="' + p[0] + '" y="' + (p[1] + 4) + '" text-anchor="' + anchor + '" font-size="11" fill="#334155" font-weight="600">' + esc(it.label) + '</text>';
    }).join('');
    return '<svg width="100%" viewBox="0 0 ' + size + ' ' + size + '" style="max-width:' + size + 'px;overflow:visible;">' + rings + spokes + shape + dots + labels + '</svg>';
  }
  function barChart(groups, h) {
    // groups: [{label, a, b}] with a, b in 0..1 (drawn as two bars)
    h = h || 170;
    var W = Math.max(360, groups.length * 56), pad = 28, bw = 14, gap = 6, base = h - 26;
    var bars = groups.map(function (g, i) {
      var x = pad + i * ((W - pad * 2) / groups.length) + 6;
      var ha = Math.max(0, g.a) * (base - 14), hb = Math.max(0, g.b) * (base - 14);
      return '<rect x="' + x + '" y="' + (base - ha) + '" width="' + bw + '" height="' + ha + '" rx="4" fill="#94a3b8"/>' +
        '<rect x="' + (x + bw + gap) + '" y="' + (base - hb) + '" width="' + bw + '" height="' + hb + '" rx="4" fill="' + C.P + '"/>' +
        '<text x="' + (x + bw + gap / 2) + '" y="' + (h - 8) + '" text-anchor="middle" font-size="10" fill="#475569">' + esc(g.label) + '</text>';
    }).join('');
    var grid = [0, 0.5, 1].map(function (f) {
      var y = base - f * (base - 14);
      return '<line x1="' + pad - 6 + '" x2="' + (W - 6) + '" y1="' + y + '" y2="' + y + '" stroke="#eef2f7"/>' +
        '<text x="' + (pad - 10) + '" y="' + (y + 3) + '" text-anchor="end" font-size="9" fill="#94a3b8">' + Math.round(f * 100) + '%</text>';
    }).join('');
    return '<svg width="100%" viewBox="0 0 ' + W + ' ' + h + '" preserveAspectRatio="xMidYMid meet">' + grid + bars + '</svg>';
  }
  function hbars(rows) {
    // rows: [{label, v (0..1), text, color}]
    return rows.map(function (r) {
      return '<div style="display:grid;grid-template-columns:110px 1fr 54px;gap:10px;align-items:center;margin:7px 0;">' +
        '<div style="font-size:12px;color:#334155;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + esc(r.label) + '</div>' +
        '<div style="height:10px;background:#eef2f7;border-radius:99px;overflow:hidden;"><div style="height:100%;width:' + Math.max(2, Math.min(100, r.v * 100)).toFixed(1) +
        '%;background:' + (r.color || C.P) + ';border-radius:99px;"></div></div>' +
        '<div style="font-size:12px;font-weight:700;text-align:right;color:' + C.ink + ';">' + esc(r.text) + '</div></div>';
    }).join('');
  }

  // ---------- page parts ----------
  function card(title, icon, body, accent) {
    var col = accent || C.brand;
    return '<section style="background:#fff;border-radius:16px;box-shadow:0 8px 24px rgba(30,27,75,.07);border:1px solid #e6e9f2;overflow:hidden;display:flex;flex-direction:column;height:100%;min-width:0;">' +
      '<div style="display:flex;align-items:center;gap:10px;height:48px;padding:0 16px;background:linear-gradient(90deg,' + col + ',' + col + 'dd);color:#fff;flex:0 0 auto;">' +
      '<span style="font-size:16px;line-height:1;">' + icon + '</span><span style="font-weight:800;letter-spacing:.04em;font-size:12.5px;text-transform:uppercase;">' + esc(title) + '</span></div>' +
      '<div style="padding:16px;flex:1 1 auto;min-width:0;">' + body + '</div></section>';
  }
  function kpi(label, icon, value, sub, color, extra) {
    return '<div style="position:relative;background:#fff;border-radius:16px;padding:14px 14px 12px;box-shadow:0 6px 18px rgba(30,27,75,.07);border:1px solid #eef0f6;overflow:hidden;">' +
      '<div style="position:absolute;inset:0 0 auto 0;height:4px;background:' + color + ';"></div>' +
      '<div style="font-size:11px;font-weight:800;color:#475569;letter-spacing:.06em;text-transform:uppercase;">' + icon + ' ' + esc(label) + '</div>' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:6px;">' +
        '<div><div style="font-size:26px;font-weight:900;color:' + color + ';line-height:1.1;">' + value + '</div>' +
        '<div style="font-size:11px;color:#64748b;margin-top:4px;line-height:1.35;">' + sub + '</div></div>' +
        (extra || '') + '</div></div>';
  }
  function legendDot(color, text) {
    return '<span style="display:inline-flex;align-items:center;gap:6px;font-size:12px;color:#334155;"><span style="width:10px;height:10px;border-radius:3px;background:' + color + ';"></span>' + esc(text) + '</span>';
  }

  // Class attendance (academic year to date) — same endpoint and rule as the attendance dashboard
  var att = { key: null, state: 'idle', value: null, present: 0, marks: 0, children: 0 };
  function academicStart() { var d = new Date(); return d.getMonth() >= 5 ? d.getFullYear() : d.getFullYear() - 1; }
  function loadAttendance() {
    var cid = (typeof myClassInfo !== 'undefined' && myClassInfo && myClassInfo.class_id) || null;
    var sy = academicStart(), key = cid + '|' + sy;
    if (att.key === key) return;
    att.key = key;
    if (!cid) { att.state = 'error'; return; }
    att.state = 'loading';
    var p = new URLSearchParams({ class_id: cid, start_year: sy });
    fetch('backend/attendance/get_attendance_year.php?' + p.toString() + (window.location.search ? '&' + window.location.search.slice(1) : ''), { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (!j || j.status !== 'success') throw new Error('not ok');
        var pr = 0, m = 0, kids = 0;
        Object.keys(j.children || {}).forEach(function (pid) {
          var months = j.children[pid] || {}, had = false;
          Object.keys(months).forEach(function (ym) { pr += months[ym][0]; m += months[ym][1]; if (months[ym][1]) had = true; });
          if (had) kids++;
        });
        att.present = pr; att.marks = m; att.children = kids; att.value = m ? pr / m : null; att.state = 'ok';
      })
      .catch(function () { att.state = 'error'; })
      .then(function () { if (root.__freshRefresh) root.__freshRefresh(); });
  }

  // ---------- the report ----------
  function render(data) {
    var R = BASE.build(data), d = data || {};
    loadAttendance();
    var termAll = R.all.term, preAll = R.all.pre;
    var sri = R.sri, conv = R.conv, cpi = R.cpi;
    var achievedRate = R.withTerm ? R.achieved / R.withTerm : null;
    var cpiBand = bandOf(cpi);

    // CG rows (movement = change in Proficient + Advanced share, percentage points)
    var cgKeys = sortKeys(R.byCG, function (a, b) { return cgNum(a) - cgNum(b); });
    var cgRows = cgKeys.map(function (k) {
      var g = R.byCG[k], pre = ap(g.pre), term = ap(g.term);
      var mv = num(pre) || num(term) ? null : (term - pre) * 100;
      return { k: k, pre: pre, term: term, mv: mv, g: g };
    });
    var best = cgRows.filter(function (r) { return r.mv !== null; }).sort(function (a, b) { return b.mv - a.mv; })[0];
    var weakest = cgRows.filter(function (r) { return !num(r.term); }).sort(function (a, b) { return a.term - b.term; })[0];

    // Domains and Panchakosha
    var domKeys = sortKeys(R.byDom);
    var kosKeys = sortKeys(R.byKos);

    // ----- header (institution details run across the banner) -----
    function fact(label, value) {
      return '<div style="min-width:120px;"><div style="font-size:10.5px;letter-spacing:.12em;text-transform:uppercase;opacity:.75;font-weight:700;">' + esc(label) + '</div>' +
        '<div style="font-size:14px;font-weight:800;margin-top:3px;">' + esc(value) + '</div></div>';
    }
    var header = '<div style="position:relative;overflow:hidden;border-radius:18px;padding:20px 24px;color:#fff;' +
      'background:linear-gradient(120deg,#0b4f3f 0%,#0f7a5e 45%,#0f766e 100%);box-shadow:0 14px 34px rgba(46,16,101,.30);">' +
      '<div style="display:flex;align-items:center;gap:18px;flex-wrap:wrap;">' +
        '<div style="background:#fff;border-radius:14px;padding:7px;flex:0 0 auto;"><img src="assets/logo.png" alt="Bhavyata Foundation" style="height:56px;display:block;"></div>' +
        '<div style="flex:1;min-width:240px;">' +
          '<div style="font-size:11px;letter-spacing:.18em;text-transform:uppercase;opacity:.85;font-weight:700;">NEP 2020 Implementation Report</div>' +
          '<div style="font-size:28px;font-weight:900;line-height:1.1;margin-top:3px;">' + esc(d.schoolName || 'School') + '</div>' +
          '<div style="font-size:13.5px;opacity:.95;margin-top:4px;">' + esc(d.className || '') + ' &nbsp;·&nbsp; Academic year ' + esc(d.academicYear || '') + '</div>' +
        '</div>' +
        '<div style="text-align:right;flex:0 0 auto;"><div style="font-size:11px;opacity:.8;letter-spacing:.1em;text-transform:uppercase;">Foundational stage</div>' +
          '<div style="font-size:14px;font-weight:700;">Aarambh Programme</div></div></div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:22px 34px;margin-top:16px;padding-top:14px;border-top:1px solid rgba(255,255,255,.22);">' +
        fact('School', d.schoolName || '—') + fact('Class', d.className || '—') + fact('Children', String(R.kids)) +
        fact('Assessment', d.termLabel || 'Pre-Test → Term 1') + fact('Ward', d.ward || '—') +
      '</div>' +
      '<div style="margin-top:12px;font-size:12.5px;opacity:.9;font-style:italic;">“Building School Readiness through Panchakosha &amp; Competency-Based Learning”</div>' +
      '</div>';

    // ----- key metrics (five headline tiles) -----
    var bandPill = '<span style="display:inline-block;margin-top:4px;padding:2px 9px;border-radius:99px;font-size:11px;font-weight:800;color:#fff;background:' + bandColor(cpiBand) + ';">' + esc(cpiBand) + '</span>';
    // why the conversion figure may be missing, in plain words
    var convNote = !num(conv) ? 'Children who began at Beginner and reached P or A'
      : (R.paired && R.paired.n)
        ? 'No child began at Beginner in the Pre-Test, so there is no starting group to measure'
        : 'Needs a Pre-Test and Term marks for the same competency (' + R.childrenPre + ' of ' + R.childrenTerm + ' children have a Pre-Test)';
    var kpis = '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;">' +
      kpi('Student readiness', '🎓', pct(sri), num(sri) ? 'No Term data yet' : (sri >= 0.8 ? 'High readiness' : sri >= 0.6 ? 'Moderate readiness' : 'Low readiness') + ' · share of marks at P or A', '#16a34a', ring(sri, '#16a34a')) +
      kpi('Learning conversion', '🔄', pct(conv), convNote, '#0f8f6b', ring(conv, '#0f8f6b')) +
      kpi('Class performance index', '📊', num(cpi) ? '–' : Math.round(cpi) + '<span style="font-size:14px;color:#64748b;"> / 300</span>', bandPill, '#14906f') +
      kpi('Achievement rate', '🎯', pct(achievedRate), R.achieved + ' of ' + R.withTerm + ' competencies at ≥70% P or A', '#0f766e', ring(achievedRate, '#0f766e')) +
      kpi('Children assessed', '👧', String(R.childrenTerm), 'Pre-Test: ' + R.childrenPre + ' · Term: ' + R.childrenTerm, '#0f766e') +
      kpi('Class attendance', '📅', att.state === 'ok' ? pct(att.value, 1) : (att.state === 'error' ? '—' : '…'),
          att.state === 'ok' ? (att.present + ' of ' + att.marks + ' marks present') : (att.state === 'error' ? 'Could not load' : 'Loading…'), '#14a07a', ring(att.value, '#14a07a')) +
      kpi('Class level share', '🟢', '<span style="font-size:17px;">' + pct(ratio(termAll.B, termAll.n)) + ' B · ' + pct(ratio(termAll.P, termAll.n)) + ' P · ' + pct(ratio(termAll.A, termAll.n)) + ' A</span>',
          'Share of all term marks at each level', '#15803d', stackBar(termAll, 8)) +
      kpi('Upward movement', '⬆', pct(R.paired.n ? R.paired.up / R.paired.n : null), 'of paired obs; ' + pct(R.paired.n ? R.paired.down / R.paired.n : null) + ' slipped', '#16a34a') +
      '</div>';

    // ----- CG-wise analysis -----
    var cgTable = '<div style="overflow:auto;"><table style="width:100%;border-collapse:separate;border-spacing:0;font-size:13px;">' +
      '<thead><tr style="background:#f8fafc;">' +
      ['CG', 'Pre-Test P+A', 'Term P+A', 'Movement'].map(function (h, i) {
        return '<th style="text-align:' + (i ? 'right' : 'left') + ';padding:9px 10px;font-size:10.5px;letter-spacing:.06em;text-transform:uppercase;color:#64748b;border-bottom:1px solid #e2e8f0;">' + h + '</th>';
      }).join('') + '</tr></thead><tbody>' +
      cgRows.map(function (r) {
        var arrow = num(r.mv) ? '–' : (r.mv > 0.5 ? '<span style="color:#16a34a;font-weight:800;">↑ +' + r.mv.toFixed(0) + '</span>' : r.mv < -0.5 ? '<span style="color:#dc2626;font-weight:800;">↓ ' + r.mv.toFixed(0) + '</span>' : '<span style="color:#64748b;font-weight:800;">→ 0</span>');
        return '<tr style="border-bottom:1px solid #f1f5f9;">' +
          '<td style="padding:8px 10px;font-weight:800;color:' + C.ink + ';">' + esc(r.k) + '</td>' +
          '<td style="padding:8px 10px;text-align:right;">' + pct(r.pre) + '</td>' +
          '<td style="padding:8px 10px;text-align:right;font-weight:700;">' + pct(r.term) + '</td>' +
          '<td style="padding:8px 10px;text-align:right;">' + arrow + '</td></tr>';
      }).join('') +
      '</tbody></table></div>';
    var cgBars = barChart(cgRows.map(function (r) { return { label: r.k.replace('CG-', 'CG'), a: num(r.pre) ? 0 : r.pre, b: num(r.term) ? 0 : r.term }; }), 220);
    var cgLegend = '<div style="display:flex;gap:14px;margin-top:6px;flex-wrap:wrap;">' + legendDot('#94a3b8', 'Pre-Test P+A') + legendDot(C.P, 'Term P+A') + '</div>';

    // ----- Panchakosha radar and mapping -----
    var koshaRadar = radar(kosKeys.map(function (k) { var sc = score(R.byKos[k].term); return { label: k, v: num(sc) ? 0 : (sc - 100) / 200 }; }), 280);
    var kosRows = kosKeys.map(function (k) {
      var kg = R.byKos[k], sc = score(kg.term), ps = score(kg.pre), mv = (num(sc) || num(ps)) ? null : sc - ps;
      return '<tr style="border-bottom:1px solid #f1f5f9;">' +
        '<td style="padding:8px 10px;font-weight:800;color:' + C.ink + ';">' + esc(k) + '</td>' +
        '<td style="padding:8px 10px;text-align:right;font-weight:800;color:' + bandColor(bandOf(sc)) + ';">' + (num(sc) ? '–' : Math.round(sc)) + '</td>' +
        '<td style="padding:8px 10px;text-align:right;">' + (mv === null ? '–' : (mv >= 0 ? '+' : '') + Math.round(mv)) + '</td>' +
        '<td style="padding:8px 10px;"><span style="display:inline-block;padding:3px 10px;border-radius:99px;font-size:11px;font-weight:800;color:#fff;background:' + bandColor(bandOf(sc)) + ';">' + esc(bandOf(sc)) + '</span></td></tr>';
    }).join('');
    var kosTable = '<div style="overflow:auto;"><table style="width:100%;border-collapse:separate;border-spacing:0;font-size:13px;">' +
      '<thead><tr style="background:#f8fafc;">' + ['Kosha', 'Term score', 'Change', 'Band'].map(function (h, i) {
        return '<th style="text-align:' + (i === 1 || i === 2 ? 'right' : 'left') + ';padding:9px 10px;font-size:10.5px;letter-spacing:.06em;text-transform:uppercase;color:#64748b;border-bottom:1px solid #e2e8f0;">' + h + '</th>';
      }).join('') + '</tr></thead><tbody>' + kosRows + '</tbody></table></div>';

    // ----- conversion and progress (horizontal bars) -----
    var domConv = sortKeys(R.domPaired).map(function (k) {
      var dp = R.domPaired[k];
      return { label: k, v: dp.bPre ? dp.bToPA / dp.bPre : 0, text: dp.bPre ? pct(dp.bToPA / dp.bPre) : '–', color: '#0f8f6b' };
    }).filter(function (r) { return r.text !== '–'; });
    var progRows = sortKeys(R.domPaired).map(function (k) {
      var dp = R.domPaired[k], upPct = dp.n ? dp.up / dp.n : 0;
      return { label: k, v: upPct, text: pct(upPct), color: C.P };
    });

    // ----- findings and recommendations -----
    var findings = [];
    if (!num(sri)) findings.push('Readiness: ' + pct(sri) + ' of term marks are at Proficient or Advanced.');
    if (best) findings.push('Biggest improvement: ' + best.k + ', up ' + best.mv.toFixed(0) + ' points in Proficient + Advanced share.');
    if (paired_has(R)) findings.push(pct(R.paired.n ? R.paired.up / R.paired.n : null) + ' of paired observations moved up a level; ' + pct(R.paired.n ? R.paired.down / R.paired.n : null) + ' slipped.');
    if (!num(cpi)) findings.push('Class performance index: ' + Math.round(cpi) + ' of 300 (' + cpiBand + ').');
    var recs = [];
    if (weakest) recs.push('Strengthen ' + weakest.k + ' through practice that is planned and repeated.');
    if (paired_has(R) && R.paired.n && R.paired.down / R.paired.n > 0.05) recs.push('Review the observations that slipped, since more than 5% of paired marks went down.');
    if (!num(conv) && conv < 0.6) recs.push('Give Beginner children extra, playful practice to move them to Proficient.');
    if (!recs.length) recs.push('Keep the current practice and check the next term’s marks for the same pattern.');
    var listStyle = 'margin:0;padding-left:18px;line-height:1.7;font-size:14px;color:#1e293b;';

    var footer = '<div style="text-align:center;padding:14px;border-radius:14px;background:linear-gradient(90deg,#0b4f3f,#14a07a);color:#fff;font-weight:700;letter-spacing:.04em;">' +
      '⭐ Every child holistically developed · every classroom joyfully learning ⭐</div>';

    // Every card uses the same shell, so all boxes are the same size and style.
    var g2 = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,460px),1fr));gap:16px;align-items:stretch;';
    function bar(pctVal, color) {
      return '<div style="height:10px;background:#eef2f7;border-radius:99px;overflow:hidden;margin-top:6px;"><div style="height:100%;width:' +
        Math.max(0, Math.min(100, (num(pctVal) ? 0 : pctVal))).toFixed(1) + '%;background:' + color + ';border-radius:99px;"></div></div>';
    }
    function stat(label, value, sub) {
      return '<div style="padding:10px 0;border-bottom:1px solid #f1f5f9;display:flex;justify-content:space-between;align-items:baseline;gap:10px;">' +
        '<span style="font-size:13px;color:#475569;font-weight:600;">' + esc(label) + '</span>' +
        '<span style="font-size:15px;font-weight:800;color:' + C.ink + ';">' + value + (sub ? '<span style="font-size:11px;color:#64748b;font-weight:600;margin-left:6px;">' + esc(sub) + '</span>' : '') + '</span></div>';
    }

    // ----- student assessment and attendance record -----
    var partPct = R.kids ? R.childrenTerm / R.kids : null;
    var studentBody = stat('Children enrolled', String(R.kids)) +
      stat('Children with Pre-Test marks', String(R.childrenPre), num(partPct) ? '' : pct(R.kids ? R.childrenPre / R.kids : null) + ' of enrolled') +
      stat('Children with Term marks', String(R.childrenTerm), pct(partPct) + ' of enrolled') +
      stat('Pre-Test marks recorded', String(preAll.n)) +
      stat('Term marks recorded', String(termAll.n)) +
      '<div style="margin-top:10px;font-size:12px;color:#64748b;">Participation in the term assessment</div>' + bar(partPct === null ? 0 : partPct * 100, '#0f766e');
    var attBody = att.state !== 'ok'
      ? '<p style="color:#64748b;font-size:13px;margin:0;">' + (att.state === 'error' ? 'Attendance could not be loaded.' : 'Loading attendance…') + '</p>'
      : stat('Class attendance', pct(att.value, 1)) +
        stat('Marks present', String(att.present), 'of ' + att.marks + ' marked') +
        stat('Children with attendance marked', String(att.children), 'of ' + R.kids) +
        '<div style="margin-top:10px;font-size:12px;color:#64748b;">Academic year to date (June onward)</div>' + bar(att.value === null ? 0 : att.value * 100, '#14a07a');

    // ----- domain-wise analysis (full domain names, first) -----
    var domRowsData = domKeys.map(function (k) {
      var dg = R.byDom[k], pre = ap(dg.pre), term = ap(dg.term);
      var mv = (num(pre) || num(term)) ? null : (term - pre) * 100;
      return { k: k, name: domName(k), pre: pre, term: term, mv: mv, g: dg.term };
    });
    var domTable = '<div style="overflow:auto;"><table style="width:100%;border-collapse:separate;border-spacing:0;font-size:13px;">' +
      '<thead><tr style="background:#f8fafc;">' + ['Domain', 'Pre-Test P+A', 'Term P+A', 'Movement', 'B · P · A (term)'].map(function (h, i) {
        return '<th style="text-align:' + (i && i < 4 ? 'right' : 'left') + ';padding:9px 10px;font-size:10.5px;letter-spacing:.06em;text-transform:uppercase;color:#64748b;border-bottom:1px solid #e2e8f0;">' + h + '</th>';
      }).join('') + '</tr></thead><tbody>' +
      domRowsData.map(function (r) {
        var arrow = num(r.mv) ? '–' : (r.mv > 0.5 ? '<span style="color:#16a34a;font-weight:800;">↑ +' + r.mv.toFixed(0) + '</span>' : r.mv < -0.5 ? '<span style="color:#dc2626;font-weight:800;">↓ ' + r.mv.toFixed(0) + '</span>' : '<span style="color:#64748b;font-weight:800;">→ 0</span>');
        return '<tr style="border-bottom:1px solid #f1f5f9;">' +
          '<td style="padding:9px 10px;"><div style="font-weight:800;color:' + C.ink + ';">' + esc(r.name) + '</div><div style="font-size:11px;color:#64748b;">' + esc(r.k) + '</div></td>' +
          '<td style="padding:9px 10px;text-align:right;">' + pct(r.pre) + '</td>' +
          '<td style="padding:9px 10px;text-align:right;font-weight:700;">' + pct(r.term) + '</td>' +
          '<td style="padding:9px 10px;text-align:right;">' + arrow + '</td>' +
          '<td style="padding:9px 10px;width:26%;">' + stackBar(r.g, 10) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
    var domChart = barChart(domRowsData.map(function (r) { return { label: r.k, a: num(r.pre) ? 0 : r.pre, b: num(r.term) ? 0 : r.term }; }), 220);
    var domLegend = '<div style="display:flex;gap:14px;margin-top:6px;flex-wrap:wrap;">' + legendDot('#94a3b8', 'Pre-Test P+A') + legendDot(C.P, 'Term P+A') + '</div>';

    // ----- domain tiles: one clear visual per domain -----
    function domColor(v) { return num(v) ? '#94a3b8' : v >= 0.8 ? '#15803d' : v >= 0.6 ? '#22c55e' : '#f59e0b'; }
    function gauge(v, color, size) {
      size = size || 104;
      var r = size / 2 - 9, c = 2 * Math.PI * r, f = num(v) ? 0 : Math.max(0, Math.min(1, v));
      return '<div style="position:relative;width:' + size + 'px;height:' + size + 'px;flex:0 0 auto;">' +
        '<svg width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '">' +
        '<circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="#eef2f7" stroke-width="10"/>' +
        '<circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="' + color + '" stroke-width="10" stroke-linecap="round"' +
        ' stroke-dasharray="' + (c * f).toFixed(1) + ' ' + c.toFixed(1) + '" transform="rotate(-90 ' + size / 2 + ' ' + size / 2 + ')"/></svg>' +
        '<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:19px;font-weight:900;color:' + color + ';">' + pct(v) + '</div></div>';
    }
    var domTiles = '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;">' +
      domRowsData.map(function (r) {
        var col = domColor(r.term), mv = num(r.mv) ? null : Math.round(r.mv);
        var pill = mv === null ? '<span style="background:#f1f5f9;color:#64748b;padding:4px 10px;border-radius:99px;font-size:12px;font-weight:800;">No Pre-Test</span>' :
          (mv > 0 ? '<span style="background:#dcfce7;color:#15803d;padding:4px 10px;border-radius:99px;font-size:12px;font-weight:800;">▲ +' + mv + ' points</span>' :
           mv < 0 ? '<span style="background:#fee2e2;color:#b91c1c;padding:4px 10px;border-radius:99px;font-size:12px;font-weight:800;">▼ ' + mv + ' points</span>' :
           '<span style="background:#f1f5f9;color:#475569;padding:4px 10px;border-radius:99px;font-size:12px;font-weight:800;">● no change</span>');
        return '<div style="border-radius:16px;padding:16px;background:linear-gradient(160deg,#ffffff 0%,#f4fbf7 100%);border:1px solid #d9efe3;box-shadow:0 6px 16px rgba(15,118,110,.08);display:flex;flex-direction:column;gap:12px;">' +
          '<div style="font-size:13.5px;font-weight:800;color:' + C.ink + ';line-height:1.3;min-height:36px;">' + esc(r.name) + '</div>' +
          '<div style="display:flex;align-items:center;gap:14px;">' + gauge(r.term, col) +
            '<div style="display:grid;gap:6px;min-width:0;">' +
              '<div style="font-size:11px;color:#64748b;font-weight:700;text-transform:uppercase;letter-spacing:.06em;">Proficient + Advanced</div>' +
              '<div style="font-size:12.5px;color:#334155;">Pre-Test <b>' + pct(r.pre) + '</b></div>' +
              '<div style="font-size:12.5px;color:#334155;">Term <b style="color:' + col + ';">' + pct(r.term) + '</b></div>' +
            '</div></div>' +
          '<div>' + pill + '</div>' +
          '<div style="display:flex;height:8px;border-radius:99px;overflow:hidden;background:#eef2f7;">' +
            (r.g.n ? ['B', 'P', 'A'].map(function (k) {
              var col2 = { B: '#f97316', P: '#16a34a', A: '#14906f' }[k];
              return r.g[k] ? '<div style="width:' + (r.g[k] / r.g.n * 100).toFixed(2) + '%;background:' + col2 + ';"></div>' : '';
            }).join('') : '') +
          '</div>' +
          '<div style="display:flex;justify-content:space-between;font-size:10.5px;color:#64748b;font-weight:700;">' +
            '<span style="color:#f97316;">B ' + pct(ratio(r.g.B, r.g.n)) + '</span>' +
            '<span style="color:#16a34a;">P ' + pct(ratio(r.g.P, r.g.n)) + '</span>' +
            '<span style="color:#14906f;">A ' + pct(ratio(r.g.A, r.g.n)) + '</span></div>' +
          '</div>';
      }).join('') + '</div>' +
      '<div style="display:flex;gap:16px;margin-top:14px;flex-wrap:wrap;font-size:12px;color:#334155;">' +
        '<span><b style="color:#15803d;">■</b> 80% and above</span><span><b style="color:#22c55e;">■</b> 60–79%</span><span><b style="color:#f59e0b;">■</b> below 60%</span>' +
        '<span style="margin-left:auto;"><b style="color:#f97316;">■</b> Beginner &nbsp; <b style="color:#16a34a;">■</b> Proficient &nbsp; <b style="color:#14906f;">■</b> Advanced</span></div>';

    // ----- CG-wise performance (after domains) -----
    var cgTable = '<div style="overflow:auto;"><table style="width:100%;border-collapse:separate;border-spacing:0;font-size:13px;">' +
      '<thead><tr style="background:#f8fafc;">' +
      ['CG', 'Pre-Test P+A', 'Term P+A', 'Movement'].map(function (h, i) {
        return '<th style="text-align:' + (i ? 'right' : 'left') + ';padding:9px 10px;font-size:10.5px;letter-spacing:.06em;text-transform:uppercase;color:#64748b;border-bottom:1px solid #e2e8f0;">' + h + '</th>';
      }).join('') + '</tr></thead><tbody>' +
      cgRows.map(function (r) {
        var arrow = num(r.mv) ? '–' : (r.mv > 0.5 ? '<span style="color:#16a34a;font-weight:800;">↑ +' + r.mv.toFixed(0) + '</span>' : r.mv < -0.5 ? '<span style="color:#dc2626;font-weight:800;">↓ ' + r.mv.toFixed(0) + '</span>' : '<span style="color:#64748b;font-weight:800;">→ 0</span>');
        var nm = cgName(r.k);
        return '<tr style="border-bottom:1px solid #f1f5f9;">' +
          '<td style="padding:8px 10px;"><div style="font-weight:800;color:' + C.ink + ';">' + esc(r.k) + '</div>' + (nm ? '<div style="font-size:11px;color:#64748b;">' + esc(nm) + '</div>' : '') + '</td>' +
          '<td style="padding:8px 10px;text-align:right;">' + pct(r.pre) + '</td>' +
          '<td style="padding:8px 10px;text-align:right;font-weight:700;">' + pct(r.term) + '</td>' +
          '<td style="padding:8px 10px;text-align:right;">' + arrow + '</td></tr>';
      }).join('') +
      '</tbody></table></div>';
    var cgBars = barChart(cgRows.map(function (r) { return { label: r.k.replace('CG-', 'CG'), a: num(r.pre) ? 0 : r.pre, b: num(r.term) ? 0 : r.term }; }), 220);
    var cgLegend = '<div style="display:flex;gap:14px;margin-top:6px;flex-wrap:wrap;">' + legendDot('#94a3b8', 'Pre-Test P+A') + legendDot(C.P, 'Term P+A') + '</div>';

    // ----- CG-wise performance as a pie: how many curricular goals sit in each band (Term) -----
    var cgBands = [
      { label: '80% and above', min: 0.8, max: 2, color: '#15803d', dark: '#14532d' },
      { label: '60% to 79%', min: 0.6, max: 0.8, color: '#22c55e', dark: '#15803d' },
      { label: 'Below 60%', min: -1, max: 0.6, color: '#f59e0b', dark: '#b45309' }
    ];
    var cgWithTerm = cgRows.filter(function (r) { return !num(r.term); });
    var cgParts = cgBands.map(function (bd) {
      var list = cgWithTerm.filter(function (r) { return r.term >= bd.min && r.term < bd.max; });
      return { v: list.length, color: bd.color, dark: bd.dark, label: bd.label, list: list };
    });
    var cgPie = '<div style="display:grid;grid-template-columns:minmax(220px,300px) 1fr;gap:22px;align-items:center;">' +
      '<div style="display:flex;justify-content:center;">' +
        (cgWithTerm.length ? pie3d(cgParts.map(function (x) { return { v: x.v, color: x.color, dark: x.dark }; }), 260) : '<p style="color:#64748b;font-size:13px;">No curricular goals scored yet.</p>') +
      '</div>' +
      '<div style="display:grid;gap:12px;">' +
        cgParts.map(function (x) {
          var names = x.list.map(function (r) { return r.k; }).join(', ') || 'None';
          return '<div style="border:1px solid #e6efe9;border-radius:12px;padding:10px 14px;background:#ffffff;">' +
            '<div style="display:flex;align-items:center;gap:10px;">' +
              '<span style="width:12px;height:12px;border-radius:3px;background:' + x.color + ';display:inline-block;"></span>' +
              '<b style="font-size:13px;color:' + C.ink + ';">' + esc(x.label) + '</b>' +
              '<span style="margin-left:auto;font-size:18px;font-weight:900;color:' + x.dark + ';">' + x.v + '</span>' +
              '<span style="font-size:11px;color:#64748b;">goals</span></div>' +
            '<div style="font-size:12px;color:#475569;margin-top:6px;line-height:1.5;">' + esc(names) + '</div>' +
          '</div>';
        }).join('') +
        '<div style="font-size:11.5px;color:#64748b;">Each goal is counted once, by its Term share of Proficient + Advanced. Pre-Test to Term movement is shown in the CG table.</div>' +
      '</div></div>';
    // every curricular goal with its own share, below the band pie
    var cgTiles = '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:10px;margin-top:18px;">' +
      cgRows.map(function (r) {
        var tc = domColor(r.term), mv = num(r.mv) ? null : Math.round(r.mv);
        var chg = mv === null ? '<span style="color:#94a3b8;">–</span>' : (mv > 0 ? '<span style="color:#15803d;font-weight:800;">▲ +' + mv + '</span>' : mv < 0 ? '<span style="color:#b91c1c;font-weight:800;">▼ ' + mv + '</span>' : '<span style="color:#64748b;">● 0</span>');
        return '<div style="border:1px solid #e6efe9;border-left:4px solid ' + tc + ';border-radius:12px;padding:10px 12px;background:#ffffff;">' +
          '<div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;">' +
            '<b style="font-size:13px;color:' + C.ink + ';">' + esc(r.k) + '</b>' +
            '<span style="font-size:18px;font-weight:900;color:' + tc + ';">' + pct(r.term) + '</span></div>' +
          '<div style="font-size:11.5px;color:#475569;margin-top:2px;line-height:1.35;min-height:30px;">' + esc(cgName(r.k) || '') + '</div>' +
          '<div style="font-size:11.5px;margin-top:4px;">' + chg + ' <span style="color:#94a3b8;">· Pre-Test ' + pct(r.pre) + '</span></div>' +
        '</div>';
      }).join('') + '</div>';
    var cgVisual = cgPie + cgTiles;

    // ----- level split and domain mix -----
    // Students at each level: each child is placed at the level of their own Term score
    // (Advanced 250 and above, Proficient 150 to 249, Beginner below 150), as in the Student Report.
    var kidLv = { B: 0, P: 0, A: 0 }, kidTotal = 0;
    (data && data.cohort ? data.cohort : []).forEach(function (child) {
      var vals = Object.keys(child.term || {}).map(function (k) { return child.term[k]; }).filter(function (l) { return l === 'B' || l === 'P' || l === 'A'; });
      if (!vals.length) return;
      var w = vals.reduce(function (t, l) { return t + (l === 'A' ? 3 : l === 'P' ? 2 : 1); }, 0);
      var sc = 100 * w / vals.length;
      var lvl = sc >= 250 ? 'A' : sc >= 150 ? 'P' : 'B';
      kidLv[lvl]++; kidTotal++;
    });
    var levelPie = '<div style="display:flex;flex-direction:column;align-items:center;gap:14px;">' +
      pie3d([
        { v: kidLv.B, color: '#a7f3d0', dark: '#6ee7b7' },
        { v: kidLv.P, color: '#22c55e', dark: '#15803d' },
        { v: kidLv.A, color: '#0f766e', dark: '#064e3b' }
      ], 260) +
      '<div style="display:grid;gap:8px;width:100%;max-width:360px;">' +
        [
          { label: 'Beginner', v: kidLv.B, color: '#a7f3d0' },
          { label: 'Proficient', v: kidLv.P, color: '#22c55e' },
          { label: 'Advanced', v: kidLv.A, color: '#0f766e' }
        ].map(function (x) {
          return '<div style="display:flex;align-items:center;gap:10px;font-size:13px;">' +
            '<span style="width:12px;height:12px;border-radius:3px;background:' + x.color + ';display:inline-block;"></span>' +
            '<b style="color:' + C.ink + ';min-width:86px;">' + x.label + '</b>' +
            '<span style="font-weight:900;color:' + C.ink + ';min-width:44px;text-align:right;">' + pct(ratio(x.v, kidTotal)) + '</span>' +
            '<span style="margin-left:auto;color:#475569;">' + x.v + ' student' + (x.v === 1 ? '' : 's') + '</span></div>';
        }).join('') +
        '<div style="margin-top:6px;padding:8px 10px;border-radius:10px;background:#f0faf6;font-size:12px;color:#334155;line-height:1.5;">' +
          '<b>How to read this:</b> ' + kidTotal + ' students have term marks. Each student is placed at the level of their own Term score: Advanced 250 and above, Proficient 150 to 249, Beginner below 150.' +
        '</div>' +
      '</div></div>';

    var domBars = domRowsData.map(function (r) {
      return '<div style="margin:9px 0;"><div style="display:flex;justify-content:space-between;font-size:12px;font-weight:700;color:' + C.ink + ';margin-bottom:4px;gap:8px;"><span>' + esc(r.name) + '</span>' +
        '<span style="color:#64748b;font-weight:600;white-space:nowrap;">P+A ' + pct(ap(r.g)) + '</span></div>' + stackBar(r.g, 12) + '</div>';
    }).join('') + '<div style="display:flex;gap:14px;margin-top:8px;flex-wrap:wrap;">' + legendDot(C.B, 'Beginner') + legendDot(C.P, 'Proficient') + legendDot(C.A, 'Advanced') + '</div>';

    // ----- Panchakosha -----
    var koshaRadar = radar(kosKeys.map(function (k) { var sc = score(R.byKos[k].term); return { label: k, v: num(sc) ? 0 : (sc - 100) / 200 }; }), 280);
    var kosRows = kosKeys.map(function (k) {
      var kg = R.byKos[k], sc = score(kg.term), ps = score(kg.pre), mv = (num(sc) || num(ps)) ? null : sc - ps;
      return '<tr style="border-bottom:1px solid #f1f5f9;">' +
        '<td style="padding:8px 10px;font-weight:800;color:' + C.ink + ';">' + esc(k) + '</td>' +
        '<td style="padding:8px 10px;text-align:right;font-weight:800;color:' + bandColor(bandOf(sc)) + ';">' + (num(sc) ? '–' : Math.round(sc)) + '</td>' +
        '<td style="padding:8px 10px;text-align:right;">' + (mv === null ? '–' : (mv >= 0 ? '+' : '') + Math.round(mv)) + '</td>' +
        '<td style="padding:8px 10px;"><span style="display:inline-block;padding:3px 10px;border-radius:99px;font-size:11px;font-weight:800;color:#fff;background:' + bandColor(bandOf(sc)) + ';">' + esc(bandOf(sc)) + '</span></td></tr>';
    }).join('');
    var kosTable = '<div style="overflow:auto;"><table style="width:100%;border-collapse:separate;border-spacing:0;font-size:13px;">' +
      '<thead><tr style="background:#f8fafc;">' + ['Kosha', 'Term score', 'Change', 'Band'].map(function (h, i) {
        return '<th style="text-align:' + (i === 1 || i === 2 ? 'right' : 'left') + ';padding:9px 10px;font-size:10.5px;letter-spacing:.06em;text-transform:uppercase;color:#64748b;border-bottom:1px solid #e2e8f0;">' + h + '</th>';
      }).join('') + '</tr></thead><tbody>' + kosRows + '</tbody></table></div>';

    // ----- conversion and progress -----
    var domConv = sortKeys(R.domPaired).map(function (k) {
      var dp = R.domPaired[k];
      return { label: domName(k), v: dp.bPre ? dp.bToPA / dp.bPre : 0, text: dp.bPre ? pct(dp.bToPA / dp.bPre) : '–', color: '#0f8f6b' };
    }).filter(function (r) { return r.text !== '–'; });
    var progRows = sortKeys(R.domPaired).map(function (k) {
      var dp = R.domPaired[k], upPct = dp.n ? dp.up / dp.n : 0;
      return { label: domName(k), v: upPct, text: pct(upPct), color: C.P };
    });

    // ----- domain progress and conversion, merged: one row per domain -----
    var domMergedRows = sortKeys(R.domPaired).map(function (k) {
      var dp = R.domPaired[k];
      return { name: domName(k), code: k, up: dp.n ? dp.up / dp.n : null, conv: dp.bPre ? dp.bToPA / dp.bPre : null, nUp: dp.n, nBeg: dp.bPre };
    });
    var domMerged = domMergedRows.length ? '<div style="display:grid;gap:10px;">' +
      '<div style="display:grid;grid-template-columns:minmax(170px,240px) 1fr 1fr;gap:14px;padding:0 10px 4px;font-size:10.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#64748b;">' +
        '<span>Domain</span><span>Moved up one level</span><span>Beginner → Proficient / Advanced</span></div>' +
      '<div style="padding:0 10px 6px;font-size:11.5px;color:#64748b;line-height:1.4;">Share of observed children who moved up one level between observations (for example Beginner → Proficient, or Proficient → Advanced).</div>' +
      domMergedRows.map(function (r) {
        function row(v, color, nTxt) {
          var w = num(v) ? 0 : v * 100;
          return '<div style="display:flex;align-items:center;gap:8px;"><div style="flex:1;height:11px;background:#eef2f7;border-radius:99px;overflow:hidden;"><div style="height:100%;width:' + w.toFixed(1) + '%;background:' + color + ';border-radius:99px;"></div></div>' +
            '<span style="width:44px;text-align:right;font-size:13px;font-weight:900;color:' + color + ';">' + pct(v) + '</span></div>' +
            (nTxt ? '<div style="font-size:10.5px;color:#64748b;">' + nTxt + '</div>' : '');
        }
        return '<div style="display:grid;grid-template-columns:minmax(170px,240px) 1fr 1fr;gap:14px;align-items:center;padding:12px 10px;border-radius:12px;background:#fbfdfc;border:1px solid #eef2f7;">' +
          '<div style="min-width:0;"><div style="font-size:13px;font-weight:800;color:' + C.ink + ';line-height:1.3;">' + esc(r.name) + '</div>' +
            '<div style="font-size:11px;color:#64748b;">' + esc(r.code) + '</div></div>' +
          '<div style="display:grid;gap:3px;">' + row(r.up, '#16a34a', r.nUp ? r.nUp + ' paired observations' : '') + '</div>' +
          '<div style="display:grid;gap:3px;">' + row(r.conv, '#0f8f6b', r.nBeg ? r.nBeg + ' started at Beginner' : '') + '</div>' +
        '</div>';
      }).join('') + '</div>' :
      '<p style="color:#64748b;font-size:13px;margin:0;">Needs paired Pre-Test and Term data.</p>';

    // ----- findings and recommendations -----
    var findings = [];
    if (!num(sri)) findings.push('Readiness: ' + pct(sri) + ' of term marks are at Proficient or Advanced.');
    if (best) findings.push('Biggest CG improvement: ' + best.k + ', up ' + best.mv.toFixed(0) + ' points in Proficient + Advanced share.');
    if (paired_has(R)) findings.push(pct(R.paired.n ? R.paired.up / R.paired.n : null) + ' of paired observations moved up a level; ' + pct(R.paired.n ? R.paired.down / R.paired.n : null) + ' slipped.');
    if (!num(cpi)) findings.push('Class performance index: ' + Math.round(cpi) + ' of 300 (' + cpiBand + ').');
    var recs = [];
    if (weakest) recs.push('Strengthen ' + weakest.k + ' through practice that is planned and repeated.');
    if (paired_has(R) && R.paired.n && R.paired.down / R.paired.n > 0.05) recs.push('Review the observations that slipped, since more than 5% of paired marks went down.');
    if (!num(conv) && conv < 0.6) recs.push('Give Beginner children extra, playful practice to move them to Proficient.');
    if (!recs.length) recs.push('Keep the current practice and check the next term’s marks for the same pattern.');
    var listStyle = 'margin:0;padding-left:18px;line-height:1.7;font-size:14px;color:#1e293b;';

    var footer = '<div style="text-align:center;padding:14px;border-radius:14px;background:linear-gradient(90deg,#0b4f3f,#14a07a);color:#fff;font-weight:700;letter-spacing:.04em;">' +
      '⭐ Every child holistically developed · every classroom joyfully learning ⭐</div>';

    root.__freshData = function () { return data; };
    return '<div id="school-fresh-root" class="hpc-fresh" style="width:100%;max-width:none;margin:0;box-sizing:border-box;font-family:inherit;display:grid;grid-template-columns:minmax(0,1fr);gap:16px;background:linear-gradient(180deg,#f5f3ff 0%,#f8fafc 60%);padding:18px;border-radius:22px;border:0;overflow:visible;">' +
      '<style>' +
        'body.fresh-printing *{visibility:hidden !important;}' +
        'body.fresh-printing #school-fresh-root, body.fresh-printing #school-fresh-root *{visibility:visible !important;}' +
        'body.fresh-printing #school-fresh-root{position:absolute !important;left:0;top:0;width:100% !important;padding:0 !important;background:#fff !important;}' +
        'body.fresh-printing #school-fresh-root section{break-inside:avoid;page-break-inside:avoid;}' +
        'body.fresh-printing #school-fresh-root .no-print{display:none !important;}</style>' +
      header +
      card('Key metrics', '⚡', kpis, '#0f7a5e') +
      card('Domain-wise progress (Proficient + Advanced share)', '🗂️', domTiles, '#0f766e') +
      card('CG-wise performance · Pre-Test vs Term', '🧩', cgVisual, '#0f7a5e') +
      card('Overall level split (term)', '🥧', levelPie, '#16a34a') +
      '<div style="' + g2 + '">' +
        card('Panchakosha profile (term score, 100–300)', '🧘', koshaRadar + '<div style="font-size:12px;color:#64748b;text-align:center;margin-top:4px;">Outer ring = 300 · inner = 100</div>', '#14906f') +
        card('Panchakosha mapping (holistic NEP alignment)', '🌿', kosTable, '#14906f') +
      '</div>' +
      '<div style="' + g2 + '">' +
      card('Domain progress and conversion', '🚀', domMerged, '#0f8f6b') +
      '</div>' +
      '<div style="' + g2 + '">' +
        card('Key findings', '✅', '<ul style="' + listStyle + '">' + (findings.length ? findings.map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('') : '<li>No term marks recorded yet.</li>') + '</ul>', '#16a34a') +
        card('Recommendations', '🎯', '<ul style="' + listStyle + '">' + recs.map(function (r) { return '<li>' + esc(r) + '</li>'; }).join('') + '</ul>', '#14a07a') +
      '</div>' +
      footer + '</div>';
  }
  function paired_has(R) { return !!(R.paired && R.paired.n); }

  // Download PDF: builds the PDF file directly (no print dialog). Pages are A3 landscape.
  // The report is copied at 1120px wide, its charts are turned into images, and the picture is
  // cut into landscape pages (420 x 297 mm, 8 mm margins). Needs jsPDF and html2canvas.
  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var sc = document.createElement('script');
      sc.src = src; sc.onload = resolve; sc.onerror = function () { reject(new Error('Could not load ' + src)); };
      document.head.appendChild(sc);
    });
  }
  function ensureLibs() {
    var jobs = [];
    if (!(root.jspdf && root.jspdf.jsPDF)) jobs.push(loadScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'));
    if (!root.html2canvas) jobs.push(loadScript('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js'));
    return Promise.all(jobs);
  }
  function svgToImage(svgEl, w, h) {
    var clone = svgEl.cloneNode(true);
    clone.setAttribute('width', w); clone.setAttribute('height', h);
    if (!clone.getAttribute('xmlns')) clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    var xml = new XMLSerializer().serializeToString(clone);
    var img = document.createElement('img');
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml);
    img.style.width = w + 'px'; img.style.height = h + 'px'; img.style.display = 'block';
    return img;
  }
  // Page breaks that never cut through a box: a break is allowed only where no box that fits on
  // one page is split. Each page takes the lowest allowed break within one page's height.
  function pageBreaks(holder, pageCss, totalCss) {
    var base = holder.getBoundingClientRect().top;
    var rects = [];
    holder.querySelectorAll('*').forEach(function (e) {
      var r = e.getBoundingClientRect();
      if (r.height >= 1) rects.push({ t: r.top - base, b: r.bottom - base });
    });
    var fits = rects.filter(function (o) { return o.b - o.t <= pageCss; });
    var cuts = [0], y0 = 0;
    while (y0 < totalCss - 1) {
      var limit = y0 + pageCss;
      if (limit >= totalCss) { cuts.push(totalCss); break; }
      var best = -1;
      rects.forEach(function (R) {
        [R.t, R.b].forEach(function (c) {
          if (c <= y0 + 20 || c > limit || c <= best) return;
          var split = fits.some(function (o) { return o.t < c - 0.5 && o.b > c + 0.5; });
          if (!split) best = c;
        });
      });
      if (best < 0) best = limit;
      cuts.push(best); y0 = best;
    }
    return cuts;
  }
  root.HPCSchoolFreshPrint = function () {
    var el = document.getElementById('school-fresh-root');
    if (!el) return;
    var btn = el.querySelector('.no-print button');
    if (btn) { btn.disabled = true; btn.textContent = 'Preparing PDF…'; }
    var done = function () { if (btn) { btn.disabled = false; btn.textContent = '⬇ Download PDF'; } };
    ensureLibs().then(function () {
      var jsPDF = root.jspdf.jsPDF, PX_W = 1120;
      var holder = document.createElement('div');
      holder.style.cssText = 'position:fixed;left:-10000px;top:0;width:' + PX_W + 'px;background:#ffffff;';
      var copy = el.cloneNode(true);
      copy.style.cssText = 'width:' + PX_W + 'px;max-width:none;margin:0;background:#f5f3ff;';
      copy.querySelectorAll('.no-print').forEach(function (n) { n.remove(); });
      // swap each chart (inline SVG) for an image, so the capture keeps the charts
      var origSvgs = el.querySelectorAll('svg'), copySvgs = copy.querySelectorAll('svg');
      for (var i = 0; i < copySvgs.length; i++) {
        var r = origSvgs[i] ? origSvgs[i].getBoundingClientRect() : copySvgs[i].getBoundingClientRect();
        var w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
        if (copySvgs[i].parentNode) copySvgs[i].parentNode.replaceChild(svgToImage(copySvgs[i], w, h), copySvgs[i]);
      }
      holder.appendChild(copy);
      document.body.appendChild(holder);
      var imgs = Array.prototype.slice.call(holder.querySelectorAll('img'));
      return Promise.all(imgs.map(function (im) {
        return im.complete ? null : new Promise(function (res) { im.onload = im.onerror = res; });
      })).then(function () {
        return root.html2canvas(holder, { scale: 2, backgroundColor: '#ffffff', useCORS: true, windowWidth: PX_W, logging: false });
      }).then(function (canvas) {
        // Every page is A3 landscape (420 x 297 mm, 8 mm margins). The report is set to the page
        // width and cut into as many landscape pages as it needs, top to bottom.
        var doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a3' });
        var pageW = 420, pageH = 297, m = 8;
        var maxW = pageW - 2 * m, maxH = pageH - 2 * m;
        var mmPerPx = maxW / canvas.width;
        var k = canvas.width / PX_W;                 // canvas pixels per CSS pixel
        var pageCss = maxH / (maxW / PX_W);          // CSS pixels that fit one landscape page
        var cuts = pageBreaks(holder, pageCss, holder.offsetHeight);
        for (var c = 0; c < cuts.length - 1; c++) {
          var y0 = cuts[c], hCss = cuts[c + 1] - cuts[c];
          var part = document.createElement('canvas');
          part.width = canvas.width; part.height = Math.max(1, Math.round(hCss * k));
          var ctx = part.getContext('2d');
          ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, part.width, part.height);
          ctx.drawImage(canvas, 0, Math.round(y0 * k), canvas.width, part.height, 0, 0, canvas.width, part.height);
          if (c > 0) doc.addPage('a3', 'landscape');
          // Centre this page's part of the report on the page, both ways: a short part sits in the
          // middle of the landscape page instead of hanging from the top margin.
          var drawW = maxW, drawH = hCss * (maxW / PX_W);
          var drawX = m + (maxW - drawW) / 2, drawY = m + (maxH - drawH) / 2;
          doc.addImage(part.toDataURL('image/jpeg', 0.92), 'JPEG', drawX, drawY, drawW, drawH);
        }
        // File name: "School report - <school name> - <class>.pdf", e.g. "School report - Maneklal Mehta M.P.S. - Junior KG A.pdf"
        var fileSchool = (typeof myClassInfo !== 'undefined' && myClassInfo && myClassInfo.school_name) || '';
        var fileClass = (typeof myClassInfo !== 'undefined' && myClassInfo && myClassInfo.class_name) || '';
        var fileName = ['School report', fileSchool, fileClass].filter(Boolean).join(' - ')
          .replace(/[\\\/:*?"<>|]+/g, '').replace(/\s+/g, ' ').trim() + '.pdf';
        doc.save(fileName);
        holder.remove();
      });
    }).catch(function (err) {
      console.error('School report PDF failed:', err);
      alert('Could not make the PDF: ' + (err && err.message ? err.message : err));
    }).then(done, done);
  };
  // Redraw the open report once the attendance figure arrives
  root.__freshRefresh = function () {
    var holder = document.getElementById('school-fresh-root');
    if (holder && holder.isConnected && typeof root.__freshData === 'function') holder.innerHTML = render(root.__freshData());
  };

  // Replace the old report renderer with the fresh one. Same signature: render(data) → HTML.
  BASE.render = render;
  BASE.renderFresh = render;
})(typeof window !== 'undefined' ? window : globalThis);
