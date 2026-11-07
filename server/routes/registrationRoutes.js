const express = require('express');
const router = express.Router();
const {
  getMyRegistrations,
  cancelRegistration
} = require('../controllers/registrationController');
const {
  authenticate,
  authorize
} = require('../middleware/authMiddleware');

// View own registrations (GET /api/registrations/my)
router.get('/my', authenticate, authorize('student', 'admin'), getMyRegistrations);

// Cancel a registration (DELETE /api/registrations/:id)
router.delete('/:id', authenticate, cancelRegistration);

module.exports = router;
