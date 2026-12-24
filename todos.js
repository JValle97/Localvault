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

    let calWrap = document.getElementById("lv-calendar-grid-wrap");
    if (!calWrap) {
      calWrap = document.createElement("div");
      calWrap.id = "lv-calendar-grid-wrap";
      calWrap.className = "rounded-2xl bg-zinc-900/90 border border-zinc-800 p-3.5 space-y-3 mb-3";
      host.prepend(calWrap);
    }

    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const today = now.getDate();
    const monthTitle = now.toLocaleString("en-US", { month: "long", year: "numeric" });

    const cells = [];
    for (let i = 0; i < firstDay; i++) {
      cells.push('<div class="h-9 rounded-lg bg-zinc-950/40"></div>');
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const isToday = d === today;
      cells.push(
        `<button type="button" data-cal-day="${d}" class="h-9 rounded-lg text-xs font-medium flex items-center justify-center border ${
          isToday
            ? "bg-emerald-500/20 border-emerald-400 text-emerald-300"
            : "bg-zinc-950/80 border-zinc-800/80 text-zinc-200 hover:border-zinc-600"
        }">${d}</button>`
      );
    }

    calWrap.innerHTML = `
      <div class="flex items-center justify-between">
        <div>
          <div class="text-sm font-semibold text-white">${monthTitle}</div>
          <div class="text-[11px] text-zinc-400">Monthly Calendar View</div>
        </div>
        <span class="text-[11px] px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-300">Today: ${today}</span>
      </div>
      <div class="grid grid-cols-7 gap-1 text-center text-[10px] text-zinc-400 font-medium">
        <div>Sun</div><div>Mon</div><div>Tue</div><div>Wed</div><div>Thu</div><div>Fri</div><div>Sat</div>
      </div>
      <div class="grid grid-cols-7 gap-1">${cells.join("")}</div>
    `;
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
    const tabActivity = document.getElementById("tab-activity");
    const tabHistory = document.getElementById("tab-history");
    const tabTasks = document.getElementById("tab-tasks");

    if (isActivity) {
      if (main) main.style.setProperty("display", "block", "important");
      if (tabTasks) {
        tabTasks.classList.add("hidden");
        tabTasks.style.setProperty("display", "none", "important");
      }
      if (tabHistory) {
        tabHistory.classList.add("hidden");
        tabHistory.style.setProperty("display", "none", "important");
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