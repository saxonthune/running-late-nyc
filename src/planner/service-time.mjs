const fmt = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
export const localInput = (instant) => fmt.format(instant).replace(" ", "T");
// Handle both offsets on the fall-back night and reject the spring-forward gap.
export function departureInstant(text, now) {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(text)) return null;
  const utc = Date.parse(text + "Z");
  return (
    [4, 5]
      .map((h) => utc + h * 3600000)
      .find(
        (t) =>
          t >= now - 60000 && t <= now + 24 * 3600000 && localInput(t) === text,
      ) ?? null
  );
}
