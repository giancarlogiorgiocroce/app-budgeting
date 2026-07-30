import { describe, expect, it } from "vitest";
import { createEmptyState, currentYearMonth } from "./domain";
import { appReducer } from "./store";

describe("store Budget Ape", () => {
  it("crea un solo mese per anno-mese e lo seleziona", () => {
    const first = appReducer(createEmptyState(), {
      type: "CREATE_MONTH",
      yearMonth: "2026-07",
    });
    const second = appReducer(first, {
      type: "CREATE_MONTH",
      yearMonth: "2026-07",
    });

    expect(second.months).toHaveLength(1);
    expect(second.activeMonthId).toBe(second.months[0].id);
  });

  it("conserva uno sforamento senza bloccare la spesa", () => {
    let state = appReducer(createEmptyState(), {
      type: "CREATE_MONTH",
      yearMonth: currentYearMonth(new Date("2026-07-03T12:00:00")),
    });
    const monthId = state.activeMonthId!;
    state = appReducer(state, {
      type: "ADD_ITEM",
      monthId,
      macroArea: "FUN",
      name: "Cinema",
      amount: 1_000,
    });
    const itemId = state.months[0].items[0].id;
    state = appReducer(state, {
      type: "ADD_EXPENSE",
      monthId,
      itemId,
      amount: 1_500,
      description: "Serata",
      occurredOn: "2026-07-03",
    });

    expect(state.months[0].items[0].expenses[0].amount).toBe(1_500);
  });

  it("impedisce a una rettifica patrimoniale di creare saldi negativi", () => {
    let state = appReducer(createEmptyState(), {
      type: "CREATE_PATRIMONY_ITEM",
      side: "OWNED",
      name: "Emergenze",
      initialBalance: 5_000,
      occurredOn: "2026-07-03",
    });

    expect(() =>
      appReducer(state, {
        type: "ADJUST_PATRIMONY_ITEM",
        side: "OWNED",
        itemId: state.patrimony.ownedItems[0].id,
        change: -5_001,
        reason: "Rettifica",
        occurredOn: "2026-07-04",
      }),
    ).toThrow("Il saldo non può diventare negativo.");
  });
});
