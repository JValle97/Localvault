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
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  }

  function parseCurrencyText(el) {
    if (!el) return 0;
    const cleaned = String(el.textContent || "").replace(/[^0-9.-]+/g, "");
    const num = Number(cleaned);
    return Number.isFinite(num) ? num : 0;
  }

  function findCashElement() {
    const boxes = document.querySelectorAll("div, section, article");
    for (const el of boxes) {
      if (el.children.length <= 3 && /Cash\s*\/\s*Checking/i.test(el.textContent || "")) {
        const moneyMatch = (el.textContent || "").match(/\$[0-9,]+(?:\.[0-9]{2})?/);
        if (moneyMatch) return { container: el, match: moneyMatch[0] };
      }
    }
    return null;
  }

  function ensureSavingsBox() {
    if (document.getElementById("lv-savings-box")) return;

    // Locate the 3-box summary row inside the first Home card (Cash / Checking, Credit & Debt, Unpaid Bills)
    const labels = Array.from(document.querySelectorAll("*")).filter((el) =>
      el.children.length === 0 && /^(Cash\s*\/\s*Checking|Unpaid Bills)$/i.test((el.textContent || "").trim())
    );
    if (labels.length < 2) return;

    const firstCardBox = labels[0].parentElement;
    const grid = firstCardBox && firstCardBox.parentElement;
    if (!grid) return;

    grid.style.display = "grid";
    grid.style.gridTemplateColumns = "repeat(2, minmax(0, 1fr))";
    grid.style.gap = "10px";

    const box = document.createElement("div");
    box.id = "lv-savings-box";
    box.style.cssText = firstCardBox.getAttribute("style") || "";
    box.className = firstCardBox.className;
    box.innerHTML = `
      <div style="font-size:12px;opacity:.75;">Savings</div>
      <div id="lv-savings-amount" style="font-size:20px;font-weight:700;margin-top:4px;">$0.00</div>
    `;
    grid.appendChild(box);
  }

  function renderSavingsBox() {
    ensureSavingsBox();
    const state = loadSavingsState();
    const amtEl = document.getElementById("lv-savings-amount");
    if (amtEl) amtEl.textContent = formatMoney(state.savingsBalance);
  }

  function applySavingsOperation({ mode, amount, date, note }) {
    const amt = Math.abs(Number(amount) || 0);
    if (!amt) return { ok: false, error: "Enter a valid amount." };

    const state = loadSavingsState();
    const entry = {
      id: "sav_" + Date.now(),
      date: date || new Date().toISOString().slice(0, 10),
      mode,
      amount: amt,
      note: (note || "").trim()
    };

    // Adjust localStorage app state if present so Cash / Checking & Projected Cash stay in sync
    let cashAdjusted = false;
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

    if (!cashAdjusted) {
      if (mode === "add" || mode === "transfer_to_savings") state.savingsBalance += amt;
      if (mode === "subtract" || mode === "transfer_from_savings") state.savingsBalance -= amt;
    }

    state.transfers.unshift(entry);
    saveSavingsState(state);
    renderSavingsBox();
    return { ok: true, state, cashAdjusted };
  }

  function injectLogControls() {
    const dialogs = Array.from(document.querySelectorAll("form, [role='dialog'], .modal, .sheet"));
    const logContainer = dialogs.find((el) => /Log/i.test(el.textContent || "") && el.querySelector("input[type='number'], input[inputmode='decimal']"));
    if (!logContainer || document.getElementById("lv-savings-panel")) return;

    const panel = document.createElement("div");
    panel.id = "lv-savings-panel";
    panel.style.cssText = "margin-top:12px;padding:12px;border:1px solid rgba(255,255,255,.14);border-radius:12px;background:#11161d;";
    panel.innerHTML = `
      <div style="font-size:12px;font-weight:700;margin-bottom:8px;">Savings &amp; Transfer (No Double Count)</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
        <select id="lv-sav-mode" style="padding:8px;border-radius:8px;background:#0b0f14;color:#fff;border:1px solid #2a3340;">
          <option value="transfer_to_savings">Transfer: Checking → Savings</option>
          <option value="transfer_from_savings">Transfer: Savings → Checking</option>
          <option value="add">Savings: Add (+)</option>
          <option value="subtract">Savings: Subtract (-)</option>
        </select>
        <input id="lv-sav-amount" type="number" step="0.01" min="0" placeholder="Amount" style="padding:8px;border-radius:8px;background:#0b0f14;color:#fff;border:1px solid #2a3340;" />
      </div>
      <input id="lv-sav-note" type="text" placeholder="Note (optional)" style="width:100%;margin-top:8px;padding:8px;border-radius:8px;background:#0b0f14;color:#fff;border:1px solid #2a3340;box-sizing:border-box;" />
      <button type="button" id="lv-sav-apply" style="width:100%;margin-top:8px;padding:10px;border-radius:8px;border:0;background:#22c55e;color:#06110a;font-weight:700;cursor:pointer;">Apply Savings Update</button>
      <div id="lv-sav-status" style="font-size:12px;margin-top:6px;opacity:.85;"></div>
    `;
    logContainer.appendChild(panel);

    document.getElementById("lv-sav-apply").addEventListener("click", () => {
      const mode = document.getElementById("lv-sav-mode").value;
      const amount = document.getElementById("lv-sav-amount").value;
      const note = document.getElementById("lv-sav-note").value;
      const res = applySavingsOperation({ mode, amount, note });
      const status = document.getElementById("lv-sav-status");
      if (!res.ok) {
        status.textContent = res.error;
        return;
      }
      document.getElementById("lv-sav-amount").value = "";
      document.getElementById("lv-sav-note").value = "";
      status.textContent = res.cashAdjusted
        ? "Updated Savings & synced Checking balance."
        : "Updated Savings balance.";
    });
  }

  const observer = new MutationObserver(() => {
    renderSavingsBox();
    injectLogControls();
  });

  document.addEventListener("DOMContentLoaded", () => {
    renderSavingsBox();
    injectLogControls();
    observer.observe(document.body, { childList: true, subtree: true });
  });

  window.LocalVaultSavings = { loadSavingsState, applySavingsOperation, renderSavingsBox };
})();
