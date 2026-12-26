import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Calculator, Trash2, Wrench, X } from 'lucide-react';
import type { Car, Rental, VidangeRecord } from '../types/rental';
import type { VidangePayload } from '../hooks/useWorkspace';
import {
  FRENCH_MONTHS_SHORT,
  addDaysToIso,
  calculateRentalEstimate,
  computeMonthlySummary,
  computeVidangeStatus,
  formatCurrencyDH,
  formatKm,
  formatShortFrenchDate,
} from '../utils/rentalLogic';

interface VidangeEstimationViewProps {
  cars: Car[];
  rentals: Rental[];
  vidanges: VidangeRecord[];
  todayIso: string;
  preselectedVidangeCarId: number | null;
  onPreselectedHandled: () => void;
  onAddVidange: (payload: VidangePayload) => Promise<void>;
  onDeleteVidange: (vidangeId: number) => Promise<void>;
  onBookFromEstimate: (carId: number, startDate: string) => void;
}

export function VidangeEstimationView({
  cars,
  rentals,
  vidanges,
  todayIso,
  preselectedVidangeCarId,
  onPreselectedHandled,
  onAddVidange,
  onDeleteVidange,
  onBookFromEstimate,
}: VidangeEstimationViewProps) {
  const [todayYear, todayMonth] = todayIso.split('-').map(Number);

  // Estimation Simulator state
  const [estCarId, setEstCarId] = useState<string>(cars[0] ? String(cars[0].id) : '');
  const [estStart, setEstStart] = useState(todayIso);
  const [estEnd, setEstEnd] = useState(addDaysToIso(todayIso, 6));
  const [estDiscount, setEstDiscount] = useState('0');
  const [estExtras, setEstExtras] = useState('0');

  // Vidange Modal state
  const [vidangeModalOpen, setVidangeModalOpen] = useState(false);
  const [vCarId, setVCarId] = useState<string>('');
  const [vDate, setVDate] = useState(todayIso);
  const [vKm, setVKm] = useState('');
  const [vCost, setVCost] = useState('750');
  const [vOilType, setVOilType] = useState('5W-30 Synthétique + Filtre');
  const [vNotes, setVNotes] = useState('');
  const [vError, setVError] = useState<string | null>(null);
  const [vSubmitting, setVSubmitting] = useState(false);

  const carMap = useMemo(() => new Map(cars.map((c) => [c.id, c])), [cars]);

  useEffect(() => {
    if (!estCarId && cars[0]) {
      setEstCarId(String(cars[0].id));
    }
  }, [cars, estCarId]);

  const openVidangeModal = (carId?: number) => {
    const target = (carId ? cars.find((c) => c.id === carId) : cars[0]) ?? null;
    setVCarId(target ? String(target.id) : '');
    setVDate(todayIso);
    setVKm(target ? String(target.currentKm) : '0');
    setVCost('750');
    setVOilType('5W-30 Synthétique + Filtre');
    setVNotes('');
    setVError(null);
    setVidangeModalOpen(true);
  };

  useEffect(() => {
    if (preselectedVidangeCarId) {
      openVidangeModal(preselectedVidangeCarId);
      onPreselectedHandled();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preselectedVidangeCarId]);

  const monthlySummary = useMemo(
    () => computeMonthlySummary(rentals, vidanges, cars, todayYear || 2026, (todayMonth || 12) - 1),
    [rentals, vidanges, cars, todayYear, todayMonth],
  );

  const selectedEstCar = cars.find((c) => String(c.id) === estCarId) ?? cars[0];
  const simEstimate = useMemo(() => {
    const base = calculateRentalEstimate(
      selectedEstCar?.dailyRate ?? 0,
      estStart,
      estEnd,
      Number(estDiscount) || 0,
    );
    const extrasNum = Math.max(0, Math.round(Number(estExtras) || 0));
    return {
      ...base,
      extras: extrasNum,
      grandTotal: base.totalPrice + extrasNum,
    };
  }, [selectedEstCar, estStart, estEnd, estDiscount, estExtras]);

  const carsByVidangeUrgency = useMemo(() => {
    return [...cars]
      .map((car) => ({
        car,
        vidange: computeVidangeStatus(car.currentKm, car.lastVidangeKm, car.vidangeIntervalKm),
      }))
      .sort((a, b) => a.vidange.remainingKm - b.vidange.remainingKm);
  }, [cars]);

  const handleVidangeSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setVError(null);

    const carNum = Number(vCarId);
    const kmNum = Math.round(Number(vKm));
    if (!carNum) {
      setVError('Veuillez choisir un véhicule.');
      return;
    }
    if (!Number.isFinite(kmNum) || kmNum < 0) {
      setVError('Veuillez indiquer un kilométrage valide.');
      return;
    }

    setVSubmitting(true);
    try {
      await onAddVidange({
        carId: carNum,
        performedDate: vDate,
        mileageKm: kmNum,
        cost: Math.max(0, Math.round(Number(vCost) || 0)),
        oilType: vOilType.trim() || '5W-30 Synthétique',
        notes: vNotes.trim(),
      });
      setVidangeModalOpen(false);
    } catch (err: unknown) {
      setVError(err instanceof Error ? err.message : 'Erreur lors de l’enregistrement.');
    } finally {
      setVSubmitting(false);
    }
  };

  return (
    <section aria-label="Suivi des vidanges et estimations" className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Vidange & Estimation</h1>
          <p className="text-sm text-[#8B92A5] mt-1">
            Anticipez les vidanges kilométriques et simulez vos tarifs et revenus mensuels (
            {FRENCH_MONTHS_SHORT[(todayMonth || 12) - 1]} {todayYear}).
          </p>
        </div>
        <button
          type="button"
          onClick={() => openVidangeModal()}
          disabled={cars.length === 0}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#2A7FA5] text-white text-sm font-semibold hover:bg-[#236D8E] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
        >
          <Wrench className="w-4 h-4" />
          <span>Enregistrer une vidange</span>
        </button>
      </div>

      {/* 4-Column Monthly Financial KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-[#0C0E13] border border-[#1C202A] p-5">
          <p className="text-xs text-[#8B92A5]">Revenu estimé (mois)</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-white">
            {formatCurrencyDH(monthlySummary.monthRevenue)}
          </p>
          <p className="mt-1 text-xs text-[#6B7280] font-mono tabular-nums">
            {monthlySummary.activeRentalsCount} location{monthlySummary.activeRentalsCount > 1 ? 's' : ''} ·{' '}
            {monthlySummary.bookedDays} jours loués
          </p>
        </div>

        <div className="rounded-2xl bg-[#0C0E13] border border-[#1C202A] p-5">
          <p className="text-xs text-[#8B92A5]">Dépenses vidanges (mois)</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-white">
            {formatCurrencyDH(monthlySummary.monthVidangeCost)}
          </p>
          <p className="mt-1 text-xs text-[#6B7280]">Entretien enregistré</p>
        </div>

        <div className="rounded-2xl bg-[#0C0E13] border border-[#1C202A] p-5">
          <p className="text-xs text-[#8B92A5]">Bénéfice net estimé</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-[#34D399]">
            {formatCurrencyDH(monthlySummary.netProfit)}
          </p>
          <p className="mt-1 text-xs text-[#6B7280]">Revenu − entretien</p>
        </div>

        <div className="rounded-2xl bg-[#0C0E13] border border-[#1C202A] p-5">
          <p className="text-xs text-[#8B92A5]">Taux d’occupation</p>
          <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-white">
            {monthlySummary.occupancyPct}%
          </p>
          <p className="mt-1 text-xs text-[#6B7280]">
            {monthlySummary.urgentVidangesCount} alerte{monthlySummary.urgentVidangesCount > 1 ? 's' : ''}{' '}
            vidange
          </p>
        </div>
      </div>

      {/* Main Two-Column Section: Vidange Tracker + Price Estimator */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.35fr_1fr] gap-6 items-start">
        {/* Vidange Status by Vehicle */}
        <div className="rounded-2xl bg-[#0C0E13] border border-[#1C202A] p-5">
          <div className="flex items-center justify-between pb-4 mb-4 border-b border-[#1A1E28]">
            <h2 className="text-base font-semibold text-white">Suivi des vidanges par véhicule</h2>
            <span className="text-xs text-[#8B92A5]">Trié par urgence</span>
          </div>

          {carsByVidangeUrgency.length === 0 ? (
            <p className="text-sm text-[#8B92A5] py-6 text-center">
              Ajoutez des véhicules pour suivre leurs intervalles de vidange.
            </p>
          ) : (
            <div className="divide-y divide-[#161A24]" data-testid="vidange-cars-list">
              {carsByVidangeUrgency.map(({ car, vidange }) => (
                <div key={car.id} className="py-4 first:pt-0 last:pb-0 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: car.color }}
                        />
                        <h3 className="text-sm font-semibold text-white">
                          {car.brand} {car.model}
                        </h3>
                        <span className="text-xs font-mono text-[#7D8597]">{car.plate}</span>
                      </div>
                      <p className="text-xs text-[#8B92A5] mt-1 font-mono tabular-nums">
                        Actuel : {formatKm(car.currentKm)}
                        <span aria-hidden="true"> · </span>
                        Dernière : {formatKm(car.lastVidangeKm)}
                        <span aria-hidden="true"> · </span>
                        Prochaine : {formatKm(vidange.nextVidangeKm)}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => openVidangeModal(car.id)}
                      className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[#161A24] border border-[#2A3142] text-[#E5E7EB] hover:border-[#2A7FA5] hover:text-white transition-colors whitespace-nowrap shrink-0"
                    >
                      Faire vidange
                    </button>
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <span
                      className={`font-semibold ${
                        vidange.level === 'urgent'
                          ? 'text-[#F87171]'
                          : vidange.level === 'soon'
                            ? 'text-[#FBBF24]'
                            : 'text-[#34D399]'
                      }`}
                    >
                      {vidange.label}
                    </span>
                    <span className="font-mono tabular-nums text-[#C4C9D4]">
                      {vidange.remainingKm <= 0
                        ? `Dépassée de ${formatKm(Math.abs(vidange.remainingKm))}`
                        : `${formatKm(vidange.remainingKm)} restants`}
                    </span>
                  </div>

                  <div className="h-2 w-full rounded-full bg-[#191E2A] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        vidange.level === 'urgent'
                          ? 'bg-[#DC2626]'
                          : vidange.level === 'soon'
                            ? 'bg-[#D97706]'
                            : 'bg-[#16A34A]'
                      }`}
                      style={{ width: `${vidange.progressPct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Interactive Rental Price Estimation Calculator */}
        <div className="rounded-2xl bg-[#0C0E13] border border-[#1C202A] p-5">
          <div className="flex items-center gap-2 pb-4 mb-4 border-b border-[#1A1E28]">
            <Calculator className="w-4 h-4 text-[#56B0D6]" />
            <h2 className="text-base font-semibold text-white">Simulateur d’estimation</h2>
          </div>

          <div className="space-y-4">
            <div>
              <label htmlFor="est-car" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                Voiture
              </label>
              <select
                id="est-car"
                value={estCarId}
                onChange={(e) => setEstCarId(e.target.value)}
                className="w-full h-11 rounded-xl bg-[#161A24] border border-[#282E3D] px-3 text-sm text-white focus:outline-none focus:border-[#2A7FA5]"
              >
                {cars.map((car) => (
                  <option key={car.id} value={car.id}>
                    {car.brand} {car.model} — {car.dailyRate} DH/j
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="est-start" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                  Du
                </label>
                <input
                  id="est-start"
                  type="date"
                  value={estStart}
                  onChange={(e) => {
                    setEstStart(e.target.value);
                    if (estEnd < e.target.value) setEstEnd(e.target.value);
                  }}
                  className="w-full h-11 rounded-xl bg-[#161A24] border border-[#282E3D] px-3 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-[#2A7FA5]"
                />
              </div>
              <div>
                <label htmlFor="est-end" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                  Au
                </label>
                <input
                  id="est-end"
                  type="date"
                  value={estEnd}
                  min={estStart}
                  onChange={(e) => setEstEnd(e.target.value)}
                  className="w-full h-11 rounded-xl bg-[#161A24] border border-[#282E3D] px-3 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-[#2A7FA5]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="est-discount" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                  Remise (DH)
                </label>
                <input
                  id="est-discount"
                  type="number"
                  min={0}
                  value={estDiscount}
                  onChange={(e) => setEstDiscount(e.target.value)}
                  className="w-full h-11 rounded-xl bg-[#161A24] border border-[#282E3D] px-3 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-[#2A7FA5]"
                />
              </div>
              <div>
                <label htmlFor="est-extras" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                  Frais / Options (DH)
                </label>
                <input
                  id="est-extras"
                  type="number"
                  min={0}
                  value={estExtras}
                  onChange={(e) => setEstExtras(e.target.value)}
                  className="w-full h-11 rounded-xl bg-[#161A24] border border-[#282E3D] px-3 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-[#2A7FA5]"
                />
              </div>
            </div>

            <div className="rounded-xl bg-[#131822] border border-[#232A3A] p-4 space-y-2 text-sm">
              <div className="flex justify-between text-xs text-[#9CA3AF]">
                <span>Durée calculée</span>
                <span className="font-mono tabular-nums text-white">
                  {simEstimate.days} jour{simEstimate.days > 1 ? 's' : ''}
                </span>
              </div>
              <div className="flex justify-between text-xs text-[#9CA3AF]">
                <span>Sous-total location</span>
                <span className="font-mono tabular-nums text-white">
                  {formatCurrencyDH(simEstimate.subtotal)}
                </span>
              </div>
              {simEstimate.discount > 0 && (
                <div className="flex justify-between text-xs text-[#34D399]">
                  <span>Remise</span>
                  <span className="font-mono tabular-nums">
                    − {formatCurrencyDH(simEstimate.discount)}
                  </span>
                </div>
              )}
              {simEstimate.extras > 0 && (
                <div className="flex justify-between text-xs text-[#9CA3AF]">
                  <span>Options / Livraison</span>
                  <span className="font-mono tabular-nums text-white">
                    + {formatCurrencyDH(simEstimate.extras)}
                  </span>
                </div>
              )}
              <div className="pt-2.5 mt-2 border-t border-[#232A3A] flex items-baseline justify-between">
                <span className="text-xs font-medium text-[#D1D5DB]">Devis total estimé</span>
                <span
                  data-testid="simulator-total"
                  className="text-xl font-bold font-mono tabular-nums text-white"
                >
                  {formatCurrencyDH(simEstimate.grandTotal)}
                </span>
              </div>
            </div>

            {selectedEstCar && (
              <button
                type="button"
                onClick={() => onBookFromEstimate(selectedEstCar.id, estStart)}
                className="w-full py-2.5 px-4 rounded-xl bg-[#1C2332] border border-[#2E384D] text-sm font-medium text-white hover:bg-[#2A7FA5] hover:border-[#2A7FA5] transition-colors"
              >
                Créer cette location dans le calendrier
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Vidange History Table */}
      <div className="rounded-2xl bg-[#0C0E13] border border-[#1C202A] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#1A1E28]">
          <h2 className="text-base font-semibold text-white">Historique des vidanges</h2>
        </div>
        {vidanges.length === 0 ? (
          <p className="p-8 text-center text-sm text-[#8B92A5]">
            Aucune vidange enregistrée pour le moment.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse" data-testid="vidange-history-table">
              <thead>
                <tr className="border-b border-[#1A1E28] text-xs font-medium text-[#7D8597]">
                  <th className="py-3 px-5">Date</th>
                  <th className="py-3 px-4">Véhicule</th>
                  <th className="py-3 px-4">Huile / Filtres</th>
                  <th className="py-3 px-4 text-right">Kilométrage</th>
                  <th className="py-3 px-4 text-right">Prochaine</th>
                  <th className="py-3 px-4 text-right">Coût</th>
                  <th className="py-3 px-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#161A24] text-sm">
                {vidanges.map((rec) => {
                  const car = carMap.get(rec.carId);
                  return (
                    <tr key={rec.id} className="hover:bg-[#11141D]">
                      <td className="py-3.5 px-5 font-mono tabular-nums text-xs text-[#D1D5DB] whitespace-nowrap">
                        {formatShortFrenchDate(rec.performedDate)}
                      </td>
                      <td className="py-3.5 px-4 font-medium text-white whitespace-nowrap">
                        {car ? `${car.brand} ${car.model}` : 'Véhicule'}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#9CA3AF]">
                        <p className="text-[#E5E7EB]">{rec.oilType}</p>
                        {rec.notes && <p className="text-[#7D8597] mt-0.5">{rec.notes}</p>}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-[#E5E7EB] whitespace-nowrap">
                        {formatKm(rec.mileageKm)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-[#8B92A5] whitespace-nowrap">
                        {formatKm(rec.nextVidangeKm)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-white whitespace-nowrap">
                        {formatCurrencyDH(rec.cost)}
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <button
                          type="button"
                          onClick={() => void onDeleteVidange(rec.id)}
                          aria-label={`Supprimer vidange du ${rec.performedDate}`}
                          className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg text-[#8B92A5] hover:text-[#F87171] hover:bg-white/5"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Log Vidange Modal */}
      {vidangeModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-xs p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setVidangeModalOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="vidange-modal-title"
            className="w-full sm:max-w-md bg-[#0F1218] border border-[#242936] rounded-t-3xl sm:rounded-2xl p-6"
          >
            <div className="flex items-center justify-between pb-4 mb-5 border-b border-[#1E222E]">
              <h2 id="vidange-modal-title" className="text-lg font-semibold text-white">
                Enregistrer une vidange
              </h2>
              <button
                type="button"
                onClick={() => setVidangeModalOpen(false)}
                aria-label="Fermer"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#9CA3AF] hover:text-white hover:bg-[#1A1F2B]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleVidangeSubmit} className="space-y-4">
              <div>
                <label htmlFor="vidange-car" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                  Voiture
                </label>
                <select
                  id="vidange-car"
                  value={vCarId}
                  onChange={(e) => {
                    setVCarId(e.target.value);
                    const found = cars.find((c) => String(c.id) === e.target.value);
                    if (found) setVKm(String(found.currentKm));
                  }}
                  required
                  className="w-full h-11 rounded-xl bg-[#161A24] border border-[#282E3D] px-3 text-sm text-white focus:outline-none focus:border-[#2A7FA5]"
                >
                  {cars.map((car) => (
                    <option key={car.id} value={car.id}>
                      {car.brand} {car.model} — {car.plate}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="vidange-date" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                    Date
                  </label>
                  <input
                    id="vidange-date"
                    type="date"
                    value={vDate}
                    onChange={(e) => setVDate(e.target.value)}
                    required
                    className="w-full h-11 rounded-xl bg-[#161A24] border border-[#282E3D] px-3 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-[#2A7FA5]"
                  />
                </div>
                <div>
                  <label htmlFor="vidange-km" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                    Kilométrage (km)
                  </label>
                  <input
                    id="vidange-km"
                    type="number"
                    min={0}
                    value={vKm}
                    onChange={(e) => setVKm(e.target.value)}
                    required
                    className="w-full h-11 rounded-xl bg-[#161A24] border border-[#282E3D] px-3 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-[#2A7FA5]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="vidange-cost" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                    Coût (DH)
                  </label>
                  <input
                    id="vidange-cost"
                    type="number"
                    min={0}
                    value={vCost}
                    onChange={(e) => setVCost(e.target.value)}
                    className="w-full h-11 rounded-xl bg-[#161A24] border border-[#282E3D] px-3 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-[#2A7FA5]"
                  />
                </div>
                <div>
                  <label htmlFor="vidange-oil" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                    Huile / Révision
                  </label>
                  <input
                    id="vidange-oil"
                    type="text"
                    value={vOilType}
                    onChange={(e) => setVOilType(e.target.value)}
                    className="w-full h-11 rounded-xl bg-[#161A24] border border-[#282E3D] px-3 text-sm text-white focus:outline-none focus:border-[#2A7FA5]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="vidange-notes" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                  Remarques (optionnel)
                </label>
                <input
                  id="vidange-notes"
                  type="text"
                  value={vNotes}
                  onChange={(e) => setVNotes(e.target.value)}
                  placeholder="Filtre à air, filtre gasoil, plaquettes..."
                  className="w-full h-11 rounded-xl bg-[#161A24] border border-[#282E3D] px-3 text-sm text-white placeholder:text-[#5B6375] focus:outline-none focus:border-[#2A7FA5]"
                />
              </div>

              {vError && (
                <p role="alert" className="text-xs font-medium text-[#FCA5A5]">
                  {vError}
                </p>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setVidangeModalOpen(false)}
                  className="px-4 py-2.5 text-sm font-medium rounded-xl text-[#D1D5DB] hover:bg-[#1B202C]"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={vSubmitting}
                  className="px-5 py-2.5 text-sm font-semibold rounded-xl bg-[#2A7FA5] text-white hover:bg-[#236D8E] disabled:opacity-50"
                >
                  {vSubmitting ? 'Enregistrement...' : 'Valider la vidange'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
