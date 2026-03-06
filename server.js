const express = require('express');
const app = express();
const PORT = 3000;

app.use(express.json());

const ROWS = ['A', 'B', 'C'];
const SEATS_PER_ROW = 10;
const allSeats = [];
for (const row of ROWS) {
  for (let s = 1; s <= SEATS_PER_ROW; s++) {
    allSeats.push(row + s);
  }
}

const bookings = [];
let bookingId = 1;

function takenSeats() {
  const out = [];
  for (const b of bookings) {
    for (const seat of b.seats) out.push(seat);
  }
  return out;
}

function okMobile(num) {
  if (num === undefined || num === null) return false;
  const s = String(num).trim();
  if (s.length !== 10) return false;
  return /^\d{10}$/.test(s);
}

app.get('/api/info', (req, res) => {
  res.status(200).json({
    venue: 'Starplex Screen 1',
    totalSeats: allSeats.length,
    available: allSeats.length - takenSeats().length,
    endpoints: {
      'POST /api/book': 'Book tickets (body: mobile, seats[]; max 10 per request)',
      'GET /api/my-seats?mobile=XXXXXXXXXX': 'List your seats by mobile',
      'GET /api/bookings': 'List all bookings',
      'GET /api/bookings/:id': 'Get one booking by id',
      'DELETE /api/bookings/:id': 'Cancel a booking by id',
      'GET /api/availability': 'See which seats are free',
    },
  });
});

app.use(express.static('public'));

app.get('/api/availability', (req, res) => {
  const taken = takenSeats();
  const available = allSeats.filter((s) => !taken.includes(s));
  res.status(200).json({
    available,
    taken,
    total: allSeats.length,
    left: available.length,
  });
});

app.post('/api/book', (req, res) => {
  const body = req.body;
  if (!body || typeof body !== 'object') {
    return res.status(400).json({ success: false, error: 'Send JSON with mobile and seats array.' });
  }

  const mobile = body.mobile;
  if (!okMobile(mobile)) {
    return res.status(400).json({
      success: false,
      error: 'Valid 10-digit mobile number is required.',
    });
  }

  let seats = body.seats;
  if (!Array.isArray(seats)) {
    return res.status(400).json({ success: false, error: 'seats must be an array (e.g. ["A1","A2"]).' });
  }
  seats = [...new Set(seats.map((s) => String(s).trim().toUpperCase()).filter(Boolean))];

  if (seats.length === 0) {
    return res.status(400).json({ success: false, error: 'Pick at least one seat.' });
  }
  if (seats.length > 10) {
    return res.status(400).json({
      success: false,
      error: 'You can book at most 10 seats in one go.',
    });
  }

  const taken = takenSeats();

  if (taken.length === allSeats.length) {
    return res.status(409).json({
      success: false,
      error: 'Houseful. No seats available. Try the next show!',
    });
  }

  const alreadyTaken = seats.filter((s) => taken.includes(s));
  if (alreadyTaken.length > 0) {
    return res.status(409).json({
      success: false,
      error: 'Some seats are already booked.',
      booked: alreadyTaken,
    });
  }

  const invalid = seats.filter((s) => !allSeats.includes(s));
  if (invalid.length > 0) {
    return res.status(400).json({
      success: false,
      error: 'Invalid seat(s). Use row A/B/C and number 1–10 (e.g. A1, B5, C10).',
      invalid,
    });
  }

  const booking = {
    id: bookingId++,
    mobile: String(mobile).trim(),
    seats,
    bookedAt: new Date().toISOString(),
  };
  bookings.push(booking);

  res.status(201).json({
    success: true,
    message: 'Tickets booked. Enjoy the show!',
    booking: { id: booking.id, seats: booking.seats, bookedAt: booking.bookedAt },
  });
});

app.get('/api/bookings', (req, res) => {
  res.status(200).json({
    success: true,
    total: bookings.length,
    bookings: bookings.map((b) => ({ id: b.id, seats: b.seats, bookedAt: b.bookedAt })),
  });
});

app.get('/api/bookings/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (Number.isNaN(id) || id < 1) {
    return res.status(400).json({ success: false, error: 'Booking id must be a positive number.' });
  }
  const booking = bookings.find((b) => b.id === id);
  if (!booking) {
    return res.status(404).json({ success: false, error: 'Booking not found.' });
  }
  res.status(200).json({
    success: true,
    booking: { id: booking.id, mobile: booking.mobile, seats: booking.seats, bookedAt: booking.bookedAt },
  });
});

app.get('/api/my-seats', (req, res) => {
  const mobile = req.query.mobile;
  if (!okMobile(mobile)) {
    return res.status(400).json({
      success: false,
      error: 'Provide a valid 10-digit mobile in query: ?mobile=9876543210',
    });
  }

  const myBookings = bookings.filter((b) => b.mobile === String(mobile).trim());
  const allMySeats = [];
  for (const b of myBookings) {
    for (const s of b.seats) allMySeats.push(s);
  }

  res.status(200).json({
    success: true,
    mobile: String(mobile).trim(),
    seats: allMySeats,
    bookings: myBookings.map((b) => ({ id: b.id, seats: b.seats, bookedAt: b.bookedAt })),
  });
});

app.delete('/api/bookings/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (Number.isNaN(id) || id < 1) {
    return res.status(400).json({ success: false, error: 'Booking id must be a positive number.' });
  }

  const idx = bookings.findIndex((b) => b.id === id);
  if (idx === -1) {
    return res.status(404).json({ success: false, error: 'Booking not found. Maybe already cancelled?' });
  }

  const cancelled = bookings.splice(idx, 1)[0];
  res.status(200).json({
    success: true,
    message: 'Booking cancelled.',
    cancelled: { id: cancelled.id, seats: cancelled.seats },
  });
});

app.use((req, res) => {
  res.status(404).json({ success: false, error: 'Route not found.' });
});

app.listen(PORT, () => {
  console.log('Starplex booking API on http://localhost:' + PORT);
});
