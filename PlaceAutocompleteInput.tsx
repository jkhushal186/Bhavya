import React, { useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { MapPin, Search } from 'lucide-react';
import { useAutocompleteSuggestions } from '../hooks/useAutocompleteSuggestions';

export interface SelectedPlaceResult {
  placeId: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
}

interface Props {
  placeholder?: string;
  initialValue?: string;
  includedPrimaryTypes?: string[];
  onSelect: (place: SelectedPlaceResult) => void;
}

export const PlaceAutocompleteInput: React.FC<Props> = ({
  placeholder = 'Search city, temple, or address...',
  initialValue = '',
  includedPrimaryTypes,
  onSelect,
}) => {
  const placesLib = useMapsLibrary('places');
  const [queryText, setQueryText] = useState(initialValue);
  const [open, setOpen] = useState(false);

  const { suggestions, isLoading, error, retry, resetSession } =
    useAutocompleteSuggestions(queryText, includedPrimaryTypes);

  const handleChoose = async (
    suggestion: google.maps.places.AutocompleteSuggestion
  ) => {
    if (!placesLib || !suggestion.placePrediction) return;
    try {
      const place = suggestion.placePrediction.toPlace();
      await place.fetchFields({
        fields: ['id', 'displayName', 'formattedAddress', 'location'],
      });
      const loc = place.location;
      if (!loc) return;
      const label = place.displayName || suggestion.placePrediction.text.text;
      setQueryText(label);
      setOpen(false);
      resetSession();
      onSelect({
        placeId: place.id || suggestion.placePrediction.placeId || '',
        name: label,
        address: place.formattedAddress || label,
        lat: typeof loc.lat === 'function' ? loc.lat() : (loc.lat as unknown as number),
        lng: typeof loc.lng === 'function' ? loc.lng() : (loc.lng as unknown as number),
      });
    } catch (err) {
      console.error('Failed to fetch place fields:', err);
    }
  };

  return (
    <div className="relative">
      <div className="relative flex items-center">
        <Search className="w-4 h-4 text-stone-400 absolute left-3 pointer-events-none" />
        <input
          type="text"
          value={queryText}
          onChange={(e) => {
            setQueryText(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder={placeholder}
          className="w-full pl-9 pr-3 py-2.5 text-sm bg-white border border-amber-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400/30 focus:border-amber-500"
        />
      </div>

      {error && (
        <div className="mt-1.5 text-xs text-red-700 flex items-center justify-between">
          <span>{error}</span>
          <button
            type="button"
            onClick={retry}
            className="underline font-medium hover:text-red-900"
          >
            Retry
          </button>
        </div>
      )}

      {open && (isLoading || suggestions.length > 0) && (
        <div className="absolute z-30 mt-1 w-full bg-white border border-amber-200 rounded-xl shadow-lg max-h-60 overflow-y-auto">
          {isLoading && suggestions.length === 0 && (
            <div className="px-3.5 py-2.5 text-xs text-stone-500">
              Searching Google Places...
            </div>
          )}
          {suggestions.map((suggestion) => {
            const pred = suggestion.placePrediction;
            if (!pred) return null;
            return (
              <button
                key={pred.placeId || pred.text.text}
                type="button"
                onClick={() => void handleChoose(suggestion)}
                className="w-full text-left px-3.5 py-2.5 text-sm hover:bg-amber-50 flex items-start gap-2.5 border-b border-amber-100 last:border-b-0"
              >
                <MapPin className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <span className="text-stone-800 line-clamp-2">
                  {pred.text.text}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
