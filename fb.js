import { FIREBASE } from './config.js';

const $ = id => document.getElementById(id);
const UIDK = 'mis-cuentas-uid';
const KEYS = ['mis-cuentas-v1', 'mis-cuentas-dirty', 'mis-cuentas-prev', 'mis-cuentas-rv'];
const limpiar = () => KEYS.forEach(k => localStorage.removeItem(k));

const ERR = {
  'auth/invalid-credential': 'Email o contraseña incorrectos.', 'auth/wrong-password': 'Contraseña incorrecta.', 'auth/user-not-found': 'No hay ninguna cuenta con ese email.',
  'auth/email-already-in-use': 'Ya hay una cuenta con ese email. Pulsa «Entrar».', 'auth/weak-password': 'La contraseña necesita al menos 6 caracteres.',
  'auth/invalid-email': 'Ese email no es válido.', 'auth/too-many-requests': 'Demasiados intentos. Espera un poco.', 'auth/network-request-failed': 'Sin conexión a internet.',
  'auth/operation-not-allowed': 'El acceso por email no está activado en Firebase.', 'auth/admin-restricted-operation': 'No se pueden crear cuentas nuevas.'
};

try {
  const B = 'https://www.gstatic.com/firebasejs/13.4.0/';
  const [{ initializeApp }, A, F] = await Promise.all([import(B + 'firebase-app.js'), import(B + 'firebase-auth.js'), import(B + 'firebase-firestore.js')]);
  const app = initializeApp(FIREBASE);
  const auth = A.getAuth(app); auth.languageCode = 'es';
  let db;
  try { db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) }); }
  catch { db = F.getFirestore(app); }

  // Misma forma que la base de datos de Claude: doc(ruta).get/set/onSnapshot
  const shim = uid => {
    const ref = p => F.doc(db, 'users', uid, 'app', String(p).split('/').pop());
    const wrap = s => ({ exists: s.exists(), data: () => s.data(), metadata: s.metadata });
    return {
      doc: p => {
        const r = ref(p);
        return {
          get: async () => wrap(await F.getDoc(r)),
          set: o => F.setDoc(r, o),
          onSnapshot: (cb, er) => F.onSnapshot(r, { includeMetadataChanges: true }, s => cb(wrap(s)), er)
        };
      }
    };
  };

  let entregado = false;
  A.onAuthStateChanged(auth, u => {
    if (!u) { document.body.classList.add('fuera'); $('login').hidden = false; return; }
    const prev = localStorage.getItem(UIDK);
    if (prev && prev !== u.uid) { limpiar(); localStorage.setItem(UIDK, u.uid); location.reload(); return; }
    if (!prev) { localStorage.setItem(UIDK, u.uid); if (!entregado && document.body.classList.contains('fuera')) { limpiar(); location.reload(); return; } }
    document.body.classList.remove('fuera'); $('login').hidden = true;
    const em = $('fbEmail'); if (em) em.textContent = u.email;
    if (!entregado) { entregado = true; window.__fbListo({ db: shim(u.uid), uid: u.uid }); }
  });

  // Formulario de acceso
  let crear = false;
  const msg = (t, cls = 'bad') => { const m = $('lgMsg'); m.hidden = !t; m.textContent = t || ''; m.className = 'lgmsg ' + cls; };
  $('lgMode').onclick = () => {
    crear = !crear; msg('');
    $('lgGo').textContent = crear ? 'Crear cuenta' : 'Entrar';
    $('lgMode').textContent = crear ? 'Ya tengo cuenta' : '¿Primera vez? Crear cuenta';
    $('lgPass').autocomplete = crear ? 'new-password' : 'current-password';
  };
  $('lgForgot').onclick = async () => {
    const em = $('lgEmail').value.trim(); if (!em) { msg('Escribe tu email arriba y vuelve a pulsar.'); return; }
    try { await A.sendPasswordResetEmail(auth, em); msg('Te he enviado un email para cambiar la contraseña.', 'good'); }
    catch (e) { msg(ERR[e.code] || e.message); }
  };
  $('lgForm').onsubmit = async e => {
    e.preventDefault(); msg('');
    const em = $('lgEmail').value.trim(), pw = $('lgPass').value;
    if (!em || !pw) { msg('Rellena el email y la contraseña.'); return; }
    $('lgGo').disabled = true;
    try { crear ? await A.createUserWithEmailAndPassword(auth, em, pw) : await A.signInWithEmailAndPassword(auth, em, pw); }
    catch (e2) { msg(ERR[e2.code] || e2.message); }
    finally { $('lgGo').disabled = false; }
  };
  document.addEventListener('click', async e => {
    if (e.target.id !== 'fbOut') return;
    if (!confirm('¿Cerrar sesión en este dispositivo? Tus datos siguen guardados en tu cuenta.')) return;
    await A.signOut(auth); limpiar(); localStorage.removeItem(UIDK); location.reload();
  });
} catch (e) {
  console.error(e);
  const m = $('lgMsg'); if (m) { m.hidden = false; m.textContent = 'No se ha podido conectar. Comprueba internet y vuelve a abrir la app.'; }
}
