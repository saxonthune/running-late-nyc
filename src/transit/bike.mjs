export function dockStatus(index, snapshot, now) {
  if (!index || !snapshot || Math.abs(now - snapshot.asOf) > 180000)
    return null;
  const status = new Map(snapshot.stations.map((d) => [d.stationId, d]));
  return {
    asOf: snapshot.asOf,
    stations: index.stations
      .filter((d) => status.has(d.stationId))
      .map((d) => ({
        ...d,
        ...status.get(d.stationId),
        point: [d.lon, d.lat],
      })),
  };
}

export function bikeCalibration(data) {
  const ids = new Map(data.ids.map((id, i) => [id, i]));
  return (from, to, path) => {
    const pair = data.pairs[ids.get(from)]?.find(
      (row) => row[0] === ids.get(to),
    );
    if (!pair) return { path, basis: "routed cycling estimate" };
    return {
      path: { ...path, durationMs: pair[1] * 1000 },
      basis: "historical e-bike median",
      samples: pair[2],
    };
  };
}
