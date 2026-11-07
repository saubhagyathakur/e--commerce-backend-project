const express = require('express');
const router = express.Router();
const {
  getOrganizerDashboard,
  getStudentDashboard
} = require('../controllers/dashboardController');
const {
  authenticate,
  authorize
} = require('../middleware/authMiddleware');

router.get('/organizer', authenticate, authorize('organizer', 'admin'), getOrganizerDashboard);
router.get('/student', authenticate, authorize('student', 'admin'), getStudentDashboard);

module.exports = router;
