// api.js
import axios from 'axios';

const API_BASE_URL = 'http://localhost:8000';

const api = axios.create({
    baseURL: API_BASE_URL,
    headers: {
        'Content-Type': 'application/json'
    }
});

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
    getLogs: () => api.get('/api/mood/'),
    createLog: (moodLog) => api.post('/api/mood/', moodLog),
    getStatistics: () => api.get('/api/mood/statistics'),
    deleteLog: (id) => api.delete(`/api/mood/${id}`),
    updateLog: (id, moodLog) =>
        api.patch(`/api/mood/${id}`, moodLog)};

// BREATHING
export const breathingAPI = {
    getSessions: () => api.get('/api/breathing/'),
    createSession: (data) => api.post('/api/breathing/', data),
    completeSession: (id) => api.post(`/api/breathing/${id}/complete`)
};

export default api;