const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const core = require('./assets/core.js');

const turn = { points: [[0, 0], [0, .001], [.001, .001]], seconds: [5, 20], meters: [100, 100] };
const timeline = core.compile(turn);
const near = (a, b, within = 1e-8) => assert.ok(Math.abs(a - b) <= within, a + ' differs from ' + b);

test('uses road vertices, segment times, headings, and remaining distance', () => {
  const before = core.at(timeline, 2.5);
  near(before.point[0], 0);
  near(before.point[1], .0005);
  near(before.speed, 20);
  near(before.heading, 90);
  near(before.remaining, 150);
  const corner = core.at(timeline, 5);
  near(corner.point[0], 0);
  near(corner.point[1], .001);
  near(corner.heading, 0);
  const after = core.at(timeline, 15);
  near(after.point[0], .0005);
  near(after.point[1], .001);
  near(after.speed, 5);
  near(after.eta, 10);
  near(core.at(timeline, 60).speed, 0);
  near(core.at(timeline, 60).remaining, 0);
});

test('uses the short longitude span across the antimeridian', () => {
  const data = core.compile({ points: [[0, 179.9], [0, -179.9]], duration: 100 });
  near(Math.abs(core.at(data, 50).point[1]), 180);
});

test('OSRM annotations preserve road segment timing and distance across legs', () => {
  const result = core.fromOsrm({ code: 'Ok', routes: [{
    geometry: { type: 'LineString', coordinates: [[0, 0], [.001, 0], [.001, .001], [.002, .001]] },
    duration: 45, distance: 300, legs: [
      { duration: 25, distance: 200, annotation: { duration: [4, 16], distance: [100, 100] },
        steps: [{ maneuver: { type: 'depart' } }, { maneuver: { type: 'turn', modifier: 'left' } }] },
      { duration: 20, distance: 100, annotation: { duration: [20], distance: [100] } }
    ]
  }] });
  assert.equal(result.points.length, 4);
  assert.deepEqual(result.seconds, [5, 20, 20]);
  assert.equal(result.instructions[1].text, 'Turn left');
  assert.equal(core.compile(result).duration, 45);
  assert.throws(() => core.fromOsrm({ code: 'NoRoute' }), /could not find/);
});

test('estimates timing from distance when the provider has no segment times', () => {
  const data = core.compile({ points: [[0, 0], [0, .001], [0, .003]], duration: 30 });
  near(data.edges[0].time, 10);
  near(data.edges[1].time, 20);
});

test('pause freezes elapsed time and resume preserves the position', () => {
  let time = 0;
  const player = core.player(20, () => time);
  player.play();
  time = 1250;
  player.pause();
  time = 9000;
  assert.deepEqual(player.update(), { state: 'paused', elapsed: 1.25, rate: 1 });
  player.play();
  time = 10000;
  near(player.update().elapsed, 2.25);
});

test('supports exact 1×, 2× and 5× playback, seeking, restart, stop and arrival', () => {
  let time = 0;
  const player = core.player(20, () => time);
  player.play();
  for (const rate of [1, 2, 5]) {
    const prior = player.update().elapsed;
    player.speed(rate);
    time += 1000;
    near(player.update().elapsed - prior, rate);
  }
  player.seek(17);
  time += 1000;
  assert.deepEqual(player.update(), { state: 'finished', elapsed: 20, rate: 5 });
  player.restart();
  near(player.update().elapsed, 0);
  assert.equal(player.update().state, 'playing');
  player.stop();
  assert.deepEqual(player.update(), { state: 'ready', elapsed: 0, rate: 5 });
});

test('GPX uses ordered waypoint elements with the route times and keeps the turn', () => {
  const gpx = core.gpx(timeline);
  assert.match(gpx, /<gpx xmlns="http:\/\/www\.topografix\.com\/GPX\/1\/1" version="1\.1"/);
  assert.doesNotMatch(gpx, /<(trk|rte)[ >]/);
  const waypoints = [...gpx.matchAll(/<wpt lat="([^"]+)" lon="([^"]+)"><time>([^<]+)/g)];
  assert.equal(waypoints.length, turn.points.length);
  assert.deepEqual(waypoints.map(point => point.slice(1, 3).map(Number)), turn.points);
  const times = waypoints.map(point => Date.parse(point[3]));
  assert.deepEqual(times.map(time => time - times[0]), [0, 5000, 25000]);
});

test('all bundled drives compile against their OSRM distance and duration', () => {
  const filename = require('node:path').join(__dirname, 'assets', 'samples.js');
  const context = { window: {} };
  vm.runInNewContext(fs.readFileSync(filename, 'utf8'), context);
  assert.equal(context.window.SAMPLES.length, 3);
  for (const sample of context.window.SAMPLES) {
    const data = core.compile(sample.route);
    near(data.duration, sample.route.duration);
    near(data.distance, sample.route.distance, 1e-6);
    assert.ok(data.edges.length > 100);
  }
});

test('fixed-location GPX contains one untimed waypoint and no route or track', () => {
  const gpx = core.fixedGpx([37.3317, -122.0301]);
  assert.deepEqual([...gpx.matchAll(/<wpt\b[^>]+>/g)].map(match => match[0]),
    ['<wpt lat="37.33170000" lon="-122.03010000" />']);
  assert.doesNotMatch(gpx, /<(time|rte|trk)\b/);
  assert.match(core.fixedGpx([0, 180]), /lon="-180.00000000"/);
});

test('imports an iPhone Maps pin link or copied coordinates', () => {
  const point = { lat: 37.3317, lon: -122.0301 };
  for (const text of [
    '37.3317, -122.0301',
    '37.3317° N, 122.0301° W',
    '37,3317° N 122,0301° W',
    'My location https://maps.apple.com/?ll=37.3317%2C-122.0301',
    'https://maps.apple.com/place?coordinate=37.3317,-122.0301'
  ]) assert.deepEqual(core.phoneCoordinates(text), point);
  for (const text of ['91, 0', '0, -181', 'https://maps.apple.com/p/opaque', 'https://example.com/?ll=37,-122']) {
    assert.equal(core.phoneCoordinates(text), null);
  }
});
