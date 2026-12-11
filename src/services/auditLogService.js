import api from './api';

const auditLogService = {

    getLogs: async (filters = {}) => {
        const params = {};
        if (filters.action)     params.action      = filters.action;
        if (filters.actor)      params.actor       = filters.actor;
        if (filters.entityType) params.entity_type = filters.entityType;
        if (filters.dateFrom)   params.date_from   = filters.dateFrom;
        if (filters.dateTo)     params.date_to     = filters.dateTo;
        if (filters.page)       params.page        = filters.page;
        if (filters.page_size)  params.page_size   = filters.page_size;
        if (filters.vendor)     params.vendor      = filters.vendor;

        const res = await api.get('/audit_logs/', { params });
        return res.data;
    },

    getActionChoices: async () => {
        const res = await api.get('/audit_logs/action_choices/');
        return res.data;
    },

    getActors: async () => {
        const res = await api.get('/audit_logs/actors/');
        return res.data;
    },

    // every page, so the vendor filter is not cut off at the first one
    getVendorOptions: async () => {
        const vendors = [];
        let page = 1;
        let data;
        do {
            ({ data } = await api.get('/vendors/', { params: { page, page_size: 200 } }));
            if (Array.isArray(data)) return data;
            vendors.push(...(data.results || []));
            page += 1;
        } while (data.next);
        return vendors;
    },

    exportCsv: async (filters = {}) => {
    const params = {};
    if (filters.action)     params.action      = filters.action;
    if (filters.actor)      params.actor       = filters.actor;
    if (filters.entityType) params.entity_type = filters.entityType;
    if (filters.dateFrom)   params.date_from   = filters.dateFrom;
    if (filters.dateTo)     params.date_to     = filters.dateTo;
    if (filters.vendor)     params.vendor      = filters.vendor;
 
    const res = await api.get('/audit_logs/export_csv/', {
        params,
        responseType: 'blob',
    });
 
    const blob = new Blob([res.data], { type: 'text/csv' });
    const url  = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href     = url;
    link.download = `audit_logs_${Date.now()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    },

};

export default auditLogService;