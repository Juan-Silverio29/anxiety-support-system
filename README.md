# 🌿 Anxiety Support System

![React](https://img.shields.io/badge/React-18.2-61DAFB?logo=react)
![Vite](https://img.shields.io/badge/Vite-5.0-646CFF?logo=vite)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?logo=css3)
![Status](https://img.shields.io/badge/status-functional-brightgreen)

## 📋 Descripción

**Anxiety Support System** es una aplicación web diseñada para ayudar a las personas a monitorear y gestionar sus niveles de ansiedad. Ofrece herramientas de seguimiento emocional, ejercicios de respiración guiada (técnica 4-7-8), análisis de tendencias y recomendaciones personalizadas.

## 🎯 Características Principales

- 📊 **Dashboard interactivo** con métricas en tiempo real
- 🧘 **Respiración Guiada 4-7-8** con animaciones y timer visual
- 📝 **Registro de Estado de Ánimo** con niveles de ansiedad (1-10)
- 📈 **Gráficos de tendencia** con Recharts
- 🗓️ **Mapa de calor emocional** para visualizar patrones
- 💡 **Recomendaciones personalizadas** basadas en el historial
- 🌙 **Modo Oscuro/Claro** con persistencia
- 📤 **Exportación de datos** a CSV
- 📱 **Diseño completamente responsive**

## 🛠️ Tecnologías Utilizadas

| Tecnología | Descripción |
|------------|-------------|
| React 18 | Biblioteca principal |
| Vite | Build tool y dev server |
| Recharts | Gráficos y visualizaciones |
| CSS3 | Estilos y animaciones |
| Axios | Peticiones HTTP |

## 🚀 Instalación y Ejecución

### Prerrequisitos
- Node.js (v18 o superior)
- npm o yarn

### Pasos

```bash
# 1. Clonar el repositorio
git clone https://github.com/TU-USUARIO/anxiety-support-system.git
cd anxiety-support-system

# 2. Instalar dependencias
npm install

# 3. Configurar variables de entorno
cp .env.example .env
# Editar .env con tu API URL

# 4. Iniciar en modo desarrollo
npm run dev

# 5. Construir para producción
npm run build