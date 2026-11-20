# Physical Device Verification Checklist — OS-Level App Blocking (iOS & Android)

**App Identifier**: `ch.atentia.clinical` (`ATENTIA`)  
**Apple Developer Team**: `U3YT2CXH58`  
**Scope**: End-to-end physical device verification of genuine OS-level app blocking (targeting **Instagram**) across iOS (`FamilyControls` / `ManagedSettings` / `DeviceActivity`) and Android (`UsageStatsManager` / `AppMonitorService` / `ShieldOverlayActivity` / `BootReceiver`).  
**Release Safety Mandate (R5)**: Use **local Debug / Development builds only**. **NEVER trigger App Store Connect uploads, archive-and-distribute actions, or alter live App Store Connect Build #7 (`Waiting for Review`).** Never commit Apple certificates, `.p12`, `.mobileprovision`, `.p8`, or Android `.keystore`/`.jks` files into Git.

---

## 1. Pre-Flight Web & Native Sync

Before deploying to either physical device:

1. Verify automated web checks and Capacitor sync pass from the repository root (`c:\Users\Taha\Desktop\brain` or macOS clone):
   ```bash
   npm run typecheck
   npm run build
   npm test
   npx cap sync
   ```
2. Confirm `capacitor.config.ts` (`appId: 'ch.atentia.clinical'`, `webDir: 'dist'`) synced cleanly to `ios/App/App/public/` and `android/app/src/main/assets/public/`.
3. Confirm `git status` shows zero signing certificates, provisioning profiles, or API secrets tracked in the repo.

---

## 2. Physical iPhone Verification (`Team U3YT2CXH58` / `ch.atentia.clinical`)

> **Why a physical iPhone is mandatory**: Apple's `FamilyControls` (`AuthorizationCenter`), `FamilyActivityPicker`, `ManagedSettingsStore`, and `DeviceActivityMonitor` extensions do **not** enforce app shields in the iOS Simulator.

### 2.1 Prerequisites & R5 Build #7 Safety
- Physical iPhone running **iOS 16.0+** (individual `FamilyControls` shielding requires iOS 16+; `IPHONEOS_DEPLOYMENT_TARGET` is `15.0` with graceful fallback on iOS 15).
- **Instagram** installed on the iPhone from the App Store.
- iPhone **Settings -> Screen Time** enabled.
- Mac with Xcode connected to the iPhone, signed into Apple Developer Team **`U3YT2CXH58`**.
- **R5 Build #7 Check**: Confirm Xcode Scheme action is **Run (Debug)** to your tethered iPhone — do **not** run **Product -> Archive -> Distribute App** to App Store Connect, preserving live Build #7 (`Waiting for Review`).

### 2.2 `com.apple.developer.family-controls` Entitlement Check (Pending vs. Approved)
1. Open `ios/App/App.xcodeproj` in Xcode.
2. Inspect target **`App`** (`ch.atentia.clinical`) -> **Signing & Capabilities**:
   - Team: `U3YT2CXH58`
   - Capabilities: `Family Controls` (`com.apple.developer.family-controls`) and `App Groups` (`group.ch.atentia.clinical`).
3. Verify the same capabilities (`com.apple.developer.family-controls` + `group.ch.atentia.clinical`) on all three extension targets:
   - `DeviceActivityMonitorExtension` (`ch.atentia.clinical.DeviceActivityMonitorExtension`)
   - `ShieldConfigurationExtension` (`ch.atentia.clinical.ShieldConfigurationExtension`)
   - `ShieldActionExtension` (`ch.atentia.clinical.ShieldActionExtension`)
4. **Verify Entitlement Status Handling**:
   - [ ] **Path A — `entitlement_pending` (Apple approval still pending on Team `U3YT2CXH58`)**:
     - Launch ATENTIA and open **Focus Shield**.
     - Confirm ATENTIA does **not** crash, reports `familyControlsEntitlementStatus: 'entitlement_pending'` (distinct from user `'denied'`), explains that Apple Family Controls entitlement approval is pending, and keeps `osEnforced: false` truthfully when starting a local focus timer.
   - [ ] **Path B — `approved` (Entitlement active on provisioning profile)**:
     - Confirm `familyControlsEntitlementStatus: 'approved'` and proceed through Sections 2.3–2.7 below.

### 2.3 Screen Time Authorization Prompt
- [ ] In ATENTIA **Focus Shield**, tap **Authorize Screen Time**.
- [ ] Confirm the native iOS Screen Time permission prompt displays the localized `NSFamilyControlsUsageDescription` (verify both **English** and **Turkish** device/app locales).
- [ ] *(Optional negative test)* Tap **Don't Allow** -> confirm status transitions cleanly to `'denied'` and offers **Open Settings** without crashing.
- [ ] Authenticate with Face ID / Screen Time passcode and tap **Continue** -> confirm `authorizationStatus: 'approved'`.

### 2.4 `FamilyActivityPicker` Instagram Selection
- [ ] Tap **Select Distracting Apps** in Focus Shield.
- [ ] Confirm Apple's native `FamilyActivityPicker` sheet opens.
- [ ] Locate **Instagram** (under **Social** or via search), select it, and tap **Done**.
- [ ] Confirm ATENTIA updates `iosSelection.selectionCount` (>= 1) and persists the selection token in App Group `group.ch.atentia.clinical`.
- [ ] Force-quit ATENTIA from the iOS App Switcher and relaunch -> confirm Instagram selection count persists.

### 2.5 Active Focus Session & Shield UI
- [ ] Start a **Focus Session** (e.g., 15 or 25 minutes, Strict Mode ON) with Instagram selected.
- [ ] Confirm ATENTIA shows the active countdown timer and `osEnforced: true`.
- [ ] Press Home and tap **Instagram**.
- [ ] **Expected Result**:
  - [ ] iOS immediately blocks Instagram and displays ATENTIA's `ShieldConfigurationExtension` screen.
  - [ ] Shield UI uses ATENTIA's original clinical styling (no Opal faceted rings, zero XP/gems/levels).
  - [ ] Tapping the shield's primary action (`ShieldActionExtension`) dismisses/closes Instagram without bypassing the shield.
- [ ] Reopen ATENTIA -> confirm `blockedAttemptCount` incremented accurately (>= 1).
- [ ] Complete or stop the Focus Session (when Strict Mode is OFF) -> tap **Instagram** -> confirm Instagram opens normally immediately.

### 2.6 Scheduled Block (`DeviceActivityMonitorExtension`)
- [ ] Create and enable a **Focus Schedule** starting **2 minutes from current device time** (minimum 15-minute window as required by iOS `DeviceActivitySchedule`) with Instagram selected.
- [ ] Background or force-quit ATENTIA before the schedule start minute.
- [ ] Once the scheduled start time arrives, tap **Instagram**.
- [ ] **Expected Result**: `DeviceActivityMonitorExtension` (`intervalDidStart`) activates `ManagedSettingsStore` shields autonomously, displaying ATENTIA's Shield UI over Instagram.
- [ ] After the schedule end time passes (or after disabling the schedule in ATENTIA), verify Instagram opens normally.

### 2.7 Data Wipe (`wipeAllUserData`)
- [ ] While a schedule or active shield is configured, trigger **Erase All Local Data** in ATENTIA Settings.
- [ ] Confirm `wipeAllUserData()` clears IndexedDB, `Preferences`, `localStorage`, and disarms active shields/schedules so **Instagram** opens normally.

---

## 3. Physical Android Verification (`ch.atentia.clinical`)

### 3.1 Prerequisites
- Physical Android device (recommended **Android 11–15 / API 30–35** to validate `<queries>`, `POST_NOTIFICATIONS`, and `FOREGROUND_SERVICE_SPECIAL_USE` on `targetSdk 36`).
- **Instagram (`com.instagram.android`)** installed from Google Play.
- **Developer Options -> USB Debugging** enabled (`adb devices` lists your device).
- Build and install the local Debug APK:
  - **Windows (PowerShell)**:
    ```powershell
    cd android
    .\gradlew.bat testDebugUnitTest assembleDebug
    adb install -r app\build\outputs\apk\debug\app-debug.apk
    ```
  - **macOS / Linux (Bash/Zsh)**:
    ```bash
    cd android
    ./gradlew testDebugUnitTest assembleDebug
    adb install -r app/build/outputs/apk/debug/app-debug.apk
    ```

### 3.2 Permission Onboarding (`UsageStatsManager`, Overlay & Notifications)
1. Fresh-install (or clear state via `adb shell pm clear ch.atentia.clinical`) and open **ATENTIA -> Focus Shield**.
2. **Partial-Permission State Detection**:
   - [ ] Confirm initial capabilities report `usageStatsGranted: false`, `overlayGranted: false`, `notificationsGranted: false` (on Android 13+), and readiness prevents claiming `osEnforced: true`.
3. **Usage Access (`PACKAGE_USAGE_STATS` / `UsageStatsManager`)**:
   - [ ] Tap **Grant Usage Access** -> confirm Android opens **Settings -> Apps -> Special app access -> Usage access**.
   - [ ] Enable **Permit usage access** for **ATENTIA**.
   - [ ] Return to ATENTIA -> confirm `usageStatsGranted: true` while `overlayGranted: false` (partial readiness still prompts for Overlay).
4. **Display Over Other Apps (`SYSTEM_ALERT_WINDOW`)**:
   - [ ] Tap **Grant Display Over Other Apps** -> confirm Android opens **Display over other apps**.
   - [ ] Enable **Allow display over other apps** for **ATENTIA**.
   - [ ] Return to ATENTIA -> confirm `overlayGranted: true`.
5. **Notifications (`POST_NOTIFICATIONS` on Android 13+)**:
   - [ ] Tap **Enable Notifications** and tap **Allow** -> confirm `notificationsGranted: true`.
6. *(OEM Battery Optimization Note)*: On Samsung / Xiaomi / OnePlus devices, set **Battery** to **Unrestricted** for ATENTIA if testing extended background schedules.

### 3.3 `com.instagram.android` App Selection
- [ ] Tap **Select Distracting Apps** in Focus Shield.
- [ ] Confirm `getInstalledApps()` lists launchable apps including **Instagram (`com.instagram.android`)** (confirming `<queries>` visibility on Android 11+).
- [ ] Select **Instagram (`com.instagram.android`)** and save.
- [ ] Force-stop ATENTIA (`adb shell am force-stop ch.atentia.clinical`) and reopen -> confirm `com.instagram.android` selection remains persisted.

### 3.4 Active Session, `AppMonitorService` & `ShieldOverlayActivity` Intercept
- [ ] Start a **Focus Session** (e.g., 15 minutes) with `com.instagram.android` selected.
- [ ] Pull down the notification shade -> confirm the `AppMonitorService` persistent foreground notification is active.
- [ ] Press **Home** and launch **Instagram** from:
  - [ ] Home screen / App Drawer
  - [ ] Android Recents switcher
- [ ] **Expected Result**:
  - [ ] `AppMonitorService` detects `com.instagram.android` via `UsageStatsManager` / `UsageEvents` and launches **`ShieldOverlayActivity`** over Instagram within ~0.5–1.5s.
  - [ ] `ShieldOverlayActivity` displays ATENTIA's clinical intercept UI (zero XP/gems/Opal branding) and blocks Android **Back** navigation into Instagram.
  - [ ] Tapping the exit/return action leaves Instagram cleanly.
- [ ] Reopen ATENTIA -> confirm `blockedAttemptCount` incremented accurately.
- [ ] Stop or complete the session -> confirm foreground notification disappears and **Instagram** opens normally.

### 3.5 Scheduled Block & Reboot (`BootReceiver`) Verification
- [ ] Create and enable a **Focus Schedule** covering the **current time window** (including today's weekday) with `com.instagram.android` selected.
- [ ] Confirm opening **Instagram** is intercepted by `ShieldOverlayActivity`.
- [ ] Reboot the physical Android device:
  ```bash
  adb reboot
  ```
- [ ] Unlock the phone after boot and wait **15–30 seconds** for `ACTION_BOOT_COMPLETED`.
- [ ] Verify `AppMonitorService` is running after boot:
  - Pull down the Android notification shade and confirm the persistent ATENTIA Focus Shield foreground service notification is active without launching ATENTIA manually.
  - Confirm via `adb` service inspection:
    - **Windows (PowerShell)**:
      ```powershell
      adb shell dumpsys activity services ch.atentia.clinical | Select-String -Pattern "AppMonitorService|ServiceRecord"
      ```
    - **macOS / Linux (Bash/Zsh)**:
      ```bash
      adb shell dumpsys activity services ch.atentia.clinical | grep -iE "AppMonitorService|ServiceRecord"
      ```
- [ ] Launch **Instagram** from the Home screen / App Drawer after reboot.
- [ ] **Expected Result**:
  - [ ] `BootReceiver` restores persisted schedules and restarts `AppMonitorService` automatically without launching ATENTIA manually (confirmed by `dumpsys activity services` and the persistent foreground notification).
  - [ ] Attempting to open **Instagram** after reboot is immediately intercepted by **`ShieldOverlayActivity`**.

### 3.6 Data Wipe (`wipeAllUserData`)
- [ ] Open ATENTIA Settings -> **Erase All Local Data** -> confirm active shields/schedules stop, `localStorage` and `Preferences` and IndexedDB clear completely, and **Instagram** opens normally.

---

## 4. Verification Sign-Off

| Platform | Device & OS | Build / Commit | Permissions / Entitlement | Instagram Block | Schedule / Reboot | Data Wipe | Tester & Date |
|---|---|---|---|---|---|---|---|
| iOS (`ch.atentia.clinical`) | | Debug (Team `U3YT2CXH58`) | [ ] Approved / [ ] Pending | [ ] Pass / [ ] N/A | [ ] Pass / [ ] N/A | [ ] Pass | |
| Android (`ch.atentia.clinical`) | | `assembleDebug` | [ ] Usage + Overlay + Notif | [ ] Pass | [ ] Pass (`BootReceiver`) | [ ] Pass | |

---

## 5. Subscription, Restore Purchases & Manage Subscription (Sandbox)

Use **Sandbox StoreKit (iOS)** / **Play license-tester account (Android)** only. Do not touch live App Store Connect Build #7 (`Waiting for Review`).

- [ ] **Restore Purchases**: Settings -> **Restore Purchases** -> confirm Pro status appears immediately (no relaunch) after a prior sandbox purchase. Expected Result: "Atentia Pro Active" badge. Pass / Fail: [ ] Pass / [ ] Fail
- [ ] **Manage Subscription (1-tap cancel)**: Settings -> **Manage Subscription / 1-Tap Cancel** -> confirm the native App Store / Google Play subscription management sheet opens (`NativePurchases.manageSubscriptions()`, falling back to the store URL). Expected Result: you can cancel from there in one tap. Pass / Fail: [ ] Pass / [ ] Fail
- [ ] **How to Cancel?** guide expands with the App Store / Google Play steps (EN and TR). Pass / Fail: [ ] Pass / [ ] Fail
- [ ] **Android offer token**: starting the 3-day free trial purchases the exact offer returned by Play (`offerToken`). Pass / Fail: [ ] Pass / [ ] Fail

## 6. Evidence Capture & Device Metadata

| Field | Value |
|---|---|
| Device model / OS version | |
| App build / commit | |
| Screenshot / screen-recording filename | |
| Overall Result | [ ] Pass / [ ] Fail |
| Tester & Date | |
## 7. Edge Cases: Approval Re-Test & Mid-Session Permission Revocation

- [ ] **Post-approval re-test**: once Apple approves the `com.apple.developer.family-controls` entitlement for Team `U3YT2CXH58` (Path A -> Path B), regenerate the Development provisioning profile, rebuild, and re-test Sections 2.3-2.7 end to end. Pass / Fail: [ ] Pass / [ ] Fail
- [ ] **Mid-session permission revocation (iOS)**: during an active session, revoke Screen Time access in iOS Settings -> Screen Time. Return to ATENTIA -> confirm status shows `denied`/needs-authorization, `osEnforced` becomes false, no crash, and **Open Settings** recovers it. Pass / Fail: [ ] Pass / [ ] Fail
- [ ] **Mid-session permission revocation (Android)**: during an active session, disable Usage Access or Display over other apps for ATENTIA. Return to ATENTIA -> confirm readiness reflects the revoked permission, the session does not claim `osEnforced: true`, and re-granting restores blocking. Pass / Fail: [ ] Pass / [ ] Fail
- [ ] **Unsupported OS**: on iOS < 16, the Shield tab states that app blocking requires iOS 16+ and the timer runs without OS enforcement. Pass / Fail: [ ] Pass / [ ] Fail