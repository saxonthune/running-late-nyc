// The replay covers a single morning. Live adapters will supply absolute instants.
function clockMinutes(clock) {
  const [hours, minutes] = clock.split(":").map(Number);
  return hours * 60 + minutes;
}

function relative(minutes) {
  if (minutes === 0) return "Same arrival";
  return Math.abs(minutes) + " min " + (minutes < 0 ? "earlier" : "later");
}

export function summarize(itinerary, reference) {
  const last = itinerary.legs.at(-1);
  const arrival = clockMinutes(last.end);
  const latest = clockMinutes(last.latestEnd ?? last.end);
  const start = clockMinutes(itinerary.legs[0].start);
  const summary = {
    arrival: last.end.replace(/^0/, ""),
    minutes: String(arrival - start),
    comparison: "",
  };
  if (latest !== arrival) {
    summary.arrival += "–" + last.latestEnd.replace(/^0/, "");
    summary.minutes += "–" + (latest - start);
  }
  if (reference) {
    const ref = reference.legs.at(-1);
    const low = arrival - clockMinutes(ref.latestEnd ?? ref.end);
    const high = latest - clockMinutes(ref.end);
    summary.comparison =
      itinerary.id === reference.id
        ? "Reference"
        : low === high
          ? relative(low)
          : relative(low) + " to " + relative(high);
  }
  return summary;
}
