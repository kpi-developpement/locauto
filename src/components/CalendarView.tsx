import { useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Trash2,
  Wrench,
} from 'lucide-react';
import { CAR_BAR_COLORS, type Car, type Client, type Rental } from '../types/rental';
import {
  FRENCH_MONTHS_SHORT,
  FRENCH_WEEKDAYS_SHORT,
  buildMonthGrid,
  calculateRentalDays,
  computeMonthlySummary,
  computeVidangeStatus,
  computeWeekBarSegments,
  formatCurrencyDH,
  formatFrenchDateRange,
  formatShortFrenchDate,
  getDayNumber,
  getFrenchWeekdayShort,
  getRentalsForDate,
  isCarRentedOnDate,
} from '../utils/rentalLogic';

interface CalendarViewProps {
  cars: Car[];
  clients: Client[];
  rentals: Rental[];
  todayIso: string;
  selectedDate: string;
  onSelectDate: (iso: string) => void;
  onOpenNewRental: (dateIso: string) => void;
  onEditRental: (rental: Rental) => void;
  onDeleteRental: (rentalId: number) => Promise<void>;
  onJumpToVidange: () => void;
}

function getCardSurfaceForColor(hex: string): string {
  const found = CAR_BAR_COLORS.find((c) => c.hex.toLowerCase() === hex.toLowerCase());
  return found ? found.surfaceBg : '#112634';
}

export function CalendarView({
  cars,
  clients,
  rentals,
  todayIso,
  selectedDate,
  onSelectDate,
  onOpenNewRental,
  onEditRental,
  onDeleteRental,
  onJumpToVidange,
}: CalendarViewProps) {
  const initialParts = selectedDate.split('-').map(Number);
  const [viewYear, setViewYear] = useState(initialParts[0] || 2026);
  const [viewMonth, setViewMonth] = useState((initialParts[1] || 12) - 1);
  const [filterCarId, setFilterCarId] = useState<string>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const carMap = useMemo(() => new Map(cars.map((c) => [c.id, c])), [cars]);
  const clientMap = useMemo(() => new Map(clients.map((cl) => [cl.id, cl])), [clients]);

  const filteredRentals = useMemo(() => {
    if (filterCarId === 'all') return rentals;
    const numericId = Number(filterCarId);
    return rentals.filter((r) => r.carId === numericId);
  }, [rentals, filterCarId]);

  const weeks = useMemo(() => buildMonthGrid(viewYear, viewMonth), [viewYear, viewMonth]);

  const selectedDayRentals = useMemo(
    () => getRentalsForDate(filteredRentals, selectedDate),
    [filteredRentals, selectedDate],
  );

  const availableCarsCount = useMemo(
    () =>
      cars.filter(
        (c) => c.status !== 'maintenance' && !isCarRentedOnDate(rentals, c.id, selectedDate),
      ).length,
    [cars, rentals, selectedDate],
  );

  const monthSummary = useMemo(
    () => computeMonthlySummary(rentals, [], cars, viewYear, viewMonth),
    [rentals, cars, viewYear, viewMonth],
  );

  const urgentVidangeCars = useMemo(
    () =>
      cars.filter((car) => {
        const status = computeVidangeStatus(car.currentKm, car.lastVidangeKm, car.vidangeIntervalKm);
        return status.level === 'urgent';
      }),
    [cars],
  );

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const jumpToToday = () => {
    const [y, m] = todayIso.split('-').map(Number);
    setViewYear(y);
    setViewMonth(m - 1);
    onSelectDate(todayIso);
  };

  const handleSelectCell = (iso: string) => {
    onSelectDate(iso);
    const [y, m] = iso.split('-').map(Number);
    if (y !== viewYear || m - 1 !== viewMonth) {
      setViewYear(y);
      setViewMonth(m - 1);
    }
  };

  const handleConfirmDelete = async (rentalId: number) => {
    setDeletingId(rentalId);
    try {
      await onDeleteRental(rentalId);
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  };

  const todayDayNum = getDayNumber(todayIso);
  const selectedDayNum = getDayNumber(selectedDate);
  const selectedWeekday = getFrenchWeekdayShort(selectedDate);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_400px] gap-4 lg:gap-6 items-start">
      {/* Left: Interactive Dark Month Calendar */}
      <section
        aria-label="Calendrier des locations"
        className="bg-[#090B0F] border border-[#1C202A] rounded-2xl p-3.5 sm:p-6"
      >
        {/* Month Header Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 mb-3 sm:mb-5">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={goPrevMonth}
              aria-label="Mois précédent"
              className="min-h-[38px] min-w-[38px] sm:min-h-[40px] sm:min-w-[40px] flex items-center justify-center rounded-xl text-[#9CA3AF] hover:text-white hover:bg-[#161922] transition-colors focus-visible:outline-2 focus-visible:outline-[#2A7FA5]"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <h1 className="text-lg sm:text-2xl font-bold tracking-tight text-white min-w-[116px] sm:min-w-[136px] text-center tabular-nums">
              {FRENCH_MONTHS_SHORT[viewMonth]} {viewYear}
            </h1>

            <button
              type="button"
              onClick={goNextMonth}
              aria-label="Mois suivant"
              className="min-h-[38px] min-w-[38px] sm:min-h-[40px] sm:min-w-[40px] flex items-center justify-center rounded-xl text-[#9CA3AF] hover:text-white hover:bg-[#161922] transition-colors focus-visible:outline-2 focus-visible:outline-[#2A7FA5]"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <label htmlFor="calendar-car-filter" className="sr-only">
              Filtrer par véhicule
            </label>
            <select
              id="calendar-car-filter"
              value={filterCarId}
              onChange={(e) => setFilterCarId(e.target.value)}
              className="h-9 sm:h-10 max-w-[165px] sm:max-w-none rounded-xl bg-[#12151C] border border-[#232836] px-2.5 sm:px-3 text-xs sm:text-sm text-[#E5E7EB] focus:outline-none focus:border-[#2A7FA5] cursor-pointer"
            >
              <option value="all">Toutes ({cars.length})</option>
              {cars.map((car) => (
                <option key={car.id} value={car.id}>
                  {car.brand} {car.model}
                </option>
              ))}
            </select>

            {/* Today Button matching screenshot's [18] rounded square */}
            <button
              type="button"
              onClick={jumpToToday}
              aria-label={`Aller à aujourd'hui (${formatShortFrenchDate(todayIso)})`}
              title="Aujourd'hui"
              className="min-h-[38px] min-w-[38px] sm:min-h-[40px] sm:min-w-[40px] px-2 flex items-center justify-center rounded-xl border border-[#343B4D] bg-[#12151C] text-white text-xs font-semibold font-mono tabular-nums hover:border-white/70 hover:bg-[#1A1F2B] transition-colors"
            >
              {todayDayNum}
            </button>
          </div>
        </div>

        {/* Compact Monthly Inline Summary Strip (Zero-pill metadata, single clean row) */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-2.5 sm:pb-4 sm:mb-4 border-b border-[#191D26] text-xs text-[#9CA3AF]">
          <div className="flex items-center gap-2 sm:gap-3 whitespace-nowrap">
            <span>
              <span className="hidden sm:inline">Revenu estimé : </span>
              <strong className="font-mono tabular-nums text-[#F3F4F6] font-semibold">
                {formatCurrencyDH(monthSummary.monthRevenue)}
              </strong>
            </span>
            <span aria-hidden="true" className="text-[#374151]">
              ·
            </span>
            <span>
              <strong className="font-mono tabular-nums text-[#F3F4F6] font-semibold">
                {monthSummary.activeRentalsCount}
              </strong>{' '}
              <span className="hidden sm:inline">locations</span>
              <span className="sm:hidden">loc.</span>
            </span>
            <span aria-hidden="true" className="text-[#374151]">
              ·
            </span>
            <span>
              <span className="hidden sm:inline">Occupation : </span>
              <strong className="font-mono tabular-nums text-[#F3F4F6] font-semibold">
                {monthSummary.occupancyPct}%
              </strong>
            </span>
          </div>

          {urgentVidangeCars.length > 0 && (
            <button
              type="button"
              onClick={onJumpToVidange}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#F59E0B] hover:text-[#FBBF24] transition-colors whitespace-nowrap"
            >
              <Wrench className="w-3.5 h-3.5" />
              <span>
                {urgentVidangeCars.length} vidange{urgentVidangeCars.length > 1 ? 's' : ''} urgente
                {urgentVidangeCars.length > 1 ? 's' : ''}
              </span>
            </button>
          )}
        </div>

        {/* Weekday Headers (LUN. .. DIM. in red) */}
        <div className="grid grid-cols-7 mb-1 sm:mb-2">
          {FRENCH_WEEKDAYS_SHORT.map((dayLabel, idx) => (
            <div
              key={dayLabel}
              className={`text-center text-[11px] font-semibold tracking-wider py-1.5 sm:py-2 ${
                idx === 6 ? 'text-[#E86258]' : 'text-[#8B92A5]'
              }`}
            >
              {dayLabel}
            </div>
          ))}
        </div>

        {/* Week Rows with Multi-Day Rental Duration Bars */}
        <div className="divide-y divide-[#151821]">
          {weeks.map((week) => {
            const segments = computeWeekBarSegments(week, filteredRentals);
            const maxLane = segments.reduce((max, s) => Math.max(max, s.lane), -1);
            const visibleLaneCount = Math.min(maxLane + 1, 3);

            return (
              <div key={week[0].iso} className="relative py-1 sm:py-2">
                {/* Day Number Row */}
                <div className="grid grid-cols-7">
                  {week.map((cell) => {
                    const isSelected = cell.iso === selectedDate;
                    const isToday = cell.iso === todayIso;
                    const dayRentalsCount = getRentalsForDate(filteredRentals, cell.iso).length;

                    return (
                      <button
                        key={cell.iso}
                        type="button"
                        onClick={() => handleSelectCell(cell.iso)}
                        aria-label={`Sélectionner le ${formatShortFrenchDate(cell.iso)} (${dayRentalsCount} location${dayRentalsCount > 1 ? 's' : ''})`}
                        aria-pressed={isSelected}
                        className={`relative flex flex-col items-center pt-1 pb-1 sm:pt-1.5 sm:pb-2 min-h-[38px] sm:min-h-[48px] rounded-xl transition-colors focus-visible:outline-2 focus-visible:outline-[#2A7FA5] ${
                          isSelected
                            ? 'ring-1 ring-[#6B7280] bg-[#141822]'
                            : 'hover:bg-[#11141C]'
                        }`}
                      >
                        <span
                          className={`inline-flex items-center justify-center w-7 h-7 rounded-md text-sm font-semibold font-mono tabular-nums transition-colors ${
                            isSelected && isToday
                              ? 'bg-white text-[#050608]'
                              : isSelected
                                ? 'bg-white text-[#050608]'
                                : isToday
                                  ? 'border border-white/80 text-white'
                                  : !cell.inCurrentMonth
                                    ? 'text-[#3F4452]'
                                    : cell.isSunday
                                      ? 'text-[#E86258]'
                                      : 'text-[#ECEEF2]'
                          }`}
                        >
                          {cell.day}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Stacked Horizontal Duration Bars */}
                <div className="mt-1 space-y-1 min-h-[18px]">
                  {visibleLaneCount === 0 ? (
                    <div className="h-2" />
                  ) : (
                    Array.from({ length: visibleLaneCount }).map((_, laneIdx) => {
                      const laneSegs = segments.filter((s) => s.lane === laneIdx);
                      return (
                        <div key={laneIdx} className="grid grid-cols-7 gap-x-0.5 items-center">
                          {laneSegs.map((seg) => {
                            const car = carMap.get(seg.rental.carId);
                            const client = clientMap.get(seg.rental.clientId);
                            const barColor = car?.color || '#2A7FA5';
                            const roundedClass =
                              seg.isStart && seg.isEnd
                                ? 'rounded-full'
                                : seg.isStart
                                  ? 'rounded-l-full'
                                  : seg.isEnd
                                    ? 'rounded-r-full'
                                    : '';

                            return (
                              <button
                                key={`${seg.rental.id}-${seg.startCol}`}
                                type="button"
                                onClick={() => onSelectDate(week[seg.startCol].iso)}
                                style={{
                                  gridColumn: `${seg.startCol + 1} / span ${seg.span}`,
                                  backgroundColor: barColor,
                                }}
                                aria-label={`Location ${car ? `${car.brand} ${car.model}` : 'Véhicule'} du ${formatFrenchDateRange(seg.rental.startDate, seg.rental.endDate)}`}
                                className={`h-2 sm:h-5 ${roundedClass} px-0 sm:px-2 flex items-center text-left overflow-hidden hover:brightness-110 transition-all cursor-pointer`}
                              >
                                <span className="hidden sm:inline text-[11px] font-semibold text-white truncate">
                                  {car ? `${car.brand} ${car.model}` : 'Véhicule'}
                                  {client && seg.span >= 2 ? ` · ${client.fullName.split(' ')[0]}` : ''}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Car Color Legend */}
        {cars.length > 0 && (
          <div className="mt-4 pt-4 border-t border-[#191D26] flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#9CA3AF]">
            {cars.map((car) => (
              <button
                key={car.id}
                type="button"
                onClick={() =>
                  setFilterCarId((curr) => (curr === String(car.id) ? 'all' : String(car.id)))
                }
                className={`inline-flex items-center gap-2 transition-opacity ${
                  filterCarId !== 'all' && filterCarId !== String(car.id)
                    ? 'opacity-40 hover:opacity-80'
                    : 'opacity-100'
                }`}
              >
                <span
                  className="w-3 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: car.color }}
                />
                <span className="text-[#D1D5DB] whitespace-nowrap">
                  {car.brand} {car.model}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Right / Bottom: Selected Day Detail Panel (Matches Screenshot Lower Half) */}
      <aside
        aria-label={`Détails du ${formatShortFrenchDate(selectedDate)}`}
        className="bg-[#0C0E13] border border-[#1C202A] rounded-2xl p-5 flex flex-col justify-between lg:min-h-[580px]"
      >
        <div>
          {/* Big Day Header: e.g. "18 VEN." */}
          <div className="flex items-baseline justify-between pb-4 mb-5 border-b border-[#1B1F2A]">
            <div className="flex items-baseline gap-2.5">
              <span
                data-testid="selected-day-number"
                className="text-3xl font-bold font-mono tabular-nums text-white"
              >
                {selectedDayNum}
              </span>
              <span className="text-sm font-semibold tracking-wider text-[#C4C9D4]">
                {selectedWeekday}
              </span>
            </div>
            <span className="text-xs text-[#8B92A5]">
              {availableCarsCount} dispo{availableCarsCount > 1 ? 's' : ''} ce jour
            </span>
          </div>

          {/* Active Rentals for Selected Day */}
          {selectedDayRentals.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm font-medium text-[#D1D5DB]">
                Aucune voiture louée le {formatShortFrenchDate(selectedDate)}
              </p>
              <p className="mt-1.5 text-xs text-[#7D8597]">
                Sélectionnez un véhicule et un client pour enregistrer une location.
              </p>
            </div>
          ) : (
            <div className="space-y-3" data-testid="day-rentals-list">
              {selectedDayRentals.map((rental) => {
                const car = carMap.get(rental.carId);
                const client = clientMap.get(rental.clientId);
                const days = calculateRentalDays(rental.startDate, rental.endDate);
                const accentHex = car?.color || '#2A7FA5';
                const surfaceBg = getCardSurfaceForColor(accentHex);

                return (
                  <article
                    key={rental.id}
                    style={{ backgroundColor: surfaceBg }}
                    className="rounded-2xl p-4 border border-white/10 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className="mt-0.5 w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                          style={{ backgroundColor: `${accentHex}26`, color: accentHex }}
                        >
                          <CalendarIcon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <h2 className="text-base font-semibold text-white truncate">
                            {car ? `${car.brand} ${car.model}` : 'Véhicule supprimé'}
                          </h2>
                          <p className="text-xs text-[#B6C4D2] mt-0.5">
                            {formatFrenchDateRange(rental.startDate, rental.endDate)}
                            <span aria-hidden="true"> · </span>
                            <span className="font-mono tabular-nums">
                              {days} jour{days > 1 ? 's' : ''}
                            </span>
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <p className="text-sm font-semibold font-mono tabular-nums text-white">
                          {formatCurrencyDH(rental.totalPrice)}
                        </p>
                        <p className="text-[11px] font-mono tabular-nums text-[#9DB1C4]">
                          {rental.dailyRate} DH/j
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 pt-3 border-t border-white/10 flex items-center justify-between gap-2 text-xs text-[#CBD5E1]">
                      <div className="min-w-0 truncate">
                        <span className="text-[#8FA3B8]">Client : </span>
                        <span className="font-medium text-white">
                          {client ? client.fullName : 'Client inconnu'}
                        </span>
                        {client?.phone && (
                          <>
                            <span aria-hidden="true" className="text-[#64748B]">
                              {' '}
                              ·{' '}
                            </span>
                            <span className="font-mono tabular-nums text-[#9DB1C4]">
                              {client.phone}
                            </span>
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onEditRental(rental)}
                          aria-label={`Modifier la location ${car ? `${car.brand} ${car.model}` : ''}`}
                          className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-[#B6C4D2] hover:text-white hover:bg-white/10 transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDeleteId((cur) => (cur === rental.id ? null : rental.id))
                          }
                          aria-label={`Supprimer la location ${car ? `${car.brand} ${car.model}` : ''}`}
                          className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-[#B6C4D2] hover:text-[#F87171] hover:bg-white/10 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {rental.notes && (
                      <p className="mt-2 text-xs text-[#9DB1C4] line-clamp-2">{rental.notes}</p>
                    )}

                    {confirmDeleteId === rental.id && (
                      <div className="mt-3 pt-2.5 border-t border-white/10 flex items-center justify-between gap-2">
                        <span className="text-xs text-[#FCA5A5]">Supprimer cette location ?</span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1 text-xs rounded-lg text-[#D1D5DB] hover:bg-white/10"
                          >
                            Annuler
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === rental.id}
                            onClick={() => void handleConfirmDelete(rental.id)}
                            className="px-2.5 py-1 text-xs font-medium rounded-lg bg-[#DC2626] text-white hover:bg-[#B91C1C] disabled:opacity-50"
                          >
                            {deletingId === rental.id ? 'Suppression...' : 'Confirmer'}
                          </button>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {/* Bottom Quick-Add Bar + Circular '+' Button (Matching Screenshot) */}
        <div className="mt-6 pt-4 border-t border-[#1B1F2A] flex items-center gap-3">
          <button
            type="button"
            onClick={() => onOpenNewRental(selectedDate)}
            className="flex-1 min-h-[48px] px-4 rounded-full bg-[#161922] border border-[#2B3140] text-left text-sm text-[#9CA3AF] hover:text-white hover:border-[#4B5563] transition-colors truncate"
          >
            Ajouter location le {formatShortFrenchDate(selectedDate)}
          </button>

          <button
            type="button"
            onClick={() => onOpenNewRental(selectedDate)}
            aria-label={`Nouvelle location le ${formatShortFrenchDate(selectedDate)}`}
            className="min-h-[48px] min-w-[48px] rounded-full bg-[#242834] border border-[#383F52] text-white flex items-center justify-center hover:bg-[#2A7FA5] hover:border-[#2A7FA5] transition-colors shrink-0"
          >
            <Plus className="w-5 h-5" />
          </button>
        </div>
      </aside>
    </div>
  );
}
