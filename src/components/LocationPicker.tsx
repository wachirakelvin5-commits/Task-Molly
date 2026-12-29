import { useState, useRef } from 'react';
import { History, MapPin, Navigation, X } from 'lucide-react';
import { addressAt, getDevicePosition, LOCATION_MESSAGES, LocationError } from '../lib/deviceLocation';
import { toGpsPoint, type GpsPoint } from '../lib/gpsPoint';
import { loadAddress } from '../lib/savedAddress';

export interface LocationSelection {
  fullAddress: string;
  neighborhood: string;
  specificAddress: string;
  /** The exact point, when the address came from the device's location. Dropped if they edit the address. */
  gps?: GpsPoint;
}

interface LocationPickerProps {
  value: string;
  onChange: (selection: LocationSelection) => void;
  unitOrApartment: string;
  onUnitChange: (unit: string) => void;
  /** Request-popup style: no titles, the apartment box says what it is inside the box. */
  compact?: boolean;
}

const NOTHING: LocationSelection = { fullAddress: '', neighborhood: '', specificAddress: '' };

/**
 * One button, "Use my current location", that turns into the location it finds. Clients who have
 * asked before can also pick "Same as last time". A box to type in only appears when the device's
 * location can't be used (blocked, not found) or is too rough to name a road.
 */
export default function LocationPicker({ value, onChange, unitOrApartment, onUnitChange, compact = false }: LocationPickerProps) {
  const [isLocating, setIsLocating] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [note, setNote] = useState<{ text: string; isProblem: boolean } | null>(null);
  const [savedAddress] = useState(loadAddress);
  /** Goes up on every other choice, so a slow GPS answer never replaces it. */
  const lookupRef = useRef(0);

  /** They typed, cleared or picked the last address: drop any lookup still running, and its message. */
  const cancelLocating = () => {
    lookupRef.current++;
    setIsLocating(false);
    setNote(null);
  };

  const locate = async () => {
    const lookup = ++lookupRef.current;
    const isCurrent = () => lookup === lookupRef.current;
    setIsLocating(true);
    setNote(null);
    try {
      const position = await getDevicePosition();
      const address = await addressAt(position);
      if (!isCurrent()) return;
      const gps = toGpsPoint(position);
      onChange(gps ? { ...address, gps } : address);
      setIsTyping(!gps);
      if (!gps) setNote({ text: 'This is only your approximate area. Please add your road, then your building below.', isProblem: false });
    } catch (err) {
      if (!isCurrent()) return;
      setIsTyping(true);
      setNote({ text: err instanceof LocationError ? err.message : LOCATION_MESSAGES['not-found'], isProblem: true });
    } finally {
      if (isCurrent()) setIsLocating(false);
    }
  };

  const handleType = (text: string) => {
    cancelLocating();
    onChange({ fullAddress: text, neighborhood: 'Nairobi Area', specificAddress: text });
  };

  const handleClear = () => {
    cancelLocating();
    setIsTyping(false);
    onChange(NOTHING);
  };

  const handleUseSaved = () => {
    if (!savedAddress) return;
    cancelLocating();
    setIsTyping(false);
    onChange(savedAddress.location);
    onUnitChange(savedAddress.unit);
  };

  const corners = compact ? 'rounded-xl' : 'rounded-2xl';
  const found = !!value && !isTyping;

  return (
    <div className={`w-full ${compact ? 'space-y-3' : 'space-y-2'}`}>
      {found ? (
        <div data-testid="chosen-location" className={`w-full pl-3.5 pr-2 py-2 flex items-center gap-2 border border-accent-gold/40 bg-accent-gold/10 ${corners}`}>
          <MapPin size={16} className="text-accent-gold shrink-0" />
          <span className="flex-1 min-w-0 break-words text-xs sm:text-sm font-bold text-rich-black">{value}</span>
          <button
            type="button"
            onClick={handleClear}
            aria-label="Change location"
            title="Change location"
            className="p-1.5 rounded-full text-rich-black/40 hover:text-rich-black hover:bg-white transition-colors shrink-0 cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={locate}
          disabled={isLocating}
          className={`w-full px-3.5 py-3 flex items-center justify-center gap-2 border border-accent-gold/40 bg-accent-gold/10 hover:bg-accent-gold/20 text-xs sm:text-sm font-bold text-rich-black transition-colors disabled:opacity-70 cursor-pointer ${corners}`}
        >
          {isLocating
            ? <span className="w-3.5 h-3.5 border-2 border-accent-gold border-t-transparent rounded-full animate-spin" />
            : <Navigation size={14} className="text-accent-gold" />}
          {isLocating ? 'Finding your location...' : 'Use my current location'}
        </button>
      )}

      {!value && savedAddress && (
        <button
          type="button"
          onClick={handleUseSaved}
          className={`w-full px-3.5 py-2.5 flex items-center gap-2 border border-warm-gray bg-white hover:border-accent-gold text-xs sm:text-sm text-rich-black transition-colors text-left cursor-pointer ${corners}`}
        >
          <History size={14} className="text-accent-gold shrink-0" />
          <span className="truncate"><b>Same as last time:</b> {[savedAddress.unit, savedAddress.location.fullAddress].filter(Boolean).join(', ')}</span>
        </button>
      )}

      {note && (
        <p role="status" className={`text-[11px] font-semibold ${note.isProblem ? 'text-red-600' : 'text-rich-black/60'}`}>
          {note.text}
        </p>
      )}

      {isTyping && (
        <input
          type="text"
          value={value}
          onChange={(e) => handleType(e.target.value)}
          placeholder="Estate or road, and town"
          aria-label="Location"
          autoComplete="off"
          maxLength={200}
          className={`w-full px-3.5 py-3 bg-primary-bg/50 border border-warm-gray text-xs sm:text-sm text-rich-black placeholder:text-rich-black/40 focus:outline-none focus:border-accent-gold font-medium ${corners}`}
        />
      )}

      {/* Building and house number: what a map can't tell the provider */}
      <div className={compact ? '' : 'pt-1'}>
        {!compact && (
          <span className="block text-[10px] font-bold text-rich-black/60 uppercase mb-1">
            Building or landmark & house number <span className="text-accent-gold">*</span>
          </span>
        )}
        <input
          type="text"
          value={unitOrApartment}
          onChange={(e) => onUnitChange(e.target.value)}
          placeholder={compact ? 'Building or landmark & house number' : 'e.g. Greenwood Court, House 12, blue gate'}
          aria-label="Building or landmark and house number"
          required
          maxLength={100}
          className="w-full px-3.5 py-3 bg-primary-bg/50 border border-warm-gray rounded-xl text-xs sm:text-sm text-rich-black placeholder:text-rich-black/40 focus:outline-none focus:border-accent-gold font-medium"
        />
      </div>
    </div>
  );
}
