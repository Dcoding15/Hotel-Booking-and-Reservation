# Roomkey — Hotel Booking & Reservation (MERN)

Roomkey is a full-stack hotel discovery and reservation application. This replacement uses **only the MERN application stack** for the application itself: MongoDB, Express, React and Node.js. The previous Rust/Leptos/Axum workspace has been removed.

Customers can browse hotels, inspect rooms, check date availability, create reservations, pay through Razorpay, manage their bookings, save hotels, leave reviews and chat with support. Administrators can manage hotels, rooms, users, reservations, coupons, analytics and customer-support conversations.

## 1. Technology stack

| Layer | Technology | Responsibility |
|---|---|---|
| Database | MongoDB | Users, hotels, rooms, bookings, room-night holds, reviews, favourites, coupons and chat messages |
| ODM | Mongoose | MongoDB schemas, validation, indexes and queries |
| Backend | Node.js + Express | REST API, business rules, authentication and payment workflows |
| Frontend | React 19 + Vite 8 | Responsive single-page application |
| Routing | React Router | Public, customer and administrator pages |
| Authentication | JWT + bcryptjs | Bearer-token authentication and password hashing |
| Payments | Razorpay Node SDK + Checkout | Payment orders, signature verification, capture and refunds |
| Live support | Socket.IO | Authenticated real-time customer/admin messaging |

Redis and PostgreSQL are not used in this version. All application code is JavaScript; there is no Rust, TypeScript or WebAssembly layer.

## 2. Project structure

```text
Roomkey-MERN/
├── package.json                 # Root workspace scripts
├── README.md
├── .gitignore
├── server/
│   ├── .env.example
│   ├── package.json
│   └── src/
│       ├── server.js            # Express + HTTP + Socket.IO startup
│       ├── seed.js              # Admin account and sample hotel catalogue
│       ├── config/
│       │   └── db.js            # MongoDB connection
│       ├── middleware/
│       │   ├── auth.js          # JWT authentication and role guards
│       │   └── errorHandler.js  # API error responses
│       ├── models/
│       │   ├── User.js
│       │   ├── Hotel.js
│       │   ├── Room.js
│       │   ├── Booking.js
│       │   ├── BookingSlot.js  # Unique room + stay-date reservation slots
│       │   ├── Review.js
│       │   ├── Favorite.js
│       │   ├── Coupon.js
│       │   └── ChatMessage.js
│       ├── routes/
│       │   ├── auth.js
│       │   ├── catalog.js
│       │   ├── customer.js
│       │   ├── admin.js
│       │   ├── chat.js
│       │   └── webhooks.js
│       ├── services/
│       │   ├── bookingService.js # Availability, booking, payment and cancellation rules
│       │   └── razorpay.js       # Razorpay configuration and signature checks
│       └── sockets/
│           └── chatSocket.js     # Socket.IO authorization and message delivery
└── client/
    ├── index.html
    ├── package.json
    ├── vite.config.js            # Development API and Socket.IO proxies
    └── src/
        ├── main.jsx
        ├── App.jsx
        ├── styles.css
        ├── components/
        │   ├── Header.jsx
        │   ├── HotelCard.jsx
        │   ├── ProtectedRoute.jsx
        │   ├── SupportWidget.jsx
        │   └── SupportConsole.jsx
        ├── context/
        │   └── AuthContext.jsx
        ├── pages/
        │   ├── Home.jsx
        │   ├── HotelDetail.jsx
        │   ├── AuthPage.jsx
        │   ├── Bookings.jsx
        │   └── AdminDashboard.jsx
        └── services/
            └── api.js
```

## 3. How the application fits together

```text
Browser
  └── React + React Router (client/)
        ├── /                  Hotel discovery and search
        ├── /hotels/:hotelId   Hotel, rooms, reviews and reservation form
        ├── /bookings          Customer reservation history and payment
        └── /admin             Admin dashboard and support console
              │
              ├── REST requests (/api/*) ─────────┐
              └── Socket.IO (/socket.io) ────────┤
                                                  ▼
                                      Express + Node.js (server/)
                                        ├── JWT / role middleware
                                        ├── Route handlers
                                        ├── Booking service
                                        ├── Razorpay integration
                                        └── Socket.IO chat service
                                                  │
                                                  ▼
                                               MongoDB
                                        Mongoose models + indexes
```

### Booking lifecycle

1. A customer selects a hotel room and a check-in/check-out range.
2. The React frontend sends `POST /api/me/bookings`.
3. `bookingService.js` validates the dates, room and coupon.
4. The service inserts one `BookingSlot` document for each night of the stay. A unique MongoDB index on `{ roomId, stayDate }` prevents two active reservations from claiming the same room-night.
5. A pending booking is created with a configurable payment hold (`BOOKING_HOLD_MINUTES`, 15 minutes by default).
6. The customer requests a Razorpay order and completes Checkout.
7. The backend verifies the Checkout HMAC signature, checks the payment and captures it when it is authorized.
8. The booking becomes `confirmed`; the temporary expiry is removed from the booked-night slots.
9. Expired or cancelled pending reservations release their slots. A background cleanup runs every minute, with a MongoDB TTL index as an additional cleanup mechanism.

### Main data models

- **User:** customer or administrator identity, password hash and profile.
- **Hotel:** property details, city, image, amenities and publication status.
- **Room:** hotel reference, room type, capacity and nightly price in paise.
- **Booking:** customer and room references, date range, immutable hotel/room snapshots, payment and refund state.
- **BookingSlot:** one room reservation for one calendar night; unique compound index prevents overlapping room-night claims.
- **Review:** one review per customer per hotel.
- **Favorite:** saved hotel relationship, unique per customer/hotel.
- **Coupon:** percentage or flat-value discount, usage limits and expiry.
- **ChatMessage:** persisted support-chat conversation messages.

## 4. Setup and run locally

### Prerequisites

- Node.js 22.12 or newer (Node 26 LTS is recommended).
- npm.
- MongoDB Community Server running locally, or a MongoDB Atlas connection string.
- Razorpay test credentials for online checkout (optional for browsing and most local development).

### Step 1 — Install dependencies

Run from the project root:

```bash
npm install
```

### Step 2 — Configure the backend

Create the environment file:

```bash
cp server/.env.example server/.env
```

Update at least these values:

```env
PORT=4000
CLIENT_URL=http://localhost:5173
MONGODB_URI=mongodb://127.0.0.1:27017/roomkey
JWT_SECRET=use-a-long-random-secret-of-at-least-32-characters
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=use-a-unique-password-of-at-least-12-characters
```

Add Razorpay test credentials for checkout and refunds:

```env
RAZORPAY_KEY_ID=rzp_test_...
RAZORPAY_KEY_SECRET=...
RAZORPAY_WEBHOOK_SECRET=...
BOOKING_HOLD_MINUTES=15
```

Do not commit `server/.env` or real payment credentials.

### Step 3 — Seed the database

Make sure MongoDB is running, then from the project root:

```bash
npm run seed
```

The seed command creates or updates the administrator account and inserts three starter hotels and six rooms if the hotel collection is empty. It does not overwrite an existing hotel catalogue.

### Step 4 — Start the application

From the project root:

```bash
npm run dev
```

Open:

- React frontend: <http://localhost:5173>
- Express API health check: <http://localhost:4000/api/health>

The Vite development server proxies `/api` and `/socket.io` to the Express API.

### Step 5 — Administrator sign-in

Use the `ADMIN_EMAIL` and `ADMIN_PASSWORD` values configured in `server/.env` to sign in. The seed command sets the account role to `admin`.

## 5. API route map

All API routes are prefixed with `/api`.

| Area | Method | Route | Access |
|---|---|---|---|
| Auth | POST | `/auth/register` | Public |
| Auth | POST | `/auth/login` | Public |
| Auth | GET | `/auth/me` | Signed in |
| Catalogue | GET | `/hotels` | Public |
| Catalogue | GET | `/hotels/:hotelId` | Public |
| Catalogue | GET | `/hotels/:hotelId/reviews` | Public |
| Availability | GET | `/rooms/:roomId/booked` | Public |
| Customer | GET / POST | `/me/bookings` | Customer |
| Customer | POST | `/me/bookings/:id/order` | Customer |
| Customer | POST | `/me/bookings/:id/verify` | Customer |
| Customer | POST | `/me/bookings/:id/check-payment` | Customer |
| Customer | POST | `/me/bookings/:id/cancel` | Customer |
| Customer | GET | `/me/favorites` | Customer |
| Customer | POST | `/me/favorites/:hotelId` | Customer |
| Customer | POST | `/me/hotels/:hotelId/reviews` | Customer |
| Customer | POST | `/me/coupons/validate` | Customer |
| Admin | GET / POST | `/admin/hotels` | Admin |
| Admin | PUT / DELETE | `/admin/hotels/:id` | Admin |
| Admin | GET / POST | `/admin/hotels/:hotelId/rooms` | Admin |
| Admin | PUT / DELETE | `/admin/rooms/:id` | Admin |
| Admin | GET / POST | `/admin/users` | Admin |
| Admin | PUT / DELETE | `/admin/users/:id` | Admin |
| Admin | GET | `/admin/bookings` | Admin |
| Admin | POST | `/admin/bookings/:id/cancel` | Admin |
| Admin | GET | `/admin/analytics` | Admin |
| Admin | GET / POST | `/admin/coupons` | Admin |
| Admin | DELETE | `/admin/coupons/:id` | Admin |
| Support | GET | `/chat/me` | Customer |
| Support | GET | `/chat/threads` | Admin |
| Support | GET | `/chat/threads/:customerId` | Admin |
| Webhook | POST | `/webhooks/razorpay` | Razorpay signature |

Socket.IO uses the `/socket.io` endpoint. Clients authenticate the connection with the same JWT in the Socket.IO `auth.token` field.

## 6. Development notes and limitations

- **Fresh database:** this archive contains application source, not the original PostgreSQL data. The seed command creates a fresh MongoDB catalogue. There is no automated PostgreSQL-to-MongoDB data migration script.
- **Money representation:** fields ending in `Cents` retain the original project's naming, but values are INR paise (1 rupee = 100 paise), matching Razorpay's INR amount unit.
- **Room concurrency:** each stay night is protected by a unique `{ roomId, stayDate }` MongoDB index. This avoids relying on a check-then-insert overlap query alone.
- **Razorpay:** configure test keys and a webhook secret before testing payments. Never use client-side payment success alone as proof of payment; the API verifies the signature and payment record.
- **Refund policy:** administrator-triggered refunds are only allowed for confirmed bookings with a stored payment ID and more than seven days remaining before check-in. Customer accounts can cancel unpaid holds; paid cancellations are handled by support/admin.
- **Deployment:** build the React app with `npm run build`. Deploy `client/dist` as a static frontend and deploy the Express server separately. Configure `VITE_API_URL` and `VITE_SOCKET_URL` at frontend build time when the API is on a different origin; set `CLIENT_URL` on the server to the deployed frontend origin.
- **Testing:** source syntax has been checked. Install dependencies and run the local setup before accepting payments or deploying. Add integration tests around reservation races, payment retries, refunds, admin permissions and chat before production use.

## 7. Production build

```bash
npm run build
```

The output is written to `client/dist/`.

For a separately hosted frontend, create `client/.env.production` before building, for example:

```env
VITE_API_URL=https://api.example.com/api
VITE_SOCKET_URL=https://api.example.com
```

Set `CLIENT_URL=https://your-frontend.example.com` on the API server and configure the Razorpay webhook URL to `https://api.example.com/api/webhooks/razorpay`.
# Hotel-Booking-and-Reservation
# Hotel-Booking-and-Reservation
