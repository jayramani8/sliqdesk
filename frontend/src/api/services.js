import apiClient from './client';

export const authApi = {
  signup: (payload) => apiClient.post('/auth/signup', payload).then((r) => r.data.data),
  login: (payload) => apiClient.post('/auth/login', payload).then((r) => r.data.data),
  logout: () => apiClient.post('/auth/logout').then((r) => r.data),
  getProfile: () => apiClient.get('/auth/profile').then((r) => r.data.data),
};

export const membersApi = {
  list: () => apiClient.get('/members').then((r) => r.data.data),
  add: (payload) => apiClient.post('/members', payload).then((r) => r.data.data),
  updateRole: (memberId, role) =>
    apiClient.patch(`/members/${memberId}/role`, { role }).then((r) => r.data.data),
  remove: (memberId) => apiClient.delete(`/members/${memberId}`).then((r) => r.data.data),
};

export const ticketsApi = {
  stats: () => apiClient.get('/tickets/stats').then((r) => r.data.data),
  list: (params) =>
    apiClient.get('/tickets', { params }).then((r) => ({
      tickets: r.data.data,
      meta: r.data.meta,
    })),
  getById: (ticketId) => apiClient.get(`/tickets/${ticketId}`).then((r) => r.data.data),
  create: (payload) => apiClient.post('/tickets', payload).then((r) => r.data.data),
  update: (ticketId, payload) =>
    apiClient.patch(`/tickets/${ticketId}`, payload).then((r) => r.data.data),
  assign: (ticketId, assigneeId) =>
    apiClient.patch(`/tickets/${ticketId}/assign`, { assigneeId }).then((r) => r.data.data),
  listComments: (ticketId) =>
    apiClient.get(`/tickets/${ticketId}/comments`).then((r) => r.data.data),
  addComment: (ticketId, body) =>
    apiClient.post(`/tickets/${ticketId}/comments`, { body }).then((r) => r.data.data),
};
