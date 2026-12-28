import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import { connectDatabase } from './config/db.js';
import User from './models/User.js';
import Hotel from './models/Hotel.js';
import Room from './models/Room.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const hotelSeeds = [
  {
    name: 'Harbour Light Inn', city: 'Lisbon',
    description: 'A bright, relaxed city stay close to the waterfront, historic lanes and local cafés.',
    image: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=1400&q=85',
    amenities: ['Free Wi-Fi', 'Breakfast', 'City views', 'Airport shuttle'],
    rooms: [
      { name: 'Classic Queen', type: 'Classic', capacity: 2, pricePerNightCents: 890000, image: 'https://images.unsplash.com/photo-1611892440504-42a792e24d32?auto=format&fit=crop&w=1000&q=80' },
      { name: 'Harbour Suite', type: 'Suite', capacity: 3, pricePerNightCents: 1490000, image: 'https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=1000&q=80' }
    ]
  },
  {
    name: 'Juniper & Pine Lodge', city: 'Banff',
    description: 'A warm mountain lodge with generous rooms, quiet corners and easy access to the outdoors.',
    image: 'https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=1400&q=85',
    amenities: ['Mountain views', 'Restaurant', 'Parking', 'Spa'],
    rooms: [
      { name: 'Pine Room', type: 'Deluxe', capacity: 2, pricePerNightCents: 1250000, image: 'https://images.unsplash.com/photo-1611892440504-42a792e24d32?auto=format&fit=crop&w=1000&q=80' },
      { name: 'Alpine Family Suite', type: 'Family', capacity: 4, pricePerNightCents: 1890000, image: 'https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?auto=format&fit=crop&w=1000&q=80' }
    ]
  },
  {
    name: 'Kasbah Blue', city: 'Marrakesh',
    description: 'A peaceful riad-inspired retreat with a courtyard, thoughtful details and a central location.',
    image: 'https://images.unsplash.com/photo-1571896349842-33c89424de2d?auto=format&fit=crop&w=1400&q=85',
    amenities: ['Courtyard pool', 'Breakfast', 'Terrace', 'Airport transfer'],
    rooms: [
      { name: 'Courtyard Double', type: 'Classic', capacity: 2, pricePerNightCents: 760000, image: 'https://images.unsplash.com/photo-1591088398332-8a7791972843?auto=format&fit=crop&w=1000&q=80' },
      { name: 'Terrace Suite', type: 'Suite', capacity: 3, pricePerNightCents: 1320000, image: 'https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?auto=format&fit=crop&w=1000&q=80' }
    ]
  }
];

async function seed() {
  await connectDatabase();
  const adminEmail = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const adminPassword = String(process.env.ADMIN_PASSWORD || '');
  if (!adminEmail || adminPassword.length < 12) {
    throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (at least 12 characters) in server/.env before seeding.');
  }
  await User.findOneAndUpdate(
    { email: adminEmail },
    { $set: { name: 'Roomkey Administrator', role: 'admin', passwordHash: await bcrypt.hash(adminPassword, 12) } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  if (await Hotel.countDocuments() === 0) {
    for (const hotelData of hotelSeeds) {
      const { rooms, ...hotelInput } = hotelData;
      const hotel = await Hotel.create(hotelInput);
      await Room.insertMany(rooms.map((room) => ({ ...room, hotelId: hotel._id })));
    }
    console.log('Inserted 3 starter hotels and 6 rooms.');
  } else {
    console.log('Hotel catalogue already contains data; skipping hotel seeding.');
  }
  console.log(`Admin account ready: ${adminEmail}`);
  process.exit(0);
}

seed().catch((error) => {
  console.error('Seed failed:', error);
  process.exit(1);
});
