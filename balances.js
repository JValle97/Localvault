// Balance = opening amount + all entries, so spending on two devices adds up.
(function () {
  const cents = n => Math.round(Number(n || 0) * 100);

  // Same rules as applyTransactionToCard, plus debt paid down by a debt bill.
  function entryTotal(card, txs) {
    return (txs || []).reduce((sum, t) => {
      if (t.cardId === card.id) {
        const sign = (t.type === 'deposit' ? 1 : -1) * (card.type === 'debit' ? 1 : -1);
        sum += sign * cents(t.amount);
      }
      if (t.debtCardId === card.id) sum -= cents(t.debtApplied);
      return sum;
    }, 0);
  }

  const openingOf = (card, txs) => (cents(card.balance) - entryTotal(card, txs)) / 100;

  const innerSave = saveState;
  saveState = function () {
    let stored = {};
    try { stored = JSON.parse(localStorage.getItem(STORE_KEY) || '{}'); } catch (_) {}
    const before = new Map((stored.cards || []).map(c => [c.id, c]));
    (state.cards || []).forEach(card => {
      const prev = before.get(card.id);
      const opening = openingOf(card, state.transactions);
      let at = (prev && prev.openingAt) || card.openingAt || 0;
      // A hand edit or interest changes the opening amount. Automatic changes rank below your edits.
      if (prev && prev.opening !== undefined && prev.opening !== opening) {
        at = __lvSuppressAutoSync ? at + 1 : Date.now();
      }
      card.opening = opening;
      card.openingAt = at;
    });
    return innerSave.apply(this, arguments);
  };

  const innerMerge = window.LocalVaultMergeStates;
  window.LocalVaultMergeStates = function (local, remote) {
    if (!remote || typeof remote !== "object") return local;
    // Data saved before this update has no opening amount yet, so work it out first.
    [local, remote].forEach(s => ((s && s.cards) || []).forEach(c => {
      if (c.opening === undefined) { c.opening = openingOf(c, s.transactions); c.openingAt = 0; }
    }));
    const pick = new Map();
    [remote, local].forEach(s => ((s && s.cards) || []).forEach(c => {
      const best = pick.get(c.id);
      if (!best || c.openingAt >= best.openingAt) pick.set(c.id, { opening: c.opening, openingAt: c.openingAt });
    }));
    const merged = innerMerge.apply(this, arguments);
    (merged.cards || []).forEach(card => {
      Object.assign(card, pick.get(card.id));
      card.balance = (cents(card.opening) + entryTotal(card, merged.transactions)) / 100;
    });
    return merged;
  };

  // No save here: the app has not loaded its stored data yet, so saving would erase it.
})();
