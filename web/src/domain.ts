import type {
  AppState,
  BudgetItem,
  BudgetMonth,
  MacroArea,
  PatrimonyItem,
} from "./types";
import { SCHEMA_VERSION } from "./types";

export const MAX_MONEY_CENTS = 9_000_000_000_000;

export const MACRO_META: Record<
  MacroArea,
  { label: string; shortLabel: string; color: string }
> = {
  DONATION: { label: "Dono", shortLabel: "Dono", color: "purple" },
  ESSENTIALS: {
    label: "Essenziali",
    shortLabel: "Essenziali",
    color: "red",
  },
  FUN: { label: "Fun", shortLabel: "Fun", color: "ochre" },
  FUTURE: { label: "Futuro", shortLabel: "Futuro", color: "green" },
};

export function createEmptyState(): AppState {
  return {
    schemaVersion: SCHEMA_VERSION,
    activeMonthId: null,
    months: [],
    patrimony: {
      ownedItems: [],
      debts: [],
    },
  };
}

export function createId(prefix: string): string {
  const value =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return `${prefix}-${value}`;
}

export function parseMoney(input: string): number {
  const compact = input.trim().replace(/\s/g, "").replace(/[€]/g, "");
  const normalized = compact.includes(",")
    ? compact.replace(/\./g, "").replace(",", ".")
    : compact;

  if (!/^\d+(?:\.\d{0,2})?$/.test(normalized)) {
    throw new Error("Inserisci un importo valido con massimo due decimali.");
  }

  const [whole, fraction = ""] = normalized.split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));

  if (
    !Number.isSafeInteger(cents) ||
    cents < 0 ||
    cents > MAX_MONEY_CENTS
  ) {
    throw new Error("L'importo non rientra nei limiti consentiti.");
  }

  return cents;
}

export function moneyInput(cents: number): string {
  return (cents / 100).toFixed(2);
}

export function formatMoney(
  cents: number,
  options: { sign?: boolean; compact?: boolean } = {},
): string {
  const formatter = new Intl.NumberFormat("it-IT", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: options.compact ? 0 : 2,
    maximumFractionDigits: options.compact ? 0 : 2,
    signDisplay: options.sign ? "exceptZero" : "auto",
  });
  return formatter.format(cents / 100);
}

export function plannedAmount(
  month: BudgetMonth,
  item: BudgetItem,
): number {
  if (item.plannedRule.kind === "FIXED") {
    return item.plannedRule.amount;
  }

  const total = incomeTotal(month);
  const numerator =
    BigInt(total) * BigInt(item.plannedRule.basisPoints) + 5_000n;
  return Number(numerator / 10_000n);
}

export function spentAmount(item: BudgetItem): number {
  return item.expenses.reduce((sum, expense) => sum + expense.amount, 0);
}

export function remainingAmount(
  month: BudgetMonth,
  item: BudgetItem,
): number {
  return plannedAmount(month, item) - spentAmount(item);
}

export function incomeTotal(month: BudgetMonth): number {
  return month.expectedIncomes.reduce(
    (sum, income) => sum + income.amount,
    0,
  );
}

export function plannedTotal(month: BudgetMonth): number {
  return month.items.reduce(
    (sum, item) => sum + plannedAmount(month, item),
    0,
  );
}

export function spentTotal(month: BudgetMonth): number {
  return month.items.reduce((sum, item) => sum + spentAmount(item), 0);
}

export function unassignedTotal(month: BudgetMonth): number {
  return incomeTotal(month) - plannedTotal(month);
}

export function spendableTotal(month: BudgetMonth): number {
  const donation = month.items.find((item) => item.systemKey === "DONATION");
  return incomeTotal(month) - (donation ? plannedAmount(month, donation) : 0);
}

export function macroTotals(month: BudgetMonth, macroArea: MacroArea) {
  const items = month.items.filter((item) => item.macroArea === macroArea);
  const planned = items.reduce(
    (sum, item) => sum + plannedAmount(month, item),
    0,
  );
  const spent = items.reduce((sum, item) => sum + spentAmount(item), 0);
  return { planned, spent, remaining: planned - spent };
}

export function macroPlannedShare(
  month: BudgetMonth,
  macroArea: Exclude<MacroArea, "DONATION">,
): number | null {
  const spendable = spendableTotal(month);
  if (spendable <= 0) return null;
  return (macroTotals(month, macroArea).planned / spendable) * 100;
}

export function balance(item: PatrimonyItem): number {
  return item.movements.reduce((sum, movement) => sum + movement.change, 0);
}

export function patrimonyTotals(state: AppState) {
  const owned = state.patrimony.ownedItems.reduce(
    (sum, item) => sum + balance(item),
    0,
  );
  const debt = state.patrimony.debts.reduce(
    (sum, item) => sum + balance(item),
    0,
  );
  return { owned, debt, netWorth: owned - debt };
}

export function currentYearMonth(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export function todayIso(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function monthLabel(yearMonth: string): string {
  const [year, month] = yearMonth.split("-").map(Number);
  return new Intl.DateTimeFormat("it-IT", {
    month: "long",
    year: "numeric",
  }).format(new Date(year, month - 1, 1));
}

export function isAppState(value: unknown): value is AppState {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<AppState>;
  return (
    candidate.schemaVersion === SCHEMA_VERSION &&
    Array.isArray(candidate.months) &&
    typeof candidate.patrimony === "object" &&
    candidate.patrimony !== null &&
    Array.isArray(candidate.patrimony.ownedItems) &&
    Array.isArray(candidate.patrimony.debts)
  );
}
