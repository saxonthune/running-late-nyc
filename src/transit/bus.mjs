export class BusLookupError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}
export async function readJSON(path) {
  const response = await fetch(path, { signal: AbortSignal.timeout(15000) });
  if (!response.ok)
    throw new BusLookupError(
      "Data request failed (" + response.status + ")",
      response.status,
    );
  return response.json();
}

export async function busNetwork(after, read = readJSON) {
  const release = await read(
    "/api/bus/network?" + new URLSearchParams({ after }),
  );
  if (
    release.schemaVersion !== 1 ||
    !release.networkVersion ||
    !release.stopsUrl.startsWith("/bus-data/" + release.networkVersion + "/")
  )
    throw new BusLookupError("Unsupported bus network");
  return { ...release, curbs: await read(release.stopsUrl) };
}

export async function departures(
  networkVersion,
  stopId,
  after,
  until,
  read = readJSON,
) {
  // A 409 invalidates every page in the calculation. Retry the same network pin once.
  for (let attempt = 0; attempt < 2; attempt++) {
    const params = new URLSearchParams({
      networkVersion,
      stopId,
      after,
      until,
      limit: "100",
    });
    const rows = [],
      cursors = new Set();
    let asOf;
    try {
      for (;;) {
        const page = await read("/api/bus/departures?" + params);
        if (
          page.schemaVersion !== 1 ||
          page.networkVersion !== networkVersion ||
          (asOf !== undefined && asOf !== page.asOf)
        )
          throw new BusLookupError("Bus release or observation changed");
        asOf = page.asOf;
        for (const row of page.departures) {
          if (
            row.boarding.stopId !== stopId ||
            row.boarding.time < after ||
            row.boarding.time >= until
          )
            continue;
          const downstream = row.downstream.filter(
            (c) =>
              c.canAlight &&
              c.sequence > row.boarding.sequence &&
              c.time >= row.boarding.time,
          );
          if (downstream.length) rows.push({ ...row, downstream, asOf });
        }
        if (page.nextCursor === null) return rows;
        if (!page.nextCursor || cursors.has(page.nextCursor))
          throw new BusLookupError("Invalid bus cursor");
        cursors.add(page.nextCursor);
        params.set("cursor", page.nextCursor);
      }
    } catch (err) {
      if (attempt || err.status !== 409) throw err;
    }
  }
}
