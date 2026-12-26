import { useMemo, useState } from 'react';
import { Calendar, Car as CarIcon, LogIn, LogOut, Plus, Users, Wrench } from 'lucide-react';
import { useWorkspace, type RentalPayload } from './hooks/useWorkspace';
import { CalendarView } from './components/CalendarView';
import { CarsView } from './components/CarsView';
import { ClientsView } from './components/ClientsView';
import { VidangeEstimationView } from './components/VidangeEstimationView';
import { RentalModal } from './components/RentalModal';
import { computeVidangeStatus, formatIsoDate } from './utils/rentalLogic';
import type { ActiveTab, Rental } from './types/rental';

function getLocalTodayIso(): string {
  const now = new Date();
  return formatIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
}

const INITIAL_SELECTED_ISO = '2026-12-18';

export default function App() {
  const todayIso = useMemo(() => getLocalTodayIso(), []);
  const {
    user,
    dataLoading,
    error,
    clearError,
    data,
    signIn,
    signOut,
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
  } = useWorkspace();

  const [activeTab, setActiveTab] = useState<ActiveTab>('calendar');
  const [selectedDate, setSelectedDate] = useState<string>(INITIAL_SELECTED_ISO);
  const [rentalModalOpen, setRentalModalOpen] = useState(false);
  const [rentalModalDate, setRentalModalDate] = useState(INITIAL_SELECTED_ISO);
  const [rentalModalCarId, setRentalModalCarId] = useState<number | undefined>(undefined);
  const [editingRental, setEditingRental] = useState<Rental | null>(null);
  const [preselectedVidangeCarId, setPreselectedVidangeCarId] = useState<number | null>(null);
  const [autoOpenCarModal, setAutoOpenCarModal] = useState(false);
  const [autoOpenClientModal, setAutoOpenClientModal] = useState(false);

  const urgentVidangeCount = useMemo(
    () =>
      data.cars.filter((c) => {
        const st = computeVidangeStatus(c.currentKm, c.lastVidangeKm, c.vidangeIntervalKm);
        return st.level === 'urgent';
      }).length,
    [data.cars],
  );

  const openNewRental = (dateIso: string, carId?: number) => {
    setEditingRental(null);
    setRentalModalDate(dateIso);
    setRentalModalCarId(carId);
    setRentalModalOpen(true);
  };

  const openEditRental = (rental: Rental) => {
    setEditingRental(rental);
    setRentalModalDate(rental.startDate);
    setRentalModalCarId(rental.carId);
    setRentalModalOpen(true);
  };

  const handleSaveRental = async (payload: RentalPayload, editingId?: number) => {
    if (editingId) {
      await editRental(editingId, payload);
    } else {
      await addRental(payload);
    }
    setSelectedDate(payload.startDate);
  };

  const navItems: { id: ActiveTab; label: string; mobileLabel: string; icon: typeof Calendar }[] = [
    { id: 'calendar', label: 'Calendrier', mobileLabel: 'Calendrier', icon: Calendar },
    { id: 'cars', label: 'Voitures', mobileLabel: 'Voitures', icon: CarIcon },
    { id: 'clients', label: 'Clients', mobileLabel: 'Clients', icon: Users },
    { id: 'vidange', label: 'Vidange & Estimation', mobileLabel: 'Vidange', icon: Wrench },
  ];

  return (
    <div className="min-h-screen bg-[#050608] text-[#F3F4F6] flex flex-col">
      {/* Top Navigation Bar (Strict 3-zone contract on desktop, compact 52px on mobile) */}
      <header className="sticky top-0 z-30 h-[52px] md:h-16 bg-[#050608]/95 backdrop-blur-md border-b border-[#181C25]">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('calendar')}
            className="text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#2A7FA5] rounded-md"
          >
            LocAuto
          </button>

          {/* Zone 2: Clean Single-Line Nav Links (Desktop) */}
          <nav
            aria-label="Navigation principale"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative py-2 whitespace-nowrap shrink-0 transition-colors ${
                    isActive
                      ? 'text-white font-semibold'
                      : 'text-[#8B92A5] hover:text-[#E5E7EB]'
                  }`}
                >
                  {item.label}
                  {item.id === 'vidange' && urgentVidangeCount > 0 && (
                    <span className="ml-1.5 font-mono text-xs text-[#F59E0B]">
                      ({urgentVidangeCount})
                    </span>
                  )}
                  {isActive && (
                    <span className="absolute left-0 right-0 -bottom-[13px] h-0.5 bg-[#2A7FA5]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Account + Primary Action */}
          <div className="flex items-center gap-3 shrink-0">
            {user ? (
              <button
                type="button"
                onClick={() => void signOut()}
                aria-label="Se déconnecter"
                title={`Connecté : ${user.email ?? 'Compte Google'}`}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9CA3AF] hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                <span className="hidden sm:inline max-w-[120px] truncate">
                  {user.displayName || user.email}
                </span>
                <LogOut className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void signIn()}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9CA3AF] hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Connexion</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => openNewRental(selectedDate)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2A7FA5] text-white text-xs sm:text-sm font-semibold hover:bg-[#236D8E] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">Nouvelle location</span>
              <span className="sm:hidden">Louer</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Viewport */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 pt-3.5 pb-20 md:py-8">
        {error && (
          <div
            role="alert"
            className="mb-5 rounded-xl bg-[#2A151B] border border-[#7F1D1D] px-4 py-3 flex items-center justify-between gap-4 text-sm text-[#FCA5A5]"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={clearError}
              className="text-xs font-medium text-white hover:underline shrink-0"
            >
              Fermer
            </button>
          </div>
        )}

        {dataLoading ? (
          <div className="space-y-4 animate-pulse" aria-busy="true">
            <div className="h-10 w-56 rounded-xl bg-[#12151D]" />
            <div className="h-[460px] rounded-2xl bg-[#0C0E13] border border-[#1C202A]" />
          </div>
        ) : (
          <>
            {activeTab === 'calendar' && (
              <CalendarView
                cars={data.cars}
                clients={data.clients}
                rentals={data.rentals}
                todayIso={todayIso}
                selectedDate={selectedDate}
                onSelectDate={setSelectedDate}
                onOpenNewRental={(dateIso) => openNewRental(dateIso)}
                onEditRental={openEditRental}
                onDeleteRental={removeRental}
                onJumpToVidange={() => setActiveTab('vidange')}
              />
            )}

            {activeTab === 'cars' && (
              <CarsView
                cars={data.cars}
                rentals={data.rentals}
                todayIso={todayIso}
                onAddCar={addCar}
                onEditCar={editCar}
                onDeleteCar={removeCar}
                onOpenVidangeForCar={(carId) => {
                  setPreselectedVidangeCarId(carId);
                  setActiveTab('vidange');
                }}
                autoOpenModal={autoOpenCarModal}
                onAutoOpenHandled={() => setAutoOpenCarModal(false)}
              />
            )}

            {activeTab === 'clients' && (
              <ClientsView
                clients={data.clients}
                rentals={data.rentals}
                onAddClient={addClient}
                onEditClient={editClient}
                onDeleteClient={removeClient}
                autoOpenModal={autoOpenClientModal}
                onAutoOpenHandled={() => setAutoOpenClientModal(false)}
              />
            )}

            {activeTab === 'vidange' && (
              <VidangeEstimationView
                cars={data.cars}
                rentals={data.rentals}
                vidanges={data.vidanges}
                todayIso={todayIso}
                preselectedVidangeCarId={preselectedVidangeCarId}
                onPreselectedHandled={() => setPreselectedVidangeCarId(null)}
                onAddVidange={addVidange}
                onDeleteVidange={removeVidange}
                onBookFromEstimate={(carId, startDate) => {
                  setActiveTab('calendar');
                  setSelectedDate(startDate);
                  openNewRental(startDate, carId);
                }}
              />
            )}
          </>
        )}
      </main>

      {/* Mobile Bottom Tab Navigation (Compact 60px -> total sticky height 112px <= 15% of 844px) */}
      <nav
        aria-label="Navigation mobile"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-[60px] bg-[#080A0E]/95 backdrop-blur-md border-t border-[#1A1F2B] grid grid-cols-4 items-center"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                isActive ? 'text-[#56B0D6]' : 'text-[#7D8597]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-medium whitespace-nowrap">{item.mobileLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Rental Booking Modal */}
      <RentalModal
        isOpen={rentalModalOpen}
        cars={data.cars}
        clients={data.clients}
        rentals={data.rentals}
        initialDate={rentalModalDate}
        initialCarId={rentalModalCarId}
        editingRental={editingRental}
        onClose={() => setRentalModalOpen(false)}
        onSave={handleSaveRental}
        onNavigateToAddCar={() => {
          setActiveTab('cars');
          setAutoOpenCarModal(true);
        }}
        onNavigateToAddClient={() => {
          setActiveTab('clients');
          setAutoOpenClientModal(true);
        }}
      />
    </div>
  );
}
