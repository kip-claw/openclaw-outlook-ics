import { Type } from "typebox";
import { defineToolPlugin } from "openclaw/plugin-sdk/tool-plugin";
import { resolveRequiredConfiguredSecretRefInputString } from "openclaw/plugin-sdk/secret-input-runtime";
import { formatInTimeZone, inRange, parseEvents, resolveTimeZone } from "./ics.js";
export default defineToolPlugin({
    id: "outlook-ics-collector",
    name: "Outlook ICS Collector",
    description: "Read a protected Outlook ICS calendar feed.",
    configSchema: Type.Object({
        calendarUrl: Type.Union([
            Type.String({ description: "Outlook ICS feed URL." }),
            Type.Object({
                source: Type.String(),
                provider: Type.String(),
                id: Type.String(),
            }, { additionalProperties: false }),
        ], { description: "Outlook ICS feed URL or protected SecretRef." }),
        outputTimeZone: Type.Optional(Type.String({ description: "IANA timezone for returned timestamps; defaults to UTC." })),
    }),
    tools: (tool) => [
        tool({
            name: "outlook_calendar_events",
            label: "Outlook Calendar Events",
            description: "Fetch read-only events from the configured Outlook calendar feed.",
            parameters: Type.Object({
                from: Type.Optional(Type.String({ description: "ISO date/time lower bound; defaults to now." })),
                to: Type.Optional(Type.String({ description: "ISO date/time upper bound; defaults to 30 days from now." })),
            }),
            outputSchema: Type.Object({
                source: Type.Literal("Outlook ICS"),
                events: Type.Array(Type.Object({
                    uid: Type.String(),
                    summary: Type.String(),
                    start: Type.String(),
                    end: Type.String(),
                    rawStart: Type.Optional(Type.String()),
                    rawEnd: Type.Optional(Type.String()),
                    timeZone: Type.Optional(Type.String()),
                    location: Type.Optional(Type.String()),
                    allDay: Type.Boolean(),
                })),
            }, { additionalProperties: false }),
            async execute({ from, to }, config, context) {
                context.signal?.throwIfAborted();
                const lower = from ? new Date(from) : new Date();
                const upper = to ? new Date(to) : new Date(lower.getTime() + 30 * 24 * 60 * 60 * 1000);
                if (Number.isNaN(lower.valueOf()) || Number.isNaN(upper.valueOf()) || upper <= lower) {
                    throw new Error("Invalid calendar date range");
                }
                const calendarUrl = typeof config.calendarUrl === "string"
                    ? config.calendarUrl
                    : await resolveRequiredConfiguredSecretRefInputString({
                        config: context.api.config,
                        env: process.env,
                        value: config.calendarUrl,
                        path: 'plugins.entries["outlook-ics-collector"].config.calendarUrl',
                    });
                if (!calendarUrl)
                    throw new Error("Outlook calendar URL is not configured");
                const response = await fetch(calendarUrl, { signal: context.signal });
                if (!response.ok)
                    throw new Error(`Outlook calendar feed returned HTTP ${response.status}`);
                const outputTimeZone = resolveTimeZone(config.outputTimeZone ?? "UTC");
                const events = parseEvents(await response.text())
                    .filter((event) => inRange(event, lower, upper))
                    .map((event) => ({
                    ...event,
                    start: formatInTimeZone(event.start, outputTimeZone),
                    end: formatInTimeZone(event.end, outputTimeZone),
                    timeZone: outputTimeZone,
                }))
                    .sort((a, b) => a.start.localeCompare(b.start));
                return { source: "Outlook ICS", events };
            },
        }),
    ],
});
