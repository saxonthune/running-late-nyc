export function connectionRule(rail, fromTrain, exit, toTrain, boarding) {
  const a = rail.stops[exit.stopId].parent,
    b = rail.stops[boarding.stopId].parent;
  const fromId = fromTrain.tripKey.slice(fromTrain.tripKey.indexOf("/") + 1);
  const toId = toTrain.tripKey.slice(toTrain.tripKey.indexOf("/") + 1);
  const sameVehicle = rail.inSeat?.[fromId]?.some(
    (r) =>
      r.toTripId === toId &&
      (!r.fromStop || r.fromStop === a || r.fromStop === exit.stopId) &&
      (!r.toStop || r.toStop === b || r.toStop === boarding.stopId),
  );
  if (
    sameVehicle &&
    exit.sequence === fromTrain.pattern.at(-1)[1] &&
    boarding.sequence === toTrain.pattern[0][1]
  )
    return { stayAboard: true, seconds: 0 };
  const transfer = rail.transfers[a]?.find(([id]) => id === b);
  return transfer && { stayAboard: false, seconds: transfer[1] };
}
export function inSeatBoardings(rail, train, exit, byStatic) {
  if (exit.sequence !== train.pattern.at(-1)[1]) return [];
  const id = train.tripKey.slice(train.tripKey.indexOf("/") + 1);
  return (rail.inSeat?.[id] ?? []).flatMap((r) =>
    (byStatic.get(r.toTripId) ?? []).flatMap((next) => {
      const call = next.calls[0];
      if (
        !call ||
        call.departure < exit.arrival ||
        call.departure > exit.arrival + 3600000 ||
        !connectionRule(rail, train, exit, next, call)?.stayAboard
      )
        return [];
      return [{ train: next, call }];
    }),
  );
}
