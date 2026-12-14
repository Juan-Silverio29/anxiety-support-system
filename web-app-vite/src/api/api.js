// api.js
import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000';
export const AUTH_COOKIE_MODE = import.meta.env.VITE_AUTH_COOKIE_MODE === 'true';

const api = axios.create({
    baseURL: API_BASE_URL,
    withCredentials: AUTH_COOKIE_MODE,
    timeout: 65000, // Render Free puede tardar ~1 min en despertar tras un cold start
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
    const token = AUTH_COOKIE_MODE ? null : localStorage.getItem('access_token');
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

    if (error.response?.status === 401) {
      const authEndpoint = ['/api/auth/me', '/api/auth/login', '/api/auth/logout']
        .includes(error.config?.url);
      if (authEndpoint) {
        localStorage.removeItem('access_token');
      } else {
        // No despejar el token ni redirigir en endpoints de usuario (p. ej.
        // enviar un comentario): el usuario conserva su texto y ve el mensaje
        // de sesion expirada en el formulario en lugar de perder el borrador.
        error.handledSessionRedirect = true;
      }
    }

    return Promise.reject(error)

  }
)

// AUTH
export const authAPI = {
    login: (credentials) => api.post('/api/auth/login', credentials),
    googleLogin: (credential) => api.post('/api/auth/google', credential),
    register: (user) => api.post('/api/auth/register', user),
    getCurrentUser: () => api.get('/api/auth/me'),
    updateUsername: (payload) => api.patch('/api/auth/me', payload),
    logout: () => api.post('/api/auth/logout')
};

export const trustedContactsAPI = {
    list: () => api.get('/api/trusted-contacts/'),
    create: (contact) => api.post('/api/trusted-contacts/', contact),
    update: (id, contact) => api.put(`/api/trusted-contacts/${id}`, contact),
    delete: (id) => api.delete(`/api/trusted-contacts/${id}`)
};

export const supportResourcesAPI = {
    list: () => api.get('/api/support-resources/')
};

export const feedbackAPI = {
    submit: (feedback) => api.post('/api/feedback/', feedback)
};

export const pulseSurveyAPI = {
    getActive: () => api.get('/api/pulse-surveys/active'),
    vote: (surveyId, answer) =>
        api.post(`/api/pulse-surveys/${surveyId}/votes`, { answer })
};

export const aiGuideAPI = {
    reframe: (thought) => api.post('/api/ai/reframe', { thought })
};

export const adminAPI = {
    getMetrics: () => api.get('/api/admin/metrics'),
    getUsers: (params) => api.get('/api/admin/users', { params }),
    setUserStatus: (id, is_active) =>
        api.patch(`/api/admin/users/${id}/status`, { is_active }),
    getSupportResources: () => api.get('/api/admin/support-resources'),
    createSupportResource: (resource) => api.post('/api/admin/support-resources', resource),
    updateSupportResource: (id, resource) =>
        api.put(`/api/admin/support-resources/${id}`, resource),
    setSupportResourceStatus: (id, is_active) =>
        api.patch(`/api/admin/support-resources/${id}/status`, { is_active }),
    getFeedback: (params) => api.get('/api/admin/feedback/', { params }),
    setFeedbackStatus: (id, status) =>
        api.patch(`/api/admin/feedback/${id}/status`, { status }),
    getPulseSurveys: () => api.get('/api/admin/pulse-surveys/'),
    createPulseSurvey: (survey) => api.post('/api/admin/pulse-surveys/', survey),
    setPulseSurveyStatus: (id, is_active) =>
        api.patch(`/api/admin/pulse-surveys/${id}/status`, { is_active })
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