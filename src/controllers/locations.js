const mongoose = require('mongoose');
const Location = require('../models/location');

/**
 * 🟢 Create Location
 */
exports.createLocation = async (req, res) => {
  try {
    const { streetAddress, city, stateProvince, country, postalCode } = req.body;

    if (!city) {
      return res.status(400).json({ message: 'City is required' });
    }

    const newLocation = new Location({
      streetAddress,
      city,
      stateProvince,
      country,
      postalCode,
    });

    const savedLocation = await newLocation.save();

    res.status(201).json({
      message: 'Location created successfully',
      location: savedLocation,
    });
  } catch (error) {
    console.error('❌ Error creating location:', error);

    if (error.name === 'ValidationError') {
      return res.status(400).json({ message: 'Invalid data', error: error.message });
    }

    res.status(500).json({ message: 'Server error while creating location' });
  }
};

/**
 * 🟢 Get All Locations
 */
exports.getLocations = async (req, res) => {
  try {
    const { id } = req.query; // Extract ID from query params
    let filter = {};

    if (id) {
      // Validate ID format before querying
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ message: 'Invalid location ID' });
      }
      filter._id = id;
    }

    const locations = await Location.find(filter);

    res.status(200).json({
      message: 'Locations fetched successfully',
      total: locations.length,
      data: locations,
    });
  } catch (error) {
    console.error('❌ Error fetching locations:', error);
    res.status(500).json({ message: 'Server error while fetching locations' });
  }
};


/**
 * 🟢 Get Location by ID
 */
exports.getLocationById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid location ID format' });
    }

    const location = await Location.findById(id);
    if (!location) {
      return res.status(404).json({ message: 'Location not found' });
    }

    res.status(200).json({
      message: 'Location fetched successfully',
      location,
    });
  } catch (error) {
    console.error('❌ Error fetching location:', error);
    res.status(500).json({ message: 'Server error while fetching location' });
  }
};

/**
 * 🟡 Update Location
 */
exports.updateLocation = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid location ID format' });
    }

    const location = await Location.findById(id);
    if (!location) {
      return res.status(404).json({ message: 'Location not found' });
    }

    const allowedFields = ['streetAddress', 'city', 'stateProvince', 'country', 'postalCode'];
    for (const key of Object.keys(req.body)) {
      if (allowedFields.includes(key)) {
        location[key] = req.body[key];
      }
    }

    const updatedLocation = await location.save();

    res.status(200).json({
      message: 'Location updated successfully',
      location: updatedLocation,
    });
  } catch (error) {
    console.error('❌ Error updating location:', error);

    if (error.name === 'ValidationError') {
      return res.status(400).json({ message: 'Invalid data', error: error.message });
    }

    res.status(500).json({ message: 'Server error while updating location' });
  }
};

/**
 * 🔴 Delete Location
 */
exports.deleteLocation = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid location ID format' });
    }

    const location = await Location.findById(id);
    if (!location) {
      return res.status(404).json({ message: 'Location not found' });
    }

    await location.deleteOne();

    res.status(200).json({ message: 'Location deleted successfully' });
  } catch (error) {
    console.error('❌ Error deleting location:', error);
    res.status(500).json({ message: 'Server error while deleting location' });
  }
};
