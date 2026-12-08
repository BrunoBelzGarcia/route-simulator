(function (root) {
  'use strict';

  const turf = typeof module === 'object' ? require('./vendor/turf.js') : root.turf;
  const radians = Math.PI / 180;
  const longitudeDelta = (a, b) => ((b - a + 540) % 360) - 180;
  const longitude = value => ((value + 540) % 360) - 180;
  const geo = ([lat, lon]) => [lon, lat];
  const usable = value => Number.isFinite(value) && value > 0;

  function phoneCoordinates(input) {
    let value = input.trim();
    const link = value.match(/https:\/\/[^\s<>]+/i);
    if (link) {
      let url;
      try { url = new URL(link[0]); }
      catch { return null; }
      if (url.hostname !== 'maps.apple.com') return null;
      value = url.searchParams.get('coordinate') || url.searchParams.get('ll') || '';
    }
    value = value.replaceAll('−', '-').trim();
    const decimal = value.match(/^([+-]?\d+(?:\.\d+)?)\s*[,;\s]\s*([+-]?\d+(?:\.\d+)?)$/);
    const cardinal = value.match(/^(\d+(?:[.,]\d+)?)\s*°?\s*([NS])\s*[,;\s]*\s*(\d+(?:[.,]\d+)?)\s*°?\s*([EW])$/i);
    let lat;
    let lon;
    if (decimal) {
      lat = Number(decimal[1]);
      lon = Number(decimal[2]);
    } else if (cardinal) {
      lat = Number(cardinal[1].replace(',', '.')) * (cardinal[2].toUpperCase() === 'S' ? -1 : 1);
      lon = Number(cardinal[3].replace(',', '.')) * (cardinal[4].toUpperCase() === 'W' ? -1 : 1);
    }
    return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
  }

  function distance(a, b) {
    return turf.distance(geo(a), geo(b), { units: 'meters' });
  }

  function bearing(a, b) {
    const from = a[0] * radians;
    const to = b[0] * radians;
    const lon = longitudeDelta(a[1], b[1]) * radians;
    const x = Math.sin(lon) * Math.cos(to);
    const y = Math.cos(from) * Math.sin(to) - Math.sin(from) * Math.cos(to) * Math.cos(lon);
    return (Math.atan2(x, y) / radians + 360) % 360;
  }

  function compile(route) {
    if (!route?.points || route.points.length < 2 || route.points.some(point =>
      !Array.isArray(point) || !Number.isFinite(point[0]) || !Number.isFinite(point[1]) ||
      Math.abs(point[0]) > 90 || Math.abs(point[1]) > 180)) {
      throw new Error('The provider returned invalid road geometry.');
    }
    const edges = route.points.slice(1).map((point, index) => {
      const start = route.points[index];
      return { start, end: point, length: distance(start, point), time: route.seconds?.[index], meters: route.meters?.[index] };
    }).filter(edge => edge.length > 0.001);
    const length = edges.reduce((sum, edge) => sum + edge.length, 0);
    if (!usable(length)) throw new Error('The selected points do not produce a drivable route.');
    const averageSecondsPerMeter = usable(route.duration) ? route.duration / length : 1 / 11.11;
    let duration = 0;
    let totalMeters = 0;
    for (const edge of edges) {
      edge.time = usable(edge.time) ? edge.time : edge.length * averageSecondsPerMeter;
      edge.meters = usable(edge.meters) ? edge.meters : edge.length;
      duration += edge.time;
      totalMeters += edge.meters;
    }
    const timeFactor = usable(route.duration) ? route.duration / duration : 1;
    const distanceFactor = usable(route.distance) ? route.distance / totalMeters : 1;
    let elapsed = 0;
    let meters = 0;
    for (const edge of edges) {
      edge.startTime = elapsed;
      edge.startDistance = meters;
      edge.time *= timeFactor;
      edge.meters *= distanceFactor;
      edge.heading = bearing(edge.start, edge.end);
      edge.line = turf.lineString([geo(edge.start), geo(edge.end)]);
      edge.endTime = elapsed += edge.time;
      meters += edge.meters;
    }
    return { edges, duration: elapsed, distance: meters };
  }

  function at(timeline, seconds) {
    const elapsed = Math.min(timeline.duration, Math.max(0, seconds));
    let left = 0;
    let right = timeline.edges.length - 1;
    while (left < right) {
      const middle = (left + right) >>> 1;
      if (timeline.edges[middle].endTime > elapsed) right = middle;
      else left = middle + 1;
    }
    const edge = timeline.edges[left];
    const ratio = Math.min(1, (elapsed - edge.startTime) / edge.time);
    const [lon, lat] = turf.along(edge.line, edge.length * ratio, { units: 'meters' }).geometry.coordinates;
    return {
      point: [lat, longitude(lon)],
      heading: edge.heading,
      speed: elapsed < timeline.duration ? edge.meters / edge.time : 0,
      remaining: Math.max(0, timeline.distance - edge.startDistance - edge.meters * ratio),
      eta: timeline.duration - elapsed,
      segment: left,
      fraction: ratio
    };
  }

  function fromOsrm(payload) {
    const response = payload?.routes?.[0];
    if (payload?.code !== 'Ok' || !response?.geometry?.coordinates?.length) {
      throw new Error('OSRM could not find a driving route between these waypoints.');
    }
    const points = response.geometry.coordinates.map(geo);
    const seconds = [];
    const meters = [];
    const instructions = [];
    function append(values, target, total) {
      const raw = values?.reduce((sum, value) => sum + value, 0);
      if (usable(raw) && usable(total)) target.push(...values.map(value => value * total / raw));
    }
    for (const leg of response.legs || []) {
      append(leg.annotation?.duration, seconds, leg.duration);
      append(leg.annotation?.distance, meters, leg.distance);
      for (const step of leg.steps || []) {
        const { type, modifier, exit } = step.maneuver;
        const road = step.name || step.ref;
        const onto = road ? ' onto ' + road : '';
        const direction = modifier ? modifier.replace('uturn', 'back') : '';
        const phrases = {
          depart: road ? 'Start on ' + road : 'Start driving',
          arrive: 'Arrive at the waypoint',
          turn: 'Turn ' + direction + onto,
          'end of road': 'Turn ' + direction + onto,
          fork: 'Keep ' + direction + onto,
          merge: 'Merge ' + direction + onto,
          'on ramp': 'Take the ramp' + onto,
          'off ramp': 'Take the exit' + onto
        };
        const turn = exit ? 'Take exit ' + exit + ' at the roundabout' + onto : null;
        instructions.push({ text: turn || phrases[type] || (road ? 'Continue on ' + road : 'Continue'), meters: step.distance });
      }
    }
    const hasTiming = seconds.length === points.length - 1;
    return {
      points, seconds: hasTiming ? seconds : [],
      meters: meters.length === points.length - 1 ? meters : [],
      instructions, duration: response.duration, distance: response.distance,
      timing: hasTiming ? 'Road segment timing' : 'Estimated timing'
    };
  }

  function player(duration, now = () => performance.now()) {
    let state = 'ready';
    let elapsed = 0;
    let rate = 1;
    let tick = now();

    function update() {
      const current = now();
      if (state === 'playing') {
        elapsed = Math.min(duration, elapsed + (current - tick) * rate / 1000);
        if (elapsed >= duration) state = 'finished';
      }
      tick = current;
      return { elapsed, state, rate };
    }

    return {
      update,
      play() {
        update();
        if (elapsed >= duration) elapsed = 0;
        state = 'playing';
      },
      pause() {
        update();
        if (state === 'playing') state = 'paused';
      },
      seek(value) {
        update();
        elapsed = Math.max(0, Math.min(duration, value));
        if (elapsed === duration) state = 'finished';
        else if (state !== 'playing') state = 'paused';
      },
      restart() {
        update();
        elapsed = 0;
        state = 'playing';
      },
      stop() {
        elapsed = 0;
        state = 'ready';
        tick = now();
      },
      speed(value) {
        update();
        if ([1, 2, 5].includes(value)) rate = value;
      }
    };
  }

  function waypoint(point, timestamp) {
    const roundedLongitude = point[1].toFixed(8);
    const lon = Number(roundedLongitude) === 180 ? '-180.00000000' : roundedLongitude;
    const start = '  <wpt lat="' + point[0].toFixed(8) + '" lon="' + lon + '"';
    if (timestamp === undefined) return start + ' />';
    return start + '><time>' + new Date(timestamp).toISOString() + '</time></wpt>';
  }

  function gpxFile(waypoints) {
    return '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<gpx xmlns="http://www.topografix.com/GPX/1/1" version="1.1" creator="Route Simulator">\n' +
      waypoints.join('\n') + '\n</gpx>\n';
  }

  function gpx(timeline, start = Date.UTC(2026, 0, 1)) {
    let previous = 0;
    const waypoints = [waypoint(timeline.edges[0].start, start)];
    for (const edge of timeline.edges) {
      previous = Math.max(previous + 1, Math.round(edge.endTime * 1000));
      waypoints.push(waypoint(edge.end, start + previous));
    }
    return gpxFile(waypoints);
  }

  function fixedGpx(point) {
    return gpxFile([waypoint(point)]);
  }

  function atDrivingSpeed(timeline, kmh) {
    let duration = 0;
    const edges = timeline.edges.map(edge => {
      const startTime = duration;
      const time = edge.meters / (kmh / 3.6);
      duration += time;
      return { ...edge, startTime, time, endTime: duration };
    });
    return { edges, duration, distance: timeline.distance };
  }

  const api = { distance, bearing, compile, at, atDrivingSpeed, fromOsrm, player, gpx, fixedGpx, phoneCoordinates };
  if (typeof module === 'object') module.exports = api;
  else root.RouteCore = api;
})(typeof window === 'undefined' ? globalThis : window);
