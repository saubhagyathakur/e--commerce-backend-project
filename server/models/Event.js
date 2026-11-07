const mongoose = require('mongoose');

const eventSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Event title is required'],
      trim: true,
      maxlength: [200, 'Title cannot exceed 200 characters']
    },
    description: {
      type: String,
      required: [true, 'Event description is required'],
      trim: true
    },
    category: {
      type: String,
      required: [true, 'Category is required'],
      enum: {
        values: [
          'Technology',
          'Cultural',
          'Sports',
          'Workshop',
          'Academic',
          'Career',
          'Social',
          'Other'
        ],
        message: 'Invalid category'
      },
      default: 'Technology'
    },
    venue: {
      type: String,
      required: [true, 'Venue is required'],
      trim: true
    },
    date: {
      type: Date,
      required: [true, 'Event date and time is required']
    },
    registrationDeadline: {
      type: Date,
      required: [true, 'Registration deadline is required'],
      validate: {
        validator: function (value) {
          // Registration deadline must not be after the event date
          if (this.date && value) {
            return new Date(value).getTime() <= new Date(this.date).getTime();
          }
          return true;
        },
        message: 'Registration deadline cannot be after the event date'
      }
    },
    maxCapacity: {
      type: Number,
      required: [true, 'Maximum capacity is required'],
      min: [1, 'Capacity must be at least 1']
    },
    registeredCount: {
      type: Number,
      default: 0,
      min: [0, 'Registered count cannot be negative']
    },
    status: {
      type: String,
      enum: ['active', 'cancelled', 'completed'],
      default: 'active'
    },
    level: {
      type: String,
      enum: ['All Levels', 'Beginner', 'Intermediate', 'Advanced'],
      default: 'All Levels'
    },
    rating: {
      type: Number,
      default: 4.8
    },
    tags: [
      {
        type: String,
        trim: true
      }
    ],
    imageUrl: {
      type: String,
      default: ''
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Event creator is required']
    }
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
  }
);

// Virtual for available seats
eventSchema.virtual('availableSeats').get(function () {
  const seats = this.maxCapacity - (this.registeredCount || 0);
  return seats > 0 ? seats : 0;
});

// Virtual for registration status
eventSchema.virtual('registrationStatus').get(function () {
  if (this.status === 'cancelled') return 'CANCELLED';
  const now = new Date();
  if (new Date(this.date) < now) return 'PAST';
  if (new Date(this.registrationDeadline) < now) return 'DEADLINE_PASSED';
  if ((this.registeredCount || 0) >= this.maxCapacity) return 'FULL';
  return 'OPEN';
});

// Virtual for isUpcoming
eventSchema.virtual('isUpcoming').get(function () {
  return new Date(this.date) >= new Date();
});

// Indexing for search and fast queries
eventSchema.index({ title: 'text', description: 'text', venue: 'text' });
eventSchema.index({ category: 1, date: 1, status: 1 });
eventSchema.index({ createdBy: 1 });

module.exports = mongoose.model('Event', eventSchema);
