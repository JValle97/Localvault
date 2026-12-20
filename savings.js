(function () {
  const STORAGE_KEY = "localvault_savings_v1";

  function formatMoney(n) {
    const val = Number(n) || 0;
    return val.toLocaleString("en-US", { style: "currency", currency: "USD" });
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

  function renderSavingsBox() {
    try {
      ensureSavingsBox();
      const state = loadSavingsState();
      const amtEl = document.getElementById("lv-savings-amount");
      if (amtEl) amtEl.textContent = formatMoney(state.savingsBalance);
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

    let cashAdjusted = false;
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

    if (!cashAdjusted) {
      if (mode === "add" || mode === "transfer_to_savings") state.savingsBalance += amt;
      if (mode === "subtract" || mode === "transfer_from_savings") state.savingsBalance -= amt;
    }

    state.transfers.unshift(entry);
    saveSavingsState(state);
    renderSavingsBox();
    return { ok: true, state: state, cashAdjusted: cashAdjusted };
  }

  function findLogAnchor() {
    // Prefer the "Save Entry" button's parent card so the panel sits right inside the Log form
    const buttons = Array.from(document.querySelectorAll("button"));
    const saveBtn = buttons.find((b) => /save entry/i.test((b.textContent || "").trim()));
    if (saveBtn) {
      return saveBtn.closest("form, [role='dialog'], .rounded-2xl, .card, .panel") || saveBtn.parentElement;
    }

    const dialogs = Array.from(document.querySelectorAll("form, [role='dialog'], .modal, .sheet"));
    return dialogs.find(
      (el) =>
        /Log/i.test(el.textContent || "") &&
        el.querySelector("input[type='number'], input[inputmode='decimal']")
    );
  }

  function injectLogControls() {
    try {
      if (document.getElementById("lv-savings-panel")) return;
      const logContainer = findLogAnchor();
      if (!logContainer) return;

      const panel = document.createElement("div");
      panel.id = "lv-savings-panel";
      panel.style.cssText =
        "margin-top:12px;padding:12px;border:1px solid rgba(255,255,255,.14);border-radius:12px;background:#11161d;";
      panel.innerHTML =
        '<div style="font-size:12px;font-weight:700;margin-bottom:8px;">Savings &amp; Transfer (No Double Count)</div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">' +
        '<select id="lv-sav-mode" style="padding:8px;border-radius:8px;background:#0b0f14;color:#fff;border:1px solid #2a3340;">' +
        '<option value="transfer_to_savings">Transfer: Checking \u2192 Savings</option>' +
        '<option value="transfer_from_savings">Transfer: Savings \u2192 Checking</option>' +
        '<option value="add">Savings: Add (+)</option>' +
        '<option value="subtract">Savings: Subtract (-)</option>' +
        "</select>" +
        '<input id="lv-sav-amount" type="number" step="0.01" min="0" placeholder="Amount" style="padding:8px;border-radius:8px;background:#0b0f14;color:#fff;border:1px solid #2a3340;" />' +
        "</div>" +
        '<input id="lv-sav-note" type="text" placeholder="Note (optional)" style="width:100%;margin-top:8px;padding:8px;border-radius:8px;background:#0b0f14;color:#fff;border:1px solid #2a3340;box-sizing:border-box;" />' +
        '<button type="button" id="lv-sav-apply" style="width:100%;margin-top:8px;padding:10px;border-radius:8px;border:0;background:#22c55e;color:#06110a;font-weight:700;cursor:pointer;">Apply Savings Update</button>' +
        '<div id="lv-sav-status" style="font-size:12px;margin-top:6px;opacity:.85;"></div>';
      logContainer.appendChild(panel);

      const btn = document.getElementById("lv-sav-apply");
      if (btn) {
        btn.addEventListener("click", function () {
          const mode = document.getElementById("lv-sav-mode").value;
          const amount = document.getElementById("lv-sav-amount").value;
          const note = document.getElementById("lv-sav-note").value;
          const res = applySavingsOperation({ mode: mode, amount: amount, note: note });
          const status = document.getElementById("lv-sav-status");
          if (!res.ok) {
            if (status) status.textContent = res.error;
            return;
          }
          document.getElementById("lv-sav-amount").value = "";
          document.getElementById("lv-sav-note").value = "";
          if (status) {
            status.textContent = res.cashAdjusted
              ? "Updated Savings & synced Checking balance."
              : "Updated Savings balance.";
          }
        });
      }
    } catch (_) {}
  }

  function tick() {
    renderSavingsBox();
    injectLogControls();
  }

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
