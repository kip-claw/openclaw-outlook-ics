import { describe, expect, it } from "vitest";
import { formatInTimeZone, inRange, parseDate, parseEvents, resolveTimeZone, unfoldIcs, unescapeIcs } from "./ics.js";

const wrap = (body: string) => `BEGIN:VCALENDAR\r\n${body}\r\nEND:VCALENDAR\r\n`;

describe("unfoldIcs", () => {
  it("joins lines folded with a space or a tab, in CRLF or LF files", () => {
    expect(unfoldIcs("SUMMARY:Long\r\n  title\r\nX:1")).toEqual(["SUMMARY:Long title", "X:1"]);
    expect(unfoldIcs("SUMMARY:Long\n\ttitle\nX:1")).toEqual(["SUMMARY:Longtitle", "X:1"]);
  });
  it("does not merge a line that merely starts with the letter t", () => {
    expect(unfoldIcs("A:1\r\ntransp:2")).toEqual(["A:1", "transp:2"]);
  });
});

describe("unescapeIcs", () => {
  it("restores escaped commas, semicolons, backslashes and newlines", () => {
    expect(unescapeIcs("a\\, b\; c\\\\ d\\nline")).toBe("a, b; c\\ d\nline");
  });
});

describe("resolveTimeZone", () => {
  it("maps Windows names, passes IANA names through and falls back to UTC", () => {
    expect(resolveTimeZone("Eastern Standard Time")).toBe("America/New_York");
    expect(resolveTimeZone("Europe/Paris")).toBe("Europe/Paris");
    expect(resolveTimeZone("Not A Zone")).toBe("UTC");
  });
});

describe("parseDate", () => {
  it("reads all-day dates, UTC stamps and zoned wall-clock times", () => {
    expect(parseDate("20260310")).toEqual({ iso: "2026-03-10", allDay: true });
    expect(parseDate("20260310T140000Z")).toEqual({ iso: "2026-03-10T14:00:00Z", allDay: false });
    expect(parseDate("20260115T090000", "Eastern Standard Time").iso).toBe("2026-01-15T09:00:00-05:00");
  });
  it("uses daylight saving offsets in summer", () => {
    expect(parseDate("20260715T090000", "Eastern Standard Time").iso).toBe("2026-07-15T09:00:00-04:00");
  });
  it("rejects unsupported dates", () => {
    expect(() => parseDate("nonsense")).toThrow(/Unsupported ICS date/);
  });
});

describe("formatInTimeZone", () => {
  it("renders an instant with the target zone's offset", () => {
    expect(formatInTimeZone("2026-01-15T14:00:00Z", "America/New_York")).toBe("2026-01-15T09:00:00-05:00");
    expect(formatInTimeZone("2026-07-15T14:00:00Z", "America/New_York")).toBe("2026-07-15T10:00:00-04:00");
    expect(formatInTimeZone("2026-01-15T14:00:00Z", "UTC")).toBe("2026-01-15T14:00:00+00:00");
  });
});

describe("parseEvents", () => {
  it("parses events with parameters, escapes and folded lines", () => {
    const events = parseEvents(wrap([
      "BEGIN:VEVENT",
      "UID:abc",
      "SUMMARY:Planning\\, part 1",
      "DTSTART;TZID=Eastern Standard Time:20260115T090000",
      "DTEND;TZID=Eastern Standard Time:20260115T100000",
      "LOCATION:Room 4\; Floor 2",
      "END:VEVENT",
    ].join("\r\n")));
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      uid: "abc",
      summary: "Planning, part 1",
      start: "2026-01-15T09:00:00-05:00",
      end: "2026-01-15T10:00:00-05:00",
      location: "Room 4; Floor 2",
      allDay: false,
      timeZone: "America/New_York",
    });
  });
  it("handles all-day events and a missing end", () => {
    const [event] = parseEvents(wrap("BEGIN:VEVENT\r\nUID:d\r\nDTSTART;VALUE=DATE:20260310\r\nEND:VEVENT"));
    expect(event).toMatchObject({ allDay: true, start: "2026-03-10", end: "2026-03-10", summary: "(untitled)" });
  });
  it("skips events that have no start", () => {
    expect(parseEvents(wrap("BEGIN:VEVENT\r\nUID:x\r\nSUMMARY:No start\r\nEND:VEVENT"))).toEqual([]);
  });
});

describe("inRange", () => {
  const event = { uid: "1", summary: "s", start: "2026-01-15T09:00:00Z", end: "2026-01-15T10:00:00Z", allDay: false };
  it("keeps events that overlap the window and drops the rest", () => {
    expect(inRange(event, new Date("2026-01-15T09:30:00Z"), new Date("2026-01-16T00:00:00Z"))).toBe(true);
    expect(inRange(event, new Date("2026-01-15T10:00:00Z"), new Date("2026-01-16T00:00:00Z"))).toBe(false);
    expect(inRange(event, new Date("2026-01-14T00:00:00Z"), new Date("2026-01-15T09:00:00Z"))).toBe(false);
  });
});
