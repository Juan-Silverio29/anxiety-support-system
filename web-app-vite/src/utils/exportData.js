// exportData.js - Función para exportar datos a CSV en el frontend de React
export const exportToCSV = (data) => {

    const headers = ["Fecha", "Intensidad", "Contexto", "Notas"];

    const escapeCell = (value) => {
        const text = String(value ?? '');
        const safeText = /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text;
        return `"${safeText.replaceAll('"', '""')}"`;
    };

    const rows = data.map(log => [
        new Date(log.timestamp).toLocaleString(),
        log.intensity_level,
        log.context,
        log.notes
    ]);

    const csvContent = [headers, ...rows]
        .map(row => row.map(escapeCell).join(","))
        .join("\r\n");

    const blob = new Blob(['\uFEFF', csvContent], { type: 'text/csv;charset=utf-8' });

    const url = window.URL.createObjectURL(blob);

    const link = document.createElement('a');

    link.href = url;

    link.download = "mood_logs.csv";

    link.click();
    window.setTimeout(() => window.URL.revokeObjectURL(url), 0);

};