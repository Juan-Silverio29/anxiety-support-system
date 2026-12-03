export const getApiErrorMessage = (error, fallback) => {
    const detail = error?.response?.data?.detail;

    if (typeof detail === 'string') return detail;
    if (Array.isArray(detail)) {
        const messages = detail
            .map(item => item?.msg)
            .filter(message => typeof message === 'string');
        if (messages.length) return messages.join('. ');
    }

    return fallback;
};
