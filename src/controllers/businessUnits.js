const mongoose = require('mongoose');
const BusinessUnit = require('../models/businessUnits');
const Company = require('../models/company');
const { normalizeBUName } = require('../models/businessUnits');

const isObjectId = (id) => mongoose.Types.ObjectId.isValid(id);

const badRequest = (res, message) => res.status(400).json({ message });
const notFound = (res, message) => res.status(404).json({ message });
const conflict = (res, message = 'Business unit already exists for this company') =>
  res.status(409).json({ message });

// 🟢 Create BU
exports.createBusinessUnit = async (req, res) => {
  try {
    let { company, businessUnitName, address, isActive } = req.body;

    if (!company || !isObjectId(company)) {
      return badRequest(res, 'Valid company id is required');
    }
    if (!businessUnitName || !String(businessUnitName).trim()) {
      return badRequest(res, 'Business unit name is required');
    }

    // Ensure company exists (avoid dangling refs)
    const existsCompany = await Company.exists({ _id: company });
    if (!existsCompany) return notFound(res, 'Company not found');

    const normalized = normalizeBUName(businessUnitName);

    // Duplicate within the same company
    const dup = await BusinessUnit.findOne({
      company,
      businessUnitNameNormalized: normalized,
    }).lean();
    if (dup) return conflict(res);

    const bu = await BusinessUnit.create({
      company,
      businessUnitName: businessUnitName.trim(),
      address,
      isActive: typeof isActive === 'boolean' ? isActive : undefined,
    });

    // Optionally populate company basic fields for response
    const populated = await bu.populate('company', 'companyName');

    return res.status(201).json({
      message: 'Business unit created successfully',
      data: populated,
    });
  } catch (error) {
    console.error('Create BU Error:', error);
    if (error?.code === 11000) return conflict(res);
    return res.status(500).json({ message: 'Failed to create business unit', error: error.message });
  }
};

// 🟢 Get Business Units (optionally filter by companyId)
exports.getAllBusinessUnits = async (req, res) => {
  try {
    const { companyId } = req.query;
    const filter = {};

    // If query has ?companyId=xxxxx
    if (companyId) {
      if (!mongoose.Types.ObjectId.isValid(companyId)) {
        return res.status(400).json({ message: "Invalid companyId format" });
      }
      filter.company = companyId;
    }

    const businessUnits = await BusinessUnit.find(filter)
      .populate("company", "companyName")
      .sort({ createdAt: -1 });

    if (companyId && businessUnits.length === 0) {
      return res.status(404).json({
        message: "No business units found for this company",
        count: 0,
        data: [],
      });
    }

    res.status(200).json({
      message: "Business units fetched successfully",
      count: businessUnits.length,
      data: businessUnits,
    });
  } catch (error) {
    console.error("❌ Error fetching business units:", error);
    res.status(500).json({
      message: "Failed to fetch business units",
      error: error.message,
    });
  }
};


// 🔵 Get BU by ID
exports.getBusinessUnitById = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isObjectId(id)) return badRequest(res, 'Invalid business unit id');

    const bu = await BusinessUnit.findById(id).populate('company', 'companyName');
    if (!bu) return notFound(res, 'Business unit not found');

    return res.status(200).json({ message: 'Business unit fetched successfully', data: bu });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to fetch business unit', error: error.message });
  }
};

// 🟠 Update BU (can change name, address, isActive — and optionally company)
exports.updateBusinessUnit = async (req, res) => {
  try {
    const { id } = req.params;
    let { company, businessUnitName, address, isActive } = req.body;

    if (!isObjectId(id)) return badRequest(res, 'Invalid business unit id');

    const bu = await BusinessUnit.findById(id);
    if (!bu) return notFound(res, 'Business unit not found');

    // If company is changing, validate new company
    if (company !== undefined) {
      if (!isObjectId(company)) return badRequest(res, 'Invalid company id');
      const existsCompany = await Company.exists({ _id: company });
      if (!existsCompany) return notFound(res, 'Company not found');
      bu.company = company;
    }

    if (businessUnitName !== undefined) {
      const trimmed = String(businessUnitName).trim();
      if (!trimmed) return badRequest(res, 'Business unit name cannot be empty');

      const normalized = normalizeBUName(trimmed);

      // Check duplicate within (possibly updated) company, excluding self
      const dup = await BusinessUnit.findOne({
        _id: { $ne: id },
        company: bu.company,
        businessUnitNameNormalized: normalized,
      }).lean();
      if (dup) return conflict(res);

      bu.businessUnitName = trimmed;
      bu.businessUnitNameNormalized = normalized;
    }

    if (address !== undefined) bu.address = address;
    if (typeof isActive === 'boolean') bu.isActive = isActive;

    await bu.save();
    const populated = await bu.populate('company', 'companyName');

    return res.status(200).json({
      message: 'Business unit updated successfully',
      data: populated,
    });
  } catch (error) {
    console.error('Update BU Error:', error);
    if (error?.code === 11000) return conflict(res);
    return res.status(500).json({ message: 'Failed to update business unit', error: error.message });
  }
};

// 🔴 Delete BU
exports.deleteBusinessUnit = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isObjectId(id)) return badRequest(res, 'Invalid business unit id');

    const deleted = await BusinessUnit.findByIdAndDelete(id);
    if (!deleted) return notFound(res, 'Business unit not found');

    return res.status(200).json({ message: 'Business unit deleted successfully' });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to delete business unit', error: error.message });
  }
};
