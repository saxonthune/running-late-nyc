import assert from 'node:assert/strict';
import test from 'node:test';
import { selectAddressTrains, selectMapTrain } from './train-selection.mjs';

const destination = { lat: 40.74, lon: -73.98 };
const train = {
  tripKey: '2026-11-26/F/001',
  calls: [
    { sequence: 1, stopId: 'A', arrival: 100, canAlight: true },
    { sequence: 2, stopId: 'B', arrival: 200, canAlight: false },
    { sequence: 3, stopId: 'A', arrival: 300, canAlight: true },
  ],
};

test('a map tap and a reachable boarding resolve to the same remaining visit', () => {
  const selected = selectMapTrain(destination, train, 101);
  const [fromAddress] = selectAddressTrains(destination, [{ train, boardingSequence: 1 }]);
  assert.deepEqual(fromAddress, selected);
  assert.deepEqual(selected.remainingCalls.map(call => call.sequence), [3]);
});

test('two reachable trains on the same line remain separate candidates', () => {
  const later = { ...train, tripKey: '2026-11-26/F/002' };
  const results = selectAddressTrains(destination, [train, later].map(train => ({ train, boardingSequence: 1 })));
  assert.deepEqual(results.map(result => result.tripKey), [train.tripKey, later.tripKey]);
});

test('empty searches, expired predictions and invalid boarding references are distinct', () => {
  assert.deepEqual(selectAddressTrains(destination, []), []);
  assert.deepEqual(selectMapTrain(destination, train, 301).remainingCalls, []);
  assert.throws(() => selectAddressTrains(destination, [{ train, boardingSequence: 9 }]), RangeError);
});
