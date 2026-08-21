/**
 * Cells that survive being opened in a spreadsheet.
 *
 * The registrations export is written by the club and read in Excel, but its
 * contents are typed by the public: first name, last name, email, e-transfer
 * reference. Excel and Sheets treat a cell beginning `=`, `+`, `-`, `@`, or a
 * lone tab as a formula, so a registrant who signs up as
 * `=HYPERLINK("http://…","Click")` is writing code that runs on the machine of
 * whoever opens the roster - the classic CSV injection, and this export is
 * exactly the shape it needs.
 *
 * Quoting alone does not help: the spreadsheet strips the quotes and then reads
 * what is inside. The fix is a leading apostrophe, which every spreadsheet
 * understands as "this is text" and does not display.
 */

/** Leads a spreadsheet may read as a formula rather than as text. */
const FORMULA_LEAD = /^[=+\-@\t\r]/;

/** A value that is only a number, which must keep its minus sign. */
const PLAIN_NUMBER = /^-?\d+(\.\d+)?$/;

export function csvCell(value: unknown): string {
  const raw = String(value ?? "");

  // `-12.50` is a negative amount, not an attack; prefixing it would turn a
  // column of money into a column of text and break every sum in the sheet.
  const guarded = FORMULA_LEAD.test(raw) && !PLAIN_NUMBER.test(raw) ? `'${raw}` : raw;

  // \r as well as \n: a lone carriage return inside an unquoted field splits the
  // row in some readers.
  return /[",\n\r]/.test(guarded) ? `"${guarded.replace(/"/g, '""')}"` : guarded;
}

/** One CSV row, with the cells guarded and quoted. */
export function csvRow(values: readonly unknown[]): string {
  return values.map(csvCell).join(",");
}
