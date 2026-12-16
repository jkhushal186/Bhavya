import { useCallback, useEffect, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';

export function useAutocompleteSuggestions(
  inputString: string,
  includedPrimaryTypes?: string[]
) {
  const placesLib = useMapsLibrary('places');
  const sessionTokenRef =
    useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);

  const [suggestions, setSuggestions] = useState<
    google.maps.places.AutocompleteSuggestion[]
  >([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const trimmed = inputString.trim();
  const typesKey = includedPrimaryTypes?.join(',') ?? '';

  useEffect(() => {
    if (!placesLib) return;
    if (trimmed === '') {
      lastFetchedKeyRef.current = null;
      setSuggestions([]);
      setError(null);
      setIsLoading(false);
      return;
    }

    const requestKey = `${trimmed}::${typesKey}::${retryCount}`;
    if (lastFetchedKeyRef.current === requestKey) return;

    let cancelled = false;
    let completed = false;

    const timerId = window.setTimeout(() => {
      if (cancelled) return;
      lastFetchedKeyRef.current = requestKey;

      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }

      const request: google.maps.places.AutocompleteRequest = {
        input: trimmed,
        includedRegionCodes: ['in'],
        ...(typesKey ? { includedPrimaryTypes: typesKey.split(',') } : {}),
        sessionToken: sessionTokenRef.current,
      };

      setIsLoading(true);
      setError(null);

      AutocompleteSuggestion.fetchAutocompleteSuggestions(request)
        .then((res) => {
          if (cancelled) return;
          completed = true;
          setSuggestions(res.suggestions);
          setIsLoading(false);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          completed = true;
          setSuggestions([]);
          setIsLoading(false);
          const msg = err instanceof Error ? err.message : String(err);
          if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429') || msg.includes('OVER_QUERY_LIMIT')) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
          setError('Unable to load place suggestions.');
          console.error('Autocomplete request failed:', err);
        });
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
      if (!completed && lastFetchedKeyRef.current === requestKey) {
        lastFetchedKeyRef.current = null;
        setIsLoading(false);
      }
    };
  }, [placesLib, trimmed, typesKey, retryCount]);

  const retry = useCallback(() => {
    lastFetchedKeyRef.current = null;
    setError(null);
    setRetryCount((c) => c + 1);
  }, []);

  const resetSession = useCallback(() => {
    sessionTokenRef.current = null;
    lastFetchedKeyRef.current = null;
    setError(null);
    setSuggestions([]);
    setIsLoading(false);
  }, []);

  return { suggestions, isLoading, error, retry, resetSession };
}

export interface ComputedRouteResult {
  distanceMeters: number;
  durationMillis: number;
  route: google.maps.routes.Route;
}

export function useRouteCalculator() {
  const routesLib = useMapsLibrary('routes');
  const [result, setResult] = useState<ComputedRouteResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const requestIdRef = useRef(0);
  const lastArgsRef = useRef<
    [
      google.maps.LatLngLiteral,
      google.maps.LatLngLiteral,
      google.maps.TravelModeString
    ] | null
  >(null);

  const computeRoute = useCallback(
    async (
      origin: google.maps.LatLngLiteral,
      destination: google.maps.LatLngLiteral,
      travelMode: google.maps.TravelModeString = 'WALKING'
    ) => {
      lastArgsRef.current = [
        { lat: origin.lat, lng: origin.lng },
        { lat: destination.lat, lng: destination.lng },
        travelMode,
      ];
      if (!routesLib) return;

      const requestKey = `${origin.lat},${origin.lng}->${destination.lat},${destination.lng}:${travelMode}`;
      if (lastFetchedKeyRef.current === requestKey) return;
      lastFetchedKeyRef.current = requestKey;
      const requestId = ++requestIdRef.current;

      setIsLoading(true);
      setError(null);

      try {
        const response = await routesLib.Route.computeRoutes({
          origin: { lat: origin.lat, lng: origin.lng },
          destination: { lat: destination.lat, lng: destination.lng },
          travelMode,
          fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
        });
        if (requestId !== requestIdRef.current) return;

        if (response.routes && response.routes.length > 0) {
          const primary = response.routes[0];
          setResult({
            distanceMeters: primary.distanceMeters ?? 0,
            durationMillis: primary.durationMillis ?? 0,
            route: primary,
          });
        } else {
          setResult(null);
          setError('No route found between these coordinates.');
        }
      } catch (err: unknown) {
        if (requestId !== requestIdRef.current) return;
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429') || msg.includes('OVER_QUERY_LIMIT')) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setResult(null);
        setError('Unable to compute route right now.');
      } finally {
        if (requestId === requestIdRef.current) {
          setIsLoading(false);
        }
      }
    },
    [routesLib]
  );

  const retry = useCallback(() => {
    const args = lastArgsRef.current;
    if (!args) return;
    lastFetchedKeyRef.current = null;
    void computeRoute(...args);
  }, [computeRoute]);

  return {
    computeRoute,
    retry,
    result,
    isLoading,
    isReady: Boolean(routesLib),
    error,
  };
}
