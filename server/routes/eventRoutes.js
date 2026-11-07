const express = require('express');
const router = express.Router();
const {
  createEvent,
  getEvents,
  getEventById,
  updateEvent,
  cancelEvent
} = require('../controllers/eventController');
const {
  registerForEvent,
  getEventAttendees
} = require('../controllers/registrationController');
const {
  authenticate,
  authorize,
  optionalAuth
} = require('../middleware/authMiddleware');

// Public / optional auth event listing and details
router.get('/', optionalAuth, getEvents);
router.get('/:id', optionalAuth, getEventById);

// Organizer / Admin event management
router.post('/', authenticate, authorize('organizer', 'admin'), createEvent);
router.put('/:id', authenticate, authorize('organizer', 'admin'), updateEvent);
router.delete('/:id', authenticate, authorize('organizer', 'admin'), cancelEvent);
router.patch('/:id/cancel', authenticate, authorize('organizer', 'admin'), cancelEvent);

// Student registration for an event (POST /api/events/:id/register)
router.post(
  '/:id/register',
  authenticate,
  authorize('student', 'admin'),
  registerForEvent
);

// Organizer view of attendees for an event (GET /api/events/:id/registrations)
router.get(
  '/:id/registrations',
  authenticate,
  authorize('organizer', 'admin'),
  getEventAttendees
);

module.exports = router;
