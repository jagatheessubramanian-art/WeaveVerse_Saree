import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut,
  onAuthStateChanged,
  updateProfile
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  collection,
  addDoc,
  serverTimestamp
} from 'firebase/firestore';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyD8IJVTAS9_dHbAkmqoL6J19v7Kho8KEQQ',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'weaveverse-saree.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'weaveverse-saree',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'weaveverse-saree.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '194077657260',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:194077657260:web:04a63dbed6b880beb67709',
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || 'G-WYLLR7QYPD'
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const googleProvider = new GoogleAuthProvider();

export {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut,
  onAuthStateChanged,
  updateProfile,
  doc,
  getDoc,
  setDoc,
  collection,
  addDoc,
  serverTimestamp
};

/**
 * Fetches the user's Firestore profile, creating a standard 'user' profile if missing.
 * Security rules prevent clients from setting role to 'admin'.
 */
export async function syncUserProfile(firebaseUser, preferredName = '') {
  if (!firebaseUser) return null;
  const userRef = doc(db, 'users', firebaseUser.uid);
  const snap = await getDoc(userRef);

  if (snap.exists()) {
    const data = snap.data();
    return {
      id: firebaseUser.uid,
      name: data.name || firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'User',
      email: firebaseUser.email || data.email || '',
      role: data.role === 'admin' ? 'admin' : 'user',
      orders: Number(data.orders || 0)
    };
  }

  const profile = {
    name: preferredName || firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'User',
    email: firebaseUser.email || '',
    role: 'user',
    orders: 0,
    createdAt: serverTimestamp()
  };
  await setDoc(userRef, profile);
  return {
    id: firebaseUser.uid,
    name: profile.name,
    email: profile.email,
    role: 'user',
    orders: 0
  };
}
