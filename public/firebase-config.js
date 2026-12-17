// ===== STEP 3 of the setup guide: paste YOUR Firebase web config here =====
// Firebase console > Project settings (gear icon) > General > Your apps > Web app > "SDK setup and configuration" > Config
// These values are not secret: the security rules (firestore.rules) protect the data.
export const firebaseConfig = {
  apiKey: "AIzaSyAfiV36QF24kBEDrzTXks8muBzR_RzVSww",
  authDomain: "ccm-workforce-management.firebaseapp.com",
  projectId: "ccm-workforce-management",
  storageBucket: "ccm-workforce-management.firebasestorage.app",
  messagingSenderId: "499183767884",
  appId: "1:499183767884:web:a496370c856b02131affe9",
  measurementId: "G-CMJDQ7TDNS"
};
// Internal e-mail domain used behind login IDs. Users never see or type it. Do not change after setup.
export const LOGIN_DOMAIN = "teamflow.local";
