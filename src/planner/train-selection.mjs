// Both adapters receive resolved destinations and ordered calls from the same
// network release. Sequence identifies a visit even when a trip repeats a stop.
function selectTrain(destination, train, remainingCalls) {
  return { destination, tripKey: train.tripKey, remainingCalls };
}

export function selectMapTrain(destination, tappedTrain, now) {
  // The map adapter supplies the tapped instance's upcoming alightable calls.
  const remaining = tappedTrain.calls.filter(call => call.arrival >= now && call.canAlight);
  return selectTrain(destination, tappedTrain, remaining);
}

export function selectAddressTrains(destination, options) {
  // Each option is a reachable boarding supplied by timetable search.
  return options.map(({ train, boardingSequence }) => {
    if (!train.calls.some(call => call.sequence === boardingSequence)) {
      throw new RangeError('Boarding sequence missing from trip');
    }
    const remaining = train.calls.filter(call => call.sequence > boardingSequence && call.canAlight);
    return selectTrain(destination, train, remaining);
  });
}
