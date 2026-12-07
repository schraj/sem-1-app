// The pure rules of signing in: the typed address (A2), the destination (A7) and the address key (A4).
import { describe, expect, it } from "vitest";
import { addressKey, allowanceKey } from "../../server/auth/addressLimit.server";
import { destinationForForm, destinationOfAttempt, safeDestination } from "../../server/auth/destination.server";
import { normaliseEmail } from "../../server/auth/signIn.server";
import { bookingRedirect } from "../../server/auth/access.server";
import { phpTrim } from "../../server/text.server";
import { nextCookie, pageAddress } from "../../app/requestValues";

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

  // What the sign-in page reads from a request (app/requestValues.ts): the `next` cookie and the address's parameters.
  const req = (url: string, cookie?: string) => {
    const request = new Request(`http://localhost:3000${url}`, { headers: cookie ? { cookie } : {} });
    return { nextCookie: nextCookie(request), query: new URL(request.url).searchParams };
  };
  const form = (pairs: Array<[string, string]>) => {
    const f = new FormData();
    for (const [k, v] of pairs) f.append(k, v);
    return f;
  };

  it("[A7] reads the destination from the cookie named next, else the form, else the address, else the list", () => {
    expect(destinationOfAttempt({ ...req("/sign-in?next=%2Fa", "next=%2Fc"), form: form([["next", "/b"]]) })).toBe("/c");
    expect(destinationOfAttempt({ ...req("/sign-in?next=%2Fa"), form: form([["next", "/b"]]) })).toBe("/b");
    expect(destinationOfAttempt({ ...req("/sign-in?next=%2Fa"), form: form([["next", ""]]) })).toBe("");
    expect(destinationOfAttempt({ ...req("/sign-in?next=%2Fa"), form: form([]) })).toBe("/a");
    expect(destinationOfAttempt({ ...req("/sign-in"), form: form([]) })).toBe("/");
    expect(destinationForForm(req("/sign-in?next=%2Fa", "other=1; next=%2Fc"))).toBe("/c");
    expect(destinationForForm(req("/sign-in?next=%2Fa"))).toBe("/a");
    expect(destinationForForm(req("/sign-in?next="))).toBe("");
    expect(destinationForForm(req("/sign-in"))).toBe("/");
  });

  it("[A7] [S-01.01.11] reads a destination sent as a list as Array when signing in, and as nothing on the form", () => {
    expect(destinationOfAttempt({ ...req("/sign-in"), form: form([["next[]", "/b"]]) })).toBe("Array");
    expect(destinationOfAttempt({ ...req("/sign-in?next[]=%2Fa"), form: form([]) })).toBe("Array");
    expect(destinationOfAttempt({ ...req("/sign-in?next%5Bx%5D=%2Fa"), form: form([]) })).toBe("Array");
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

describe("[A4] the key an allowance is counted under (DR-16)", () => {
  it("[A4] is the client address's key and the account address together, the same for the address as sign-in matches it", () => {
    const key = allowanceKey("203.0.113.7", normaliseEmail(" Jo.Bloggs@Example.org "));
    expect(key).toBe(allowanceKey("::ffff:203.0.113.7", normaliseEmail("jo.bloggs@example.org")));
    expect(key.startsWith("203.0.113.7 ")).toBe(true);
    expect(allowanceKey("2001:db8:1:2::9", "a@b.c")).toBe(allowanceKey("2001:db8:1:2::7", "a@b.c"));
  });

  it("[A4] differs per account and per client address, and holds no email text, whatever its length", () => {
    expect(allowanceKey("203.0.113.7", "a@example.org")).not.toBe(allowanceKey("203.0.113.7", "b@example.org"));
    expect(allowanceKey("203.0.113.7", "a@example.org")).not.toBe(allowanceKey("203.0.113.8", "a@example.org"));
    expect(allowanceKey("203.0.113.7", "a@example.org")).not.toContain("example");
    expect(allowanceKey("2001:db8:1:2::9", "x".repeat(10_000)).length).toBeLessThanOrEqual(255 - "rlflx:".length);
  });
});

describe("[A1] [A37] who may ask for booking", () => {
  it("[A1] sends a visitor without a session to sign in, back to the address asked for, before anything else", () => {
    for (const [address, submissionsOnly, method] of [["/seminars/3", false, "GET"], ["/seminars/3?x=1", false, "GET"], ["/bookings", true, "POST"], ["/bookings", true, "GET"]] as const) {
      expect(bookingRedirect({ signedIn: false, address, method, submissionsOnly }), address).toBe(`/sign-in?next=${encodeURIComponent(address)}`);
    }
  });

  it("[A1] [S-01.03.03] answers a signed-in member, except that asking for the submission address leads to the list", () => {
    expect(bookingRedirect({ signedIn: true, address: "/seminars/3", method: "GET", submissionsOnly: false })).toBeNull();
    expect(bookingRedirect({ signedIn: true, address: "/bookings", method: "POST", submissionsOnly: true })).toBeNull();
    expect(bookingRedirect({ signedIn: true, address: "/bookings", method: "GET", submissionsOnly: true })).toBe("/");
    expect(bookingRedirect({ signedIn: true, address: "/bookings", method: "HEAD", submissionsOnly: true })).toBe("/");
  });

  it("[A1] reads a page's data request as the page's own address", () => {
    const at = (url: string) => pageAddress(new Request(`http://localhost:3000${url}`));
    expect(at("/seminars/1.data")).toBe("/seminars/1");
    expect(at("/seminars/1.data?_routes=routes%2Fseminar")).toBe("/seminars/1");
    expect(at("/seminars/1.data?a=1&_routes=routes%2Fseminar&b=%2F")).toBe("/seminars/1?a=1&b=%2F");
    expect(at("/_.data")).toBe("/");
    expect(at("/_.data?_routes=root")).toBe("/");
    expect(at("/seminars/1/_.data")).toBe("/seminars/1/");
    expect(at("/seminars/1.data?%zz=1")).toBe("/seminars/1?%25zz=1"); // a malformed escape is read, not refused
    expect(at("/seminars/1.data?%zz=1&_routes=x")).toBe("/seminars/1?%25zz=1");
    expect(at("/bookings.data")).toBe("/bookings");
    expect(at("/seminars/1?_routes=x&a=b+c")).toBe("/seminars/1?_routes=x&a=b+c"); // a page request is read as sent
  });
});

describe("[A2] [A13] [A36] PHP's trim, defined once", () => {
  it("[A36] removes the characters PHP's trim() removes at either end, and nothing else", () => {
    expect(phpTrim(" \t\n\r\0\u000bx y\u000b\0\r\n\t ")).toBe("x y");
    expect(phpTrim("\u00a0x\u00a0")).toBe("\u00a0x\u00a0");
    expect(phpTrim("\fx")).toBe("\fx");
  });
});
