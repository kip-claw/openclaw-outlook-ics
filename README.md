# openclaw-outlook-ics

An [OpenClaw](https://openclaw.ai) tool plugin that reads events from an Outlook calendar published as an ICS feed. It is read-only, and the feed URL is kept as a SecretRef so it never appears in your config file or logs.

It adds one tool, `outlook_calendar_events`, which returns events in a date window with times in the time zone you choose.

## Install

```bash
openclaw plugins install git:kip-claw/openclaw-outlook-ics
```

Or, to work on a local checkout:

```bash
git clone https://github.com/kip-claw/openclaw-outlook-ics
cd openclaw-outlook-ics && npm install && npm run build
openclaw plugins install --link .
```

## Get an ICS feed

In Outlook on the web, open **Settings → Calendar → Shared calendars**, publish a calendar, and copy the **ICS** link. Treat that link like a password: anyone who has it can read the calendar. Your organization may block publishing.

## Configure

Put the URL in a secret provider and reference it. Plain strings also work, but a SecretRef keeps the URL out of `openclaw.json`:

```json5
{
  plugins: {
    entries: {
      "outlook-ics-collector": {
        enabled: true,
        config: {
          calendarUrl: { source: "env", provider: "default", id: "OUTLOOK_ICS_URL" },
          outputTimeZone: "America/New_York", // optional, defaults to UTC
        },
      },
    },
  },
}
```

If the agent can't see the tool after you enable the plugin, add `outlook_calendar_events` to that agent's `tools.alsoAllow`.

## The tool

`outlook_calendar_events` takes two optional ISO date-times:

- `from`: start of the window. Defaults to now.
- `to`: end of the window. Defaults to 30 days after `from`.

It returns `{ source: "Outlook ICS", events: [...] }`. Each event has `uid`, `summary`, `start`, `end`, `timeZone`, `allDay` and, when present, `location`. Times carry the UTC offset for `outputTimeZone`. Events that overlap the window are included, sorted by start.

Things to know:

- Outlook sends the generic title `Busy` for events on a shared calendar that hide details. The plugin returns what the feed contains.
- Windows time zone names such as `Eastern Standard Time` are mapped to IANA names. An unknown zone falls back to UTC.
- Recurring events (`RRULE`) are not expanded. Only the events written in the feed are returned.

## Develop

```bash
npm install
npm run build       # compile to dist/ (dist/ is committed so git installs work without a build step)
npm test            # unit tests for the ICS parsing
npm run plugin:validate
```

## License

MIT
