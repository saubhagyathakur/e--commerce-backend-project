const mongoose = require('mongoose');
const Event = require('../models/Event');
const Registration = require('../models/Registration');

/**
 * @desc    Register for an event
 * @route   POST /api/events/:id/register
 * @access  Private (Student)
 */
const registerForEvent = async (req, res, next) => {
  try {
    const { id } = req.params;

    // Validate event ID
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: `Invalid event ID: '${id}'`
      });
    }

    const event = await Event.findById(id);
    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found'
      });
    }

    // Check if event is active
    if (event.status === 'cancelled') {
      return res.status(400).json({
        success: false,
        message: 'Registration is not allowed because this event has been cancelled'
      });
    }

    const now = new Date();

    // Check if event has already taken place
    if (new Date(event.date) < now) {
      return res.status(400).json({
        success: false,
        message: 'Cannot register for an event that has already taken place'
      });
    }

    // Req #15: Reject registrations after the deadline
    if (new Date(event.registrationDeadline) < now) {
      return res.status(400).json({
        success: false,
        message: `Registration deadline passed on ${new Date(event.registrationDeadline).toLocaleString()}`
      });
    }

    // Req #14: Prevent duplicate registrations for the same event
    const existingRegistration = await Registration.findOne({
      event: id,
      student: req.user._id,
      status: 'registered'
    });

    if (existingRegistration) {
      return res.status(409).json({
        success: false,
        message: 'Duplicate registration: You are already registered for this event'
      });
    }

    // Req #16: Prevent registrations when the event is full (atomic concurrency check)
    // We atomically update registeredCount only if registeredCount < maxCapacity
    const updatedEvent = await Event.findOneAndUpdate(
      {
        _id: id,
        status: 'active',
        $expr: { $lt: ['$registeredCount', '$maxCapacity'] }
      },
      {
        $inc: { registeredCount: 1 }
      },
      {
        returnDocument: 'after'
      }
    );

    if (!updatedEvent) {
      return res.status(409).json({
        success: false,
        message: `Registration failed: Event is full. Maximum capacity of ${event.maxCapacity} participants reached.`
      });
    }

    // Create or reactivate registration
    let registration = await Registration.findOne({
      event: id,
      student: req.user._id
    });

    if (registration) {
      registration.status = 'registered';
      registration.registeredAt = new Date();
      registration.cancelledAt = null;
      registration.cancellationReason = null;
      await registration.save();
    } else {
      registration = await Registration.create({
        event: id,
        student: req.user._id,
        status: 'registered',
        registeredAt: new Date()
      });
    }

    res.status(201).json({
      success: true,
      message: 'Successfully registered for event',
      registration: {
        id: registration._id,
        eventId: id,
        eventTitle: updatedEvent.title,
        registeredAt: registration.registeredAt,
        status: registration.status
      },
      event: {
        id: updatedEvent._id,
        title: updatedEvent.title,
        availableSeats: updatedEvent.availableSeats,
        registeredCount: updatedEvent.registeredCount,
        maxCapacity: updatedEvent.maxCapacity
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    View student's own registrations
 * @route   GET /api/registrations/my
 * @access  Private (Student)
 */
const getMyRegistrations = async (req, res, next) => {
  try {
    const { status = 'all' } = req.query;

    const query = { student: req.user._id };
    if (status !== 'all') {
      query.status = status;
    }

    const registrations = await Registration.find(query)
      .populate({
        path: 'event',
        populate: { path: 'createdBy', select: 'name email department' }
      })
      .sort({ registeredAt: -1 });

    const now = new Date();
    let completedCount = 0;
    let upcomingCount = 0;
    let activeRegisteredCount = 0;

    registrations.forEach((reg) => {
      if (reg.status === 'registered' && reg.event) {
        activeRegisteredCount++;
        if (new Date(reg.event.date) < now) {
          completedCount++;
        } else {
          upcomingCount++;
        }
      }
    });

    // Student dashboard stats
    const stats = {
      registeredEvents: activeRegisteredCount,
      completedEvents: completedCount,
      upcomingEvents: upcomingCount,
      learningHours: (req.user.learningHours || 0) + (completedCount * 4), // 4h per completed event
      certificates: req.user.certificatesCount || completedCount
    };

    res.status(200).json({
      success: true,
      stats,
      count: registrations.length,
      registrations
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    View attendees for an event (Authorized organizer or Admin)
 * @route   GET /api/events/:id/registrations
 * @access  Private (Authorized Organizer, Admin)
 */
const getEventAttendees = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { search, status } = req.query;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: `Invalid event ID: '${id}'`
      });
    }

    const event = await Event.findById(id);
    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found'
      });
    }

    // Req #25: Organizers can manage only events they are authorized to manage
    if (req.user.role === 'organizer' && event.createdBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You are not authorized to view attendee registrations for this event'
      });
    }

    const regQuery = { event: id };
    if (status && status !== 'all') {
      regQuery.status = status;
    }

    let registrations = await Registration.find(regQuery)
      .populate('student', 'name email studentId department createdAt')
      .sort({ registeredAt: -1 });

    // Req #22: Search registered students by name or email
    if (search && search.trim() !== '') {
      const term = search.trim().toLowerCase();
      registrations = registrations.filter((reg) => {
        if (!reg.student) return false;
        const nameMatch = reg.student.name && reg.student.name.toLowerCase().includes(term);
        const emailMatch = reg.student.email && reg.student.email.toLowerCase().includes(term);
        const studentIdMatch = reg.student.studentId && reg.student.studentId.toLowerCase().includes(term);
        return nameMatch || emailMatch || studentIdMatch;
      });
    }

    // Count statistics
    const allRegistrations = await Registration.find({ event: id });
    const totalCount = allRegistrations.length;
    const activeCount = allRegistrations.filter((r) => r.status === 'registered').length;
    const cancelledCount = allRegistrations.filter((r) => r.status === 'cancelled').length;

    res.status(200).json({
      success: true,
      event: {
        id: event._id,
        title: event.title,
        date: event.date,
        registrationDeadline: event.registrationDeadline,
        venue: event.venue,
        maxCapacity: event.maxCapacity,
        registeredCount: event.registeredCount,
        availableSeats: event.availableSeats,
        registrationStatus: event.registrationStatus,
        status: event.status
      },
      stats: {
        totalRegistrations: totalCount,
        activeRegistrations: activeCount,
        cancelledRegistrations: cancelledCount,
        maxCapacity: event.maxCapacity,
        availableSeats: event.availableSeats,
        registrationStatus: event.registrationStatus,
        fillPercentage: Math.round((activeCount / event.maxCapacity) * 100)
      },
      count: registrations.length,
      registrations
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Cancel a student's registration
 * @route   DELETE /api/registrations/:id
 * @access  Private (Student owner or Admin)
 */
const cancelRegistration = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: `Invalid registration ID: '${id}'`
      });
    }

    const registration = await Registration.findById(id).populate('event');
    if (!registration) {
      return res.status(404).json({
        success: false,
        message: 'Registration record not found'
      });
    }

    // Check ownership: student who registered, or admin
    if (
      req.user.role !== 'admin' &&
      registration.student.toString() !== req.user._id.toString()
    ) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You can only cancel your own registrations'
      });
    }

    if (registration.status === 'cancelled') {
      return res.status(400).json({
        success: false,
        message: 'Registration is already cancelled'
      });
    }

    // Check if event has already concluded
    if (registration.event && new Date(registration.event.date) < new Date()) {
      return res.status(400).json({
        success: false,
        message: 'Cannot cancel registration for an event that has already concluded'
      });
    }

    registration.status = 'cancelled';
    registration.cancelledAt = new Date();
    registration.cancellationReason = (req.body && req.body.reason) ? req.body.reason : 'Cancelled by student';
    await registration.save();

    // Atomically decrement registered count on the event to release the seat
    if (registration.event) {
      await Event.findByIdAndUpdate(
        registration.event._id,
        {
          $inc: { registeredCount: -1 }
        },
        { returnDocument: 'after' }
      );
    }

    res.status(200).json({
      success: true,
      message: 'Registration cancelled successfully. Seat has been released.',
      registration
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  registerForEvent,
  getMyRegistrations,
  getEventAttendees,
  cancelRegistration
};
