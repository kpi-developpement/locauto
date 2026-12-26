import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, authFetch, logOut, signInWithGoogle } from '../lib/firebase';
import { createInitialSeedData } from '../data/seedData';
import { calculateRentalEstimate } from '../utils/rentalLogic';
import type { Car, Client, Rental, VidangeRecord, WorkspaceData } from '../types/rental';

const LOCAL_STORAGE_KEY = 'locauto_workspace_v1';

function loadLocalWorkspace(): WorkspaceData {
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return createInitialSeedData();
    const parsed = JSON.parse(raw) as Partial<WorkspaceData>;
    if (
      Array.isArray(parsed.cars) &&
      Array.isArray(parsed.clients) &&
      Array.isArray(parsed.rentals) &&
      Array.isArray(parsed.vidanges)
    ) {
      return {
        cars: parsed.cars,
        clients: parsed.clients,
        rentals: parsed.rentals,
        vidanges: parsed.vidanges,
      };
    }
  } catch {
    // Fall back to deterministic seed data
  }
  return createInitialSeedData();
}

function saveLocalWorkspace(data: WorkspaceData): void {
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

function nextId(items: { id: number }[]): number {
  return items.reduce((max, item) => Math.max(max, item.id), 0) + 1;
}

export interface CarPayload {
  brand: string;
  model: string;
  plate: string;
  year: number;
  fuel: string;
  dailyRate: number;
  color: string;
  currentKm: number;
  lastVidangeKm: number;
  vidangeIntervalKm: number;
  status: string;
}

export interface ClientPayload {
  fullName: string;
  phone: string;
  cin: string;
  licenseNumber: string;
  notes: string;
}

export interface RentalPayload {
  carId: number;
  clientId: number;
  startDate: string;
  endDate: string;
  dailyRate: number;
  discount: number;
  deposit: number;
  status: string;
  notes: string;
}

export interface VidangePayload {
  carId: number;
  performedDate: string;
  mileageKm: number;
  cost: number;
  oilType: string;
  notes: string;
}

export function useWorkspace() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [dataLoading, setDataLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<WorkspaceData>(() => loadLocalWorkspace());

  const isCloudSynced = Boolean(user);

  const fetchCloudWorkspace = useCallback(async () => {
    setDataLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/workspace');
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Impossible de charger vos données.');
      }
      setData({
        cars: json.cars ?? [],
        clients: json.clients ?? [],
        rentals: json.rentals ?? [],
        vidanges: json.vidanges ?? [],
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erreur lors du chargement.');
    } finally {
      setDataLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthLoading(false);
      if (firebaseUser) {
        void fetchCloudWorkspace();
      } else {
        setData(loadLocalWorkspace());
        setError(null);
      }
    });
    return () => unsubscribe();
  }, [fetchCloudWorkspace]);

  const handleSignIn = useCallback(async () => {
    setError(null);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/popup-closed-by-user') return;
      setError('La connexion Google a échoué. Veuillez réessayer.');
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    setError(null);
    try {
      await logOut();
    } catch {
      setError('Impossible de se déconnecter.');
    }
  }, []);

  const updateLocal = useCallback((updater: (prev: WorkspaceData) => WorkspaceData) => {
    setData((prev) => {
      const next = updater(prev);
      saveLocalWorkspace(next);
      return next;
    });
  }, []);

  // --- Cars ---
  const addCar = useCallback(
    async (payload: CarPayload): Promise<Car> => {
      setError(null);
      if (isCloudSynced) {
        const res = await authFetch('/api/cars', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Erreur lors de la création.');
        const created = json.car as Car;
        setData((prev) => ({ ...prev, cars: [...prev.cars, created] }));
        return created;
      }

      let createdCar!: Car;
      updateLocal((prev) => {
        createdCar = { id: nextId(prev.cars), ...payload };
        return { ...prev, cars: [...prev.cars, createdCar] };
      });
      return createdCar;
    },
    [isCloudSynced, updateLocal],
  );

  const editCar = useCallback(
    async (carId: number, payload: Partial<CarPayload>): Promise<void> => {
      setError(null);
      if (isCloudSynced) {
        const res = await authFetch(`/api/cars/${carId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Erreur lors de la mise à jour.');
        const updated = json.car as Car;
        setData((prev) => ({
          ...prev,
          cars: prev.cars.map((c) => (c.id === carId ? updated : c)),
        }));
        return;
      }

      updateLocal((prev) => ({
        ...prev,
        cars: prev.cars.map((c) => (c.id === carId ? { ...c, ...payload } : c)),
      }));
    },
    [isCloudSynced, updateLocal],
  );

  const removeCar = useCallback(
    async (carId: number): Promise<void> => {
      setError(null);
      if (isCloudSynced) {
        const res = await authFetch(`/api/cars/${carId}`, { method: 'DELETE' });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Erreur lors de la suppression.');
        setData((prev) => ({
          ...prev,
          cars: prev.cars.filter((c) => c.id !== carId),
          rentals: prev.rentals.filter((r) => r.carId !== carId),
          vidanges: prev.vidanges.filter((v) => v.carId !== carId),
        }));
        return;
      }

      updateLocal((prev) => ({
        ...prev,
        cars: prev.cars.filter((c) => c.id !== carId),
        rentals: prev.rentals.filter((r) => r.carId !== carId),
        vidanges: prev.vidanges.filter((v) => v.carId !== carId),
      }));
    },
    [isCloudSynced, updateLocal],
  );

  // --- Clients ---
  const addClient = useCallback(
    async (payload: ClientPayload): Promise<Client> => {
      setError(null);
      if (isCloudSynced) {
        const res = await authFetch('/api/clients', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Erreur lors de la création.');
        const created = json.client as Client;
        setData((prev) => ({
          ...prev,
          clients: [...prev.clients, created].sort((a, b) => a.fullName.localeCompare(b.fullName)),
        }));
        return created;
      }

      let createdClient!: Client;
      updateLocal((prev) => {
        createdClient = { id: nextId(prev.clients), ...payload };
        return {
          ...prev,
          clients: [...prev.clients, createdClient].sort((a, b) =>
            a.fullName.localeCompare(b.fullName),
          ),
        };
      });
      return createdClient;
    },
    [isCloudSynced, updateLocal],
  );

  const editClient = useCallback(
    async (clientId: number, payload: ClientPayload): Promise<void> => {
      setError(null);
      if (isCloudSynced) {
        const res = await authFetch(`/api/clients/${clientId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Erreur lors de la mise à jour.');
        const updated = json.client as Client;
        setData((prev) => ({
          ...prev,
          clients: prev.clients.map((cl) => (cl.id === clientId ? updated : cl)),
        }));
        return;
      }

      updateLocal((prev) => ({
        ...prev,
        clients: prev.clients.map((cl) => (cl.id === clientId ? { ...cl, ...payload } : cl)),
      }));
    },
    [isCloudSynced, updateLocal],
  );

  const removeClient = useCallback(
    async (clientId: number): Promise<void> => {
      setError(null);
      if (isCloudSynced) {
        const res = await authFetch(`/api/clients/${clientId}`, { method: 'DELETE' });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Erreur lors de la suppression.');
        setData((prev) => ({
          ...prev,
          clients: prev.clients.filter((cl) => cl.id !== clientId),
          rentals: prev.rentals.filter((r) => r.clientId !== clientId),
        }));
        return;
      }

      updateLocal((prev) => ({
        ...prev,
        clients: prev.clients.filter((cl) => cl.id !== clientId),
        rentals: prev.rentals.filter((r) => r.clientId !== clientId),
      }));
    },
    [isCloudSynced, updateLocal],
  );

  // --- Rentals ---
  const addRental = useCallback(
    async (payload: RentalPayload): Promise<Rental> => {
      setError(null);
      const est = calculateRentalEstimate(
        payload.dailyRate,
        payload.startDate,
        payload.endDate,
        payload.discount,
      );

      if (isCloudSynced) {
        const res = await authFetch('/api/rentals', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Erreur lors de la création.');
        const created = json.rental as Rental;
        setData((prev) => ({ ...prev, rentals: [created, ...prev.rentals] }));
        return created;
      }

      let createdRental!: Rental;
      updateLocal((prev) => {
        createdRental = {
          id: nextId(prev.rentals),
          ...payload,
          discount: est.discount,
          totalPrice: est.totalPrice,
        };
        return { ...prev, rentals: [createdRental, ...prev.rentals] };
      });
      return createdRental;
    },
    [isCloudSynced, updateLocal],
  );

  const editRental = useCallback(
    async (rentalId: number, payload: RentalPayload): Promise<void> => {
      setError(null);
      const est = calculateRentalEstimate(
        payload.dailyRate,
        payload.startDate,
        payload.endDate,
        payload.discount,
      );

      if (isCloudSynced) {
        const res = await authFetch(`/api/rentals/${rentalId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Erreur lors de la mise à jour.');
        const updated = json.rental as Rental;
        setData((prev) => ({
          ...prev,
          rentals: prev.rentals.map((r) => (r.id === rentalId ? updated : r)),
        }));
        return;
      }

      updateLocal((prev) => ({
        ...prev,
        rentals: prev.rentals.map((r) =>
          r.id === rentalId
            ? { ...r, ...payload, discount: est.discount, totalPrice: est.totalPrice }
            : r,
        ),
      }));
    },
    [isCloudSynced, updateLocal],
  );

  const removeRental = useCallback(
    async (rentalId: number): Promise<void> => {
      setError(null);
      if (isCloudSynced) {
        const res = await authFetch(`/api/rentals/${rentalId}`, { method: 'DELETE' });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Erreur lors de la suppression.');
        setData((prev) => ({
          ...prev,
          rentals: prev.rentals.filter((r) => r.id !== rentalId),
        }));
        return;
      }

      updateLocal((prev) => ({
        ...prev,
        rentals: prev.rentals.filter((r) => r.id !== rentalId),
      }));
    },
    [isCloudSynced, updateLocal],
  );

  // --- Vidanges ---
  const addVidange = useCallback(
    async (payload: VidangePayload): Promise<void> => {
      setError(null);
      if (isCloudSynced) {
        const res = await authFetch('/api/vidanges', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Erreur lors de l’enregistrement.');
        const createdVidange = json.vidange as VidangeRecord;
        const updatedCar = json.car as Car;
        setData((prev) => ({
          ...prev,
          vidanges: [createdVidange, ...prev.vidanges],
          cars: prev.cars.map((c) => (c.id === updatedCar.id ? updatedCar : c)),
        }));
        return;
      }

      updateLocal((prev) => {
        const targetCar = prev.cars.find((c) => c.id === payload.carId);
        const interval = targetCar?.vidangeIntervalKm || 10000;
        const nextVidangeKm = payload.mileageKm + interval;
        const createdVidange: VidangeRecord = {
          id: nextId(prev.vidanges),
          ...payload,
          nextVidangeKm,
        };
        return {
          ...prev,
          vidanges: [createdVidange, ...prev.vidanges],
          cars: prev.cars.map((c) =>
            c.id === payload.carId
              ? {
                  ...c,
                  lastVidangeKm: payload.mileageKm,
                  currentKm: Math.max(c.currentKm, payload.mileageKm),
                }
              : c,
          ),
        };
      });
    },
    [isCloudSynced, updateLocal],
  );

  const removeVidange = useCallback(
    async (vidangeId: number): Promise<void> => {
      setError(null);
      if (isCloudSynced) {
        const res = await authFetch(`/api/vidanges/${vidangeId}`, { method: 'DELETE' });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Erreur lors de la suppression.');
        setData((prev) => ({
          ...prev,
          vidanges: prev.vidanges.filter((v) => v.id !== vidangeId),
        }));
        return;
      }

      updateLocal((prev) => ({
        ...prev,
        vidanges: prev.vidanges.filter((v) => v.id !== vidangeId),
      }));
    },
    [isCloudSynced, updateLocal],
  );

  return {
    user,
    authLoading,
    dataLoading,
    isCloudSynced,
    error,
    clearError: () => setError(null),
    data,
    signIn: handleSignIn,
    signOut: handleSignOut,
    addCar,
    editCar,
    removeCar,
    addClient,
    editClient,
    removeClient,
    addRental,
    editRental,
    removeRental,
    addVidange,
    removeVidange,
  };
}
