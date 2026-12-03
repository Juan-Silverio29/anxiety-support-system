# Verifica CORS desde el puerto 5174 (donde arranco Vite cuando el 5173 esta ocupado)
$r = curl.exe -s -i -X OPTIONS http://localhost:8000/api/auth/register -H "Origin: http://localhost:5174" -H "Access-Control-Request-Method: POST" -H "Access-Control-Request-Headers: content-type"
$r
