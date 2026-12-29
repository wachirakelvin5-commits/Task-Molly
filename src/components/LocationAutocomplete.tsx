import React, { useState, useEffect, useRef } from 'react';
import { MapPin, Navigation, X, Check, Building2, Compass, History } from 'lucide-react';
import {
  addressAt,
  addressFromPhoton,
  getDevicePosition,
  LOCATION_MESSAGES,
  locationAlreadyAllowed,
  LocationError,
  searchUrl,
  type Point,
} from '../lib/deviceLocation';
import { toGpsPoint, type GpsPoint } from '../lib/gpsPoint';
import { joinUnit, splitUnit, type UnitParts } from '../lib/unitAddress';
import { loadAddress } from '../lib/savedAddress';

export interface LocationSelection {
  fullAddress: string;
  neighborhood: string;
  specificAddress: string;
  /** The exact point, when the address came from the device's location. Dropped if they edit the address. */
  gps?: GpsPoint;
}

interface LocationAutocompleteProps {
  value: string;
  onChange: (selection: LocationSelection) => void;
  unitOrApartment: string;
  onUnitChange: (unit: string) => void;
  placeholder?: string;
  error?: string;
  /** Request-popup style: no titles, the apartment box says what it is inside the box. */
  compact?: boolean;
}

interface PlaceSuggestion {
  id: string;
  mainText: string;
  secondaryText: string;
  neighborhood: string;
  fullAddress: string;
}

// Curated list of Nairobi's prominent estates, landmarks, malls, and streets
const POPULAR_NAIROBI_PLACES: PlaceSuggestion[] = [
  { id: '1', mainText: 'Kilimani', secondaryText: 'Argwings Kodhek / Denis Pritt, Nairobi', neighborhood: 'Kilimani', fullAddress: 'Kilimani, Nairobi' },
  { id: '2', mainText: 'Westlands', secondaryText: 'Waiyaki Way / Mpaka Road, Nairobi', neighborhood: 'Westlands', fullAddress: 'Westlands, Nairobi' },
  { id: '3', mainText: 'Kileleshwa', secondaryText: 'Kandara Road / Oloitokitok Rd, Nairobi', neighborhood: 'Kileleshwa', fullAddress: 'Kileleshwa, Nairobi' },
  { id: '4', mainText: 'Lavington', secondaryText: 'James Gichuru / Muthangari, Nairobi', neighborhood: 'Lavington', fullAddress: 'Lavington, Nairobi' },
  { id: '5', mainText: 'Karen', secondaryText: 'Ngong Road / Karen Cross, Nairobi', neighborhood: 'Karen', fullAddress: 'Karen, Nairobi' },
  { id: '6', mainText: 'Nairobi CBD', secondaryText: 'Kenyatta Ave / Moi Ave, Central Nairobi', neighborhood: 'CBD', fullAddress: 'Central Business District, Nairobi' },
  { id: '7', mainText: 'Sarit Centre', secondaryText: 'Karuna Road, Westlands, Nairobi', neighborhood: 'Westlands', fullAddress: 'Sarit Centre, Karuna Rd, Westlands, Nairobi' },
  { id: '8', mainText: 'Yaya Centre', secondaryText: 'Argwings Kodhek Rd, Kilimani, Nairobi', neighborhood: 'Kilimani', fullAddress: 'Yaya Centre, Argwings Kodhek Rd, Kilimani, Nairobi' },
  { id: '9', mainText: 'The Hub Karen', secondaryText: 'Dagoretti Road, Karen, Nairobi', neighborhood: 'Karen', fullAddress: 'The Hub, Dagoretti Rd, Karen, Nairobi' },
  { id: '10', mainText: 'Two Rivers Mall', secondaryText: 'Limuru Road, Ruaka / Runda Border, Nairobi', neighborhood: 'Runda', fullAddress: 'Two Rivers Mall, Limuru Rd, Nairobi' },
  { id: '11', mainText: 'South B', secondaryText: 'Mombasa Road / Plainsview, Nairobi', neighborhood: 'South B', fullAddress: 'South B, Nairobi' },
  { id: '12', mainText: 'South C', secondaryText: 'Muhoho Ave / Bellevue, Nairobi', neighborhood: 'South C', fullAddress: 'South C, Nairobi' },
  { id: '13', mainText: 'Parklands', secondaryText: '3rd Parklands / Limuru Rd, Nairobi', neighborhood: 'Parklands', fullAddress: 'Parklands, Nairobi' },
  { id: '14', mainText: 'Roysambu', secondaryText: 'TRM Drive / Lumumba Drive, Thika Road', neighborhood: 'Roysambu', fullAddress: 'Roysambu, Thika Rd, Nairobi' },
  { id: '15', mainText: 'Runda', secondaryText: 'Runda Drive / Pan Africa Insurance, Nairobi', neighborhood: 'Runda', fullAddress: 'Runda Estate, Nairobi' },
  { id: '16', mainText: 'Riverside Drive', secondaryText: 'Riverside / Chiromo Road, Westlands, Nairobi', neighborhood: 'Riverside', fullAddress: 'Riverside Drive, Nairobi' },
  { id: '17', mainText: 'Garden City Mall', secondaryText: 'Thika Superhighway, Roysambu / Kasarani', neighborhood: 'Thika Road', fullAddress: 'Garden City Mall, Thika Rd, Nairobi' },
  { id: '18', mainText: 'Upper Hill', secondaryText: 'Hospital Road / Mara Road, Nairobi', neighborhood: 'Upper Hill', fullAddress: 'Upper Hill, Nairobi' },
  { id: '19', mainText: 'Langata', secondaryText: 'Langata Road / Dam Estate, Nairobi', neighborhood: 'Langata', fullAddress: 'Langata, Nairobi' },
  { id: '20', mainText: 'Syokimau', secondaryText: 'Katani Road / Mombasa Road, Nairobi Metro', neighborhood: 'Syokimau', fullAddress: 'Syokimau, Mombasa Rd, Nairobi' },
  { id: '21', mainText: 'Ngong Road', secondaryText: 'Junction Mall / Adams Arcade, Nairobi', neighborhood: 'Ngong Road', fullAddress: 'Ngong Road, Nairobi' },
  { id: '22', mainText: 'Gigiri', secondaryText: 'UN Avenue / Village Market, Nairobi', neighborhood: 'Gigiri', fullAddress: 'Gigiri, UN Avenue, Nairobi' },
  { id: '23', mainText: 'Muthaiga', secondaryText: 'Muthaiga Road / Gertrude\'s, Nairobi', neighborhood: 'Muthaiga', fullAddress: 'Muthaiga, Nairobi' },
  { id: '24', mainText: 'Pangani', secondaryText: 'Murang\'a Road / Juja Road, Nairobi', neighborhood: 'Pangani', fullAddress: 'Pangani, Nairobi' },
  { id: '25', mainText: 'Kasarani', secondaryText: 'Mwiki Road / Sportsview, Nairobi', neighborhood: 'Kasarani', fullAddress: 'Kasarani, Nairobi' },
  { id: '26', mainText: 'Madaraka', secondaryText: 'Strathmore / Ole Sangale Rd, Nairobi', neighborhood: 'Madaraka', fullAddress: 'Madaraka Estate, Nairobi' }
];

export default function LocationAutocomplete({
  value,
  onChange,
  unitOrApartment,
  onUnitChange,
  placeholder = 'Search address, estate, building, or road in Nairobi...',
  error,
  compact = false
}: LocationAutocompleteProps) {
  const [inputValue, setInputValue] = useState(value || '');
  const [isOpen, setIsOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const [locationNote, setLocationNote] = useState<{ text: string; isProblem: boolean } | null>(null);
  /** Where the client is, once known: address suggestions are ranked by distance from here. */
  const nearRef = useRef<Point | null>(null);
  const [savedAddress] = useState(loadAddress);
  /** Goes up on every edit or new lookup, so a slow GPS answer never replaces what was typed since. */
  // The two address boxes. The form gets one line, and only once both boxes are filled.
  const [unitParts, setUnitParts] = useState<UnitParts>(() => splitUnit(unitOrApartment));
  const emittedUnit = useRef(unitOrApartment);
  useEffect(() => {
    // A unit set from outside (e.g. "Same as last time") fills the boxes.
    if (unitOrApartment === emittedUnit.current) return;
    const parts = splitUnit(unitOrApartment);
    setUnitParts(parts);
    const joined = joinUnit(parts);
    emittedUnit.current = joined;
    if (joined !== unitOrApartment) onUnitChange(joined);
  }, [unitOrApartment]);
  const updateUnit = (parts: UnitParts) => {
    setUnitParts(parts);
    const joined = joinUnit(parts);
    emittedUnit.current = joined;
    onUnitChange(joined);
  };

  const editRef = useRef(0);
  /** Same for address searches: only the newest one may show its results. */
  const searchRef = useRef(0);

  // Sync internal input value if prop changes externally
  useEffect(() => {
    if (value && value !== inputValue) {
      setInputValue(value);
    }
  }, [value]);

  // Click outside to close suggestion dropdown
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Filter local & remote suggestions
  const searchPlaces = (query: string) => {
    const trimmed = query.trim().toLowerCase();
    const searchId = ++searchRef.current;
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    setIsLoading(false);

    // 1. Local instant suggestions
    const localMatches = trimmed
      ? POPULAR_NAIROBI_PLACES.filter(p => 
          p.mainText.toLowerCase().includes(trimmed) || 
          p.secondaryText.toLowerCase().includes(trimmed) ||
          p.neighborhood.toLowerCase().includes(trimmed)
        )
      : POPULAR_NAIROBI_PLACES.slice(0, 7);

    setSuggestions(localMatches);

    // 2. If user typed 3+ chars, query live Photon geocoding API for exact addresses, nearest first
    if (trimmed.length >= 3) {
      setIsLoading(true);
      debounceTimerRef.current = setTimeout(async () => {
        try {
          const res = await fetch(searchUrl(query, nearRef.current));
          if (res.ok) {
            const data = await res.json();
            if (searchId !== searchRef.current) return;
            if (data.features && data.features.length > 0) {
              const liveSuggestions: PlaceSuggestion[] = data.features.flatMap((f: any, idx: number) => {
                const address = addressFromPhoton(f.properties || {});
                if (!address) return [];
                const mainText = address.specificAddress;
                return [{
                  id: `live-${idx}-${mainText}`,
                  mainText,
                  secondaryText: address.fullAddress.split(', ').slice(1).join(', ') || 'Kenya',
                  neighborhood: address.neighborhood,
                  fullAddress: address.fullAddress
                }];
              });

              // Combine unique items
              setSuggestions(prev => {
                // By full address: the same road name can be in several towns.
                const seen = new Set(prev.map(p => p.fullAddress.toLowerCase()));
                const newAdditions = liveSuggestions.filter(s => {
                  const key = s.fullAddress.toLowerCase();
                  return !seen.has(key) && seen.add(key);
                });
                return [...prev, ...newAdditions].slice(0, 10);
              });
            }
          }
        } catch {
          // Graceful fallback to rich local list
        } finally {
          if (searchId === searchRef.current) setIsLoading(false);
        }
      }, 250);
    }
  };

  /** The client typed, picked or cleared an address: drop any lookup still running, and its message. */
  const cancelLocating = () => {
    editRef.current++;
    setIsLocating(false);
    setLocationNote(null);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const text = e.target.value;
    cancelLocating();
    setInputValue(text);
    setIsOpen(true);
    searchPlaces(text);

    // Update parent with custom input as fallback
    onChange({
      fullAddress: text,
      neighborhood: 'Nairobi Area',
      specificAddress: text
    });
  };

  const handleSelectPlace = (place: PlaceSuggestion) => {
    cancelLocating();
    setInputValue(place.fullAddress);
    setIsOpen(false);
    onChange({
      fullAddress: place.fullAddress,
      neighborhood: place.neighborhood,
      specificAddress: place.mainText
    });
  };

  const handleClear = () => {
    cancelLocating();
    setInputValue('');
    onChange({
      fullAddress: '',
      neighborhood: '',
      specificAddress: ''
    });
    setSuggestions(POPULAR_NAIROBI_PLACES.slice(0, 7));
  };

  const handleUseSaved = () => {
    if (!savedAddress) return;
    cancelLocating();
    setIsOpen(false);
    setInputValue(savedAddress.location.fullAddress);
    onChange(savedAddress.location);
    onUnitChange(savedAddress.unit);
  };

  /** `automatic`: on opening the form, so a failure stays quiet; the button is still there. */
  const locate = async (automatic = false) => {
    const editId = ++editRef.current;
    const isCurrent = () => editId === editRef.current;
    setIsOpen(false);
    setIsLocating(true);
    setLocationNote(null);
    try {
      const position = await getDevicePosition();
      nearRef.current = position;
      const address = await addressAt(position);
      if (!isCurrent()) return;
      setInputValue(address.fullAddress);
      const gps = toGpsPoint(position);
      onChange(gps ? { ...address, gps } : address);
      setLocationNote({
        text: gps
          ? 'GPS point added for the provider you confirm. Now add your building below. Job somewhere else? Type that address instead.'
          : 'This is only your approximate area. Please add your road, then your building below.',
        isProblem: false
      });
    } catch (err) {
      if (!isCurrent() || automatic) return;
      setLocationNote({
        text: err instanceof LocationError ? err.message : LOCATION_MESSAGES['not-found'],
        isProblem: true
      });
    } finally {
      if (isCurrent()) setIsLocating(false);
    }
  };

  // Like Uber: fill in the location straight away for clients who have already allowed it.
  // Everyone else gets the button, because the browser has to ask them once.
  useEffect(() => {
    if (!value) {
      const editId = editRef.current;
      locationAlreadyAllowed().then((allowed) => {
        if (allowed && editId === editRef.current) locate(true);
      });
    }
    return () => {
      editRef.current++;
      searchRef.current++;
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    };
  }, []);

  return (
    <div ref={wrapperRef} className={`relative w-full ${compact ? 'space-y-3' : 'space-y-2'}`}>
      {/* Uber-like location search bar */}
      <div className="relative flex items-center">
        {/* Left pin / search indicator */}
        <div className="absolute left-3.5 flex items-center pointer-events-none text-accent-gold">
          {isLoading ? (
            <div className="w-4 h-4 border-2 border-accent-gold border-t-transparent rounded-full animate-spin" />
          ) : (
            <MapPin size={18} className="text-accent-gold" />
          )}
        </div>

        {/* Location input with Uber style */}
        <input
          type="text"
          value={inputValue}
          onChange={handleInputChange}
          onFocus={() => {
            setIsOpen(true);
            if (suggestions.length === 0) searchPlaces(inputValue);
          }}
          placeholder={placeholder}
          required
          autoComplete="off"
          aria-label={compact ? 'Location' : undefined}
          className={`w-full pl-10 pr-20 py-3 bg-primary-bg/50 border border-warm-gray ${compact ? 'rounded-xl' : 'rounded-2xl'} text-xs sm:text-sm text-rich-black placeholder:text-rich-black/40 focus:outline-none focus:border-accent-gold focus:ring-2 focus:ring-accent-gold/20 transition-all font-medium shadow-2xs`}
        />

        {/* Right action buttons: Clear or GPS */}
        <div className="absolute right-2.5 flex items-center gap-1.5">
          {inputValue && (
            <button
              type="button"
              onClick={handleClear}
              className="p-1 rounded-full text-rich-black/40 hover:text-rich-black hover:bg-neutral-200/70 transition-colors"
              title="Clear location"
            >
              <X size={14} />
            </button>
          )}

          <button
            type="button"
            onClick={() => locate()}
            disabled={isLocating}
            title="Use current GPS location"
            aria-label="Use my current location"
            className="p-1.5 rounded-xl bg-neutral-100 hover:bg-accent-gold/15 text-rich-black/70 hover:text-accent-gold transition-colors flex items-center gap-1 text-[11px] font-bold"
          >
            {isLocating ? (
              <div className="w-3.5 h-3.5 border-2 border-accent-gold border-t-transparent rounded-full animate-spin" />
            ) : (
              <Navigation size={13} className="text-accent-gold" />
            )}
            <span className="hidden sm:inline">GPS</span>
          </button>
        </div>
      </div>

      {!isOpen && !inputValue && (
        <button
          type="button"
          onClick={() => locate()}
          disabled={isLocating}
          className="w-full px-3.5 py-2.5 flex items-center justify-center gap-2 rounded-xl border border-accent-gold/40 bg-accent-gold/10 hover:bg-accent-gold/20 text-xs sm:text-sm font-bold text-rich-black transition-colors disabled:opacity-70"
        >
          <Navigation size={14} className="text-accent-gold" />
          {isLocating ? 'Finding your location...' : 'Use my current location'}
        </button>
      )}

      {!isOpen && savedAddress && !unitOrApartment && !unitParts.apartment && !unitParts.house && (
        <button
          type="button"
          onClick={handleUseSaved}
          className="w-full px-3.5 py-2.5 flex items-center gap-2 rounded-xl border border-warm-gray bg-white hover:border-accent-gold text-xs sm:text-sm text-rich-black transition-colors text-left"
        >
          <History size={14} className="text-accent-gold shrink-0" />
          <span className="truncate"><b>Same as last time:</b> {[savedAddress.unit, savedAddress.location.fullAddress].filter(Boolean).join(', ')}</span>
        </button>
      )}

      {locationNote && (
        <p role="status" className={`text-[11px] font-semibold ${locationNote.isProblem ? 'text-red-600' : 'text-rich-black/60'}`}>
          {locationNote.text}
        </p>
      )}

      {/* Uber-like dropdown suggestions popup */}
      {isOpen && (
        <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-warm-gray/90 rounded-2xl shadow-2xl z-50 overflow-hidden max-h-72 overflow-y-auto no-scrollbar animate-in fade-in zoom-in-95 duration-150">
          
          {/* Quick "Use current location" button inside dropdown */}
          <button
            type="button"
            onClick={() => locate()}
            className="w-full px-4 py-3 flex items-center gap-3 hover:bg-neutral-50 transition-colors border-b border-warm-gray/50 text-left text-rich-black cursor-pointer group"
          >
            <div className="w-8 h-8 rounded-full bg-accent-gold/10 flex items-center justify-center shrink-0 group-hover:bg-accent-gold/20 transition-colors">
              <Compass size={16} className="text-accent-gold" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-xs sm:text-sm font-bold text-rich-black group-hover:text-accent-gold transition-colors">
                Use Current Location
              </div>
              <div className="text-[10px] sm:text-xs text-rich-black/50">
                Detect location using phone or device GPS
              </div>
            </div>
          </button>

          {/* List of matching Nairobi addresses & hubs */}
          <div className="py-1">
            <div className="px-3.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-rich-black/40">
              {inputValue ? 'Matching Places & Addresses' : 'Popular Nairobi Estates & Hubs'}
            </div>

            {suggestions.map((place) => {
              const isSelected = inputValue === place.fullAddress;
              return (
                <button
                  key={place.id}
                  type="button"
                  onClick={() => handleSelectPlace(place)}
                  className={`w-full px-4 py-2.5 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                    isSelected ? 'bg-accent-gold/10' : 'hover:bg-neutral-50'
                  }`}
                >
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                    isSelected ? 'bg-accent-gold text-white' : 'bg-neutral-100 text-rich-black/60'
                  }`}>
                    <Building2 size={15} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs sm:text-sm font-bold text-rich-black truncate">
                      {place.mainText}
                    </div>
                    <div className="text-[10px] sm:text-xs text-rich-black/50 truncate">
                      {place.secondaryText}
                    </div>
                  </div>
                  {isSelected && <Check size={14} className="text-accent-gold shrink-0" />}
                </button>
              );
            })}

            {suggestions.length === 0 && (
              <div className="px-4 py-4 text-center text-xs text-rich-black/50">
                No matching places found. You can keep typing your custom street address.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Apartment name and house number: what a map can't tell the provider. Both required. */}
      {compact ? (
        <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-2">
          <input
            type="text"
            value={unitParts.apartment}
            onChange={(e) => updateUnit({ ...unitParts, apartment: e.target.value })}
            placeholder="Apartment / building name"
            aria-label="Apartment or building name"
            required
            maxLength={70}
            className="w-full px-3.5 py-3 bg-primary-bg/50 border border-warm-gray rounded-xl text-xs sm:text-sm text-rich-black placeholder:text-rich-black/40 focus:outline-none focus:border-accent-gold font-medium"
          />
          <input
            type="text"
            value={unitParts.house}
            onChange={(e) => updateUnit({ ...unitParts, house: e.target.value })}
            placeholder="House no."
            aria-label="House number"
            required
            maxLength={25}
            className="w-full px-3.5 py-3 bg-primary-bg/50 border border-warm-gray rounded-xl text-xs sm:text-sm text-rich-black placeholder:text-rich-black/40 focus:outline-none focus:border-accent-gold font-medium"
          />
        </div>
      ) : (
        <div className="pt-1 grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-2">
          <div>
            <label className="block text-[10px] font-bold text-rich-black/60 uppercase mb-1">
              Apartment / building <span className="text-accent-gold">*</span>
            </label>
            <input
              type="text"
              value={unitParts.apartment}
              onChange={(e) => updateUnit({ ...unitParts, apartment: e.target.value })}
              placeholder="e.g. Greenwood Court"
              aria-label="Apartment or building name"
              required
              maxLength={70}
              className="w-full p-2.5 bg-primary-bg/40 border border-warm-gray rounded-xl text-xs sm:text-sm text-rich-black placeholder:text-rich-black/40 focus:outline-none focus:border-accent-gold"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-rich-black/60 uppercase mb-1">
              House no. <span className="text-accent-gold">*</span>
            </label>
            <input
              type="text"
              value={unitParts.house}
              onChange={(e) => updateUnit({ ...unitParts, house: e.target.value })}
              placeholder="e.g. 12"
              aria-label="House number"
              required
              maxLength={25}
              className="w-full p-2.5 bg-primary-bg/40 border border-warm-gray rounded-xl text-xs sm:text-sm text-rich-black placeholder:text-rich-black/40 focus:outline-none focus:border-accent-gold"
            />
          </div>
        </div>
      )}

      {error && (
        <p className="text-[11px] font-semibold text-red-500">{error}</p>
      )}
    </div>
  );
}
