const Company = require('../models/company');
const { normalizeCompanyName } = require('../models/company');

// Helpers
function badRequest(res, message) {
  return res.status(400).json({ message });
}
function conflict(res, message = 'Company already exists') {
  return res.status(409).json({ message });
}

// 🟢 Create
exports.createCompany = async (req, res) => {
  try {
    let { companyName, description, address, isActive } = req.body;

    if (!companyName || !String(companyName).trim()) {
      return badRequest(res, 'Company name is required');
    }

    const normalized = normalizeCompanyName(companyName);

    // Duplicate check (case-insensitive)
    const dup = await Company.findOne({ companyNameNormalized: normalized }).lean();
    if (dup) return conflict(res);

    const company = await Company.create({
      companyName: companyName.trim(),
      description,
      address,
      isActive: typeof isActive === 'boolean' ? isActive : undefined,
    });

    return res.status(201).json({
      message: 'Company created successfully',
      data: company,
    });
  } catch (error) {
    console.error('Create Company Error:', error);
    // Unique index race condition fallback
    if (error?.code === 11000 && error?.keyPattern?.companyNameNormalized) {
      return conflict(res);
    }
    return res.status(500).json({ message: 'Failed to create company', error: error.message });
  }
};

// 🟡 Get All
exports.getAllCompanies = async (_req, res) => {
  try {
    const companies = await Company.find().sort({ createdAt: -1 });
    return res.status(200).json({
      message: 'Companies fetched successfully',
      count: companies.length,
      data: companies,
    });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to fetch companies', error: error.message });
  }
};

// 🔵 Get by ID
exports.getCompanyById = async (req, res) => {
  try {
    const company = await Company.findById(req.params.id);
    if (!company) return res.status(404).json({ message: 'Company not found' });
    return res.status(200).json({ message: 'Company fetched successfully', data: company });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to fetch company', error: error.message });
  }
};

// 🟠 Update
exports.updateCompany = async (req, res) => {
  try {
    const { id } = req.params;
    let { companyName, description, address, isActive } = req.body;

    const company = await Company.findById(id);
    if (!company) return res.status(404).json({ message: 'Company not found' });

    // If name is changing, enforce uniqueness (excluding current doc)
    if (companyName !== undefined) {
      const trimmed = String(companyName).trim();
      if (!trimmed) return badRequest(res, 'Company name cannot be empty');

      const normalized = normalizeCompanyName(trimmed);
      const dup = await Company.findOne({
        _id: { $ne: id },
        companyNameNormalized: normalized,
      }).lean();

      if (dup) return conflict(res);

      company.companyName = trimmed;
      company.companyNameNormalized = normalized; // keep in sync in case hook changes in the future
    }

    if (description !== undefined) company.description = description;
    if (address !== undefined) company.address = address;
    if (typeof isActive === 'boolean') company.isActive = isActive;

    await company.save();

    return res.status(200).json({ message: 'Company updated successfully', data: company });
  } catch (error) {
    console.error('Update Company Error:', error);
    if (error?.code === 11000 && error?.keyPattern?.companyNameNormalized) {
      return conflict(res);
    }
    return res.status(500).json({ message: 'Failed to update company', error: error.message });
  }
};

// 🔴 Delete
exports.deleteCompany = async (req, res) => {
  try {
    const deleted = await Company.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ message: 'Company not found' });
    return res.status(200).json({ message: 'Company deleted successfully' });
  } catch (error) {
    return res.status(500).json({ message: 'Failed to delete company', error: error.message });
  }
};
