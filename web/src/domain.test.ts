import { describe, expect, it } from "vitest";
import {
  balance,
  createEmptyState,
  incomeTotal,
  macroPlannedShare,
  macroTotals,
  parseMoney,
  patrimonyTotals,
  plannedAmount,
  remainingAmount,
  spendableTotal,
} from "./domain";
import type { BudgetMonth, PatrimonyItem } from "./types";

function month(): BudgetMonth {
  return {
    id: "month-1",
    yearMonth: "2026-07",
    currencyCode: "EUR",
    status: "OPEN",
    expectedIncomes: [
      {
        id: "income-1",
        amount: 100_050,
        description: "Entrata",
        expectedOn: "2026-07-01",
      },
    ],
    items: [
      {
        id: "gift",
        macroArea: "DONATION",
        name: "Dono",
        plannedRule: { kind: "PERCENTAGE", basisPoints: 100 },
        systemKey: "DONATION",
        expenses: [],
      },
      {
        id: "home",
        macroArea: "ESSENTIALS",
        name: "Casa",
        plannedRule: { kind: "FIXED", amount: 60_000 },
        expenses: [
          {
            id: "expense-1",
            amount: 12_550,
            description: "Spesa",
            occurredOn: "2026-07-04",
          },
        ],
      },
    ],
  };
}

describe("denaro", () => {
  it("converte input italiani in centesimi esatti", () => {
    expect(parseMoney("1.250,05")).toBe(125_005);
    expect(parseMoney("0,10")).toBe(10);
  });

  it("rifiuta più di due decimali", () => {
    expect(() => parseMoney("1,001")).toThrow();
  });
});

describe("regole del mese", () => {
  it("arrotonda il Dono HALF_UP all'unità minore", () => {
    const current = month();
    expect(incomeTotal(current)).toBe(100_050);
    expect(plannedAmount(current, current.items[0])).toBe(1_001);
  });

  it("deriva residui e totali di macroarea", () => {
    const current = month();
    expect(remainingAmount(current, current.items[1])).toBe(47_450);
    expect(macroTotals(current, "ESSENTIALS")).toEqual({
      planned: 60_000,
      spent: 12_550,
      remaining: 47_450,
    });
  });

  it("calcola il preventivato sullo spendibile al netto del Dono", () => {
    const current = month();
    current.expectedIncomes[0].amount = 165_000;
    current.items[0].plannedRule = {
      kind: "PERCENTAGE",
      basisPoints: 200,
    };
    current.items[1].plannedRule = { kind: "FIXED", amount: 120_000 };

    expect(spendableTotal(current)).toBe(161_700);
    expect(macroPlannedShare(current, "ESSENTIALS")).toBeCloseTo(
      74.2115,
      4,
    );
  });
});

describe("patrimonio", () => {
  it("deriva saldi e patrimonio netto dai movimenti", () => {
    const fund: PatrimonyItem = {
      id: "fund",
      name: "Emergenze",
      movements: [
        {
          id: "m1",
          change: 100_000,
          origin: "INITIAL",
          reason: "Inizio",
          occurredOn: "2026-07-01",
        },
        {
          id: "m2",
          change: 20_000,
          origin: "ADJUSTMENT",
          reason: "Aggiunta",
          occurredOn: "2026-07-02",
        },
      ],
    };
    const debt: PatrimonyItem = {
      id: "debt",
      name: "Prestito",
      movements: [
        {
          id: "m3",
          change: 30_000,
          origin: "INITIAL",
          reason: "Inizio",
          occurredOn: "2026-07-01",
        },
      ],
    };
    const state = createEmptyState();
    state.patrimony.ownedItems.push(fund);
    state.patrimony.debts.push(debt);

    expect(balance(fund)).toBe(120_000);
    expect(patrimonyTotals(state)).toEqual({
      owned: 120_000,
      debt: 30_000,
      netWorth: 90_000,
    });
  });
});
