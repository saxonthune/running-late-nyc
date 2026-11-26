// GTFS service seconds start twelve elapsed hours before local noon, including DST days.
const dateFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const noonHour = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  hour: "numeric",
  hourCycle: "h23",
});
const DAY = 86400000;
export const serviceDate = (instant) =>
  dateFormat.format(instant).replaceAll("-", "");

function serviceDay(date) {
  const utc = Date.UTC(
    +date.slice(0, 4),
    +date.slice(4, 6) - 1,
    +date.slice(6),
  );
  const afternoon = utc + 17 * 3600000;
  return {
    date,
    weekday: new Date(utc).getUTCDay(),
    zero: afternoon - Number(noonHour.format(afternoon)) * 3600000,
  };
}

export function timetable(rail, instant) {
  const days = [-1, 0, 1].map((offset) =>
    serviceDay(serviceDate(instant + offset * DAY)),
  );
  const byRaw = new Map();
  const instances = [];
  for (const trip of rail.trips) {
    const [id, routeId, service, headsign, start, pattern, offset, shapeId] =
      trip;
    const raw = id.substring(id.indexOf("_") + 1);
    for (const day of days) {
      const calendar = rail.calendars[service];
      const active =
        rail.exceptions[day.date]?.[service] ??
        (calendar &&
          calendar[0] <= day.date &&
          day.date <= calendar[1] &&
          calendar[2][day.weekday]);
      if (!active) continue;
      const first = day.zero + start * 1000;
      const times = rail.offsets[offset];
      const last = first + times.at(-1)[1] * 1000;
      // The planner searches a three-hour window. A late live train can still join.
      if (last < instant - 3 * 3600000 || first > instant + 3 * 3600000)
        continue;
      const instance = {
        tripKey: day.date + "/" + id,
        serviceDate: day.date,
        raw,
        routeId,
        headsign,
        first,
        shapeId,
        pattern: rail.patterns[pattern],
        times,
      };
      instances.push(instance);
      if (!byRaw.has(raw)) byRaw.set(raw, []);
      byRaw.get(raw).push(instance);
    }
  }
  return { byRaw, instances };
}

export function scheduledCalls(instance) {
  return instance.pattern.map(([stopId, sequence, canBoard, canAlight], i) => ({
    stopId,
    sequence,
    canBoard,
    canAlight,
    basis: "scheduled",
    arrival: instance.first + instance.times[i][0] * 1000,
    departure: instance.first + instance.times[i][1] * 1000,
  }));
}

// Compare the earliest and latest order-preserving embeddings. A visit is
// identifiable only if both agree, including where a platform appears twice.
function align(pattern, ids, reverse) {
  const indices = [];
  let i = reverse ? pattern.length - 1 : 0;
  const step = reverse ? -1 : 1;
  for (const id of reverse ? ids.toReversed() : ids) {
    while (pattern[i] && pattern[i][0] !== id) i += step;
    if (!pattern[i]) return null;
    indices.push(i);
    i += step;
  }
  return reverse ? indices.reverse() : indices;
}

export function joinTrain(table, trip, asOf) {
  const events = trip.predictedStops ?? trip.upcoming;
  const ids = [trip.lastKnownStop.stopId, ...events.map((e) => e.stopId)];
  const matches = [];
  for (const instance of table.byRaw.get(trip.tripId) ?? []) {
    if (instance.routeId !== trip.routeId || !ids[0].endsWith(trip.direction))
      continue;
    const indices = align(instance.pattern, ids, false);
    if (!indices) continue;
    const latest = align(instance.pattern, ids, true);
    if (indices.some((value, i) => value !== latest[i]))
      return { status: "ambiguous" };
    const scheduled = scheduledCalls(instance);
    const calls = events.map((event, i) => ({
      ...scheduled[indices[i + 1]],
      arrival: event.arrival,
      departure: event.departure ?? event.arrival,
      basis: "predicted",
      observedAt: asOf,
    }));
    matches.push({
      ...instance,
      direction: trip.direction,
      calls,
      observedAt: asOf,
      lastKnownStop: {
        ...trip.lastKnownStop,
        sequence: scheduled[indices[0]].sequence,
      },
      status: trip.status,
    });
  }
  if (matches.length === 1) return { status: "matched", train: matches[0] };
  return { status: matches.length ? "ambiguous" : "missing" };
}
