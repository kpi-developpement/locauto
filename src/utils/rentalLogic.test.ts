import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMonthGrid,
  calculateRentalDays,
  calculateRentalEstimate,
  computeMonthlySummary,
  computeVidangeStatus,
  computeWeekBarSegments,
  findCarConflicts,
  hasDateOverlap,
} from './rentalLogic';
import type { Car, Rental, VidangeRecord } from '../types/rental';

test('calculateRentalDays computes inclusive day counts accurately', () => {
  // Dec 6 to Dec 22 inclusive = 17 days
  assert.equal(calculateRentalDays('2026-12-06', '2026-12-22'), 17);
  // Single day rental
  assert.equal(calculateRentalDays('2026-12-18', '2026-12-18'), 1);
  // Inverted range returns 0
  assert.equal(calculateRentalDays('2026-12-22', '2026-12-06'), 0);
});

test('calculateRentalEstimate applies daily rate and clamps discount', () => {
  const est = calculateRentalEstimate(400, '2026-12-06', '2026-12-22', 300);
  assert.equal(est.days, 17);
  assert.equal(est.subtotal, 6800);
  assert.equal(est.discount, 300);
  assert.equal(est.totalPrice, 6500);

  // Discount larger than subtotal clamps to subtotal (totalPrice = 0)
  const clamped = calculateRentalEstimate(300, '2026-12-18', '2026-12-19', 9999);
  assert.equal(clamped.totalPrice, 0);
});

test('hasDateOverlap and findCarConflicts detect overlapping bookings and ignore cancelled/self', () => {
  assert.equal(hasDateOverlap('2026-12-06', '2026-12-22', '2026-12-18', '2026-12-25'), true);
  assert.equal(hasDateOverlap('2026-12-06', '2026-12-22', '2026-12-23', '2026-12-28'), false);

  const rentals: Rental[] = [
    {
      id: 1,
      carId: 10,
      clientId: 1,
      startDate: '2026-12-06',
      endDate: '2026-12-22',
      dailyRate: 400,
      discount: 0,
      deposit: 2000,
      totalPrice: 6800,
      status: 'confirmed',
      notes: '',
    },
    {
      id: 2,
      carId: 10,
      clientId: 2,
      startDate: '2026-12-24',
      endDate: '2026-12-28',
      dailyRate: 400,
      discount: 0,
      deposit: 2000,
      totalPrice: 2000,
      status: 'cancelled',
      notes: '',
    },
  ];

  // Overlaps active rental #1
  assert.equal(findCarConflicts(rentals, 10, '2026-12-10', '2026-12-12').length, 1);
  // Excluding self (#1) produces no conflict
  assert.equal(findCarConflicts(rentals, 10, '2026-12-10', '2026-12-12', 1).length, 0);
  // Cancelled rental #2 does not block
  assert.equal(findCarConflicts(rentals, 10, '2026-12-24', '2026-12-27').length, 0);
});

test('computeVidangeStatus classifies ok, soon, urgent, and overdue correctly', () => {
  const ok = computeVidangeStatus(52000, 50000, 10000);
  assert.equal(ok.level, 'ok');
  assert.equal(ok.remainingKm, 8000);
  assert.equal(ok.progressPct, 20);

  const soon = computeVidangeStatus(58900, 50000, 10000);
  assert.equal(soon.level, 'soon');
  assert.equal(soon.remainingKm, 1100);

  const urgent = computeVidangeStatus(59700, 50000, 10000);
  assert.equal(urgent.level, 'urgent');
  assert.equal(urgent.label, 'Urgent');

  const overdue = computeVidangeStatus(60400, 50000, 10000);
  assert.equal(overdue.level, 'urgent');
  assert.equal(overdue.label, 'Dépassée');
  assert.equal(overdue.remainingKm, -400);
});

test('buildMonthGrid and computeWeekBarSegments generate Dec 2026 grid and multi-week bars', () => {
  // Dec 2026 starts on Tuesday (Dec 1) so Nov 30 is Monday (matches screenshot!)
  const weeks = buildMonthGrid(2026, 11);
  assert.equal(weeks[0][0].iso, '2026-11-30');
  assert.equal(weeks[0][1].iso, '2026-12-01');
  assert.equal(weeks[0][6].iso, '2026-12-06');
  assert.equal(weeks[0][6].isSunday, true);

  const rentals: Rental[] = [
    {
      id: 1,
      carId: 1,
      clientId: 1,
      startDate: '2026-12-06',
      endDate: '2026-12-22',
      dailyRate: 400,
      discount: 0,
      deposit: 2000,
      totalPrice: 6800,
      status: 'confirmed',
      notes: '',
    },
    {
      id: 2,
      carId: 2,
      clientId: 2,
      startDate: '2026-12-08',
      endDate: '2026-12-11',
      dailyRate: 300,
      discount: 0,
      deposit: 1500,
      totalPrice: 1200,
      status: 'confirmed',
      notes: '',
    },
  ];

  // Week 0 (Nov 30 - Dec 6): Rental 1 starts on Sunday col 6, span 1
  const w0Segs = computeWeekBarSegments(weeks[0], rentals);
  assert.equal(w0Segs.length, 1);
  assert.equal(w0Segs[0].startCol, 6);
  assert.equal(w0Segs[0].span, 1);
  assert.equal(w0Segs[0].isStart, true);
  assert.equal(w0Segs[0].isEnd, false);

  // Week 1 (Dec 7 - Dec 13): Rental 1 spans all 7 cols (lane 0), Rental 2 spans cols 1..4 (lane 1)
  const w1Segs = computeWeekBarSegments(weeks[1], rentals);
  assert.equal(w1Segs.length, 2);
  assert.equal(w1Segs[0].span, 7);
  assert.equal(w1Segs[0].lane, 0);
  assert.equal(w1Segs[1].startCol, 1);
  assert.equal(w1Segs[1].span, 4);
  assert.equal(w1Segs[1].lane, 1);
});

test('computeMonthlySummary aggregates revenue, vidange cost, and occupancy', () => {
  const cars: Car[] = [
    {
      id: 1,
      brand: 'Hyundai',
      model: 'Tucson',
      plate: '12845-A-6',
      year: 2024,
      fuel: 'Diesel',
      dailyRate: 400,
      color: '#2A7FA5',
      currentKm: 59700,
      lastVidangeKm: 50000,
      vidangeIntervalKm: 10000,
      status: 'available',
    },
  ];
  const rentals: Rental[] = [
    {
      id: 1,
      carId: 1,
      clientId: 1,
      startDate: '2026-12-06',
      endDate: '2026-12-22',
      dailyRate: 400,
      discount: 0,
      deposit: 2000,
      totalPrice: 6800,
      status: 'confirmed',
      notes: '',
    },
  ];
  const vidanges: VidangeRecord[] = [
    {
      id: 1,
      carId: 1,
      performedDate: '2026-12-02',
      mileageKm: 50000,
      nextVidangeKm: 60000,
      cost: 800,
      oilType: '5W-30 Synthétique',
      notes: '',
    },
  ];

  const summary = computeMonthlySummary(rentals, vidanges, cars, 2026, 11);
  assert.equal(summary.monthRevenue, 6800);
  assert.equal(summary.monthVidangeCost, 800);
  assert.equal(summary.netProfit, 6000);
  assert.equal(summary.bookedDays, 17);
  assert.equal(summary.urgentVidangesCount, 1);
});
