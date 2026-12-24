import { browserOrigins } from "../src/app.bootstrap";
import { withoutContacts } from "../src/modules/browse/browse.projection";

describe("what a guest may read", () => {
  it.each([
    ["Painter, call 01712345678", "Painter, call •••"],
    ["Call +880 1712-345678 now", "Call ••• now"],
    ["রঙের কাজ ০১৭১২৩৪৫৬৭৮", "রঙের কাজ •••"],
    ["Mail me@example.com", "Mail •••"],
  ])("removes contacts from %s", (title, shown) => {
    expect(withoutContacts(title)).toBe(shown);
  });

  it.each(["Paint 2 rooms, 1200 sq ft", "২টি ঘর, ৳১৫০০", "Shift 10-12, 2026"])(
    "leaves ordinary numbers in %s",
    (title) => {
      expect(withoutContacts(title)).toBe(title);
    },
  );
});

describe("browser origins", () => {
  it("allows only our own website in production", () => {
    expect(browserOrigins("https://kaaj.example/app/", true)).toEqual([
      "https://kaaj.example",
    ]);
    expect(browserOrigins(undefined, true)).toEqual([]);
  });

  it("allows a local web build, and no look-alike, in development", () => {
    const [local] = browserOrigins(undefined, false) as RegExp[];
    expect(local!.test("http://localhost:8080")).toBe(true);
    expect(local!.test("http://localhost.evil.example")).toBe(false);
  });
});
