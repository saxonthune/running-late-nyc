// The design sample uses local clock strings. Rider calculations use epoch milliseconds.
function clockMinutes(clock) {
  if (typeof clock === "number") return clock / 60000;
  const [hours, minutes] = clock.split(":").map(Number);
  return hours * 60 + minutes;
}

function relative(minutes) {
  if (minutes === 0) return "Same arrival";
  return Math.abs(minutes) + " min " + (minutes < 0 ? "earlier" : "later");
}

const displayClock = (time) =>
  typeof time === "number"
    ? new Intl.DateTimeFormat("en-US", {
        timeZone: "America/New_York",
        hour: "numeric",
        minute: "2-digit",
      }).format(time)
    : time.replace(/^0/, "") + " AM";

export function summarize(itinerary, reference) {
  const last = itinerary.legs.at(-1);
  const arrival = clockMinutes(last.end);
  const latest = clockMinutes(last.latestEnd ?? last.end);
  const start = clockMinutes(itinerary.legs[0].start);
  const summary = {
    arrival: displayClock(last.end),
    minutes: String(Math.round(arrival - start)),
    comparison: "",
  };
  if (latest !== arrival) {
    summary.arrival += "–" + displayClock(last.latestEnd);
    summary.minutes += "–" + Math.round(latest - start);
  }
  if (reference) {
    const ref = reference.legs.at(-1);
    const low = Math.round(arrival - clockMinutes(ref.latestEnd ?? ref.end));
    const high = Math.round(latest - clockMinutes(ref.end));
    summary.comparison =
      itinerary.id === reference.id
        ? "Reference"
        : low === high
          ? relative(low)
          : relative(low) + " to " + relative(high);
  }
  return summary;
}
