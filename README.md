# Eye Disease Diagnosis Mobile Application

**Offline-First & Dual-Mode On-Device AI Diagnostic Application**  
*Final-Year Engineering Project*

---

## 📱 Project Overview

**Eye Disease Diagnosis (EyeGuard AI)** is a complete, production-ready React Native mobile application built entirely in **JavaScript** for clinical eye disease screening.

The application implements a **3-stage sequential neural pipeline** using on-device **TensorFlow Lite (.tflite)** models with early-exit gating to diagnose eye pathologies in real time without sending patient photos to external servers. It also supports connecting to a remote **REST API backend** via configurable networking for distributed hospital deployments.

### Diagnosed Eye Conditions
1. **Cataract**
2. **Conjunctivitis**
3. **Uveitis**
4. **Eyelid Tumor**
5. **Healthy Eye (No Pathology)**

---

## 🛠️ Technologies & Stack

* **Mobile Framework:** React Native CLI (v0.76.1)
* **Language:** JavaScript ONLY (ES6+, JSX, No TypeScript)
* **Navigation:** React Navigation v7 (Native Stack + Bottom Tab Bar)
* **HTTP Client:** Axios (Interceptors, Bearer Auth, Multipart FormData)
* **Local Persistence:** `@react-native-async-storage/async-storage`
* **Media & Camera:** `react-native-image-picker` with runtime permission guards
* **On-Device Inference:** `react-native-fast-tflite` (v1.5.1) with C++ / GPU / NNAPI delegates
* **Styling:** Vanilla React Native `StyleSheet` with dark slate healthcare aesthetic

---

## 📁 Directory Structure

```text
src/
├── api/
│   ├── client.js                  # Centralized Axios client & error interceptor
│   ├── authApi.js                 # Login, register, profile API with on-device fallback
│   ├── diagnosisApi.js            # Multipart image upload & on-device TFLite execution
│   ├── historyApi.js              # Diagnostic history retrieval, caching, & deletion
│   └── index.js                   # API entry point
├── components/
│   ├── CustomButton.js            # Primary, secondary, outline, danger buttons
│   ├── CustomInput.js             # Text input with password visibility toggle
│   ├── LoadingIndicator.js        # Clinical loading spinner
│   ├── ErrorMessage.js            # Formatted error banner with retry
│   ├── PredictionCard.js          # Diagnosis report, confidence meter & probability bars
│   ├── HistoryCard.js             # List card for past evaluations
│   ├── ImagePickerButton.js       # Camera & gallery source selection cards
│   ├── Header.js                  # Screen header with title & back navigation
│   ├── EmptyState.js              # Empty screen placeholder
│   └── index.js                   # UI components export
├── constants/
│   ├── colors.js                  # Healthcare dark-slate color palette
│   ├── config.js                  # API base URL, timeout, and medical disclaimers
│   └── index.js                   # Constants export
├── navigation/
│   ├── RootNavigator.js           # Splash screen & authentication state gate
│   ├── AuthNavigator.js           # Login & Register stack
│   ├── AppNavigator.js            # Bottom tabs (Home, Diagnose, History, Profile)
│   └── index.js                   # Navigation entry point
├── screens/
│   ├── auth/
│   │   ├── LoginScreen.js         # User login with validation & error handling
│   │   └── RegisterScreen.js      # User registration with password confirm
│   ├── home/
│   │   └── HomeScreen.js          # Clinician dashboard, quick actions, how it works
│   ├── diagnosis/
│   │   ├── ImageSelectionScreen.js# Camera & gallery picker with capture tips
│   │   ├── ImagePreviewScreen.js  # Photo review & resolution details
│   │   ├── DiagnosisLoadingScreen.js # Multi-stage neural scan animation
│   │   └── DiagnosisResultScreen.js  # Diagnostic report with probability distribution
│   ├── history/
│   │   ├── HistoryScreen.js       # Past evaluations list with pull-to-refresh
│   │   └── PredictionDetailScreen.js # 3-stage audit details & record deletion
│   └── profile/
│       ├── ProfileScreen.js       # User identity & evaluation telemetry
│       └── SettingsScreen.js      # On-Device vs. Remote server URL configuration
├── services/
│   ├── storage.js                 # AsyncStorage wrapper with Node.js in-memory driver
│   ├── authContext.js             # React Context session provider
│   ├── predictionService.js       # On-device inference coordinator
│   └── index.js                   # Services export
├── models/
│   ├── assets/
│   │   ├── disease_binary_classifier.tflite     # Model 2: Binary pathology classifier
│   │   └── disease_multiclass_classifier.tflite # Model 3: Multiclass classifier
│   ├── objectDetector.js          # Model 1 adapter (human eye detection)
│   ├── diseaseBinaryClassifier.js # Model 2 adapter (healthy vs diseased)
│   ├── diseaseMultiClassifier.js  # Model 3 adapter (specific disease class)
│   └── fastTfliteEngine.js        # React Native fast TFLite native runner
└── preprocessing/                 # Decode, quality check, resize, & Float32 tensor formatting
```

---

## ⚡ 3-Stage Sequential ML Architecture

The application executes inference using a cascaded triage workflow:

```text
                     [ Camera / Gallery Image ]
                                 │
                                 ▼
                     [ preprocessImage(image) ]
                                 │
                         Succeeded? ──NO──> [ Status: 'FAILED' ]
                                 │
                                YES
                                 ▼
                    [ Model 1: Object Detector ]
                     (External Human Eye Check)
                                 │
                         Valid Eye? ──NO──> [ Exit: 'OBJECT_NOT_FOUND' ]
                                 │
                                YES
                                 ▼
                 [ Model 2: Binary Classifier ]
                 (disease_binary_classifier.tflite)
                                 │
                         Pathology? ──NO──> [ Exit: 'COMPLETED_NO_DISEASE' ]
                                 │           (Healthy Eye Saved to History)
                                YES
                                 ▼
               [ Model 3: Multiclass Classifier ]
             (disease_multiclass_classifier.tflite)
                                 │
                                 ▼
               [ Diagnosis: COMPLETED_DISEASE_DETECTED ]
             (Cataract | Conjunctivitis | Uveitis | Eyelid Tumor)
```

---

## 🚀 Installation & Setup

### 1. Requirements
* **Node.js:** v18.0.0 or higher
* **Java Development Kit (JDK):** JDK 17
* **Android Studio:** Android SDK Platform 34+, Android SDK Build-Tools 34.0.0+
* **Physical Android Device or Android Emulator**

### 2. Install Dependencies
```powershell
npm install
```

### 3. Run Unit & Architecture Tests
The project includes automated tests for all architectural layers (models, preprocessing, persistence, pipeline gating, APIs):
```powershell
# Run all test suites
npm test

# Run individual suites
npm run test:app           # Frontend components, storage, formatters, and APIs
npm run test:pipeline      # 3-stage inference pipeline gating logic
npm run test:preprocessing # Image decoding, bilinear resizer, and float32 tensor
npm run test:storage       # Storage repository persistence
npm run test:models        # Model adapter lifecycle state machine
```

---

## 🌐 Backend Networking & Configuration

The application features a **Dual-Engine Architecture**:

### Option A: 100% On-Device Mode (Default / College Demonstration)
* No external server or internet required.
* Models run directly on the smartphone CPU/GPU using `react-native-fast-tflite`.
* Diagnostic records and authentication are stored in local `AsyncStorage`.
* Works out of the box with `API_BASE_URL: ""` in `src/constants/config.js`.

### Option B: Remote REST API Server Mode
To connect the mobile app to an external backend server:
1. Open the app $\rightarrow$ navigate to **Profile** $\rightarrow$ **Settings**.
2. Enter your server's base URL (or set `API_BASE_URL` in `src/constants/config.js`):
   * **Testing on a Physical Android Phone:**
     ```text
     http://<YOUR_COMPUTER_WIFI_IP>:8000/api
     Example: http://192.168.1.15:8000/api
     ```
     > **Do NOT use `localhost`** on a physical phone, because `localhost` refers to the phone itself.
   * **Testing on Android Studio Emulator:**
     ```text
     http://10.0.2.2:8000/api
     ```
3. Tap **Test Connection** to verify server reachability.
4. Tap **Save URL**.

---

## 📱 Running the Mobile Application

### Step 1: Start the Metro Bundler
```powershell
npm start
```

### Step 2: Launch Android App
In a separate terminal:
```powershell
npm run android
```

---

## ⚠️ Medical Disclaimer
> **AI-generated predictions are intended for informational purposes only and are not a substitute for professional medical diagnosis or treatment. Please consult a qualified eye-care professional.**
