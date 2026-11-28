// Super Admin: edit an account's name, email, role and password.
(function(){
  var qs = function(){ return window.location.search ? '&' + window.location.search.slice(1) : ''; };
  var esc = function(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); };
  var ROLES = ['teacher', 'supervisor', 'superadmin', 'parent'];
  var msg = function(text, ok){ var el = document.getElementById('acctMsg'); if(!el) return; el.style.color = ok ? '#1E7B4F' : '#B42318'; el.textContent = text; };
  var currentAccount = null;

  window.renderAccountEditor = function(){
    var host = document.getElementById('admin-body'); if(!host) return;
    host.innerHTML =
      '<div class="card" style="padding:18px 20px; max-width:860px;">' +
        '<h3 style="margin:0;">Edit accounts</h3>' +
        '<p class="cap" style="margin:4px 0 12px;">Search for a teacher, supervisor or parent by name or email. Change the name, email, role or password, then save.</p>' +
        '<div style="display:flex; gap:8px;"><input id="acctQ" placeholder="Name or email" style="flex:1; padding:8px 10px;"><button id="acctFind" style="padding:8px 14px; border-radius:8px; border:none; background:#0E6B4E; color:#fff; font-weight:700; cursor:pointer;">Search</button></div>' +
        '<div id="acctResults" style="margin-top:10px;"></div>' +
        '<div id="acctEdit" style="margin-top:14px;"></div>' +
        '<div style="margin-top:18px; border-top:1px solid #E3ECE7; padding-top:12px;"><b>Add a new school</b></div>' +
        '<p class="cap" style="margin:4px 0 8px;">Creates the school with its Jr KG and Sr KG classes, both unassigned. Then link a teacher to one of them above.</p>' +
        '<div style="display:flex; gap:8px; flex-wrap:wrap;"><input id="schName" placeholder="School name" style="flex:2; min-width:180px; padding:8px 10px;"><input id="schWard" placeholder="Ward" style="flex:1; min-width:100px; padding:8px 10px;"><input id="schAddr" placeholder="Address (optional)" style="flex:2; min-width:180px; padding:8px 10px;"><button id="schSave" style="padding:8px 14px; border-radius:8px; border:none; background:#0E6B4E; color:#fff; font-weight:700; cursor:pointer;">Add school</button></div>' +
        '<p id="acctMsg" style="font-weight:700; margin:10px 0 0;"></p>' +
      '</div>';
    document.getElementById('acctFind').onclick = search;
    document.getElementById('acctQ').onkeydown = function(e){ if(e.key === 'Enter') search(); };
    document.getElementById('schSave').onclick = addSchool;
  };

  function search(){
    var q = document.getElementById('acctQ').value.trim();
    if(!q){ msg('Type a name or email to search.', false); return; }
    msg('', true);
    fetch('backend/find_account.php?q=' + encodeURIComponent(q) + qs(), { cache: 'no-store' })
      .then(function(r){ return r.json(); })
      .then(function(d){
        if(d.status !== 'success'){ msg(d.message || 'Search failed.', false); return; }
        var list = d.accounts || [];
        document.getElementById('acctResults').innerHTML = list.length ? list.map(function(a){
          return '<div style="display:flex; justify-content:space-between; align-items:center; padding:8px 10px; border-top:1px solid #E3ECE7;"><span><b>' + esc(a.name) + '</b> · ' + esc(a.email) + ' · ' + esc(a.role) + '</span>' +
            '<button data-id="' + a.id + '" style="padding:5px 12px; border-radius:6px; border:1px solid #0E6B4E; background:#fff; color:#0E6B4E; cursor:pointer;">Edit</button></div>';
        }).join('') : '<p class="cap">No account matches that search.</p>';
        document.querySelectorAll('#acctResults button[data-id]').forEach(function(b){
          b.onclick = function(){ var a = list.filter(function(x){ return String(x.id) === b.getAttribute('data-id'); })[0]; openEditor(a); };
        });
      })
      .catch(function(){ msg('Could not reach the server.', false); });
  }

  function openEditor(a){
    currentAccount = a;
    document.getElementById('acctEdit').innerHTML =
      '<div style="border:1px solid #C9D6CF; border-radius:10px; padding:14px;">' +
        '<b>Editing: ' + esc(a.name) + '</b>' +
        '<div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-top:10px;">' +
          '<label>Name<input id="acctName" value="' + esc(a.name) + '" style="width:100%; padding:7px; margin-top:4px;"></label>' +
          '<label>Email<input id="acctEmail" value="' + esc(a.email) + '" style="width:100%; padding:7px; margin-top:4px;"></label>' +
          '<label>Role<select id="acctRole" style="width:100%; padding:7px; margin-top:4px;">' + ROLES.map(function(r){ return '<option value="' + r + '"' + (r === a.role ? ' selected' : '') + '>' + r + '</option>'; }).join('') + '</select></label>' +
          '<label>New password (leave blank to keep)<input id="acctPass" type="password" autocomplete="new-password" style="width:100%; padding:7px; margin-top:4px;"></label>' +
        '</div>' +
        '<button id="acctSave" style="margin-top:12px; padding:9px 18px; border-radius:8px; border:none; background:#0E6B4E; color:#fff; font-weight:700; cursor:pointer;">Save changes</button>' +
        '<div id="acctClasses" style="margin-top:14px; border-top:1px solid #E3ECE7; padding-top:12px;"></div>' +
      '</div>';
    document.getElementById('acctSave').onclick = function(){ save(a.id); };
    if(a.role === 'teacher') loadClasses(a);
  }

  function loadClasses(a){
    var host = document.getElementById('acctClasses'); if(!host) return;
    host.innerHTML = '<p class="cap">Loading classes…</p>';
    fetch('backend/auth/get_class_assignments.php' + (window.location.search || ''), { cache: 'no-store' })
      .then(function(r){ return r.json(); })
      .then(function(d){
        if(d.status !== 'success'){ host.innerHTML = '<p class="cap">Could not load classes.</p>'; return; }
        var all = d.classes || [];
        var mine = all.filter(function(c){ return c.teacher_user_id === a.id; });
        var free = all.filter(function(c){ return c.teacher_user_id === null; });
        function clsLabel(c){ return esc(c.school_name) + ' — ' + esc(c.class_name) + (c.section ? ' ' + esc(c.section) : ''); }
        var mineHtml = mine.length ? mine.map(function(c){
          return '<div style="display:flex; justify-content:space-between; align-items:center; padding:6px 0;"><span>' + clsLabel(c) + '</span>' +
            '<button data-unlink="' + c.id + '" style="padding:4px 10px; border-radius:6px; border:1px solid #B42318; background:#fff; color:#B42318; cursor:pointer;">Unlink</button></div>';
        }).join('') : '<p class="cap">Not assigned to any class yet.</p>';
        var opts = free.length ? free.map(function(c){ return '<option value="' + c.id + '">' + clsLabel(c) + '</option>'; }).join('') : '';
        var schoolOpts = (d.schools || []).map(function(s){ return '<option value="' + s.id + '">' + esc(s.name) + (s.ward ? ' (' + esc(s.ward) + ')' : '') + '</option>'; }).join('');
        var createHtml =
          '<div style="margin-top:12px;"><b>Create a new class</b></div>' +
          '<div style="display:flex; gap:8px; margin-top:6px; flex-wrap:wrap;"><select id="acctNewSchool" style="flex:1; min-width:180px; padding:7px;"><option value="">— Choose a school —</option>' + schoolOpts + '</select>' +
            '<select id="acctNewClass" style="flex:1; min-width:140px; padding:7px;"><option value="Junior KG">Junior KG</option><option value="Senior KG">Senior KG</option></select>' +
            '<select id="acctNewSection" style="flex:0 0 110px; padding:7px;"><option value="">No section</option><option value="A">Section A</option><option value="B">Section B</option><option value="C">Section C</option></select>' +
            '<button id="acctCreate" style="padding:7px 14px; border-radius:8px; border:none; background:#0E6B4E; color:#fff; font-weight:700; cursor:pointer;">Create and assign</button></div>' +
          '<p class="cap">Adds the class under the chosen school and links it to this teacher. For a brand-new school, use Add User and fill in "Add a school" first.</p>';
        host.innerHTML =
          '<b>Assigned classes</b>' + mineHtml +
          '<div style="margin-top:12px;"><b>Assign a free class</b></div>' +
          (free.length
            ? '<div style="display:flex; gap:8px; margin-top:6px;"><select id="acctFreeClass" style="flex:1; padding:7px;"><option value="">— Choose a class —</option>' + opts + '</select>' +
              '<button id="acctAssign" style="padding:7px 14px; border-radius:8px; border:none; background:#0E6B4E; color:#fff; font-weight:700; cursor:pointer;">Assign</button></div>'
            : '<p class="cap">No free classes right now.</p>') +
          createHtml;
        host.querySelectorAll('button[data-unlink]').forEach(function(b){
          b.onclick = function(){ changeClass(a, b.getAttribute('data-unlink'), 'unassign'); };
        });
        var assignBtn = document.getElementById('acctAssign');
        if(assignBtn) assignBtn.onclick = function(){
          var v = document.getElementById('acctFreeClass').value;
          if(!v){ msg('Choose a class first.', false); return; }
          changeClass(a, v, 'assign');
        };
        document.getElementById('acctCreate').onclick = function(){ createClass(a); };
      })
      .catch(function(){ host.innerHTML = '<p class="cap">Could not reach the server.</p>'; });
  }

  function createClass(a){
    var schoolId = document.getElementById('acctNewSchool').value;
    var name = document.getElementById('acctNewClass').value.trim();
    var section = document.getElementById('acctNewSection').value.trim();
    if(!schoolId){ msg('Choose a school first.', false); return; }
    if(!name){ msg('Enter a class name.', false); return; }
    msg('', true);
    fetch('backend/auth/create_class.php' + (window.location.search || ''), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ school_id: Number(schoolId), name: name, section: section, teacher_user_id: a.id }) })
      .then(function(r){ return r.json(); })
      .then(function(d){
        if(d.status !== 'success'){ msg(d.message || 'Not saved.', false); return; }
        msg('Class ' + name + (section ? ' ' + section : '') + ' created and assigned.', true);
        loadClasses(a);
      })
      .catch(function(){ msg('Not saved: the server did not reply correctly. Check that backend/auth/create_class.php is uploaded.', false); });
  }

  function addSchool(){
    var name = document.getElementById('schName').value.trim();
    var ward = document.getElementById('schWard').value.trim();
    var address = document.getElementById('schAddr').value.trim();
    if(!name || !ward){ msg('School name and ward are both required.', false); return; }
    msg('', true);
    fetch('backend/schools/add_school.php' + (window.location.search || ''), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: name, ward: ward, address: address }) })
      .then(function(r){ return r.json(); })
      .then(function(d){
        if(d.status !== 'success'){ msg(d.message || 'School not saved.', false); return; }
        document.getElementById('schName').value = '';
        document.getElementById('schWard').value = '';
        document.getElementById('schAddr').value = '';
        msg('School added with its Jr KG and Sr KG classes.', true);
        if(currentAccount && currentAccount.role === 'teacher') loadClasses(currentAccount);
      })
      .catch(function(){ msg('Not saved: the server did not reply correctly. Check that backend/schools/add_school.php is uploaded.', false); });
  }

  function changeClass(a, classId, action){
    msg('', true);
    fetch('backend/auth/assign_class.php' + (window.location.search || ''), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ user_id: a.id, class_id: Number(classId), action: action }) })
      .then(function(r){ return r.json(); })
      .then(function(d){
        if(d.status !== 'success'){ msg(d.message || 'Not saved.', false); return; }
        msg(action === 'assign' ? 'Class assigned.' : 'Class unlinked.', true);
        loadClasses(a);
      })
      .catch(function(){ msg('Not saved: no connection.', false); });
  }

  function save(id){
    var body = { id: id, name: document.getElementById('acctName').value, email: document.getElementById('acctEmail').value, role: document.getElementById('acctRole').value, password: document.getElementById('acctPass').value };
    fetch('backend/update_account.php' + (window.location.search || ''), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function(r){ return r.json(); })
      .then(function(d){
        if(d.status !== 'success'){ msg(d.message || 'Not saved.', false); return; }
        msg('Saved.' + (d.password_changed ? ' The new password is active now.' : ''), true);
        document.getElementById('acctPass').value = '';
      })
      .catch(function(){ msg('Not saved: no connection.', false); });
  }
})();
