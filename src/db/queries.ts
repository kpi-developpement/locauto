import { and, asc, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import { cars, clients, rentals, users, vidanges } from './schema.ts';
import { createInitialSeedData } from '../data/seedData.ts';
import { calculateRentalEstimate } from '../utils/rentalLogic.ts';

function wrapDbError(context: string, error: unknown): never {
  console.error(`Database error (${context}):`, error);
  throw new Error('Erreur lors de la communication avec la base de données.', { cause: error });
}

export async function getOrCreateUser(uid: string, email: string, displayName = '') {
  try {
    const existing = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (existing.length > 0) {
      const updated = await db
        .update(users)
        .set({ email, displayName: displayName || existing[0].displayName })
        .where(eq(users.id, existing[0].id))
        .returning();
      return { user: updated[0], isNew: false };
    }

    const inserted = await db
      .insert(users)
      .values({ uid, email, displayName })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email, displayName },
      })
      .returning();

    const user = inserted[0];
    const carCount = await db
      .select({ id: cars.id })
      .from(cars)
      .where(eq(cars.userId, user.id))
      .limit(1);

    if (carCount.length === 0) {
      await seedUserWorkspace(user.id);
    }

    return { user, isNew: carCount.length === 0 };
  } catch (error) {
    wrapDbError('getOrCreateUser', error);
  }
}

async function seedUserWorkspace(userId: number) {
  const seed = createInitialSeedData();
  const carIdMap = new Map<number, number>();
  const clientIdMap = new Map<number, number>();

  for (const c of seed.cars) {
    const [inserted] = await db
      .insert(cars)
      .values({
        userId,
        brand: c.brand,
        model: c.model,
        plate: c.plate,
        year: c.year,
        fuel: c.fuel,
        dailyRate: c.dailyRate,
        color: c.color,
        currentKm: c.currentKm,
        lastVidangeKm: c.lastVidangeKm,
        vidangeIntervalKm: c.vidangeIntervalKm,
        status: c.status,
      })
      .returning();
    carIdMap.set(c.id, inserted.id);
  }

  for (const cl of seed.clients) {
    const [inserted] = await db
      .insert(clients)
      .values({
        userId,
        fullName: cl.fullName,
        phone: cl.phone,
        cin: cl.cin,
        licenseNumber: cl.licenseNumber,
        notes: cl.notes,
      })
      .returning();
    clientIdMap.set(cl.id, inserted.id);
  }

  for (const r of seed.rentals) {
    const mappedCarId = carIdMap.get(r.carId);
    const mappedClientId = clientIdMap.get(r.clientId);
    if (!mappedCarId || !mappedClientId) continue;
    await db.insert(rentals).values({
      userId,
      carId: mappedCarId,
      clientId: mappedClientId,
      startDate: r.startDate,
      endDate: r.endDate,
      dailyRate: r.dailyRate,
      discount: r.discount,
      deposit: r.deposit,
      totalPrice: r.totalPrice,
      status: r.status,
      notes: r.notes,
    });
  }

  for (const v of seed.vidanges) {
    const mappedCarId = carIdMap.get(v.carId);
    if (!mappedCarId) continue;
    await db.insert(vidanges).values({
      userId,
      carId: mappedCarId,
      performedDate: v.performedDate,
      mileageKm: v.mileageKm,
      nextVidangeKm: v.nextVidangeKm,
      cost: v.cost,
      oilType: v.oilType,
      notes: v.notes,
    });
  }
}

export async function getWorkspaceForUser(userId: number) {
  try {
    const [carRows, clientRows, rentalRows, vidangeRows] = await Promise.all([
      db.select().from(cars).where(eq(cars.userId, userId)).orderBy(asc(cars.id)),
      db.select().from(clients).where(eq(clients.userId, userId)).orderBy(asc(clients.fullName)),
      db.select().from(rentals).where(eq(rentals.userId, userId)).orderBy(desc(rentals.startDate)),
      db.select().from(vidanges).where(eq(vidanges.userId, userId)).orderBy(desc(vidanges.performedDate)),
    ]);

    return {
      cars: carRows,
      clients: clientRows,
      rentals: rentalRows,
      vidanges: vidangeRows,
    };
  } catch (error) {
    wrapDbError('getWorkspaceForUser', error);
  }
}

export interface CarInput {
  brand: string;
  model: string;
  plate: string;
  year: number;
  fuel: string;
  dailyRate: number;
  color: string;
  currentKm: number;
  lastVidangeKm: number;
  vidangeIntervalKm: number;
  status: string;
}

export async function createCar(userId: number, data: CarInput) {
  try {
    const [row] = await db
      .insert(cars)
      .values({ userId, ...data })
      .returning();
    return row;
  } catch (error) {
    wrapDbError('createCar', error);
  }
}

export async function updateCar(userId: number, carId: number, data: Partial<CarInput>) {
  try {
    const [row] = await db
      .update(cars)
      .set(data)
      .where(and(eq(cars.id, carId), eq(cars.userId, userId)))
      .returning();
    return row ?? null;
  } catch (error) {
    wrapDbError('updateCar', error);
  }
}

export async function deleteCar(userId: number, carId: number) {
  try {
    const [row] = await db
      .delete(cars)
      .where(and(eq(cars.id, carId), eq(cars.userId, userId)))
      .returning();
    return row ?? null;
  } catch (error) {
    wrapDbError('deleteCar', error);
  }
}

export interface ClientInput {
  fullName: string;
  phone: string;
  cin: string;
  licenseNumber: string;
  notes: string;
}

export async function createClient(userId: number, data: ClientInput) {
  try {
    const [row] = await db
      .insert(clients)
      .values({ userId, ...data })
      .returning();
    return row;
  } catch (error) {
    wrapDbError('createClient', error);
  }
}

export async function updateClient(userId: number, clientId: number, data: Partial<ClientInput>) {
  try {
    const [row] = await db
      .update(clients)
      .set(data)
      .where(and(eq(clients.id, clientId), eq(clients.userId, userId)))
      .returning();
    return row ?? null;
  } catch (error) {
    wrapDbError('updateClient', error);
  }
}

export async function deleteClient(userId: number, clientId: number) {
  try {
    const [row] = await db
      .delete(clients)
      .where(and(eq(clients.id, clientId), eq(clients.userId, userId)))
      .returning();
    return row ?? null;
  } catch (error) {
    wrapDbError('deleteClient', error);
  }
}

export interface RentalInput {
  carId: number;
  clientId: number;
  startDate: string;
  endDate: string;
  dailyRate: number;
  discount: number;
  deposit: number;
  status: string;
  notes: string;
}

export async function createRental(userId: number, data: RentalInput) {
  try {
    const [carRow] = await db
      .select()
      .from(cars)
      .where(and(eq(cars.id, data.carId), eq(cars.userId, userId)))
      .limit(1);
    const [clientRow] = await db
      .select()
      .from(clients)
      .where(and(eq(clients.id, data.clientId), eq(clients.userId, userId)))
      .limit(1);

    if (!carRow || !clientRow) {
      return null;
    }

    const est = calculateRentalEstimate(data.dailyRate, data.startDate, data.endDate, data.discount);
    const [row] = await db
      .insert(rentals)
      .values({
        userId,
        carId: data.carId,
        clientId: data.clientId,
        startDate: data.startDate,
        endDate: data.endDate,
        dailyRate: data.dailyRate,
        discount: est.discount,
        deposit: data.deposit,
        totalPrice: est.totalPrice,
        status: data.status || 'confirmed',
        notes: data.notes || '',
      })
      .returning();
    return row;
  } catch (error) {
    wrapDbError('createRental', error);
  }
}

export async function updateRental(userId: number, rentalId: number, data: RentalInput) {
  try {
    const est = calculateRentalEstimate(data.dailyRate, data.startDate, data.endDate, data.discount);
    const [row] = await db
      .update(rentals)
      .set({
        carId: data.carId,
        clientId: data.clientId,
        startDate: data.startDate,
        endDate: data.endDate,
        dailyRate: data.dailyRate,
        discount: est.discount,
        deposit: data.deposit,
        totalPrice: est.totalPrice,
        status: data.status || 'confirmed',
        notes: data.notes || '',
      })
      .where(and(eq(rentals.id, rentalId), eq(rentals.userId, userId)))
      .returning();
    return row ?? null;
  } catch (error) {
    wrapDbError('updateRental', error);
  }
}

export async function deleteRental(userId: number, rentalId: number) {
  try {
    const [row] = await db
      .delete(rentals)
      .where(and(eq(rentals.id, rentalId), eq(rentals.userId, userId)))
      .returning();
    return row ?? null;
  } catch (error) {
    wrapDbError('deleteRental', error);
  }
}

export interface VidangeInput {
  carId: number;
  performedDate: string;
  mileageKm: number;
  cost: number;
  oilType: string;
  notes: string;
}

export async function createVidange(userId: number, data: VidangeInput) {
  try {
    const [carRow] = await db
      .select()
      .from(cars)
      .where(and(eq(cars.id, data.carId), eq(cars.userId, userId)))
      .limit(1);
    if (!carRow) return null;

    const interval = carRow.vidangeIntervalKm || 10000;
    const nextVidangeKm = data.mileageKm + interval;
    const updatedCurrentKm = Math.max(carRow.currentKm, data.mileageKm);

    const [vidangeRow] = await db
      .insert(vidanges)
      .values({
        userId,
        carId: data.carId,
        performedDate: data.performedDate,
        mileageKm: data.mileageKm,
        nextVidangeKm,
        cost: data.cost,
        oilType: data.oilType,
        notes: data.notes,
      })
      .returning();

    const [updatedCar] = await db
      .update(cars)
      .set({
        lastVidangeKm: data.mileageKm,
        currentKm: updatedCurrentKm,
      })
      .where(and(eq(cars.id, data.carId), eq(cars.userId, userId)))
      .returning();

    return { vidange: vidangeRow, car: updatedCar };
  } catch (error) {
    wrapDbError('createVidange', error);
  }
}

export async function deleteVidange(userId: number, vidangeId: number) {
  try {
    const [row] = await db
      .delete(vidanges)
      .where(and(eq(vidanges.id, vidangeId), eq(vidanges.userId, userId)))
      .returning();
    return row ?? null;
  } catch (error) {
    wrapDbError('deleteVidange', error);
  }
}
