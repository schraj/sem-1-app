// Reading what a page's request carries, one way for every page (A36, A37).
import { describe, expect, it } from "vitest";
import { formText } from "../../app/requestValues";

describe("[A36] [A37] formText", () => {
  it("[A36] [A37] gives a text field's value, empty text for a missing field and for a field sent as a file", () => {
    const form = new FormData();
    form.set("email", "sem-1-g5@example.org");
    form.set("upload", new File(["sem-1-g5"], "sem-1-g5.txt"));
    expect(formText(form, "email")).toBe("sem-1-g5@example.org");
    expect(formText(form, "missing")).toBe("");
    expect(formText(form, "upload")).toBe("");
  });
});
