const LV_TODOS_KEY = "localvault_todos_v1";
let lvTodoFilter = "all";
let lvProfileFilter = "All";

function lvLoadTodos() {
  try {
    const raw = localStorage.getItem(LV_TODOS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) { return []; }
}

function lvSaveTodos(items) {
  try { localStorage.setItem(LV_TODOS_KEY, JSON.stringify(items)); } catch (_) {}
}

function lvEscape(str) {
  const el = document.createElement("div");
  el.textContent = String(str || "");
  return el.innerHTML;
}

function lvRelativeDue(dueStr) {
  if (!dueStr) return "";
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dueStr);
  if (!m) return "Due " + dueStr;
  const due = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((due - today) / 86400000);
  if (diffDays < 0) return "Past due by " + Math.abs(diffDays) + "d";
  if (diffDays === 0) return "Due today";
  return "Due in " + diffDays + "d";
}

function lvSyncKindInput() {
  const kindEl = document.getElementById("lvTodoKind");
  const dueEl = document.getElementById("lvTodoDue");
  if (!kindEl || !dueEl) return;
  const isTask = kindEl.value === "Task";
  dueEl.disabled = isTask;
  dueEl.classList.toggle("opacity-40", isTask);
  dueEl.classList.toggle("cursor-not-allowed", isTask);
  if (isTask) dueEl.value = "";
}

function lvAddTodo(e) {
  if (e) e.preventDefault();
  const titleEl = document.getElementById("lvTodoTitle");
  const kindEl = document.getElementById("lvTodoKind");
  const dueEl = document.getElementById("lvTodoDue");
  const tagEl = document.getElementById("lvTodoTag");
  const profEl = document.getElementById("lvTodoProfile");
  const title = (titleEl && titleEl.value || "").trim();
  if (!title) return;
  const kind = (kindEl && kindEl.value) || "Reminder";
  const due = kind === "Task" ? "" : ((dueEl && dueEl.value) || "");
  const items = lvLoadTodos();
  items.unshift({
    id: "t_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
    title,
    kind,
    due,
    tag: (tagEl && tagEl.value) || "General",
    profile: (profEl && profEl.value) || "All",
    done: false,
    createdAt: new Date().toISOString()
  });
  lvSaveTodos(items);
  if (titleEl) titleEl.value = "";
  if (dueEl) dueEl.value = "";
  lvRenderTodos();
}

function lvToggleTodo(id) {
  lvSaveTodos(lvLoadTodos().map(x => x.id === id ? Object.assign({}, x, { done: !x.done }) : x));
  lvRenderTodos();
}

function lvDeleteTodo(id) {
  lvSaveTodos(lvLoadTodos().filter(x => x.id !== id));
  lvRenderTodos();
}

function lvSetTodoFilter(filter) {
  lvTodoFilter = filter;
  lvRenderTodos();
}

function lvSetProfileFilter(profile) {
  lvProfileFilter = profile;
  lvRenderTodos();
}

function lvHideInlineModeToggle() {
  document.querySelectorAll("button, div, span").forEach(el => {
    if (el.children.length === 0 && (el.textContent.trim() === "List" || el.textContent.trim() === "Calendar")) {
      const parent = el.parentElement;
      if (parent && parent.children.length === 2 && parent.textContent.includes("List") && parent.textContent.includes("Calendar")) {
        parent.classList.add("hidden");
      }
    }
  });
}

function lvFindCalendarContainer() {
  const candidates = Array.from(document.querySelectorAll("section, div"));
  for (const el of candidates) {
    if (el.id === "tab-history" || el.id === "tab-tasks" || el.id === "tab-overview") continue;
    const hasGrid = el.querySelector("[data-date]") || (el.textContent.includes("Sun") && el.textContent.includes("Sat"));
    if (hasGrid && el.offsetHeight > 120) return el;
  }
  return document.getElementById("tab-calendar") || document.querySelector("[data-panel=\"calendar\"]");
}

function lvBuildProgressHtml(pct, open, done) {
  return (
    "<div class=\"flex items-center justify-between text-xs\">" +
      "<span class=\"font-semibold text-zinc-100\">Tasks Progress</span>" +
      "<span class=\"text-zinc-400\">" + pct + "% done</span>" +
    "</div>" +
    "<div class=\"w-full h-2.5 rounded-full bg-zinc-800 overflow-hidden\">" +
      "<div class=\"h-full bg-emerald-400 transition-all\" style=\"width:" + pct + "%\"></div>" +
    "</div>" +
    "<div class=\"flex items-center justify-between text-xs text-zinc-300\">" +
      "<span><span class=\"inline-block w-2 h-2 rounded-full bg-amber-400 mr-1.5\"></span>To Do: <strong>" + open + "</strong></span>" +
      "<span><span class=\"inline-block w-2 h-2 rounded-full bg-emerald-400 mr-1.5\"></span>Done: <strong>" + done + "</strong></span>" +
    "</div>"
  );
}

function lvRenderCalendarTasks(items) {
  const total = items.length;
  const done = items.filter(x => x.done).length;
  const open = total - done;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const progressHtml = lvBuildProgressHtml(pct, open, done);

  const tasksTab = document.getElementById("tab-tasks");
  if (tasksTab) {
    let tProg = document.getElementById("lvTasksTabProgress");
    if (!tProg) {
      tProg = document.createElement("div");
      tProg.id = "lvTasksTabProgress";
      tProg.className = "rounded-2xl bg-zinc-900/90 border border-zinc-800 p-4 space-y-2.5";
      tasksTab.prepend(tProg);
    }
    tProg.innerHTML = progressHtml;
  }

  const cal = document.getElementById("tab-calendar") || document.querySelector("[data-panel=\"calendar\"]");
  if (!cal) return;

  let prog = document.getElementById("lvCalendarTodoProgress");
  if (!prog) {
    prog = document.createElement("div");
    prog.id = "lvCalendarTodoProgress";
    prog.className = "rounded-2xl bg-zinc-900/90 border border-zinc-800 p-4 space-y-2.5 my-3";
    cal.prepend(prog);
  }
  prog.innerHTML = progressHtml;

  const byDate = {};
  items.forEach(x => {
    if (!x.due) return;
    if (!byDate[x.due]) byDate[x.due] = [];
    byDate[x.due].push(x);
  });

  document.querySelectorAll("[data-date]").forEach(cell => {
    const dt = cell.getAttribute("data-date");
    const matches = byDate[dt] || [];
    let pill = cell.querySelector(".lv-cal-task-pill");
    if (!matches.length) {
      if (pill) pill.remove();
      return;
    }
    if (!pill) {
      pill = document.createElement("div");
      pill.className = "lv-cal-task-pill mt-1 flex items-center justify-between gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium";
      cell.appendChild(pill);
    }
    const allDone = matches.every(m => m.done);
    pill.className = "lv-cal-task-pill mt-1 flex items-center justify-between gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium " + (
      allDone
        ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
        : "bg-amber-500/15 text-amber-200 border border-amber-500/30"
    );
    pill.innerHTML =
      "<span class=\"truncate\">" + (allDone ? "DONE" : "TASK") + (matches.length > 1 ? " x" + matches.length : "") + "</span>" +
      "<span class=\"inline-block w-1.5 h-1.5 rounded-full " + (allDone ? "bg-emerald-400" : "bg-amber-400") + "\"></span>";
  });

  const dayHeaders = Array.from(document.querySelectorAll("h2, h3, div")).filter(el => /^\d{4}-\d{2}-\d{2}$/.test(el.textContent.trim()));
  dayHeaders.forEach(hdr => {
    const dt = hdr.textContent.trim();
    const card = hdr.parentElement;
    if (!card) return;
    let listBox = card.querySelector(".lv-day-task-list");
    const matches = byDate[dt] || [];
    if (!matches.length) {
      if (listBox) listBox.remove();
      return;
    }
    if (!listBox) {
      listBox = document.createElement("div");
      listBox.className = "lv-day-task-list mt-2 space-y-2";
      card.appendChild(listBox);
    }
    listBox.innerHTML = matches.map(x =>
      "<div class=\"flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 border " + (
        x.done
          ? "bg-emerald-950/30 border-emerald-700/40"
          : "bg-amber-950/25 border-amber-600/40"
      ) + "\">" +
        "<div class=\"min-w-0\">" +
          "<div class=\"text-sm font-semibold " + (x.done ? "line-through text-zinc-400" : "text-zinc-100") + "\">" +
            "Reminder: " + lvEscape(x.title) + " " +
            "<span class=\"" + (x.done ? "text-emerald-400" : "text-amber-300") + "\">(" + (x.done ? "Done" : "To Do") + ")</span>" +
          "</div>" +
          "<div class=\"text-xs text-zinc-400\">" + lvEscape(x.profile || "All") + " • " + lvEscape(x.tag || "General") + " • " + lvEscape(lvRelativeDue(x.due)) + "</div>" +
        "</div>" +
        "<button type=\"button\" onclick=\"lvToggleTodo('" + x.id + "')\" class=\"px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 " + (
          x.done ? "bg-zinc-800 text-zinc-200" : "bg-emerald-500 text-zinc-950"
        ) + "\">" + (x.done ? "Reopen" : "Done") + "</button>" +
      "</div>"
    ).join("");
  });
}

function lvRenderHomeRemindersCard(items) {
  const ov = document.getElementById("tab-overview") || document.querySelector("[data-panel=\"overview\"]");
  if (!ov) return;
  ov.classList.add("pb-28");

  let card = document.getElementById("lvHomeTodoCard");
  if (!card) {
    card = document.createElement("div");
    card.id = "lvHomeTodoCard";
    card.className = "rounded-2xl bg-zinc-900/90 border border-zinc-800 p-4 space-y-3";
    ov.appendChild(card);
  }

  const openItems = items
    .filter(x => !x.done)
    .sort((a, b) => (a.due || "9999-99-99").localeCompare(b.due || "9999-99-99"));

  card.innerHTML =
    "<div class=\"flex items-center justify-between\">" +
      "<div class=\"flex items-center gap-2\">" +
        "<span class=\"inline-block w-2 h-2 rounded-full bg-amber-400\"></span>" +
        "<h3 class=\"text-sm font-bold text-white\">Reminders / To-Do</h3>" +
      "</div>" +
      "<button type=\"button\" onclick=\"switchTab('tasks')\" class=\"text-xs font-medium text-emerald-400 hover:text-emerald-300\">All Tasks &rarr;</button>" +
    "</div>" +
    (openItems.length
      ? "<div class=\"space-y-2.5 max-h-[276px] overflow-y-auto pr-1\">" + openItems.map(x => {
          const rel = x.due ? lvRelativeDue(x.due) : "No due date";
          const isPast = rel.indexOf("Past due") === 0;
          const badgeClass = !x.due
            ? "bg-zinc-800 text-zinc-300 border border-zinc-700"
            : (isPast ? "bg-rose-500/15 text-rose-300 border border-rose-500/30" : "bg-amber-500/15 text-amber-300 border border-amber-500/30");
          return (
            "<div class=\"flex items-center justify-between gap-3 rounded-xl bg-zinc-950/80 border border-zinc-800/90 px-3.5 py-3\">" +
              "<div class=\"min-w-0\">" +
                "<div class=\"text-sm font-semibold text-white truncate\">" + lvEscape(x.title) + "</div>" +
                "<div class=\"flex flex-wrap items-center gap-2 mt-1\">" +
                  "<span class=\"px-2 py-0.5 rounded-md text-[11px] font-medium " + badgeClass + "\">" + lvEscape(rel) + "</span>" +
                  "<span class=\"text-[11px] text-emerald-300/90\">" + lvEscape(x.profile || "All") + "</span>" +
                  "<span class=\"text-[11px] text-zinc-400\">" + lvEscape(x.tag || "General") + "</span>" +
                "</div>" +
              "</div>" +
              "<button type=\"button\" onclick=\"lvToggleTodo('" + x.id + "')\" class=\"px-3 py-1.5 rounded-xl bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-xs font-semibold shrink-0\">Done</button>" +
            "</div>"
          );
        }).join("") + "</div>"
      : "<div class=\"text-xs text-zinc-400 py-2\">All caught up — no open reminders or tasks.</div>");
}

function lvRenderTodos() {
  const items = lvLoadTodos();
  lvRenderHomeRemindersCard(items);
  lvSyncKindInput();

  ["All", "Jonathan", "Vanesa"].forEach(p => {
    const pb = document.getElementById("lvProfileFilter_" + p);
    if (pb) {
      pb.className = "px-2 py-0.5 rounded-md text-[11px] font-medium " + (
        lvProfileFilter === p
          ? "bg-sky-500/20 text-sky-300 border border-sky-500/40"
          : "bg-zinc-900 text-zinc-400 border border-zinc-800"
      );
    }
  });

  const listEl = document.getElementById("lvTodoList");
  if (listEl) {
    listEl.className = "space-y-2 max-h-72 overflow-y-auto pr-1";
    const visible = items.filter(x => {
      const statusOk = lvTodoFilter === "all" ? true : lvTodoFilter === "done" ? x.done : !x.done;
      const prof = x.profile || "All";
      const profileOk = lvProfileFilter === "All" ? true : prof === lvProfileFilter || prof === "All";
      return statusOk && profileOk;
    });
    ["all", "open", "done"].forEach(k => {
      const btn = document.getElementById("lvTodoFilter_" + k);
      if (btn) {
        btn.className = "px-2.5 py-1 rounded-lg text-xs font-medium " + (
          lvTodoFilter === k
            ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
            : "bg-zinc-900 text-zinc-400 border border-zinc-800"
        );
      }
    });

    if (!visible.length) {
      listEl.innerHTML = "<div class=\"text-xs text-zinc-500 py-6 text-center\">No tasks in this view.</div>";
    } else {
      listEl.innerHTML = visible.map(x =>
        "<div class=\"flex items-center justify-between gap-2 rounded-xl bg-zinc-900/90 border border-zinc-800 px-3 py-2.5\">" +
          "<label class=\"flex items-start gap-2.5 flex-1 min-w-0 cursor-pointer\">" +
            "<input type=\"checkbox\" " + (x.done ? "checked" : "") + " onchange=\"lvToggleTodo('" + x.id + "')\" class=\"mt-0.5 accent-emerald-400\">" +
            "<div class=\"min-w-0\">" +
              "<div class=\"text-sm " + (x.done ? "line-through text-zinc-500" : "text-zinc-100") + " break-words\">" + lvEscape(x.title) + "</div>" +
              "<div class=\"text-[11px] text-zinc-400 flex flex-wrap gap-2 mt-0.5\">" +
                "<span class=\"text-sky-300\">" + lvEscape(x.profile || "All") + "</span>" +
                "<span>" + lvEscape(x.kind || (x.due ? "Reminder" : "Task")) + "</span>" +
                "<span>" + lvEscape(x.tag || "General") + "</span>" +
                (x.due ? "<span>Due " + lvEscape(x.due) + "</span>" : "<span>No due date</span>") +
              "</div>" +
            "</div>" +
          "</label>" +
          "<button type=\"button\" onclick=\"lvDeleteTodo('" + x.id + "')\" class=\"text-xs text-zinc-400 hover:text-rose-400 px-2 py-1\">Delete</button>" +
        "</div>"
      ).join("");
    }
  }
  lvRenderCalendarTasks(items);
  lvHideInlineModeToggle();
}

function lvEnsureHistoryTab() {
  const nav = document.querySelector("nav.fixed");
  const main = nav && nav.parentElement;
  if (!main) return;
  if (!document.getElementById("tab-history")) {
    const sec = document.createElement("section");
    sec.id = "tab-history";
    sec.className = "tab-view hidden space-y-3 pb-28";
    sec.innerHTML = "<div class=\"rounded-2xl bg-zinc-950/90 border border-zinc-800 p-4\"><h2 class=\"text-base font-bold text-white mb-2\">History</h2><div id=\"lvHistoryMount\" class=\"max-h-[70vh] overflow-y-auto space-y-2\"></div></div>";
    main.insertBefore(sec, nav);
  }
  const mount = document.getElementById("lvHistoryMount");
  const actList = document.getElementById("activityList") || document.querySelector("[data-activity-list]");
  if (mount && actList && actList.parentElement !== mount) {
    mount.appendChild(actList);
  }
}

function lvEnsureTodoUI() {
  const nav = document.querySelector("nav.fixed");
  if (nav) {
    nav.classList.remove("grid-cols-5", "grid-cols-6");
    nav.classList.add("grid", "grid-flow-col", "auto-cols-fr", "px-1", "gap-0.5");
    nav.querySelectorAll(".nav-btn").forEach(b => {
      b.classList.remove("py-1.5", "px-2");
      b.classList.add("py-1", "px-0.5", "min-w-0");
    });
  }
  const main = nav && nav.parentElement;
  if (main && !main.classList.contains("pb-28")) {
    main.classList.add("pb-28");
  }
  if (main && !document.getElementById("tab-tasks")) {
    const sec = document.createElement("section");
    sec.id = "tab-tasks";
    sec.className = "tab-view hidden space-y-3 pb-28";
    sec.innerHTML =
      "<div class=\"rounded-2xl bg-zinc-950/90 border border-zinc-800 p-4 space-y-3\">" +
        "<div class=\"flex items-center justify-between gap-2\">" +
          "<div><h2 class=\"text-base font-bold text-white\">Tasks &amp; Reminders</h2><p class=\"text-xs text-zinc-400\">Saved locally on this device</p></div>" +
          "<div class=\"flex gap-1 shrink-0\">" +
            "<button id=\"lvTodoFilter_all\" type=\"button\" onclick=\"lvSetTodoFilter('all')\" class=\"px-2.5 py-1 rounded-lg text-xs\">All</button>" +
            "<button id=\"lvTodoFilter_open\" type=\"button\" onclick=\"lvSetTodoFilter('open')\" class=\"px-2.5 py-1 rounded-lg text-xs\">Open</button>" +
            "<button id=\"lvTodoFilter_done\" type=\"button\" onclick=\"lvSetTodoFilter('done')\" class=\"px-2.5 py-1 rounded-lg text-xs\">Done</button>" +
          "</div>" +
        "</div>" +
        "<div class=\"flex items-center gap-1.5 flex-wrap\">" +
          "<span class=\"text-[11px] text-zinc-400 mr-1\">Profile:</span>" +
          "<button id=\"lvProfileFilter_All\" type=\"button\" onclick=\"lvSetProfileFilter('All')\" class=\"px-2 py-0.5 rounded-md text-[11px]\">All</button>" +
          "<button id=\"lvProfileFilter_Jonathan\" type=\"button\" onclick=\"lvSetProfileFilter('Jonathan')\" class=\"px-2 py-0.5 rounded-md text-[11px]\">Jonathan</button>" +
          "<button id=\"lvProfileFilter_Vanesa\" type=\"button\" onclick=\"lvSetProfileFilter('Vanesa')\" class=\"px-2 py-0.5 rounded-md text-[11px]\">Vanesa</button>" +
        "</div>" +
        "<form onsubmit=\"lvAddTodo(event)\" class=\"space-y-2\">" +
          "<input id=\"lvTodoTitle\" type=\"text\" required placeholder=\"Add a reminder or task...\" class=\"w-full rounded-xl bg-zinc-900 border border-zinc-700 px-3 py-2 text-sm text-white\">" +
          "<div class=\"grid grid-cols-2 gap-2\">" +
            "<select id=\"lvTodoKind\" onchange=\"lvSyncKindInput()\" class=\"rounded-xl bg-zinc-900 border border-zinc-700 px-3 py-2 text-xs text-zinc-200\">" +
              "<option value=\"Reminder\">Reminder (with date)</option>" +
              "<option value=\"Task\">Task (no due date)</option>" +
            "</select>" +
            "<select id=\"lvTodoProfile\" class=\"rounded-xl bg-zinc-900 border border-zinc-700 px-3 py-2 text-xs text-zinc-200\">" +
              "<option value=\"All\">All (Household)</option>" +
              "<option value=\"Jonathan\">Jonathan</option>" +
              "<option value=\"Vanesa\">Vanesa</option>" +
            "</select>" +
          "</div>" +
          "<div class=\"grid grid-cols-2 gap-2\">" +
            "<input id=\"lvTodoDue\" type=\"date\" class=\"rounded-xl bg-zinc-900 border border-zinc-700 px-3 py-2 text-xs text-zinc-200\">" +
            "<select id=\"lvTodoTag\" class=\"rounded-xl bg-zinc-900 border border-zinc-700 px-3 py-2 text-xs text-zinc-200\">" +
              "<option value=\"General\">General</option><option value=\"Bills\">Bills</option><option value=\"Work\">Work</option><option value=\"School\">School</option><option value=\"Home\">Home</option>" +
            "</select>" +
          "</div>" +
          "<button type=\"submit\" class=\"w-full py-2 rounded-xl bg-emerald-500 text-zinc-950 text-sm font-semibold\">Add Task</button>" +
        "</form>" +
        "<div id=\"lvTodoList\" class=\"space-y-2 max-h-72 overflow-y-auto pr-1\"></div>" +
      "</div>";
    main.insertBefore(sec, nav);
  }

  lvEnsureHistoryTab();
  lvRenderTodos();
}

(function () {
  const origSwitch = typeof switchTab === "function" ? switchTab : null;
  if (origSwitch && !origSwitch.__lvTodoWrapped) {
    window.switchTab = function (tabName) {
      const mapped = tabName === "activity" ? "history" : tabName;
      origSwitch(mapped === "history" ? "activity" : mapped);
      lvEnsureTodoUI();
      if (mapped === "tasks") { lvTodoFilter = "all"; }
      const tSec = document.getElementById("tab-tasks");
      const hSec = document.getElementById("tab-history");
      const aSec = document.getElementById("tab-activity");
      if (tSec) tSec.classList.toggle("hidden", mapped !== "tasks");
      if (hSec) hSec.classList.toggle("hidden", mapped !== "history");
      if (aSec && mapped === "history") aSec.classList.add("hidden");
      document.querySelectorAll(".nav-btn").forEach(btn => {
        const active = btn.dataset.tab === mapped;
        btn.classList.toggle("text-emerald-400", active);
        btn.classList.toggle("bg-emerald-500/10", active);
        btn.classList.toggle("text-zinc-400", !active);
      });
      lvRenderTodos();
    };
    window.switchTab.__lvTodoWrapped = true;
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", lvEnsureTodoUI);
  } else {
    lvEnsureTodoUI();
  }
})();
(function lvTightenLayout() {
  function apply() {
    const tasksTab = document.getElementById("tab-tasks");
    if (tasksTab) {
      tasksTab.classList.remove("space-y-3");
      tasksTab.classList.add("space-y-2", "mt-0", "pt-0");
      tasksTab.style.marginTop = "0px";
      tasksTab.style.paddingTop = "0px";

      const prev = tasksTab.previousElementSibling;
      if (prev && prev.tagName !== "HEADER" && prev.offsetHeight > 120 && prev.children.length === 0) {
        prev.style.display = "none";
      }
    }

    const nav = document.querySelector("nav.fixed");
    if (nav) {
      nav.classList.remove("grid-cols-5", "grid-cols-6", "grid-flow-col", "auto-cols-fr");
      nav.className = "fixed bottom-0 left-0 right-0 z-40 nav-safe flex items-stretch justify-between bg-zinc-950/95 border-t border-zinc-800 px-1 gap-0.5 overflow-x-auto";
      nav.querySelectorAll(".nav-btn").forEach(btn => {
        btn.style.flex = "1 1 0%";
        btn.style.minWidth = "0";
        btn.style.whiteSpace = "nowrap";
        btn.classList.remove("py-1.5", "px-2");
        btn.classList.add("py-1", "px-0.5");
      });
    }
  }

  const origRender = typeof lvRenderTodos === "function" ? lvRenderTodos : null;
  if (origRender && !origRender.__lvTightened) {
    window.lvRenderTodos = function () {
      origRender();
      apply();
    };
    window.lvRenderTodos.__lvTightened = true;
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", apply);
  } else {
    apply();
  }
})();
(function lvCollapseEmptyMain() {
  function syncMain() {
    const nav = document.querySelector("nav.fixed");
    const main = nav && nav.parentElement && nav.parentElement.querySelector("main");
    const tasks = document.getElementById("tab-tasks");
    const hist = document.getElementById("tab-history");
    const activeExternal =
      (tasks && !tasks.classList.contains("hidden")) ||
      (hist && !hist.classList.contains("hidden"));
    if (main) {
      if (activeExternal) {
        main.style.setProperty("display", "none", "important");
      } else {
        main.style.removeProperty("display");
      }
    }
  }

  function lvReadFinanceProfiles() {
  try {
    const raw = localStorage.getItem("localvault_finance_v1");
    if (!raw) return [];
    const data = JSON.parse(raw);
    const list = Array.isArray(data)
      ? data
      : (data && (data.profiles || data.users || data.members || (data.settings && data.settings.profiles))) || [];
    const names = [];
    const seen = new Set();
    for (const item of list) {
      const name = typeof item === "string" ? item : (item && (item.name || item.label || item.title));
      if (!name) continue;
      const clean = String(name).trim();
      const key = clean.toLowerCase();
      if (clean && !seen.has(key)) {
        seen.add(key);
        names.push(clean);
      }
    }
    return names;
  } catch (_) {
    return [];
  }
}

window.lvRefreshProfileDropdown = function() {
  const select = document.getElementById("lvTodoProfile");
  if (!select) return;
  const profiles = lvReadFinanceProfiles();
  const base = profiles.length ? profiles : ["Me", "Partner"];
  const options = ["All"].concat(base);
  const prev = select.value;
  select.innerHTML = options
    .map(p => `<option value="${lvEscape(p)}">${lvEscape(p === "All" ? "All (Household)" : p)}</option>`)
    .join("");
  if (prev && options.includes(prev)) select.value = prev;
}

window.lvSetPanelVisibility = function(el, visible) {
  if (!el) return;
  el.classList.toggle("hidden", !visible);
  el.style.setProperty("display", visible ? "block" : "none", "important");
}

window.lvSyncHistoryMount = function() {
  if (typeof lvEnsureHistoryTab === "function") lvEnsureHistoryTab();
  const mount = document.getElementById("lvHistoryMount");
  const actPanel = document.getElementById("tab-activity");
  if (!mount || !actPanel) return;
  const src =
    actPanel.querySelector("#activityList, [data-activity-list]") ||
    actPanel.querySelector("[class*='space-y-'], [class*='divide-y']");
  if (src) {
    const clone = src.cloneNode(true);
    clone.id = "lvHistoryListClone";
    clone.classList.remove("hidden");
    clone.style.removeProperty("display");
    mount.replaceChildren(clone);
  }
}

})();
(function lvInstallCleanTabAndProfileSync() {
  const nativeSwitch = typeof window.switchTab === "function" && !window.switchTab.__lvTodoWrapped
    ? window.switchTab
    : null;

  function applyTab(tabName) {
    const mapped = tabName === "history" ? "activity" : tabName;
    const isTasks = tabName === "tasks";
    const isHistory = tabName === "history";

    const nav = document.querySelector("nav.fixed");
    const main = nav && nav.parentElement && nav.parentElement.querySelector("main");
    if (main) {
      main.style.setProperty("display", (isTasks || isHistory) ? "none" : "block", "important");
    }

    if (nativeSwitch && !isTasks && !isHistory) {
      try { nativeSwitch(mapped); } catch (_) {}
    }

    const targetId = isTasks ? "tab-tasks" : (isHistory ? "tab-history" : ("tab-" + mapped));
    document.querySelectorAll('[id^="tab-"]').forEach(sec => {
      const show = sec.id === targetId;
      sec.classList.toggle("active", show);
      sec.classList.toggle("hidden", !show);
      sec.style.setProperty("display", show ? "block" : "none", "important");
    });

    if (isHistory && typeof window.lvSyncHistoryMount === "function") {
      window.lvSyncHistoryMount();
    } else if (!isTasks && mapped === "activity" && typeof renderActivity === "function") {
      renderActivity();
    }

    document.querySelectorAll("nav.fixed .nav-btn").forEach(btn => {
      const active = btn.dataset.tab === tabName;
      btn.classList.toggle("text-emerald-400", active);
      btn.classList.toggle("bg-emerald-500/10", active);
      btn.classList.toggle("text-zinc-400", !active);
    });

    if (typeof window.lvRefreshProfileDropdown === "function") {
      window.lvRefreshProfileDropdown();
    }
    if (typeof lvRenderTodos === "function") lvRenderTodos();
  }

  const wrapped = function(tabName) { return applyTab(tabName); };
  wrapped.__lvTodoWrapped = true;
  window.switchTab = wrapped;

  if (!localStorage.setItem.__lvProfileHooked) {
    const origSetItem = localStorage.setItem.bind(localStorage);
    localStorage.setItem = function(key, value) {
      origSetItem(key, value);
      if ((key === "localvault_finance_v1" || key === "localvault_finance_v1_test") && typeof window.lvRefreshProfileDropdown === "function") {
        window.lvRefreshProfileDropdown();
      }
    };
    localStorage.setItem.__lvProfileHooked = true;
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      if (typeof window.lvRefreshProfileDropdown === "function") window.lvRefreshProfileDropdown();
      if (typeof lvRenderTodos === "function") lvRenderTodos();
    });
  } else {
    if (typeof window.lvRefreshProfileDropdown === "function") window.lvRefreshProfileDropdown();
    if (typeof lvRenderTodos === "function") lvRenderTodos();
  }
})();

(function lvInstallActivityAndCalendarSwap() {
  const CARD_PALETTE = ["#34d399", "#60a5fa", "#f59e0b", "#ec4899", "#a78bfa", "#22d3ee"];
  const FINANCE_KEYS = ["localvault_finance_v1_test", "localvault_finance_v1"];
  const TODO_KEYS = ["localvault_todos_v1_test", "localvault_todos_v1", "lv_todos_v1", "localvault_tasks_v1"];

  const calState = {
    year: new Date().getFullYear(),
    month: new Date().getMonth(),
    selectedDate: toIsoDate(new Date()),
    cardFilter: "ALL",
    profileFilter: "ALL"
  };

  function toIsoDate(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function escapeHtml(s) {
    return String(s ?? "").replace(/[&<>"']/g, c => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));
  }

  function initialsFor(name) {
    const clean = String(name || "JV").trim();
    if (!clean) return "JV";
    if (clean.length <= 3 && clean === clean.toUpperCase()) return clean;
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    return clean.slice(0, 2).toUpperCase();
  }

  function readFinanceStore() {
    for (const k of FINANCE_KEYS) {
      try {
        const raw = localStorage.getItem(k);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") return { key: k, data: parsed };
      } catch (_) {}
    }
    return { key: FINANCE_KEYS[0], data: {} };
  }

  function readTodosStore() {
    for (const k of TODO_KEYS) {
      try {
        const raw = localStorage.getItem(k);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return { key: k, items: parsed, wrapped: false, root: parsed };
        if (parsed && Array.isArray(parsed.items)) return { key: k, items: parsed.items, wrapped: "items", root: parsed };
        if (parsed && Array.isArray(parsed.todos)) return { key: k, items: parsed.todos, wrapped: "todos", root: parsed };
      } catch (_) {}
    }
    return { key: TODO_KEYS[0], items: [], wrapped: false, root: [] };
  }

  function persistTodos(todoStore) {
    const payload = todoStore.wrapped === "items"
      ? Object.assign({}, todoStore.root, { items: todoStore.items })
      : todoStore.wrapped === "todos"
        ? Object.assign({}, todoStore.root, { todos: todoStore.items })
        : todoStore.items;
    localStorage.setItem(todoStore.key, JSON.stringify(payload));
  }

  function invokeBillAction(action, billId, billName) {
    const fnNames = action === "pay"
      ? ["payBill", "lvPayBill", "handlePayBill"]
      : ["skipBill", "lvSkipBill", "handleSkipBill"];

    for (const name of fnNames) {
      const fn = window[name];
      if (typeof fn === "function") {
        try {
          fn(billId);
          if (typeof lvRenderTodos === "function") lvRenderTodos();
          lvRenderCalendarFormat();
          return;
        } catch (_) {}
      }
    }

    const fin = readFinanceStore();
    const bills = Array.isArray(fin.data.bills) ? fin.data.bills : [];
    const target = bills.find(b =>
      (billId && String(b.id) === String(billId)) ||
      (billName && (b.name || b.title) === billName)
    );
    if (target) {
      if (action === "pay") {
        target.paid = true;
        target.isPaid = true;
        target.status = "paid";
        target.skipped = false;
      } else {
        target.skipped = true;
        target.status = "skipped";
        target.paid = false;
        target.isPaid = false;
      }
      localStorage.setItem(fin.key, JSON.stringify(fin.data));
    }
    if (typeof lvRenderTodos === "function") lvRenderTodos();
    lvRenderCalendarFormat();
  }

  function toggleTaskDone(taskId, taskTitle) {
    const todoStore = readTodosStore();
    const target = todoStore.items.find(t =>
      (taskId && String(t.id) === String(taskId)) ||
      (taskTitle && (t.title || t.text) === taskTitle)
    );
    if (target) {
      const next = !Boolean(target.completed || target.done);
      target.completed = next;
      target.done = next;
      persistTodos(todoStore);
    }
    if (typeof lvRenderTodos === "function") lvRenderTodos();
    lvRenderCalendarFormat();
  }

  function buildCardLookup(store) {
    const liveState = (typeof window.state === "object" && window.state) ? window.state : {};
    const cardsList = []
      .concat(Array.isArray(store.cards) ? store.cards : [])
      .concat(Array.isArray(store.accounts) ? store.accounts : [])
      .concat(Array.isArray(liveState.cards) ? liveState.cards : []);

    const byId = new Map();
    const colorByName = new Map();
    const nameById = new Map();

    cardsList.forEach((acc, idx) => {
      if (!acc || typeof acc !== "object") return;
      const name = acc.name || acc.label || acc.title || (acc.id ? String(acc.id) : `Card ${idx + 1}`);
      const color = acc.color || CARD_PALETTE[idx % CARD_PALETTE.length];
      if (acc.id != null) {
        const idKey = String(acc.id);
        byId.set(idKey, { name, color });
        nameById.set(idKey, name);
      }
      colorByName.set(name, color);
    });

    if (!colorByName.size) {
      colorByName.set("Main Checking", "#34d399");
      colorByName.set("Bills Savings", "#60a5fa");
      colorByName.set("Visa ••4821", "#f59e0b");
      colorByName.set("Auto Loan", "#ec4899");
    }
    return { byId, colorByName, nameById };
  }

  function buildProfileLookup(store) {
    const liveState = (typeof window.state === "object" && window.state) ? window.state : {};
    const list = []
      .concat(Array.isArray(store.profiles) ? store.profiles : [])
      .concat(Array.isArray(liveState.profiles) ? liveState.profiles : []);
    const map = new Map();
    for (const p of list) {
      if (!p || typeof p !== "object") continue;
      const label = p.initials || p.shortName || p.name || p.label || String(p.id || "JV");
      if (p.id != null) map.set(String(p.id), label);
      if (p.name) map.set(String(p.name), label);
    }
    return map;
  }

  function collectCalendarEntries(year, month) {
    const fin = readFinanceStore();
    const liveState = (typeof window.state === "object" && window.state) ? window.state : {};
    const store = Object.assign({}, fin.data, {
      transactions: Array.isArray(liveState.transactions) && liveState.transactions.length
        ? liveState.transactions : fin.data.transactions,
      bills: Array.isArray(liveState.bills) && liveState.bills.length
        ? liveState.bills : fin.data.bills,
      cards: Array.isArray(liveState.cards) && liveState.cards.length
        ? liveState.cards : fin.data.cards,
      profiles: Array.isArray(liveState.profiles) && liveState.profiles.length
        ? liveState.profiles : fin.data.profiles
    });

    const cardLookup = buildCardLookup(store);
    const profileLookup = buildProfileLookup(store);
    const cardColors = new Map(cardLookup.colorByName);
    const monthPrefix = `${year}-${String(month + 1).padStart(2, "0")}`;
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const entries = [];
    const cards = new Set([...cardColors.keys()].filter(k => !/^c_[a-z0-9_]+$/i.test(k)));
    const profiles = new Set();

    const txs = Array.isArray(store.transactions) ? store.transactions
      : Array.isArray(store.activity) ? store.activity : [];

    for (const tx of txs) {
      const date = String(tx.date || tx.createdAt || "").slice(0, 10);
      if (!date.startsWith(monthPrefix)) continue;

      const rawCardKey = tx.cardId ?? tx.accountId ?? tx.account ?? tx.card ?? tx.accountName ?? "Main Checking";
      const cardInfo = cardLookup.byId.get(String(rawCardKey));
      const card = cardInfo ? cardInfo.name : String(rawCardKey);
      const color = (cardInfo && cardInfo.color) || cardLookup.colorByName.get(card) || "#34d399";
      cardColors.set(card, color);

      const rawProfileKey = tx.profileId ?? tx.profile ?? tx.member ?? tx.by ?? tx.user ?? "JV";
      const profile = profileLookup.get(String(rawProfileKey)) || String(rawProfileKey);

      const amt = Number(tx.amount ?? tx.value ?? 0);
      const isDeposit = tx.type === "deposit" || tx.type === "income" || (amt > 0 && tx.isDeposit);
      if (!/^c_[a-z0-9_]+$/i.test(card)) cards.add(card);
      profiles.add(profile);

      const title = tx.description || tx.desc || tx.merchant || tx.title || tx.name || tx.label || "Transaction";
      const category = tx.category || tx.cat || "General";

      entries.push({
        kind: isDeposit ? "deposit" : "expense",
        date,
        title,
        subtitle: `${card} • ${category}`,
        note: tx.note || tx.memo || "",
        amount: Math.abs(amt),
        card,
        color,
        profile,
        initials: initialsFor(profile),
        paid: true
      });
    }

    const bills = Array.isArray(store.bills) ? store.bills : [];
    for (const b of bills) {
      const dueDay = Number(b.dueDay || b.day || 0);
      let date = String(b.dueDate || b.date || b.due || "").slice(0, 10);
      if (!date && dueDay >= 1 && dueDay <= daysInMonth) {
        date = `${monthPrefix}-${String(dueDay).padStart(2, "0")}`;
      }
      if (!date.startsWith(monthPrefix)) continue;
      const card = b.account || b.card || "Bills Savings";
      const profile = b.profile || b.by || "JV";
      const paid = Boolean(b.paid || b.isPaid || b.status === "paid");
      const skipped = Boolean(b.skipped || b.status === "skipped");
      const amt = Math.abs(Number(b.amount ?? 0));
      cards.add(card);
      profiles.add(profile);
      entries.push({
        kind: paid ? "bill_paid" : skipped ? "bill_skipped" : "bill_due",
        id: b.id || "",
        date,
        title: b.name || b.title || "Bill",
        subtitle: `${card} • ${paid ? "Paid Bill" : skipped ? "Skipped Bill" : "Upcoming Bill"}`,
        note: b.note || "",
        amount: amt,
        card,
        color: cardColors.get(card) || "#60a5fa",
        profile,
        initials: initialsFor(profile),
        paid,
        skipped
      });
    }

    const todoStore = readTodosStore();
    for (const t of todoStore.items) {
      const date = String(t.dueDate || t.date || t.due || t.scheduledDate || "").slice(0, 10);
      if (!date.startsWith(monthPrefix)) continue;
      const card = t.card || t.account || "Main Checking";
      const profile = t.assignee || t.profile || t.by || "JV";
      const done = Boolean(t.completed || t.done);
      cards.add(card);
      profiles.add(profile);
      entries.push({
        kind: "task",
        id: t.id || "",
        date,
        title: t.title || t.text || "Task",
        subtitle: `Task • ${done ? "Completed" : "Open"}`,
        note: t.note || "",
        amount: 0,
        card,
        color: done ? "#34d399" : "#a78bfa",
        profile,
        initials: initialsFor(profile),
        paid: done
      });
    }

    const filtered = entries.filter(e => {
      if (calState.cardFilter !== "ALL" && e.card !== calState.cardFilter) return false;
      if (calState.profileFilter !== "ALL" && e.profile !== calState.profileFilter) return false;
      return true;
    });

    return { entries: filtered, cardColors, cards: [...cards], profiles: [...profiles] };
  }

  function lvRelabelNavTabs() {
    document.querySelectorAll("nav.fixed .nav-btn").forEach(btn => {
      const tab = btn.dataset.tab;
      const labelEl = btn.querySelector("span") || btn;
      if (tab === "activity") {
        if (labelEl.textContent.trim() === "Calendar") labelEl.textContent = "Activity";
        btn.title = "Activity";
      } else if (tab === "history") {
        if (labelEl.textContent.trim() === "History") labelEl.textContent = "Calendar";
        btn.title = "Calendar";
      }
    });
  }

  function lvRenderCalendarFormat() {
    const host = document.getElementById("tab-history");
    if (!host) return;

    let root = document.getElementById("lv-calendar-rich-view");
    if (!root) {
      root = document.createElement("div");
      root.id = "lv-calendar-rich-view";
      root.className = "space-y-3.5 mb-4";
      host.prepend(root);
    }

    const { year, month, selectedDate } = calState;
    const { entries, cardColors, cards, profiles } = collectCalendarEntries(year, month);

    let expenses = 0;
    let deposits = 0;
    const byDate = new Map();

    for (const e of entries) {
      if (e.kind === "expense" || e.kind === "bill_paid") expenses += e.amount;
      if (e.kind === "deposit") deposits += e.amount;
      if (!byDate.has(e.date)) byDate.set(e.date, []);
      byDate.get(e.date).push(e);
    }
    const net = deposits - expenses;

    const monthLabel = new Date(year, month, 1).toLocaleString("en-US", {
      month: "long",
      year: "numeric"
    });
    const firstDow = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const todayIso = toIsoDate(new Date());

    const cardOptions = ['<option value="ALL">All Cards</option>']
      .concat(cards.map(c => `<option value="${escapeHtml(c)}"${calState.cardFilter === c ? " selected" : ""}>${escapeHtml(c)}</option>`))
      .join("");

    const profileOptions = ['<option value="ALL">All Profiles</option>']
      .concat(profiles.map(p => `<option value="${escapeHtml(p)}"${calState.profileFilter === p ? " selected" : ""}>${escapeHtml(p)}</option>`))
      .join("");

    const legendHtml = [...cardColors.entries()]
      .filter(([k]) => cards.includes(k) && !/^c_[a-z0-9_]+$/i.test(k))
      .map(([name, color]) => `
        <button type="button" data-cal-legend="${escapeHtml(name)}"
          class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs border ${
            calState.cardFilter === name ? "bg-zinc-800 border-zinc-500 text-white" : "bg-zinc-950/90 border-zinc-800 text-zinc-300"
          }">
          <span class="w-2.5 h-2.5 rounded-sm" style="background:${color}"></span>
          <span>${escapeHtml(name)}</span>
        </button>
      `).join("");

    const cells = [];
    for (let i = 0; i < firstDow; i++) {
      cells.push('<div class="min-h-[82px] rounded-xl bg-zinc-950/35 border border-zinc-900/60"></div>');
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      const dayItems = byDate.get(iso) || [];
      const isSelected = iso === selectedDate;
      const isToday = iso === todayIso;

      const billPaid = dayItems.filter(x => x.kind === "bill_paid");
      const billDue = dayItems.filter(x => x.kind === "bill_due" || x.kind === "bill_skipped");
      const tasks = dayItems.filter(x => x.kind === "task");

      const expByProfile = new Map();
      for (const x of dayItems.filter(x => x.kind === "expense")) {
        if (!expByProfile.has(x.initials)) expByProfile.set(x.initials, new Map());
        const cardKey = String(x.card || x.color);
        if (!expByProfile.get(x.initials).has(cardKey)) {
          expByProfile.get(x.initials).set(cardKey, x.color);
        }
      }

      const chips = [];
      for (const b of billPaid) {
        chips.push(`<div class="flex items-center justify-between gap-1 px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-[10px] text-emerald-300"><span>✓</span><span class="w-2 h-2 rounded-sm" style="background:${b.color}"></span></div>`);
      }
      for (const b of billDue) {
        const tag = b.skipped ? "SKIP" : "BILL";
        chips.push(`<div class="flex items-center justify-between gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-[10px] text-amber-300"><span>${tag}</span><span class="w-2 h-2 rounded-sm" style="background:${b.color}"></span></div>`);
      }
      for (const t of tasks.slice(0, 2)) {
        chips.push(`<div class="flex items-center justify-between gap-1 px-1.5 py-0.5 rounded bg-violet-500/15 border border-violet-500/30 text-[10px] text-violet-300"><span class="truncate">${t.paid ? "✓" : "TASK"}</span><span class="w-2 h-2 rounded-sm shrink-0" style="background:${t.color}"></span></div>`);
      }
      for (const [init, cardMap] of expByProfile.entries()) {
        const colors = [...cardMap.values()];
        const swatches = colors.slice(0, 4).map(c => `<span class="w-2 h-2 rounded-sm" style="background:${c}"></span>`).join("");
        const overflow = colors.length > 4 ? `<span class="text-[9px] text-zinc-400">+${colors.length - 4}</span>` : "";
        chips.push(`<div class="flex items-center justify-between gap-1 px-1.5 py-0.5 rounded bg-zinc-800/90 border border-zinc-700/70 text-[10px] text-zinc-100"><span>${escapeHtml(init)}</span><span class="flex items-center gap-0.5">${swatches}${overflow}</span></div>`);
      }

      cells.push(`
        <button type="button" data-cal-date="${iso}"
          class="min-h-[82px] rounded-xl p-1.5 text-left flex flex-col gap-1 border transition ${
            isSelected
              ? "bg-zinc-900 border-emerald-400 ring-1 ring-emerald-400/50"
              : isToday
                ? "bg-zinc-900/90 border-emerald-500/50"
                : "bg-zinc-950/80 border-zinc-800/80 hover:border-zinc-600"
          }">
          <span class="text-xs font-semibold ${isToday ? "text-emerald-300" : "text-zinc-200"}">${day}</span>
          <div class="space-y-0.5 w-full">${chips.slice(0, 4).join("")}</div>
        </button>
      `);
    }

    const detailItems = byDate.get(selectedDate) || [];
    const detailHtml = detailItems.length
      ? detailItems.map(item => {
          const isBill = item.kind === "bill_due" || item.kind === "bill_paid" || item.kind === "bill_skipped";
          const isTask = item.kind === "task";
          const amtText = isTask
            ? (item.paid ? "Done" : "Pending")
            : item.kind === "deposit"
              ? `+$${item.amount.toFixed(2)}`
              : `-$${item.amount.toFixed(2)}`;
          const amtColor = item.kind === "deposit"
            ? "text-emerald-400"
            : isTask
              ? "text-violet-300"
              : "text-rose-400";

          const actionsHtml = isBill && !item.paid
            ? `<div class="flex items-center gap-1.5 shrink-0">
                 <button type="button" data-bill-action="pay" data-bill-id="${escapeHtml(item.id)}" data-bill-title="${escapeHtml(item.title)}" class="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25">Pay</button>
                 <button type="button" data-bill-action="skip" data-bill-id="${escapeHtml(item.id)}" data-bill-title="${escapeHtml(item.title)}" class="px-2.5 py-1 rounded-lg bg-zinc-800 border border-zinc-700 text-xs font-semibold text-zinc-200 hover:border-zinc-500">Skip</button>
               </div>`
            : isTask
              ? `<button type="button" data-task-toggle="1" data-task-id="${escapeHtml(item.id)}" data-task-title="${escapeHtml(item.title)}" class="px-2.5 py-1 rounded-lg bg-violet-500/15 border border-violet-500/40 text-xs font-semibold text-violet-200 shrink-0">${item.paid ? "Reopen" : "Done"}</button>`
              : "";

          return `
            <div class="relative rounded-xl bg-zinc-950/90 border border-zinc-800 pl-4 pr-3.5 py-3 overflow-hidden flex items-start justify-between gap-3">
              <span class="absolute left-0 top-0 bottom-0 w-1" style="background:${item.color}"></span>
              <div class="space-y-0.5 min-w-0">
                <div class="flex items-center gap-2">
                  <span class="px-1.5 py-0.5 rounded bg-zinc-800 text-[11px] font-semibold text-zinc-100">${escapeHtml(item.initials)}</span>
                  <span class="text-sm font-semibold text-white truncate">${escapeHtml(item.title)}</span>
                </div>
                <div class="text-xs text-zinc-400">${escapeHtml(item.subtitle)}</div>
                ${item.note ? `<div class="text-xs text-zinc-300 pt-0.5">${escapeHtml(item.note)}</div>` : ""}
              </div>
              <div class="flex flex-col items-end gap-1.5 shrink-0">
                <div class="text-sm font-semibold ${amtColor}">${amtText}</div>
                ${actionsHtml}
              </div>
            </div>
          `;
        }).join("")
      : `<div class="text-xs text-zinc-400 py-2">No bills, tasks, or transactions recorded for ${escapeHtml(selectedDate)}.</div>`;

    root.innerHTML = `
      <div class="rounded-2xl bg-zinc-950/90 border border-zinc-800/90 p-3.5 space-y-3">
        <div class="flex items-center justify-between gap-2">
          <button type="button" data-cal-nav="prev" class="px-3 py-1.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-zinc-200 hover:border-zinc-600">&lt; Prev</button>
          <div class="text-center">
            <div class="text-base font-bold text-white">${escapeHtml(monthLabel)}</div>
            <button type="button" data-cal-nav="today" class="text-xs text-emerald-400 hover:underline">Jump to Current</button>
          </div>
          <button type="button" data-cal-nav="next" class="px-3 py-1.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-zinc-200 hover:border-zinc-600">Next &gt;</button>
        </div>

        <div class="grid grid-cols-2 gap-2.5">
          <select id="lvCalCardFilter" class="rounded-xl bg-zinc-900 border border-zinc-800 px-3 py-2 text-xs text-zinc-100">${cardOptions}</select>
          <select id="lvCalProfileFilter" class="rounded-xl bg-zinc-900 border border-zinc-800 px-3 py-2 text-xs text-zinc-100">${profileOptions}</select>
        </div>

        <div class="grid grid-cols-3 gap-2">
          <div class="rounded-xl bg-zinc-900/80 border border-zinc-800/80 p-2.5">
            <div class="text-[11px] text-zinc-400">Expenses</div>
            <div class="text-sm font-bold text-rose-400">$${expenses.toFixed(2)}</div>
          </div>
          <div class="rounded-xl bg-zinc-900/80 border border-zinc-800/80 p-2.5">
            <div class="text-[11px] text-zinc-400">Deposits</div>
            <div class="text-sm font-bold text-emerald-400">$${deposits.toFixed(2)}</div>
          </div>
          <div class="rounded-xl bg-zinc-900/80 border border-zinc-800/80 p-2.5">
            <div class="text-[11px] text-zinc-400">Net</div>
            <div class="text-sm font-bold ${net >= 0 ? "text-emerald-400" : "text-rose-400"}">${net >= 0 ? "+" : "-"}$${Math.abs(net).toFixed(2)}</div>
          </div>
        </div>
      </div>

      <div class="flex flex-wrap gap-1.5">${legendHtml}</div>

      <div class="rounded-2xl bg-zinc-950/90 border border-zinc-800/90 p-2.5 space-y-2">
        <div class="grid grid-cols-7 gap-1 text-center text-[11px] text-zinc-400 font-medium">
          <div>Sun</div><div>Mon</div><div>Tue</div><div>Wed</div><div>Thu</div><div>Fri</div><div>Sat</div>
        </div>
        <div class="grid grid-cols-7 gap-1">${cells.join("")}</div>
      </div>

      <div class="rounded-2xl bg-zinc-950/90 border border-zinc-800/90 p-3.5 space-y-2.5">
        <div class="text-sm font-bold text-white">${escapeHtml(selectedDate)}</div>
        <div class="space-y-2">${detailHtml}</div>
      </div>
    `;

    root.querySelectorAll("[data-cal-nav]").forEach(btn => {
      btn.addEventListener("click", () => {
        const dir = btn.dataset.calNav;
        if (dir === "prev") {
          calState.month -= 1;
          if (calState.month < 0) { calState.month = 11; calState.year -= 1; }
        } else if (dir === "next") {
          calState.month += 1;
          if (calState.month > 11) { calState.month = 0; calState.year += 1; }
        } else {
          const now = new Date();
          calState.year = now.getFullYear();
          calState.month = now.getMonth();
          calState.selectedDate = toIsoDate(now);
        }
        lvRenderCalendarFormat();
      });
    });

    root.querySelectorAll("[data-cal-date]").forEach(btn => {
      btn.addEventListener("click", () => {
        calState.selectedDate = btn.dataset.calDate;
        lvRenderCalendarFormat();
      });
    });

    root.querySelectorAll("[data-cal-legend]").forEach(btn => {
      btn.addEventListener("click", () => {
        const name = btn.dataset.calLegend;
        calState.cardFilter = calState.cardFilter === name ? "ALL" : name;
        lvRenderCalendarFormat();
      });
    });

    root.querySelectorAll("[data-bill-action]").forEach(btn => {
      btn.addEventListener("click", () => {
        invokeBillAction(btn.dataset.billAction, btn.dataset.billId, btn.dataset.billTitle);
      });
    });

    root.querySelectorAll("[data-task-toggle]").forEach(btn => {
      btn.addEventListener("click", () => {
        toggleTaskDone(btn.dataset.taskId, btn.dataset.taskTitle);
      });
    });

    const cardSel = root.querySelector("#lvCalCardFilter");
    if (cardSel) cardSel.addEventListener("change", e => { calState.cardFilter = e.target.value; lvRenderCalendarFormat(); });
    const profSel = root.querySelector("#lvCalProfileFilter");
    if (profSel) profSel.addEventListener("change", e => { calState.profileFilter = e.target.value; lvRenderCalendarFormat(); });
  }

  const prevSwitch = window.switchTab;
  const swappedSwitch = function(tabName) {
    const isActivity = tabName === "activity";
    const isCalendar = tabName === "history" || tabName === "calendar";
    const normalized = tabName === "calendar" ? "history" : tabName;

    if (typeof prevSwitch === "function") {
      prevSwitch(normalized);
    }

    const nav = document.querySelector("nav.fixed");
    const main = nav && nav.parentElement && nav.parentElement.querySelector("main");
    const tabTasks = document.getElementById("tab-tasks");

    if (isActivity) {
      if (main) main.style.setProperty("display", "block", "important");
      if (tabTasks) {
        tabTasks.classList.add("hidden");
        tabTasks.style.setProperty("display", "none", "important");
      }
      document.querySelectorAll('section[id^="tab-"]').forEach(sec => {
        const show = sec.id === "tab-activity";
        sec.classList.toggle("active", show);
        sec.classList.toggle("hidden", !show);
        sec.style.setProperty("display", show ? "block" : "none", "important");
      });
      if (typeof renderActivity === "function") renderActivity();
    } else if (isCalendar) {
      if (main) main.style.setProperty("display", "none", "important");
      if (tabTasks) {
        tabTasks.classList.add("hidden");
        tabTasks.style.setProperty("display", "none", "important");
      }
      document.querySelectorAll('section[id^="tab-"]').forEach(sec => {
        const show = sec.id === "tab-history";
        sec.classList.toggle("active", show);
        sec.classList.toggle("hidden", !show);
        sec.style.setProperty("display", show ? "block" : "none", "important");
      });
      if (typeof window.lvSyncHistoryMount === "function") window.lvSyncHistoryMount();
      lvRenderCalendarFormat();
    }

    lvRelabelNavTabs();
    document.querySelectorAll("nav.fixed .nav-btn").forEach(btn => {
      const active = btn.dataset.tab === normalized;
      btn.classList.toggle("text-emerald-400", active);
      btn.classList.toggle("bg-emerald-500/10", active);
      btn.classList.toggle("text-zinc-400", !active);
    });
  };

  swappedSwitch.__lvTodoWrapped = true;
  window.switchTab = swappedSwitch;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", lvRelabelNavTabs);
  } else {
    lvRelabelNavTabs();
  }
})();

// === LV_HOME_TODO_ORDER_GUARD ===
(function lvOrderHomeTodoBetweenUpcomingAndBills() {
  function placeTodoCard() {
    const todoCard = document.getElementById("lvHomeTodoCard");
    const upList = document.getElementById("ovUpcomingList");
    if (!todoCard || !upList) return;

    const upCard = upList.closest("section, article, div[class*='rounded-2xl'], div[class*='rounded-3xl']") || upList.parentElement;
    if (!upCard || !upCard.parentElement) return;

    const parent = upCard.parentElement;
    if (todoCard.parentElement !== parent) {
      parent.insertBefore(todoCard, upCard.nextSibling);
      return;
    }

    if (upCard.nextElementSibling !== todoCard) {
      parent.insertBefore(todoCard, upCard.nextSibling);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => setTimeout(placeTodoCard, 150));
  } else {
    setTimeout(placeTodoCard, 150);
  }

  if (typeof MutationObserver === "function" && document.body) {
    let timer = null;
    new MutationObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(placeTodoCard, 50);
    }).observe(document.body, { childList: true, subtree: true });
  }
})();
// === /LV_HOME_TODO_ORDER_GUARD ===

// === LV_LEFT_NAV_GUARD ===
(function lvDockTabsLeft() {
  let navObserver = null;
  let scheduled = null;

  function syncPadding() {
    if (!document.body.classList.contains("lv-left-nav-ready")) return;
    if (window.innerWidth >= 560) {
      document.body.style.setProperty("padding-left", "118px", "important");
    } else {
      document.body.style.removeProperty("padding-left");
    }
  }

  function dock() {
    const tabBtn = document.querySelector("button[data-tab]");
    if (!tabBtn) return;
    const nav = tabBtn.closest("nav") || tabBtn.parentElement;
    if (!nav) return;

    if (nav.getAttribute("data-lv-left-nav") !== "1") {
      nav.setAttribute("data-lv-left-nav", "1");
    }
    if (!nav.classList.contains("lv-left-nav-host")) {
      nav.classList.add("lv-left-nav-host");
    }
    if (!document.body.classList.contains("lv-left-nav-ready")) {
      document.body.classList.add("lv-left-nav-ready");
    }
    syncPadding();

    if (!navObserver && typeof MutationObserver === "function") {
      navObserver = new MutationObserver(() => {
        if (scheduled) return;
        scheduled = requestAnimationFrame(() => {
          scheduled = null;
          dock();
        });
      });
      navObserver.observe(nav, { attributes: true, attributeFilter: ["class", "style"] });
    }
  }

  function scheduleDock() {
    dock();
    requestAnimationFrame(dock);
    setTimeout(dock, 60);
  }

  document.addEventListener("click", (ev) => {
    if (ev.target && ev.target.closest && ev.target.closest("button[data-tab]")) {
      scheduleDock();
    }
  }, true);

  let resizeTimer = null;
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => setTimeout(scheduleDock, 100));
  } else {
    setTimeout(scheduleDock, 100);
  }
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(scheduleDock, 150);
  });
})();
// === /LV_LEFT_NAV_GUARD ===

// === LV_NAV_ICONS_GUARD ===
(function lvSyncTabIcons() {
  const NS = "http://www.w3.org/2000/svg";
  const SPECS = {
    overview: [
      ["path", { d: "M3 10.5 12 3l9 7.5" }],
      ["path", { d: "M5 9.5V20h14V9.5" }],
      ["path", { d: "M9.5 20v-6h5v6" }]
    ],
    activity: [
      ["path", { d: "M3 12h4l3-7 4 14 3-7h4" }]
    ],
    history: [
      ["rect", { x: "3", y: "4", width: "18", height: "17", rx: "2.5" }],
      ["path", { d: "M16 2v4M8 2v4M3 9.5h18" }],
      ["circle", { cx: "8", cy: "14", r: "1" }],
      ["circle", { cx: "12", cy: "14", r: "1" }],
      ["circle", { cx: "16", cy: "14", r: "1" }]
    ],
    bills: [
      ["path", { d: "M6 3h12v18l-3-2-3 2-3-2-3 2V3z" }],
      ["path", { d: "M9.5 8.5h5M9.5 12.5h5M12 7v7.5" }]
    ],
    cards: [
      ["rect", { x: "2.5", y: "5", width: "19", height: "14", rx: "2.5" }],
      ["path", { d: "M2.5 10h19" }],
      ["path", { d: "M6.5 15h4" }]
    ],
    spend: [
      ["path", { d: "M12 5v14M5 12h14" }],
      ["circle", { cx: "12", cy: "12", r: "9" }]
    ],
    tasks: [
      ["rect", { x: "3.5", y: "4", width: "17", height: "16", rx: "2.5" }],
      ["path", { d: "m8.5 12 2.3 2.3 4.7-4.8" }]
    ]
  };

  function makeSvg(key) {
    const shapes = SPECS[key];
    if (!shapes) return null;
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", "w-5 h-5 shrink-0");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.9");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("data-lv-icon", key);
    for (const [tag, attrs] of shapes) {
      const el = document.createElementNS(NS, tag);
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
      svg.appendChild(el);
    }
    return svg;
  }

  function cleanDuplicateIcons(btn, keepSvg) {
    btn.querySelectorAll("svg").forEach((svg) => {
      if (svg !== keepSvg) {
        const parent = svg.parentElement;
        svg.remove();
        if (parent && parent !== btn && !parent.querySelector("svg") && !(parent.textContent || "").trim()) {
          parent.remove();
        }
      }
    });

    [...btn.children].forEach((el) => {
      if (el === keepSvg) return;
      if (el.tagName === "SPAN" && el.classList.contains("text-base") && el.classList.contains("leading-none")) {
        el.remove();
        return;
      }
      const txt = (el.textContent || "").trim();
      if (!txt || /^[\u2713\u2714\u2715\u00d7+\-\u2261]$/.test(txt)) {
        el.remove();
      }
    });

    [...btn.childNodes].forEach((node) => {
      if (node.nodeType === 3 && /^[\u2713\u2714\u2715\u00d7+\-\u2261]$/.test(node.nodeValue.trim())) {
        node.remove();
      }
    });
  }

  function applyIcons() {
    document.querySelectorAll("button[data-tab]").forEach((btn) => {
      const key = (btn.getAttribute("data-tab") || "").toLowerCase();
      if (!SPECS[key]) return;
      let svg = btn.querySelector('svg[data-lv-icon="' + key + '"]');
      if (!svg) {
        svg = makeSvg(key);
        const existingSvg = btn.querySelector("svg");
        if (existingSvg) existingSvg.replaceWith(svg);
        else btn.prepend(svg);
      }
      cleanDuplicateIcons(btn, svg);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => setTimeout(applyIcons, 120));
  } else {
    setTimeout(applyIcons, 120);
  }
  document.addEventListener("click", (ev) => {
    if (ev.target && ev.target.closest && ev.target.closest("button[data-tab]")) {
      setTimeout(applyIcons, 40);
    }
  }, true);
})();
// === /LV_NAV_ICONS_GUARD ===
