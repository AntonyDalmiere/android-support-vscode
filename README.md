# Android Full Support for VS Code

Build a debug APK, install it on a connected device, and edit Java and Kotlin in desktop VS Code. The extension includes both language servers and can set up the JDK and Android SDK for you.

## Build your first APK

1. Open a trusted Android project at its Gradle wrapper, or open an empty folder and run **Android: New Project** from the Command Palette. Try `OrbitDemo` and `org.example.orbit`.
2. If VS Code lists missing tools, choose **Install tools**. Review [Google’s Android SDK License Agreement](https://developer.android.com/studio/terms). If you agree, check the box and choose **Accept and install**. Closing the tab cancels setup. Additional packages may require separate approval in the **Android SDK installation** output.
3. Wait for Gradle to finish preparing the project. Run **Android: Build debug apk**. In the starter project, the result is `app/build/outputs/apk/debug/app-debug.apk`.
4. Connect an authorized device or start an emulator, then run **Android: Install on device**. Gradle can target every connected device. Disconnect any device you want to leave untouched.

## Everyday tasks

| Goal | In VS Code |
| --- | --- |
| Add an Activity or Service | Right-click the package folder under `src/main/java` or `src/main/kotlin`. Select **New Activity** or **New Service** and enter a `.java` or `.kt` filename. Register the component in the manifest as needed. |
| Explore Java or Kotlin code | Use completion, diagnostics and Go to Definition after project initialization. |
| Add an SDK package | Run **Android: Manage SDK**, select **Open SDK Manager**, choose packages and confirm the target folder. |
| Build a release | Run **Android: Build release apk**. For a single unsigned release APK, **Android: Build signed release apk** prompts for the keystore and credentials. |
| Remove build outputs | Run **Android: Clean project**. |

## What gets installed

The extension reuses compatible tools. A fresh starter project can download Eclipse Temurin JDK 17, Android command-line tools, platform-tools including ADB, Android API 31 and Build Tools 30.0.3. The extension checks the JDK and command-line archive hashes before extracting them. Gradle downloads the wrapper distribution, plugins and application dependencies. You need internet access and several GB of free disk space on the first run.

Managed downloads and the accepted agreement version stay in VS Code’s extension storage. The extension sets tool paths for its own processes. It does not configure your shell. Android Studio, a separate Kotlin installation and a system Gradle installation are unnecessary for the starter project.

Only open projects you trust. Gradle runs the project's build scripts. Automatic setup reads literal SDK versions from the app module. Older wrappers may also need JDK 11. Native builds, custom build logic, signing configurations and multiple flavors may need additional setup. The starter project targets development and testing. Check current distribution requirements before shipping an app.

## Settings and troubleshooting

| Setting or symptom | What to check |
| --- | --- |
| `android.sdkLocation` | Optional path to an existing SDK root. Check `sdk.dir` in `local.properties` if the project pins another SDK. |
| `android.gradleHome` | Gradle user directory used for dependency discovery. Defaults to `~/.gradle`. |
| Setup cancelled or interrupted | Run **Android: Manage SDK** to retry. |
| Missing suggestions | Open the project root, let Gradle finish, then inspect the **Android** output channel. |
| Build or install failed | Check the task terminal, the Gradle wrapper and the list of authorized devices. |

[Report an issue](https://github.com/AntonyDalmiere/android-support-vscode/issues) with your OS, VS Code version, extension version and reproduction steps. Remove credentials, keystore information and private paths from logs.

## Development

Use Node.js 24 and the committed npm lockfile. Run these commands from the repository root.

~~~sh
npm ci --ignore-scripts --legacy-peer-deps
npm run check
npm test
npm run build
npm run test:e2e
~~~

Use `npm run format` to apply Prettier. The installer tests download real archives into temporary directories and exercise license refusal. The default UI tests launch VS Code with a disposable profile. Use `xvfb-run -a npm run test:e2e` on headless Linux.

The [E2E workflow](.github/workflows/project-e2e.yml) builds the Java and Kotlin servers, packages the VSIX, and exercises the wizard, Android builds and editor features on Linux, Windows and macOS. Device checks use disposable Linux-hosted Android emulators. Never point the suite at a personal device. Publication is a separate manual workflow.
