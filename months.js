// Monthly bill records, plus an Upcoming & Past Due list that works across months.
(function () {
  const KEY = () => LV_IS_TEST_MODE ? 'lv_month_history_test' : 'lv_month_history';
  const esc = s => escapeHtml(String(s ?? ''));
  const money = n => Number(n || 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' });

  // Keep the newest version of every bill in every month.
  function combine(...all) {
    const out = {};
    all.forEach(h => Object.entries(h || {}).forEach(([month, bills]) => {
      out[month] = out[month] || {};
      Object.entries(bills).forEach(([id, r]) => {
        if (!out[month][id] || r.at >= out[month][id].at) out[month][id] = r;
      });
    }));
    return out;
  }

  // Own copy on this device, so a sync that drops history can't erase it.
  function record() {
    let local = {};
    try { local = JSON.parse(localStorage.getItem(KEY()) || '{}'); } catch (_) {}
    const history = combine(local, state.history);
    const month = state._lastBillResetMonth || lvCurrentMonthKey(); // month the paid flags belong to
    const rows = history[month] = history[month] || {};
    (state.bills || []).forEach(b => {
      const r = { name: b.name, amount: Number(b.amount || 0), dueDay: b.dueDay,
        status: b.skipped ? 'skipped' : b.paid ? 'paid' : 'unpaid',
        paidAmount: b.paid && !b.skipped ? Number(b.lastPayment?.amount ?? b.amount ?? 0) : 0 };
      const old = rows[b.id];
      const same = old && Object.keys(r).every(k => old[k] === r[k]);
      if (!same) rows[b.id] = Object.assign(r, { at: Date.now() });
    });
    state.history = history;
    try { localStorage.setItem(KEY(), JSON.stringify(history)); } catch (_) {}
  }

  const innerSave = saveState;
  saveState = function () { record(); return innerSave.apply(this, arguments); };

  const innerMerge = window.LocalVaultMergeStates;
  window.LocalVaultMergeStates = function (local, remote) {
    const history = combine(remote?.history, local?.history);
    const merged = innerMerge.apply(this, arguments);
    merged.history = history;
    return merged;
  };

  window.lvSettleOld = function (month, id) {
    if (!confirm('Mark this old bill as paid? No balance will change.')) return;
    const r = state.history[month][id];
    Object.assign(r, { status: 'paid', paidAmount: r.amount, at: Date.now() });
    saveState(); renderAll();
  };

  function row(name, amount, label, late, button) {
    return `<div class="flex items-center justify-between gap-2 rounded-xl bg-[#0d0d10] border border-zinc-800 p-3">
      <div class="min-w-0"><p class="text-sm font-semibold text-white truncate">${esc(name)}</p>
      <p class="text-xs ${late ? 'text-rose-300' : 'text-amber-300'}">${money(amount)} · ${esc(label)}</p></div>${button || ''}</div>`;
  }
  const btn = (text, js) => `<button onclick="${js}" class="px-2.5 py-1.5 rounded-lg bg-zinc-800 text-xs font-semibold text-zinc-200">${text}</button>`;

  function renderUpcoming() {
    const el = document.getElementById('ovUpcomingList');
    if (!el) return;
    const now = new Date(), today = now.getDate(), thisMonth = lvCurrentMonthKey();
    const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const out = [];
    Object.keys(state.history || {}).filter(m => m < thisMonth).sort().forEach(m => {
      Object.entries(state.history[m]).forEach(([id, r]) => {
        if (r.status === 'unpaid') out.push(row(r.name, r.amount, `Past due from ${m}`, true, btn('Mark paid', `lvSettleOld('${m}','${id}')`)));
      });
    });
    const soon = [];
    (state.bills || []).forEach(b => {
      const due = Math.min(b.dueDay, days), diff = due - today;
      if (!b.paid && diff <= 7) soon.push({ diff, html: row(b.name, b.amount,
        diff < 0 ? `Past due ${-diff}d` : diff === 0 ? 'Due today' : `Due in ${diff}d`, diff <= 0,
        btn('Pay', `openPayBillModal('${b.id}')`) + btn('Skip', `LocalVaultSkipBill('${b.id}')`)) });
      const next = days - today + b.dueDay; // next month's copy of this bill
      if (next <= 7) soon.push({ diff: next, html: row(b.name, b.amount, `Due in ${next}d (next month)`, false) });
    });
    out.push(...soon.sort((a, b) => a.diff - b.diff).map(s => s.html));
    el.innerHTML = out.join('') || '<p class="text-xs text-zinc-400 py-2 text-center">All clear! Nothing past due or due in the next 7 days.</p>';
  }

  let shown = '';
  window.lvShowMonth = m => { shown = m; renderMonths(); };
  function renderMonths() {
    const tab = document.getElementById('tab-history'); // the Calendar tab
    if (!tab) return;
    let box = document.getElementById('lvMonths');
    if (!box) { box = document.createElement('div'); box.id = 'lvMonths'; box.className = 'space-y-2 rounded-2xl border border-zinc-800 p-3 mt-3'; }
    if (tab.lastElementChild !== box) tab.appendChild(box); // keep it at the bottom
    const months = Object.keys(state.history || {}).sort().reverse();
    if (!shown) shown = months[0] || lvCurrentMonthKey();
    if (!months.includes(shown)) months.unshift(shown);
    renderPicks(months);
    const rows = Object.values((state.history || {})[shown] || {});
    const paid = rows.reduce((s, r) => s + r.paidAmount, 0);
    const spent = (state.transactions || []).filter(t => String(t.date).startsWith(shown) && t.type === 'expense').reduce((s, t) => s + Number(t.amount || 0), 0);
    box.innerHTML = `<div class="flex justify-between items-center"><h3 class="text-sm font-bold text-white">Monthly record</h3>
      <select onchange="lvShowMonth(this.value)" class="bg-zinc-900 text-white text-xs rounded-lg p-1">${months.map(m => `<option ${m === shown ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select></div>
      <p class="text-xs text-zinc-300">All expenses: ${money(spent)} · Bills marked paid: ${money(paid)}</p>
      ${rows.length ? '' : '<p class="text-xs text-zinc-500">No bill record for this month.</p>'}
      ${rows.map(r => `<p class="flex justify-between text-xs text-zinc-400"><span>${esc(r.name)}</span><span>${money(r.amount)} · ${esc(r.status)}</span></p>`).join('')}`;
  }

  // Month buttons inside the History card.
  function renderPicks(months) {
    const mount = document.getElementById('lvHistoryMount');
    if (!mount) return;
    let picks = document.getElementById('lvMonthPicks');
    if (!picks) { picks = document.createElement('div'); picks.id = 'lvMonthPicks'; picks.className = 'flex flex-wrap gap-1.5 mb-2'; mount.before(picks); }
    picks.innerHTML = months.map(m => `<button type="button" onclick="lvShowMonth('${esc(m)}')" class="px-2.5 py-1 rounded-lg text-xs font-semibold ${m === shown ? 'bg-emerald-500 text-black' : 'bg-zinc-800 text-zinc-200'}">${esc(m)}</button>`).join('');
  }

  // Follow the calendar's month arrows, and stay below the calendar and History card.
  let calMonth = '';
  function watchCalendar() {
    const tab = document.getElementById('tab-history');
    if (!tab) return;
    new MutationObserver(() => {
      const day = tab.querySelector('#lv-calendar-rich-view [data-cal-date]');
      const month = day ? day.dataset.calDate.slice(0, 7) : '';
      if (month && month !== calMonth) { calMonth = month; shown = month; renderMonths(); }
      else if (tab.lastElementChild?.id !== 'lvMonths') renderMonths();
    }).observe(tab, { childList: true, subtree: true });
  }

  const innerRender = renderAll;
  renderAll = function () { innerRender.apply(this, arguments); renderUpcoming(); renderMonths(); };
  const innerOverview = renderOverview;
  renderOverview = function () { innerOverview.apply(this, arguments); renderUpcoming(); };

  // Run after the app loads stored data, but before the monthly reset.
  window.addEventListener('DOMContentLoaded', () => { record(); renderAll(); });
  window.addEventListener('load', () => setTimeout(() => { renderMonths(); watchCalendar(); }, 300));
})();
