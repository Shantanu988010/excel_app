import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 30000
});

export async function fetchCalendarTasks(filters = {}) {
  const response = await api.get('/calendar/tasks', {
    params: filters
  });

  return response.data?.tasks || [];
}

export async function createCalendarTask(task) {
  const response = await api.post('/calendar/tasks', task);
  return response.data;
}

export async function updateCalendarTask(id, task) {
  const response = await api.put(`/calendar/tasks/${id}`, task);
  return response.data;
}

export async function deleteCalendarTask(id) {
  const response = await api.delete(`/calendar/tasks/${id}`);
  return response.data;
}
