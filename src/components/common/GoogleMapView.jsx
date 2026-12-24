// ==============================================================================
// OPENSTREETMAP & LEAFLET INTERACTIVE MAP COMPONENT
// Restores RideMesh's OpenStreetMap stack (OSM Standard / Carto tiles + OSRM
// driving polyline + real GPS, Pickup, Destination, Captain & Corridor Hub markers)
// while preserving the exact prop contract and container dimensions.
// ==============================================================================
import React, { useState, useEffect, useRef, useMemo } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { OSM_TILE_CONFIG } from '../../config/maps';
import { resolveCoordinates, estimateRoadDistanceKm, estimateDrivingMinutes } from '../../services/geoUtils';
import {
  computeMovementBearingDegrees,
  distanceBetweenCoordsMeters,
  isValidCoordinatePair,
  lerpCoordinate
} from '../../services/trackingRules';
import {
  buildVehicleLeafletIcon,
  normalizeMarkerVehicleType
} from './VehicleMarkerIcons';
import { Plus, Minus, Compass, LocateFixed } from 'lucide-react';

// In-memory route cache so duplicate origin/destination renders reuse OSRM geometry
const osrmRouteCache = new Map();

function buildCircleIcon(bgColor, borderColor, size = 16, pulse = false) {
  const pulseRing = pulse
    ? `<span style="position:absolute;inset:-6px;border-radius:50%;background:${bgColor};opacity:0.28;"></span>`
    : '';
  return L.divIcon({
    className: 'rm-osm-marker',
    html: `<div style="position:relative;width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;">
      ${pulseRing}
      <span style="width:${size}px;height:${size}px;border-radius:50%;background:${bgColor};border:2.5px solid ${borderColor};box-shadow:0 2px 6px rgba(0,0,0,0.32);display:block;"></span>
    </div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2]
  });
}

function buildSquarePinIcon(bgColor, borderColor = '#FFFFFF', size = 16) {
  return L.divIcon({
    className: 'rm-osm-marker',
    html: `<div style="width:${size}px;height:${size}px;border-radius:4px;background:${bgColor};border:2.5px solid ${borderColor};box-shadow:0 2px 6px rgba(0,0,0,0.32);"></div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2]
  });
}

function buildHubIcon(label, isSelected) {
  const bg = isSelected ? '#235347' : '#FFFFFF';
  const fg = isSelected ? '#DAF1DE' : '#051F20';
  const border = isSelected ? '#DAF1DE' : '#235347';
  return L.divIcon({
    className: 'rm-osm-hub-marker',
    html: `<div style="background:${bg};color:${fg};border:2px solid ${border};border-radius:10px;padding:3px 7px;font-size:10px;font-weight:800;white-space:nowrap;box-shadow:0 3px 10px rgba(0,0,0,0.22);transform:translate(-50%,-100%);">
      ${String(label || 'Hub').replace(/[<>&"]/g, '')}
    </div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0]
  });
}

function buildCarIcon(heading = null, isLive = true) {
  const rotation = typeof heading === 'number' && Number.isFinite(heading) ? heading : 0;
  const ringBg = isLive ? '#0B2B26' : '#475569';
  const border = isLive ? '#35D6B0' : '#CBD5E1';
  const pulseSpan = isLive
    ? `<span style="position:absolute;inset:-6px;border-radius:50%;background:rgba(53,214,176,0.28);"></span>`
    : '';
  return L.divIcon({
    className: 'rm-osm-car-marker',
    html: `<div style="position:relative;width:32px;height:32px;display:flex;align-items:center;justify-content:center;">
      ${pulseSpan}
      <div style="width:30px;height:30px;border-radius:50%;background:${ringBg};border:2.5px solid ${border};display:flex;align-items:center;justify-content:center;color:#DAF1DE;font-size:13px;font-weight:900;box-shadow:0 4px 12px rgba(5,31,32,0.45);transform:rotate(${rotation}deg);">
        ▲
      </div>
    </div>`,
    iconSize: [32, 32],
    iconAnchor: [16, 16]
  });
}

const EMPTY_ARRAY = [];

export const GoogleMapView = ({
  mode = 'home-passenger', // 'home-passenger' | 'home-driver' | 'picker' | 'pickup' | 'tracking' | 'route-preview'
  center = OSM_TILE_CONFIG.defaultCenter,
  zoom = OSM_TILE_CONFIG.defaultZoom,
  userLocation = null,
  pickupPoints = EMPTY_ARRAY,
  selectedPickup = null,
  onSelectPickup = null,
  onLocationChange = null,
  nearbyDrivers = EMPTY_ARRAY,
  driverRoute = null,
  showDeviation = false,
  carProgress = 40,
  height = '100%',
  style = {},
  controlsTopOffset = 10,
  routeActive = false,
  isRequesting = false,
  fromLocation = null,
  origin = null,
  toLocation = null,
  destination = null,
  fromCoords = null,
  toCoords = null,
  distanceKm = null,
  durationMin = null,
  badgeLabel = null,
  captainLocation = null,
  vehicleCategory = '',
  vehicleLabel = '',
  approachRouteCoords = null,
  approachTargetKind = 'pickup',
  followCaptain = false,
  onFollowChange = null
}) => {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const tileLayerRef = useRef(null);
  const overlayLayerRef = useRef(null);
  const captainMarkerRef = useRef(null);
  const captainAccuracyCircleRef = useRef(null);
  const approachPolylineRef = useRef(null);
  const animFrameRef = useRef(null);
  const animatedPosRef = useRef(null);
  const stableHeadingRef = useRef(0);
  const currentZoomRef = useRef(zoom);
  const onLocationChangeRef = useRef(onLocationChange);
  onLocationChangeRef.current = onLocationChange;
  const onFollowChangeRef = useRef(onFollowChange);
  onFollowChangeRef.current = onFollowChange;
  const userInteractedRef = useRef(false);
  const programmaticMoveRef = useRef(false);
  const lastCenteredKeyRef = useRef('');
  const lastRouteFitKeyRef = useRef('');

  const [mapCenter, setMapCenter] = useState(() =>
    center?.lat && center?.lng ? center : OSM_TILE_CONFIG.defaultCenter
  );
  const [routeGeometry, setRouteGeometry] = useState([]);
  const [liveRouteStats, setLiveRouteStats] = useState(null);
  const [usingFallbackTiles, setUsingFallbackTiles] = useState(false);

  const markerVehicleType = useMemo(
    () => normalizeMarkerVehicleType(vehicleCategory, vehicleLabel),
    [vehicleCategory, vehicleLabel]
  );

  const effectiveFrom = fromLocation || origin || null;
  const effectiveTo = toLocation || destination || null;
  const hasRouteRequest = Boolean(
    routeActive ||
      (effectiveFrom && effectiveTo) ||
      mode === 'home-driver' ||
      mode === 'pickup' ||
      mode === 'tracking' ||
      mode === 'route-preview'
  );

  const resolvedOrigin = useMemo(() => {
    if (!hasRouteRequest) return null;
    if (fromCoords?.lat && fromCoords?.lng) return fromCoords;
    if (effectiveFrom) return resolveCoordinates(effectiveFrom);
    if (driverRoute?.fromCoords) return driverRoute.fromCoords;
    if (mode === 'home-driver') return resolveCoordinates('Galgotias University');
    return null;
  }, [hasRouteRequest, fromCoords, effectiveFrom, driverRoute, mode]);

  const resolvedDest = useMemo(() => {
    if (!hasRouteRequest) return null;
    if (toCoords?.lat && toCoords?.lng) return toCoords;
    if (effectiveTo) return resolveCoordinates(effectiveTo);
    if (driverRoute?.toCoords) return driverRoute.toCoords;
    if (mode === 'home-driver') return resolveCoordinates('Noida Sector 62');
    return null;
  }, [hasRouteRequest, toCoords, effectiveTo, driverRoute, mode]);

  const effectiveGps = useMemo(() => {
    if (userLocation?.lat && userLocation?.lng) return userLocation;
    if (center?.lat && center?.lng) return center;
    return OSM_TILE_CONFIG.defaultCenter;
  }, [userLocation, center]);

  // 1. Initialize Leaflet OpenStreetMap instance once per mount
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const initial = center?.lat && center?.lng ? [center.lat, center.lng] : [OSM_TILE_CONFIG.defaultCenter.lat, OSM_TILE_CONFIG.defaultCenter.lng];
    const map = L.map(el, {
      center: initial,
      zoom,
      zoomControl: false,
      attributionControl: true,
      zoomAnimation: false,
      dragging: true,
      touchZoom: true,
      scrollWheelZoom: true,
      doubleClickZoom: true,
      boxZoom: false,
      tap: true,
      bounceAtZoomLimits: false,
      minZoom: 3,
      maxZoom: 19
    });

    const tileLayer = L.tileLayer(OSM_TILE_CONFIG.standardTileUrl, {
      attribution: OSM_TILE_CONFIG.attribution,
      maxZoom: 19,
      crossOrigin: true
    });

    let tileErrors = 0;
    tileLayer.on('tileerror', () => {
      tileErrors += 1;
      if (tileErrors >= 3 && tileLayer._url !== OSM_TILE_CONFIG.fallbackTileUrl) {
        tileLayer.setUrl(OSM_TILE_CONFIG.fallbackTileUrl);
        setUsingFallbackTiles(true);
      }
    });

    tileLayer.addTo(map);
    const overlayGroup = L.layerGroup().addTo(map);

    map.on('dragstart zoomstart', () => {
      if (!programmaticMoveRef.current) {
        userInteractedRef.current = true;
        if (onFollowChangeRef.current) {
          onFollowChangeRef.current(false);
        }
      }
    });

    map.on('moveend', () => {
      const c = map.getCenter();
      currentZoomRef.current = map.getZoom();
      const updated = { lat: Number(c.lat.toFixed(5)), lng: Number(c.lng.toFixed(5)) };
      setMapCenter(updated);
      if (mode === 'picker' && onLocationChangeRef.current) {
        onLocationChangeRef.current(updated);
      }
    });

    map.on('zoomend', () => {
      currentZoomRef.current = map.getZoom();
      if (captainMarkerRef.current && animatedPosRef.current) {
        const isLiveNow = Boolean(captainMarkerRef.current.options?.__rmIsLive);
        const typeNow = captainMarkerRef.current.options?.__rmVehicleType || markerVehicleType;
        captainMarkerRef.current.setIcon(
          buildVehicleLeafletIcon(L, {
            vehicleType: typeNow,
            heading: stableHeadingRef.current,
            isLive: isLiveNow,
            zoom: currentZoomRef.current
          })
        );
      }
    });

    mapRef.current = map;
    tileLayerRef.current = tileLayer;
    overlayLayerRef.current = overlayGroup;

    // Ensure map adjusts cleanly when container switches between 200px preview and full height
    let resizeObserver = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        if (mapRef.current) {
          mapRef.current.invalidateSize({ animate: false });
        }
      });
      resizeObserver.observe(el);
    }

    return () => {
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
        animFrameRef.current = null;
      }
      if (resizeObserver) resizeObserver.disconnect();
      try {
        map.stop();
        map.off();
        map.remove();
      } catch {
        // Ignore teardown race if container already detached
      }
      mapRef.current = null;
      tileLayerRef.current = null;
      overlayLayerRef.current = null;
      captainMarkerRef.current = null;
      captainAccuracyCircleRef.current = null;
      approachPolylineRef.current = null;
      animatedPosRef.current = null;
    };
  }, []);

  // 2. Sync center prop only when GPS changes before user manually pans/zooms
  useEffect(() => {
    const map = mapRef.current;
    if (!map || hasRouteRequest) return;
    if (effectiveGps?.lat && effectiveGps?.lng) {
      const nextKey = `${effectiveGps.lat.toFixed(4)},${effectiveGps.lng.toFixed(4)}`;
      if (userInteractedRef.current && lastCenteredKeyRef.current) return;
      if (lastCenteredKeyRef.current === nextKey) return;
      lastCenteredKeyRef.current = nextKey;
      programmaticMoveRef.current = true;
      map.setView([effectiveGps.lat, effectiveGps.lng], map.getZoom(), { animate: false });
      setTimeout(() => {
        programmaticMoveRef.current = false;
      }, 0);
      setMapCenter(effectiveGps);
    }
  }, [effectiveGps?.lat, effectiveGps?.lng, hasRouteRequest]);

  // 3. Fetch real driving polyline from OSRM (matching OsmRoutingService.kt) with offline fallback
  useEffect(() => {
    if (!hasRouteRequest || !resolvedOrigin || !resolvedDest) {
      setRouteGeometry([]);
      setLiveRouteStats(null);
      return;
    }

    const cacheKey = `${resolvedOrigin.lat.toFixed(4)},${resolvedOrigin.lng.toFixed(4)}__${resolvedDest.lat.toFixed(4)},${resolvedDest.lng.toFixed(4)}`;
    if (osrmRouteCache.has(cacheKey)) {
      const cached = osrmRouteCache.get(cacheKey);
      setRouteGeometry(cached.coords);
      setLiveRouteStats({ distanceKm: cached.distanceKm, durationMin: cached.durationMin });
      return;
    }

    const controller = new AbortController();
    const fallbackPoints = [
      [resolvedOrigin.lat, resolvedOrigin.lng],
      [resolvedDest.lat, resolvedDest.lng]
    ];
    setRouteGeometry(fallbackPoints);

    const url = `${OSM_TILE_CONFIG.osrmRouteApiBase}/${resolvedOrigin.lng},${resolvedOrigin.lat};${resolvedDest.lng},${resolvedDest.lat}?overview=full&geometries=geojson`;
    fetch(url, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const route = data?.routes?.[0];
        const coords = route?.geometry?.coordinates;
        if (Array.isArray(coords) && coords.length >= 2) {
          const latLngs = coords.map(([lng, lat]) => [lat, lng]);
          const km = Number((route.distance / 1000).toFixed(1));
          const min = Math.max(2, Math.round(route.duration / 60));
          osrmRouteCache.set(cacheKey, { coords: latLngs, distanceKm: km, durationMin: min });
          setRouteGeometry(latLngs);
          setLiveRouteStats({ distanceKm: km, durationMin: min });
        } else {
          const km = Math.max(1.2, estimateRoadDistanceKm(resolvedOrigin, resolvedDest) || 1.2);
          const min = estimateDrivingMinutes(km, km >= 8);
          setLiveRouteStats({ distanceKm: km, durationMin: min });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setRouteGeometry(fallbackPoints);
        }
      });

    return () => controller.abort();
  }, [
    hasRouteRequest,
    resolvedOrigin?.lat,
    resolvedOrigin?.lng,
    resolvedDest?.lat,
    resolvedDest?.lng
  ]);

  // 4. Render Markers, Polyline, Pickup Hubs, Captain Car & Auto-Fit Bounds
  useEffect(() => {
    const map = mapRef.current;
    const overlay = overlayLayerRef.current;
    if (!map || !overlay) return;

    overlay.clearLayers();
    const boundsPoints = [];

    // Current GPS marker
    if (effectiveGps?.lat && effectiveGps?.lng) {
      L.marker([effectiveGps.lat, effectiveGps.lng], {
        icon: buildCircleIcon('#2563EB', '#FFFFFF', 14, true),
        interactive: false
      })
        .bindTooltip('Current GPS Location')
        .addTo(overlay);
      if (!hasRouteRequest) boundsPoints.push([effectiveGps.lat, effectiveGps.lng]);
    }

    // Nearby drivers (when passed)
    if (Array.isArray(nearbyDrivers) && nearbyDrivers.length > 0 && !hasRouteRequest) {
      nearbyDrivers.forEach((drv) => {
        if (typeof drv?.lat === 'number' && typeof drv?.lng === 'number') {
          L.marker([drv.lat, drv.lng], {
            icon: buildCircleIcon('#235347', '#DAF1DE', 12, false)
          }).addTo(overlay);
        }
      });
    }

    // Active route polyline + Origin/Destination pins
    if (hasRouteRequest && resolvedOrigin && resolvedDest) {
      const polyCoords =
        routeGeometry.length >= 2
          ? routeGeometry
          : [
              [resolvedOrigin.lat, resolvedOrigin.lng],
              [resolvedDest.lat, resolvedDest.lng]
            ];

      L.polyline(polyCoords, {
        color: '#235347',
        weight: 5,
        opacity: 0.9,
        dashArray: showDeviation ? '8, 6' : undefined
      }).addTo(overlay);

      // Origin pickup marker
      L.marker([resolvedOrigin.lat, resolvedOrigin.lng], {
        icon: buildCircleIcon(isRequesting ? '#2563EB' : '#10B981', '#FFFFFF', 15, true)
      })
        .bindTooltip(effectiveFrom ? `Pickup: ${effectiveFrom}` : 'Pickup')
        .addTo(overlay);

      // Destination marker
      L.marker([resolvedDest.lat, resolvedDest.lng], {
        icon: buildSquarePinIcon('#EF4444', '#FFFFFF', 15)
      })
        .bindTooltip(effectiveTo ? `Drop: ${effectiveTo}` : 'Destination')
        .addTo(overlay);

      boundsPoints.push([resolvedOrigin.lat, resolvedOrigin.lng], [resolvedDest.lat, resolvedDest.lng]);

      // Deviation alert segment
      if (showDeviation && polyCoords.length >= 2) {
        const mid = polyCoords[Math.floor(polyCoords.length / 2)];
        const devTarget = [mid[0] + 0.012, mid[1] + 0.014];
        L.polyline([mid, devTarget], {
          color: '#EF4444',
          weight: 5,
          dashArray: '6, 5'
        }).addTo(overlay);
        L.marker(devTarget, { icon: buildCircleIcon('#EF4444', '#FEE2E2', 13, true) }).addTo(overlay);
      }

      // Live tracking Captain GPS marker is managed smoothly in dedicated effect below (zero dummy carProgress simulation)
    }

    // Dynamic corridor pickup points
    if (Array.isArray(pickupPoints) && pickupPoints.length > 0) {
      pickupPoints.forEach((pt, idx) => {
        const ptLat = pt?.coords?.lat ?? (resolvedOrigin ? resolvedOrigin.lat + (idx - 1) * 0.004 : null);
        const ptLng = pt?.coords?.lng ?? (resolvedOrigin ? resolvedOrigin.lng + (idx - 1) * 0.004 : null);
        if (typeof ptLat === 'number' && typeof ptLng === 'number') {
          const isSel = selectedPickup === pt.name || (!selectedPickup && idx === 0);
          const marker = L.marker([ptLat, ptLng], {
            icon: buildHubIcon(pt.name?.split('(')[0]?.trim() || `Hub ${idx + 1}`, isSel)
          }).addTo(overlay);

          if (onSelectPickup) {
            marker.on('click', () => onSelectPickup(pt));
          }
          if (mode === 'pickup') boundsPoints.push([ptLat, ptLng]);
        }
      });
    }

    // Auto-fit bounds only when route endpoints or pickup set change (never reset manual user zoom/pan)
    const routeFitKey = `${mode}|${resolvedOrigin ? `${resolvedOrigin.lat.toFixed(4)},${resolvedOrigin.lng.toFixed(4)}` : ''}|${resolvedDest ? `${resolvedDest.lat.toFixed(4)},${resolvedDest.lng.toFixed(4)}` : ''}|${Array.isArray(pickupPoints) ? pickupPoints.length : 0}`;
    if (mode !== 'picker' && boundsPoints.length >= 2 && lastRouteFitKeyRef.current !== routeFitKey) {
      lastRouteFitKeyRef.current = routeFitKey;
      userInteractedRef.current = false;
      try {
        programmaticMoveRef.current = true;
        map.fitBounds(L.latLngBounds(boundsPoints), { padding: [36, 36], maxZoom: 15, animate: false });
        setTimeout(() => {
          programmaticMoveRef.current = false;
        }, 0);
      } catch {
        programmaticMoveRef.current = false;
      }
    }
  }, [
    mode,
    effectiveGps?.lat,
    effectiveGps?.lng,
    hasRouteRequest,
    resolvedOrigin?.lat,
    resolvedOrigin?.lng,
    resolvedDest?.lat,
    resolvedDest?.lng,
    effectiveFrom,
    effectiveTo,
    routeGeometry,
    pickupPoints,
    selectedPickup,
    nearbyDrivers,
    showDeviation,
    carProgress,
    isRequesting,
    onSelectPickup
  ]);

  // 4b. Smooth live Captain vehicle marker animation, heading rotation & approach route polyline
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return undefined;

    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }

    const hasValidCaptain =
      mode === 'tracking' &&
      captainLocation &&
      isValidCoordinatePair(Number(captainLocation.lat), Number(captainLocation.lng));

    if (!hasValidCaptain) {
      if (captainMarkerRef.current) {
        try { captainMarkerRef.current.remove(); } catch { }
        captainMarkerRef.current = null;
      }
      if (captainAccuracyCircleRef.current) {
        try { captainAccuracyCircleRef.current.remove(); } catch { }
        captainAccuracyCircleRef.current = null;
      }
      if (approachPolylineRef.current) {
        try { approachPolylineRef.current.remove(); } catch { }
        approachPolylineRef.current = null;
      }
      animatedPosRef.current = null;
      return undefined;
    }

    const lat = Number(captainLocation.lat);
    const lng = Number(captainLocation.lng);
    const targetPos = { lat, lng };
    const isLive = captainLocation.isLive === true;
    const acc = Number(captainLocation.accuracy);
    const speed = Number(captainLocation.speed);
    const rawHeading = captainLocation.heading;
    const prevPos = animatedPosRef.current;
    const movedMeters = prevPos ? distanceBetweenCoordsMeters(prevPos, targetPos) : 0;

    // Stationary anti-jitter: only update bearing when reliable movement >= 5m or moving speed >= 1 m/s
    let nextHeading = stableHeadingRef.current;
    if (isLive) {
      const reliableAccuracy = !Number.isFinite(acc) || acc <= 100;
      if (
        typeof rawHeading === 'number' &&
        Number.isFinite(rawHeading) &&
        rawHeading >= 0 &&
        rawHeading <= 360 &&
        (!Number.isFinite(speed) || speed >= 1.0) &&
        (movedMeters >= 5 || !prevPos)
      ) {
        nextHeading = rawHeading;
      } else if (prevPos && movedMeters >= 5 && reliableAccuracy) {
        nextHeading = computeMovementBearingDegrees(prevPos, targetPos, stableHeadingRef.current, 5);
      }
      stableHeadingRef.current = nextHeading;
    }

    const icon = buildVehicleLeafletIcon(L, {
      vehicleType: markerVehicleType,
      heading: nextHeading,
      isLive,
      zoom: map.getZoom ? map.getZoom() : currentZoomRef.current
    });

    if (!captainMarkerRef.current) {
      captainMarkerRef.current = L.marker([lat, lng], {
        icon,
        zIndexOffset: 600,
        __rmIsLive: isLive,
        __rmVehicleType: markerVehicleType
      })
        .bindTooltip(isLive ? 'Captain Live Location' : 'Captain Last Known GPS')
        .addTo(map);
      animatedPosRef.current = targetPos;
    } else {
      captainMarkerRef.current.options.__rmIsLive = isLive;
      captainMarkerRef.current.options.__rmVehicleType = markerVehicleType;
      captainMarkerRef.current.setIcon(icon);
      captainMarkerRef.current.setTooltipContent(isLive ? 'Captain Live Location' : 'Captain Last Known GPS');

      // Stop animation cleanly if GPS is stale/paused/offline or jump is implausibly large
      if (!isLive || !prevPos || movedMeters < 2 || movedMeters > 2500) {
        captainMarkerRef.current.setLatLng([lat, lng]);
        animatedPosRef.current = targetPos;
      } else {
        const startPos = { ...prevPos };
        const durationMs = 850;
        const startTs = typeof performance !== 'undefined' ? performance.now() : Date.now();
        const step = (nowTs) => {
          if (!captainMarkerRef.current) return;
          const elapsed = (nowTs || Date.now()) - startTs;
          const rawRatio = Math.max(0, Math.min(1, elapsed / durationMs));
          const eased = 1 - Math.pow(1 - rawRatio, 3);
          const cur = lerpCoordinate(startPos, targetPos, eased);
          captainMarkerRef.current.setLatLng([cur.lat, cur.lng]);
          animatedPosRef.current = cur;
          if (rawRatio < 1) {
            animFrameRef.current = requestAnimationFrame(step);
          } else {
            animFrameRef.current = null;
          }
        };
        animFrameRef.current = requestAnimationFrame(step);
      }
    }

    // Accuracy circle when approximate (> 30m)
    if (Number.isFinite(acc) && acc > 30 && acc <= 1000) {
      if (!captainAccuracyCircleRef.current) {
        captainAccuracyCircleRef.current = L.circle([lat, lng], {
          radius: acc,
          color: isLive ? '#10B981' : '#94A3B8',
          fillColor: isLive ? '#35D6B0' : '#CBD5E1',
          fillOpacity: 0.14,
          weight: 1,
          interactive: false
        }).addTo(map);
      } else {
        captainAccuracyCircleRef.current.setLatLng([lat, lng]);
        captainAccuracyCircleRef.current.setRadius(acc);
      }
    } else if (captainAccuracyCircleRef.current) {
      try { captainAccuracyCircleRef.current.remove(); } catch { }
      captainAccuracyCircleRef.current = null;
    }

    // Approach route polyline (Captain -> Pickup or Destination)
    if (Array.isArray(approachRouteCoords) && approachRouteCoords.length >= 2) {
      const styleOpts = {
        color: approachTargetKind === 'destination' ? '#059669' : '#2563EB',
        weight: 4.5,
        opacity: isLive ? 0.88 : 0.45,
        dashArray: approachTargetKind === 'destination' ? undefined : '7, 6'
      };
      if (!approachPolylineRef.current) {
        approachPolylineRef.current = L.polyline(approachRouteCoords, styleOpts).addTo(map);
      } else {
        approachPolylineRef.current.setLatLngs(approachRouteCoords);
        approachPolylineRef.current.setStyle(styleOpts);
      }
    } else if (approachPolylineRef.current) {
      try { approachPolylineRef.current.remove(); } catch { }
      approachPolylineRef.current = null;
    }

    if (followCaptain && !userInteractedRef.current) {
      programmaticMoveRef.current = true;
      map.panTo([lat, lng], { animate: true });
      setTimeout(() => {
        programmaticMoveRef.current = false;
      }, 250);
    }

    return () => {
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
        animFrameRef.current = null;
      }
    };
  }, [
    mode,
    captainLocation?.lat,
    captainLocation?.lng,
    captainLocation?.heading,
    captainLocation?.speed,
    captainLocation?.accuracy,
    captainLocation?.isLive,
    markerVehicleType,
    approachRouteCoords,
    approachTargetKind,
    followCaptain
  ]);

  const handleZoomIn = (e) => {
    if (e) e.stopPropagation();
    userInteractedRef.current = true;
    programmaticMoveRef.current = true;
    mapRef.current?.zoomIn(1, { animate: false });
    setTimeout(() => {
      programmaticMoveRef.current = false;
    }, 0);
  };
  const handleZoomOut = (e) => {
    if (e) e.stopPropagation();
    userInteractedRef.current = true;
    programmaticMoveRef.current = true;
    mapRef.current?.zoomOut(1, { animate: false });
    setTimeout(() => {
      programmaticMoveRef.current = false;
    }, 0);
  };
  const handleRecenter = (e) => {
    if (e) e.stopPropagation();
    userInteractedRef.current = false;
    const hasCaptainPos =
      mode === 'tracking' &&
      captainLocation &&
      isValidCoordinatePair(Number(captainLocation.lat), Number(captainLocation.lng));
    const target = hasCaptainPos
      ? { lat: Number(captainLocation.lat), lng: Number(captainLocation.lng) }
      : (effectiveGps || OSM_TILE_CONFIG.defaultCenter);
    if (mapRef.current) {
      programmaticMoveRef.current = true;
      if (hasCaptainPos) {
        mapRef.current.panTo([target.lat, target.lng], { animate: true });
        if (onFollowChangeRef.current) onFollowChangeRef.current(true);
      } else if (hasRouteRequest && resolvedOrigin && resolvedDest) {
        mapRef.current.fitBounds(
          L.latLngBounds([
            [resolvedOrigin.lat, resolvedOrigin.lng],
            [resolvedDest.lat, resolvedDest.lng]
          ]),
          { padding: [36, 36], maxZoom: 15, animate: false }
        );
      } else {
        mapRef.current.setView([target.lat, target.lng], 15, { animate: false });
      }
      setTimeout(() => {
        programmaticMoveRef.current = false;
      }, 250);
    }
    setMapCenter(target);
    if (onLocationChangeRef.current) onLocationChangeRef.current(target);
  };

  const handleToggleFollow = (e) => {
    if (e) e.stopPropagation();
    const nextFollow = !followCaptain;
    userInteractedRef.current = !nextFollow;
    if (onFollowChangeRef.current) {
      onFollowChangeRef.current(nextFollow);
    }
    if (
      nextFollow &&
      mapRef.current &&
      captainLocation &&
      isValidCoordinatePair(Number(captainLocation.lat), Number(captainLocation.lng))
    ) {
      programmaticMoveRef.current = true;
      mapRef.current.panTo([Number(captainLocation.lat), Number(captainLocation.lng)], { animate: true });
      setTimeout(() => {
        programmaticMoveRef.current = false;
      }, 250);
    }
  };

  const displayDistance = distanceKm || liveRouteStats?.distanceKm;
  const displayDuration = durationMin || liveRouteStats?.durationMin;

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height,
        overflow: 'hidden',
        background: '#E5EDE7',
        isolation: 'isolate',
        ...style
      }}
    >
      {/* Leaflet OpenStreetMap Canvas */}
      <div
        ref={containerRef}
        style={{
          width: '100%',
          height: '100%',
          zIndex: 1,
          touchAction: 'none'
        }}
      />

      {/* Picker Crosshair Overlay */}
      {mode === 'picker' && (
        <div
          style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -100%)',
            zIndex: 15,
            pointerEvents: 'none',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center'
          }}
        >
          <div
            style={{
              background: '#051F20',
              color: '#DAF1DE',
              fontSize: '0.68rem',
              fontWeight: 800,
              padding: '3px 8px',
              borderRadius: 8,
              marginBottom: 4,
              whiteSpace: 'nowrap',
              boxShadow: '0 2px 8px rgba(0,0,0,0.25)'
            }}
          >
            {mapCenter.lat.toFixed(4)}, {mapCenter.lng.toFixed(4)}
          </div>
          <div
            style={{
              width: 18,
              height: 18,
              borderRadius: '50%',
              background: '#235347',
              border: '3px solid #FFFFFF',
              boxShadow: '0 3px 10px rgba(0,0,0,0.35)'
            }}
          />
        </div>
      )}

      {/* Top-Left Compact Journey Info Badge */}
      {hasRouteRequest && (badgeLabel || displayDistance) ? (
        <div
          style={{
            position: 'absolute',
            top: controlsTopOffset,
            left: 12,
            zIndex: 28,
            background: 'var(--rm-surface, rgba(255, 255, 255, 0.94))',
            backdropFilter: 'blur(8px)',
            border: '1px solid var(--rm-border, rgba(35, 83, 71, 0.28))',
            borderRadius: 12,
            padding: '5px 10px',
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            maxWidth: 'calc(100% - 76px)',
            boxShadow: '0 3px 10px rgba(5, 31, 32, 0.14)',
            pointerEvents: 'none'
          }}
        >
          <div style={{ width: 7, height: 7, borderRadius: '50%', background: '#10B981', flexShrink: 0 }} />
          <span style={{ fontSize: '0.72rem', fontWeight: '800', color: 'var(--rm-text-primary, #051F20)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {badgeLabel || `${displayDistance} km • ~${displayDuration} min`}
          </span>
        </div>
      ) : (
        <div
          style={{
            position: 'absolute',
            top: controlsTopOffset,
            left: 12,
            zIndex: 28,
            background: 'var(--rm-surface, rgba(255, 255, 255, 0.92))',
            backdropFilter: 'blur(8px)',
            border: '1px solid var(--rm-border, rgba(35, 83, 71, 0.25))',
            borderRadius: 10,
            padding: '4px 8px',
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            boxShadow: '0 2px 6px rgba(0,0,0,0.08)',
            pointerEvents: 'none'
          }}
        >
          <div style={{ width: 6, height: 6, borderRadius: '50%', background: '#10B981' }} />
          <span style={{ fontSize: '0.64rem', fontWeight: '700', color: 'var(--rm-text-primary, #051F20)' }}>
            {usingFallbackTiles ? 'OSM Map' : 'OpenStreetMap'} • {mapCenter.lat.toFixed(4)}, {mapCenter.lng.toFixed(4)}
          </span>
        </div>
      )}

      {/* Floating Zoom & Recenter Controls */}
      <div
        onTouchStart={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        style={{
          position: 'absolute',
          right: 12,
          top: controlsTopOffset,
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
          zIndex: 28,
          pointerEvents: 'auto'
        }}
      >
        <button
          type="button"
          onClick={handleZoomIn}
          style={{
            width: 34,
            height: 34,
            borderRadius: 10,
            background: 'var(--rm-surface, rgba(255,255,255,0.95))',
            border: '1px solid var(--rm-border, #C8E2CF)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--rm-text-primary, #051F20)',
            boxShadow: '0 2px 6px rgba(0,0,0,0.12)',
            cursor: 'pointer'
          }}
          aria-label="Zoom In"
        >
          <Plus size={15} />
        </button>

        <button
          type="button"
          onClick={handleZoomOut}
          style={{
            width: 34,
            height: 34,
            borderRadius: 10,
            background: 'var(--rm-surface, rgba(255,255,255,0.95))',
            border: '1px solid var(--rm-border, #C8E2CF)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--rm-text-primary, #051F20)',
            boxShadow: '0 2px 6px rgba(0,0,0,0.12)',
            cursor: 'pointer'
          }}
          aria-label="Zoom Out"
        >
          <Minus size={15} />
        </button>

        <button
          type="button"
          onClick={handleRecenter}
          style={{
            width: 34,
            height: 34,
            borderRadius: 10,
            background: 'var(--rm-surface, rgba(255,255,255,0.95))',
            border: '1px solid var(--rm-border, #C8E2CF)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--rm-primary, #235347)',
            boxShadow: '0 2px 6px rgba(0,0,0,0.12)',
            cursor: 'pointer'
          }}
          aria-label="Current Location"
          title="Recenter Map"
        >
          <Compass size={15} />
        </button>

        {mode === 'tracking' && onFollowChange && (
          <button
            type="button"
            onClick={handleToggleFollow}
            style={{
              width: 34,
              height: 34,
              borderRadius: 10,
              background: followCaptain ? 'var(--rm-primary, #235347)' : 'var(--rm-surface, rgba(255,255,255,0.95))',
              border: followCaptain ? '1px solid var(--rm-primary, #235347)' : '1px solid var(--rm-border, #C8E2CF)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: followCaptain ? '#FFFFFF' : 'var(--rm-text-primary, #051F20)',
              boxShadow: '0 2px 6px rgba(0,0,0,0.12)',
              cursor: 'pointer'
            }}
            aria-label={followCaptain ? 'Following Captain' : 'Follow Captain'}
            title={followCaptain ? 'Following Captain (tap to pause)' : 'Follow Captain'}
          >
            <LocateFixed size={15} />
          </button>
        )}
      </div>
    </div>
  );
};
