import {
  createContext,
  type Dispatch,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useReducer,
} from "react";
import {
  balance,
  createEmptyState,
  createId,
  isAppState,
} from "./domain";
import type {
  AppAction,
  AppState,
  BudgetItem,
  BudgetMonth,
  PatrimonyItem,
} from "./types";

export const SESSION_KEY = "budget-ape:session:v1";

function requireMonth(state: AppState, monthId: string): BudgetMonth {
  const month = state.months.find((candidate) => candidate.id === monthId);
  if (!month) throw new Error("Mese non trovato.");
  if (month.status === "CLOSED") throw new Error("Il mese è chiuso.");
  return month;
}

function requireItem(month: BudgetMonth, itemId: string): BudgetItem {
  const item = month.items.find((candidate) => candidate.id === itemId);
  if (!item) throw new Error("Voce di budget non trovata.");
  return item;
}

function patrimonyCollection(state: AppState, side: "OWNED" | "DEBT") {
  return side === "OWNED"
    ? state.patrimony.ownedItems
    : state.patrimony.debts;
}

function requirePatrimonyItem(
  state: AppState,
  side: "OWNED" | "DEBT",
  itemId: string,
): PatrimonyItem {
  const item = patrimonyCollection(state, side).find(
    (candidate) => candidate.id === itemId,
  );
  if (!item) throw new Error("Elemento patrimoniale non trovato.");
  return item;
}

function positive(value: number) {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new Error("L'importo deve essere maggiore di zero.");
  }
}

function nonNegative(value: number) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error("L'importo non può essere negativo.");
  }
}

function named(value: string) {
  const result = value.trim();
  if (!result) throw new Error("Inserisci un nome.");
  return result;
}

export function appReducer(state: AppState, action: AppAction): AppState {
  if (action.type === "REPLACE_STATE") return structuredClone(action.state);
  if (action.type === "CLEAR_SESSION") return createEmptyState();

  const next = structuredClone(state);

  switch (action.type) {
    case "CREATE_MONTH": {
      const existing = next.months.find(
        (month) => month.yearMonth === action.yearMonth,
      );
      if (existing) {
        next.activeMonthId = existing.id;
        return next;
      }
      const month: BudgetMonth = {
        id: createId("month"),
        yearMonth: action.yearMonth,
        currencyCode: "EUR",
        status: "OPEN",
        expectedIncomes: [],
        items: [],
      };
      next.months.unshift(month);
      next.months.sort((a, b) => b.yearMonth.localeCompare(a.yearMonth));
      next.activeMonthId = month.id;
      return next;
    }
    case "SELECT_MONTH": {
      if (!next.months.some((month) => month.id === action.monthId)) {
        throw new Error("Mese non trovato.");
      }
      next.activeMonthId = action.monthId;
      return next;
    }
    case "ADD_INCOME": {
      positive(action.amount);
      requireMonth(next, action.monthId).expectedIncomes.push({
        id: createId("income"),
        amount: action.amount,
        description: action.description.trim(),
        expectedOn: action.expectedOn,
      });
      return next;
    }
    case "UPDATE_INCOME": {
      positive(action.amount);
      const income = requireMonth(next, action.monthId).expectedIncomes.find(
        (candidate) => candidate.id === action.incomeId,
      );
      if (!income) throw new Error("Entrata non trovata.");
      income.amount = action.amount;
      income.description = action.description.trim();
      return next;
    }
    case "DELETE_INCOME": {
      const month = requireMonth(next, action.monthId);
      month.expectedIncomes = month.expectedIncomes.filter(
        (income) => income.id !== action.incomeId,
      );
      return next;
    }
    case "SET_DONATION": {
      if (
        !Number.isInteger(action.basisPoints) ||
        action.basisPoints < 0 ||
        action.basisPoints > 1_000
      ) {
        throw new Error("Il Dono deve essere compreso fra 0% e 10%.");
      }
      const month = requireMonth(next, action.monthId);
      const item = month.items.find(
        (candidate) => candidate.systemKey === "DONATION",
      );
      if (item) {
        item.plannedRule = {
          kind: "PERCENTAGE",
          basisPoints: action.basisPoints,
        };
      } else {
        month.items.unshift({
          id: createId("item"),
          macroArea: "DONATION",
          name: "Dono",
          plannedRule: {
            kind: "PERCENTAGE",
            basisPoints: action.basisPoints,
          },
          systemKey: "DONATION",
          expenses: [],
        });
      }
      return next;
    }
    case "ADD_ITEM": {
      nonNegative(action.amount);
      requireMonth(next, action.monthId).items.push({
        id: createId("item"),
        macroArea: action.macroArea,
        name: named(action.name),
        plannedRule: { kind: "FIXED", amount: action.amount },
        expenses: [],
      });
      return next;
    }
    case "UPDATE_ITEM": {
      nonNegative(action.amount);
      const item = requireItem(
        requireMonth(next, action.monthId),
        action.itemId,
      );
      if (item.systemKey === "DONATION") {
        throw new Error("Il Dono si modifica dal selettore percentuale.");
      }
      item.name = named(action.name);
      item.macroArea = action.macroArea;
      item.plannedRule = { kind: "FIXED", amount: action.amount };
      return next;
    }
    case "DELETE_ITEM": {
      const month = requireMonth(next, action.monthId);
      const item = requireItem(month, action.itemId);
      if (item.systemKey === "DONATION") {
        throw new Error("Scegli 0% per non destinare denaro al Dono.");
      }
      month.items = month.items.filter(
        (candidate) => candidate.id !== action.itemId,
      );
      return next;
    }
    case "ADD_EXPENSE": {
      positive(action.amount);
      requireItem(
        requireMonth(next, action.monthId),
        action.itemId,
      ).expenses.unshift({
        id: createId("expense"),
        amount: action.amount,
        description: action.description.trim(),
        occurredOn: action.occurredOn,
      });
      return next;
    }
    case "UPDATE_EXPENSE": {
      positive(action.amount);
      const expense = requireItem(
        requireMonth(next, action.monthId),
        action.itemId,
      ).expenses.find((candidate) => candidate.id === action.expenseId);
      if (!expense) throw new Error("Spesa non trovata.");
      expense.amount = action.amount;
      expense.description = action.description.trim();
      return next;
    }
    case "DELETE_EXPENSE": {
      const item = requireItem(
        requireMonth(next, action.monthId),
        action.itemId,
      );
      item.expenses = item.expenses.filter(
        (expense) => expense.id !== action.expenseId,
      );
      return next;
    }
    case "CREATE_PATRIMONY_ITEM": {
      nonNegative(action.initialBalance);
      patrimonyCollection(next, action.side).push({
        id: createId(action.side === "OWNED" ? "owned" : "debt"),
        name: named(action.name),
        movements: [
          {
            id: createId("movement"),
            change: action.initialBalance,
            origin: "INITIAL",
            reason: "Situazione iniziale",
            occurredOn: action.occurredOn,
          },
        ],
      });
      return next;
    }
    case "ADJUST_PATRIMONY_ITEM": {
      if (!Number.isSafeInteger(action.change) || action.change === 0) {
        throw new Error("La rettifica non può essere zero.");
      }
      const item = requirePatrimonyItem(
        next,
        action.side,
        action.itemId,
      );
      if (balance(item) + action.change < 0) {
        throw new Error("Il saldo non può diventare negativo.");
      }
      item.movements.unshift({
        id: createId("movement"),
        change: action.change,
        origin: "ADJUSTMENT",
        reason: named(action.reason),
        occurredOn: action.occurredOn,
      });
      return next;
    }
  }
}

export function loadSession(storage: Storage = sessionStorage): AppState {
  try {
    const raw = storage.getItem(SESSION_KEY);
    if (!raw) return createEmptyState();
    const parsed: unknown = JSON.parse(raw);
    return isAppState(parsed) ? parsed : createEmptyState();
  } catch {
    return createEmptyState();
  }
}

interface StoreValue {
  state: AppState;
  dispatch: Dispatch<AppAction>;
  activeMonth: BudgetMonth | null;
}

const StoreContext = createContext<StoreValue | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(appReducer, undefined, () =>
    loadSession(),
  );

  useEffect(() => {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(state));
  }, [state]);

  const value = useMemo<StoreValue>(
    () => ({
      state,
      dispatch,
      activeMonth:
        state.months.find((month) => month.id === state.activeMonthId) ??
        state.months[0] ??
        null,
    }),
    [state],
  );

  return (
    <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
  );
}

export function useBudgetStore() {
  const value = useContext(StoreContext);
  if (!value) {
    throw new Error("useBudgetStore deve essere usato dentro StoreProvider.");
  }
  return value;
}
