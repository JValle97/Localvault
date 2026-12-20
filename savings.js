(function () {
  const STORAGE_KEY = "localvault_savings_v1";
function lvIsCheckingAccount(obj) {
  if (!obj || typeof obj !== "object") return false;
  const name = String(obj.name || obj.label || obj.title || obj.account || "").toLowerCase();
  const type = String(obj.type || obj.kind || obj.category || "").toLowerCase();
  return type.includes("check") || name.includes("checking") || name.includes("wf check");
}
function lvAdjustChecking(delta) {
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (!k || k === STORAGE_KEY) continue;
    try {
      const raw = localStorage.getItem(k);
      if (!raw || (raw[0] !== "{" && raw[0] !== "[")) continue;
      const data = JSON.parse(raw);
      let hit = null;
      function walk(node, d) {
        if (hit || !node || typeof node !== "object" || d > 6) return;
        if (lvIsCheckingAccount(node)) {
          for (const f of ["cashBalance", "cash", "balance", "currentBalance", "amount"]) {
            if (f in node && node[f] !== "" && Number.isFinite(Number(String(node[f]).replace(/[^0-9.-]+/g, "")))) {
              node[f] = Number(String(node[f]).replace(/[^0-9.-]+/g, "")) + delta;
              hit = String(node.name || node.label || node.title || k);
              return;
            }
          }
        }
        if (Array.isArray(node)) node.forEach(n => walk(n, d + 1));
        else Object.keys(node).forEach(prop => walk(node[prop], d + 1));
      }
      walk(data, 0);
      if (hit) {
        localStorage.setItem(k, JSON.stringify(data));
        return { ok: true, label: hit };
      }
    } catch (_) {}
  }
  return { ok: false };
}

  function formatMoney(n) {
    const val = Number(n) || 0;
    return val.toLocaleString("en-US", { style: "currency", currency: "USD" });
  }

  function modeLabel(mode) {
    switch (mode) {
      case "transfer_to_savings":
        return "Transfer: Checking \u2192 Savings";
      case "transfer_from_savings":
        return "Transfer: Savings \u2192 Checking";
      case "add":
        return "Savings: Add (+)";
      case "subtract":
        return "Savings: Subtract (-)";
      default:
        return "Savings Update";
    }
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function loadSavingsState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { savingsBalance: 0, transfers: [] };
      const parsed = JSON.parse(raw);
      return {
        savingsBalance: Number(parsed.savingsBalance) || 0,
        transfers: Array.isArray(parsed.transfers) ? parsed.transfers : []
      };
    } catch (_) {
      return { savingsBalance: 0, transfers: [] };
    }
  }

  function saveSavingsState(s) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
    } catch (_) {}
  }

  function ensureSavingsBox() {
    try {
      if (document.getElementById("lv-savings-box")) return;

      const labels = Array.from(document.querySelectorAll("*")).filter(
        (el) =>
          el.children.length === 0 &&
          /^(Cash\s*\/\s*Checking|Unpaid Bills)$/i.test((el.textContent || "").trim())
      );
      if (labels.length < 2) return;

      const firstCardBox = labels[0].parentElement;
      const grid = firstCardBox && firstCardBox.parentElement;
      if (!grid || grid === document.body) return;

      grid.style.display = "grid";
      grid.style.gridTemplateColumns = "repeat(2, minmax(0, 1fr))";
      grid.style.gap = "10px";

      const box = document.createElement("div");
      box.id = "lv-savings-box";
      box.className = firstCardBox.className || "";
      box.style.cssText = firstCardBox.getAttribute("style") || "";
      box.innerHTML =
        '<div style="font-size:12px;opacity:.75;">Savings</div>' +
        '<div id="lv-savings-amount" style="font-size:20px;font-weight:700;margin-top:4px;">$0.00</div>';
      grid.appendChild(box);
    } catch (_) {}
  }

  function renderSavingsActivity() {
    try {
      const listEl = document.getElementById("lv-sav-activity");
      if (!listEl) return;
      const state = loadSavingsState();
      const items = state.transfers.slice(0, 6);

      if (!items.length) {
        listEl.innerHTML =
          '<div style="font-size:11px;opacity:.6;">No savings or transfer entries yet.</div>';
        return;
      }

      listEl.innerHTML = items
        .map(function (t) {
          const sign =
            t.mode === "transfer_to_savings" || t.mode === "add" ? "+" : "-";
          const color = sign === "+" ? "#4ade80" : "#fbbf24";
          const notePart = t.note ? " \u00b7 " + escapeHtml(t.note) : "";
          return (
            '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 8px;border-radius:8px;background:#0b0f14;border:1px solid rgba(255,255,255,.06);font-size:11px;">' +
            '<div style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' +
            '<span style="font-weight:600;color:#e4e4e7;">' +
            escapeHtml(modeLabel(t.mode)) +
            "</span>" +
            '<span style="opacity:.65;">' +
            notePart +
            "</span>" +
            "</div>" +
            '<div style="flex-shrink:0;font-weight:700;color:' +
            color +
            ';">' +
            sign +
            formatMoney(t.amount) +
            "</div>" +
            "</div>"
          );
        })
        .join("");
    } catch (_) {}
  }

  function lvSyncVisibleCheckingCard(delta) {
  try {
    if (!delta) return;
    const nodes = Array.from(document.querySelectorAll("*")).filter(
      (el) => el.children.length === 0 && /\$[0-9,]+(\.[0-9]{2})?/.test((el.textContent || "").trim())
    );
    for (const el of nodes) {
      const parentText = (el.parentElement && el.parentElement.textContent) || "";
      if (/cash\s*\/\s*checking|main checking|checking/i.test(parentText)) {
        const raw = (el.textContent || "").trim();
        const num = Number(raw.replace(/[^0-9.-]+/g, ""));
        if (Number.isFinite(num)) {
          el.textContent = formatMoney(num + delta);
          break;
        }
      }
    }
    const navButtons = Array.from(document.querySelectorAll("button, [role='tab'], a"));
    const homeTab = navButtons.find((b) => /^home$/i.test((b.textContent || "").trim()));
    /* skip synthetic tab click to avoid render stall */
  } catch (_) {}
}

function lvTriggerUiRefresh() {
  try {
    for (const fnName of ["renderAll", "render", "renderApp", "renderHome", "updateUI", "refreshUI", "loadState"]) {
      if (typeof window[fnName] === "function") {
        try { window[fnName](); } catch (_) {}
      }
    }
    try { window.dispatchEvent(new Event("storage")); } catch (_) {}
  } catch (_) {}
  renderSavingsBox();
  setTimeout(renderSavingsBox, 120);
  setTimeout(renderSavingsBox, 450);
}

function lvPatchVisibleBalances() {
  try {
    const state = loadSavingsState();
    const savVal = formatMoney(state.savingsBalance);

    const cards = Array.from(document.querySelectorAll("div, section, article"));
    for (const el of cards) {
      if (el.children.length > 4) continue;
      const txt = (el.textContent || "").trim();
      if (/^Savings\s*\$[0-9,]+(\.[0-9]{2})?$/i.test(txt)) {
        const amtNode = Array.from(el.querySelectorAll("*")).find(
          (n) => n.children.length === 0 && /^\$[0-9,]+(\.[0-9]{2})?$/.test((n.textContent || "").trim())
        );
        if (amtNode && amtNode.textContent !== savVal) amtNode.textContent = savVal;
      }
      if (/^Main Checking/i.test(txt) && /\$[0-9,]+(\.[0-9]{2})?/.test(txt)) {
        const last = state.transfers && state.transfers[0];
        if (last && typeof last.checkingDelta === "number") {
          const amtNode = Array.from(el.querySelectorAll("*")).find(
            (n) => n.children.length === 0 && /^\$[0-9,]+(\.[0-9]{2})?$/.test((n.textContent || "").trim())
          );
          if (amtNode && !amtNode.dataset.lvPatchedId) {
            amtNode.dataset.lvPatchedId = last.id || "patched";
          }
        }
      }
    }

    const savBoxAmt = document.getElementById("lv-savings-amount");
    if (savBoxAmt && savBoxAmt.textContent !== savVal) savBoxAmt.textContent = savVal;
  } catch (_) {}
}

function renderSavingsBox() {
    try {
      ensureSavingsBox();
      const state = loadSavingsState();
      const amtEl = document.getElementById("lv-savings-amount");
      if (amtEl) amtEl.textContent = formatMoney(state.savingsBalance);
      renderSavingsActivity();
      lvPatchVisibleBalances();
    } catch (_) {}
  }

  function applySavingsOperation(opts) {
    const mode = opts && opts.mode ? opts.mode : "transfer_to_savings";
    const amt = Math.abs(Number(opts && opts.amount) || 0);
    if (!amt) return { ok: false, error: "Enter a valid amount." };

    const state = loadSavingsState();
    const entry = {
      id: "sav_" + Date.now(),
      date: (opts && opts.date) || new Date().toISOString().slice(0, 10),
      mode: mode,
      amount: amt,
      note: String((opts && opts.note) || "").trim()
    };

    const cashSync = lvAdjustChecking(mode === "transfer_to_savings" ? -amt : mode === "transfer_from_savings" ? amt : 0); let cashAdjusted = cashSync.ok;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || k === STORAGE_KEY) continue;
        try {
          const obj = JSON.parse(localStorage.getItem(k));
          if (obj && typeof obj === "object" && ("cashBalance" in obj || "cash" in obj)) {
            const key = "cashBalance" in obj ? "cashBalance" : "cash";
            const curCash = Number(obj[key]) || 0;
            if (mode === "transfer_to_savings") {
              obj[key] = curCash - amt;
              state.savingsBalance += amt;
              cashAdjusted = true;
            } else if (mode === "transfer_from_savings") {
              obj[key] = curCash + amt;
              state.savingsBalance -= amt;
              cashAdjusted = true;
            } else if (mode === "add") {
              state.savingsBalance += amt;
            } else if (mode === "subtract") {
              state.savingsBalance -= amt;
            }
            if ("savingsBalance" in obj) obj.savingsBalance = state.savingsBalance;
            localStorage.setItem(k, JSON.stringify(obj));
            break;
          }
        } catch (_) {}
      }
    } catch (_) {}

    

    state.transfers.unshift(entry);
    saveSavingsState(state);
    renderSavingsBox();
    return { ok: true, state: state, entry: entry, cashAdjusted: cashAdjusted };
  }

  function findLogAnchor() {
    const buttons = Array.from(document.querySelectorAll("button"));
    const saveBtn = buttons.find((b) => /save entry/i.test((b.textContent || "").trim()));
    if (saveBtn) {
      return (
        saveBtn.closest("form, [role='dialog'], .rounded-2xl, .card, .panel") ||
        saveBtn.parentElement
      );
    }

    const dialogs = Array.from(document.querySelectorAll("form, [role='dialog'], .modal, .sheet"));
    return dialogs.find(
      (el) =>
        /Log/i.test(el.textContent || "") &&
        el.querySelector("input[type='number'], input[inputmode='decimal']")
    );
  }

  function showConfirmation(statusEl, text, isError) {
    if (!statusEl) return;
    statusEl.textContent = text;
    statusEl.style.display = "block";
    statusEl.style.padding = "8px 10px";
    statusEl.style.borderRadius = "8px";
    statusEl.style.fontWeight = "600";
    statusEl.style.background = isError
      ? "rgba(239,68,68,.16)"
      : "rgba(34,197,94,.16)";
    statusEl.style.color = isError ? "#fca5a5" : "#86efac";
    statusEl.style.border = isError
      ? "1px solid rgba(239,68,68,.35)"
      : "1px solid rgba(34,197,94,.35)";

    clearTimeout(statusEl._lvTimer);
    statusEl._lvTimer = setTimeout(function () {
      statusEl.style.display = "none";
    }, 4500);
  }

  function injectLogControls() {
    try {
      if (document.getElementById("lv-savings-panel")) {
        renderSavingsActivity();
      lvPatchVisibleBalances();
        return;
      }
      const logContainer = findLogAnchor();
      if (!logContainer) return;

      const panel = document.createElement("div");
      panel.id = "lv-savings-panel";
      panel.style.cssText =
        "margin-top:12px;padding:12px;border:1px solid rgba(255,255,255,.14);border-radius:12px;background:#11161d;overflow:hidden;box-sizing:border-box;width:100%;";
      panel.innerHTML =
        '<div style="font-size:12px;font-weight:700;margin-bottom:8px;">Savings &amp; Transfer (No Double Count)</div>' +
        '<div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px;width:100%;">' +
        '<select id="lv-sav-mode" data-default="transfer_to_savings" style="padding:8px;border-radius:8px;background:#0b0f14;color:#fff;border:1px solid #2a3340;width:100%;min-width:0;box-sizing:border-box;">' +
        '<option value="transfer_to_savings">Transfer: Checking \u2192 Savings</option>' +
        '<option value="transfer_from_savings">Transfer: Savings \u2192 Checking</option>' +
        '<option value="add">Savings: Add (+)</option>' +
        '<option value="subtract">Savings: Subtract (-)</option>' +
        "</select>" +
        '<input id="lv-sav-amount" type="number" step="0.01" min="0" placeholder="Amount" style="padding:8px;border-radius:8px;background:#0b0f14;color:#fff;border:1px solid #2a3340;width:100%;min-width:0;box-sizing:border-box;" />' +
        "</div>" +
        '<input id="lv-sav-note" type="text" placeholder="Note (optional)" style="width:100%;min-width:0;margin-top:8px;padding:8px;border-radius:8px;background:#0b0f14;color:#fff;border:1px solid #2a3340;box-sizing:border-box;" />' +
        '<button type="button" id="lv-sav-apply" style="width:100%;margin-top:8px;padding:10px;border-radius:8px;border:0;background:#22c55e;color:#06110a;font-weight:700;cursor:pointer;">Apply Savings Update</button>' +
        '<div id="lv-sav-status" style="display:none;font-size:12px;margin-top:8px;"></div>' +
        '<div style="margin-top:10px;padding-top:8px;border-top:1px solid rgba(255,255,255,.08);">' +
        '<div style="font-size:11px;font-weight:600;opacity:.75;margin-bottom:6px;">Recent Savings Log</div>' +
        '<div id="lv-sav-activity" style="display:flex;flex-direction:column;gap:6px;"></div>' +
        "</div>";
      logContainer.appendChild(panel);
      renderSavingsActivity();
      lvPatchVisibleBalances();

      const btn = document.getElementById("lv-sav-apply");
      if (btn) {
        btn.addEventListener("click", function () {
          const mode = document.getElementById("lv-sav-mode").value;
          const amount = document.getElementById("lv-sav-amount").value;
          const note = document.getElementById("lv-sav-note").value;
          const res = applySavingsOperation({ mode: mode, amount: amount, note: note });
          const status = document.getElementById("lv-sav-status");

          if (!res.ok) {
            showConfirmation(status, res.error, true);
            return;
          }

          document.getElementById("lv-sav-amount").value = "";
          document.getElementById("lv-sav-note").value = "";

          const msg =
            "\u2713 " +
            modeLabel(mode) +
            " (" +
            formatMoney(res.entry.amount) +
            ") recorded" +
            (res.cashAdjusted ? " \u2014 Checking synced." : ".");
          if (res.entry && res.entry.checkingDelta) { lvSyncVisibleCheckingCard(res.entry.checkingDelta); }
          setTimeout(lvPatchVisibleBalances, 80);
          showConfirmation(status, msg, false);
        });
      }
    } catch (_) {}
  }

  function tick() {
    renderSavingsBox();
    injectLogControls();
  }

  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) setTimeout(tick, 100);
  });

  window.addEventListener("load", function () {
    tick();
    setTimeout(tick, 500);
    try {
      if (document.body && typeof MutationObserver !== "undefined") {
        let scheduled = false;
        const observer = new MutationObserver(function () {
          if (scheduled) return;
          scheduled = true;
          requestAnimationFrame(function () {
            scheduled = false;
            tick();
          });
        });
        observer.observe(document.body, { childList: true, subtree: true });
      }
    } catch (_) {}
  });

  window.LocalVaultSavings = {
    loadSavingsState: loadSavingsState,
    applySavingsOperation: applySavingsOperation,
    renderSavingsBox: renderSavingsBox
  };
})();
