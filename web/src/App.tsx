import {
  type CSSProperties,
  type FormEvent,
  type ReactNode,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  balance,
  currentYearMonth,
  formatMoney,
  incomeTotal,
  isAppState,
  MACRO_META,
  macroPlannedShare,
  macroTotals,
  moneyInput,
  monthLabel,
  parseMoney,
  patrimonyTotals,
  plannedAmount,
  plannedTotal,
  remainingAmount,
  spentAmount,
  spentTotal,
  todayIso,
  unassignedTotal,
} from "./domain";
import { useBudgetStore } from "./store";
import type {
  AppAction,
  AppState,
  BudgetItem,
  ExpectedIncome,
  Expense,
  MacroArea,
  PatrimonyItem,
} from "./types";

type View = "MONTH" | "PATRIMONY" | "DATA";
type ModalState =
  | { kind: "NEW_MONTH" }
  | { kind: "INCOME"; income?: ExpectedIncome }
  | { kind: "ITEM"; item?: BudgetItem; macroArea?: Exclude<MacroArea, "DONATION"> }
  | { kind: "EXPENSE"; item: BudgetItem; expense?: Expense }
  | { kind: "PATRIMONY_CREATE"; side: "OWNED" | "DEBT" }
  | { kind: "PATRIMONY_ADJUST"; side: "OWNED" | "DEBT"; item: PatrimonyItem };

const AREAS: MacroArea[] = ["DONATION", "ESSENTIALS", "FUN", "FUTURE"];
const EDITABLE_AREAS: Exclude<MacroArea, "DONATION">[] = [
  "ESSENTIALS",
  "FUN",
  "FUTURE",
];

function formatPercentage(value: number | null): string {
  if (value === null) return "—";
  return `${new Intl.NumberFormat("it-IT", {
    maximumFractionDigits: 1,
  }).format(value)}%`;
}

function sessionSummary(state: AppState) {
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

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`brand ${compact ? "brand--compact" : ""}`}>
      <span className="brand__mark" aria-hidden="true">
        BA
      </span>
      <span>
        <strong>Budget Ape</strong>
        {!compact && <small>Metti ogni euro al suo posto</small>}
      </span>
    </div>
  );
}

function EmptyState({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <span className="empty-state__seed" aria-hidden="true">
        ·
      </span>
      <strong>{title}</strong>
      <p>{children}</p>
      {action}
    </div>
  );
}

function Modal({
  title,
  eyebrow,
  onClose,
  children,
}: {
  title: string;
  eyebrow: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  return (
    <div
      className="modal-layer"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
      >
        <div className="modal__handle" aria-hidden="true" />
        <div className="modal__heading">
          <div>
            <span className="eyebrow">{eyebrow}</span>
            <h2 id="modal-title">{title}</h2>
          </div>
          <button
            type="button"
            className="icon-button"
            onClick={onClose}
            aria-label="Chiudi"
          >
            ×
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}

function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <label className="field">
      <span>
        {label}
        {hint && <small>{hint}</small>}
      </span>
      {children}
    </label>
  );
}

function MoneyField({
  name = "amount",
  defaultValue,
  autoFocus = false,
  allowZero = false,
}: {
  name?: string;
  defaultValue?: number;
  autoFocus?: boolean;
  allowZero?: boolean;
}) {
  return (
    <div className="money-field">
      <span aria-hidden="true">€</span>
      <input
        name={name}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        placeholder="0,00"
        defaultValue={
          defaultValue === undefined ? "" : moneyInput(defaultValue)
        }
        autoFocus={autoFocus}
        required
        pattern={allowZero ? "\\d+(?:[.,]\\d{1,2})?" : ".*\\d.*"}
      />
    </div>
  );
}

function SubmitActions({
  submitLabel,
  onCancel,
  danger,
}: {
  submitLabel: string;
  onCancel: () => void;
  danger?: ReactNode;
}) {
  return (
    <div className="form-actions">
      <button className="button button--primary" type="submit">
        {submitLabel}
      </button>
      <button className="button button--ghost" type="button" onClick={onCancel}>
        Annulla
      </button>
      {danger}
    </div>
  );
}

function useNotice() {
  const [notice, setNotice] = useState("");
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 3600);
    return () => window.clearTimeout(timer);
  }, [notice]);
  return { notice, setNotice };
}

function readText(form: HTMLFormElement, name: string) {
  return String(new FormData(form).get(name) ?? "").trim();
}

function readMoney(form: HTMLFormElement, name = "amount") {
  return parseMoney(readText(form, name));
}

function Welcome({
  onStart,
  onImport,
}: {
  onStart: () => void;
  onImport: (file: File) => void;
}) {
  return (
    <main className="welcome">
      <section className="welcome__copy">
        <Brand />
        <span className="welcome__kicker">Budget locale · Nessun account</span>
        <h1>Il tuo denaro ha bisogno di un piano, non di un giudizio.</h1>
        <p>
          Costruisci il mese con parole tue, registra ciò che accade davvero e
          guarda il patrimonio muoversi. Tutto resta in questa sessione.
        </p>
        <div className="welcome__actions">
          <button className="button button--gold" type="button" onClick={onStart}>
            Crea il primo mese
          </button>
          <label className="button button--forest-outline">
            Riprendi da un backup
            <input
              className="visually-hidden"
              type="file"
              accept=".json,.budget.json,application/json"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) onImport(file);
                event.currentTarget.value = "";
              }}
            />
          </label>
        </div>
        <div className="privacy-line">
          <span aria-hidden="true">●</span>
          <p>
            Un refresh non cancella il lavoro. Chiudendo la scheda, i dati della
            sessione vengono rimossi.
          </p>
        </div>
      </section>
      <section className="welcome__visual" aria-label="Budget Ape">
        <div
          className="ape-portrait"
          style={{
            backgroundImage: `url("${import.meta.env.BASE_URL}ape-model-sheet.png")`,
          }}
        />
        <div className="speech-card">
          <span>PRIMA MISSIONE</span>
          <strong>Dai un lavoro a ogni euro.</strong>
          <p>Io ti accompagno. Le decisioni restano tue.</p>
        </div>
        <div className="leaf leaf--one" aria-hidden="true" />
        <div className="leaf leaf--two" aria-hidden="true" />
      </section>
    </main>
  );
}

function Header({
  view,
  onView,
  onNewMonth,
}: {
  view: View;
  onView: (view: View) => void;
  onNewMonth: () => void;
}) {
  const { state, activeMonth, dispatch } = useBudgetStore();
  const titles: Record<View, { eyebrow: string; title: string }> = {
    MONTH: { eyebrow: "PIANO + SPESE", title: "Tutto il mese, in una pagina" },
    PATRIMONY: { eyebrow: "PATRIMONIO", title: "Ciò che possiedi, meno ciò che devi" },
    DATA: { eyebrow: "I TUOI DATI", title: "Esporta prima di chiudere" },
  };

  return (
    <header className="app-header">
      <div>
        <span className="eyebrow">{titles[view].eyebrow}</span>
        <h1>{titles[view].title}</h1>
      </div>
      <div className="app-header__actions">
        {activeMonth && view !== "PATRIMONY" && view !== "DATA" && (
          <label className="month-switcher">
            <span className="visually-hidden">Mese attivo</span>
            <select
              value={activeMonth.id}
              onChange={(event) =>
                dispatch({
                  type: "SELECT_MONTH",
                  monthId: event.target.value,
                })
              }
            >
              {state.months.map((month) => (
                <option key={month.id} value={month.id}>
                  {monthLabel(month.yearMonth)}
                </option>
              ))}
            </select>
          </label>
        )}
        <button
          className="button button--small button--soft"
          type="button"
          onClick={onNewMonth}
        >
          + Nuovo mese
        </button>
        <button
          className="button button--small button--ink"
          type="button"
          onClick={() => onView("DATA")}
        >
          Esporta
        </button>
      </div>
    </header>
  );
}

function Navigation({
  view,
  onChange,
}: {
  view: View;
  onChange: (view: View) => void;
}) {
  const items: { view: View; label: string; mark: string }[] = [
    { view: "MONTH", label: "Mese", mark: "01" },
    { view: "PATRIMONY", label: "Patrimonio", mark: "02" },
    { view: "DATA", label: "Dati", mark: "03" },
  ];
  return (
    <nav className="navigation" aria-label="Navigazione principale">
      <div className="navigation__brand">
        <Brand />
      </div>
      <div className="navigation__items">
        {items.map((item) => (
          <button
            key={item.view}
            type="button"
            className={view === item.view ? "is-active" : ""}
            onClick={() => onChange(item.view)}
          >
            <span>{item.mark}</span>
            {item.label}
          </button>
        ))}
      </div>
      <div className="navigation__session">
        <span className="session-dot" aria-hidden="true" />
        <div>
          <strong>Solo questa sessione</strong>
          <small>Nessun dato inviato</small>
        </div>
      </div>
    </nav>
  );
}

function MonthScreen({ onModal }: { onModal: (modal: ModalState) => void }) {
  const { activeMonth, dispatch } = useBudgetStore();
  const [collapsedAreas, setCollapsedAreas] = useState<Set<MacroArea>>(
    () => new Set(),
  );

  useEffect(() => {
    setCollapsedAreas(new Set());
  }, [activeMonth?.id]);

  if (!activeMonth) return null;

  const toggleArea = (area: MacroArea) => {
    setCollapsedAreas((current) => {
      const next = new Set(current);
      if (next.has(area)) next.delete(area);
      else next.add(area);
      return next;
    });
  };

  const showOnlyArea = (area: MacroArea) => {
    setCollapsedAreas(new Set(AREAS.filter((candidate) => candidate !== area)));
  };

  const income = incomeTotal(activeMonth);
  const planned = plannedTotal(activeMonth);
  const spent = spentTotal(activeMonth);
  const unassigned = unassignedTotal(activeMonth);
  const donation = activeMonth.items.find(
    (item) => item.systemKey === "DONATION",
  );
  const basisPoints =
    donation?.plannedRule.kind === "PERCENTAGE"
      ? donation.plannedRule.basisPoints
      : 0;
  const recent = activeMonth.items
    .flatMap((item) =>
      item.expenses.map((expense) => ({ item, expense })),
    )
    .sort((a, b) => b.expense.occurredOn.localeCompare(a.expense.occurredOn))
    .slice(0, 5);

  return (
    <div className="screen-flow month-dashboard">
      <section className={`month-command ${unassigned < 0 ? "is-warning" : ""}`}>
        <div className="month-command__balance">
          <span>{monthLabel(activeMonth.yearMonth).toUpperCase()}</span>
          <strong>{formatMoney(unassigned)}</strong>
          <p>
            {unassigned >= 0
              ? "ancora da assegnare"
              : "oltre le entrate previste"}
          </p>
        </div>
        <div className="month-command__metrics" aria-label="Riepilogo del mese">
          <article>
            <span>Entrate</span>
            <strong>{formatMoney(income, { compact: true })}</strong>
          </article>
          <article>
            <span>Pianificato</span>
            <strong>{formatMoney(planned, { compact: true })}</strong>
          </article>
          <article>
            <span>Speso</span>
            <strong>{formatMoney(spent, { compact: true })}</strong>
          </article>
        </div>
      </section>

      <div className="month-workspace">
        <main className="budget-editor">
          <div className="section-heading month-section-heading">
            <div>
              <span className="eyebrow">PIANO OPERATIVO</span>
              <h2>Decidi, modifica e registra.</h2>
            </div>
            <p>Ogni scelta del mese è qui.</p>
          </div>

          {AREAS.map((area, index) => {
            const items = activeMonth.items.filter(
              (item) => item.macroArea === area,
            );
            const totals = macroTotals(activeMonth, area);
            const meta = MACRO_META[area];
            const isCollapsed = collapsedAreas.has(area);
            const plannedShare =
              area === "DONATION"
                ? null
                : macroPlannedShare(activeMonth, area);
            return (
              <section
                className={`budget-group unified-budget-group budget-group--${meta.color} ${
                  isCollapsed ? "is-collapsed" : ""
                }`}
                key={area}
              >
                <header>
                  <button
                    className="budget-group__toggle"
                    type="button"
                    onClick={() => toggleArea(area)}
                    aria-expanded={!isCollapsed}
                    aria-label={`${isCollapsed ? "Apri" : "Chiudi"} ${meta.label}`}
                  >
                    <span className="category-chevron" aria-hidden="true">
                      {isCollapsed ? "›" : "⌄"}
                    </span>
                    <span className="area-index">0{index + 1}</span>
                    <span className="area-dot" aria-hidden="true" />
                    <span className="budget-group__title">
                      <span>
                        <span className="category-title">{meta.label}</span>
                        <small>
                          {items.length} {items.length === 1 ? "voce" : "voci"}
                        </small>
                      </span>
                    </span>
                  </button>
                  <div className="budget-group__tools">
                    <p>
                      <strong>{formatMoney(totals.remaining)}</strong>
                      <small>
                        {formatMoney(totals.spent)} spesi su{" "}
                        {formatMoney(totals.planned)}
                      </small>
                      {area !== "DONATION" && (
                        <span className="budget-share">
                          {formatPercentage(plannedShare)} dello spendibile
                        </span>
                      )}
                    </p>
                    <button
                      className="category-only-action"
                      type="button"
                      onClick={() => showOnlyArea(area)}
                      aria-label={`Mostra solo ${meta.label}`}
                    >
                      Solo
                    </button>
                    {area !== "DONATION" && (
                      <button
                        className="round-add round-add--compact"
                        type="button"
                        onClick={() =>
                          onModal({ kind: "ITEM", macroArea: area })
                        }
                        aria-label={`Aggiungi una voce in ${meta.label}`}
                      >
                        +
                      </button>
                    )}
                  </div>
                </header>

                {!isCollapsed &&
                  (items.length ? (
                    <div className="budget-group__items">
                      {items.map((item) => {
                        const itemPlanned = plannedAmount(activeMonth, item);
                        const itemSpent = spentAmount(item);
                        const remaining = remainingAmount(activeMonth, item);
                        const percentage =
                          itemPlanned === 0
                            ? 0
                            : Math.max(
                                0,
                                Math.min(100, (remaining / itemPlanned) * 100),
                              );
                        const style = {
                          "--progress": `${percentage}%`,
                        } as CSSProperties;
                        return (
                          <article
                            className={`budget-row unified-budget-row ${
                              remaining < 0 ? "is-overspent" : ""
                            }`}
                            key={item.id}
                            style={style}
                          >
                            <div className="unified-budget-row__main">
                              <div className="unified-budget-row__copy">
                                <strong>{item.name}</strong>
                                <small>
                                  {formatMoney(itemPlanned)} pianificati ·{" "}
                                  {formatMoney(itemSpent)} spesi
                                </small>
                              </div>
                              <div className="unified-budget-row__remaining">
                                <span>
                                  {remaining >= 0 ? "Restano" : "Oltre"}
                                </span>
                                <strong>
                                  {formatMoney(Math.abs(remaining))}
                                </strong>
                              </div>
                              <div className="unified-budget-row__actions">
                                {area !== "DONATION" && (
                                  <button
                                    className="row-action row-action--edit"
                                    type="button"
                                    onClick={() =>
                                      onModal({ kind: "ITEM", item })
                                    }
                                  >
                                    Modifica
                                  </button>
                                )}
                                <button
                                  className="row-action row-action--expense"
                                  type="button"
                                  onClick={() =>
                                    onModal({ kind: "EXPENSE", item })
                                  }
                                >
                                  + Spesa
                                </button>
                              </div>
                            </div>
                            <div className="remaining-track" aria-hidden="true">
                              <span />
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  ) : area === "DONATION" ? (
                    <p className="budget-group__empty">
                      Scegli una percentuale dal pannello Dono per attivare
                      questa area.
                    </p>
                  ) : (
                    <button
                      className="budget-group__empty budget-group__empty--action"
                      type="button"
                      onClick={() =>
                        onModal({ kind: "ITEM", macroArea: area })
                      }
                    >
                      + Aggiungi la prima voce in {meta.label}
                    </button>
                  ))}
              </section>
            );
          })}
        </main>

        <aside className="month-control-rail">
          <section className="control-card income-card">
            <div className="control-card__header">
              <div>
                <span className="eyebrow">ENTRATE</span>
                <h2>{formatMoney(income)}</h2>
              </div>
              <button
                className="round-add round-add--compact"
                type="button"
                onClick={() => onModal({ kind: "INCOME" })}
                aria-label="Aggiungi entrata"
              >
                +
              </button>
            </div>
            {activeMonth.expectedIncomes.length ? (
              <div className="control-list">
                {activeMonth.expectedIncomes.map((entry) => (
                  <button
                    type="button"
                    key={entry.id}
                    onClick={() => onModal({ kind: "INCOME", income: entry })}
                  >
                    <span>
                      <strong>{entry.description || "Entrata prevista"}</strong>
                      <small>{entry.expectedOn}</small>
                    </span>
                    <b>{formatMoney(entry.amount)}</b>
                  </button>
                ))}
              </div>
            ) : (
              <button
                className="control-card__empty"
                type="button"
                onClick={() => onModal({ kind: "INCOME" })}
              >
                + Inserisci la prima entrata
              </button>
            )}
          </section>

          <section className="control-card donation-control-card">
            <div className="control-card__header">
              <div>
                <span className="eyebrow">DONO</span>
                <h2>{basisPoints / 100}%</h2>
              </div>
              <strong>
                {formatMoney(
                  donation ? plannedAmount(activeMonth, donation) : 0,
                )}
              </strong>
            </div>
            <input
              aria-label="Percentuale destinata al Dono"
              className="donation-range"
              type="range"
              min="0"
              max="1000"
              step="100"
              value={basisPoints}
              onChange={(event) =>
                dispatch({
                  type: "SET_DONATION",
                  monthId: activeMonth.id,
                  basisPoints: Number(event.target.value),
                })
              }
            />
            <div className="range-scale">
              <span>0%</span>
              <span>5%</span>
              <span>10%</span>
            </div>
            <p>Facoltativo, valido solo per questo mese.</p>
          </section>

          <section className="control-card recent-control-card">
            <div className="control-card__header">
              <div>
                <span className="eyebrow">ULTIME SPESE</span>
                <h2>Attività recente</h2>
              </div>
            </div>
            {recent.length ? (
              <div className="recent-list control-list">
                {recent.map(({ item, expense }) => (
                  <button
                    type="button"
                    key={expense.id}
                    onClick={() =>
                      onModal({ kind: "EXPENSE", item, expense })
                    }
                  >
                    <span>
                      <strong>{expense.description || item.name}</strong>
                      <small>
                        {item.name} · {new Intl.DateTimeFormat("it-IT").format(
                          new Date(`${expense.occurredOn}T12:00:00`),
                        )}
                      </small>
                    </span>
                    <b>− {formatMoney(expense.amount)}</b>
                  </button>
                ))}
              </div>
            ) : (
              <p className="quiet-copy">Nessuna spesa registrata.</p>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
function PatrimonyCard({
  item,
  side,
  onAdjust,
}: {
  item: PatrimonyItem;
  side: "OWNED" | "DEBT";
  onAdjust: () => void;
}) {
  const currentBalance = balance(item);
  return (
    <article className="patrimony-card">
      <button type="button" onClick={onAdjust}>
        <span>
          <strong>{item.name}</strong>
          <small>
            {item.movements.length}{" "}
            {item.movements.length === 1 ? "movimento" : "movimenti"}
          </small>
        </span>
        <b>
          {side === "DEBT" ? "− " : ""}
          {formatMoney(currentBalance)}
        </b>
      </button>
      <div className="movement-peek">
        {item.movements.slice(0, 2).map((movement) => (
          <div key={movement.id}>
            <span>{movement.reason}</span>
            <small>{movement.occurredOn}</small>
            <b>{formatMoney(movement.change, { sign: true })}</b>
          </div>
        ))}
      </div>
    </article>
  );
}

function PatrimonyScreen({
  onModal,
}: {
  onModal: (modal: ModalState) => void;
}) {
  const { state } = useBudgetStore();
  const totals = patrimonyTotals(state);
  const hasItems =
    state.patrimony.ownedItems.length > 0 || state.patrimony.debts.length > 0;

  return (
    <div className="screen-flow">
      <section className="patrimony-hero">
        <span>PATRIMONIO NETTO</span>
        <strong>{hasItems ? formatMoney(totals.netWorth) : "—"}</strong>
        <p>
          {hasItems
            ? "La fotografia corrente, derivata da tutti i movimenti."
            : "Aggiungi ciò che possiedi e ciò che devi per costruire il punto di partenza."}
        </p>
        <div className="patrimony-equation">
          <span>
            <small>Possiedi</small>
            <b>{formatMoney(totals.owned)}</b>
          </span>
          <i>−</i>
          <span>
            <small>Devi</small>
            <b>{formatMoney(totals.debt)}</b>
          </span>
        </div>
      </section>

      <p className="patrimony-principle">
        Qui non conta in quale banca si trova il denaro. Conta{" "}
        <strong>che cosa possiedi</strong>, <strong>che cosa devi</strong> e a
        quale progetto vuoi dare un nome.
      </p>

      <div className="patrimony-columns">
        <section className="patrimony-side patrimony-side--owned">
          <div className="section-heading">
            <div>
              <span className="eyebrow">CIÒ CHE POSSIEDI</span>
              <h2>Salvadanai e fondi</h2>
            </div>
            <button
              className="round-add"
              type="button"
              onClick={() =>
                onModal({ kind: "PATRIMONY_CREATE", side: "OWNED" })
              }
              aria-label="Aggiungi salvadanaio o fondo"
            >
              +
            </button>
          </div>
          <div className="side-total">
            <span>Totale posseduto</span>
            <strong>{formatMoney(totals.owned)}</strong>
          </div>
          {state.patrimony.ownedItems.length ? (
            <div className="patrimony-list">
              {state.patrimony.ownedItems.map((item) => (
                <PatrimonyCard
                  key={item.id}
                  item={item}
                  side="OWNED"
                  onAdjust={() =>
                    onModal({
                      kind: "PATRIMONY_ADJUST",
                      side: "OWNED",
                      item,
                    })
                  }
                />
              ))}
            </div>
          ) : (
            <p className="quiet-copy">Nessun elemento posseduto.</p>
          )}
        </section>

        <section className="patrimony-side patrimony-side--debt">
          <div className="section-heading">
            <div>
              <span className="eyebrow">CIÒ CHE DEVI</span>
              <h2>Debiti</h2>
            </div>
            <button
              className="round-add"
              type="button"
              onClick={() =>
                onModal({ kind: "PATRIMONY_CREATE", side: "DEBT" })
              }
              aria-label="Aggiungi debito"
            >
              +
            </button>
          </div>
          <div className="side-total">
            <span>Totale debiti</span>
            <strong>− {formatMoney(totals.debt)}</strong>
          </div>
          {state.patrimony.debts.length ? (
            <div className="patrimony-list">
              {state.patrimony.debts.map((item) => (
                <PatrimonyCard
                  key={item.id}
                  item={item}
                  side="DEBT"
                  onAdjust={() =>
                    onModal({
                      kind: "PATRIMONY_ADJUST",
                      side: "DEBT",
                      item,
                    })
                  }
                />
              ))}
            </div>
          ) : (
            <p className="quiet-copy">
              Nessun debito. Questa sezione può restare vuota.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}

function DataScreen({
  onImport,
  onClear,
}: {
  onImport: (file: File) => void;
  onClear: () => void;
}) {
  const { state } = useBudgetStore();
  return (
    <div className="screen-flow data-screen">
      <section className="data-hero">
        <span className="eyebrow">SESSIONE LOCALE</span>
        <h2>I dati non lasciano questa scheda finché non li scarichi tu.</h2>
        <p>
          Il foglio Excel è pensato per leggere e analizzare. Il backup Budget
          Ape serve per riprendere una sessione futura senza perdere relazioni e
          movimenti.
        </p>
        <div className="session-summary">{sessionSummary(state)}</div>
      </section>

      <div className="export-grid">
        <article className="export-card export-card--primary">
          <span className="export-card__number">01</span>
          <div>
            <span className="eyebrow">FOGLIO DI CALCOLO</span>
            <h3>Scarica il budget in Excel</h3>
            <p>
              Riepilogo, mesi, entrate, budget, spese, patrimonio e movimenti in
              fogli separati.
            </p>
          </div>
          <button
            className="button button--gold"
            type="button"
            onClick={() =>
              void import("./export").then(({ exportExcel }) => exportExcel(state))
            }
            disabled={!state.months.length && !state.patrimony.ownedItems.length}
          >
            Scarica .xlsx
          </button>
        </article>

        <article className="export-card">
          <span className="export-card__number">02</span>
          <div>
            <span className="eyebrow">BACKUP RIPRISTINABILE</span>
            <h3>Salva una copia Budget Ape</h3>
            <p>
              Conserva la struttura completa della sessione. È il formato da
              importare quando torni.
            </p>
          </div>
          <button
            className="button button--ink"
            type="button"
            onClick={() =>
              void import("./export").then(({ exportBackup }) => exportBackup(state))
            }
          >
            Scarica backup
          </button>
        </article>

        <article className="export-card">
          <span className="export-card__number">03</span>
          <div>
            <span className="eyebrow">RIPRENDI IL LAVORO</span>
            <h3>Importa un backup</h3>
            <p>
              Sostituisce la sessione corrente soltanto dopo aver verificato il
              formato del file.
            </p>
          </div>
          <label className="button button--forest-outline">
            Scegli il file
            <input
              className="visually-hidden"
              type="file"
              accept=".json,.budget.json,application/json"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) onImport(file);
                event.currentTarget.value = "";
              }}
            />
          </label>
        </article>
      </div>

      <section className="privacy-panel">
        <div>
          <span className="eyebrow">PRIVACY PER COSTRUZIONE</span>
          <h3>Nessun account. Nessun database. Nessun tracciamento.</h3>
          <p>
            Chiudere la scheda termina la sessione. Se vuoi continuare in
            futuro, scarica prima il backup.
          </p>
        </div>
        <button className="danger-button" type="button" onClick={onClear}>
          Cancella adesso la sessione
        </button>
      </section>
    </div>
  );
}

function AppModal({
  modal,
  onClose,
  onNotice,
}: {
  modal: ModalState;
  onClose: () => void;
  onNotice: (message: string) => void;
}) {
  const { activeMonth, dispatch } = useBudgetStore();

  const finish = (action: AppAction, message: string) => {
    dispatch(action);
    onNotice(message);
    onClose();
  };

  if (modal.kind === "NEW_MONTH") {
    return (
      <Modal eyebrow="NUOVO CICLO" title="Apri un mese." onClose={onClose}>
        <form
          className="modal-form"
          onSubmit={(event) => {
            event.preventDefault();
            const yearMonth = readText(event.currentTarget, "yearMonth");
            finish(
              { type: "CREATE_MONTH", yearMonth },
              `${monthLabel(yearMonth)} è pronto.`,
            );
          }}
        >
          <Field label="Mese">
            <input
              name="yearMonth"
              type="month"
              defaultValue={currentYearMonth()}
              required
              autoFocus
            />
          </Field>
          <p className="form-note">
            Il mese nasce vuoto. Nessuna cifra viene scelta al posto tuo.
          </p>
          <SubmitActions submitLabel="Apri il mese" onCancel={onClose} />
        </form>
      </Modal>
    );
  }

  if (!activeMonth && ["INCOME", "ITEM", "EXPENSE"].includes(modal.kind)) {
    return null;
  }

  if (modal.kind === "INCOME" && activeMonth) {
    const income = modal.income;
    return (
      <Modal
        eyebrow="ENTRATE PREVISTE"
        title={income ? "Correggi l’entrata." : "Aggiungi un’entrata."}
        onClose={onClose}
      >
        <form
          className="modal-form"
          onSubmit={(event) => {
            event.preventDefault();
            const amount = readMoney(event.currentTarget);
            const description = readText(event.currentTarget, "description");
            finish(
              income
                ? {
                    type: "UPDATE_INCOME",
                    monthId: activeMonth.id,
                    incomeId: income.id,
                    amount,
                    description,
                  }
                : {
                    type: "ADD_INCOME",
                    monthId: activeMonth.id,
                    amount,
                    description,
                    expectedOn: todayIso(),
                  },
              income ? "Entrata aggiornata." : "Entrata aggiunta.",
            );
          }}
        >
          <Field label="Importo">
            <MoneyField defaultValue={income?.amount} autoFocus />
          </Field>
          <Field label="Descrizione" hint="facoltativa">
            <input
              name="description"
              type="text"
              defaultValue={income?.description}
              placeholder="Es. Stipendio, compenso, rimborso"
            />
          </Field>
          <SubmitActions
            submitLabel={income ? "Salva correzione" : "Aggiungi entrata"}
            onCancel={onClose}
            danger={
              income ? (
                <button
                  className="danger-link"
                  type="button"
                  onClick={() =>
                    finish(
                      {
                        type: "DELETE_INCOME",
                        monthId: activeMonth.id,
                        incomeId: income.id,
                      },
                      "Entrata eliminata.",
                    )
                  }
                >
                  Elimina entrata
                </button>
              ) : null
            }
          />
        </form>
      </Modal>
    );
  }

  if (modal.kind === "ITEM" && activeMonth) {
    const item = modal.item;
    const initialArea =
      item?.macroArea === "DONATION"
        ? "ESSENTIALS"
        : item?.macroArea ?? modal.macroArea ?? "ESSENTIALS";
    return (
      <Modal
        eyebrow="VOCE DI BUDGET"
        title={item ? "Modifica la voce." : "Dai un nome a questi soldi."}
        onClose={onClose}
      >
        <form
          className="modal-form"
          onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const name = readText(form, "name");
            const amount = readMoney(form);
            const macroArea = readText(
              form,
              "macroArea",
            ) as Exclude<MacroArea, "DONATION">;
            finish(
              item
                ? {
                    type: "UPDATE_ITEM",
                    monthId: activeMonth.id,
                    itemId: item.id,
                    name,
                    amount,
                    macroArea,
                  }
                : {
                    type: "ADD_ITEM",
                    monthId: activeMonth.id,
                    name,
                    amount,
                    macroArea,
                  },
              item ? "Voce aggiornata." : "Voce aggiunta al piano.",
            );
          }}
        >
          <Field label="Nome">
            <input
              name="name"
              type="text"
              defaultValue={item?.name}
              placeholder="Scrivilo con parole tue"
              autoFocus
              required
            />
          </Field>
          <Field label="Macroarea">
            <select name="macroArea" defaultValue={initialArea}>
              {EDITABLE_AREAS.map((area) => (
                <option value={area} key={area}>
                  {MACRO_META[area].label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Preventivato">
            <MoneyField
              defaultValue={
                item?.plannedRule.kind === "FIXED"
                  ? item.plannedRule.amount
                  : undefined
              }
              allowZero
            />
          </Field>
          <SubmitActions
            submitLabel={item ? "Salva modifiche" : "Aggiungi al piano"}
            onCancel={onClose}
            danger={
              item ? (
                <button
                  className="danger-link"
                  type="button"
                  onClick={() => {
                    if (
                      item.expenses.length &&
                      !window.confirm(
                        "Eliminando la voce eliminerai anche le sue spese. Continuare?",
                      )
                    ) {
                      return;
                    }
                    finish(
                      {
                        type: "DELETE_ITEM",
                        monthId: activeMonth.id,
                        itemId: item.id,
                      },
                      "Voce eliminata.",
                    );
                  }}
                >
                  Elimina voce
                </button>
              ) : null
            }
          />
        </form>
      </Modal>
    );
  }

  if (modal.kind === "EXPENSE" && activeMonth) {
    const expense = modal.expense;
    return (
      <Modal
        eyebrow={modal.item.name.toUpperCase()}
        title={expense ? "Correggi la spesa." : "Registra una spesa."}
        onClose={onClose}
      >
        <form
          className="modal-form"
          onSubmit={(event) => {
            event.preventDefault();
            const amount = readMoney(event.currentTarget);
            const description = readText(event.currentTarget, "description");
            finish(
              expense
                ? {
                    type: "UPDATE_EXPENSE",
                    monthId: activeMonth.id,
                    itemId: modal.item.id,
                    expenseId: expense.id,
                    amount,
                    description,
                  }
                : {
                    type: "ADD_EXPENSE",
                    monthId: activeMonth.id,
                    itemId: modal.item.id,
                    amount,
                    description,
                    occurredOn: readText(event.currentTarget, "occurredOn"),
                  },
              expense ? "Spesa aggiornata." : "Spesa registrata.",
            );
          }}
        >
          <Field label="Importo">
            <MoneyField defaultValue={expense?.amount} autoFocus />
          </Field>
          <Field label="Descrizione" hint="facoltativa">
            <input
              name="description"
              type="text"
              defaultValue={expense?.description}
              placeholder={modal.item.name}
            />
          </Field>
          {!expense && (
            <Field label="Data">
              <input
                name="occurredOn"
                type="date"
                defaultValue={todayIso()}
                required
              />
            </Field>
          )}
          <div className="inline-signal">
            <span>Dopo questa spesa</span>
            <strong>
              {formatMoney(
                remainingAmount(activeMonth, modal.item) -
                  (expense ? 0 : 0),
              )}{" "}
              disponibili ora
            </strong>
          </div>
          <SubmitActions
            submitLabel={expense ? "Salva correzione" : "Registra spesa"}
            onCancel={onClose}
            danger={
              expense ? (
                <button
                  className="danger-link"
                  type="button"
                  onClick={() =>
                    finish(
                      {
                        type: "DELETE_EXPENSE",
                        monthId: activeMonth.id,
                        itemId: modal.item.id,
                        expenseId: expense.id,
                      },
                      "Spesa eliminata.",
                    )
                  }
                >
                  Elimina spesa
                </button>
              ) : null
            }
          />
        </form>
      </Modal>
    );
  }

  if (modal.kind === "PATRIMONY_CREATE") {
    const isDebt = modal.side === "DEBT";
    return (
      <Modal
        eyebrow={isDebt ? "CIÒ CHE DEVI" : "CIÒ CHE POSSIEDI"}
        title={isDebt ? "Aggiungi un debito." : "Crea un salvadanaio."}
        onClose={onClose}
      >
        <form
          className="modal-form"
          onSubmit={(event) => {
            event.preventDefault();
            finish(
              {
                type: "CREATE_PATRIMONY_ITEM",
                side: modal.side,
                name: readText(event.currentTarget, "name"),
                initialBalance: readMoney(event.currentTarget),
                occurredOn: todayIso(),
              },
              isDebt ? "Debito aggiunto." : "Salvadanaio creato.",
            );
          }}
        >
          <Field label="Nome">
            <input
              name="name"
              type="text"
              placeholder={isDebt ? "Es. Prestito personale" : "Es. Fondo emergenze"}
              required
              autoFocus
            />
          </Field>
          <Field label={isDebt ? "Debito residuo" : "Saldo iniziale"}>
            <MoneyField allowZero />
          </Field>
          <p className="form-note">
            Il saldo iniziale sarà conservato come primo movimento.
          </p>
          <SubmitActions
            submitLabel={isDebt ? "Aggiungi debito" : "Crea salvadanaio"}
            onCancel={onClose}
          />
        </form>
      </Modal>
    );
  }

  if (modal.kind === "PATRIMONY_ADJUST") {
    const currentBalance = balance(modal.item);
    const isDebt = modal.side === "DEBT";
    return (
      <Modal
        eyebrow={isDebt ? "RETTIFICA DEBITO" : "RETTIFICA SALDO"}
        title={modal.item.name}
        onClose={onClose}
      >
        <form
          className="modal-form"
          onSubmit={(event) => {
            event.preventDefault();
            const mode = readText(event.currentTarget, "mode");
            const amount = readMoney(event.currentTarget);
            const change = mode === "DECREASE" ? -amount : amount;
            if (currentBalance + change < 0) {
              onNotice("Il saldo non può diventare negativo.");
              return;
            }
            finish(
              {
                type: "ADJUST_PATRIMONY_ITEM",
                side: modal.side,
                itemId: modal.item.id,
                change,
                reason: readText(event.currentTarget, "reason"),
                occurredOn: todayIso(),
              },
              "Movimento registrato.",
            );
          }}
        >
          <div className="balance-readout">
            <span>Saldo attuale</span>
            <strong>{formatMoney(currentBalance)}</strong>
          </div>
          <Field label="Operazione">
            <select name="mode" defaultValue="INCREASE">
              <option value="INCREASE">
                {isDebt ? "Il debito aumenta" : "Il saldo aumenta"}
              </option>
              <option value="DECREASE">
                {isDebt ? "Ho rimborsato una parte" : "Il saldo diminuisce"}
              </option>
            </select>
          </Field>
          <Field label="Importo">
            <MoneyField autoFocus />
          </Field>
          <Field label="Motivo">
            <input
              name="reason"
              type="text"
              placeholder="Perché cambia?"
              required
            />
          </Field>
          <SubmitActions submitLabel="Registra movimento" onCancel={onClose} />
        </form>
      </Modal>
    );
  }

  return null;
}

export default function App() {
  const { state, dispatch, activeMonth } = useBudgetStore();
  const [view, setView] = useState<View>("MONTH");
  const [modal, setModal] = useState<ModalState | null>(null);
  const { notice, setNotice } = useNotice();

  const hasSession = useMemo(
    () =>
      Boolean(
        state.months.length ||
          state.patrimony.ownedItems.length ||
          state.patrimony.debts.length,
      ),
    [state],
  );

  const importFile = async (file: File) => {
    try {
      if (file.size > 5_000_000) {
        throw new Error("Il file supera il limite di 5 MB.");
      }
      const parsed: unknown = JSON.parse(await file.text());
      if (!isAppState(parsed)) {
        throw new Error("Questo non è un backup Budget Ape compatibile.");
      }
      if (
        hasSession &&
        !window.confirm(
          "Importando il backup sostituirai la sessione corrente. Continuare?",
        )
      ) {
        return;
      }
      dispatch({ type: "REPLACE_STATE", state: parsed });
      setNotice("Backup importato. Bentornato.");
      setView("MONTH");
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Importazione non riuscita.",
      );
    }
  };

  const createFirstMonth = () => {
    dispatch({ type: "CREATE_MONTH", yearMonth: currentYearMonth() });
    setView("MONTH");
    setNotice("Il primo mese è pronto. Inizia dalle entrate.");
  };

  if (!hasSession && !activeMonth) {
    return (
      <>
        <Welcome onStart={createFirstMonth} onImport={importFile} />
        {notice && (
          <div className="toast" role="status">
            {notice}
          </div>
        )}
      </>
    );
  }

  return (
    <div className="app-shell">
      <Navigation view={view} onChange={setView} />
      <main className="app-main">
        <Header
          view={view}
          onView={setView}
          onNewMonth={() => setModal({ kind: "NEW_MONTH" })}
        />
        <div className="app-content">
          {view === "MONTH" && <MonthScreen onModal={setModal} />}
          {view === "PATRIMONY" && (
            <PatrimonyScreen onModal={setModal} />
          )}
          {view === "DATA" && (
            <DataScreen
              onImport={importFile}
              onClear={() => {
                if (
                  !window.confirm(
                    "Cancellare tutti i dati della sessione? Scarica prima un backup se vuoi conservarli.",
                  )
                ) {
                  return;
                }
                dispatch({ type: "CLEAR_SESSION" });
                setNotice("Sessione cancellata.");
                setView("MONTH");
              }}
            />
          )}
        </div>
      </main>
      {modal && (
        <AppModal
          modal={modal}
          onClose={() => setModal(null)}
          onNotice={setNotice}
        />
      )}
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
    </div>
  );
}
