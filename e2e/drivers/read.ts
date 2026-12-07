import type { Page } from "@playwright/test";
import type { SignInForm } from "./driver";

/** Reads a form's heading and labelled fields in one call (both applications label each field with a <label>). */
export async function readLabelledForm(page: Page): Promise<SignInForm> {
  return page.evaluate(() => {
    const clean = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();
    const heading = clean(document.querySelector("h1")?.textContent);
    const fields = Array.from(document.querySelectorAll("form label")).map((label) => {
      const input = label.querySelector("input, textarea, select") as HTMLInputElement | null;
      return { label: clean(label.textContent), kind: input ? (input.getAttribute("type") ?? input.tagName.toLowerCase()) : "" };
    });
    return { heading, fields };
  });
}
