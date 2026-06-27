// ================================================================
// 🔥 FIREBASE CONFIG
// ================================================================
const firebaseConfig = {
  apiKey: "AIzaSyA50tvlpKAs_lTWteNgkUy41U_x3Zvca0s",
  authDomain: "shoping-online-295.firebaseapp.com",
  projectId: "shoping-online-295",
  storageBucket: "shoping-online-295.firebasestorage.app",
  messagingSenderId: "980109767302",
  appId: "1:980109767302:web:d942a08bac4048dd4e1707",
};

firebase.initializeApp(firebaseConfig);

const auth = firebase.auth();
const db = firebase.firestore();
const storage = firebase.storage();

db.enablePersistence().catch(err => console.warn('Persistence error:', err));

console.log('✅ Firebase initialized');