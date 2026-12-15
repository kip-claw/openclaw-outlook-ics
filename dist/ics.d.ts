export type CalendarEvent = {
    uid: string;
    summary: string;
    start: string;
    end: string;
    rawStart?: string;
    rawEnd?: string;
    timeZone?: string;
    location?: string;
    allDay: boolean;
};
export declare function unfoldIcs(text: string): string[];
export declare function unescapeIcs(value: string): string;
export declare function resolveTimeZone(tzid: string): string;
export declare function formatInTimeZone(iso: string, timeZone: string): string;
export declare function parseDate(raw: string, tzid?: string): {
    iso: string;
    allDay: boolean;
};
export declare function parseEvents(text: string): CalendarEvent[];
export declare function inRange(event: CalendarEvent, from: Date, to: Date): boolean;
