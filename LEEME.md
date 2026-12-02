# Mis cuentas: cómo ponerla en marcha

La app funciona sola, sin Claude. Los datos se guardan en Firebase, un servicio de Google, en un proyecto que es solo suyo. El plan gratuito no pide tarjeta.

## 1. Crear el proyecto (con la cuenta de Google de ella)
1. Entra en https://console.firebase.google.com y pulsa **Crear proyecto**. Ponle de nombre «mis-cuentas». Google Analytics no hace falta.
2. En el menú, abre **Compilación → Authentication → Comenzar**. En «Método de acceso» activa **Correo electrónico/contraseña**.
3. Abre **Compilación → Firestore Database → Crear base de datos**.
   - Ubicación: `europe-southwest1` (Madrid).
   - Modo: **producción**.
   - En la pestaña **Reglas**, pega el contenido de `firestore.rules` y pulsa **Publicar**.
4. Pulsa el engranaje y luego **Configuración del proyecto**. En «Tus apps», pulsa el icono web **</>**, ponle un nombre y regístrala. Copia los datos de `firebaseConfig` en `js/config.js`.

## 2. Publicarla en internet (desde el Mac, en Terminal)
```
npm install -g firebase-tools
firebase login
cd ruta/a/la/carpeta/mis-cuentas
firebase use --add        # elige el proyecto mis-cuentas
firebase deploy
```
Al terminar te da la dirección de la app, del tipo `https://mis-cuentas-xxxx.web.app`. Si falta `npm`, instala Node.js desde https://nodejs.org.

## 3. Primer uso
1. Ella abre la dirección, pulsa **Crear cuenta** y sigue el asistente.
2. Recomendado: en Authentication → **Configuración** → «Acciones del usuario», desactiva la creación de cuentas. Así nadie más puede registrarse.
3. Para tenerla como app, sigue los pasos de **Ajustes → Instalar como app**.

## Para cambiar la app más adelante
Se editan los archivos y se vuelve a ejecutar `firebase deploy`. Los datos no se tocan.
