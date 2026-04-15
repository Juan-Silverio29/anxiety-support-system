// exportData.js - Función para exportar datos a CSV en el frontend de React
export const exportToCSV = (data) => {

    const headers = ["Fecha", "Intensidad", "Contexto", "Notas"];

    const rows = data.map(log => [

        new Date(log.timestamp).toLocaleString(),

        log.intensity_level,

        log.context,

        log.notes

    ]);

    const csvContent = [headers, ...rows]

        .map(e => e.join(","))

        .join("\n");

    const blob = new Blob([csvContent], { type: 'text/csv' });

    const url = window.URL.createObjectURL(blob);

    const link = document.createElement('a');

    link.href = url;

    link.download = "mood_logs.csv";

    link.click();

};