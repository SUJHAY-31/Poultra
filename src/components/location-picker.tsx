import React, { useState, useEffect, useCallback, useRef } from 'react';
import { MapContainer, TileLayer, Marker, useMap, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import 'leaflet-defaulticon-compatibility/dist/leaflet-defaulticon-compatibility.css';
import 'leaflet-defaulticon-compatibility';
import { LocateFixed, MapPin } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

interface LocationData {
  formatted_address: string;
  latitude: number;
  longitude: number;
  country?: string;
  state?: string;
  district?: string;
  village?: string;
  place_id?: string;
}

const defaultCenter: [number, number] = [20.5937, 78.9629]; // Default fallback

// Component to handle map clicks
function MapEvents({ onLocationSelect }: { onLocationSelect: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onLocationSelect(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}

// Component to re-center map when marker changes externally
function MapCenter({ position }: { position: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    map.flyTo(position, 16);
  }, [position, map]);
  return null;
}

export function LocationPicker({ value, onChange }: { value: string; onChange: (val: string) => void }) {
  const [position, setPosition] = useState<[number, number] | null>(null);
  const [displayAddress, setDisplayAddress] = useState("");
  
  // Search state
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState<number>(-1);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const inputRef = useRef<HTMLInputElement>(null);
  const selection = useRef(0);
  const [locating, setLocating] = useState(false);
  const [gpsError, setGpsError] = useState("");
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [approximate, setApproximate] = useState(false);
  useEffect(() => () => { selection.current++; }, []);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Update HTML5 validation on the visible input
  useEffect(() => {
    if (inputRef.current) {
      if (!value) {
        inputRef.current.setCustomValidity("Use your current location or select a location on the map or in search results.");
      } else {
        inputRef.current.setCustomValidity("");
      }
    }
  }, [value]);

  // Restore the selected pin when the farm form loads a saved value.
  useEffect(() => {
    if (value) {
      try {
        const parsed: LocationData = JSON.parse(value);
        if (Number.isFinite(parsed.latitude) && Number.isFinite(parsed.longitude)) {
          setPosition([parsed.latitude, parsed.longitude]);
          const label = parsed.formatted_address || `Lat: ${parsed.latitude.toFixed(6)}, Lng: ${parsed.longitude.toFixed(6)}`;
          setDisplayAddress(label);
          setSearchQuery(label);
        }
      } catch (e) {
        setDisplayAddress(value);
        setSearchQuery(value);
      }
    }
  }, [value]);

  const updateLocation = (data: LocationData) => {
    setDisplayAddress(data.formatted_address);
    setSearchQuery(data.formatted_address);
    onChange(JSON.stringify(data));
  };

  const reverseGeocode = async (lat: number, lng: number, request = ++selection.current) => {
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`, {
        headers: { 'Accept-Language': 'en' }
      });
      const data = await res.json();
      
      if (request !== selection.current) return;
      if (data && !data.error) {
        const address = data.address || {};
        updateLocation({
          formatted_address: data.display_name,
          latitude: lat,
          longitude: lng,
          place_id: data.place_id?.toString(),
          country: address.country,
          state: address.state,
          district: address.county || address.state_district,
          village: address.village || address.suburb || address.town || address.city,
        });
      } else {
        updateLocation({
          formatted_address: `Lat: ${lat.toFixed(4)}, Lng: ${lng.toFixed(4)}`,
          latitude: lat,
          longitude: lng,
        });
      }
    } catch (e) {
      if (request !== selection.current) return;
      console.error("Reverse geocoding failed", e);
      updateLocation({
        formatted_address: `Lat: ${lat.toFixed(4)}, Lng: ${lng.toFixed(4)}`,
        latitude: lat,
        longitude: lng,
      });
    }
  };

  const handleMapClickOrDrag = (lat: number, lng: number) => {
    setLocating(false);
    setGpsError("");
    setGpsAccuracy(null);
    setPosition([lat, lng]);
    updateLocation({ formatted_address: `Lat: ${lat.toFixed(6)}, Lng: ${lng.toFixed(6)}`, latitude: lat, longitude: lng });
    setShowDropdown(false);
    reverseGeocode(lat, lng);
  };

  const handleCurrentLocation = () => {
    setGpsError("");
    if (!window.isSecureContext) {
      setGpsError("Device location requires an HTTPS connection. You can still choose a pin on the map.");
      return;
    }
    if (!navigator.geolocation) {
      setGpsError("This browser does not support device location. Choose a pin on the map.");
      return;
    }
    const request = ++selection.current;
    setLocating(true);
    setApproximate(false);
    setGpsAccuracy(null);
    setShowDropdown(false);
    setIsSearching(false);
    const locate = (useFallback: boolean) => {
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
          if (request !== selection.current) return;
          const { latitude, longitude, accuracy } = coords;
          setLocating(false);
          setGpsAccuracy(Number.isFinite(accuracy) ? Math.ceil(accuracy) : null);
          setPosition([latitude, longitude]);
          updateLocation({
            formatted_address: `${useFallback ? "Approximate location" : "GPS"}: ${latitude.toFixed(6)}, ${longitude.toFixed(6)}`,
            latitude,
            longitude,
          });
        },
        (error) => {
          if (request !== selection.current) return;
          if (!useFallback && (error.code === 3 || error.code === 2)) {
            setApproximate(true);
            locate(true);
            return;
          }
          setLocating(false);
          const retained = position ? " Your existing pin is still selected." : " You can choose a pin on the map.";
          setGpsError((error.code === 1
            ? "Location permission was denied. Allow location in your browser settings."
            : "Your device could not provide a location. Check that location services are enabled.") + retained);
        },
        useFallback
          ? { enableHighAccuracy: false, maximumAge: 60000, timeout: 7000 }
          : { enableHighAccuracy: true, maximumAge: 0, timeout: 8000 }
      );
    };
    locate(false);
  };

  // Debounced search logic
  useEffect(() => {
    let cancelled = false;
    const request = selection.current;
    const timer = setTimeout(async () => {
      if (searchQuery && searchQuery !== displayAddress && showDropdown) {
        setIsSearching(true);
        try {
          const res = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(searchQuery)}`, {
            headers: { 'Accept-Language': 'en' }
          });
          const data = await res.json();
          if (cancelled || request !== selection.current) return;
          const results = data || [];
          
          if (results.length === 1) {
            const singleResult = results[0];
            const lat = parseFloat(singleResult.lat);
            const lng = parseFloat(singleResult.lon);
            setPosition([lat, lng]);
            setShowDropdown(false);
            
            updateLocation({
              formatted_address: singleResult.display_name,
              latitude: lat,
              longitude: lng,
              place_id: singleResult.place_id?.toString(),
            });
            
            reverseGeocode(lat, lng);
            setSearchResults([]);
            setSelectedIndex(-1);
          } else {
            setSearchResults(results);
            setSelectedIndex(-1);
          }
        } catch (e) {
          console.error("Search failed", e);
        } finally {
          if (!cancelled && request === selection.current) setIsSearching(false);
        }
      } else {
        setSearchResults([]);
        setSelectedIndex(-1);
      }
    }, 600); // 600ms debounce
    return () => { cancelled = true; clearTimeout(timer); };
  }, [searchQuery, showDropdown, displayAddress]);

  const selectSearchResult = (result: any) => {
    setLocating(false);
    setGpsError("");
    setGpsAccuracy(null);
    const lat = parseFloat(result.lat);
    const lng = parseFloat(result.lon);
    setPosition([lat, lng]);
    setShowDropdown(false);
    
    updateLocation({
      formatted_address: result.display_name,
      latitude: lat,
      longitude: lng,
      place_id: result.place_id?.toString(),
    });
    reverseGeocode(lat, lng);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showDropdown || searchResults.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev < searchResults.length - 1 ? prev + 1 : prev));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev > 0 ? prev - 1 : -1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (selectedIndex >= 0 && selectedIndex < searchResults.length) {
        selectSearchResult(searchResults[selectedIndex]);
      }
    } else if (e.key === 'Escape') {
      setShowDropdown(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex gap-2 relative">
        <div className="relative flex-1">
          <Input 
            ref={inputRef}
            aria-label="Search location"
            placeholder="Search location..." 
            value={searchQuery}
            required
            onChange={(e) => {
              selection.current++;
              setLocating(false);
              setGpsError("");
              setGpsAccuracy(null);
              setSearchQuery(e.target.value);
              setShowDropdown(true);
            }}
            onFocus={() => setShowDropdown(true)}
            onBlur={() => setTimeout(() => setShowDropdown(false), 200)}
            onKeyDown={handleKeyDown}
          />
          {showDropdown && (searchQuery.length > 0) && (
            <div className="absolute z-[1000] mt-1 w-full rounded-md border border-border bg-popover text-popover-foreground shadow-md outline-none">
              {isSearching ? (
                <div className="p-4 text-sm text-center text-muted-foreground">Searching...</div>
              ) : searchResults.length > 0 ? (
                <ul className="max-h-60 overflow-auto py-1 text-sm">
                  {searchResults.map((res, i) => (
                    <li 
                      key={i} 
                      className={`relative flex cursor-pointer select-none items-center rounded-sm px-2 py-1.5 hover:bg-accent hover:text-accent-foreground mx-1 ${
                        selectedIndex === i ? 'bg-accent text-accent-foreground' : ''
                      }`}
                      onClick={() => selectSearchResult(res)}
                      onMouseEnter={() => setSelectedIndex(i)}
                    >
                      <MapPin className="mr-2 h-4 w-4 shrink-0 opacity-50" />
                      <span className="truncate">{res.display_name}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="p-4 text-sm text-center text-muted-foreground">No results found.</div>
              )}
            </div>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" onClick={handleCurrentLocation} disabled={locating} className="min-h-11">
          <LocateFixed className="size-4" aria-hidden="true" />
          {locating ? "Finding your location…" : "Use my location"}
        </Button>
        {locating && <span role="status" className="text-xs text-muted-foreground">{approximate ? "Trying an approximate location…" : "Waiting for device location."}</span>}
        {!locating && gpsAccuracy !== null && <span role="status" className="text-xs text-muted-foreground">{approximate ? "Approximate location · check or adjust the pin" : "Location selected"} · estimated accuracy ±{gpsAccuracy} m</span>}
      </div>
      {gpsError && <p role="alert" className="text-sm text-destructive">{gpsError}</p>}

      <div className="border border-border rounded-lg overflow-hidden relative z-0 h-[250px]">
        {!isOnline ? (
          <div className="flex h-full w-full items-center justify-center bg-muted/50 text-sm text-muted-foreground">
            Unable to load map. Check internet connection.
          </div>
        ) : (
          <MapContainer 
            center={position || defaultCenter} 
            zoom={position ? 16 : 4} 
            style={{ height: '100%', width: '100%' }}
            scrollWheelZoom={true}
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
              url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <MapEvents onLocationSelect={handleMapClickOrDrag} />
            {position && (
              <>
                <MapCenter position={position} />
                <Marker 
                  position={position} 
                  draggable={true}
                  eventHandlers={{
                    dragend: (e) => {
                      const marker = e.target;
                      const pos = marker.getLatLng();
                      handleMapClickOrDrag(pos.lat, pos.lng);
                    },
                  }}
                />
              </>
            )}
          </MapContainer>
        )}
      </div>
      <input type="hidden" name="location" value={value} />
    </div>
  );
}
