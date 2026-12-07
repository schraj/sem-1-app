// Text as legacy reads it.

/** The characters PHP's trim() removes: space, tab, line feed, carriage return, NUL and vertical tab. */
// eslint-disable-next-line no-control-regex
const PHP_TRIMMED = /^[ \t\n\r\0\u000b]+|[ \t\n\r\0\u000b]+$/g;

/** The text with PHP's trim() applied (legacy trims the typed address and the dietary note with it, A2, A13). */
export function phpTrim(text: string): string {
  return text.replace(PHP_TRIMMED, "");
}
