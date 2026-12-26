export type FuelType = 'Diesel' | 'Essence' | 'Hybride' | 'Électrique';
export type CarStatus = 'available' | 'maintenance';
export type RentalStatus = 'confirmed' | 'completed' | 'cancelled';
export type VidangeAlertLevel = 'ok' | 'soon' | 'urgent';

export interface Car {
  id: number;
  brand: string;
  model: string;
  plate: string;
  year: number;
  fuel: FuelType | string;
  dailyRate: number;
  color: string;
  currentKm: number;
  lastVidangeKm: number;
  vidangeIntervalKm: number;
  status: CarStatus | string;
}

export interface Client {
  id: number;
  fullName: string;
  phone: string;
  cin: string;
  licenseNumber: string;
  notes: string;
}

export interface Rental {
  id: number;
  carId: number;
  clientId: number;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  dailyRate: number;
  discount: number;
  deposit: number;
  totalPrice: number;
  status: RentalStatus | string;
  notes: string;
}

export interface VidangeRecord {
  id: number;
  carId: number;
  performedDate: string; // YYYY-MM-DD
  mileageKm: number;
  nextVidangeKm: number;
  cost: number;
  oilType: string;
  notes: string;
}

export interface WorkspaceData {
  cars: Car[];
  clients: Client[];
  rentals: Rental[];
  vidanges: VidangeRecord[];
}

export type ActiveTab = 'calendar' | 'cars' | 'clients' | 'vidange';

export const CAR_BAR_COLORS: { hex: string; label: string; surfaceBg: string }[] = [
  { hex: '#2A7FA5', label: 'Bleu Acier', surfaceBg: '#112634' },
  { hex: '#2E8B6E', label: 'Vert Sauge', surfaceBg: '#102821' },
  { hex: '#C47E32', label: 'Ambre Chaud', surfaceBg: '#2B1F11' },
  { hex: '#B45364', label: 'Bordeaux', surfaceBg: '#2A151B' },
  { hex: '#6E64B8', label: 'Indigo Ardoise', surfaceBg: '#1C1A30' },
  { hex: '#8A7858', label: 'Bronze', surfaceBg: '#242018' },
];
