// An illustrative journey from the same onboard position. Times use the service day's clock.
const train = [-73.9981, 40.73025];
const fourteenth = [-73.9961, 40.73743];
const twentythird = [-73.99265, 40.74295];
const door = [-73.9823, 40.73795];
const onTrain = [train, [-73.999, 40.7334], fourteenth];
const ride = (to, end, points) => ({
  mode: "subway",
  label: "F train",
  from: "On board",
  to,
  start: "08:40",
  end,
  points,
});
export const corridor = {
  destination: { name: "202 E 23rd St", point: door },
  origin: train,
  // The visible corridor continues past every example exit.
  trainLine: {
    label: "F",
    color: "#bc633e",
    points: [...onTrain, twentythird, [-73.9878, 40.7497]],
    stops: [
      { name: "W 4 St", point: train },
      { name: "14 St", point: fourteenth },
      { name: "23 St", point: twentythird },
      { name: "34 St", point: [-73.9878, 40.7497] },
    ],
  },
  referenceItineraryId: "walk",
  itineraries: [
    {
      id: "bike",
      labelPoint: [-73.9903, 40.7346],
      name: "Bike from 14 St",
      legs: [
        ride("14 St", "08:45", onTrain),
        {
          mode: "walk",
          label: "Walk to dock",
          from: "14 St",
          to: "6 Av dock",
          start: "08:45",
          end: "08:47",
          points: [fourteenth, [-73.99455, 40.73679]],
        },
        {
          mode: "bike",
          label: "Citi Bike",
          from: "6 Av dock",
          to: "East 23 St dock",
          start: "08:47",
          end: "08:56",
          points: [
            [-73.99455, 40.73679],
            [-73.9898, 40.7348],
            [-73.9867, 40.7398],
            [-73.9837, 40.7385],
          ],
        },
        {
          mode: "walk",
          label: "Walk",
          from: "East 23 St dock",
          to: "Destination",
          start: "08:56",
          end: "08:58",
          points: [[-73.9837, 40.7385], door],
        },
      ],
    },
    {
      id: "walk",
      labelPoint: [-73.9907, 40.7443],
      name: "Walk from 23 St",
      legs: [
        ride("23 St", "08:48", [...onTrain, twentythird]),
        {
          mode: "walk",
          label: "Walk",
          from: "23 St",
          to: "Destination",
          start: "08:48",
          end: "09:01",
          points: [twentythird, door],
        },
      ],
    },
    {
      id: "bus",
      labelPoint: [-73.9861, 40.7407],
      name: "Bus from 23 St",
      legs: [
        ride("23 St", "08:48", [...onTrain, twentythird]),
        {
          mode: "walk",
          label: "Walk to stop",
          from: "23 St",
          to: "6 Av bus stop",
          start: "08:48",
          end: "08:51",
          points: [twentythird, [-73.9915, 40.74244]],
        },
        {
          mode: "bus",
          label: "M23 bus",
          from: "6 Av bus stop",
          to: "3 Av bus stop",
          start: "08:54",
          end: "09:00",
          points: [
            [-73.9915, 40.74244],
            [-73.9829, 40.73821],
          ],
        },
        {
          mode: "walk",
          label: "Walk",
          from: "3 Av bus stop",
          to: "Destination",
          start: "09:00",
          end: "09:02",
          points: [[-73.9829, 40.73821], door],
        },
      ],
    },
    {
      id: "car",
      labelPoint: [-73.9899, 40.7366],
      name: "Car from 14 St",
      legs: [
        ride("14 St", "08:45", onTrain),
        {
          mode: "walk",
          label: "Walk to pickup",
          from: "14 St",
          to: "Pickup curb",
          start: "08:45",
          end: "08:48",
          points: [fourteenth, [-73.9944, 40.7367]],
        },
        {
          mode: "car",
          label: "Car estimate",
          from: "Pickup curb",
          to: "Drop-off",
          start: "08:51",
          end: "08:59",
          latestEnd: "09:06",
          points: [
            [-73.9944, 40.7367],
            [-73.9868, 40.7335],
            [-73.9834, 40.7384],
          ],
        },
        {
          mode: "walk",
          label: "Walk",
          from: "Drop-off",
          to: "Destination",
          start: "08:59",
          end: "09:00",
          latestEnd: "09:07",
          points: [[-73.9834, 40.7384], door],
        },
      ],
    },
  ],
};
