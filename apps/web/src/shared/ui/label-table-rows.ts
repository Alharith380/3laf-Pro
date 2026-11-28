import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";

export function labelTableRows(children: ReactNode, headers: ReactNode[]): ReactNode {
  return Children.map(children, (row) => {
    if (!isValidElement<{ children?: ReactNode }>(row) || row.type !== "tr") return row;
    let column = 0;
    const cells = Children.map(row.props.children, (cell) => {
      if (!isValidElement(cell) || cell.type !== "td") return cell;
      const header = headers[column++];
      if (typeof header !== "string" && typeof header !== "number") return cell;
      return cloneElement(cell as ReactElement<{ "data-label"?: string }>, { "data-label": String(header) });
    });
    return cloneElement(row, undefined, cells);
  });
}
