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
- 🆘 **Opciones de apoyo** con recursos voluntarios y una pausa sensorial guiada
- 🤝 **Contactos de confianza** opcionales, con llamadas y mensajes siempre confirmados
- 🛡️ **Panel de administración** con control de acceso, métricas agregadas y gestión de recursos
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
- Python 3.11 o superior
- Node.js 20.19+ o 22.12+ (incluye npm; requisito de Vite 7)

### Ejecutar todo en Windows

Desde PowerShell, en la carpeta raíz del proyecto:

```powershell
powershell -ExecutionPolicy Bypass -File .\run-app.ps1
```

El script crea el entorno virtual de Python, instala las dependencias, genera `backend/.env` para desarrollo local si aún no existe e inicia el backend y el frontend. La base local usa `anxiety.db`. Si no tienes Node.js, instálalo desde [nodejs.org](https://nodejs.org/), vuelve a abrir PowerShell y ejecuta el script otra vez.

Los teléfonos, nombres y notas de contactos se cifran en la base de datos con una clave local guardada en `backend/.env`. Conserva ese archivo en un gestor seguro y respáldalo: si pierdes la clave, no se podrán descifrar los contactos. La configuración local no sustituye HTTPS ni la gestión segura de secretos para producción.

Al iniciar, la aplicación agrega de forma idempotente el rol `user` a las cuentas existentes y crea recursos de apoyo de México solo si el catálogo está vacío. El porcentaje de cuentas con promedio emocional >6 se calcula con registros de los últimos 30 días y se oculta si hay menos de 20 cuentas activas con registros. Este umbral reduce la exposición de grupos pequeños, pero no equivale a privacidad diferencial ni garantiza anonimato por sí solo.

Para promover de forma interactiva una cuenta existente a administradora, ejecuta desde la raíz:

```powershell
Push-Location .\backend
.\.venv\Scripts\python.exe -m app.promote_admin --email admin@example.com
Pop-Location
```

El comando exige escribir de nuevo el correo exacto en una terminal interactiva y no permite crear cuentas ni asignar roles desde el registro público. El panel muestra a los administradores únicamente el ID, correo, fecha de alta, estado y rol de cada cuenta; no da acceso a registros emocionales o contactos de confianza. Las cuentas desactivadas pierden acceso aunque conserven un token de sesión.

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

Consulta [DEPLOY.md](./DEPLOY.md) para configurar la PWA, desplegar la API con SQLite persistente en Railway y publicar el frontend en Vercel, además de las limitaciones de la alternativa gratuita Render + Vercel.

### Alcance actual

La aplicación registra intensidad de ansiedad autopercibida, muestra estadísticas y ofrece una respiración guiada. No incluye una evaluación clínica validada, insignias, estudios ni un protocolo de crisis. Las puntuaciones y sugerencias son orientativas y no sustituyen atención profesional.