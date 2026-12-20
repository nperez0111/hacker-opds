/** Accept the host-zone aliases and UTC offsets supported by EDITION_TZ. */
export function timeZone(zone: string): string {
  if (/^(local|system)$/i.test(zone)) return Temporal.Now.timeZoneId();
  const offset = /^utc([+-])(\d{1,2})(?::(\d{2}))?$/i.exec(zone);
  if (!offset) return zone;
  const [, sign, hours, minutes = "00"] = offset;
  return `${sign}${hours!.padStart(2, "0")}:${minutes}`;
}

export function zonedDate(date: string, zone: string): Temporal.ZonedDateTime {
  return Temporal.PlainDate.from(date).toZonedDateTime(timeZone(zone));
}

export function zonedInstant(milliseconds: number, zone: string): Temporal.ZonedDateTime {
  return Temporal.Instant.fromEpochMilliseconds(Math.trunc(milliseconds)).toZonedDateTimeISO(
    timeZone(zone),
  );
}
