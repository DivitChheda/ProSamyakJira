import axios, { AxiosInstance, AxiosResponse, InternalAxiosRequestConfig } from 'axios';

// Extend AxiosInstance to reflect that interceptors return data instead of response object
export interface ApiInstance extends AxiosInstance {
  get<T = any, R = T, D = any>(url: string, config?: any): Promise<R>;
  post<T = any, R = T, D = any>(url: string, data?: D, config?: any): Promise<R>;
  put<T = any, R = T, D = any>(url: string, data?: D, config?: any): Promise<R>;
  patch<T = any, R = T, D = any>(url: string, data?: D, config?: any): Promise<R>;
  delete<T = any, R = T, D = any>(url: string, config?: any): Promise<R>;
}

const api = axios.create({
  baseURL: '/api',
}) as ApiInstance;

// Sync token with storage
api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = sessionStorage.getItem('pt_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Handle unauthorized/errors
api.interceptors.response.use(
  (response: AxiosResponse) => response.data,
  (error) => {
    if (error.response?.status === 401) {
      sessionStorage.removeItem('pt_token');
    }
    return Promise.reject(error.response?.data || error.message);
  }
);

export default api;
