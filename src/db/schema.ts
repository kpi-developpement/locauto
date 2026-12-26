import { relations } from 'drizzle-orm';
import { integer, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const cars = pgTable('cars', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  brand: text('brand').notNull(),
  model: text('model').notNull(),
  plate: text('plate').notNull(),
  year: integer('year').notNull(),
  fuel: text('fuel').notNull().default('Diesel'),
  dailyRate: integer('daily_rate').notNull(),
  color: text('color').notNull().default('#2A7FA5'),
  currentKm: integer('current_km').notNull().default(0),
  lastVidangeKm: integer('last_vidange_km').notNull().default(0),
  vidangeIntervalKm: integer('vidange_interval_km').notNull().default(10000),
  status: text('status').notNull().default('available'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const clients = pgTable('clients', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  fullName: text('full_name').notNull(),
  phone: text('phone').notNull(),
  cin: text('cin').notNull(),
  licenseNumber: text('license_number').notNull().default(''),
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const rentals = pgTable('rentals', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  carId: integer('car_id')
    .references(() => cars.id, { onDelete: 'cascade' })
    .notNull(),
  clientId: integer('client_id')
    .references(() => clients.id, { onDelete: 'cascade' })
    .notNull(),
  startDate: text('start_date').notNull(),
  endDate: text('end_date').notNull(),
  dailyRate: integer('daily_rate').notNull(),
  discount: integer('discount').notNull().default(0),
  deposit: integer('deposit').notNull().default(0),
  totalPrice: integer('total_price').notNull(),
  status: text('status').notNull().default('confirmed'),
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const vidanges = pgTable('vidanges', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  carId: integer('car_id')
    .references(() => cars.id, { onDelete: 'cascade' })
    .notNull(),
  performedDate: text('performed_date').notNull(),
  mileageKm: integer('mileage_km').notNull(),
  nextVidangeKm: integer('next_vidange_km').notNull(),
  cost: integer('cost').notNull().default(0),
  oilType: text('oil_type').notNull().default('5W-30 Synthétique'),
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  cars: many(cars),
  clients: many(clients),
  rentals: many(rentals),
  vidanges: many(vidanges),
}));

export const carsRelations = relations(cars, ({ one, many }) => ({
  owner: one(users, {
    fields: [cars.userId],
    references: [users.id],
  }),
  rentals: many(rentals),
  vidanges: many(vidanges),
}));

export const clientsRelations = relations(clients, ({ one, many }) => ({
  owner: one(users, {
    fields: [clients.userId],
    references: [users.id],
  }),
  rentals: many(rentals),
}));

export const rentalsRelations = relations(rentals, ({ one }) => ({
  owner: one(users, {
    fields: [rentals.userId],
    references: [users.id],
  }),
  car: one(cars, {
    fields: [rentals.carId],
    references: [cars.id],
  }),
  client: one(clients, {
    fields: [rentals.clientId],
    references: [clients.id],
  }),
}));

export const vidangesRelations = relations(vidanges, ({ one }) => ({
  owner: one(users, {
    fields: [vidanges.userId],
    references: [users.id],
  }),
  car: one(cars, {
    fields: [vidanges.carId],
    references: [cars.id],
  }),
}));
