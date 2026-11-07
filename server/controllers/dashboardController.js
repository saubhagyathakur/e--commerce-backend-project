const Event = require('../models/Event');
const Registration = require('../models/Registration');

/**
 * @desc    Get organizer dashboard overview
 * @route   GET /api/dashboard/organizer
 * @access  Private (Organizer, Admin)
 */
const getOrganizerDashboard = async (req, res, next) => {
  try {
    const isOrganizer = req.user.role === 'organizer';
    const eventQuery = isOrganizer ? { createdBy: req.user._id } : {};

    const events = await Event.find(eventQuery)
      .populate('createdBy', 'name email department')
      .sort({ date: 1 });

    const totalEvents = events.length;
    const activeEvents = events.filter((e) => e.status === 'active').length;
    const cancelledEvents = events.filter((e) => e.status === 'cancelled').length;

    let totalCapacity = 0;
    let totalRegisteredStudents = 0;

    events.forEach((ev) => {
      totalCapacity += ev.maxCapacity || 0;
      totalRegisteredStudents += ev.registeredCount || 0;
    });

    const now = new Date();
    const upcomingEvents = events.filter((e) => new Date(e.date) >= now && e.status === 'active');
    const pastEvents = events.filter((e) => new Date(e.date) < now);

    res.status(200).json({
      success: true,
      stats: {
        totalEvents,
        activeEvents,
        cancelledEvents,
        upcomingEventsCount: upcomingEvents.length,
        pastEventsCount: pastEvents.length,
        totalCapacity,
        totalRegisteredStudents,
        averageOccupancyRate:
          totalCapacity > 0 ? Math.round((totalRegisteredStudents / totalCapacity) * 100) : 0
      },
      events
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get student dashboard overview
 * @route   GET /api/dashboard/student
 * @access  Private (Student)
 */
const getStudentDashboard = async (req, res, next) => {
  try {
    const registrations = await Registration.find({
      student: req.user._id,
      status: 'registered'
    }).populate('event');

    const now = new Date();
    let completedEventsCount = 0;
    let upcomingRegistrations = [];

    registrations.forEach((reg) => {
      if (reg.event) {
        if (new Date(reg.event.date) < now) {
          completedEventsCount++;
        } else {
          upcomingRegistrations.push(reg);
        }
      }
    });

    // Learning hours: 4 hours per completed event + user base
    const learningHours = (req.user.learningHours || 0) + (completedEventsCount * 4);
    const certificates = req.user.certificatesCount || completedEventsCount;

    // Fetch featured upcoming events that student has not registered for yet
    const registeredEventIds = registrations.map((r) => r.event?._id).filter(Boolean);
    const featuredEvents = await Event.find({
      _id: { $nin: registeredEventIds },
      status: 'active',
      date: { $gte: now }
    })
      .sort({ date: 1 })
      .limit(6);

    res.status(200).json({
      success: true,
      stats: {
        registeredEvents: registrations.length,
        completedEvents: completedEventsCount,
        learningHours,
        certificates
      },
      upcomingRegistrations,
      featuredEvents
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getOrganizerDashboard,
  getStudentDashboard
};
