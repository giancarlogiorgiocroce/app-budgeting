export const SCHEMA_VERSION = 1 as const;

export type MacroArea = "DONATION" | "ESSENTIALS" | "FUN" | "FUTURE";
export type MonthStatus = "OPEN" | "CLOSED";
export type MovementOrigin = "INITIAL" | "ADJUSTMENT";

export interface ExpectedIncome {
  id: string;
  amount: number;
  description: string;
  expectedOn: string;
}

export interface Expense {
  id: string;
  amount: number;
  description: string;
  occurredOn: string;
}

export type PlannedRule =
  | { kind: "FIXED"; amount: number }
  | { kind: "PERCENTAGE"; basisPoints: number };

export interface BudgetItem {
  id: string;
  macroArea: MacroArea;
  name: string;
  plannedRule: PlannedRule;
  systemKey?: "DONATION";
  expenses: Expense[];
}

export interface BudgetMonth {
  id: string;
  yearMonth: string;
  currencyCode: "EUR";
  status: MonthStatus;
  expectedIncomes: ExpectedIncome[];
  items: BudgetItem[];
}

export interface PatrimonyMovement {
  id: string;
  change: number;
  origin: MovementOrigin;
  reason: string;
  occurredOn: string;
}

export interface PatrimonyItem {
  id: string;
  name: string;
  movements: PatrimonyMovement[];
}

export interface AppState {
  schemaVersion: typeof SCHEMA_VERSION;
  activeMonthId: string | null;
  months: BudgetMonth[];
  patrimony: {
    ownedItems: PatrimonyItem[];
    debts: PatrimonyItem[];
  };
}

export type AppAction =
  | { type: "REPLACE_STATE"; state: AppState }
  | { type: "CREATE_MONTH"; yearMonth: string }
  | { type: "SELECT_MONTH"; monthId: string }
  | {
      type: "ADD_INCOME";
      monthId: string;
      amount: number;
      description: string;
      expectedOn: string;
    }
  | {
      type: "UPDATE_INCOME";
      monthId: string;
      incomeId: string;
      amount: number;
      description: string;
    }
  | { type: "DELETE_INCOME"; monthId: string; incomeId: string }
  | { type: "SET_DONATION"; monthId: string; basisPoints: number }
  | {
      type: "ADD_ITEM";
      monthId: string;
      macroArea: Exclude<MacroArea, "DONATION">;
      name: string;
      amount: number;
    }
  | {
      type: "UPDATE_ITEM";
      monthId: string;
      itemId: string;
      macroArea: Exclude<MacroArea, "DONATION">;
      name: string;
      amount: number;
    }
  | { type: "DELETE_ITEM"; monthId: string; itemId: string }
  | {
      type: "ADD_EXPENSE";
      monthId: string;
      itemId: string;
      amount: number;
      description: string;
      occurredOn: string;
    }
  | {
      type: "UPDATE_EXPENSE";
      monthId: string;
      itemId: string;
      expenseId: string;
      amount: number;
      description: string;
    }
  | {
      type: "DELETE_EXPENSE";
      monthId: string;
      itemId: string;
      expenseId: string;
    }
  | {
      type: "CREATE_PATRIMONY_ITEM";
      side: "OWNED" | "DEBT";
      name: string;
      initialBalance: number;
      occurredOn: string;
    }
  | {
      type: "ADJUST_PATRIMONY_ITEM";
      side: "OWNED" | "DEBT";
      itemId: string;
      change: number;
      reason: string;
      occurredOn: string;
    }
  | { type: "CLEAR_SESSION" };
