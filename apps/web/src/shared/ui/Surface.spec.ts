import { Children, createElement, isValidElement, type ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { labelTableRows } from "./label-table-rows";

describe("labelTableRows", () => {
  it("adds each column heading to its cells for the responsive card layout", () => {
    const row = createElement(
      "tr",
      null,
      createElement("td", null, "TX-01"),
      createElement("td", null, "معتمدة"),
    );
    const rows = Children.toArray(labelTableRows(row, ["رقم الصفقة", "الحالة"]));
    const labelledRow = rows[0];
    if (!isValidElement<{ children?: ReactNode }>(labelledRow)) throw new Error("Expected a labelled table row.");
    const cells = Children.toArray(labelledRow.props.children);
    const labels = cells.map((cell) => {
      if (!isValidElement<{ "data-label"?: string }>(cell)) return undefined;
      return cell.props["data-label"];
    });

    expect(labels).toEqual(["رقم الصفقة", "الحالة"]);
  });
});
