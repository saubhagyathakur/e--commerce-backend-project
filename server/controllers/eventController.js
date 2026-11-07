const mongoose = require('mongoose');
const Event = require('../models/Event');
const Registration = require('../models/Registration');

/**
 * @desc    Create a new event
 * @route   POST /api/events
 * @access  Private (Organizer, Admin)
 */
const createEvent = async (req, res, next) => {
  try {
    const {
      title,
      description,
      category,
      venue,
      date,
      registrationDeadline,
      maxCapacity,
      level,
      tags,
      imageUrl
    } = req.body;

    // Validate required fields
    if (!title || !description || !venue || !date || !registrationDeadline || maxCapacity === undefined) {
      return res.status(400).json({
        success: false,
        message: 'Please provide all required fields: title, description, venue, date, registrationDeadline, maxCapacity'
      });
    }

    // Capacity validation
    const capacityNum = Number(maxCapacity);
    if (isNaN(capacityNum) || !Number.isInteger(capacityNum) || capacityNum <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Maximum capacity must be a positive integer greater than 0'
      });
    }

    // Date validation
    const eventDate = new Date(date);
    const deadlineDate = new Date(registrationDeadline);

    if (isNaN(eventDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: 'Invalid event date format'
      });
    }

    if (isNaN(deadlineDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: 'Invalid registration deadline date format'
      });
    }

    if (deadlineDate.getTime() > eventDate.getTime()) {
      return res.status(400).json({
        success: false,
        message: 'Registration deadline cannot be after the event date'
      });
    }

    const event = await Event.create({
      title: title.trim(),
      description: description.trim(),
      category: category || 'Technology',
      venue: venue.trim(),
      date: eventDate,
      registrationDeadline: deadlineDate,
      maxCapacity: capacityNum,
      registeredCount: 0,
      level: level || 'All Levels',
      tags: Array.isArray(tags) ? tags : [],
      imageUrl: imageUrl || '',
      createdBy: req.user._id
    });

    res.status(201).json({
      success: true,
      message: 'Event created successfully',
      event
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get all events with search, category, and date filtering
 * @route   GET /api/events
 * @access  Public
 */
const getEvents = async (req, res, next) => {
  try {
    const {
      search,
      category,
      date,
      timeframe, // 'upcoming', 'past', 'all'
      status, // 'active', 'cancelled', 'all'
      page = 1,
      limit = 20
    } = req.query;

    const query = {};

    // Filter by active status by default unless specified
    if (status && status !== 'all') {
      query.status = status;
    } else if (!status) {
      // By default show active events
      query.status = 'active';
    }

    // Timeframe filtering: upcoming vs past
    const now = new Date();
    if (timeframe === 'upcoming') {
      query.date = { $gte: now };
    } else if (timeframe === 'past') {
      query.date = { $lt: now };
    }

    // Category filter
    if (category && category !== 'All' && category !== 'all') {
      query.category = category;
    }

    // Specific Date filter (matches events on the given day)
    if (date) {
      const searchDate = new Date(date);
      if (!isNaN(searchDate.getTime())) {
        const startOfDay = new Date(searchDate);
        startOfDay.setHours(0, 0, 0, 0);
        const endOfDay = new Date(searchDate);
        endOfDay.setHours(23, 59, 59, 999);

        query.date = { $gte: startOfDay, $lte: endOfDay };
      }
    }

    // Text search by title, description, or venue
    if (search && search.trim() !== '') {
      const searchRegex = new RegExp(search.trim(), 'i');
      query.$or = [
        { title: searchRegex },
        { description: searchRegex },
        { venue: searchRegex }
      ];
    }

    const pageNum = parseInt(page, 10) || 1;
    const limitNum = parseInt(limit, 10) || 20;
    const skip = (pageNum - 1) * limitNum;

    const [events, total] = await Promise.all([
      Event.find(query)
        .populate('createdBy', 'name email department')
        .sort({ date: 1 })
        .skip(skip)
        .limit(limitNum),
      Event.countDocuments(query)
    ]);

    // If user is authenticated, check which events they have registered for
    let userRegistrations = new Set();
    if (req.user) {
      const activeRegistrations = await Registration.find({
        student: req.user._id,
        status: 'registered'
      }).select('event');
      userRegistrations = new Set(activeRegistrations.map((r) => r.event.toString()));
    }

    const eventsWithUserStatus = events.map((event) => {
      const obj = event.toJSON();
      obj.isRegistered = userRegistrations.has(event._id.toString());
      return obj;
    });

    res.status(200).json({
      success: true,
      count: eventsWithUserStatus.length,
      total,
      currentPage: pageNum,
      totalPages: Math.ceil(total / limitNum),
      events: eventsWithUserStatus
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get single event by ID
 * @route   GET /api/events/:id
 * @access  Public
 */
const getEventById = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: `Invalid event ID: '${id}'`
      });
    }

    const event = await Event.findById(id).populate('createdBy', 'name email department');
    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Event not found'
      });
    }

    const eventObj = event.toJSON();

    // Check if current user is registered
    if (req.user) {
      const existingReg = await Registration.findOne({
        event: id,
        student: req.user._id,
        status: 'registered'
      });
      eventObj.isRegistered = !!existingReg;
      eventObj.registrationId = existingReg ? existingReg._id : null;
    } else {
      eventObj.isRegistered = false;
    }

    res.status(200).json({
      success: true,
      event: eventObj
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update an event
 * @route   PUT /api/events/:id
 * @access  Private (Organizer owner or Admin)
 */
const updateEvent = async (req, res, next) => {
  try {
    const { id } = req.params;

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

    // Role check: Organizers can manage only events they created; Admin can manage all
    if (req.user.role === 'organizer' && event.createdBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You are not authorized to update this event because you did not create it'
      });
    }

    const {
      title,
      description,
      category,
      venue,
      date,
      registrationDeadline,
      maxCapacity,
      status,
      level,
      tags,
      imageUrl
    } = req.body;

    // Check capacity update: cannot be less than currently registered attendees
    if (maxCapacity !== undefined) {
      const capacityNum = Number(maxCapacity);
      if (isNaN(capacityNum) || !Number.isInteger(capacityNum) || capacityNum <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Maximum capacity must be a positive integer greater than 0'
        });
      }
      if (capacityNum < event.registeredCount) {
        return res.status(400).json({
          success: false,
          message: `Cannot reduce maximum capacity to ${capacityNum} because ${event.registeredCount} students are currently registered`
        });
      }
      event.maxCapacity = capacityNum;
    }

    // Check dates validation
    const newDate = date ? new Date(date) : event.date;
    const newDeadline = registrationDeadline ? new Date(registrationDeadline) : event.registrationDeadline;

    if (isNaN(newDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: 'Invalid event date'
      });
    }

    if (isNaN(newDeadline.getTime())) {
      return res.status(400).json({
        success: false,
        message: 'Invalid registration deadline date'
      });
    }

    if (newDeadline.getTime() > newDate.getTime()) {
      return res.status(400).json({
        success: false,
        message: 'Registration deadline cannot be after the event date'
      });
    }

    if (title) event.title = title.trim();
    if (description) event.description = description.trim();
    if (category) event.category = category;
    if (venue) event.venue = venue.trim();
    if (date) event.date = newDate;
    if (registrationDeadline) event.registrationDeadline = newDeadline;
    if (status) event.status = status;
    if (level) event.level = level;
    if (tags && Array.isArray(tags)) event.tags = tags;
    if (imageUrl !== undefined) event.imageUrl = imageUrl;

    await event.save();

    res.status(200).json({
      success: true,
      message: 'Event updated successfully',
      event
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Cancel an event
 * @route   PATCH /api/events/:id/cancel or DELETE /api/events/:id
 * @access  Private (Organizer owner or Admin)
 */
const cancelEvent = async (req, res, next) => {
  try {
    const { id } = req.params;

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

    // Role check: Organizer can manage only own events
    if (req.user.role === 'organizer' && event.createdBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: You are not authorized to cancel or delete this event'
      });
    }

    event.status = 'cancelled';
    await event.save();

    res.status(200).json({
      success: true,
      message: 'Event has been cancelled successfully',
      event
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createEvent,
  getEvents,
  getEventById,
  updateEvent,
  cancelEvent
};
