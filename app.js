/* ===================================================================
   Employment Passport — PROTOTYPE v0.5
   A lightweight prototype (vanilla JS, no build step). Data lives in
   the browser's localStorage. Mimics the full app's core ideas:
   certificates with content hashes + on-chain-style verification,
   a job marketplace, auto-generated contracts on hire, BMET oversight
   with certificate revocation + per-center trust scores, and an
   activity log. Roles: Training Center, Worker, Company, BMET.
   =================================================================== */

var DB_KEY = "shadow_ep_db_v5";
var SESSION_KEY = "shadow_ep_session_v5";

var PASSWORDS = { ttc: "ttc123", company: "comp123", bmet: "bmet123", worker: "worker123" };

var TABS = {
  ttc:     [{ id: "issue", label: "Issue Certificate" }, { id: "issued", label: "Issued Certificates" }],
  worker:  [{ id: "certs", label: "My Certificates" }, { id: "jobs", label: "Find Jobs" }, { id: "apps", label: "My Applications" }],
  company: [{ id: "post", label: "Post Job" }, { id: "myjobs", label: "My Jobs" }, { id: "applicants", label: "Applicants" }],
  bmet:    [{ id: "overview", label: "Overview" }, { id: "certs", label: "Certificates" }, { id: "centers", label: "Training Centers" }, { id: "activity", label: "Activity Log" }]
};

/* transient UI state (not persisted) */
var UI = { tab: null, verified: {}, jobSearch: "" };

/* ---------------------- storage helpers ---------------------- */
function loadDB() {
  try { return JSON.parse(localStorage.getItem(DB_KEY)); } catch (e) { return null; }
}
function saveDB(db) { localStorage.setItem(DB_KEY, JSON.stringify(db)); }

function seedIfEmpty() {
  var db = loadDB();
  if (db) return db;
  db = { certs: [], jobs: [], apps: [], contracts: [], log: [] };
  addCert(db, "Rahim Uddin", "Welding", 3, "Dhaka Technical Training Center", "2023-01-15");
  addCert(db, "Karim Hossain", "Electrical", 4, "Chittagong Skills Institute", "2023-02-02");
  db.jobs.push(mkJob("Construction Welder", "Gulf Construction", "Welding", 50000));
  db.jobs.push(mkJob("Site Electrician", "Saudi Builders", "Electrical", 45000));
  logEvent(db, "System seeded with demo data");
  saveDB(db);
  return db;
}

function getSession() {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY)); } catch (e) { return null; }
}
function setSession(s) {
  if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
  else localStorage.removeItem(SESSION_KEY);
}

/* ---------------------- domain helpers ---------------------- */
function uid(p) { return p + "-" + Math.floor(1000 + Math.random() * 9000); }
function esc(s) { return ("" + s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
function today() {
  var d = new Date(), p = function (n) { return ("0" + n).slice(-2); };
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
}
function now() { return new Date().toLocaleString(); }
function sameName(a, b) { return ("" + a).trim().toLowerCase() === ("" + b).trim().toLowerCase(); }

/* tiny deterministic "content hash" (for demo only — not real crypto) */
function hashOf(str) {
  var h = 0;
  for (var i = 0; i < str.length; i++) { h = (h * 31 + str.charCodeAt(i)) | 0; }
  var hex = (h >>> 0).toString(16);
  while (hex.length < 8) hex = "0" + hex;
  return "0x" + hex;
}

function addCert(db, worker, skill, level, issuer, date) {
  var id = uid("C");
  var hash = hashOf(id + worker + skill + level + issuer + date);
  db.certs.push({ id: id, worker: worker, skill: skill, level: level, issuer: issuer, date: date, hash: hash, revoked: false });
  return id;
}
function mkJob(title, company, skill, salary) {
  return { id: uid("J"), title: title, company: company, skill: skill, salary: salary, status: "open", date: today() };
}
function findJob(db, id) { for (var i = 0; i < db.jobs.length; i++) if (db.jobs[i].id === id) return db.jobs[i]; return null; }
function logEvent(db, text) { db.log.unshift({ id: uid("L"), when: now(), text: text }); }

/* ---------------------- toasts ---------------------- */
function toast(msg, type) {
  var wrap = document.getElementById("toast");
  var el = document.createElement("div");
  el.className = "toast" + (type ? " " + type : "");
  el.innerHTML = msg;
  wrap.appendChild(el);
  setTimeout(function () { el.style.opacity = "0"; el.style.transition = "opacity .3s"; }, 2600);
  setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 3000);
}

/* ---------------------- top-level render ---------------------- */
function render() {
  seedIfEmpty();
  var s = getSession();
  var box = document.getElementById("userbox");

  if (!s) { box.innerHTML = ""; renderLogin(); return; }

  box.innerHTML =
    '<span>' + esc(roleName(s.role)) + '</span> · <b>' + esc(s.name) + '</b>' +
    (s.did ? ' <span class="mono">' + esc(s.did) + '</span>' : '') +
    ' <button class="ghost sm" onclick="doLogout()">Log out</button>';

  // make sure the active tab belongs to this role
  var roleTabs = TABS[s.role];
  if (!roleTabs.some(function (t) { return t.id === UI.tab; })) UI.tab = roleTabs[0].id;

  var html = tabBar(s.role);
  if (s.role === "ttc") html += ttcContent(s);
  else if (s.role === "worker") html += workerContent(s);
  else if (s.role === "company") html += companyContent(s);
  else if (s.role === "bmet") html += bmetContent(s);
  document.getElementById("app").innerHTML = html;
}

function roleName(r) {
  return { ttc: "Training Center", company: "Company", bmet: "BMET Admin", worker: "Worker" }[r] || r;
}
function tabBar(role) {
  var h = '<div class="tabs">';
  TABS[role].forEach(function (t) {
    h += '<button class="tab' + (t.id === UI.tab ? " active" : "") + '" onclick="setTab(\'' + t.id + '\')">' + esc(t.label) + '</button>';
  });
  return h + '</div>';
}
function setTab(id) { UI.tab = id; render(); }

/* ---------------------- LOGIN ---------------------- */
function renderLogin() {
  var h = '<div class="loginwrap"><div class="card"><div class="card-head">Sign in</div><div class="card-body">';
  h += '<div class="formrow"><label>Role</label><select id="li_role" onchange="loginRoleChanged()">' +
    '<option value="worker">Worker</option><option value="ttc">Training Center</option>' +
    '<option value="company">Company</option><option value="bmet">BMET (Admin)</option></select></div>';
  h += '<div class="formrow" id="li_namerow"><label id="li_namelbl">Name</label><input type="text" id="li_name"></div>';
  h += '<div class="formrow"><label>Password</label><input type="password" id="li_pass" onkeydown="if(event.key===\'Enter\')doLogin()"></div>';
  h += '<div class="formrow"><label></label><button class="primary" onclick="doLogin()">Sign in</button></div>';
  h += '<div class="hint" style="margin-top:14px;border-top:1px solid var(--border);padding-top:12px">' +
    '<b>Demo accounts</b><br>Worker — any name · <b>worker123</b><br>Training Center — <b>ttc123</b><br>' +
    'Company — company name · <b>comp123</b><br>BMET Admin — <b>bmet123</b></div>';
  h += '</div></div></div>';
  document.getElementById("app").innerHTML = h;
  loginRoleChanged();
}
function loginRoleChanged() {
  var role = document.getElementById("li_role").value;
  var row = document.getElementById("li_namerow"), lbl = document.getElementById("li_namelbl");
  if (role === "worker") { row.style.display = ""; lbl.textContent = "Your name"; }
  else if (role === "company") { row.style.display = ""; lbl.textContent = "Company name"; }
  else row.style.display = "none";
}
function doLogin() {
  var role = document.getElementById("li_role").value;
  var name = (document.getElementById("li_name").value || "").trim();
  var pass = document.getElementById("li_pass").value || "";
  if (pass !== PASSWORDS[role]) { toast("Wrong password — check the demo accounts list.", "bad"); return; }

  var sess = { role: role };
  if (role === "worker") {
    if (!name) { toast("Please type your name.", "bad"); return; }
    sess.name = name;
    sess.did = "did:demo:" + hashOf(name.toLowerCase()).slice(2);
  } else if (role === "company") { sess.name = name || "My Company Ltd"; }
  else if (role === "ttc") { sess.name = "Dhaka Technical Training Center"; }
  else if (role === "bmet") { sess.name = "BMET"; }

  setSession(sess);
  UI.tab = null;
  render();
  toast("Welcome, " + esc(sess.name) + "!", "ok");
}
function doLogout() { setSession(null); UI.tab = null; render(); }

/* ---------------------- shared pieces ---------------------- */
function card(title, sub, body) {
  return '<div class="card"><div class="card-head">' + esc(title) +
    (sub ? ' <span class="sub">— ' + esc(sub) + '</span>' : '') +
    '</div><div class="card-body">' + body + '</div></div>';
}
function levelBadge(l) { return '<span class="badge b-neutral">Level ' + esc(l) + '</span>'; }

function certTable(certs, opts) {
  opts = opts || {};
  if (!certs.length) return '<div class="empty">No certificates.</div>';
  var h = '<table class="grid"><tr><th>Certificate</th><th>Worker</th><th>Skill</th><th>Level</th><th>Issued by</th><th>Anchor hash</th><th>Status</th>';
  if (opts.actions) h += '<th></th>';
  h += '</tr>';
  certs.forEach(function (c) {
    var status = c.revoked
      ? '<span class="badge b-bad">revoked</span>'
      : (UI.verified[c.id] ? '<span class="badge b-ok">verified ✓</span>' : '<span class="badge b-neutral">anchored</span>');
    h += '<tr><td class="mono">' + esc(c.id) + '</td><td>' + esc(c.worker) + '</td><td>' + esc(c.skill) +
      '</td><td>' + levelBadge(c.level) + '</td><td>' + esc(c.issuer) + '</td><td class="mono">' + esc(c.hash) +
      '</td><td>' + status + '</td>';
    if (opts.actions) h += '<td>' + opts.actions(c) + '</td>';
    h += '</tr>';
  });
  return h + '</table>';
}

/* ---------------------- TRAINING CENTER ---------------------- */
function ttcContent(s) {
  var db = loadDB();
  if (UI.tab === "issue") {
    var b = '<div class="formrow"><label>Worker name</label><input type="text" id="c_worker"></div>' +
      '<div class="formrow"><label>Skill</label><input type="text" id="c_skill" placeholder="e.g. Welding"></div>' +
      '<div class="formrow"><label>Level</label><select id="c_level"><option>1</option><option>2</option><option selected>3</option><option>4</option><option>5</option></select></div>' +
      '<div class="formrow"><label></label><button class="primary" onclick="issueCert()">Issue certificate</button></div>' +
      '<div class="hint">A content hash is computed and "anchored" — companies can later verify it.</div>';
    return card("Issue a skill certificate", s.name, b);
  }
  return card("Certificates issued (all centers)", null, certTable(db.certs));
}
function issueCert() {
  var worker = (document.getElementById("c_worker").value || "").trim();
  var skill = (document.getElementById("c_skill").value || "").trim();
  var level = parseInt(document.getElementById("c_level").value, 10);
  if (!worker || !skill) { toast("Enter a worker name and skill.", "bad"); return; }
  var s = getSession(), db = loadDB();
  var id = addCert(db, worker, skill, level, s.name, today());
  logEvent(db, s.name + " issued " + skill + " L" + level + " to " + worker + " (" + id + ")");
  saveDB(db);
  toast("Certificate " + id + " issued to " + esc(worker) + ".", "ok");
  UI.tab = "issued"; render();
}

/* ---------------------- WORKER ---------------------- */
function workerContent(s) {
  var db = loadDB();
  var myCerts = db.certs.filter(function (c) { return sameName(c.worker, s.name); });
  var myApps = db.apps.filter(function (a) { return sameName(a.worker, s.name); });
  var myContracts = db.contracts.filter(function (k) { return sameName(k.worker, s.name); });

  if (UI.tab === "certs") {
    return card("My certificates", s.did, certTable(myCerts) +
      '<div class="hint" style="margin-top:10px">Certificates are issued by Training Centers. Ask your center if one is missing.</div>');
  }

  if (UI.tab === "jobs") {
    var b = '<div class="formrow"><label>Search</label><input type="text" id="jobq" value="' + esc(UI.jobSearch) +
      '" placeholder="skill or title…" oninput="filterJobs()"></div><div id="jobResults">' + jobResults(db, s) + '</div>';
    return card("Find jobs", null, b);
  }

  // applications tab
  var h = '';
  if (!myApps.length) h += '<div class="empty">You have not applied to any job yet.</div>';
  else {
    h += '<table class="grid"><tr><th>Job</th><th>Company</th><th>Skill</th><th>Status</th></tr>';
    myApps.forEach(function (a) {
      var job = findJob(db, a.jobId);
      var st = a.status === "hired" ? '<span class="badge b-ok">HIRED</span>' : '<span class="badge b-wait">pending</span>';
      h += '<tr><td>' + esc(job ? job.title : a.jobId) + '</td><td>' + esc(job ? job.company : "?") +
        '</td><td>' + esc(job ? job.skill : "") + '</td><td>' + st + '</td></tr>';
    });
    h += '</table>';
  }
  var out = card("My applications", null, h);

  var cb = '';
  if (!myContracts.length) cb = '<div class="empty">No contracts yet — you get one when a company hires you.</div>';
  else {
    cb = '<table class="grid"><tr><th>Contract</th><th>Position</th><th>Employer</th><th>Salary</th><th>Date</th><th>Status</th></tr>';
    myContracts.forEach(function (k) {
      cb += '<tr><td class="mono">' + esc(k.id) + '</td><td>' + esc(k.position) + '</td><td>' + esc(k.company) +
        '</td><td>' + esc(k.salary) + '</td><td>' + esc(k.date) + '</td><td><span class="badge b-ok">signed</span></td></tr>';
    });
    cb += '</table>';
  }
  return out + card("My contracts", null, cb);
}

function jobResults(db, s) {
  var myApps = db.apps.filter(function (a) { return sameName(a.worker, s.name); });
  var q = (UI.jobSearch || "").toLowerCase();
  var jobs = db.jobs.filter(function (j) {
    if (j.status !== "open") return false;
    if (!q) return true;
    return (j.title + " " + j.skill + " " + j.company).toLowerCase().indexOf(q) >= 0;
  });
  if (!jobs.length) return '<div class="empty">No open jobs match.</div>';
  var h = '<table class="grid"><tr><th>Job</th><th>Company</th><th>Skill needed</th><th>Salary</th><th></th></tr>';
  jobs.forEach(function (j) {
    var applied = myApps.some(function (a) { return a.jobId === j.id; });
    var action = applied ? '<span class="badge b-wait">applied</span>'
      : '<button class="primary sm" onclick="applyJob(\'' + j.id + '\')">Apply</button>';
    h += '<tr><td>' + esc(j.title) + '</td><td>' + esc(j.company) + '</td><td>' + esc(j.skill) +
      '</td><td>' + esc(j.salary) + '</td><td>' + action + '</td></tr>';
  });
  return h + '</table>';
}
function filterJobs() {
  UI.jobSearch = document.getElementById("jobq").value;
  document.getElementById("jobResults").innerHTML = jobResults(loadDB(), getSession());
}
function applyJob(jobId) {
  var s = getSession(), db = loadDB();
  if (db.apps.some(function (a) { return a.jobId === jobId && sameName(a.worker, s.name); })) {
    toast("You already applied to this job.", "bad"); return;
  }
  db.apps.push({ id: uid("A"), jobId: jobId, worker: s.name, status: "pending", date: today() });
  var job = findJob(db, jobId);
  logEvent(db, s.name + " applied to " + (job ? job.title : jobId) + (job ? " @ " + job.company : ""));
  saveDB(db);
  toast("Application sent.", "ok");
  render();
}

/* ---------------------- COMPANY ---------------------- */
function companyContent(s) {
  var db = loadDB();
  var myJobs = db.jobs.filter(function (j) { return sameName(j.company, s.name); });

  if (UI.tab === "post") {
    var b = '<div class="formrow"><label>Job title</label><input type="text" id="j_title"></div>' +
      '<div class="formrow"><label>Skill needed</label><input type="text" id="j_skill" placeholder="e.g. Welding"></div>' +
      '<div class="formrow"><label>Salary</label><input type="number" id="j_salary" value="40000"></div>' +
      '<div class="formrow"><label></label><button class="primary" onclick="postJob()">Post job</button></div>';
    return card("Post a new job", s.name, b);
  }

  if (UI.tab === "myjobs") {
    var h = '';
    if (!myJobs.length) h = '<div class="empty">You have not posted any jobs.</div>';
    else {
      h = '<table class="grid"><tr><th>Job</th><th>Skill</th><th>Salary</th><th>Applicants</th><th>Status</th></tr>';
      myJobs.forEach(function (j) {
        var cnt = db.apps.filter(function (a) { return a.jobId === j.id; }).length;
        var st = j.status === "open" ? '<span class="badge b-ok">open</span>' : '<span class="badge b-neutral">filled</span>';
        h += '<tr><td>' + esc(j.title) + '</td><td>' + esc(j.skill) + '</td><td>' + esc(j.salary) +
          '</td><td>' + cnt + '</td><td>' + st + '</td></tr>';
      });
      h += '</table>';
    }
    return card("My posted jobs", null, h);
  }

  // applicants tab
  var body = '', any = false;
  myJobs.forEach(function (job) {
    var apps = db.apps.filter(function (a) { return a.jobId === job.id; });
    if (!apps.length) return;
    any = true;
    body += '<p style="margin:14px 0 6px"><b>' + esc(job.title) + '</b> · needs <i>' + esc(job.skill) + '</i> · ' +
      (job.status === "open" ? '<span class="badge b-ok">open</span>' : '<span class="badge b-neutral">filled</span>') + '</p>';
    body += '<table class="grid"><tr><th>Worker</th><th>Certificates</th><th>Match</th><th>Status</th><th></th></tr>';
    apps.forEach(function (a) {
      var wCerts = db.certs.filter(function (c) { return sameName(c.worker, a.worker); });
      var certStr = wCerts.length ? wCerts.map(function (c) {
        var tag = c.revoked ? ' <span class="badge b-bad">revoked</span>' : '';
        return esc(c.skill + " L" + c.level) + tag;
      }).join("<br>") : '<span class="empty">none</span>';
      var match = wCerts.find(function (c) { return sameName(c.skill, job.skill) && !c.revoked; });
      var matchCell = match
        ? '<span class="badge b-ok">has skill ✓</span> <button class="sm ghost" onclick="verifyCert(\'' + match.id + '\')">verify</button>'
        : '<span class="badge b-wait">not verified</span>';
      var st = a.status === "hired" ? '<span class="badge b-ok">HIRED</span>' : '<span class="badge b-wait">pending</span>';
      var action = (a.status === "hired") ? '—'
        : '<button class="primary sm" onclick="hire(\'' + a.id + '\')">Hire</button>';
      body += '<tr><td>' + esc(a.worker) + '</td><td>' + certStr + '</td><td>' + matchCell +
        '</td><td>' + st + '</td><td>' + action + '</td></tr>';
    });
    body += '</table>';
  });
  if (!any) body = '<div class="empty">No applicants yet.</div>';
  return card("Applicants — review, verify & hire", null, body);
}
function postJob() {
  var title = (document.getElementById("j_title").value || "").trim();
  var skill = (document.getElementById("j_skill").value || "").trim();
  var salary = parseInt(document.getElementById("j_salary").value, 10) || 0;
  if (!title || !skill) { toast("Enter a job title and skill.", "bad"); return; }
  var s = getSession(), db = loadDB();
  db.jobs.push(mkJob(title, s.name, skill, salary));
  logEvent(db, s.name + " posted job: " + title + " (" + skill + ", " + salary + ")");
  saveDB(db);
  toast("Job posted.", "ok");
  UI.tab = "myjobs"; render();
}
function verifyCert(certId) {
  var db = loadDB();
  var c = db.certs.filter(function (x) { return x.id === certId; })[0];
  if (!c) { toast("Certificate not found.", "bad"); return; }
  if (c.revoked) { toast("✗ " + certId + " has been REVOKED by BMET.", "bad"); return; }
  var ok = hashOf(c.id + c.worker + c.skill + c.level + c.issuer + c.date) === c.hash;
  if (ok) {
    UI.verified[certId] = true;
    toast("✓ " + certId + " verified · anchor " + c.hash, "ok");
    render();
  } else { toast("✗ hash mismatch — certificate tampered.", "bad"); }
}
function hire(appId) {
  var db = loadDB();
  var a = db.apps.filter(function (x) { return x.id === appId; })[0];
  if (!a) return;
  a.status = "hired";
  var job = findJob(db, a.jobId);
  if (job) job.status = "filled";
  var k = { id: uid("K"), worker: a.worker, company: job ? job.company : "?", position: job ? job.title : "?", salary: job ? job.salary : 0, date: today() };
  db.contracts.push(k);
  logEvent(db, (job ? job.company : "Company") + " hired " + a.worker + " as " + (job ? job.title : "?") + " (contract " + k.id + ")");
  saveDB(db);
  toast("Hired " + esc(a.worker) + " · contract " + k.id + " created.", "ok");
  render();
}

/* ---------------------- BMET ---------------------- */
function bmetContent(s) {
  var db = loadDB();

  if (UI.tab === "overview") {
    var workers = {};
    db.certs.forEach(function (c) { workers[c.worker.toLowerCase()] = 1; });
    db.apps.forEach(function (a) { workers[a.worker.toLowerCase()] = 1; });
    var hired = db.contracts.length;
    var stats = [
      [Object.keys(workers).length, "Workers"], [db.certs.length, "Certificates"],
      [db.jobs.length, "Jobs"], [db.apps.length, "Applications"], [hired, "Hired"],
      [db.certs.filter(function (c) { return c.revoked; }).length, "Revoked"]
    ];
    var g = '<div class="stats">';
    stats.forEach(function (x) { g += '<div class="stat"><div class="n">' + x[0] + '</div><div class="l">' + x[1] + '</div></div>'; });
    g += '</div>';
    var recent = db.log.slice(0, 5).map(function (l) { return '<div style="padding:4px 0;border-bottom:1px solid var(--border)"><span class="mono">' + esc(l.when) + '</span> — ' + esc(l.text) + '</div>'; }).join("") || '<div class="empty">no activity</div>';
    return card("Network overview", null, g) + card("Recent activity", null, recent);
  }

  if (UI.tab === "certs") {
    return card("All certificates — revoke if fraudulent", null,
      certTable(db.certs, {
        actions: function (c) {
          return c.revoked ? '<span class="hint">revoked</span>'
            : '<button class="danger sm" onclick="revokeCert(\'' + c.id + '\')">Revoke</button>';
        }
      }));
  }

  if (UI.tab === "centers") {
    var centers = {};
    db.certs.forEach(function (c) {
      var k = c.issuer;
      if (!centers[k]) centers[k] = { total: 0, revoked: 0 };
      centers[k].total++;
      if (c.revoked) centers[k].revoked++;
    });
    var names = Object.keys(centers);
    if (!names.length) return card("Training centers — trust scores", null, '<div class="empty">No centers yet.</div>');
    var h = '<table class="grid"><tr><th>Training center</th><th>Issued</th><th>Revoked</th><th>Trust score</th></tr>';
    names.forEach(function (n) {
      var c = centers[n];
      var score = c.total ? Math.round(100 * (c.total - c.revoked) / c.total) : 100;
      h += '<tr><td>' + esc(n) + '</td><td>' + c.total + '</td><td>' + c.revoked +
        '</td><td><span class="score-bar"><i style="width:' + score + '%"></i></span> ' + score + '</td></tr>';
    });
    return card("Training centers — trust scores", "score drops as issued certificates get revoked", h + '</table>');
  }

  // activity tab
  var al = db.log.map(function (l) {
    return '<div style="padding:6px 0;border-bottom:1px solid var(--border)"><span class="mono">' + esc(l.when) + '</span> — ' + esc(l.text) + '</div>';
  }).join("") || '<div class="empty">no activity</div>';
  return card("Activity log", null, al) +
    '<div style="text-align:center"><button class="danger" onclick="resetDemo()">Reset all demo data</button></div>';
}
function revokeCert(certId) {
  if (!confirm("Revoke certificate " + certId + "? This lowers the issuing center's trust score.")) return;
  var db = loadDB();
  var c = db.certs.filter(function (x) { return x.id === certId; })[0];
  if (!c) return;
  c.revoked = true;
  delete UI.verified[certId];
  logEvent(db, "BMET revoked certificate " + certId + " (" + c.skill + " / " + c.worker + ")");
  saveDB(db);
  toast("Certificate " + certId + " revoked.", "ok");
  render();
}
function resetDemo() {
  if (!confirm("Erase all demo data and reload the sample data?")) return;
  localStorage.removeItem(DB_KEY);
  seedIfEmpty();
  toast("Demo data reset.", "ok");
  UI.verified = {};
  render();
}

/* go! */
render();
