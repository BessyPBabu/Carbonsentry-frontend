import api from './api';

export const riskService = {
  getAllRiskProfiles: async (params = {}) => {
    const profiles = [];
    let page = 1;
    let data;
    do {
      const response = await api.get('/ai-validation/risk-profiles/', {
        params: { ...params, page, page_size: 200 }
      });
      data = response.data;
      if (Array.isArray(data)) return data;
      profiles.push(...(data.results || []));
      page += 1;
    } while (data.next);
    return profiles;
  },

  getVendorRiskProfile: async (vendorId) => {
    const response = await api.get('/ai-validation/risk-profiles/', {
      params: { vendor: vendorId }
    });
    const data = response.data;
    const results = Array.isArray(data) ? data : (data.results || []);
    return results.length > 0 ? results[0] : null;
  },

  getRiskStats: async () => {
    const response = await api.get('/ai-validation/risk-profiles/dashboard_stats/');
    return response.data;
  },

  getHighRiskVendors: async () => {
    const response = await api.get('/ai-validation/risk-profiles/high_risk/');
    return response.data;
  },

  recalculateRisk: async (profileId) => {
    const response = await api.post(`/ai-validation/risk-profiles/${profileId}/recalculate/`);
    return response.data;
  }
};