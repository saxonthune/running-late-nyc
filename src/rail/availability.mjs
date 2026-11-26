export function availabilityFor(instance, coverage) {
  const route = coverage?.get(instance.routeId);
  if (!route) return {};
  const record = route.records.get(instance.serviceDate + "/" + instance.raw);
  if (record) return record;
  return {
    canceled: instance.first >= route.start && instance.first < route.end,
  };
}
