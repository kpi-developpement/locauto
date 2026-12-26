import { useMemo, useState, type FormEvent } from 'react';
import { Pencil, Plus, Search, Trash2, Wrench, X } from 'lucide-react';
import { CAR_BAR_COLORS, type Car, type Rental } from '../types/rental';
import type { CarPayload } from '../hooks/useWorkspace';
import {
  computeVidangeStatus,
  formatCurrencyDH,
  formatKm,
  isCarRentedOnDate,
} from '../utils/rentalLogic';

interface CarsViewProps {
  cars: Car[];
  rentals: Rental[];
  todayIso: string;
  onAddCar: (payload: CarPayload) => Promise<Car>;
  onEditCar: (carId: number, payload: Partial<CarPayload>) => Promise<void>;
  onDeleteCar: (carId: number) => Promise<void>;
  onOpenVidangeForCar: (carId: number) => void;
  autoOpenModal?: boolean;
  onAutoOpenHandled?: () => void;
}

type CarFilter = 'all' | 'available' | 'rented' | 'vidange';

const FUEL_OPTIONS = ['Diesel', 'Essence', 'Hybride', 'Électrique'];

export function CarsView({
  cars,
  rentals,
  todayIso,
  onAddCar,
  onEditCar,
  onDeleteCar,
  onOpenVidangeForCar,
  autoOpenModal,
  onAutoOpenHandled,
}: CarsViewProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<CarFilter>('all');
  const [modalOpen, setModalOpen] = useState(Boolean(autoOpenModal));
  const [editingCar, setEditingCar] = useState<Car | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [kmEditCarId, setKmEditCarId] = useState<number | null>(null);
  const [kmDraft, setKmDraft] = useState('');

  // Form state
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [plate, setPlate] = useState('');
  const [year, setYear] = useState('2025');
  const [fuel, setFuel] = useState('Diesel');
  const [dailyRate, setDailyRate] = useState('350');
  const [color, setColor] = useState(CAR_BAR_COLORS[0].hex);
  const [currentKm, setCurrentKm] = useState('0');
  const [lastVidangeKm, setLastVidangeKm] = useState('0');
  const [vidangeIntervalKm, setVidangeIntervalKm] = useState('10000');
  const [status, setStatus] = useState<'available' | 'maintenance'>('available');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (autoOpenModal && !modalOpen) {
    setModalOpen(true);
    onAutoOpenHandled?.();
  }

  const openAddModal = () => {
    setEditingCar(null);
    setBrand('');
    setModel('');
    setPlate('');
    setYear('2025');
    setFuel('Diesel');
    setDailyRate('350');
    setColor(CAR_BAR_COLORS[cars.length % CAR_BAR_COLORS.length].hex);
    setCurrentKm('0');
    setLastVidangeKm('0');
    setVidangeIntervalKm('10000');
    setStatus('available');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (car: Car) => {
    setEditingCar(car);
    setBrand(car.brand);
    setModel(car.model);
    setPlate(car.plate);
    setYear(String(car.year));
    setFuel(car.fuel);
    setDailyRate(String(car.dailyRate));
    setColor(car.color);
    setCurrentKm(String(car.currentKm));
    setLastVidangeKm(String(car.lastVidangeKm));
    setVidangeIntervalKm(String(car.vidangeIntervalKm));
    setStatus(car.status === 'maintenance' ? 'maintenance' : 'available');
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!brand.trim() || !model.trim() || !plate.trim()) {
      setFormError('Veuillez renseigner la marque, le modèle et le matricule.');
      return;
    }
    const rateNum = Number(dailyRate);
    if (!Number.isFinite(rateNum) || rateNum <= 0) {
      setFormError('Le tarif journalier doit être supérieur à 0.');
      return;
    }

    const payload: CarPayload = {
      brand: brand.trim(),
      model: model.trim(),
      plate: plate.trim().toUpperCase(),
      year: Math.max(1990, Math.round(Number(year) || 2025)),
      fuel,
      dailyRate: Math.round(rateNum),
      color,
      currentKm: Math.max(0, Math.round(Number(currentKm) || 0)),
      lastVidangeKm: Math.max(0, Math.round(Number(lastVidangeKm) || 0)),
      vidangeIntervalKm: Math.max(1000, Math.round(Number(vidangeIntervalKm) || 10000)),
      status,
    };

    setSubmitting(true);
    try {
      if (editingCar) {
        await onEditCar(editingCar.id, payload);
      } else {
        await onAddCar(payload);
      }
      setModalOpen(false);
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveKm = async (carId: number) => {
    const val = Math.max(0, Math.round(Number(kmDraft) || 0));
    await onEditCar(carId, { currentKm: val });
    setKmEditCarId(null);
  };

  const filteredCars = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cars.filter((car) => {
      if (q) {
        const hay = `${car.brand} ${car.model} ${car.plate} ${car.fuel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      const rentedNow = isCarRentedOnDate(rentals, car.id, todayIso);
      const vidange = computeVidangeStatus(car.currentKm, car.lastVidangeKm, car.vidangeIntervalKm);

      if (filter === 'available') return !rentedNow && car.status !== 'maintenance';
      if (filter === 'rented') return rentedNow;
      if (filter === 'vidange') return vidange.level === 'urgent' || vidange.level === 'soon';
      return true;
    });
  }, [cars, rentals, todayIso, search, filter]);

  return (
    <section aria-label="Gestion de la flotte" className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Voitures</h1>
          <p className="text-sm text-[#8B92A5] mt-1">
            Gérez votre parc automobile, vos tarifs journaliers et les seuils de vidange pour les listes déroulantes.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#2A7FA5] text-white text-sm font-semibold hover:bg-[#236D8E] transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Ajouter une voiture</span>
        </button>
      </div>

      {/* Search & Segmented Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <label htmlFor="cars-search" className="sr-only">
            Rechercher une voiture
          </label>
          <input
            id="cars-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher marque, modèle ou matricule..."
            className="w-full h-10 pl-10 pr-3 rounded-xl bg-[#0E1117] border border-[#222735] text-sm text-white placeholder:text-[#5E6678] focus:outline-none focus:border-[#2A7FA5]"
          />
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0E1117] border border-[#1E2330] overflow-x-auto">
          {(
            [
              { id: 'all', label: `Toutes (${cars.length})` },
              { id: 'available', label: 'Disponibles' },
              { id: 'rented', label: 'En location' },
              { id: 'vidange', label: 'Vidange à prévoir' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                filter === tab.id
                  ? 'bg-[#1D2230] text-white'
                  : 'text-[#8B92A5] hover:text-[#E5E7EB]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Fleet Directory */}
      {filteredCars.length === 0 ? (
        <div className="rounded-2xl bg-[#0C0E13] border border-[#1C202A] p-12 text-center">
          <p className="text-sm font-medium text-[#D1D5DB]">Aucun véhicule trouvé.</p>
          <p className="text-xs text-[#7D8597] mt-1">
            Ajoutez une voiture ou modifiez vos filtres de recherche.
          </p>
        </div>
      ) : (
        <div
          data-testid="cars-list"
          className="rounded-2xl bg-[#0C0E13] border border-[#1C202A] overflow-hidden"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#1A1E28] text-xs font-medium text-[#7D8597]">
                  <th className="py-3.5 px-5">Véhicule</th>
                  <th className="py-3.5 px-4">Matricule</th>
                  <th className="py-3.5 px-4 text-right">Tarif / jour</th>
                  <th className="py-3.5 px-4">Kilométrage</th>
                  <th className="py-3.5 px-4">Prochaine vidange</th>
                  <th className="py-3.5 px-4">Statut</th>
                  <th className="py-3.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#161A24] text-sm">
                {filteredCars.map((car) => {
                  const rentedNow = isCarRentedOnDate(rentals, car.id, todayIso);
                  const vidange = computeVidangeStatus(
                    car.currentKm,
                    car.lastVidangeKm,
                    car.vidangeIntervalKm,
                  );

                  return (
                    <tr key={car.id} className="hover:bg-[#11141D] transition-colors">
                      <td className="py-4 px-5">
                        <div className="flex items-center gap-3">
                          <span
                            className="w-2.5 h-8 rounded-full shrink-0"
                            style={{ backgroundColor: car.color }}
                          />
                          <div>
                            <p className="font-semibold text-white">
                              {car.brand} {car.model}
                            </p>
                            <p className="text-xs text-[#8B92A5]">
                              {car.year}
                              <span aria-hidden="true"> · </span>
                              {car.fuel}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-4 px-4 font-mono tabular-nums text-xs text-[#D1D5DB] whitespace-nowrap">
                        {car.plate}
                      </td>

                      <td className="py-4 px-4 text-right font-mono tabular-nums font-semibold text-white whitespace-nowrap">
                        {formatCurrencyDH(car.dailyRate)}
                      </td>

                      <td className="py-4 px-4 whitespace-nowrap">
                        {kmEditCarId === car.id ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min={0}
                              value={kmDraft}
                              onChange={(e) => setKmDraft(e.target.value)}
                              aria-label={`Nouveau kilométrage pour ${car.brand} ${car.model}`}
                              className="w-24 h-8 px-2 rounded-lg bg-[#161A24] border border-[#2A7FA5] text-xs font-mono tabular-nums text-white"
                            />
                            <button
                              type="button"
                              onClick={() => void handleSaveKm(car.id)}
                              className="px-2 py-1 text-xs font-medium rounded-lg bg-[#2A7FA5] text-white"
                            >
                              OK
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setKmEditCarId(car.id);
                              setKmDraft(String(car.currentKm));
                            }}
                            title="Cliquer pour mettre à jour le kilométrage"
                            className="font-mono tabular-nums text-xs text-[#E5E7EB] hover:text-[#56B0D6] transition-colors"
                          >
                            {formatKm(car.currentKm)}
                          </button>
                        )}
                      </td>

                      <td className="py-4 px-4 min-w-[180px]">
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span
                            className={`font-medium ${
                              vidange.level === 'urgent'
                                ? 'text-[#F87171]'
                                : vidange.level === 'soon'
                                  ? 'text-[#FBBF24]'
                                  : 'text-[#34D399]'
                            }`}
                          >
                            {vidange.label}
                          </span>
                          <span className="font-mono tabular-nums text-[#8B92A5]">
                            {vidange.remainingKm <= 0
                              ? `${formatKm(Math.abs(vidange.remainingKm))} dépassés`
                              : `${formatKm(vidange.remainingKm)} rest.`}
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-[#1C212E] overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              vidange.level === 'urgent'
                                ? 'bg-[#DC2626]'
                                : vidange.level === 'soon'
                                  ? 'bg-[#D97706]'
                                  : 'bg-[#16A34A]'
                            }`}
                            style={{ width: `${vidange.progressPct}%` }}
                          />
                        </div>
                      </td>

                      <td className="py-4 px-4 whitespace-nowrap text-xs">
                        {car.status === 'maintenance' ? (
                          <span className="font-medium text-[#FBBF24]">En atelier</span>
                        ) : rentedNow ? (
                          <span className="font-medium text-[#56B0D6]">En location</span>
                        ) : (
                          <span className="font-medium text-[#34D399]">Disponible</span>
                        )}
                      </td>

                      <td className="py-4 px-5 text-right whitespace-nowrap">
                        {confirmDeleteId === car.id ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 text-xs rounded-lg text-[#9CA3AF] hover:bg-white/10"
                            >
                              Annuler
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                void onDeleteCar(car.id);
                                setConfirmDeleteId(null);
                              }}
                              className="px-2.5 py-1 text-xs font-medium rounded-lg bg-[#DC2626] text-white hover:bg-[#B91C1C]"
                            >
                              Supprimer
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onOpenVidangeForCar(car.id)}
                              aria-label={`Enregistrer une vidange pour ${car.brand} ${car.model}`}
                              title="Enregistrer vidange"
                              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#9CA3AF] hover:text-[#FBBF24] hover:bg-white/5 transition-colors"
                            >
                              <Wrench className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(car)}
                              aria-label={`Modifier ${car.brand} ${car.model}`}
                              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#9CA3AF] hover:text-white hover:bg-white/5 transition-colors"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(car.id)}
                              aria-label={`Supprimer ${car.brand} ${car.model}`}
                              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#9CA3AF] hover:text-[#F87171] hover:bg-white/5 transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Car Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-xs p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="car-modal-title"
            className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto bg-[#0F1218] border border-[#242936] rounded-t-3xl sm:rounded-2xl p-6"
          >
            <div className="flex items-center justify-between pb-4 mb-5 border-b border-[#1E222E]">
              <h2 id="car-modal-title" className="text-lg font-semibold text-white">
                {editingCar ? 'Modifier la voiture' : 'Ajouter une voiture'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Fermer"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#9CA3AF] hover:text-white hover:bg-[#1A1F2B]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="car-brand" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                    Marque
                  </label>
                  <input
                    id="car-brand"
                    type="text"
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    placeholder="ex. Hyundai"
                    required
                    className="w-full h-11 rounded-xl bg-[#161A24] border border-[#282E3D] px-3 text-sm text-white focus:outline-none focus:border-[#2A7FA5]"
                  />
                </div>
                <div>
                  <label htmlFor="car-model" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                    Modèle
                  </label>
                  <input
                    id="car-model"
                    type="text"
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    placeholder="ex. Tucson"
                    required
                    className="w-full h-11 rounded-xl bg-[#161A24] border border-[#282E3D] px-3 text-sm text-white focus:outline-none focus:border-[#2A7FA5]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label htmlFor="car-plate" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                    Matricule
                  </label>
                  <input
                    id="car-plate"
                    type="text"
                    value={plate}
                    onChange={(e) => setPlate(e.target.value)}
                    placeholder="48219-A-6"
                    required
                    className="w-full h-11 rounded-xl bg-[#161A24] border border-[#282E3D] px-3 text-sm font-mono text-white focus:outline-none focus:border-[#2A7FA5]"
                  />
                </div>
                <div>
                  <label htmlFor="car-year" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                    Année
                  </label>
                  <input
                    id="car-year"
                    type="number"
                    min={1995}
                    max={2030}
                    value={year}
                    onChange={(e) => setYear(e.target.value)}
                    className="w-full h-11 rounded-xl bg-[#161A24] border border-[#282E3D] px-3 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-[#2A7FA5]"
                  />
                </div>
                <div>
                  <label htmlFor="car-fuel" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                    Carburant
                  </label>
                  <select
                    id="car-fuel"
                    value={fuel}
                    onChange={(e) => setFuel(e.target.value)}
                    className="w-full h-11 rounded-xl bg-[#161A24] border border-[#282E3D] px-3 text-sm text-white focus:outline-none focus:border-[#2A7FA5]"
                  >
                    {FUEL_OPTIONS.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="car-rate" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                    Tarif / jour (DH)
                  </label>
                  <input
                    id="car-rate"
                    type="number"
                    min={1}
                    value={dailyRate}
                    onChange={(e) => setDailyRate(e.target.value)}
                    required
                    className="w-full h-11 rounded-xl bg-[#161A24] border border-[#282E3D] px-3 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-[#2A7FA5]"
                  />
                </div>
                <div>
                  <label htmlFor="car-status" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                    Disponibilité
                  </label>
                  <select
                    id="car-status"
                    value={status}
                    onChange={(e) =>
                      setStatus(e.target.value === 'maintenance' ? 'maintenance' : 'available')
                    }
                    className="w-full h-11 rounded-xl bg-[#161A24] border border-[#282E3D] px-3 text-sm text-white focus:outline-none focus:border-[#2A7FA5]"
                  >
                    <option value="available">Active / Disponible</option>
                    <option value="maintenance">En atelier / Maintenance</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label htmlFor="car-km" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                    Km actuel
                  </label>
                  <input
                    id="car-km"
                    type="number"
                    min={0}
                    value={currentKm}
                    onChange={(e) => setCurrentKm(e.target.value)}
                    className="w-full h-11 rounded-xl bg-[#161A24] border border-[#282E3D] px-3 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-[#2A7FA5]"
                  />
                </div>
                <div>
                  <label htmlFor="car-last-vidange" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                    Dernière vidange
                  </label>
                  <input
                    id="car-last-vidange"
                    type="number"
                    min={0}
                    value={lastVidangeKm}
                    onChange={(e) => setLastVidangeKm(e.target.value)}
                    className="w-full h-11 rounded-xl bg-[#161A24] border border-[#282E3D] px-3 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-[#2A7FA5]"
                  />
                </div>
                <div>
                  <label htmlFor="car-interval" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                    Intervalle (km)
                  </label>
                  <input
                    id="car-interval"
                    type="number"
                    min={1000}
                    step={500}
                    value={vidangeIntervalKm}
                    onChange={(e) => setVidangeIntervalKm(e.target.value)}
                    className="w-full h-11 rounded-xl bg-[#161A24] border border-[#282E3D] px-3 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-[#2A7FA5]"
                  />
                </div>
              </div>

              {/* Calendar Bar Color Picker */}
              <div>
                <span className="block text-xs font-medium text-[#9CA3AF] mb-2">
                  Couleur dans le calendrier
                </span>
                <div className="flex items-center gap-2.5">
                  {CAR_BAR_COLORS.map((swatch) => (
                    <button
                      key={swatch.hex}
                      type="button"
                      onClick={() => setColor(swatch.hex)}
                      aria-label={`Couleur ${swatch.label}`}
                      aria-pressed={color === swatch.hex}
                      className={`w-8 h-8 rounded-full transition-transform ${
                        color === swatch.hex
                          ? 'ring-2 ring-white ring-offset-2 ring-offset-[#0F1218] scale-105'
                          : 'opacity-75 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: swatch.hex }}
                    />
                  ))}
                </div>
              </div>

              {formError && (
                <p role="alert" className="text-xs font-medium text-[#FCA5A5]">
                  {formError}
                </p>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2.5 text-sm font-medium rounded-xl text-[#D1D5DB] hover:bg-[#1B202C]"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 text-sm font-semibold rounded-xl bg-[#2A7FA5] text-white hover:bg-[#236D8E] disabled:opacity-50"
                >
                  {submitting
                    ? 'Enregistrement...'
                    : editingCar
                      ? 'Enregistrer'
                      : 'Ajouter la voiture'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
