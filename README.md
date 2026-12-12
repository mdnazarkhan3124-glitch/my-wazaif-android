# My Wazaif – میرے وظائف (Android APK Project)

This project wraps your exact `my_wazaif.html` (in `www/index.html`) using Capacitor so all design, Urdu RTL layout, saved duas, counters, reminders, and localStorage persistence remain 100% identical.

## Option 1: Build APK Automatically on GitHub (No Android Studio Needed)
1. Upload this folder to a new GitHub repository.
2. Open the **Actions** tab and run **Build Android APK** (or push to `main`).
3. Download **My-Wazaif-APK** (`app-debug.apk`) from the workflow artifacts.

## Option 2: Build Locally with Android Studio
1. Install Node.js (v18+) and Android Studio.
2. Run in this folder:
   ```bash
   npm install
   npx cap add android
   npx cap sync android
   npx cap open android
   ```
3. In Android Studio, click **Build > Build Bundle(s) / APK(s) > Build APK(s)**.

## Installing the APK on Your Android Phone
1. Transfer `app-debug.apk` to your Android phone.
2. Tap the `.apk` file to open it.
3. If prompted, tap **Settings** and enable **Allow from this source** for your file manager/browser.
4. Tap **Install**, then open **My Wazaif – میرے وظائف**.
