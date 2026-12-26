import type { Car, Rental, VidangeAlertLevel, VidangeRecord } from '../types/rental';

export const FRENCH_MONTHS_SHORT = [
  'JANV.',
  'FÉVR.',
  'MARS',
  'AVR.',
  'MAI',
  'JUIN',
  'JUIL.',
  'AOÛT',
  'SEPT.',
  'OCT.',
  'NOV.',
  'DÉC.',
];

export const FRENCH_MONTHS_LOWER = [
  'janv.',
  'févr.',
  'mars',
  'avr.',
  'mai',
  'juin',
  'juil.',
  'août',
  'sept.',
  'oct.',
  'nov.',
  'déc.',
];

export const FRENCH_WEEKDAYS_SHORT = ['LUN.', 'MAR.', 'MER.', 'JEU.', 'VEN.', 'SAM.', 'DIM.'];

const FRENCH_WEEKDAYS_BY_JS_DAY = ['DIM.', 'LUN.', 'MAR.', 'MER.', 'JEU.', 'VEN.', 'SAM.'];

export function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

export function formatIsoDate(year: number, monthIndex: number, day: number): string {
  return `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;
}

export function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}

export function addDaysToIso(iso: string, deltaDays: number): string {
  const dt = parseIsoDate(iso);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return formatIsoDate(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate());
}

export function formatShortFrenchDate(iso: string): string {
  const dt = parseIsoDate(iso);
  return `${dt.getUTCDate()} ${FRENCH_MONTHS_LOWER[dt.getUTCMonth()]}`;
}

export function formatFrenchDateRange(startIso: string, endIso: string): string {
  if (startIso === endIso) {
    return formatShortFrenchDate(startIso);
  }
  return `${formatShortFrenchDate(startIso)} - ${formatShortFrenchDate(endIso)}`;
}

export function getFrenchWeekdayShort(iso: string): string {
  const dt = parseIsoDate(iso);
  return FRENCH_WEEKDAYS_BY_JS_DAY[dt.getUTCDay()];
}

export function getDayNumber(iso: string): number {
  const dt = parseIsoDate(iso);
  return dt.getUTCDate();
}

export function formatCurrencyDH(amount: number): string {
  const rounded = Math.round(amount);
  const formatted = rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${formatted} DH`;
}

export function formatKm(km: number): string {
  const rounded = Math.round(km);
  const formatted = rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${formatted} km`;
}

/**
 * Inclusive number of rental days (e.g. 2026-12-06 to 2026-12-22 => 17 jours).
 * Returns 0 if endDate < startDate or dates are invalid.
 */
export function calculateRentalDays(startDate: string, endDate: string): number {
  if (!startDate || !endDate) return 0;
  const start = parseIsoDate(startDate);
  const end = parseIsoDate(endDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 0;
  const diffMs = end.getTime() - start.getTime();
  if (diffMs < 0) return 0;
  return Math.floor(diffMs / 86_400_000) + 1;
}

export interface RentalEstimate {
  days: number;
  subtotal: number;
  discount: number;
  totalPrice: number;
}

export function calculateRentalEstimate(
  dailyRate: number,
  startDate: string,
  endDate: string,
  discount = 0,
): RentalEstimate {
  const days = calculateRentalDays(startDate, endDate);
  const safeRate = Math.max(0, Number.isFinite(dailyRate) ? dailyRate : 0);
  const subtotal = days * safeRate;
  const safeDiscount = Math.max(0, Math.min(subtotal, Number.isFinite(discount) ? discount : 0));
  const totalPrice = Math.max(0, subtotal - safeDiscount);
  return {
    days,
    subtotal,
    discount: safeDiscount,
    totalPrice,
  };
}

export function hasDateOverlap(
  startA: string,
  endA: string,
  startB: string,
  endB: string,
): boolean {
  return startA <= endB && endA >= startB;
}

export function findCarConflicts(
  rentals: Rental[],
  carId: number,
  startDate: string,
  endDate: string,
  excludeRentalId?: number,
): Rental[] {
  return rentals.filter((r) => {
    if (r.status === 'cancelled') return false;
    if (r.carId !== carId) return false;
    if (excludeRentalId !== undefined && r.id === excludeRentalId) return false;
    return hasDateOverlap(r.startDate, r.endDate, startDate, endDate);
  });
}

export function getRentalsForDate(rentals: Rental[], isoDate: string): Rental[] {
  return rentals.filter(
    (r) => r.status !== 'cancelled' && r.startDate <= isoDate && r.endDate >= isoDate,
  );
}

export interface VidangeStatusInfo {
  nextVidangeKm: number;
  remainingKm: number;
  kmSinceLast: number;
  progressPct: number;
  level: VidangeAlertLevel;
  label: string;
}

export function computeVidangeStatus(
  currentKm: number,
  lastVidangeKm: number,
  intervalKm: number,
): VidangeStatusInfo {
  const safeInterval = Math.max(1000, intervalKm || 10000);
  const nextVidangeKm = lastVidangeKm + safeInterval;
  const remainingKm = nextVidangeKm - currentKm;
  const kmSinceLast = Math.max(0, currentKm - lastVidangeKm);
  const rawPct = Math.round((kmSinceLast / safeInterval) * 100);
  const progressPct = Math.max(0, Math.min(100, rawPct));

  let level: VidangeAlertLevel = 'ok';
  let label = 'À jour';
  if (remainingKm <= 500) {
    level = 'urgent';
    label = remainingKm <= 0 ? 'Dépassée' : 'Urgent';
  } else if (remainingKm <= 1500) {
    level = 'soon';
    label = 'Bientôt';
  }

  return {
    nextVidangeKm,
    remainingKm,
    kmSinceLast,
    progressPct,
    level,
    label,
  };
}

export interface CalendarCell {
  iso: string;
  day: number;
  inCurrentMonth: boolean;
  isSunday: boolean;
}

/**
 * Builds Monday-first calendar weeks for a given year and 0-based monthIndex.
 */
export function buildMonthGrid(year: number, monthIndex: number): CalendarCell[][] {
  const firstOfMonth = new Date(Date.UTC(year, monthIndex, 1));
  const firstJsDay = firstOfMonth.getUTCDay(); // 0=Sun, 1=Mon...
  const leadingOffset = (firstJsDay + 6) % 7; // Monday = 0, Sunday = 6

  const startDate = new Date(Date.UTC(year, monthIndex, 1 - leadingOffset));
  const lastOfMonth = new Date(Date.UTC(year, monthIndex + 1, 0));
  const totalDaysNeeded = leadingOffset + lastOfMonth.getUTCDate();
  const numWeeks = Math.ceil(totalDaysNeeded / 7);

  const weeks: CalendarCell[][] = [];
  const cursor = new Date(startDate.getTime());

  for (let w = 0; w < numWeeks; w++) {
    const week: CalendarCell[] = [];
    for (let d = 0; d < 7; d++) {
      const y = cursor.getUTCFullYear();
      const m = cursor.getUTCMonth();
      const dayNum = cursor.getUTCDate();
      week.push({
        iso: formatIsoDate(y, m, dayNum),
        day: dayNum,
        inCurrentMonth: m === monthIndex && y === year,
        isSunday: d === 6,
      });
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    weeks.push(week);
  }

  return weeks;
}

export interface WeekBarSegment {
  rental: Rental;
  startCol: number; // 0..6
  span: number; // 1..7
  lane: number; // 0, 1, 2...
  isStart: boolean;
  isEnd: boolean;
}

/**
 * Computes stacked horizontal bar segments for one calendar week row (Monday..Sunday).
 */
export function computeWeekBarSegments(
  week: CalendarCell[],
  rentals: Rental[],
): WeekBarSegment[] {
  if (week.length !== 7) return [];
  const weekStart = week[0].iso;
  const weekEnd = week[6].iso;

  const overlapping = rentals
    .filter((r) => r.status !== 'cancelled' && hasDateOverlap(r.startDate, r.endDate, weekStart, weekEnd))
    .sort((a, b) => {
      if (a.startDate !== b.startDate) return a.startDate.localeCompare(b.startDate);
      return b.endDate.localeCompare(a.endDate);
    });

  const lanes: number[][] = []; // lanes[laneIndex] = occupied column indices 0..6
  const segments: WeekBarSegment[] = [];

  for (const rental of overlapping) {
    const clampedStart = rental.startDate < weekStart ? weekStart : rental.startDate;
    const clampedEnd = rental.endDate > weekEnd ? weekEnd : rental.endDate;

    const startCol = week.findIndex((c) => c.iso === clampedStart);
    const endCol = week.findIndex((c) => c.iso === clampedEnd);
    if (startCol === -1 || endCol === -1) continue;

    let assignedLane = -1;
    for (let l = 0; l < lanes.length; l++) {
      const conflict = lanes[l].some((col) => col >= startCol && col <= endCol);
      if (!conflict) {
        assignedLane = l;
        break;
      }
    }
    if (assignedLane === -1) {
      assignedLane = lanes.length;
      lanes.push([]);
    }
    for (let c = startCol; c <= endCol; c++) {
      lanes[assignedLane].push(c);
    }

    segments.push({
      rental,
      startCol,
      span: endCol - startCol + 1,
      lane: assignedLane,
      isStart: rental.startDate >= weekStart,
      isEnd: rental.endDate <= weekEnd,
    });
  }

  return segments;
}

export interface MonthlySummary {
  monthRevenue: number;
  monthVidangeCost: number;
  netProfit: number;
  activeRentalsCount: number;
  bookedDays: number;
  occupancyPct: number;
  urgentVidangesCount: number;
}

export function computeMonthlySummary(
  rentals: Rental[],
  vidanges: VidangeRecord[],
  cars: Car[],
  year: number,
  monthIndex: number,
): MonthlySummary {
  const monthStart = formatIsoDate(year, monthIndex, 1);
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const monthEnd = formatIsoDate(year, monthIndex, daysInMonth);

  let monthRevenue = 0;
  let bookedDays = 0;
  let activeRentalsCount = 0;

  for (const r of rentals) {
    if (r.status === 'cancelled') continue;
    if (!hasDateOverlap(r.startDate, r.endDate, monthStart, monthEnd)) continue;

    activeRentalsCount += 1;
    const totalDays = calculateRentalDays(r.startDate, r.endDate);
    const overlapStart = r.startDate < monthStart ? monthStart : r.startDate;
    const overlapEnd = r.endDate > monthEnd ? monthEnd : r.endDate;
    const overlapDays = calculateRentalDays(overlapStart, overlapEnd);

    bookedDays += overlapDays;
    if (totalDays > 0) {
      monthRevenue += Math.round((r.totalPrice * overlapDays) / totalDays);
    }
  }

  let monthVidangeCost = 0;
  for (const v of vidanges) {
    if (v.performedDate >= monthStart && v.performedDate <= monthEnd) {
      monthVidangeCost += v.cost;
    }
  }

  const totalCapacityDays = Math.max(1, cars.length * daysInMonth);
  const occupancyPct = Math.min(100, Math.round((bookedDays / totalCapacityDays) * 100));

  const urgentVidangesCount = cars.filter((car) => {
    const st = computeVidangeStatus(car.currentKm, car.lastVidangeKm, car.vidangeIntervalKm);
    return st.level === 'urgent' || st.level === 'soon';
  }).length;

  return {
    monthRevenue,
    monthVidangeCost,
    netProfit: monthRevenue - monthVidangeCost,
    activeRentalsCount,
    bookedDays,
    occupancyPct,
    urgentVidangesCount,
  };
}

export function isCarRentedOnDate(rentals: Rental[], carId: number, isoDate: string): boolean {
  return rentals.some(
    (r) =>
      r.status !== 'cancelled' &&
      r.carId === carId &&
      r.startDate <= isoDate &&
      r.endDate >= isoDate,
  );
}
