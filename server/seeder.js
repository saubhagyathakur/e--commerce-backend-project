require('dotenv').config();
const mongoose = require('mongoose');
const User = require('./models/User');
const Event = require('./models/Event');
const Registration = require('./models/Registration');

const connectDB = async () => {
  const mongoUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/college_events_db';
  return mongoose.connect(mongoUri);
};

const seedData = async () => {
  try {
    await connectDB();
    console.log('[Seeder] Connected to MongoDB. Clearing existing data...');

    await Promise.all([
      User.deleteMany({}),
      Event.deleteMany({}),
      Registration.deleteMany({})
    ]);

    console.log('[Seeder] Creating users with roles (Student, Organizer, Admin)...');

    // 1. Create Users
    // Admin
    const admin = await User.create({
      name: 'College Dean / Administrator',
      email: 'admin@college.edu',
      password: 'password123',
      role: 'admin',
      department: 'Administration'
    });

    // Organizers
    const organizer1 = await User.create({
      name: 'Dr. Sarah Johnson',
      email: 'sarah.johnson@college.edu',
      password: 'password123',
      role: 'organizer',
      department: 'Computer Science & Engineering'
    });

    const organizer2 = await User.create({
      name: 'Cultural Committee Head',
      email: 'cultural@college.edu',
      password: 'password123',
      role: 'organizer',
      department: 'Student Affairs'
    });

    // Students (including gandharvkritika44 from the PDF screenshot!)
    const primaryStudent = await User.create({
      name: 'gandharvkritika44',
      email: 'gandharvkritika44@college.edu',
      password: 'password123',
      role: 'student',
      studentId: 'CS2024-044',
      department: 'Computer Science',
      learningHours: 48,
      certificatesCount: 8
    });

    const student2 = await User.create({
      name: 'Alex Rivera',
      email: 'alex.rivera@college.edu',
      password: 'password123',
      role: 'student',
      studentId: 'CS2024-102',
      department: 'Information Technology'
    });

    const student3 = await User.create({
      name: 'Priya Sharma',
      email: 'priya.sharma@college.edu',
      password: 'password123',
      role: 'student',
      studentId: 'EC2024-055',
      department: 'Electronics'
    });

    const student4 = await User.create({
      name: 'Liam Chen',
      email: 'liam.chen@college.edu',
      password: 'password123',
      role: 'student',
      studentId: 'ME2024-089',
      department: 'Mechanical'
    });

    console.log('[Seeder] Users created successfully!');

    // 2. Create Events
    const now = new Date();
    const inDays = (days) => new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
    const pastDays = (days) => new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

    const event1 = await Event.create({
      title: 'Blockchain Technology Workshop',
      description: 'Learn the fundamentals of blockchain technology and build your first DApp. Covers smart contracts, Ethereum, and Web3 development fundamentals.',
      category: 'Technology',
      venue: 'Tech Lab A',
      date: inDays(14),
      registrationDeadline: inDays(10),
      maxCapacity: 50,
      registeredCount: 0,
      level: 'Intermediate',
      rating: 4.9,
      tags: ['Blockchain', 'Cryptocurrency', 'Web3'],
      createdBy: organizer1._id
    });

    const event2 = await Event.create({
      title: 'Cultural Night 2024',
      description: 'Join us for an evening of cultural performances, musical bands, theatrical plays, and culinary celebrations across diverse student heritages.',
      category: 'Cultural',
      venue: 'Main Auditorium',
      date: inDays(20),
      registrationDeadline: inDays(15),
      maxCapacity: 200,
      registeredCount: 0,
      level: 'All Levels',
      rating: 4.9,
      tags: ['Dance', 'Music', 'Art'],
      createdBy: organizer2._id
    });

    const event3 = await Event.create({
      title: 'AI & Deep Learning Hands-On Bootcamp',
      description: 'A comprehensive weekend workshop covering PyTorch, neural networks, transformers, and practical deployment of generative models.',
      category: 'Workshop',
      venue: 'Computing Hub Hall 3',
      date: inDays(7),
      registrationDeadline: inDays(5),
      maxCapacity: 40,
      registeredCount: 0,
      level: 'Advanced',
      rating: 4.8,
      tags: ['AI', 'PyTorch', 'DeepLearning'],
      createdBy: organizer1._id
    });

    const event4 = await Event.create({
      title: 'Annual Inter-College Hackathon 2026',
      description: '36-hour non-stop codefest with mentorship from top tech companies, cash prizes, and recruitment opportunities.',
      category: 'Technology',
      venue: 'Innovation Center',
      date: inDays(30),
      registrationDeadline: inDays(25),
      maxCapacity: 120,
      registeredCount: 0,
      level: 'Intermediate',
      rating: 4.95,
      tags: ['Hackathon', 'Coding', 'Prizes'],
      createdBy: organizer1._id
    });

    const event5 = await Event.create({
      title: 'Campus Badminton Championship',
      description: 'Annual inter-departmental badminton singles and doubles tournament for college students and faculty.',
      category: 'Sports',
      venue: 'Indoor Sports Complex Court 1',
      date: inDays(12),
      registrationDeadline: inDays(8),
      maxCapacity: 32,
      registeredCount: 0,
      level: 'All Levels',
      rating: 4.7,
      tags: ['Sports', 'Badminton', 'Fitness'],
      createdBy: organizer2._id
    });

    // Event with Full Capacity (to demonstrate Req #16 and meaningful full capacity errors)
    const eventFull = await Event.create({
      title: 'Exclusive Robotics Masterclass',
      description: 'Hands-on hardware lab with autonomous rover kits. Strictly limited to 2 participants for deep 1-on-1 guidance.',
      category: 'Workshop',
      venue: 'Robotics Research Lab',
      date: inDays(18),
      registrationDeadline: inDays(12),
      maxCapacity: 2,
      registeredCount: 2,
      level: 'Advanced',
      rating: 5.0,
      tags: ['Robotics', 'Hardware', 'Sensors'],
      createdBy: organizer1._id
    });

    // Event with Past Deadline (to demonstrate Req #15)
    const eventExpiredDeadline = await Event.create({
      title: 'Cloud Architecture Summit',
      description: 'Executive panel discussing cloud security and serverless paradigms. Registrations closed yesterday.',
      category: 'Technology',
      venue: 'Virtual Hall B',
      date: inDays(5),
      registrationDeadline: pastDays(1), // Deadline in past
      maxCapacity: 100,
      registeredCount: 0,
      level: 'Intermediate',
      rating: 4.6,
      tags: ['Cloud', 'DevOps'],
      createdBy: organizer1._id
    });

    // Past Event (to demonstrate Req #9 Display upcoming and past events)
    const eventPast = await Event.create({
      title: 'Orientation & Campus Welcome 2026',
      description: 'Freshman orientation ceremony and club exhibition.',
      category: 'Academic',
      venue: 'University Quad',
      date: pastDays(30),
      registrationDeadline: pastDays(35),
      maxCapacity: 500,
      registeredCount: 1,
      level: 'All Levels',
      rating: 4.8,
      tags: ['Campus', 'Orientation'],
      createdBy: organizer2._id
    });

    console.log('[Seeder] Events created successfully!');

    // 3. Create Registrations
    // Gandharv registered for Cultural Night and Blockchain Workshop
    await Registration.create({
      event: event1._id,
      student: primaryStudent._id,
      status: 'registered',
      registeredAt: pastDays(2)
    });
    event1.registeredCount += 1;
    await event1.save();

    await Registration.create({
      event: event2._id,
      student: primaryStudent._id,
      status: 'registered',
      registeredAt: pastDays(3)
    });
    event2.registeredCount += 1;
    await event2.save();

    // Gandharv registered for past event (counts towards completed events!)
    await Registration.create({
      event: eventPast._id,
      student: primaryStudent._id,
      status: 'registered',
      registeredAt: pastDays(35)
    });

    // Alex Rivera registered for Blockchain Workshop
    await Registration.create({
      event: event1._id,
      student: student2._id,
      status: 'registered',
      registeredAt: pastDays(1)
    });
    event1.registeredCount += 1;
    await event1.save();

    // Fill the full event with student2 and student3
    await Registration.create({
      event: eventFull._id,
      student: student2._id,
      status: 'registered',
      registeredAt: pastDays(4)
    });

    await Registration.create({
      event: eventFull._id,
      student: student3._id,
      status: 'registered',
      registeredAt: pastDays(4)
    });

    console.log('[Seeder] Registrations seeded successfully!');
    console.log('-------------------------------------------------------');
    console.log('Seed Summary:');
    console.log('  Admin User:      admin@college.edu (password123)');
    console.log('  Organizer User:  sarah.johnson@college.edu (password123)');
    console.log('  Organizer User:  cultural@college.edu (password123)');
    console.log('  Student User:    gandharvkritika44@college.edu (password123)');
    console.log('  Student User:    alex.rivera@college.edu (password123)');
    console.log('-------------------------------------------------------');

    await mongoose.connection.close();
    console.log('[Seeder] Done!');
    process.exit(0);
  } catch (error) {
    console.error('[Seeder Error]', error);
    process.exit(1);
  }
};

seedData();
