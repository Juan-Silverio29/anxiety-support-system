# 🌿 Anxiety Support System

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react)
![Vite](https://img.shields.io/badge/Vite-7-646CFF?logo=vite)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?logo=css3)
![Status](https://img.shields.io/badge/status-prototype-orange)

## 📋 Descripción

**Anxiety Support System** es un prototipo web para registrar intensidad de ansiedad autopercibida, revisar tendencias y probar una práctica de respiración. No es una herramienta de diagnóstico ni sustituye atención profesional.

## 🎯 Características Principales

- 📊 **Dashboard** con resúmenes del historial registrado
- 🧘 **Respiración Guiada 4-7-8** con animaciones y timer visual
- 📝 **Registro de Estado de Ánimo** con niveles de ansiedad (1-10)
- 📈 **Gráficos de tendencia** con Recharts
- 🗓️ **Mapa de calor emocional** para visualizar patrones
- 💡 **Mensajes orientativos** basados en promedios simples
- 🌙 **Modo Oscuro/Claro** con persistencia
- 📤 **Exportación de datos** a CSV
- 📱 **Diseño completamente responsive**

## 🛠️ Tecnologías Utilizadas

| Tecnología | Descripción |
|------------|-------------|
| React 19 | Biblioteca principal |
| Vite 7 | Build tool y dev server |
| Recharts | Gráficos y visualizaciones |
| CSS3 | Estilos y animaciones |
| Axios | Peticiones HTTP |

## 🚀 Instalación y Ejecución

### Prerrequisitos
- Node.js (v18 o superior)
- npm o yarn

### Cliente web (Vite)

```bash
# Desde la raíz del repositorio
cd web-app-vite
npm install
npm run dev
npm run build
```

### Pruebas de validación del backend (Windows)

```powershell
cd backend
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
```

Para apuntar el cliente a otro backend, crea `web-app-vite/.env.local` con `VITE_API_BASE_URL=https://tu-api.example`. No incluyas secretos en variables `VITE_*`; se publican en el bundle del navegador.

### Alcance actual

La aplicación registra intensidad de ansiedad autopercibida, muestra estadísticas y ofrece una respiración guiada. No incluye una evaluación clínica validada, insignias, estudios ni un protocolo de crisis. Las puntuaciones y sugerencias son orientativas y no sustituyen atención profesional.