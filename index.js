// Load environment variables
require('dotenv').config();

// Import dependencies
const express = require('express');
const cors = require('cors');

// Import custom modules
const connectDB = require('./src/config/db.js');
const authRoutes = require('./src/routes/auth.js');
const departmentRoutes = require('./src/routes/department.js');
const locationRoutes = require('./src/routes/location.js'); // ✅ NEW
const jobsRoutes = require('./src/routes/jobs.js'); // ✅ NEW
const gradeRoutes = require('./src/routes/grade.js'); // ✅ NEW
const positionRoutes = require('./src/routes/position.js'); // ✅ NEW
const roleRoutes = require('./src/routes/role.js');
const permissionRoutes = require('./src/routes/permission.js');
const companyRoutes = require('./src/routes/company.js');
const businessUnitRoutes = require('./src/routes/businessUnits.js');



// Initialize Express app
const app = express();

// Middleware
app.use(cors()); // Allow cross-origin requests
app.use(express.json()); // Parse JSON body
app.use(express.urlencoded({ extended: true })); // Parse URL-encoded data


// Connect to MongoDB
connectDB();

// ✅ Base Route Log
console.log('✅ Connecting routes...');

// Routes
app.use('/api/auth', authRoutes); // Authentication routes
app.use('/api/departments', departmentRoutes); // Department routes
app.use('/api/locations', locationRoutes); // ✅ Location routes
app.use('/api/jobs', jobsRoutes); // ✅ Jobs routes
app.use('/api/grades', gradeRoutes); // ✅ Grades routes
app.use('/api/positions', positionRoutes); // ✅ Positions routes
app.use('/api/roles', roleRoutes);
app.use('/api/permissions', permissionRoutes);
app.use('/api/companies', companyRoutes);
app.use('/api/business-units', businessUnitRoutes);


// ✅ Health check route
app.get('/', (req, res) => {
  res.send('✅ MOO Strategy Backend API is running and MongoDB connected successfully!');
});

// Handle unknown routes
app.use((req, res) => {
  res.status(404).json({ message: 'Route not found' });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('🔥 Server error:', err.stack);
  res.status(500).json({ message: 'Internal Server Error' });
});

// Start server
const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));
