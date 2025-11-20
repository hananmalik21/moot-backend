// src/seed/permissions.js
const Permission = require('../models/permission');

const systemPermissions = [
  { key: 'workforce_structure.*', label: 'All - Workforce Structure', group: 'Workforce Structure' },

  { key: 'workforce_structure.job.*', label: 'All - Job', group: 'Workforce Structure', module: 'Job' },
  { key: 'workforce_structure.job.view', label: 'View Job', group: 'Workforce Structure', module: 'Job' },
  { key: 'workforce_structure.job.create', label: 'Create Job', group: 'Workforce Structure', module: 'Job' },
  { key: 'workforce_structure.job.update', label: 'Update Job', group: 'Workforce Structure', module: 'Job' },
  { key: 'workforce_structure.job.delete', label: 'Delete Job', group: 'Workforce Structure', module: 'Job' },

  { key: 'workforce_structure.position.*', label: 'All - Position', group: 'Workforce Structure', module: 'Position' },
  { key: 'workforce_structure.position.view', label: 'View Position', group: 'Workforce Structure', module: 'Position' },
  { key: 'workforce_structure.position.create', label: 'Create Position', group: 'Workforce Structure', module: 'Position' },
  { key: 'workforce_structure.position.update', label: 'Update Position', group: 'Workforce Structure', module: 'Position' },
  { key: 'workforce_structure.position.delete', label: 'Delete Position', group: 'Workforce Structure', module: 'Position' },

  { key: 'workforce_structure.grade.*', label: 'All - Grade', group: 'Workforce Structure', module: 'Grade' },
  { key: 'workforce_structure.grade.view', label: 'View Grade', group: 'Workforce Structure', module: 'Grade' },
  { key: 'workforce_structure.grade.create', label: 'Create Grade', group: 'Workforce Structure', module: 'Grade' },
  { key: 'workforce_structure.grade.update', label: 'Update Grade', group: 'Workforce Structure', module: 'Grade' },
  { key: 'workforce_structure.grade.delete', label: 'Delete Grade', group: 'Workforce Structure', module: 'Grade' },

  { key: 'workforce_structure.department.*', label: 'All - Department', group: 'Workforce Structure', module: 'Department' },
  { key: 'workforce_structure.department.view', label: 'View Department', group: 'Workforce Structure', module: 'Department' },
  { key: 'workforce_structure.department.create', label: 'Create Department', group: 'Workforce Structure', module: 'Department' },
  { key: 'workforce_structure.department.update', label: 'Update Department', group: 'Workforce Structure', module: 'Department' },
  { key: 'workforce_structure.department.delete', label: 'Delete Department', group: 'Workforce Structure', module: 'Department' },

  { key: 'workforce_structure.location.*', label: 'All - Location', group: 'Workforce Structure', module: 'Location' },
  { key: 'workforce_structure.location.view', label: 'View Location', group: 'Workforce Structure', module: 'Location' },
  { key: 'workforce_structure.location.create', label: 'Create Location', group: 'Workforce Structure', module: 'Location' },
  { key: 'workforce_structure.location.update', label: 'Update Location', group: 'Workforce Structure', module: 'Location' },
  { key: 'workforce_structure.location.delete', label: 'Delete Location', group: 'Workforce Structure', module: 'Location' },
];

async function seedPermissions() {
  for (const perm of systemPermissions) {
    const existing = await Permission.findOne({ key: perm.key });
    if (existing) {
      if (!existing.isSystemPermission || !existing.isActive) {
        existing.isSystemPermission = true;
        existing.isActive = true;
        await existing.save();
      }
      continue;
    }
    await Permission.create({
      ...perm,
      isActive: true,
      isSystemPermission: true,
    });
  }
  console.log('🎉 System permissions seeded/updated');
}

module.exports = { seedPermissions };
