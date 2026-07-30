import { describe, expect, it } from "vitest";
import { createEmptyState } from "./domain";
import { buildWorkbook } from "./export";

describe("export Excel", () => {
  it("produce tutti i fogli previsti anche con una sessione vuota", () => {
    const workbook = buildWorkbook(createEmptyState());

    expect(workbook.SheetNames).toEqual([
      "Riepilogo",
      "Mesi",
      "Entrate",
      "Budget",
      "Spese",
      "Patrimonio",
      "Movimenti",
      "_Meta",
    ]);
  });
});
