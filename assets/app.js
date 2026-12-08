'use strict';

const $ = id => document.getElementById(id);
const core = window.RouteCore;
const samples = window.SAMPLES;
const icons = {
  route: '<circle cx="6" cy="18" r="2"/><circle cx="18" cy="6" r="2"/><path d="M8 18h8a3 3 0 0 0 0-6H8a3 3 0 0 1 0-6h8"/>',
  car: '<path d="m5 10 1.4-4h11.2l1.4 4M4 10h16v7H4zM6 17v2m12-2v2M7 13h2m6 0h2"/>',
  settings: '<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2" fill="white"/><circle cx="15" cy="17" r="2" fill="white"/>',
  star: '<path d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  pin: '<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 0 1 14 0Z"/><circle cx="12" cy="10" r="2"/>',
  locate: '<circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="1.5"/><path d="M12 3v3m0 12v3M3 12h3m12 0h3"/>',
  directions: '<path d="m3 12 9-9 9 9-9 9zM8 14v-3h7m-2-2 2 2-2 2"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.1M4 12h.1M4 18h.1"/>',
  phone: '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 17h2"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',
  fit: '<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/><circle cx="12" cy="12" r="2"/>',
  download: '<path d="M12 3v12m-4-4 4 4 4-4M5 16v4h14v-4"/>',
  play: '<path d="m9 5 11 7-11 7z" fill="currentColor"/>',
  pause: '<path d="M8 5v14m8-14v14" stroke-width="3"/>',
  restart: '<path d="M4 4v6h6m-6 0a8 8 0 1 1 1 8"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="1" fill="currentColor"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  search: '<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 4.5 4.5"/>',
  more: '<path d="M5 12h.1m7 0h.1m7 0h.1" stroke-width="3"/>',
  arrow: '<path d="m9 6 6 6-6 6"/>',
  park: '<path d="m12 3 5 6h-3l5 6H5l5-6H7zm0 12v5"/>',
  ocean: '<path d="M3 8c3 0 3-3 6-3s3 3 6 3 3-3 6-3M3 14c3 0 3-3 6-3s3 3 6 3 3-3 6-3M3 20c3 0 3-3 6-3s3 3 6 3 3-3 6-3"/>',
  bridge: '<path d="M3 15h18M7 20V5m10 15V5M3 13c2 0 4-2 4-6 1 6 9 6 10 0 0 4 2 6 4 6"/>',
  navigation: '<path d="m12 3 6 16-6-4-6 4z"/>'
};

function icon(name) {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + icons[name] + '</svg>';
}

document.querySelectorAll('[data-icon]').forEach(node => { node.innerHTML = icon(node.dataset.icon); });

function node(tag, className, label) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (label !== undefined) el.textContent = label;
  return el;
}

function button(symbol, label, action) {
  const el = node('button', 'icon-button');
  el.type = 'button';
  el.innerHTML = icon(symbol);
  el.title = label;
  el.setAttribute('aria-label', label);
  el.addEventListener('click', action);
  return el;
}

function loadLocal(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
  catch { return fallback; }
}

let settings = loadLocal('route.settings', { key: '', tileUrl: '' });
let places = loadLocal('route.places', []);
let routes = loadLocal('route.routes', []);
let fields = [];
let selectedField = 0;
let pinTarget = null;
let pinSequence = false;
let current = null;
let timeline = null;
let roadTimeline = null;
let drivingSpeed = null;
let transport = null;
let rate = 1;
let frame = null;
let marker = null;
let searching = null;
let routing = null;
let nextOsrmRequest = 0;
let providerSerial = 0;
const providerRequests = new Map();
let displayedSpeed = null;
let mapToastTimer = null;
let priorView = null;
let activeTab = 'planner';
let fixedMode = false;
let fixedPlace = null;
let plannerView = null;
const phone = { connected: false, connecting: false, syncing: false, restoring: false, changed: false, message: '' };
const phoneRequests = new Map();
let phoneSerial = 0;
let phoneUpdate = null;
let lastPhonePoint = null;
let lastPhoneTime = 0;
let locationDot = null;
let locationAccuracy = null;

const map = L.map('map', { zoomControl: false, worldCopyJump: true }).setView([0, 0], 2);
L.control.scale({ imperial: false }).addTo(map);
const routeLayer = L.layerGroup().addTo(map);
const pinLayer = L.layerGroup().addTo(map);
const vehicleLayer = L.layerGroup().addTo(map);
const fixedLayer = L.layerGroup();
const osmCredit = '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>';
const routingCredit = '<a href="https://routing.openstreetmap.de/about.html" target="_blank" rel="noopener">OSRM/FOSSGIS</a> · <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener">Fix the map</a>';
let tiles;
let highDensityTiles;

function mapToast(message) {
  clearTimeout(mapToastTimer);
  $('map-message').textContent = message;
  $('map-message').hidden = !message;
  if (message) mapToastTimer = setTimeout(() => { $('map-message').hidden = true; }, 3600);
}

function findMyLocation(automatic = false) {
  const control = $('my-location');
  const report = message => {
    $('location-status').textContent = message;
    $('location-status').hidden = false;
    if (!automatic) mapToast(message);
  };
  if (!navigator.geolocation) {
    report('Windows location is unavailable. You can drop a pin or import your iPhone location.');
    return;
  }
  control.disabled = true;
  report('Finding your Windows location…');
  navigator.geolocation.getCurrentPosition(({ coords }) => {
    control.disabled = false;
    const point = [coords.latitude, coords.longitude];
    if (!locationDot) {
      const dot = L.divIcon({ className: 'map-pin', html: '<div class="my-location-dot"></div>', iconSize: [18, 18], iconAnchor: [9, 9] });
      locationDot = L.marker(point, { icon: dot, title: 'My location', alt: 'My location', zIndexOffset: 900 }).addTo(map);
      locationAccuracy = L.circle(point, { color: '#176be8', weight: 1, fillOpacity: 0.08, interactive: false }).addTo(map);
    }
    locationDot.setLatLng(point).bindTooltip('My location · Windows');
    locationAccuracy.setLatLng(point).setRadius(coords.accuracy);
    const zoom = coords.accuracy > 1000 ? 12 : 16;
    if (!automatic || (activeTab === 'planner' && !current && pinTarget === null)) map.setView(point, zoom);
    report(coords.accuracy > 1000 ? 'The blue dot is Windows’ approximate location.' : 'The blue dot is your Windows location.');
  }, error => {
    control.disabled = false;
    if (error.code === 1) report('Allow location access in Windows Settings → Privacy & security → Location, then click the crosshair to retry.');
    else report('Windows could not find your location. Click the crosshair to retry or drop a pin.');
  }, { timeout: 12000, maximumAge: 0, enableHighAccuracy: true });
}

function configureTiles() {
  if (tiles) tiles.remove();
  const url = settings.tileUrl || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
  highDensityTiles = window.devicePixelRatio > 1;
  tiles = L.tileLayer(url, {
    attribution: osmCredit + ' · ' + routingCredit, maxZoom: 19,
    tileSize: highDensityTiles ? 128 : 256,
    zoomOffset: highDensityTiles ? 1 : 0,
    maxNativeZoom: highDensityTiles ? 18 : 19
  });
  let shownError = false;
  tiles.on('tileerror', () => {
    if (!shownError) {
      shownError = true;
      if (pinTarget === null) mapToast('Some map tiles are unavailable.');
    }
  });
  tiles.addTo(map);
}

function status(message, id = 'status') {
  $(id).textContent = message;
  $(id).hidden = !message;
}

function clone(value) { return structuredClone(value); }
const pointOf = place => [place.lat, place.lon];
const placeKey = place => place.lat.toFixed(6) + ',' + place.lon.toFixed(6);
const badge = index => index === 0 ? 'A' : index === fields.length - 1 ? 'B' : String(index);
const fieldLabel = index => index === 0 ? 'Starting point' : index === fields.length - 1 ? 'Destination' : 'Stop ' + index;
const km = meters => (meters / 1000).toFixed(meters < 10000 ? 2 : 1) + ' km';
const durationLabel = seconds => {
  const minutes = Math.max(1, Math.round(seconds / 60));
  return minutes >= 60 ? Math.floor(minutes / 60) + ' h ' + (minutes % 60) + ' min' : minutes + ' min';
};
const clockLabel = seconds => {
  const whole = Math.floor(seconds);
  const sec = String(whole % 60).padStart(2, '0');
  const mins = Math.floor(whole / 60);
  return mins >= 60 ? Math.floor(mins / 60) + ':' + String(mins % 60).padStart(2, '0') + ':' + sec : mins + ':' + sec;
};

function remember(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; }
  catch { mapToast('Local storage is full or unavailable.'); return false; }
}

function pointFavorite(place) { return places.some(saved => placeKey(saved) === placeKey(place)); }

function togglePlace(place) {
  const exists = pointFavorite(place);
  const updated = exists ? places.filter(saved => placeKey(saved) !== placeKey(place)) : [...places, place];
  if (!remember('route.places', updated)) return;
  places = updated;
  renderFields();
  renderFixed();
  renderFavorites();
  mapToast(exists ? 'Place removed from favorites.' : 'Place saved to favorites.');
}

function collapseFieldMenus() {
  document.querySelectorAll('.result-list, .stop-menu').forEach(menu => { menu.hidden = true; });
}

function showFieldMenu(menu, field, index) {
  const opening = menu.hidden;
  collapseFieldMenus();
  if (!opening) return;
  menu.replaceChildren();
  function add(label, action) {
    const option = node('button', '', label);
    option.type = 'button';
    option.addEventListener('click', action);
    menu.append(option);
  }
  add('Place this pin on the map', () => { collapseFieldMenus(); enterPin(index, false); });
  if (field.place) add(pointFavorite(field.place) ? 'Remove from favorite places' : 'Save to favorite places', () => togglePlace(field.place));
  if (index > 1 && index < fields.length - 1) add('Move stop up', () => moveStop(index, -1));
  if (index > 0 && index < fields.length - 2) add('Move stop down', () => moveStop(index, 1));
  if (index > 0 && index < fields.length - 1) add('Remove stop', () => {
    fields.splice(index, 1);
    selectedField = Math.min(index, fields.length - 1);
    editRoute();
  });
  menu.hidden = false;
  menu.firstElementChild.focus();
}

function renderFields() {
  $('waypoints').replaceChildren();
  fields.forEach((field, index) => {
    const row = node('div', 'waypoint');
    row.classList.toggle('placing', index === pinTarget);
    const dot = node('div', 'point-badge', badge(index));
    const box = node('div', 'field');
    const label = node('label', '', fieldLabel(index));
    const input = node('input');
    const results = node('div', 'result-list');
    const menu = node('div', 'stop-menu');
    results.hidden = menu.hidden = true;
    input.value = field.text;
    input.placeholder = 'Search or drop a pin';
    input.autocomplete = 'off';
    input.addEventListener('focus', () => { selectedField = index; });
    input.addEventListener('input', () => {
      searching?.abort();
      results.hidden = true;
      field.text = input.value;
      if (field.place) {
        field.place = null;
        box.querySelector('.starred')?.classList.remove('starred');
        input.parentElement.nextElementSibling.disabled = true;
        invalidateRoute();
        redrawPins();
      }
    });
    input.addEventListener('keydown', event => {
      if (event.key === 'Enter') { event.preventDefault(); searchField(field, index, results); }
      if (event.key === 'Escape') collapseFieldMenus();
      if (event.key === 'ArrowDown' && !results.hidden) { event.preventDefault(); results.querySelector('button')?.focus(); }
    });
    label.append(input);
    const star = button('star', 'Toggle favorite for ' + fieldLabel(index).toLowerCase(), () => togglePlace(field.place));
    star.disabled = !field.place;
    if (field.place && pointFavorite(field.place)) star.classList.add('starred');
    const search = button('search', 'Search for ' + fieldLabel(index).toLowerCase(), () => searchField(field, index, results));
    const more = button('more', 'Options for ' + fieldLabel(index).toLowerCase(), () => showFieldMenu(menu, field, index));
    box.append(label, star, search, more);
    row.append(dot, box, results, menu);
    $('waypoints').append(row);
  });
  $('add-stop').disabled = fields.length >= 12;
}

function selectPlace(index, place, preservePin = false) {
  fields[index] = { text: place.name, place: clone(place) };
  selectedField = index;
  editRoute(preservePin);
}

function moveStop(index, shift) {
  [fields[index], fields[index + shift]] = [fields[index + shift], fields[index]];
  selectedField = index + shift;
  editRoute();
  $('waypoints').children[selectedField]?.querySelector('input').focus();
}

function editRoute(preservePin = false) {
  if (!preservePin) leavePin(false);
  invalidateRoute();
  renderFields();
  redrawPins();
}

function invalidateRoute() {
  routing?.abort();
  if (phone.syncing && phone.changed) void restorePhone();
  phone.syncing = false;
  current = timeline = transport = null;
  cancelAnimationFrame(frame);
  frame = null;
  routeLayer.clearLayers();
  vehicleLayer.clearLayers();
  marker = null;
  status('');
  renderRouteCard();
  renderSamples();
  renderPlayback();
}

function redrawPins() {
  pinLayer.clearLayers();
  fields.forEach(({ place }, index) => {
    if (!place) return;
    const kind = index === 0 ? 'pin-start' : index === fields.length - 1 ? 'pin-end' : '';
    const markerIcon = L.divIcon({ className: 'map-pin', html: '<span class="pin-label ' + kind + '"><b>' + badge(index) + '</b></span>', iconSize: [28, 33], iconAnchor: [14, 32], tooltipAnchor: [0, -23] });
    L.marker(pointOf(place), { icon: markerIcon, title: place.name, alt: fieldLabel(index) + ': ' + place.name })
      .bindTooltip(node('span', '', place.name)).addTo(pinLayer);
  });
}

function enterPin(index, sequence) {
  clearTimeout(mapToastTimer);
  pinTarget = index;
  pinSequence = sequence;
  if (index !== 'fixed') selectedField = index;
  $('map-message').textContent = index === 'fixed' ? 'Click the map to set a fixed location.' :
    'Click the map to set ' + fieldLabel(index).toLowerCase() + '.';
  $('map-message').hidden = false;
  $('pin-mode').setAttribute('aria-pressed', 'true');
  $('fixed-pin').setAttribute('aria-pressed', String(index === 'fixed'));
  $('map').classList.add('placing-map');
  renderFields();
}

function leavePin(render = true) {
  if (pinTarget === null) return;
  pinTarget = null;
  pinSequence = false;
  $('pin-mode').setAttribute('aria-pressed', 'false');
  $('fixed-pin').setAttribute('aria-pressed', 'false');
  $('map').classList.remove('placing-map');
  $('map-message').hidden = true;
  if (render) renderFields();
}

function fit() {
  if (fixedMode) {
    if (fixedPlace) map.setView(pointOf(fixedPlace), 16);
    return;
  }
  const points = current?.route.points || fields.filter(field => field.place).map(field => pointOf(field.place));
  if (!points.length) {
    if (locationDot) map.panTo(locationDot.getLatLng());
    return;
  }
  const center = points[0][1];
  const bounds = L.latLngBounds(points.map(([lat, lon]) => [lat, lon + Math.round((center - lon) / 360) * 360]));
  const panelHeight = document.querySelector('.playback').offsetHeight;
  map.fitBounds(bounds, { paddingTopLeft: [56, 105], paddingBottomRight: [62, panelHeight + 50], maxZoom: 16, animate: false });
}

function placeOnMap(latlng) {
  if (pinTarget === null) return;
  const { lat, lng: lon } = latlng.wrap();
  const place = { lat, lon, name: lat.toFixed(5) + ', ' + lon.toFixed(5) };
  if (pinTarget === 'fixed') {
    setFixedPlace(place, false);
    return;
  }
  const index = pinTarget;
  selectPlace(index, place, true);
  const next = fields.findIndex((field, position) => position > index && !field.place);
  if (pinSequence && next !== -1) enterPin(next, true);
  else leavePin();
}

async function providerRequest(kind, path, values, signal) {
  const query = new URLSearchParams(values).toString();
  if (window.chrome?.webview) {
    return new Promise((resolve, reject) => {
      const id = ++providerSerial;
      const abort = () => {
        providerRequests.delete(id);
        reject(signal.reason);
      };
      signal.addEventListener('abort', abort, { once: true });
      providerRequests.set(id, reply => {
        signal.removeEventListener('abort', abort);
        resolve(reply);
      });
      window.chrome.webview.postMessage({ kind, id, path, query });
    });
  }
  const endpoint = kind === 'osrm' ? 'https://routing.openstreetmap.de/routed-car/route/v1/driving/' : 'https://api.geoapify.com/v1/';
  const reply = await fetch(endpoint + path + '?' + query, { signal, credentials: 'omit' });
  return { status: reply.status, body: await reply.text() };
}

async function api(path, values, signal) {
  const response = await providerRequest('geoapify', path, { ...values, apiKey: settings.key }, signal);
  if (response.status === 0) throw new Error('Could not reach Geoapify. Check your internet connection and try again.');
  if (response.status === 429) throw new Error('Geoapify rate limit reached. Try again in a moment.');
  if ([401, 403].includes(response.status)) throw new Error('Geoapify rejected the key. Check it in Settings.');
  if (response.status !== 200) throw new Error('Geoapify could not complete the request (HTTP ' + response.status + ').');
  return JSON.parse(response.body);
}

function searchField(field, index, results) {
  return searchPlaces(field.text.trim(), results, status, place => {
    selectPlace(index, place);
    map.panTo(pointOf(place));
    $('waypoints').children[index]?.querySelector('input').focus();
  }, () => fields[index] === field);
}

async function searchPlaces(query, results, showStatus, choose, relevant = () => true) {
  collapseFieldMenus();
  searching?.abort();
  if (!query) { showStatus('Enter an address or place name to search.'); return; }
  const request = new AbortController();
  searching = request;
  const local = [...places, ...samples.flatMap(sample => sample.places)]
    .filter(place => place.name.toLowerCase().includes(query.toLowerCase()));
  try {
    showStatus(settings.key ? 'Searching…' : '');
    let found = local;
    if (settings.key) {
      const payload = await api('geocode/search', { text: query, limit: '6', format: 'json' }, request.signal);
      found = [...local, ...payload.results.map(place => ({ name: place.formatted, lat: place.lat, lon: place.lon }))];
    }
    if (request.signal.aborted || !results.isConnected || !relevant()) return;
    const unique = [...new Map(found.map(place => [placeKey(place), place])).values()].slice(0, 8);
    results.replaceChildren();
    if (!unique.length) {
      showStatus(settings.key ? 'No matching places found.' : 'Add a Geoapify key in Settings to search beyond sample and favorite places.');
      return;
    }
    showStatus('');
    for (const place of unique) {
      const option = node('button', '', place.name);
      option.type = 'button';
      option.addEventListener('click', () => choose(place));
      results.append(option);
    }
    results.hidden = false;
  } catch (error) {
    if (!request.signal.aborted && results.isConnected && relevant()) showStatus(error.message);
  } finally {
    if (searching === request) searching = null;
  }
}

async function calculate() {
  const points = fields.map(field => field.place);
  if (points.some(place => !place)) { status('Choose a search result or drop a pin for each waypoint.'); return; }
  if (performance.now() < nextOsrmRequest) { status('Wait a moment before requesting another driving route.'); return; }
  nextOsrmRequest = performance.now() + 1000;
  leavePin();
  routing?.abort();
  const request = new AbortController();
  routing = request;
  $('calculate').disabled = true;
  status('Fetching driving directions…');
  try {
    const coordinates = points.map(place => [place.lon, place.lat].map(value => value.toFixed(7)).join(',')).join(';');
    const response = await providerRequest('osrm', coordinates, {
      overview: 'full', geometries: 'geojson', steps: 'true', annotations: 'duration,distance'
    }, request.signal);
    if (response.status === 0) throw new Error('Could not reach OSRM. Check your connection and try again.');
    if (response.status === 429) throw new Error('OSRM rate limit reached. Try again in a moment.');
    if (![200, 400].includes(response.status) || !response.body) {
      throw new Error('OSRM could not complete the request (HTTP ' + response.status + ').');
    }
    if (!request.signal.aborted) {
      loadRoute({ id: crypto.randomUUID(), name: points[0].name + ' → ' + points.at(-1).name, places: points, route: core.fromOsrm(JSON.parse(response.body)) });
    }
  } catch (error) {
    if (!request.signal.aborted) status(error.message);
  } finally {
    if (routing === request) {
      routing = null;
      $('calculate').disabled = false;
    }
  }
}

function loadRoute(item) {
  const compiled = core.compile(item.route);
  invalidateRoute();
  $('calculate').disabled = false;
  leavePin();
  current = clone(item);
  roadTimeline = compiled;
  timeline = drivingSpeed ? core.atDrivingSpeed(compiled, drivingSpeed * 1.609344) : compiled;
  transport = core.player(timeline.duration);
  transport.speed(rate);
  fields = current.places.map(place => ({ text: place.name, place }));
  selectedField = 0;
  const line = [current.route.points[0]];
  for (const [lat, lon] of current.route.points.slice(1)) {
    const previous = line.at(-1)[1];
    line.push([lat, lon + Math.round((previous - lon) / 360) * 360]);
  }
  L.polyline(line, { color: '#fff', weight: 10, opacity: .97, interactive: false, smoothFactor: 0 }).addTo(routeLayer);
  L.polyline(line, { color: '#007563', weight: 5.5, opacity: 1, interactive: false, smoothFactor: 0 }).addTo(routeLayer);
  redrawPins();
  renderFields();
  renderRouteCard();
  renderSamples();
  renderPlayback();
  fit();
}

function renderRouteCard() {
  $('route-card').hidden = !current;
  $('directions').hidden = !current?.route.instructions?.length;
  if (!current) return;
  $('route-title').textContent = current.name;
  $('route-title').title = current.name;
  $('route-meta').textContent = km(timeline.distance) + '  ·  ' + durationLabel(timeline.duration) + '  ·  ' +
    (drivingSpeed ? drivingSpeed + ' mph custom' : current.route.timing);
  const saved = routes.some(route => route.id === current.id);
  $('save-route').classList.toggle('starred', saved);
  $('save-route').setAttribute('aria-pressed', String(saved));
  $('save-route').setAttribute('aria-label', saved ? 'Remove route from favorites' : 'Save route to favorites');
  $('save-route').title = $('save-route').getAttribute('aria-label');
}

function renderSamples() {
  $('samples').replaceChildren();
  samples.forEach(sample => {
    const item = node('button', 'sample' + (current?.id === sample.id ? ' active' : ''));
    item.setAttribute('aria-pressed', String(current?.id === sample.id));
    const symbol = node('span', 'sample-icon');
    symbol.innerHTML = icon(sample.id);
    const copy = node('span', 'sample-copy');
    copy.append(node('b', '', sample.name), node('small', '', km(sample.route.distance) + '  ·  ' + durationLabel(sample.route.duration)));
    item.append(symbol, copy, document.createRange().createContextualFragment(icon('arrow')));
    item.addEventListener('click', () => loadRoute(sample));
    $('samples').append(item);
  });
}

function toggleRoute() {
  if (!current) return;
  const exists = routes.some(route => route.id === current.id);
  if (!exists) {
    const input = node('input');
    input.value = current.name;
    input.maxLength = 160;
    const label = node('label', '', 'Route name');
    label.append(input);
    showDialog('Save route', label, 'Save', () => {
      const updated = [...routes, { ...clone(current), name: input.value.trim() || current.name }];
      if (remember('route.routes', updated)) {
        routes = updated;
        current.name = updated.at(-1).name;
        renderRouteCard();
        renderFavorites();
        mapToast('Route saved to favorites.');
      }
    });
    input.select();
    return;
  }
  removeRoute(current.id);
}

function removeRoute(id) {
  const updated = routes.filter(route => route.id !== id);
  if (!remember('route.routes', updated)) return;
  routes = updated;
  renderRouteCard();
  renderFavorites();
  mapToast('Route removed from favorites.');
}

function renderFavorites() {
  function list(id, entries, pick, remove, empty) {
    const parent = $(id);
    parent.replaceChildren();
    for (const entry of entries) {
      const row = node('div', 'favorite');
      const open = node('button', 'text-button', entry.name);
      open.addEventListener('click', () => pick(entry));
      row.append(open, button('close', 'Remove ' + entry.name, () => remove(entry)));
      parent.append(row);
    }
    if (!entries.length) parent.append(node('p', 'help', empty));
  }
  list('saved-routes', routes, route => {
    selectTab('planner');
    loadRoute(route);
  }, item => removeRoute(item.id), 'No saved routes yet.');
  list('saved-places', places, place => {
    if (fixedMode) {
      selectTab('fixed');
      setFixedPlace(place);
      return;
    }
    selectTab('planner');
    selectPlace(selectedField, place);
    map.panTo(pointOf(place));
  }, togglePlace, 'No saved places yet.');
}

function selectTab(tab) {
  if (activeTab === tab) return;
  if (searching) status('', activeTab === 'fixed' ? 'fixed-status' : 'status');
  activeTab = tab;
  searching?.abort();
  leavePin();
  collapseFieldMenus();
  const nextFixedMode = tab === 'favorites' ? fixedMode : tab === 'fixed';
  if (nextFixedMode !== fixedMode) {
    fixedMode = nextFixedMode;
    document.querySelector('.map-workspace').dataset.mode = fixedMode ? 'fixed' : 'drive';
    $('pin-mode-label').textContent = fixedMode ? 'Drop a pin' : 'Drop pins';
    $('fit').title = fixedMode ? 'Center on fixed location' : 'Fit route';
    $('fit').setAttribute('aria-label', $('fit').title);
    if (fixedMode) {
      if (routing) status('');
      routing?.abort();
      transport?.pause();
      cancelAnimationFrame(frame);
      frame = null;
      renderPlayback();
    }
    for (const layer of [routeLayer, pinLayer, vehicleLayer]) {
      if (fixedMode) layer.remove();
      else layer.addTo(map);
    }
    if (fixedMode) {
      plannerView = { point: map.getCenter(), zoom: map.getZoom() };
      fixedLayer.addTo(map);
      if (fixedPlace) fit();
    } else {
      fixedLayer.remove();
      if (plannerView) map.setView(plannerView.point, plannerView.zoom);
    }
    renderFixed();
  }
  for (const option of ['planner', 'fixed', 'favorites']) {
    $(option).hidden = option !== tab;
    $(option + '-tab').classList.toggle('selected', option === tab);
    $(option + '-tab').setAttribute('aria-pressed', String(option === tab));
  }
  if (tab === 'favorites') {
    $('favorites-help').textContent = fixedMode ? 'Choose a place to use as the fixed location.' :
      'Select a waypoint field in the planner to choose where a saved place goes.';
    renderFavorites();
  }
}

function setFixedPlace(place, center = true) {
  searching?.abort();
  leavePin();
  fixedPlace = place;
  $('fixed-input').value = place?.name || '';
  $('fixed-results').hidden = true;
  status('', 'fixed-status');
  fixedLayer.clearLayers();
  if (place) {
    const pin = L.divIcon({
      className: 'map-pin', iconSize: [28, 33], iconAnchor: [14, 30], tooltipAnchor: [0, -23],
      html: '<span class="pin-label pin-start fixed-marker"><b>' + icon('locate') + '</b></span>'
    });
    L.marker(pointOf(place), { icon: pin, title: place.name, alt: place.name })
      .bindTooltip(node('span', '', place.name)).addTo(fixedLayer);
    if (center) fit();
  }
  renderFixed();
}

function renderFixed() {
  $('fixed-card').hidden = !fixedMode || !fixedPlace;
  $('fixed-export').disabled = !fixedPlace;
  $('fixed-apply').hidden = !phone.connected;
  $('fixed-apply').disabled = !fixedPlace || phone.restoring || !!phoneUpdate;
  if (!fixedPlace) return;
  $('fixed-name').textContent = fixedPlace.name;
  $('fixed-name').title = fixedPlace.name;
  $('fixed-coordinates').textContent = pointOf(fixedPlace).map(value => value.toFixed(6)).join(', ');
  const saved = pointFavorite(fixedPlace);
  const save = $('save-fixed');
  save.classList.toggle('starred', saved);
  save.setAttribute('aria-pressed', String(saved));
  save.title = saved ? 'Remove place from favorites' : 'Save place to favorites';
  save.setAttribute('aria-label', save.title);
}

function searchFixed() {
  const query = $('fixed-input').value.trim();
  const point = core.phoneCoordinates(query);
  if (point) {
    setFixedPlace({ ...point, name: pointOf(point).map(value => value.toFixed(6)).join(', ') });
    return;
  }
  return searchPlaces(query, $('fixed-results'), message => status(message, 'fixed-status'), setFixedPlace);
}

function renderPlayback() {
  const active = transport?.update();
  const state = active?.state || 'empty';
  const labels = { empty: 'No route', ready: 'Ready', playing: 'Playing', paused: 'Paused', finished: 'Arrived' };
  const actions = { playing: 'Pause', paused: 'Resume', finished: 'Replay drive' };
  const playLabel = actions[state] || 'Start drive';
  if ($('play-label').textContent !== playLabel) {
    $('play-label').textContent = playLabel;
    $('play-icon').innerHTML = icon(state === 'playing' ? 'pause' : 'play');
  }
  $('playback-state').textContent = labels[state];
  $('playback-state').dataset.state = state;
  for (const id of ['play', 'restart', 'export', 'seek']) $(id).disabled = !timeline;
  $('drive-speed').disabled = !timeline;
  $('drive-speed').textContent = drivingSpeed ? drivingSpeed + ' mph' : 'Driving speed';
  $('stop').disabled = !timeline || state === 'ready';
  const data = active && core.at(timeline, active.elapsed);
  const speed = data ? Math.round((state === 'playing' ? data.speed : 0) * 2.2369362920544 * rate) + ' mph' : '—';
  if (displayedSpeed !== speed) {
    $('speed').textContent = speed;
    displayedSpeed = speed;
  }
  $('heading').textContent = data ? Math.round(data.heading) % 360 + '° ' + ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(data.heading / 45) % 8] : '—';
  $('remaining').textContent = data ? km(data.remaining) : '—';
  $('eta').textContent = data ? clockLabel(Math.ceil(data.eta / rate)) : '—';
  $('eta').title = 'Playback time remaining at ' + rate + '×';
  $('position').textContent = data ? data.point.map(value => value.toFixed(5)).join(', ') : '—';
  $('elapsed').textContent = clockLabel(state === 'finished' ? Math.ceil(active.elapsed) : active?.elapsed || 0);
  $('duration').textContent = clockLabel(Math.ceil(timeline?.duration || 0));
  $('seek').max = String(timeline?.duration || 1);
  $('seek').value = String(active?.elapsed || 0);
  $('seek').setAttribute('aria-valuetext', $('elapsed').textContent + ' of ' + $('duration').textContent);
  if (data && map.hasLayer(vehicleLayer)) renderVehicle(data, state);
  if (data && phone.syncing && !fixedMode && state !== 'ready') syncPhonePoint(data.point, state !== 'playing');
  if (state === 'playing' && frame === null) {
    frame = requestAnimationFrame(() => { frame = null; renderPlayback(); });
  }
}

function renderVehicle(data, state) {
  if (state === 'ready') {
    if (marker) vehicleLayer.removeLayer(marker);
    marker = null;
    return;
  }
  const center = map.getCenter().lng;
  const [lat, lon] = data.point;
  const visiblePoint = [lat, lon + Math.round((center - lon) / 360) * 360];
  if (!marker) {
    const vehicleIcon = L.divIcon({ className: 'map-pin', html: '<div class="vehicle">' + icon('navigation') + '</div>', iconSize: [28, 28], iconAnchor: [14, 14] });
    marker = L.marker(visiblePoint, { icon: vehicleIcon, zIndexOffset: 1000, keyboard: false, interactive: false }).addTo(vehicleLayer);
  } else {
    marker.setLatLng(visiblePoint);
  }
  const arrow = marker.getElement()?.querySelector('svg');
  if (arrow) arrow.style.transform = 'rotate(' + data.heading + 'deg)';
}

function showDialog(title, body, actionLabel = 'Done', action = null) {
  $('dialog-title').textContent = title;
  $('dialog-body').replaceChildren(body);
  const submit = node('button', 'button primary', actionLabel);
  submit.type = 'submit';
  submit.value = 'apply';
  $('dialog-actions').replaceChildren(submit);
  $('dialog').querySelector('form').onsubmit = event => {
    if (event.submitter?.value === 'apply' && action?.() === false) event.preventDefault();
  };
  $('dialog').showModal();
}

function showSettings() {
  const body = node('div');
  const key = node('input');
  key.type = 'password';
  key.value = settings.key;
  key.autocomplete = 'off';
  const tile = node('input');
  tile.value = settings.tileUrl || '';
  tile.placeholder = 'Use OpenStreetMap by default';
  const keyLabel = node('label', '', 'Geoapify API key');
  keyLabel.append(key);
  const tileLabel = node('label', '', 'Custom OSM-compatible tile template (optional)');
  tileLabel.append(tile);
  const link = node('a', '', 'Create a Geoapify project');
  link.href = 'https://myprojects.geoapify.com/';
  link.target = '_blank';
  link.rel = 'noopener';
  body.append(node('p', '', 'A free Geoapify key enables address search. OSRM driving routes work without a key. The key is saved in this Windows profile.'), link, keyLabel, tileLabel);
  showDialog('Settings', body, 'Save settings', () => {
    const url = tile.value.trim();
    if (url && (!url.startsWith('https://') || !['{z}', '{x}', '{y}'].every(part => url.includes(part)))) {
      mapToast('Use an HTTPS tile template containing {z}, {x}, and {y}.');
      return;
    }
    const updated = { key: key.value.trim(), tileUrl: url };
    if (remember('route.settings', updated)) {
      const changed = settings.tileUrl !== updated.tileUrl;
      settings = updated;
      if (changed) configureTiles();
      status('');
      mapToast('Settings saved.');
    }
  });
}

function showHandoff() {
  const body = node('div');
  const list = node('ol');
  for (const step of [
    'Export the route or fixed location as GPX and copy the file to your Mac.',
    'Pair your iPhone with Xcode and enable Developer Mode. Select the phone as the run destination for your development app.',
    'Run your app, open Simulate Location in the debug bar, and choose Add GPX File to Project. Select the imported file in that menu.',
    'To restore the real location, choose Don’t Simulate Location in Xcode.'
  ]) list.append(node('li', '', step));
  body.append(node('p', '', 'Route Simulator is in Map Preview. Xcode runs the separate iPhone session.'), list);
  showDialog('Xcode handoff', body);
}

function showPhoneOrigin() {
  const body = node('div');
  const steps = node('ol');
  for (const step of [
    'On the iPhone, touch and hold the Apple Maps icon, then tap Send My Location. Transfer the link to this PC.',
    'Paste the link below. If Maps shares a short link, mark your location in Maps and copy the pin’s coordinates instead.'
  ]) steps.append(node('li', '', step));
  const input = node('input');
  input.placeholder = 'Apple Maps link or 37.3317, -122.0301';
  input.autocomplete = 'off';
  const label = node('label', '', 'Location from your iPhone');
  label.append(input);
  body.append(node('p', '', 'Import a one-time reading from Apple Maps. Windows USB pairing does not provide a GPS reading to Route Simulator. Turn off any Xcode location simulation first.'), steps, label);
  input.oninput = () => input.setCustomValidity('');
  showDialog('Start from iPhone location', body, 'Set starting point', () => {
    const position = core.phoneCoordinates(input.value);
    if (!position) {
      input.setCustomValidity('Paste latitude and longitude, or a full Apple Maps link with coordinates.');
      input.reportValidity();
      return false;
    }
    selectPlace(0, { name: 'iPhone location', ...position });
    map.setView(pointOf(position), 16);
    mapToast('Starting point set to your iPhone location.');
  });
  input.focus();
}

function exportRoute() {
  if (!current) return;
  exportGpx(current.name, 'route', core.gpx(timeline));
}

function exportGpx(name, fallback, content) {
  const file = (name.normalize('NFKD').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').slice(0, 100) || fallback) + '.gpx';
  if (window.chrome?.webview) window.chrome.webview.postMessage({ kind: 'export', file, content });
  else {
    const url = URL.createObjectURL(new Blob([content], { type: 'application/gpx+xml' }));
    const link = node('a');
    link.href = url;
    link.download = file;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
}

function deviceCommand(action, point) {
  if (!window.chrome?.webview) return Promise.resolve({ ok: false, message: 'Open the Windows app to use a USB iPhone.' });
  return new Promise(resolve => {
    const id = ++phoneSerial;
    const timeout = setTimeout(() => {
      phoneRequests.delete(id);
      resolve({ ok: false, lost: true, message: 'The iPhone stopped responding.' });
    }, action === 'connect' ? 20000 : 7000);
    phoneRequests.set(id, reply => { clearTimeout(timeout); resolve(reply); });
    const coords = point ? { lat: point[0], lon: point[1] } : {};
    window.chrome.webview.postMessage({ kind: 'iphone', id, action, ...coords });
  });
}

function showPhoneStatus(message) {
  phone.message = message;
  $('phone-session').hidden = !message;
  $('phone-status').textContent = message;
  $('phone-connect').disabled = phone.connected || phone.connecting;
  $('phone-connect-label').textContent = phone.connected ? 'iPhone connected' : phone.connecting ? 'Connecting…' : 'Connect iPhone';
  $('device-mode').textContent = phone.connected ? 'iPhone USB' : 'Map preview';
  $('phone-restore').disabled = !phone.connected || phone.restoring;
  renderFixed();
}

function phoneLost(message, unknown) {
  const hadLocation = phone.changed || unknown;
  phone.connected = phone.connecting = phone.syncing = phone.restoring = false;
  phone.changed = hadLocation;
  lastPhonePoint = null;
  if (hadLocation || transport?.update().state === 'playing') {
    transport?.pause();
    renderPlayback();
  }
  showPhoneStatus(message + (hadLocation ? ' Restoration could not be confirmed. Reconnect and choose Restore Real Location.' : ''));
}

async function connectPhone() {
  phone.connecting = true;
  showPhoneStatus('Checking the trusted USB connection…');
  const reply = await deviceCommand('connect');
  phone.connecting = false;
  if (!reply.ok) {
    phoneLost(reply.message || 'The iPhone connection failed.', reply.restoration_unknown);
    return;
  }
  phone.connected = true;
  transport?.pause();
  renderPlayback();
  const version = reply.ios ? ' · iOS ' + reply.ios : '';
  showPhoneStatus('Connected by USB' + version + (phone.changed ? '. Restoration is still pending.' : '.'));
}

function syncPhonePoint(point, force = false) {
  const now = performance.now();
  if (!phone.connected || phone.restoring || phoneUpdate || !force && now - lastPhoneTime < 250) return;
  if (lastPhonePoint && lastPhonePoint[0] === point[0] && lastPhonePoint[1] === point[1]) return;
  sendPhonePoint(point);
}

function sendPhonePoint(point, announce = false) {
  const first = announce || !phone.changed;
  phone.changed = true;
  lastPhonePoint = point;
  lastPhoneTime = performance.now();
  const pending = deviceCommand('set', point);
  phoneUpdate = pending;
  renderFixed();
  pending.then(reply => {
    if (phoneUpdate !== pending) return;
    phoneUpdate = null;
    if (phone.restoring || !phone.connected) return;
    if (!reply.ok) {
      phoneLost(reply.message || 'The iPhone location update failed.', true);
      return;
    }
    if (first) showPhoneStatus('Simulated location set on the iPhone.');
    renderFixed();
    if (phone.syncing && transport?.update().state !== 'playing') renderPlayback();
  });
}

async function restorePhone() {
  phone.syncing = false;
  if (!phone.connected || phone.restoring) return;
  phone.restoring = true;
  transport?.pause();
  renderPlayback();
  showPhoneStatus('Sending restore command…');
  const reply = await deviceCommand('restore');
  phone.restoring = false;
  lastPhonePoint = null;
  lastPhoneTime = -Infinity;
  if (!reply.ok) {
    phoneLost(reply.message || 'Restore failed.', true);
    return;
  }
  phone.changed = false;
  if (phone.connected) showPhoneStatus('Restore sent. Check Apple Maps on the iPhone to confirm its real location.');
}

$('settings').onclick = showSettings;
$('handoff').onclick = showHandoff;
$('phone-origin').onclick = showPhoneOrigin;
$('export').onclick = exportRoute;
$('save-route').onclick = toggleRoute;
$('calculate').onclick = calculate;
$('planner-tab').onclick = () => selectTab('planner');
$('fixed-tab').onclick = () => selectTab('fixed');
$('favorites-tab').onclick = () => selectTab('favorites');
$('fixed-search').onclick = searchFixed;
$('fixed-input').oninput = () => {
  const text = $('fixed-input').value;
  setFixedPlace(null);
  $('fixed-input').value = text;
};
$('fixed-input').onkeydown = event => {
  if (event.key === 'Enter') searchFixed();
  if (event.key === 'Escape') collapseFieldMenus();
  if (event.key === 'ArrowDown' && !$('fixed-results').hidden) {
    event.preventDefault();
    $('fixed-results').querySelector('button')?.focus();
  }
};
function toggleFixedPin() {
  if (pinTarget !== null) leavePin();
  else enterPin('fixed', false);
}
$('fixed-pin').onclick = toggleFixedPin;
$('fixed-clear').onclick = () => {
  setFixedPlace(null);
  $('fixed-input').focus();
};
$('fixed-export').onclick = () => {
  if (fixedPlace) exportGpx(fixedPlace.name, 'fixed-location', core.fixedGpx(pointOf(fixedPlace)));
};
$('save-fixed').onclick = () => { if (fixedPlace) togglePlace(fixedPlace); };
$('phone-connect').onclick = connectPhone;
$('phone-restore').onclick = restorePhone;
$('fixed-apply').onclick = () => {
  if (!phone.connected || !fixedPlace || phoneUpdate) return;
  phone.syncing = false;
  sendPhonePoint(pointOf(fixedPlace), true);
  showPhoneStatus('Sending fixed location to the iPhone…');
};
$('directions').onclick = () => {
  const list = node('ol');
  for (const step of current.route.instructions) {
    list.append(node('li', '', step.text + (step.meters ? ' · ' + (step.meters >= 1000 ? km(step.meters) : Math.round(step.meters) + ' m') : '')));
  }
  showDialog('Driving directions', list);
};
$('add-stop').onclick = () => {
  if (fields.length >= 12) return;
  fields.splice(-1, 0, { text: '', place: null });
  selectedField = fields.length - 2;
  editRoute();
  $('waypoints').children[selectedField].querySelector('input').focus();
};
$('reset').onclick = () => {
  fields = [{ text: '', place: null }, { text: '', place: null }];
  selectedField = 0;
  editRoute();
  $('waypoints').querySelector('input').focus();
};
$('pin-mode').onclick = () => {
  if (fixedMode) {
    selectTab('fixed');
    toggleFixedPin();
    return;
  }
  selectTab('planner');
  if (pinTarget !== null) { leavePin(); return; }
  const firstBlank = fields.findIndex(field => !field.place);
  enterPin(firstBlank < 0 ? selectedField : firstBlank, true);
};
$('zoom-in').onclick = () => map.zoomIn();
$('my-location').onclick = () => findMyLocation();
$('zoom-out').onclick = () => map.zoomOut();
$('fit').onclick = fit;
$('play').onclick = () => {
  if (transport.update().state === 'playing') transport.pause();
  else {
    phone.syncing = phone.connected && !phone.restoring;
    transport.play();
  }
  renderPlayback();
};
$('restart').onclick = () => {
  phone.syncing = phone.connected && !phone.restoring;
  transport.restart();
  renderPlayback();
};
$('drive-speed').onclick = () => {
  const input = node('input');
  input.type = 'number';
  input.min = '1';
  input.max = '1000';
  input.step = '0.1';
  input.value = drivingSpeed ?? '';
  input.placeholder = 'Use road timing';
  const label = node('label', '', 'Custom speed in mph');
  label.append(input);
  const body = node('div');
  body.append(label, node('p', 'help', 'Leave blank to use the routing provider’s road timing.'));
  showDialog('Driving speed', body, 'Apply', () => {
    if (!transport || !roadTimeline) return;
    const previous = transport.update();
    const position = core.at(timeline, previous.elapsed);
    drivingSpeed = input.value === '' ? null : input.valueAsNumber;
    timeline = drivingSpeed ? core.atDrivingSpeed(roadTimeline, drivingSpeed * 1.609344) : roadTimeline;
    const edge = timeline.edges[position.segment];
    transport = core.player(timeline.duration);
    transport.speed(rate);
    if (previous.state === 'finished') transport.seek(timeline.duration);
    else if (previous.state !== 'ready') transport.seek(edge.startTime + position.fraction * edge.time);
    if (previous.state === 'playing') transport.play();
    renderRouteCard();
    renderPlayback();
  });
  input.focus();
};
$('stop').onclick = () => {
  const restore = phone.syncing && phone.changed;
  phone.syncing = false;
  transport.stop();
  renderPlayback();
  if (restore) void restorePhone();
};
$('seek').oninput = event => { transport.seek(Number(event.target.value)); renderPlayback(); };
document.querySelectorAll('[data-rate]').forEach(option => {
  option.onclick = () => {
    rate = Number(option.dataset.rate);
    transport?.speed(rate);
    document.querySelectorAll('[data-rate]').forEach(choice => {
      const selected = choice === option;
      choice.classList.toggle('selected', selected);
      choice.setAttribute('aria-pressed', String(selected));
    });
    renderPlayback();
  };
});
document.addEventListener('click', event => {
  if (!event.target.closest('.waypoint')) collapseFieldMenus();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') leavePin();
});
map.on('click', event => placeOnMap(event.latlng));
window.addEventListener('resize', () => {
  if (highDensityTiles !== (window.devicePixelRatio > 1)) configureTiles();
});
map.on('moveend', () => {
  if (!fixedMode && marker && transport && priorView !== map.getCenter().lng) renderPlayback();
  priorView = map.getCenter().lng;
});
window.chrome?.webview?.addEventListener('message', event => {
  if (event.data?.kind === 'export-result') mapToast(event.data.message);
  if (event.data?.kind === 'provider-result') {
    providerRequests.get(event.data.id)?.(event.data);
    providerRequests.delete(event.data.id);
  }
  if (event.data?.kind === 'iphone-result') {
    const reply = event.data.reply;
    if (reply.event) {
      phoneUpdate = null;
      phoneRequests.forEach(resolve => resolve({ ok: false, lost: true, message: 'The iPhone disconnected.' }));
      phoneRequests.clear();
      phoneLost('The iPhone disconnected.', reply.restoration_unknown);
    } else {
      phoneRequests.get(reply.id)?.(reply);
      phoneRequests.delete(reply.id);
    }
  }
  if (event.data?.kind === 'iphone-clock' && phone.syncing && !fixedMode) renderPlayback();
});

configureTiles();
fields = [{ text: '', place: null }, { text: '', place: null }];
renderFields();
invalidateRoute();
findMyLocation(true);
