import * as XLSX from "xlsx";
import {
  balance,
  formatMoney,
  incomeTotal,
  monthLabel,
  patrimonyTotals,
  plannedAmount,
  plannedTotal,
  remainingAmount,
  spentAmount,
  spentTotal,
  unassignedTotal,
} from "./domain";
import type { AppState } from "./types";

function euro(cents: number) {
  return cents / 100;
}

function dateStamp(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function fitColumns(sheet: XLSX.WorkSheet, rows: Record<string, unknown>[]) {
  if (!rows.length) return;
  sheet["!cols"] = Object.keys(rows[0]).map((key) => ({
    wch: Math.min(
      36,
      Math.max(
        key.length,
        ...rows.map((row) => String(row[key] ?? "").length),
      ) + 2,
    ),
  }));
}

function addSheet(
  workbook: XLSX.WorkBook,
  name: string,
  rows: Record<string, unknown>[],
) {
  const safeRows = rows.length ? rows : [{ Informazione: "Nessun dato" }];
  const sheet = XLSX.utils.json_to_sheet(safeRows);
  fitColumns(sheet, safeRows);
  XLSX.utils.book_append_sheet(workbook, sheet, name);
}

export function buildWorkbook(state: AppState): XLSX.WorkBook {
  const workbook = XLSX.utils.book_new();
  const totals = patrimonyTotals(state);

  const summary = state.months.map((month) => ({
    Mese: monthLabel(month.yearMonth),
    Stato: month.status === "OPEN" ? "Aperto" : "Chiuso",
    Entrate: euro(incomeTotal(month)),
    Pianificato: euro(plannedTotal(month)),
    Speso: euro(spentTotal(month)),
    "Da assegnare": euro(unassignedTotal(month)),
  }));

  if (summary.length) {
    summary.push({
      Mese: "Patrimonio corrente",
      Stato: "",
      Entrate: euro(totals.owned),
      Pianificato: euro(totals.debt),
      Speso: euro(totals.netWorth),
      "Da assegnare": 0,
    });
  }
  addSheet(workbook, "Riepilogo", summary);

  addSheet(
    workbook,
    "Mesi",
    state.months.map((month) => ({
      ID: month.id,
      Mese: month.yearMonth,
      Valuta: month.currencyCode,
      Stato: month.status,
    })),
  );

  addSheet(
    workbook,
    "Entrate",
    state.months.flatMap((month) =>
      month.expectedIncomes.map((income) => ({
        Mese: month.yearMonth,
        ID: income.id,
        Descrizione: income.description,
        Importo: euro(income.amount),
        Data: income.expectedOn,
      })),
    ),
  );

  addSheet(
    workbook,
    "Budget",
    state.months.flatMap((month) =>
      month.items.map((item) => ({
        Mese: month.yearMonth,
        ID: item.id,
        Macroarea: item.macroArea,
        Voce: item.name,
        Regola:
          item.plannedRule.kind === "PERCENTAGE"
            ? `${item.plannedRule.basisPoints / 100}%`
            : "Importo fisso",
        Pianificato: euro(plannedAmount(month, item)),
        Speso: euro(spentAmount(item)),
        Residuo: euro(remainingAmount(month, item)),
      })),
    ),
  );

  addSheet(
    workbook,
    "Spese",
    state.months.flatMap((month) =>
      month.items.flatMap((item) =>
        item.expenses.map((expense) => ({
          Mese: month.yearMonth,
          "ID spesa": expense.id,
          "ID voce": item.id,
          Macroarea: item.macroArea,
          Voce: item.name,
          Descrizione: expense.description,
          Importo: euro(expense.amount),
          Data: expense.occurredOn,
        })),
      ),
    ),
  );

  addSheet(
    workbook,
    "Patrimonio",
    [
      ...state.patrimony.ownedItems.map((item) => ({
        Lato: "Posseduto",
        ID: item.id,
        Nome: item.name,
        Saldo: euro(balance(item)),
      })),
      ...state.patrimony.debts.map((item) => ({
        Lato: "Debito",
        ID: item.id,
        Nome: item.name,
        Saldo: euro(balance(item)),
      })),
    ],
  );

  addSheet(
    workbook,
    "Movimenti",
    [
      ...state.patrimony.ownedItems.flatMap((item) =>
        item.movements.map((movement) => ({
          Lato: "Posseduto",
          Elemento: item.name,
          "ID movimento": movement.id,
          Origine: movement.origin,
          Motivo: movement.reason,
          Variazione: euro(movement.change),
          Data: movement.occurredOn,
        })),
      ),
      ...state.patrimony.debts.flatMap((item) =>
        item.movements.map((movement) => ({
          Lato: "Debito",
          Elemento: item.name,
          "ID movimento": movement.id,
          Origine: movement.origin,
          Motivo: movement.reason,
          Variazione: euro(movement.change),
          Data: movement.occurredOn,
        })),
      ),
    ],
  );

  addSheet(workbook, "_Meta", [
    {
      Prodotto: "Budget Ape",
      "Versione formato": state.schemaVersion,
      "Esportato il": new Date().toISOString(),
      Nota: "Importi espressi in euro. I totali sono ricalcolati dall'app.",
    },
  ]);

  return workbook;
}

export function exportExcel(state: AppState) {
  XLSX.writeFile(
    buildWorkbook(state),
    `Budget-Ape-${dateStamp()}.xlsx`,
    { compression: true },
  );
}

export function exportBackup(state: AppState) {
  downloadBlob(
    new Blob([JSON.stringify(state, null, 2)], {
      type: "application/json;charset=utf-8",
    }),
    `Budget-Ape-backup-${dateStamp()}.budget.json`,
  );
}

export function sessionSummary(state: AppState) {
  const months = state.months.length;
  const expenses = state.months.reduce(
    (total, month) =>
      total +
      month.items.reduce(
        (subtotal, item) => subtotal + item.expenses.length,
        0,
      ),
    0,
  );
  const totals = patrimonyTotals(state);
  return `${months} ${months === 1 ? "mese" : "mesi"}, ${expenses} ${
    expenses === 1 ? "spesa" : "spese"
  }, patrimonio netto ${formatMoney(totals.netWorth)}`;
}
