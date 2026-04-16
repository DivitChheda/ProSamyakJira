import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
});

// Sync token with storage
api.interceptors.request.use((config) => {
  const token = sessionStorage.getItem('pt_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Handle unauthorized/errors
api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    if (error.response?.status === 401) {
      sessionStorage.removeItem('pt_token');
      window.location.reload();
    }
    return Promise.reject(error.response?.data || error.message);
  }
);


export default api;
