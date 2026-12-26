import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import type { Car, Client, Rental } from '../types/rental';
import type { RentalPayload } from '../hooks/useWorkspace';
import {
  addDaysToIso,
  calculateRentalEstimate,
  findCarConflicts,
  formatCurrencyDH,
  formatFrenchDateRange,
} from '../utils/rentalLogic';

interface RentalModalProps {
  isOpen: boolean;
  cars: Car[];
  clients: Client[];
  rentals: Rental[];
  initialDate: string;
  initialCarId?: number;
  editingRental: Rental | null;
  onClose: () => void;
  onSave: (payload: RentalPayload, editingId?: number) => Promise<void>;
  onNavigateToAddCar: () => void;
  onNavigateToAddClient: () => void;
}

const DURATION_PRESETS = [1, 3, 7, 15];

export function RentalModal({
  isOpen,
  cars,
  clients,
  rentals,
  initialDate,
  initialCarId,
  editingRental,
  onClose,
  onSave,
  onNavigateToAddCar,
  onNavigateToAddClient,
}: RentalModalProps) {
  const [carId, setCarId] = useState<string>('');
  const [clientId, setClientId] = useState<string>('');
  const [startDate, setStartDate] = useState(initialDate);
  const [endDate, setEndDate] = useState(addDaysToIso(initialDate, 2));
  const [dailyRate, setDailyRate] = useState<string>('350');
  const [discount, setDiscount] = useState<string>('0');
  const [deposit, setDeposit] = useState<string>('2000');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);
    if (editingRental) {
      setCarId(String(editingRental.carId));
      setClientId(String(editingRental.clientId));
      setStartDate(editingRental.startDate);
      setEndDate(editingRental.endDate);
      setDailyRate(String(editingRental.dailyRate));
      setDiscount(String(editingRental.discount));
      setDeposit(String(editingRental.deposit));
      setNotes(editingRental.notes);
    } else {
      const defaultStart = initialDate;
      const defaultEnd = addDaysToIso(initialDate, 2);
      const preferredCar =
        (initialCarId ? cars.find((c) => c.id === initialCarId) : undefined) ??
        cars.find(
          (c) =>
            c.status !== 'maintenance' &&
            findCarConflicts(rentals, c.id, defaultStart, defaultEnd).length === 0,
        ) ??
        cars[0];

      setCarId(preferredCar ? String(preferredCar.id) : '');
      setClientId(clients[0] ? String(clients[0].id) : '');
      setStartDate(defaultStart);
      setEndDate(defaultEnd);
      setDailyRate(preferredCar ? String(preferredCar.dailyRate) : '350');
      setDiscount('0');
      setDeposit('2000');
      setNotes('');
    }
  }, [isOpen, editingRental, initialDate, initialCarId, cars, clients, rentals]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const selectedCarNum = Number(carId);
  const clientMap = useMemo(() => new Map(clients.map((cl) => [cl.id, cl])), [clients]);

  const conflicts = useMemo(() => {
    if (!selectedCarNum || !startDate || !endDate || endDate < startDate) return [];
    return findCarConflicts(rentals, selectedCarNum, startDate, endDate, editingRental?.id);
  }, [rentals, selectedCarNum, startDate, endDate, editingRental?.id]);

  const estimate = useMemo(
    () =>
      calculateRentalEstimate(
        Number(dailyRate) || 0,
        startDate,
        endDate,
        Number(discount) || 0,
      ),
    [dailyRate, startDate, endDate, discount],
  );

  if (!isOpen) return null;

  const handleCarChange = (newCarId: string) => {
    setCarId(newCarId);
    const chosen = cars.find((c) => String(c.id) === newCarId);
    if (chosen && !editingRental) {
      setDailyRate(String(chosen.dailyRate));
    }
  };

  const applyDurationPreset = (days: number) => {
    if (!startDate) return;
    setEndDate(addDaysToIso(startDate, days - 1));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!carId) {
      setFormError('Veuillez sélectionner une voiture.');
      return;
    }
    if (!clientId) {
      setFormError('Veuillez sélectionner un client.');
      return;
    }
    if (!startDate || !endDate || endDate < startDate) {
      setFormError('La date de fin doit être égale ou postérieure à la date de début.');
      return;
    }
    const rateNum = Number(dailyRate);
    if (!Number.isFinite(rateNum) || rateNum <= 0) {
      setFormError('Veuillez saisir un tarif journalier valide.');
      return;
    }
    if (conflicts.length > 0) {
      setFormError('Ce véhicule est déjà réservé sur cette période.');
      return;
    }

    setSubmitting(true);
    try {
      await onSave(
        {
          carId: Number(carId),
          clientId: Number(clientId),
          startDate,
          endDate,
          dailyRate: Math.round(rateNum),
          discount: Math.max(0, Math.round(Number(discount) || 0)),
          deposit: Math.max(0, Math.round(Number(deposit) || 0)),
          status: editingRental?.status || 'confirmed',
          notes: notes.trim(),
        },
        editingRental?.id,
      );
      onClose();
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-xs p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="rental-modal-title"
        className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto bg-[#0F1218] border border-[#242936] rounded-t-3xl sm:rounded-2xl p-6"
      >
        <div className="flex items-center justify-between pb-4 mb-5 border-b border-[#1E222E]">
          <h2 id="rental-modal-title" className="text-lg font-semibold text-white">
            {editingRental ? 'Modifier la location' : 'Nouvelle location'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#9CA3AF] hover:text-white hover:bg-[#1A1F2B] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {cars.length === 0 || clients.length === 0 ? (
          <div className="space-y-4 py-4">
            <p className="text-sm text-[#D1D5DB]">
              Pour créer une location, vous devez disposer d’au moins une voiture et un client.
            </p>
            <div className="flex flex-wrap gap-3">
              {cars.length === 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigateToAddCar();
                  }}
                  className="px-4 py-2.5 text-sm font-medium rounded-xl bg-[#2A7FA5] text-white hover:bg-[#236D8E]"
                >
                  Ajouter une voiture
                </button>
              )}
              {clients.length === 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigateToAddClient();
                  }}
                  className="px-4 py-2.5 text-sm font-medium rounded-xl bg-[#2A7FA5] text-white hover:bg-[#236D8E]"
                >
                  Ajouter un client
                </button>
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Voiture Dropdown */}
            <div>
              <label htmlFor="rental-car" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                Voiture
              </label>
              <select
                id="rental-car"
                value={carId}
                onChange={(e) => handleCarChange(e.target.value)}
                required
                className="w-full h-11 rounded-xl bg-[#161A24] border border-[#282E3D] px-3 text-sm text-white focus:outline-none focus:border-[#2A7FA5]"
              >
                <option value="">Sélectionner une voiture</option>
                {cars.map((car) => {
                  const busy =
                    startDate &&
                    endDate &&
                    endDate >= startDate &&
                    findCarConflicts(rentals, car.id, startDate, endDate, editingRental?.id).length >
                      0;
                  return (
                    <option key={car.id} value={car.id}>
                      {car.brand} {car.model} — {car.plate} ({car.dailyRate} DH/j)
                      {busy ? ' [Déjà louée]' : ''}
                    </option>
                  );
                })}
              </select>
            </div>

            {/* Client Dropdown */}
            <div>
              <label htmlFor="rental-client" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                Client
              </label>
              <select
                id="rental-client"
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                required
                className="w-full h-11 rounded-xl bg-[#161A24] border border-[#282E3D] px-3 text-sm text-white focus:outline-none focus:border-[#2A7FA5]"
              >
                <option value="">Sélectionner un client</option>
                {clients.map((cl) => (
                  <option key={cl.id} value={cl.id}>
                    {cl.fullName} — {cl.phone}
                  </option>
                ))}
              </select>
            </div>

            {/* Date Range + Quick Duration Presets */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="rental-start" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                  Date de début
                </label>
                <input
                  id="rental-start"
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    const nextStart = e.target.value;
                    setStartDate(nextStart);
                    if (endDate < nextStart) setEndDate(nextStart);
                  }}
                  required
                  className="w-full h-11 rounded-xl bg-[#161A24] border border-[#282E3D] px-3 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-[#2A7FA5]"
                />
              </div>

              <div>
                <label htmlFor="rental-end" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                  Date de fin
                </label>
                <input
                  id="rental-end"
                  type="date"
                  value={endDate}
                  min={startDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  required
                  className="w-full h-11 rounded-xl bg-[#161A24] border border-[#282E3D] px-3 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-[#2A7FA5]"
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-[#8B92A5]">Durée rapide :</span>
              <div className="flex items-center gap-1.5">
                {DURATION_PRESETS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => applyDurationPreset(d)}
                    className={`px-2.5 py-1 text-xs font-mono tabular-nums rounded-lg border transition-colors ${
                      estimate.days === d
                        ? 'bg-[#2A7FA5] border-[#2A7FA5] text-white font-semibold'
                        : 'bg-[#161A24] border-[#282E3D] text-[#C4C9D4] hover:border-[#4B5563]'
                    }`}
                  >
                    {d}j
                  </button>
                ))}
              </div>
            </div>

            {/* Overlap Conflict Warning */}
            {conflicts.length > 0 && (
              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#2A151B] border border-[#7F1D1D] text-xs text-[#FCA5A5]">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#F87171]" />
                <div>
                  <p className="font-semibold text-[#FECACA]">Conflit de réservation détecté</p>
                  <p className="mt-0.5">
                    Déjà louée à{' '}
                    {clientMap.get(conflicts[0].clientId)?.fullName || 'un autre client'} (
                    {formatFrenchDateRange(conflicts[0].startDate, conflicts[0].endDate)}).
                  </p>
                </div>
              </div>
            )}

            {/* Pricing Inputs */}
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label htmlFor="rental-rate" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                  Tarif / jour (DH)
                </label>
                <input
                  id="rental-rate"
                  type="number"
                  min={1}
                  value={dailyRate}
                  onChange={(e) => setDailyRate(e.target.value)}
                  required
                  className="w-full h-11 rounded-xl bg-[#161A24] border border-[#282E3D] px-3 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-[#2A7FA5]"
                />
              </div>

              <div>
                <label htmlFor="rental-discount" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                  Remise (DH)
                </label>
                <input
                  id="rental-discount"
                  type="number"
                  min={0}
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  className="w-full h-11 rounded-xl bg-[#161A24] border border-[#282E3D] px-3 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-[#2A7FA5]"
                />
              </div>

              <div>
                <label htmlFor="rental-deposit" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                  Caution (DH)
                </label>
                <input
                  id="rental-deposit"
                  type="number"
                  min={0}
                  value={deposit}
                  onChange={(e) => setDeposit(e.target.value)}
                  className="w-full h-11 rounded-xl bg-[#161A24] border border-[#282E3D] px-3 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-[#2A7FA5]"
                />
              </div>
            </div>

            {/* Notes */}
            <div>
              <label htmlFor="rental-notes" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                Notes (optionnel)
              </label>
              <input
                id="rental-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Lieu de livraison, remarques..."
                className="w-full h-11 rounded-xl bg-[#161A24] border border-[#282E3D] px-3 text-sm text-white placeholder:text-[#5B6375] focus:outline-none focus:border-[#2A7FA5]"
              />
            </div>

            {/* Live Price Estimation Summary */}
            <div className="rounded-xl bg-[#131822] border border-[#232A3A] p-4 flex items-center justify-between gap-4">
              <div>
                <p className="text-xs text-[#8B92A5]">Estimation automatique</p>
                <p
                  data-testid="rental-estimate-duration"
                  className="text-sm font-medium text-[#E5E7EB] mt-0.5 font-mono tabular-nums"
                >
                  {estimate.days} jour{estimate.days > 1 ? 's' : ''} × {Number(dailyRate) || 0} DH
                  {estimate.discount > 0 ? ` − ${estimate.discount} DH` : ''}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-[#8B92A5]">Total estimé</p>
                <p
                  data-testid="rental-estimate-total"
                  className="text-xl font-bold font-mono tabular-nums text-white"
                >
                  {formatCurrencyDH(estimate.totalPrice)}
                </p>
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
                onClick={onClose}
                className="px-4 py-2.5 text-sm font-medium rounded-xl text-[#D1D5DB] hover:bg-[#1B202C] transition-colors"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={submitting || conflicts.length > 0}
                className="px-5 py-2.5 text-sm font-semibold rounded-xl bg-[#2A7FA5] text-white hover:bg-[#236D8E] disabled:opacity-50 transition-colors"
              >
                {submitting
                  ? 'Enregistrement...'
                  : editingRental
                    ? 'Mettre à jour'
                    : 'Confirmer la location'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
