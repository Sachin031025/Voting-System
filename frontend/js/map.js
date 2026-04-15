// ══════════════════════════════════════════════════
//  map.js — VoteChain Leaflet.js Map Module
// ══════════════════════════════════════════════════

let _map = null;
let _markers = [];
let _heatLayer = null;
let _userMarker = null;

// Mock polling centers dataset
const POLLING_CENTERS = [
  { id: 1, name: 'Town Hall Polling Center A1', lat: 13.0827, lng: 80.2707, capacity: 800, processed: 342, open: true, address: 'Rajaji Hall, Chennai', type: 'primary' },
  { id: 2, name: 'Anna Nagar Community Center B2', lat: 13.0900, lng: 80.2100, capacity: 500, processed: 289, open: true, address: 'Anna Nagar, Chennai', type: 'community' },
  { id: 3, name: 'Velachery Government School C3', lat: 12.9750, lng: 80.2180, capacity: 400, processed: 198, open: true, address: 'Velachery, Chennai', type: 'school' },
  { id: 4, name: 'Adyar Public Library D4', lat: 13.0063, lng: 80.2566, capacity: 300, processed: 156, open: false, address: 'Adyar, Chennai', type: 'library' },
  { id: 5, name: 'Nehru Stadium E5', lat: 13.0550, lng: 80.2707, capacity: 1200, processed: 421, open: true, address: 'Chepauk, Chennai', type: 'stadium' },
  { id: 6, name: 'T Nagar Municipal Office F6', lat: 13.0416, lng: 80.2339, capacity: 600, processed: 310, open: true, address: 'T Nagar, Chennai', type: 'municipal' },
  { id: 7, name: 'Tambaram Civic Center G7', lat: 12.9249, lng: 80.1000, capacity: 450, processed: 201, open: true, address: 'Tambaram, Chennai', type: 'community' },
  { id: 8, name: 'Porur Engineering College H8', lat: 13.0317, lng: 80.1563, capacity: 700, processed: 380, open: true, address: 'Porur, Chennai', type: 'school' },
];

const CENTER_ICONS = {
  primary:   { color: '#00e5ff', emoji: '🏛️' },
  community: { color: '#7c3aed', emoji: '🏢' },
  school:    { color: '#fbbf24', emoji: '🏫' },
  library:   { color: '#00e676', emoji: '📚' },
  stadium:   { color: '#f97316', emoji: '🏟️' },
  municipal: { color: '#ef4444', emoji: '🏢' },
};

function makeIcon(type, open) {
  const c = CENTER_ICONS[type] || CENTER_ICONS.community;
  const color = open ? c.color : '#666';
  return L.divIcon({
    className: '',
    html: `
      <div style="
        width:38px; height:38px; border-radius:50%;
        background: ${color}22; border: 2px solid ${color};
        display:flex; align-items:center; justify-content:center;
        font-size:18px; cursor:pointer;
        box-shadow: 0 0 12px ${color}66;
        transition: transform .2s;
      " title="${type}">${c.emoji}</div>
    `,
    iconSize: [38, 38],
    iconAnchor: [19, 19],
    popupAnchor: [0, -22],
  });
}

function makeUserIcon() {
  return L.divIcon({
    className: '',
    html: `
      <div style="
        width:18px; height:18px; border-radius:50%;
        background:#00e5ff; border:3px solid #fff;
        box-shadow:0 0 0 6px rgba(0,229,255,.25);
      "></div>
    `,
    iconSize: [18, 18],
    iconAnchor: [9, 9],
  });
}

// ── Init Map ────────────────────────────────────────
export function initMap(containerId = 'mapContainer', opts = {}) {
  const el = document.getElementById(containerId);
  if (!el || _map) return _map;

  const isDark = document.documentElement.getAttribute('data-theme') !== 'light';
  const tileUrl = isDark
    ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
    : 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png';

  _map = L.map(containerId, {
    center: opts.center || [13.0827, 80.2707],
    zoom: opts.zoom || 12,
    zoomControl: true,
  });

  L.tileLayer(tileUrl, {
    attribution: '© OpenStreetMap contributors, © CARTO',
    subdomains: 'abcd',
    maxZoom: 19
  }).addTo(_map);

  return _map;
}

// ── Add Polling Center Markers ──────────────────────
export function addCenterMarkers(centers = POLLING_CENTERS, onSelect) {
  if (!_map) return;
  _markers.forEach(m => m.remove());
  _markers = [];

  centers.forEach(center => {
    const marker = L.marker([center.lat, center.lng], { icon: makeIcon(center.type, center.open) });
    const turnout = Math.round((center.processed / center.capacity) * 100);
    const statusBadge = center.open
      ? `<span style="color:#00e676;font-size:11px;">● Open</span>`
      : `<span style="color:#ef4444;font-size:11px;">● Closed</span>`;

    marker.bindPopup(`
      <div style="font-family:'Outfit',sans-serif; min-width:200px; padding:4px;">
        <div style="font-weight:700; font-size:14px; margin-bottom:6px;">${center.name}</div>
        <div style="font-size:12px; color:#666; margin-bottom:8px;">📍 ${center.address}</div>
        <div style="display:flex; justify-content:space-between; font-size:12px; margin-bottom:6px;">
          <span>Status: ${statusBadge}</span>
          <span>Turnout: <b>${turnout}%</b></span>
        </div>
        <div style="background:#f0f4ff; border-radius:4px; height:4px; margin-bottom:8px;">
          <div style="background:#00e5ff; height:100%; border-radius:4px; width:${turnout}%;"></div>
        </div>
        <div style="font-size:11px; color:#888;">${center.processed}/${center.capacity} voters processed</div>
      </div>
    `, { maxWidth: 280 });

    marker.on('click', () => { if (onSelect) onSelect(center); });
    marker.addTo(_map);
    _markers.push(marker);
  });
}

// ── Heatmap ─────────────────────────────────────────
export function addHeatmap() {
  if (!_map || !window.L?.heatLayer) return;
  if (_heatLayer) { _heatLayer.remove(); _heatLayer = null; return; }

  const points = POLLING_CENTERS.map(c => [c.lat, c.lng, c.processed / c.capacity]);
  _heatLayer = L.heatLayer(points, {
    radius: 35, blur: 20, maxZoom: 15,
    gradient: { 0.4: '#7c3aed', 0.65: '#00e5ff', 1: '#00e676' }
  }).addTo(_map);
}

// ── Locate User ─────────────────────────────────────
export function locateUser(onLocated) {
  if (!_map) return;
  if (!navigator.geolocation) { alert('Geolocation not supported'); return; }

  navigator.geolocation.getCurrentPosition(pos => {
    const { latitude: lat, longitude: lng } = pos.coords;

    if (_userMarker) _userMarker.remove();
    _userMarker = L.marker([lat, lng], { icon: makeUserIcon() })
      .bindPopup('<b>📍 Your Location</b>')
      .addTo(_map);

    _map.flyTo([lat, lng], 14, { duration: 1.5 });

    // Find nearest centers
    const nearest = POLLING_CENTERS.map(c => ({
      ...c,
      distance: getDistance(lat, lng, c.lat, c.lng)
    })).sort((a, b) => a.distance - b.distance);

    if (onLocated) onLocated({ lat, lng, nearest });
  }, err => {
    console.warn('Geolocation error:', err.message);
    // Demo fallback — use Chennai center
    if (onLocated) onLocated({
      lat: 13.0827, lng: 80.2707,
      nearest: POLLING_CENTERS.map(c => ({ ...c, distance: Math.random() * 5 })).sort((a,b) => a.distance - b.distance)
    });
  });
}

// ── Fly To ──────────────────────────────────────────
export function flyTo(lat, lng, zoom = 15) {
  if (_map) _map.flyTo([lat, lng], zoom, { duration: 1.2 });
}

// ── City Shortcuts ──────────────────────────────────
export const CITY_SHORTCUTS = [
  { name: 'Central Chennai', lat: 13.0827, lng: 80.2707, zoom: 12 },
  { name: 'Anna Nagar', lat: 13.0900, lng: 80.2100, zoom: 14 },
  { name: 'T Nagar', lat: 13.0416, lng: 80.2339, zoom: 14 },
  { name: 'Tambaram', lat: 12.9249, lng: 80.1000, zoom: 13 },
  { name: 'Velachery', lat: 12.9750, lng: 80.2180, zoom: 14 },
];

// ── Filter Centers ──────────────────────────────────
export function filterCenters(filter, onSelect) {
  let filtered = POLLING_CENTERS;
  if (filter === 'open')   filtered = POLLING_CENTERS.filter(c => c.open);
  if (filter === 'closed') filtered = POLLING_CENTERS.filter(c => !c.open);
  if (filter === 'high')   filtered = POLLING_CENTERS.filter(c => (c.processed/c.capacity) > 0.5);
  addCenterMarkers(filtered, onSelect);
  return filtered;
}

// ── Distance Calculator ─────────────────────────────
function getDistance(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat/2)**2 + Math.cos(lat1*Math.PI/180) * Math.cos(lat2*Math.PI/180) * Math.sin(dLng/2)**2;
  return +(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a))).toFixed(2);
}

export function getPollCenters() { return POLLING_CENTERS; }
export function getMap() { return _map; }