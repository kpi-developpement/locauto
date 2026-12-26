import { useMemo, useState, type FormEvent } from 'react';
import { Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import type { Client, Rental } from '../types/rental';
import type { ClientPayload } from '../hooks/useWorkspace';
import { formatCurrencyDH } from '../utils/rentalLogic';

interface ClientsViewProps {
  clients: Client[];
  rentals: Rental[];
  onAddClient: (payload: ClientPayload) => Promise<Client>;
  onEditClient: (clientId: number, payload: ClientPayload) => Promise<void>;
  onDeleteClient: (clientId: number) => Promise<void>;
  autoOpenModal?: boolean;
  onAutoOpenHandled?: () => void;
}

export function ClientsView({
  clients,
  rentals,
  onAddClient,
  onEditClient,
  onDeleteClient,
  autoOpenModal,
  onAutoOpenHandled,
}: ClientsViewProps) {
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(Boolean(autoOpenModal));
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [cin, setCin] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (autoOpenModal && !modalOpen) {
    setModalOpen(true);
    onAutoOpenHandled?.();
  }

  const clientStats = useMemo(() => {
    const map = new Map<number, { count: number; totalSpent: number }>();
    for (const r of rentals) {
      if (r.status === 'cancelled') continue;
      const prev = map.get(r.clientId) ?? { count: 0, totalSpent: 0 };
      prev.count += 1;
      prev.totalSpent += r.totalPrice;
      map.set(r.clientId, prev);
    }
    return map;
  }, [rentals]);

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter((cl) =>
      `${cl.fullName} ${cl.phone} ${cl.cin} ${cl.licenseNumber}`.toLowerCase().includes(q),
    );
  }, [clients, search]);

  const openAddModal = () => {
    setEditingClient(null);
    setFullName('');
    setPhone('');
    setCin('');
    setLicenseNumber('');
    setNotes('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (client: Client) => {
    setEditingClient(client);
    setFullName(client.fullName);
    setPhone(client.phone);
    setCin(client.cin);
    setLicenseNumber(client.licenseNumber);
    setNotes(client.notes);
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!fullName.trim() || !phone.trim() || !cin.trim()) {
      setFormError('Nom complet, téléphone et CIN sont obligatoires.');
      return;
    }

    const payload: ClientPayload = {
      fullName: fullName.trim(),
      phone: phone.trim(),
      cin: cin.trim().toUpperCase(),
      licenseNumber: licenseNumber.trim(),
      notes: notes.trim(),
    };

    setSubmitting(true);
    try {
      if (editingClient) {
        await onEditClient(editingClient.id, payload);
      } else {
        await onAddClient(payload);
      }
      setModalOpen(false);
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section aria-label="Gestion des clients" className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Clients</h1>
          <p className="text-sm text-[#8B92A5] mt-1">
            Enregistrez vos clients une seule fois pour les sélectionner rapidement lors de chaque réservation.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#2A7FA5] text-white text-sm font-semibold hover:bg-[#236D8E] transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Ajouter un client</span>
        </button>
      </div>

      {/* Search Bar */}
      <div className="relative max-w-sm">
        <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <label htmlFor="clients-search" className="sr-only">
          Rechercher un client
        </label>
        <input
          id="clients-search"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Rechercher par nom, téléphone ou CIN..."
          className="w-full h-10 pl-10 pr-3 rounded-xl bg-[#0E1117] border border-[#222735] text-sm text-white placeholder:text-[#5E6678] focus:outline-none focus:border-[#2A7FA5]"
        />
      </div>

      {/* Client Table */}
      {filteredClients.length === 0 ? (
        <div className="rounded-2xl bg-[#0C0E13] border border-[#1C202A] p-12 text-center">
          <p className="text-sm font-medium text-[#D1D5DB]">Aucun client enregistré.</p>
          <p className="text-xs text-[#7D8597] mt-1">
            Ajoutez votre premier client pour l’affecter dans le calendrier.
          </p>
        </div>
      ) : (
        <div
          data-testid="clients-list"
          className="rounded-2xl bg-[#0C0E13] border border-[#1C202A] overflow-hidden"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#1A1E28] text-xs font-medium text-[#7D8597]">
                  <th className="py-3.5 px-5">Client</th>
                  <th className="py-3.5 px-4">Téléphone</th>
                  <th className="py-3.5 px-4">CIN / Permis</th>
                  <th className="py-3.5 px-4 text-right">Locations</th>
                  <th className="py-3.5 px-4 text-right">Total loué</th>
                  <th className="py-3.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#161A24] text-sm">
                {filteredClients.map((client) => {
                  const stats = clientStats.get(client.id) ?? { count: 0, totalSpent: 0 };
                  return (
                    <tr key={client.id} className="hover:bg-[#11141D] transition-colors">
                      <td className="py-4 px-5">
                        <p className="font-semibold text-white">{client.fullName}</p>
                        {client.notes && (
                          <p className="text-xs text-[#7D8597] mt-0.5 max-w-xs truncate">
                            {client.notes}
                          </p>
                        )}
                      </td>
                      <td className="py-4 px-4 font-mono tabular-nums text-xs text-[#D1D5DB] whitespace-nowrap">
                        {client.phone}
                      </td>
                      <td className="py-4 px-4 text-xs text-[#D1D5DB] whitespace-nowrap">
                        <span className="font-mono tabular-nums text-white">{client.cin}</span>
                        {client.licenseNumber && (
                          <>
                            <span aria-hidden="true" className="text-[#4B5563]">
                              {' '}
                              ·{' '}
                            </span>
                            <span className="font-mono tabular-nums text-[#8B92A5]">
                              Permis {client.licenseNumber}
                            </span>
                          </>
                        )}
                      </td>
                      <td className="py-4 px-4 text-right font-mono tabular-nums text-xs text-[#E5E7EB]">
                        {stats.count}
                      </td>
                      <td className="py-4 px-4 text-right font-mono tabular-nums font-semibold text-white whitespace-nowrap">
                        {formatCurrencyDH(stats.totalSpent)}
                      </td>
                      <td className="py-4 px-5 text-right whitespace-nowrap">
                        {confirmDeleteId === client.id ? (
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
                                void onDeleteClient(client.id);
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
                              onClick={() => openEditModal(client)}
                              aria-label={`Modifier ${client.fullName}`}
                              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#9CA3AF] hover:text-white hover:bg-white/5"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(client.id)}
                              aria-label={`Supprimer ${client.fullName}`}
                              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#9CA3AF] hover:text-[#F87171] hover:bg-white/5"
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

      {/* Add / Edit Client Modal */}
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
            aria-labelledby="client-modal-title"
            className="w-full sm:max-w-md bg-[#0F1218] border border-[#242936] rounded-t-3xl sm:rounded-2xl p-6"
          >
            <div className="flex items-center justify-between pb-4 mb-5 border-b border-[#1E222E]">
              <h2 id="client-modal-title" className="text-lg font-semibold text-white">
                {editingClient ? 'Modifier le client' : 'Ajouter un client'}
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
              <div>
                <label htmlFor="client-name" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                  Nom complet
                </label>
                <input
                  id="client-name"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="ex. Salma El Fassi"
                  required
                  className="w-full h-11 rounded-xl bg-[#161A24] border border-[#282E3D] px-3 text-sm text-white focus:outline-none focus:border-[#2A7FA5]"
                />
              </div>

              <div>
                <label htmlFor="client-phone" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                  Téléphone
                </label>
                <input
                  id="client-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="06 61 00 00 00"
                  required
                  className="w-full h-11 rounded-xl bg-[#161A24] border border-[#282E3D] px-3 text-sm font-mono text-white focus:outline-none focus:border-[#2A7FA5]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="client-cin" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                    CIN / Passeport
                  </label>
                  <input
                    id="client-cin"
                    type="text"
                    value={cin}
                    onChange={(e) => setCin(e.target.value)}
                    placeholder="BK123456"
                    required
                    className="w-full h-11 rounded-xl bg-[#161A24] border border-[#282E3D] px-3 text-sm font-mono text-white focus:outline-none focus:border-[#2A7FA5]"
                  />
                </div>
                <div>
                  <label htmlFor="client-license" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                    N° Permis
                  </label>
                  <input
                    id="client-license"
                    type="text"
                    value={licenseNumber}
                    onChange={(e) => setLicenseNumber(e.target.value)}
                    placeholder="14/982110"
                    className="w-full h-11 rounded-xl bg-[#161A24] border border-[#282E3D] px-3 text-sm font-mono text-white focus:outline-none focus:border-[#2A7FA5]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="client-notes" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                  Notes (optionnel)
                </label>
                <input
                  id="client-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Préférences, adresse..."
                  className="w-full h-11 rounded-xl bg-[#161A24] border border-[#282E3D] px-3 text-sm text-white placeholder:text-[#5B6375] focus:outline-none focus:border-[#2A7FA5]"
                />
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
                    : editingClient
                      ? 'Enregistrer'
                      : 'Ajouter le client'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
