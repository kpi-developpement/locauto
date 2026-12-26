import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  createCar,
  createClient,
  createRental,
  createVidange,
  deleteCar,
  deleteClient,
  deleteRental,
  deleteVidange,
  getOrCreateUser,
  getWorkspaceForUser,
  updateCar,
  updateClient,
  updateRental,
} from './src/db/queries.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function parsePositiveInt(value: unknown, fallback = 0): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.round(n);
}

function parseIdParam(raw: string | string[] | undefined): number | null {
  const str = Array.isArray(raw) ? raw[0] : raw;
  const id = Number(str);
  if (!Number.isInteger(id) || id <= 0) return null;
  return id;
}

async function resolveUser(req: AuthRequest) {
  const uid = req.user!.uid;
  const email = req.user!.email ?? '';
  const name = typeof req.user!.name === 'string' ? req.user!.name : '';
  const { user } = await getOrCreateUser(uid, email, name);
  return user;
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '1mb' }));

  // Authenticated Workspace bootstrap
  app.get('/api/workspace', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await resolveUser(req);
      const workspace = await getWorkspaceForUser(user.id);
      res.json(workspace);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Erreur serveur.';
      res.status(500).json({ error: message });
    }
  });

  // Cars CRUD
  app.post('/api/cars', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await resolveUser(req);
      const body = req.body ?? {};
      const brand = String(body.brand ?? '').trim();
      const model = String(body.model ?? '').trim();
      const plate = String(body.plate ?? '').trim();
      const dailyRate = parsePositiveInt(body.dailyRate, -1);

      if (!brand || !model || !plate || dailyRate <= 0) {
        res.status(400).json({ error: 'Marque, modèle, matricule et tarif journalier valides sont requis.' });
        return;
      }

      const car = await createCar(user.id, {
        brand,
        model,
        plate,
        year: parsePositiveInt(body.year, 2025) || 2025,
        fuel: String(body.fuel ?? 'Diesel').trim() || 'Diesel',
        dailyRate,
        color: String(body.color ?? '#2A7FA5').trim() || '#2A7FA5',
        currentKm: parsePositiveInt(body.currentKm, 0),
        lastVidangeKm: parsePositiveInt(body.lastVidangeKm, 0),
        vidangeIntervalKm: Math.max(1000, parsePositiveInt(body.vidangeIntervalKm, 10000)),
        status: body.status === 'maintenance' ? 'maintenance' : 'available',
      });
      res.status(201).json({ car });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Impossible d’ajouter le véhicule.';
      res.status(500).json({ error: message });
    }
  });

  app.put('/api/cars/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const carId = parseIdParam(req.params.id);
      if (!carId) {
        res.status(400).json({ error: 'Identifiant de véhicule invalide.' });
        return;
      }
      const user = await resolveUser(req);
      const body = req.body ?? {};
      const patch: Record<string, unknown> = {};

      if (body.brand !== undefined) patch.brand = String(body.brand).trim();
      if (body.model !== undefined) patch.model = String(body.model).trim();
      if (body.plate !== undefined) patch.plate = String(body.plate).trim();
      if (body.year !== undefined) patch.year = parsePositiveInt(body.year, 2025);
      if (body.fuel !== undefined) patch.fuel = String(body.fuel).trim();
      if (body.dailyRate !== undefined) patch.dailyRate = parsePositiveInt(body.dailyRate, 1);
      if (body.color !== undefined) patch.color = String(body.color).trim();
      if (body.currentKm !== undefined) patch.currentKm = parsePositiveInt(body.currentKm, 0);
      if (body.lastVidangeKm !== undefined) patch.lastVidangeKm = parsePositiveInt(body.lastVidangeKm, 0);
      if (body.vidangeIntervalKm !== undefined) {
        patch.vidangeIntervalKm = Math.max(1000, parsePositiveInt(body.vidangeIntervalKm, 10000));
      }
      if (body.status !== undefined) {
        patch.status = body.status === 'maintenance' ? 'maintenance' : 'available';
      }

      const car = await updateCar(user.id, carId, patch);
      if (!car) {
        res.status(404).json({ error: 'Véhicule introuvable.' });
        return;
      }
      res.json({ car });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Impossible de modifier le véhicule.';
      res.status(500).json({ error: message });
    }
  });

  app.delete('/api/cars/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const carId = parseIdParam(req.params.id);
      if (!carId) {
        res.status(400).json({ error: 'Identifiant de véhicule invalide.' });
        return;
      }
      const user = await resolveUser(req);
      const deleted = await deleteCar(user.id, carId);
      if (!deleted) {
        res.status(404).json({ error: 'Véhicule introuvable.' });
        return;
      }
      res.json({ deletedId: carId });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Impossible de supprimer le véhicule.';
      res.status(500).json({ error: message });
    }
  });

  // Clients CRUD
  app.post('/api/clients', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await resolveUser(req);
      const body = req.body ?? {};
      const fullName = String(body.fullName ?? '').trim();
      const phone = String(body.phone ?? '').trim();
      const cin = String(body.cin ?? '').trim();

      if (!fullName || !phone || !cin) {
        res.status(400).json({ error: 'Nom complet, téléphone et CIN sont requis.' });
        return;
      }

      const client = await createClient(user.id, {
        fullName,
        phone,
        cin,
        licenseNumber: String(body.licenseNumber ?? '').trim(),
        notes: String(body.notes ?? '').trim(),
      });
      res.status(201).json({ client });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Impossible d’ajouter le client.';
      res.status(500).json({ error: message });
    }
  });

  app.put('/api/clients/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const clientId = parseIdParam(req.params.id);
      if (!clientId) {
        res.status(400).json({ error: 'Identifiant client invalide.' });
        return;
      }
      const user = await resolveUser(req);
      const body = req.body ?? {};
      const client = await updateClient(user.id, clientId, {
        fullName: String(body.fullName ?? '').trim(),
        phone: String(body.phone ?? '').trim(),
        cin: String(body.cin ?? '').trim(),
        licenseNumber: String(body.licenseNumber ?? '').trim(),
        notes: String(body.notes ?? '').trim(),
      });
      if (!client) {
        res.status(404).json({ error: 'Client introuvable.' });
        return;
      }
      res.json({ client });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Impossible de modifier le client.';
      res.status(500).json({ error: message });
    }
  });

  app.delete('/api/clients/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const clientId = parseIdParam(req.params.id);
      if (!clientId) {
        res.status(400).json({ error: 'Identifiant client invalide.' });
        return;
      }
      const user = await resolveUser(req);
      const deleted = await deleteClient(user.id, clientId);
      if (!deleted) {
        res.status(404).json({ error: 'Client introuvable.' });
        return;
      }
      res.json({ deletedId: clientId });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Impossible de supprimer le client.';
      res.status(500).json({ error: message });
    }
  });

  // Rentals CRUD
  app.post('/api/rentals', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await resolveUser(req);
      const body = req.body ?? {};
      const carId = parsePositiveInt(body.carId, 0);
      const clientId = parsePositiveInt(body.clientId, 0);
      const startDate = String(body.startDate ?? '');
      const endDate = String(body.endDate ?? '');
      const dailyRate = parsePositiveInt(body.dailyRate, -1);

      if (!carId || !clientId || !ISO_DATE_RE.test(startDate) || !ISO_DATE_RE.test(endDate) || endDate < startDate || dailyRate <= 0) {
        res.status(400).json({ error: 'Véhicule, client, dates valides et tarif sont requis.' });
        return;
      }

      const rental = await createRental(user.id, {
        carId,
        clientId,
        startDate,
        endDate,
        dailyRate,
        discount: parsePositiveInt(body.discount, 0),
        deposit: parsePositiveInt(body.deposit, 0),
        status: ['confirmed', 'completed', 'cancelled'].includes(body.status) ? body.status : 'confirmed',
        notes: String(body.notes ?? '').trim(),
      });
      if (!rental) {
        res.status(404).json({ error: 'Véhicule ou client introuvable.' });
        return;
      }
      res.status(201).json({ rental });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Impossible de créer la location.';
      res.status(500).json({ error: message });
    }
  });

  app.put('/api/rentals/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const rentalId = parseIdParam(req.params.id);
      if (!rentalId) {
        res.status(400).json({ error: 'Identifiant location invalide.' });
        return;
      }
      const user = await resolveUser(req);
      const body = req.body ?? {};
      const startDate = String(body.startDate ?? '');
      const endDate = String(body.endDate ?? '');

      if (!ISO_DATE_RE.test(startDate) || !ISO_DATE_RE.test(endDate) || endDate < startDate) {
        res.status(400).json({ error: 'Dates de location invalides.' });
        return;
      }

      const rental = await updateRental(user.id, rentalId, {
        carId: parsePositiveInt(body.carId, 0),
        clientId: parsePositiveInt(body.clientId, 0),
        startDate,
        endDate,
        dailyRate: parsePositiveInt(body.dailyRate, 1),
        discount: parsePositiveInt(body.discount, 0),
        deposit: parsePositiveInt(body.deposit, 0),
        status: ['confirmed', 'completed', 'cancelled'].includes(body.status) ? body.status : 'confirmed',
        notes: String(body.notes ?? '').trim(),
      });
      if (!rental) {
        res.status(404).json({ error: 'Location introuvable.' });
        return;
      }
      res.json({ rental });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Impossible de modifier la location.';
      res.status(500).json({ error: message });
    }
  });

  app.delete('/api/rentals/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const rentalId = parseIdParam(req.params.id);
      if (!rentalId) {
        res.status(400).json({ error: 'Identifiant location invalide.' });
        return;
      }
      const user = await resolveUser(req);
      const deleted = await deleteRental(user.id, rentalId);
      if (!deleted) {
        res.status(404).json({ error: 'Location introuvable.' });
        return;
      }
      res.json({ deletedId: rentalId });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Impossible de supprimer la location.';
      res.status(500).json({ error: message });
    }
  });

  // Vidanges CRUD
  app.post('/api/vidanges', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await resolveUser(req);
      const body = req.body ?? {};
      const carId = parsePositiveInt(body.carId, 0);
      const performedDate = String(body.performedDate ?? '');
      const mileageKm = parsePositiveInt(body.mileageKm, -1);

      if (!carId || !ISO_DATE_RE.test(performedDate) || mileageKm < 0) {
        res.status(400).json({ error: 'Véhicule, date et kilométrage valides sont requis.' });
        return;
      }

      const result = await createVidange(user.id, {
        carId,
        performedDate,
        mileageKm,
        cost: parsePositiveInt(body.cost, 0),
        oilType: String(body.oilType ?? '5W-30 Synthétique').trim() || '5W-30 Synthétique',
        notes: String(body.notes ?? '').trim(),
      });
      if (!result) {
        res.status(404).json({ error: 'Véhicule introuvable.' });
        return;
      }
      res.status(201).json(result);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Impossible d’enregistrer la vidange.';
      res.status(500).json({ error: message });
    }
  });

  app.delete('/api/vidanges/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const vidangeId = parseIdParam(req.params.id);
      if (!vidangeId) {
        res.status(400).json({ error: 'Identifiant vidange invalide.' });
        return;
      }
      const user = await resolveUser(req);
      const deleted = await deleteVidange(user.id, vidangeId);
      if (!deleted) {
        res.status(404).json({ error: 'Entrée de vidange introuvable.' });
        return;
      }
      res.json({ deletedId: vidangeId });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Impossible de supprimer la vidange.';
      res.status(500).json({ error: message });
    }
  });

  // Vite dev middleware or production static assets
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LocAuto server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
