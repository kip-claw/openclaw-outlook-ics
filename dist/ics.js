export function unfoldIcs(text) {
    return text.replace(/\r?\n[ \t]/g, "").split(/\r?\n/);
}
export function unescapeIcs(value) {
    return value.replace(/\\n/gi, "\n").replace(/\\,/g, ",").replace(/\\;/g, ";").replace(/\\\\/g, "\\");
}
const WINDOWS_TIME_ZONE_ALIASES = {
    "GMT Standard Time": "Europe/London",
    "Greenwich Standard Time": "Atlantic/Reykjavik",
    "Central European Standard Time": "Europe/Warsaw",
    "W. Europe Standard Time": "Europe/Berlin",
    "Romance Standard Time": "Europe/Paris",
    "Central Europe Standard Time": "Europe/Budapest",
    "Eastern Standard Time": "America/New_York",
    "Central Standard Time": "America/Chicago",
    "Central Standard Time (Mexico)": "America/Mexico_City",
    "Mountain Standard Time": "America/Denver",
    "Pacific Standard Time": "America/Los_Angeles",
};
function formatOffset(offsetMinutes) {
    const sign = offsetMinutes < 0 ? "-" : "+";
    const absolute = Math.abs(offsetMinutes);
    return `${sign}${String(Math.floor(absolute / 60)).padStart(2, "0")}:${String(absolute % 60).padStart(2, "0")}`;
}
export function resolveTimeZone(tzid) {
    const candidate = WINDOWS_TIME_ZONE_ALIASES[tzid] ?? tzid;
    try {
        new Intl.DateTimeFormat("en-US", { timeZone: candidate }).format();
        return candidate;
    }
    catch {
        return "UTC";
    }
}
export function formatInTimeZone(iso, timeZone) {
    const instant = new Date(iso);
    if (Number.isNaN(instant.valueOf()))
        return iso;
    const parts = new Intl.DateTimeFormat("en-US", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23",
    }).formatToParts(instant);
    const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    const wallClock = Date.UTC(Number(values.year), Number(values.month) - 1, Number(values.day), Number(values.hour), Number(values.minute), Number(values.second));
    const offsetMinutes = Math.round((wallClock - instant.getTime()) / 60000);
    return `${values.year}-${values.month}-${values.day}T${values.hour}:${values.minute}:${values.second}${formatOffset(offsetMinutes)}`;
}
export function parseDate(raw, tzid) {
    const allDay = /^\d{8}$/.test(raw);
    if (allDay) {
        return { iso: `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`, allDay };
    }
    const match = raw.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/);
    if (!match)
        throw new Error(`Unsupported ICS date: ${raw}`);
    const [, year, month, day, hour, minute, second, utc] = match;
    if (utc) {
        return {
            iso: `${year}-${month}-${day}T${hour}:${minute}:${second}Z`,
            allDay,
        };
    }
    if (tzid) {
        const timeZone = resolveTimeZone(tzid);
        const wallClock = Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute), Number(second));
        let instant = wallClock;
        let offsetMinutes = 0;
        for (let attempt = 0; attempt < 3; attempt += 1) {
            const parts = new Intl.DateTimeFormat("en-US", {
                timeZone,
                year: "numeric",
                month: "2-digit",
                day: "2-digit",
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
                hourCycle: "h23",
            }).formatToParts(new Date(instant));
            const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
            const displayed = Date.UTC(Number(values.year), Number(values.month) - 1, Number(values.day), Number(values.hour), Number(values.minute), Number(values.second));
            offsetMinutes = Math.round((displayed - instant) / 60000);
            instant = wallClock - offsetMinutes * 60000;
        }
        return {
            iso: `${year}-${month}-${day}T${hour}:${minute}:${second}${formatOffset(offsetMinutes)}`,
            allDay,
        };
    }
    return {
        iso: `${year}-${month}-${day}T${hour}:${minute}:${second}`,
        allDay,
    };
}
export function parseEvents(text) {
    const events = [];
    let current;
    let parameters;
    for (const line of unfoldIcs(text)) {
        if (line === "BEGIN:VEVENT") {
            current = {};
            parameters = {};
        }
        else if (line === "END:VEVENT" && current) {
            const start = current.DTSTART ? parseDate(current.DTSTART, parameters?.DTSTART?.TZID) : undefined;
            const end = current.DTEND ? parseDate(current.DTEND, parameters?.DTEND?.TZID) : start;
            if (start && end) {
                events.push({
                    uid: current.UID ?? "",
                    summary: unescapeIcs(current.SUMMARY ?? "(untitled)"),
                    start: start.iso,
                    end: end.iso,
                    rawStart: current.DTSTART,
                    rawEnd: current.DTEND,
                    timeZone: parameters?.DTSTART?.TZID ? resolveTimeZone(parameters.DTSTART.TZID) : undefined,
                    location: current.LOCATION ? unescapeIcs(current.LOCATION) : undefined,
                    allDay: start.allDay,
                });
            }
            current = undefined;
            parameters = undefined;
        }
        else if (current && parameters) {
            const match = line.match(/^([^:;]+)((?:;[^:]*)?):(.*)$/);
            if (match) {
                const [, name, rawParams, value] = match;
                current[name] = value;
                const parsedParams = {};
                for (const parameter of rawParams.split(";").filter(Boolean)) {
                    const [key, parameterValue] = parameter.split("=", 2);
                    if (key && parameterValue)
                        parsedParams[key.toUpperCase()] = parameterValue;
                }
                parameters[name] = parsedParams;
            }
        }
    }
    return events;
}
export function inRange(event, from, to) {
    const start = new Date(event.start);
    return Number.isNaN(start.valueOf()) || (start < to && new Date(event.end) > from);
}
