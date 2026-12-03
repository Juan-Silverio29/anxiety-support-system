// api.js
import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';

const api = axios.create({
    baseURL: API_BASE_URL,
    headers: {
        'Content-Type': 'application/json'
    }
});

const getAllPages = async (path) => {
    const pageSize = 500;
    const items = [];
    let skip = 0;

    while (true) {
        const response = await api.get(path, { params: { skip, limit: pageSize } });
        items.push(...response.data);
        if (response.data.length < pageSize) return items;
        skip += response.data.length;
    }
};

// Interceptor para agregar token automáticamente
api.interceptors.request.use((config) => {
    const token = localStorage.getItem('access_token');
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
}, (error) => {
    return Promise.reject(error);
});

api.interceptors.response.use(
  (response) => response,
  (error) => {

    if (error.response && error.response.status === 401) {

      localStorage.removeItem("access_token")
      window.location.href = "/login"

    }

    return Promise.reject(error)

  }
)

// AUTH
export const authAPI = {
    login: (credentials) => api.post('/api/auth/login', credentials),
    register: (user) => api.post('/api/auth/register', user),
    getCurrentUser: () => api.get('/api/auth/me')
};

// MOOD
export const moodAPI = {
    getLogs: (params) => api.get('/api/mood/', { params }),
    getAllLogs: () => getAllPages('/api/mood/'),
    createLog: (moodLog) => api.post('/api/mood/', moodLog),
    getStatistics: () => api.get('/api/mood/statistics'),
    deleteLog: (id) => api.delete(`/api/mood/${id}`),
    updateLog: (id, moodLog) =>
        api.patch(`/api/mood/${id}`, moodLog)};

// BREATHING
export const breathingAPI = {
    getSessions: () => api.get('/api/breathing/'),
    getAllSessions: () => getAllPages('/api/breathing/'),
    createSession: (data) => api.post('/api/breathing/', data),
    completeSession: (id) => api.post(`/api/breathing/${id}/complete`)
};

export default api;