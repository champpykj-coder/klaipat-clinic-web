/* Klaipat Clinic V2.0 — app.js
   ไม่ต้องแก้ไฟล์นี้เพื่ออัปเดตข้อมูล (แก้ที่ js/data.js) */
(function () {
  'use strict';
  var D = window.KLAIPAT;
  if (!D) { return; }

  /* ---------------- helpers ---------------- */
  var DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  var ORDER = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
  var DAY_TH = { mon: 'จันทร์', tue: 'อังคาร', wed: 'พุธ', thu: 'พฤหัสบดี', fri: 'ศุกร์', sat: 'เสาร์', sun: 'อาทิตย์' };
  var DAY_SHORT = { mon: 'จ.', tue: 'อ.', wed: 'พ.', thu: 'พฤ.', fri: 'ศ.', sat: 'ส.', sun: 'อา.' };
  var DAY_EN = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' };

  var SOURCE_IS_DRAFT = D.site.mode !== 'production';
  var MODE = SOURCE_IS_DRAFT ? 'draft' : 'production';
  function isDraft() { return MODE === 'draft'; }
  function shown(verified) { return verified !== false || isDraft(); }
  function badge(verified, label) {
    return (verified === false && isDraft()) ? ' <span class="verify">' + esc(label || 'รอยืนยัน') + '</span>' : '';
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function $(id) { return document.getElementById(id); }
  function doc(id) { for (var i = 0; i < D.doctors.length; i++) { if (D.doctors[i].id === id) return D.doctors[i]; } return null; }
  function branch(id) { for (var i = 0; i < D.branches.length; i++) { if (D.branches[i].id === id) return D.branches[i]; } return null; }
  function nickName(d) { return d ? d.nickPrefix + d.nick : ''; }
  function telHref(p) { return 'tel:' + String(p).replace(/[^0-9+]/g, ''); }
  function telIntl(p) { var n = String(p).replace(/\D/g, ''); return '+66' + n.replace(/^0/, ''); }
  function timeRange(s) { return s.start + '–' + s.end + ' น.'; }
  function fullAddress(b) { return [b.street, b.subdistrict, b.district, b.province, b.postcode].join(' '); }
  function lineAttrs(loc, extra) {
    return 'href="' + esc(D.contact.lineUrl) + '" target="_blank" rel="noopener" data-track="line_click" data-loc="' + loc + '"' + (extra || '');
  }
  function avatar(d, size) {
    var cls = 'avatar' + (size ? ' ' + size : '');
    if (d.photo) return '<span class="' + cls + '"><img src="' + esc(d.photo) + '" alt="' + esc(nickName(d) + ' ' + d.fullName) + '" loading="lazy"></span>';
    return '<span class="' + cls + '" aria-hidden="true"><small>' + esc(d.nickPrefix) + '</small><b>' + esc(d.nick) + '</b></span>';
  }

  /* ---------------- dates (Asia/Bangkok) ---------------- */
  function bkkTodayISO() {
    var parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
    var get = function (t) { for (var i = 0; i < parts.length; i++) { if (parts[i].type === t) return parts[i].value; } };
    return get('year') + '-' + get('month') + '-' + get('day');
  }
  function addDays(iso, n) { var d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function dayKey(iso) { return DAY_KEYS[new Date(iso + 'T00:00:00Z').getUTCDay()]; }
  function fmtLong(iso) { return new Date(iso + 'T00:00:00Z').toLocaleDateString('th-TH', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); }
  function fmtShort(iso) { return new Date(iso + 'T00:00:00Z').toLocaleDateString('th-TH', { timeZone: 'UTC', day: 'numeric', month: 'short' }); }

  /* ---------------- schedule logic ---------------- */
  // ตารางของสาขา ณ วันที่ระบุ (รวมวันหยุดพิเศษ / การเปลี่ยนแปลง)
  function slotFor(bid, iso) {
    var base = (D.schedule[bid] || {})[dayKey(iso)];
    var slot = base ? { doctor: base.doctor, start: base.start, end: base.end } : null;
    var note = '', changed = false;
    (D.overrides || []).forEach(function (o) {
      if (o.date !== iso || (o.branch !== 'all' && o.branch !== bid)) return;
      if (o.closed) { slot = { closed: true }; note = o.note || ''; changed = true; return; }
      slot = slot && !slot.closed ? slot : {};
      ['doctor', 'start', 'end'].forEach(function (k) { if (o[k]) slot[k] = o[k]; });
      note = o.note || note; changed = true;
    });
    if (!slot || slot.closed || !slot.doctor || !slot.start || !slot.end) return { closed: true, note: note, changed: changed };
    slot.note = note; slot.changed = changed;
    return slot;
  }
  // สรุปเวลาเปิด เช่น "จันทร์–เสาร์ 17:00–20:00 น. · อาทิตย์ 09:00–12:00 น."
  function groupDays(entries) {
    var groups = [];
    ORDER.forEach(function (k) {
      var e = entries[k];
      var sig = e ? e.start + '-' + e.end : null;
      var last = groups[groups.length - 1];
      if (sig && last && last.sig === sig && ORDER.indexOf(last.days[last.days.length - 1]) === ORDER.indexOf(k) - 1) last.days.push(k);
      else if (sig) groups.push({ sig: sig, days: [k], start: e.start, end: e.end });
    });
    return groups;
  }
  function dayRangeLabel(days, short) {
    var L = short ? DAY_SHORT : DAY_TH;
    if (days.length === 7) return 'ทุกวัน';
    if (days.length >= 3) return L[days[0]] + '–' + L[days[days.length - 1]];
    return days.map(function (d) { return L[d]; }).join(short ? ' ' : ' และ ');
  }
  function hoursSummary(bid, short) {
    return groupDays(D.schedule[bid] || {}).map(function (g) {
      return dayRangeLabel(g.days, short) + ' ' + g.start + '–' + g.end + ' น.';
    }).join(' · ');
  }
  function doctorWeekly(did) {
    var out = [];
    D.branches.forEach(function (b) {
      var entries = {};
      ORDER.forEach(function (k) { var s = (D.schedule[b.id] || {})[k]; if (s && s.doctor === did) entries[k] = s; });
      var groups = groupDays(entries);
      if (!groups.length) return;
      // group same time across non-consecutive days
      var byTime = {};
      groups.forEach(function (g) { (byTime[g.sig] = byTime[g.sig] || { start: g.start, end: g.end, days: [] }).days = byTime[g.sig].days.concat(g.days); });
      var txt = Object.keys(byTime).map(function (sig) {
        var t = byTime[sig];
        var label = t.days.length === 7 ? 'ทุกวัน' : t.days.map(function (d) { return DAY_SHORT[d]; }).join(' ');
        return label + ' ' + t.start + '–' + t.end;
      }).join(' · ');
      out.push({ branch: b, text: txt });
    });
    return out;
  }
  function validateSchedule() {
    var msgs = [];
    Object.keys(D.schedule).forEach(function (bid) {
      if (!branch(bid)) msgs.push('ไม่พบสาขา "' + bid + '" ในรายการสาขา');
      ORDER.forEach(function (k) {
        var s = D.schedule[bid][k];
        if (s && !doc(s.doctor)) msgs.push('ตาราง ' + bid + '/' + k + ': ไม่พบแพทย์ id "' + s.doctor + '"');
      });
    });
    ORDER.forEach(function (k) {
      var seen = {};
      Object.keys(D.schedule).forEach(function (bid) {
        var s = D.schedule[bid][k]; if (!s) return;
        if (seen[s.doctor]) {
          var o = seen[s.doctor];
          if (s.start < o.end && o.start < s.end) msgs.push('วัน' + DAY_TH[k] + ': ' + s.doctor + ' ออกตรวจซ้อนเวลา 2 สาขา');
        }
        seen[s.doctor] = s;
      });
    });
    msgs.forEach(function (m) { console.warn('[Klaipat schedule] ' + m); });
    return msgs;
  }

  /* ---------------- analytics (PDPA-safe) ---------------- */
  var ALLOWED = ['cta_location', 'branch', 'doctor', 'service', 'day_offset', 'filter'];
  function track(event, params) {
    window.dataLayer = window.dataLayer || [];
    var clean = { event: event };
    ALLOWED.forEach(function (k) { if (params && params[k] != null && params[k] !== '') clean[k] = String(params[k]); });
    window.dataLayer.push(clean); // ไม่ส่งข้อมูลอาการ โรค หรือข้อมูลระบุตัวบุคคล
  }
  function loadGTM(id) {
    if (!id || window.__gtmLoaded) return;
    window.__gtmLoaded = true;
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
    var s = document.createElement('script'); s.async = true;
    s.src = 'https://www.googletagmanager.com/gtm.js?id=' + encodeURIComponent(id);
    document.head.appendChild(s);
  }
  function setupConsent() {
    var id = D.analytics && D.analytics.gtmId;
    if (!id) return;
    var v = null;
    try { v = localStorage.getItem('klaipat-consent'); } catch (e) {}
    if (v === 'yes') { loadGTM(id); return; }
    if (v === 'no') return;
    var box = $('consent');
    box.innerHTML = 'เว็บไซต์นี้ใช้คุกกี้เพื่อวัดจำนวนผู้เข้าชมและการกดปุ่มติดต่อ โดยไม่เก็บข้อมูลสุขภาพหรือข้อมูลระบุตัวตนของคุณ' +
      (D.legal.privacyUrl ? ' <a href="' + esc(D.legal.privacyUrl) + '">อ่านนโยบายความเป็นส่วนตัว</a>' : '') +
      '<div class="btns"><button class="btn btn-navy btn-sm" data-consent="yes">ยอมรับ</button><button class="btn btn-ghost btn-sm" data-consent="no">ไม่ยอมรับ</button></div>';
    box.hidden = false;
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-consent]'); if (!b) return;
      try { localStorage.setItem('klaipat-consent', b.dataset.consent); } catch (err) {}
      box.hidden = true;
      if (b.dataset.consent === 'yes') loadGTM(id);
    });
  }

  /* ---------------- render: schedule ---------------- */
  var TODAY = bkkTodayISO();
  var state = { day: 0, branch: 'all', doctor: 'all' };

  function renderSchedule() {
    var days = []; for (var i = 0; i < 7; i++) days.push(addDays(TODAY, i));
    $('today-line').innerHTML = 'วันนี้ <strong>' + esc(fmtLong(TODAY)) + '</strong>';

    $('day-tabs').innerHTML = days.map(function (iso, i) {
      var k = dayKey(iso);
      var rel = i === 0 ? 'วันนี้' : i === 1 ? 'พรุ่งนี้' : '&nbsp;';
      return '<button type="button" class="day-tab" data-day="' + i + '" aria-pressed="' + (state.day === i) + '"><small>' + rel + '</small><b>' + DAY_TH[k] + '</b><small>' + esc(fmtShort(iso)) + '</small></button>';
    }).join('');
    $('day-tabs').parentElement.hidden = state.doctor !== 'all';

    var bOpts = [{ id: 'all', label: 'ทั้งสองสาขา' }].concat(D.branches.map(function (b) { return { id: b.id, label: b.name.replace('สาขา', '') }; }));
    $('branch-filter').innerHTML = bOpts.map(function (o) {
      return '<button type="button" data-branch="' + o.id + '" aria-pressed="' + (state.branch === o.id) + '">' + esc(o.label) + '</button>';
    }).join('');
    var dOpts = [{ id: 'all', label: 'ทุกท่าน' }].concat(D.doctors.map(function (d) { return { id: d.id, label: nickName(d) }; }));
    $('doctor-filter').innerHTML = dOpts.map(function (o) {
      return '<button type="button" data-doctor="' + o.id + '" aria-pressed="' + (state.doctor === o.id) + '">' + esc(o.label) + '</button>';
    }).join('');

    var branches = D.branches.filter(function (b) { return state.branch === 'all' || b.id === state.branch; });
    var html = '';

    if (state.doctor === 'all') {
      var iso = days[state.day];
      html = branches.map(function (b) {
        var s = slotFor(b.id, iso);
        var head = '<div class="slot-head"><h3>' + esc(b.name) + '</h3>' +
          (s.closed ? '' : '<span class="slot-time"><svg class="i" aria-hidden="true"><use href="#i-clock"/></svg>' + timeRange(s) + '</span>') + '</div>';
        var note = s.note ? '<p class="slot-note">' + esc(s.note) + '</p>' : '';
        if (s.closed) {
          return '<article class="slot closed">' + head + '<p>ไม่มีแพทย์ออกตรวจตามตารางในวันนี้</p>' + note +
            '<div class="slot-actions"><a class="btn btn-soft btn-sm" href="' + telHref(b.phone) + '" data-track="phone_click" data-loc="schedule" data-branch="' + b.id + '">โทรสอบถามสาขา</a></div></article>';
        }
        var d = doc(s.doctor);
        return '<article class="slot">' + head +
          '<div class="slot-doc">' + avatar(d) + '<div><h4>' + esc(d.photo ? nickName(d) : d.fullName) + '</h4><p>' + (d.photo ? esc(d.fullName) + '<br>' : '') + esc(d.specialty) + '</p></div></div>' + note +
          '<div class="slot-actions"><a class="btn btn-navy btn-sm" ' + lineAttrs('schedule', ' data-branch="' + b.id + '" data-doctor="' + d.id + '"') + '>สอบถามคิวนัดหมาย</a>' +
          '<a class="btn btn-soft btn-sm" href="' + telHref(b.phone) + '" data-track="phone_click" data-loc="schedule" data-branch="' + b.id + '">โทร ' + esc(b.phone) + '</a></div></article>';
      }).join('');
    } else {
      var d = doc(state.doctor);
      var rows = [];
      days.forEach(function (iso, i) {
        branches.forEach(function (b) {
          var s = slotFor(b.id, iso);
          if (!s.closed && s.doctor === d.id) rows.push('<li><span class="d">' + (i === 0 ? 'วันนี้ · ' : i === 1 ? 'พรุ่งนี้ · ' : '') + DAY_TH[dayKey(iso)] + ' ' + esc(fmtShort(iso)) + '</span><span class="b">' + esc(b.name) + (s.note ? ' — ' + esc(s.note) : '') + '</span><span class="t">' + timeRange(s) + '</span></li>');
        });
      });
      html = '<div class="doc-week"><div class="slot-doc" style="margin-bottom:10px">' + avatar(d) + '<div><h3>วันออกตรวจ 7 วันข้างหน้า</h3><p>' + esc(d.fullName) + '</p></div></div>' +
        (rows.length ? '<ol>' + rows.join('') + '</ol>' : '<p class="empty">ไม่มีวันออกตรวจ' + (state.branch !== 'all' ? 'ที่สาขานี้' : '') + 'ในช่วง 7 วันข้างหน้า</p>') +
        '<div class="slot-actions" style="margin-top:12px"><a class="btn btn-navy btn-sm" ' + lineAttrs('schedule', ' data-doctor="' + d.id + '"') + '>สอบถามคิว' + esc(nickName(d)) + '</a></div></div>';
    }
    $('sched-result').innerHTML = html;
  }

  /* ---------------- render: services ---------------- */
  function renderServices() {
    $('service-cards').innerHTML = D.services.map(function (s) {
      var docsHtml = '';
      if (s.doctors && s.doctors.length && shown(s.doctorsVerified)) {
        var names = s.doctors.length === D.doctors.length ? 'แพทย์ทุกท่าน — เลือกวันที่สะดวกได้จากตารางแพทย์' : s.doctors.map(function (id) { return nickName(doc(id)); }).join(', ');
        var when = s.doctors.map(function (id) {
          return doctorWeekly(id).map(function (w) { return w.branch.name.replace('สาขา', '') + ' ' + w.text; }).join(' · ');
        });
        docsHtml = '<p class="detail-label">แพทย์ที่ดูแล' + badge(s.doctorsVerified) + '</p><p class="docs-inline">' + esc(names) + '</p>' +
          (s.doctors.length === 1 ? '<p class="detail-label">วันออกตรวจ</p><p class="docs-inline">' + esc(when[0]) + ' น.</p>' : '');
      } else if (isDraft()) {
        docsHtml = '<p class="detail-label">แพทย์ / สาขา / วันที่ให้บริการ' + badge(false, 'รอข้อมูลจากคลินิก') + '</p>';
      }
      docsHtml += '<p class="detail-label">วันและเวลาที่ให้บริการ</p><p class="docs-inline">สอบถามได้ทาง LINE หรือโทรศัพท์ก่อนเข้ารับบริการ</p>';
      return '<article class="card" id="service-' + s.id + '">' +
        '<span class="card-icon"><svg aria-hidden="true"><use href="#s-' + s.icon + '"/></svg></span>' +
        '<h3>' + esc(s.title) + '</h3><p class="en">' + esc(s.en) + '</p><p>' + esc(s.desc) + '</p>' +
        '<details data-service="' + (s.private ? 'restricted' : s.id) + '"><summary>ดูรายละเอียด</summary>' +
        '<ul>' + s.includes.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' + docsHtml + '</details>' +
        '<a class="btn btn-soft btn-sm" ' + lineAttrs('service_card', ' data-service="' + (s.private ? 'restricted' : s.id) + '"') + '><svg class="i" aria-hidden="true"><use href="#i-chat"/></svg>สอบถามบริการนี้ทาง LINE</a>' +
        '</article>';
    }).join('');
  }

  /* ---------------- render: doctors ---------------- */
  function renderDoctors() {
    $('doctor-cards').innerHTML = D.doctors.map(function (d) {
      var svc = D.services.filter(function (s) { return s.doctors.indexOf(d.id) > -1 && shown(s.doctorsVerified); });
      var anyUnverified = svc.some(function (s) { return s.doctorsVerified === false; });
      var weekly = doctorWeekly(d.id);
      return '<article class="doctor" data-doctor-card="' + d.id + '">' +
        '<div class="doc-head">' + avatar(d, 'lg') + '<div>' + (d.photo ? '<span class="nick">' + esc(nickName(d)) + '</span>' : '') + '<h3>' + esc(d.fullName) + '</h3><p class="spec">' + esc(d.specialty) + '</p>' +
        (isDraft() && !d.photo ? '<span class="verify">รอภาพถ่ายจริง</span>' : '') + '</div></div>' +
        (svc.length ? '<div class="doc-block"><h4>ให้คำปรึกษาเรื่อง' + (anyUnverified && isDraft() ? ' <span class="verify">กรอบประ = รอยืนยัน</span>' : '') + '</h4><div class="tags">' + svc.map(function (s) { return '<span' + (s.doctorsVerified === false && isDraft() ? ' class="unv"' : '') + '>' + esc(s.title) + '</span>'; }).join('') + '</div></div>' : '') +
        '<div class="doc-block"><h4>ตารางออกตรวจประจำ</h4><div class="doc-sched">' +
        (weekly.length ? weekly.map(function (w) { return '<div><b>' + esc(w.branch.name) + '</b><span>' + esc(w.text) + ' น.</span></div>'; }).join('') : '<div><span>สอบถามคลินิก</span></div>') +
        '</div></div>' +
        '<div class="doc-actions"><a class="btn btn-navy btn-sm" ' + lineAttrs('doctor_card', ' data-doctor="' + d.id + '"') + '>สอบถามคิวนัดหมาย</a>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-goto-doctor="' + d.id + '">ดูวันออกตรวจ</button></div>' +
        '</article>';
    }).join('');
  }

  /* ---------------- render: branches ---------------- */
  function renderBranches() {
    var todayKey = dayKey(TODAY);
    var cards = D.branches.map(function (b) {
      var photo = b.photo ? '<img class="branch-photo" src="' + esc(b.photo) + '" alt="หน้าคลินิก ' + esc(b.name) + '" loading="lazy">' :
        (isDraft() ? '<div class="branch-photo ph">ภาพหน้าคลินิกจริง — ' + esc(b.name) + '<br>(ใส่ชื่อไฟล์ใน data.js → branches.photo)</div>' : '');
      var rows = ORDER.map(function (k) {
        var s = (D.schedule[b.id] || {})[k];
        return '<tr class="' + (k === todayKey ? 'is-today' : '') + '"><th scope="row">' + DAY_SHORT[k] + '</th><td>' + (s ? s.start + '–' + s.end : 'ปิด') + '</td><td>' + (s ? esc(nickName(doc(s.doctor))) : '–') + '</td></tr>';
      }).join('');
      return '<article class="branch">' + photo + '<div class="branch-body"><h3>' + esc(b.name) + '</h3>' +
        '<div class="info">' +
        '<div><svg class="i" aria-hidden="true"><use href="#i-pin"/></svg><span>' + esc(fullAddress(b)) + '</span></div>' +
        '<div><svg class="i" aria-hidden="true"><use href="#i-clock"/></svg><span>' + esc(hoursSummary(b.id)) + '</span></div>' +
        '<div><svg class="i" aria-hidden="true"><use href="#i-phone"/></svg><a href="' + telHref(b.phone) + '" data-track="phone_click" data-loc="branch_card" data-branch="' + b.id + '">' + esc(b.phone) + '</a></div>' +
        '</div>' +
        '<table class="mini-sched" aria-label="ตารางแพทย์ประจำสัปดาห์ ' + esc(b.name) + '"><tbody>' + rows + '</tbody></table>' +
        '<div class="branch-actions">' +
        '<a class="btn btn-ghost" href="' + telHref(b.phone) + '" data-track="phone_click" data-loc="branch_card" data-branch="' + b.id + '"><svg class="i" aria-hidden="true"><use href="#i-phone"/></svg>โทรสอบถาม</a>' +
        '<a class="btn btn-ghost" href="' + esc(b.mapUrl) + '" target="_blank" rel="noopener" data-track="map_click" data-loc="branch_card" data-branch="' + b.id + '"><svg class="i" aria-hidden="true"><use href="#i-pin"/></svg>Google Maps</a>' +
        '<a class="btn btn-navy" ' + lineAttrs('branch_card', ' data-branch="' + b.id + '"') + '><svg class="i" aria-hidden="true"><use href="#i-chat"/></svg>สอบถามและนัดหมาย</a>' +
        '</div></div></article>';
    }).join('');
    var c = D.contact;
    var social = '<a href="' + esc(c.facebookUrl) + '" target="_blank" rel="noopener" data-track="social_click" data-loc="facebook">Facebook</a>' +
      (c.instagramUrl ? ' · <a href="' + esc(c.instagramUrl) + '" target="_blank" rel="noopener" data-track="social_click" data-loc="instagram">Instagram</a>' : '') +
      (c.tiktokUrl ? ' · <a href="' + esc(c.tiktokUrl) + '" target="_blank" rel="noopener" data-track="social_click" data-loc="tiktok">TikTok</a>' : '');
    $('branch-cards').innerHTML = cards;
    var central = document.querySelector('.central-contact') || document.createElement('div');
    central.className = 'central-contact';
    central.innerHTML = '<h3>ติดต่อกลาง (ทั้งสองสาขา)</h3><div class="row">' +
      '<span>LINE: <a ' + lineAttrs('central_contact') + '>' + esc(c.lineId) + '</a></span>' +
      '<span>โทร: <a href="' + telHref(c.phone) + '" data-track="phone_click" data-loc="central_contact">' + esc(c.phone) + '</a></span>' +
      '<span>' + social + ': ' + esc(c.facebookName) + '</span></div>';
    $('branch-cards').parentElement.appendChild(central);
  }

  /* ---------------- render: about ---------------- */
  function renderAbout() {
    var l = D.about.institutionLine, el = $('institution-line');
    el.className = (l.verified === false && isDraft()) ? 'unverified' : '';
    el.innerHTML = shown(l.verified) ? esc(l.text) + badge(l.verified, 'รอยืนยันสิทธิใช้ชื่อสถาบัน') + (l.note ? '<small class="fine">* ' + esc(l.note) + '</small>' : '') : '';
  }

  /* ---------------- render: hub ---------------- */
  var hubCat = 'all';
  function renderHub() {
    if (!$('hub')) return;
    var c = D.contact, items = D.articles || [];
    var follow = '<div class="follow"><span>ติดตามคลิปสุขภาพจากคุณหมอได้ที่</span>' +
      '<a class="btn btn-soft btn-sm" href="' + esc(c.facebookUrl) + '" target="_blank" rel="noopener" data-track="social_click" data-loc="hub_facebook">Facebook</a>' +
      (c.tiktokUrl ? '<a class="btn btn-soft btn-sm" href="' + esc(c.tiktokUrl) + '" target="_blank" rel="noopener" data-track="social_click" data-loc="hub_tiktok">TikTok</a>' : '') +
      (c.instagramUrl ? '<a class="btn btn-soft btn-sm" href="' + esc(c.instagramUrl) + '" target="_blank" rel="noopener" data-track="social_click" data-loc="hub_instagram">Instagram</a>' : '') + '</div>';
    if (!items.length && !isDraft()) { $('hub').innerHTML = follow; return; }
    var tabs = '<div class="hub-tabs seg" role="group" aria-label="หมวดหมู่">' + [{ id: 'all', label: 'ทั้งหมด' }].concat(D.articleCategories).map(function (t) {
      return '<button type="button" data-hub="' + t.id + '" aria-pressed="' + (hubCat === t.id) + '">' + esc(t.label) + '</button>';
    }).join('') + '</div>';
    var TYPE = { article: 'บทความ', tiktok: 'TikTok', reels: 'Facebook Reels', instagram: 'Instagram', youtube: 'YouTube' };
    var list = items.filter(function (a) { return hubCat === 'all' || a.category === hubCat; });
    var grid;
    if (items.length) {
      grid = list.length ? list.map(function (a) {
        var d = doc(a.doctor);
        return '<a class="post" href="' + esc(a.url) + '" target="_blank" rel="noopener" data-track="content_click" data-loc="hub"><span class="type">' + esc(TYPE[a.type] || a.type) + '</span><h3>' + esc(a.title) + '</h3>' + (d ? '<span class="by">โดย ' + esc(nickName(d)) + '</span>' : '') + '</a>';
      }).join('') : '<p class="empty">ยังไม่มีเนื้อหาในหมวดนี้</p>';
    } else {
      grid = [1, 2, 3].map(function (n) {
        return '<div class="post ph">ตัวอย่างช่องเนื้อหา ' + n + '<br>(เพิ่มคลิป/บทความใน data.js → articles)<br>จะไม่แสดงบนเว็บจริงจนกว่าจะมีเนื้อหา</div>';
      }).join('');
    }
    $('hub').innerHTML = tabs + '<div class="hub-grid">' + grid + '</div>' + follow;
  }

  /* ---------------- render: FAQ ---------------- */
  function renderFaq() {
    var c = D.contact;
    var hours = D.branches.map(function (b) { return '<b>' + esc(b.name) + '</b> ' + esc(hoursSummary(b.id)); }).join('<br>');
    var contact = 'ทัก LINE <a ' + lineAttrs('faq') + '>' + esc(c.lineId) + '</a> หรือโทรเบอร์กลาง <a href="' + telHref(c.phone) + '" data-track="phone_click" data-loc="faq">' + esc(c.phone) + '</a> ในเวลาทำการ<br>' +
      D.branches.map(function (b) { return esc(b.name) + ' <a href="' + telHref(b.phone) + '" data-track="phone_click" data-loc="faq" data-branch="' + b.id + '">' + esc(b.phone) + '</a>'; }).join(' · ');
    $('faq-list').innerHTML = D.faq.filter(function (f) { return shown(f.verified); }).map(function (f, i) {
      var a = esc(f.a).replace(/\n/g, '<br>').replace('{{HOURS}}', hours).replace('{{CONTACT}}', contact);
      return '<details class="faq' + (f.highlight ? ' hl' : '') + '"' + (i === 0 ? ' open' : '') + '><summary>' + esc(f.q) + badge(f.verified, 'รอยืนยันนโยบาย') + '</summary><div class="a">' + a + '</div></details>';
    }).join('');
  }

  /* ---------------- render: footer ---------------- */
  function renderFooter() {
    var c = D.contact, L = D.legal;
    $('foot-contact').innerHTML = '<p>LINE: <a ' + lineAttrs('footer') + '>' + esc(c.lineId) + '</a> · โทร <a href="' + telHref(c.phone) + '" data-track="phone_click" data-loc="footer">' + esc(c.phone) + '</a></p>' +
      D.branches.map(function (b) { return '<p>' + esc(b.name) + ' · <a href="' + telHref(b.phone) + '" data-track="phone_click" data-loc="footer" data-branch="' + b.id + '">' + esc(b.phone) + '</a></p>'; }).join('') +
      '<p><a href="' + esc(c.facebookUrl) + '" target="_blank" rel="noopener" data-track="social_click" data-loc="footer">Facebook: ' + esc(c.facebookName) + '</a></p>';
    var legal = '';
    if (L.licenseText) legal += '<p>' + esc(L.licenseText) + '</p>'; else if (isDraft()) legal += '<p><span class="verify">ช่องเลขที่ใบอนุญาตสถานพยาบาล — รอข้อมูลจริง</span></p>';
    if (L.adApprovalText) legal += '<p>' + esc(L.adApprovalText) + '</p>'; else if (isDraft()) legal += '<p><span class="verify">ช่องเลขที่อนุญาตโฆษณา (ถ้าต้องมี) — รอข้อมูลจริง</span></p>';
    if (L.privacyUrl) legal += '<p><a href="' + esc(L.privacyUrl) + '">นโยบายความเป็นส่วนตัว</a></p>'; else if (isDraft()) legal += '<p><span class="verify">ลิงก์ Privacy Notice — รอจัดทำ</span></p>';
    $('foot-legal').innerHTML = legal;
  }

  /* ---------------- SEO: JSON-LD per branch ---------------- */
  function renderJsonLd() {
    var old = document.getElementById('ld-json'); if (old) old.remove();
    var c = D.contact;
    var sameAs = [c.facebookUrl, c.instagramUrl, c.tiktokUrl].filter(Boolean);
    var graph = D.branches.map(function (b) {
      var o = {
        '@type': 'MedicalClinic',
        name: D.site.nameTh + ' ' + b.name,
        alternateName: D.site.nameEn,
        telephone: telIntl(b.phone),
        address: { '@type': 'PostalAddress', streetAddress: b.street, addressLocality: b.district, addressRegion: b.province, postalCode: b.postcode, addressCountry: 'TH' },
        hasMap: b.mapUrl,
        medicalSpecialty: ['Obstetric', 'Gynecologic', 'Pediatric', 'PrimaryCare'],
        openingHoursSpecification: groupDays(D.schedule[b.id] || {}).map(function (g) {
          return { '@type': 'OpeningHoursSpecification', dayOfWeek: g.days.map(function (d) { return DAY_EN[d]; }), opens: g.start, closes: g.end };
        }),
        sameAs: sameAs
      };
      if (D.site.url) { o.url = D.site.url + '/#branches'; o.image = D.site.url + '/team.jpg'; o.logo = D.site.url + '/logo.png'; }
      return o;
    });
    var s = document.createElement('script');
    s.type = 'application/ld+json'; s.id = 'ld-json';
    s.textContent = JSON.stringify({ '@context': 'https://schema.org', '@graph': graph });
    document.head.appendChild(s);
  }

  /* ---------------- images fallback ---------------- */
  function fallbackImg(img) {
    if (img.dataset.fallback === 'logo') {
      var span = document.createElement('span'); span.className = 'logo-fb'; span.textContent = 'ใ'; span.setAttribute('aria-hidden', 'true');
      img.replaceWith(span);
    } else if (img.dataset.fallback === 'team') {
      var fig = img.closest('figure');
      if (isDraft()) { var ph = document.createElement('div'); ph.className = 'ph'; ph.textContent = 'ภาพทีมแพทย์จริง (team.jpg) — วางไฟล์ไว้โฟลเดอร์เดียวกับ index.html'; img.replaceWith(ph); }
      else if (fig) fig.hidden = true;
    }
  }
  function setupImages() {
    document.querySelectorAll('img[data-fallback]').forEach(function (img) {
      if (img.complete && img.naturalWidth === 0) fallbackImg(img);
      else img.addEventListener('error', function () { fallbackImg(img); }, { once: true });
    });
  }

  /* ---------------- mode banner (draft only) ---------------- */
  function renderModeUI() {
    var banner = $('draft-banner');
    var pill = document.querySelector('.mode-pill');
    if (pill) pill.remove();
    if (!SOURCE_IS_DRAFT) { banner.hidden = true; return; }
    if (isDraft()) {
      var warn = validateSchedule();
      banner.hidden = false;
      banner.innerHTML = '<strong>ฉบับร่าง V2.0 เพื่อตรวจทาน</strong> — ส่วนที่มีป้าย <span class="verify">รอยืนยัน</span> จะถูกซ่อนอัตโนมัติในเว็บจริง' +
        (warn.length ? ' · ⚠️ ตารางมีจุดต้องตรวจ ' + warn.length + ' จุด' : '') +
        '<button type="button" data-mode="production">ดูแบบเว็บจริง</button>';
    } else {
      banner.hidden = true;
      var p = document.createElement('button'); p.type = 'button'; p.className = 'mode-pill'; p.dataset.mode = 'draft';
      p.textContent = 'กำลังดูแบบเว็บจริง · กลับฉบับร่าง';
      document.body.appendChild(p);
    }
  }

  function renderAll() {
    renderModeUI(); renderSchedule(); renderServices(); renderDoctors(); renderAbout();
    renderBranches(); renderHub(); renderFaq(); renderFooter(); renderJsonLd();
    observeDoctors();
  }

  /* ---------------- events ---------------- */
  function setupStatic() {
    document.querySelectorAll('[data-line]').forEach(function (a) { a.href = D.contact.lineUrl; a.target = '_blank'; a.rel = 'noopener'; });
    document.querySelectorAll('[data-tel]').forEach(function (a) { a.href = telHref(D.contact.phone); });
    if (SOURCE_IS_DRAFT) { var m = document.createElement('meta'); m.name = 'robots'; m.content = 'noindex, nofollow'; document.head.appendChild(m); }
    if (D.site.url) { var l = document.createElement('link'); l.rel = 'canonical'; l.href = D.site.url + '/'; document.head.appendChild(l); }

    var btn = $('menu-btn'), links = $('nav-links');
    function closeMenu() { links.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-label', 'เปิดเมนู'); }
    btn.addEventListener('click', function () {
      var open = !links.classList.contains('open');
      links.classList.toggle('open', open);
      btn.setAttribute('aria-expanded', String(open));
      btn.setAttribute('aria-label', open ? 'ปิดเมนู' : 'เปิดเมนู');
    });
    links.addEventListener('click', function (e) { if (e.target.closest('a')) closeMenu(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeMenu(); });

    document.addEventListener('click', function (e) {
      var t;
      if ((t = e.target.closest('[data-mode]'))) { MODE = t.dataset.mode; renderAll(); setupImages(); window.scrollTo(0, 0); return; }
      if ((t = e.target.closest('[data-day]'))) { state.day = +t.dataset.day; renderSchedule(); track('schedule_interaction', { filter: 'day', day_offset: state.day }); return; }
      if ((t = e.target.closest('[data-branch]')) && t.tagName === 'BUTTON') { state.branch = t.dataset.branch; renderSchedule(); track('schedule_interaction', { filter: 'branch', branch: state.branch }); return; }
      if ((t = e.target.closest('[data-doctor]')) && t.tagName === 'BUTTON') { state.doctor = t.dataset.doctor; renderSchedule(); track('schedule_interaction', { filter: 'doctor', doctor: state.doctor }); return; }
      if ((t = e.target.closest('[data-goto-doctor]'))) {
        state.doctor = t.dataset.gotoDoctor; state.branch = 'all'; renderSchedule();
        track('schedule_interaction', { filter: 'doctor_card', doctor: state.doctor });
        $('schedule').scrollIntoView({ behavior: 'smooth' }); return;
      }
      if ((t = e.target.closest('[data-hub]'))) { hubCat = t.dataset.hub; renderHub(); return; }
      if ((t = e.target.closest('[data-track]'))) {
        var ev = t.dataset.track;
        track(ev, { cta_location: t.dataset.loc, branch: t.dataset.branch, doctor: t.dataset.doctor, service: t.dataset.service });
        if (ev === 'line_click' && /appointment|hero|final/.test(t.dataset.loc || '')) { /* appointment CTA */ }
      }
    });
    document.addEventListener('toggle', function (e) {
      var d = e.target;
      if (d.tagName === 'DETAILS' && d.open && d.dataset.service) track('service_detail_view', { service: d.dataset.service });
    }, true);
  }

  var docObserver;
  function observeDoctors() {
    if (!('IntersectionObserver' in window)) return;
    if (docObserver) docObserver.disconnect();
    var seen = {};
    docObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        var id = en.target.dataset.doctorCard;
        if (en.isIntersecting && !seen[id]) { seen[id] = true; track('doctor_profile_view', { doctor: id }); }
      });
    }, { threshold: .6 });
    document.querySelectorAll('[data-doctor-card]').forEach(function (el) { docObserver.observe(el); });
  }

  setupStatic();
  renderAll();
  setupImages();
  setupConsent();
})();
