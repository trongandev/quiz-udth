/**
 * CẤU HÌNH FIREBASE FIRESTORE CHO BẢNG XẾP HẠNG ONLINE (quiz-udth)
 *
 * Lưu ý Firestore Security Rules (tab Rules trong Firebase Console):
 *   rules_version = '2';
 *   service cloud.firestore {
 *     match /databases/{database}/documents {
 *       match /leaderboard/{docId} {
 *         allow read: if true;
 *         allow create, update: if request.resource.data.playerName is string
 *                               && request.resource.data.playerName.size() >= 1
 *                               && request.resource.data.playerName.size() <= 40
 *                               && request.resource.data.score is number
 *                               && request.resource.data.score >= 0
 *                               && request.resource.data.score <= 10;
 *       }
 *       match /learners/{playerId} {
 *         allow read: if true;
 *         allow create, update: if request.resource.data.playerName is string
 *                               && request.resource.data.playerName.size() >= 1
 *                               && request.resource.data.playerName.size() <= 40
 *                               && request.resource.data.masteredCount is number
 *                               && request.resource.data.masteredCount >= 0
 *                               && request.resource.data.masteredCount <= 900;
 *       }
 *     }
 *   }
 */
window.FIREBASE_CONFIG = {
  apiKey: "AIzaSyA15628UrWB4NIfptM2pDtK7f5ou1fiyYg",
  authDomain: "quiz-udth.firebaseapp.com",
  projectId: "quiz-udth",
  storageBucket: "quiz-udth.firebasestorage.app",
  messagingSenderId: "1064741120253",
  appId: "1:1064741120253:web:2603a1834f7f2871bcb694",
  measurementId: "G-P28VSRCF7X",
};
