const mongoose = require("mongoose");
const Job = require("../models/job");

// 🟢 Create Job
const createJob = async (req, res) => {
  try {
    const { jobTitle, minSalary, maxSalary, description } = req.body;

    if (!jobTitle) {
      return res.status(400).json({ message: "Job title is required" });
    }

    // Check if job title already exists
    const existingJob = await Job.findOne({ jobTitle });
    if (existingJob) {
      return res.status(400).json({ message: "Job already exists" });
    }

    const newJob = new Job({ jobTitle, minSalary, maxSalary, description });
    const savedJob = await newJob.save();

    res.status(201).json({
      message: "Job created successfully",
      job: savedJob,
    });
  } catch (error) {
    console.error("❌ Error creating job:", error);
    if (error.name === "ValidationError") {
      return res.status(400).json({ message: "Invalid data", error: error.message });
    }
    res.status(500).json({ message: "Server error while creating job" });
  }
};


// 🟢 Get All Jobs
const getJobs = async (req, res) => {
  try {
    const jobs = await Job.find();
    res.status(200).json({
      message: "Jobs fetched successfully",
      total: jobs.length,
      data: jobs,
    });
  } catch (error) {
    console.error("❌ Error fetching jobs:", error);
    res.status(500).json({ message: "Server error while fetching jobs" });
  }
};

// 🟢 Get Job by ID
const getJobById = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid job ID format" });
    }

    const job = await Job.findById(id);
    if (!job) return res.status(404).json({ message: "Job not found" });

    res.status(200).json({ message: "Job fetched successfully", job });
  } catch (error) {
    console.error("❌ Error fetching job:", error);
    res.status(500).json({ message: "Server error while fetching job" });
  }
};

// 🟡 Update Job
const updateJob = async (req, res) => {
  try {
    const { id } = req.params;

    // ✅ 1️⃣ Validate Job ID
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid job ID format" });
    }

    const job = await Job.findById(id);
    if (!job) return res.status(404).json({ message: "Job not found" });

    // ✅ 2️⃣ Allowed fields for update
    const allowedFields = ["jobTitle", "minSalary", "maxSalary", "description"];

    // ✅ 3️⃣ Job Title Uniqueness Logic (case-insensitive, allow same job to keep same name)
    if (req.body.jobTitle !== undefined) {
      const newTitle = String(req.body.jobTitle).trim();

      if (newTitle === "") {
        return res.status(400).json({ message: "Job title cannot be empty" });
      }

      // Check if title is same as current (case-insensitive)
      const sameAsCurrent =
        (job.jobTitle || "").localeCompare(newTitle, undefined, { sensitivity: "accent" }) === 0 ||
        (job.jobTitle || "").toLowerCase() === newTitle.toLowerCase();

      if (!sameAsCurrent) {
        // Only check other jobs if title actually changed
        const existingJob = await Job.findOne({
          _id: { $ne: id },
          jobTitle: newTitle,
        }).collation({ locale: "en", strength: 2 }); // Case-insensitive

        if (existingJob) {
          return res.status(409).json({ message: "Job title already exists" });
        }
      }

      job.jobTitle = newTitle;
    }

    // ✅ 4️⃣ Update other allowed fields
    Object.keys(req.body).forEach((key) => {
      if (allowedFields.includes(key) && key !== "jobTitle") {
        job[key] = req.body[key];
      }
    });

    // ✅ 5️⃣ Save updated job
    const updatedJob = await job.save();

    res.status(200).json({
      message: "Job updated successfully",
      job: updatedJob,
    });
  } catch (error) {
    console.error("❌ Error updating job:", error);

    if (error.name === "ValidationError") {
      return res.status(400).json({ message: "Invalid data", error: error.message });
    }

    if (error.code === 11000 && error.keyPattern?.jobTitle) {
      return res.status(409).json({ message: "Job title must be unique" });
    }

    res.status(500).json({ message: "Server error while updating job" });
  }
};



// 🔴 Delete Job
const deleteJob = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid job ID format" });
    }

    const job = await Job.findById(id);
    if (!job) return res.status(404).json({ message: "Job not found" });

    await job.deleteOne();
    res.status(200).json({ message: "Job deleted successfully" });
  } catch (error) {
    console.error("❌ Error deleting job:", error);
    res.status(500).json({ message: "Server error while deleting job" });
  }
};

module.exports = {
  createJob,
  getJobs,
  getJobById,
  updateJob,
  deleteJob,
};
