import {
  createTask,
  getTasks,
  getTaskById,
  updateTask,
  deleteTask,
  getTasksSummary,
} from "../models/task.model.js";

export const createTaskController = async (req, res) => {
  try {
    if (!['Manager','Admin'].includes(req.user?.role)) {
      return res.status(403).json({ success: false, message: "Only admins can create tasks" });
    }

    let { title, description, assigned_to, due_date, percent_completed, status } = req.body;
    if (!title || typeof title !== 'string' || title.trim().length === 0) return res.status(400).json({ success: false, message: "Title is required" });

    percent_completed = percent_completed ? Number(percent_completed) : 0;
    if (!Number.isInteger(percent_completed) || percent_completed < 0 || percent_completed > 100) return res.status(400).json({ success: false, message: "percent_completed must be between 0 and 100" });

    const allowedStatuses = ['pending', 'in_progress', 'completed'];
    if (status && !allowedStatuses.includes(status)) return res.status(400).json({ success: false, message: "Invalid status" });

    if(req.user.role==='Manager'){
      const {findUserById}=await import('../models/user.model.js')
      if(!Number.isSafeInteger(Number(assigned_to)) || !assigned_to || (await findUserById(assigned_to))?.manager_id!==req.user.id)
        return res.status(403).json({message:'Assign work only to direct reports.'})
    }
    // If assigned_to provided, validate user exists
    if (assigned_to) {
      const { findUserById } = await import('../models/user.model.js');
      const asUser = await findUserById(assigned_to);
      if (!asUser) return res.status(400).json({ success: false, message: "Assigned user not found" });
    }

    const created_by = req.user.id;
    const task = await createTask(title, description || '', assigned_to || null, created_by, due_date || null, percent_completed, status || 'pending');

    // Emit activity update if needed
    try { global?.emitActivity?.('tasks:updated'); } catch (e) {}

    res.status(201).json({ success: true, data: task });
  } catch (error) {
    console.error("Error creating task:", error);
    res.status(500).json({ success: false, message: "Failed to create task", error: error.message });
  }
};

export const getTasksController = async (req, res) => {
  try {
    // If user is not admin, return only assigned tasks
    let { assignedTo } = req.query;

    if (!req.user) {
      return res.status(401).json({ success: false, message: "Authentication required" });
    }

    // If the requester is not an admin, default to their own tasks only when no assignedTo is specified.
    if (req.user.role !== 'Admin') {
      assignedTo = req.user.id;
    }

    const tasks = await getTasks(assignedTo);
    res.status(200).json({ success: true, data: tasks });
  } catch (error) {
    console.error("Error fetching tasks:", error);
    res.status(500).json({ success: false, message: "Failed to fetch tasks", error: error.message });
  }
};

export const updateTaskController = async (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body || {};

    if (!req.user) {
      return res.status(401).json({ success: false, message: "Authentication required" });
    }

    const task = await getTaskById(id);
    if (!task) {
      return res.status(404).json({ success: false, message: "Task not found" });
    }

    // Allow updating only if admin OR the assigned user
    if (req.user.role !== 'Admin' && String(task.assigned_to) !== String(req.user.id)) {
      return res.status(403).json({ success: false, message: "Not authorized to update this task" });
    }

    if(req.user.role!=='Admin' && Object.keys(updates).some(k=>!['status','percent_completed'].includes(k)))
      return res.status(403).json({message:'Only progress may be changed.'})
    // Validate updates
    if (typeof updates.percent_completed !== 'undefined') {
      const v = Number(updates.percent_completed);
      if (!Number.isInteger(v) || v < 0 || v > 100) return res.status(400).json({ success: false, message: 'percent_completed must be a number between 0 and 100' });
      updates.percent_completed = v;
    }

    if (typeof updates.status !== 'undefined') {
      const allowedStatuses = ['pending', 'in_progress', 'completed'];
      if (!allowedStatuses.includes(updates.status)) return res.status(400).json({ success: false, message: 'Invalid status' });
    }

    if (typeof updates.assigned_to !== 'undefined' && updates.assigned_to !== null) {
      const { findUserById } = await import('../models/user.model.js');
      const asUser = await findUserById(updates.assigned_to);
      if (!asUser) return res.status(400).json({ success: false, message: 'Assigned user not found' });
    }

    if ('title' in updates && (typeof updates.title !== 'string' || !updates.title.trim()))
      return res.status(400).json({message:'Enter a task title.'})
    delete updates.certified_by
    delete updates.certified_at
    if (updates.status === 'completed') updates.percent_completed = 100
    if (updates.status === 'pending') updates.percent_completed = 0
    if (updates.status === 'in_progress' && updates.percent_completed == null && task.status === 'completed') updates.percent_completed = 0
    if (updates.percent_completed != null && !updates.status)
      updates.status = updates.percent_completed === 100 ? 'completed' : updates.percent_completed ? 'in_progress' : 'pending'
    if (updates.status === 'in_progress' && updates.percent_completed === 100)
      return res.status(400).json({message:'Mark the task complete at 100%.'})
    if ((updates.status && updates.status !== 'completed') || ['title','description','assigned_to','due_date'].some(k=>k in updates)) {
      updates.certified_by = null
      updates.certified_at = null
    }

    // If an admin marks a task as completed, automatically set certification fields
    if (updates.status === 'completed' && req.user.role === 'Admin') {
      updates.certified_by = req.user.id;
      updates.certified_at = new Date();
      updates.percent_completed = 100;
    }

    const updated = await updateTask(id, updates);

    try { global?.emitActivity?.('tasks:updated'); } catch (e) {}

    res.status(200).json({ success: true, data: updated });
  } catch (error) {
    console.error("Error updating task:", error);
    res.status(500).json({ success: false, message: "Failed to update task", error: error.message });
  }
};

export const deleteTaskController = async (req, res) => {
  try {
    const { id } = req.params;

    if (!req.user || req.user.role !== 'Admin') {
      return res.status(403).json({ success: false, message: "Only admins can delete tasks" });
    }

    await deleteTask(id);
    res.status(200).json({ success: true, message: "Task deleted" });
  } catch (error) {
    console.error("Error deleting task:", error);
    res.status(500).json({ success: false, message: "Failed to delete task", error: error.message });
  }
};

export const getTasksSummaryController = async (req, res) => {
  try {
    if (!req.user) return res.status(401).json({ success: false, message: 'Authentication required' });

    const { assignedOnly } = req.query;

    // Only admins can get full summary; non-admins can request for a specific user or their own
    let data;
    if (req.user.role === 'Admin') {
      data = await getTasksSummary(null);
    } else {
      const userId = req.user.id;
      data = await getTasksSummary(userId);
    }

    res.status(200).json({ success: true, data });
  } catch (error) {
    console.error('Error fetching tasks summary:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch tasks summary', error: error.message });
  }
};