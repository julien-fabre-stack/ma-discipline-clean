import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  deleteUser,
  inMemoryPersistence,
  initializeAuth,
  signInWithEmailAndPassword,
  type Auth,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore, setDoc, type Firestore } from 'firebase/firestore';
import type { RingAccess } from '@/types';
import { firebaseConfig } from './firebase';

/**
 * Boîte aux lettres de la bague.
 *
 * Le raccourci iPhone utilise un compte Firebase À PART, qui ne possède que son
 * propre espace : même si son mot de passe fuite, les données principales
 * restent hors de portée. L'app lit cette boîte via une seconde instance
 * Firebase, en mémoire, sans toucher à la session de l'utilisateur.
 */

const API = 'https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword';
const TIMEOUT_MS = 15_000;

export function ringUrls(a: RingAccess): { login: string; send: string } {
  return {
    login: `${API}?key=${firebaseConfig.apiKey}`,
    send: `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/(default)/documents/users/${a.uid}/app/data?updateMask.fieldPaths=brut`,
  };
}

function withTimeout<T>(p: Promise<T>): Promise<T> {
  let t: ReturnType<typeof setTimeout>;
  const limit = new Promise<never>((_, reject) => {
    t = setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS);
  });
  return Promise.race([p, limit]).finally(() => clearTimeout(t));
}

async function withRingApp<T>(fn: (auth: Auth, db: Firestore) => Promise<T>): Promise<T> {
  const app: FirebaseApp = initializeApp(firebaseConfig, `bague-${Date.now()}-${Math.random()}`);
  try {
    const auth = initializeAuth(app, { persistence: inMemoryPersistence });
    return await withTimeout(fn(auth, getFirestore(app)));
  } finally {
    deleteApp(app).catch(() => { /* déjà fermée */ });
  }
}

function randomHex(bytes: number): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Crée le compte du raccourci et vérifie qu'il peut écrire ET relire sa boîte. */
export function createRingAccess(): Promise<RingAccess> {
  return withRingApp(async (auth, db) => {
    const email = `bague-${randomHex(6)}@example.com`;
    const password = randomHex(12);
    const { user } = await createUserWithEmailAndPassword(auth, email, password);
    try {
      const ref = doc(db, 'users', user.uid, 'app', 'data');
      await setDoc(ref, { brut: '' });
      await getDocFromServer(ref);
    } catch (e) {
      await deleteUser(user).catch(() => { /* compte vide, sans conséquence */ });
      throw e;
    }
    return { uid: user.uid, email, password };
  });
}

/** Dernier texte déposé par le raccourci ('' si rien). */
export function readRing(a: RingAccess): Promise<string> {
  return withRingApp(async (auth, db) => {
    await signInWithEmailAndPassword(auth, a.email, a.password);
    const snap = await getDocFromServer(doc(db, 'users', a.uid, 'app', 'data'));
    const brut = snap.data()?.brut;
    return typeof brut === 'string' ? brut : '';
  });
}

/** Révoque l'accès : le raccourci ne peut plus rien envoyer. */
export function revokeRingAccess(a: RingAccess): Promise<void> {
  return withRingApp(async (auth, db) => {
    const { user } = await signInWithEmailAndPassword(auth, a.email, a.password);
    await setDoc(doc(db, 'users', a.uid, 'app', 'data'), { brut: '' });
    await deleteUser(user);
  });
}
