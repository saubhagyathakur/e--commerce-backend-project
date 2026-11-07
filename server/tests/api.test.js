const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../app');
const User = require('../models/User');
const Event = require('../models/Event');
const Registration = require('../models/Registration');

const TEST_DB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/college_events_test_suite';

jest.setTimeout(30000);

let studentToken, organizer1Token, organizer2Token, adminToken;
let studentUser, organizer1User, organizer2User, adminUser;
let testEventId, fullEventId, deadlinePassedEventId;

beforeAll(async () => {
  await mongoose.connect(TEST_DB_URI, {
    driverInfo: { name: 'nodejs', version: process.version },
    serverSelectionTimeoutMS: 10000
  });
  await Promise.all([
    User.deleteMany({}),
    Event.deleteMany({}),
    Registration.deleteMany({})
  ]);

  // Create Student
  const studentRes = await request(app)
    .post('/api/auth/register')
    .send({
      name: 'Test Student',
      email: 'student@test.edu',
      password: 'password123',
      role: 'student',
      studentId: 'ST-001'
    });
  studentToken = studentRes.body.token;
  studentUser = studentRes.body.user;

  // Create Organizer 1
  const org1Res = await request(app)
    .post('/api/auth/register')
    .send({
      name: 'Organizer One',
      email: 'org1@test.edu',
      password: 'password123',
      role: 'organizer'
    });
  organizer1Token = org1Res.body.token;
  organizer1User = org1Res.body.user;

  // Create Organizer 2
  const org2Res = await request(app)
    .post('/api/auth/register')
    .send({
      name: 'Organizer Two',
      email: 'org2@test.edu',
      password: 'password123',
      role: 'organizer'
    });
  organizer2Token = org2Res.body.token;
  organizer2User = org2Res.body.user;

  // Create Admin
  const adminRes = await request(app)
    .post('/api/auth/register')
    .send({
      name: 'Test Admin',
      email: 'admin@test.edu',
      password: 'password123',
      role: 'admin'
    });
  adminToken = adminRes.body.token;
  adminUser = adminRes.body.user;
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.connection.close();
});

describe('1. Authentication and Roles (Req #1-5)', () => {
  test('should login registered student and return JWT token', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'student@test.edu',
        password: 'password123'
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.token).toBeDefined();
    expect(res.body.user.role).toBe('student');
  });

  test('should reject login with incorrect password', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'student@test.edu',
        password: 'wrongpassword'
      });

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  test('should reject registration with duplicate email (Req #27)', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Another Student',
        email: 'student@test.edu',
        password: 'password123',
        role: 'student'
      });

    expect(res.status).toBe(409);
    expect(res.body.message).toContain('already exists');
  });

  test('should return current user profile via /api/auth/me', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${studentToken}`);

    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe('student@test.edu');
  });
});

describe('2. Event Creation & Management (Req #6-11, 25-26)', () => {
  test('students should NOT be authorized to create events (Req #11)', async () => {
    const res = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        title: 'Unauthorized Event',
        description: 'Should fail',
        category: 'Technology',
        venue: 'Room 101',
        date: new Date(Date.now() + 86400000 * 5),
        registrationDeadline: new Date(Date.now() + 86400000 * 3),
        maxCapacity: 30
      });

    expect(res.status).toBe(403);
  });

  test('organizer should successfully create an event (Req #7)', async () => {
    const res = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${organizer1Token}`)
      .send({
        title: 'Cloud & AI Summit',
        description: 'Hands on cloud and AI architecture',
        category: 'Technology',
        venue: 'Auditorium 1',
        date: new Date(Date.now() + 86400000 * 10),
        registrationDeadline: new Date(Date.now() + 86400000 * 7),
        maxCapacity: 50
      });

    expect(res.status).toBe(201);
    expect(res.body.event.title).toBe('Cloud & AI Summit');
    expect(res.body.event.maxCapacity).toBe(50);
    expect(res.body.event.registeredCount).toBe(0);
    testEventId = res.body.event._id;
  });

  test('should reject event creation if deadline is after event date (Req #26)', async () => {
    const res = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${organizer1Token}`)
      .send({
        title: 'Invalid Date Event',
        description: 'Deadline after date',
        category: 'Technology',
        venue: 'Auditorium 1',
        date: new Date(Date.now() + 86400000 * 5),
        registrationDeadline: new Date(Date.now() + 86400000 * 8), // After event date!
        maxCapacity: 50
      });

    expect(res.status).toBe(400);
    expect(res.body.message).toContain('deadline cannot be after');
  });

  test('should reject event creation if capacity is not positive (Req #26)', async () => {
    const res = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${organizer1Token}`)
      .send({
        title: 'Invalid Capacity Event',
        description: 'Negative capacity',
        category: 'Technology',
        venue: 'Auditorium 1',
        date: new Date(Date.now() + 86400000 * 5),
        registrationDeadline: new Date(Date.now() + 86400000 * 2),
        maxCapacity: 0
      });

    expect(res.status).toBe(400);
    expect(res.body.message).toContain('positive integer');
  });

  test('organizer cannot update an event created by another organizer (Req #25)', async () => {
    const res = await request(app)
      .put(`/api/events/${testEventId}`)
      .set('Authorization', `Bearer ${organizer2Token}`)
      .send({
        title: 'Hijacked Event Title'
      });

    expect(res.status).toBe(403);
    expect(res.body.message).toContain('not authorized');
  });

  test('admin CAN update an event created by any organizer (Req #25)', async () => {
    const res = await request(app)
      .put(`/api/events/${testEventId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Cloud & AI Summit (Admin Verified)'
      });

    expect(res.status).toBe(200);
    expect(res.body.event.title).toBe('Cloud & AI Summit (Admin Verified)');
  });

  test('create full capacity event & deadline passed event for edge case testing', async () => {
    // 1-capacity event
    const fullRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${organizer1Token}`)
      .send({
        title: 'Tiny Workshop (1 Seat)',
        description: 'Single seat event',
        category: 'Workshop',
        venue: 'Room 5',
        date: new Date(Date.now() + 86400000 * 10),
        registrationDeadline: new Date(Date.now() + 86400000 * 8),
        maxCapacity: 1
      });
    fullEventId = fullRes.body.event._id;

    // Past deadline event
    const dlRes = await Event.create({
      title: 'Expired Registration Event',
      description: 'Deadline in past',
      category: 'Academic',
      venue: 'Room 10',
      date: new Date(Date.now() + 86400000 * 5),
      registrationDeadline: new Date(Date.now() - 86400000 * 1), // Yesterday
      maxCapacity: 20,
      registeredCount: 0,
      createdBy: organizer1User.id
    });
    deadlinePassedEventId = dlRes._id;
  });
});

describe('3. Event Search & Listing (Req #9-10)', () => {
  test('should list events with filters and search by title (Req #10)', async () => {
    const res = await request(app)
      .get('/api/events')
      .query({ search: 'Summit' });

    expect(res.status).toBe(200);
    expect(res.body.events.length).toBeGreaterThanOrEqual(1);
    expect(res.body.events[0].title).toContain('Summit');
  });

  test('should filter events by category (Req #10)', async () => {
    const res = await request(app)
      .get('/api/events')
      .query({ category: 'Workshop' });

    expect(res.status).toBe(200);
    expect(res.body.events.every((e) => e.category === 'Workshop')).toBe(true);
  });

  test('should filter upcoming events (Req #9)', async () => {
    const res = await request(app)
      .get('/api/events')
      .query({ timeframe: 'upcoming' });

    expect(res.status).toBe(200);
    expect(res.body.events.length).toBeGreaterThan(0);
  });

  test('should return 400 for invalid event ID (Req #27)', async () => {
    const res = await request(app).get('/api/events/invalid-id-12345');
    expect(res.status).toBe(400);
    expect(res.body.message).toContain('Invalid event ID');
  });

  test('should return 404 for non-existent valid ObjectId (Req #27)', async () => {
    const fakeId = new mongoose.Types.ObjectId();
    const res = await request(app).get(`/api/events/${fakeId}`);
    expect(res.status).toBe(404);
  });
});

describe('4. Event Registration & Constraints (Req #12-17, 24, 27)', () => {
  let registrationId;

  test('student can successfully register for an upcoming event (Req #13)', async () => {
    const res = await request(app)
      .post(`/api/events/${testEventId}/register`)
      .set('Authorization', `Bearer ${studentToken}`);

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.event.registeredCount).toBe(1);
    expect(res.body.event.availableSeats).toBe(49);
    registrationId = res.body.registration.id;
  });

  test('prevent duplicate registrations for the same event (Req #14, 27)', async () => {
    const res = await request(app)
      .post(`/api/events/${testEventId}/register`)
      .set('Authorization', `Bearer ${studentToken}`);

    expect(res.status).toBe(409);
    expect(res.body.message).toContain('already registered');
  });

  test('reject registration after the deadline (Req #15, 27)', async () => {
    const res = await request(app)
      .post(`/api/events/${deadlinePassedEventId}/register`)
      .set('Authorization', `Bearer ${studentToken}`);

    expect(res.status).toBe(400);
    expect(res.body.message).toContain('Registration deadline passed');
  });

  test('fill the 1-capacity event and prevent further registrations when full (Req #16, 27)', async () => {
    // 1st registration should succeed
    const firstRes = await request(app)
      .post(`/api/events/${fullEventId}/register`)
      .set('Authorization', `Bearer ${studentToken}`);
    expect(firstRes.status).toBe(201);

    // Create a second student
    const student2Res = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Second Student',
        email: 'student2@test.edu',
        password: 'password123',
        role: 'student'
      });
    const secondStudentToken = student2Res.body.token;

    // 2nd registration should fail because event is full
    const secondRes = await request(app)
      .post(`/api/events/${fullEventId}/register`)
      .set('Authorization', `Bearer ${secondStudentToken}`);

    expect(secondRes.status).toBe(409);
    expect(secondRes.body.message).toContain('Event is full');
  });

  test('student can view only their own registrations (Req #24)', async () => {
    const res = await request(app)
      .get('/api/registrations/my')
      .set('Authorization', `Bearer ${studentToken}`);

    expect(res.status).toBe(200);
    expect(res.body.registrations.length).toBeGreaterThanOrEqual(1);
    expect(res.body.stats).toBeDefined();
    expect(res.body.stats.registeredEvents).toBeGreaterThanOrEqual(1);
  });

  test('student can cancel their registration and restore seat (Req #17)', async () => {
    const res = await request(app)
      .delete(`/api/registrations/${registrationId}`)
      .set('Authorization', `Bearer ${studentToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.message).toContain('cancelled successfully');

    // Verify seat is released on event
    const eventRes = await request(app).get(`/api/events/${testEventId}`);
    expect(eventRes.body.event.registeredCount).toBe(0);
    expect(eventRes.body.event.availableSeats).toBe(50);
  });
});

describe('5. Organizer Dashboard & Attendees (Req #18-22)', () => {
  let regIdForAttendeeTest;

  beforeAll(async () => {
    // Student re-registers for testEventId
    const res = await request(app)
      .post(`/api/events/${testEventId}/register`)
      .set('Authorization', `Bearer ${studentToken}`);
    regIdForAttendeeTest = res.body.registration.id;
  });

  test('organizer can retrieve attendee list for their event (Req #19-21)', async () => {
    const res = await request(app)
      .get(`/api/events/${testEventId}/registrations`)
      .set('Authorization', `Bearer ${organizer1Token}`);

    expect(res.status).toBe(200);
    expect(res.body.stats.totalRegistrations).toBeGreaterThanOrEqual(1);
    expect(res.body.stats.availableSeats).toBeDefined();
    expect(res.body.stats.registrationStatus).toBeDefined();
    expect(res.body.registrations.length).toBeGreaterThanOrEqual(1);
  });

  test('search registered students by name or email (Req #22)', async () => {
    const res = await request(app)
      .get(`/api/events/${testEventId}/registrations`)
      .set('Authorization', `Bearer ${organizer1Token}`)
      .query({ search: 'student@test.edu' });

    expect(res.status).toBe(200);
    expect(res.body.registrations.length).toBe(1);
    expect(res.body.registrations[0].student.email).toBe('student@test.edu');
  });

  test('organizer CANNOT view attendees of another organizers event (Req #25)', async () => {
    const res = await request(app)
      .get(`/api/events/${testEventId}/registrations`)
      .set('Authorization', `Bearer ${organizer2Token}`);

    expect(res.status).toBe(403);
    expect(res.body.message).toContain('not authorized to view attendee');
  });

  test('organizer dashboard overview returns correct aggregated metrics', async () => {
    const res = await request(app)
      .get('/api/dashboard/organizer')
      .set('Authorization', `Bearer ${organizer1Token}`);

    expect(res.status).toBe(200);
    expect(res.body.stats.totalEvents).toBeGreaterThanOrEqual(1);
    expect(res.body.stats.averageOccupancyRate).toBeDefined();
  });
});
