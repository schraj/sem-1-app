// The pure rules of signing in: the typed address (A2), the destination (A7) and the address key (A4).
import { describe, expect, it } from "vitest";
import { addressKey } from "../../server/auth/addressLimit.server";
import { destinationForForm, destinationOfAttempt, safeDestination } from "../../server/auth/destination.server";
import { normaliseEmail } from "../../server/auth/signIn.server";

describe("[A2] the typed address", () => {
  it("[A2] [S-01.01.01] is trimmed of the characters legacy trims and its ASCII letters lower-cased, nothing else", () => {
    expect(normaliseEmail("  Tom.Okafor@Example.org ")).toBe("tom.okafor@example.org");
    expect(normaliseEmail("\t\n\r\0\x0Ba@b.c\x0B\0\r\n\t ")).toBe("a@b.c");
    expect(normaliseEmail(" a@b.c")).toBe(" a@b.c"); // a non-breaking space is not trimmed
    expect(normaliseEmail("ÉLODIE@EXAMPLE.ORG")).toBe("Élodie@example.org"); // only ASCII letters change
    expect(normaliseEmail("a b@c")).toBe("a b@c");
  });
});

describe("[A7] the destination after sign-in", () => {
  it("[A7] follows a path inside the application as given", () => {
    for (const d of ["/", "/seminars/3", "/x?y=1#z", "seminars/3", "Array", "a/b:c", "./x", "../x", "?next=1"]) expect(safeDestination(d), d).toBe(d);
  });

  it("[A7] [S-01.01.11] sends any other destination to the list (B-01, B-02 fixed)", () => {
    for (const d of [
      "https://example.com/x", "http://localhost:8481/livez", "//evil.example/x", "/\\evil.example", "\\\\evil.example",
      "javascript:alert(1)", "JavaScript:alert(1)", "mailto:a@b.c", "data:text/html,x", "x:y/z", "/\nX: y", "/a\rb", "/a\tb", "/a\u007fb", "a\\b",
      " //evil.example/x", "  https://example.com/x", "//evil.example/x ", " /seminars/3", "seminars/3 ",
    ]) expect(safeDestination(d), JSON.stringify(d)).toBe("/");
  });

  it("[A7] keeps an empty destination empty, as legacy redirects to the empty address", () => {
    expect(safeDestination("")).toBe("");
  });

  const req = (url: string, cookie?: string) => new Request(`http://localhost:3000${url}`, { headers: cookie ? { cookie } : {} });
  const form = (pairs: Array<[string, string]>) => {
    const f = new FormData();
    for (const [k, v] of pairs) f.append(k, v);
    return f;
  };

  it("[A7] reads the destination from the cookie named next, else the form, else the address, else the list", () => {
    expect(destinationOfAttempt(req("/sign-in?next=%2Fa", "next=%2Fc"), form([["next", "/b"]]))).toBe("/c");
    expect(destinationOfAttempt(req("/sign-in?next=%2Fa"), form([["next", "/b"]]))).toBe("/b");
    expect(destinationOfAttempt(req("/sign-in?next=%2Fa"), form([["next", ""]]))).toBe("");
    expect(destinationOfAttempt(req("/sign-in?next=%2Fa"), form([]))).toBe("/a");
    expect(destinationOfAttempt(req("/sign-in"), form([]))).toBe("/");
    expect(destinationForForm(req("/sign-in?next=%2Fa", "other=1; next=%2Fc"))).toBe("/c");
    expect(destinationForForm(req("/sign-in?next=%2Fa"))).toBe("/a");
    expect(destinationForForm(req("/sign-in?next="))).toBe("");
    expect(destinationForForm(req("/sign-in"))).toBe("/");
  });

  it("[A7] [S-01.01.11] reads a destination sent as a list as Array when signing in, and as nothing on the form", () => {
    expect(destinationOfAttempt(req("/sign-in"), form([["next[]", "/b"]]))).toBe("Array");
    expect(destinationOfAttempt(req("/sign-in?next[]=%2Fa"), form([]))).toBe("Array");
    expect(destinationOfAttempt(req("/sign-in?next%5Bx%5D=%2Fa"), form([]))).toBe("Array");
    expect(destinationForForm(req("/sign-in?next[]=%2Fa"))).toBe("");
  });
});

describe("[A4] the key a client address is counted under", () => {
  it("[A4] counts an IPv4 address by itself, also when it arrives mapped into IPv6", () => {
    expect(addressKey("203.0.113.7")).toBe("203.0.113.7");
    expect(addressKey("::ffff:203.0.113.7")).toBe("203.0.113.7");
    expect(addressKey("::FFFF:127.0.0.1")).toBe("127.0.0.1");
  });

  it("[A4] counts an IPv6 address by its /64 network", () => {
    expect(addressKey("2001:db8:1:2:3:4:5:6")).toBe("2001:0db8:0001:0002::/64");
    expect(addressKey("2001:db8:1:2::9")).toBe("2001:0db8:0001:0002::/64");
    expect(addressKey("2001:DB8:1:2:ffff::1")).toBe("2001:0db8:0001:0002::/64");
    expect(addressKey("2001:db8:1:3::9")).not.toBe(addressKey("2001:db8:1:2::9"));
    expect(addressKey("::1")).toBe("0000:0000:0000:0000::/64");
    expect(addressKey("fe80::1%en0")).toBe("fe80:0000:0000:0000::/64");
  });
});
