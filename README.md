# Android Full Support for VS Code

Build a debug APK, install it on a connected device, and edit Java and Kotlin in desktop VS Code. The extension includes both language servers and can set up the JDK and Android SDK for you.

## Build your first APK

Open a trusted Android project in the folder containing its Gradle wrapper. To start from scratch, open an empty folder and follow the prompts below.

| Step | In VS Code |
| --- | --- |
| **1. Create a project**<br>Press <kbd>F1</kbd> and run **Android: New Project**. | <img src="docs/screenshots/new-project.png" width="430" alt="Android: New Project selected in the Command Palette"> |
| **2. Name your app**<br>Enter `OrbitDemo` for the application name.<br>Use `org.example.orbit` for the package.<br>Press Enter after each prompt. | <img src="docs/screenshots/application-name.png" width="430" alt="Application name set to OrbitDemo"><br><img src="docs/screenshots/package-name.png" width="430" alt="Package name set to org.example.orbit"> |
| **3. Check missing tools**<br>If prompted, choose **Install tools** to review the download. | <img src="docs/screenshots/install-tools.png" width="400" alt="Missing SDK packages with Install tools and Later buttons"> |
| **4. Review the SDK license**<br>Read [Google’s Android SDK License Agreement](https://developer.android.com/studio/terms).<br>If you agree, check the box and choose **Accept and install**.<br>Closing the tab cancels setup. | <img src="docs/screenshots/sdk-terms.png" width="450" alt="SDK agreement with the checkbox clear and Accept and install disabled"> |

Additional packages may require separate approval in the **Android SDK installation** output.

Once Gradle finishes preparing the project, run **Android: Build debug apk**. The starter project writes the APK to `app/build/outputs/apk/debug/app-debug.apk`.

Connect an authorized device or start an emulator. Run **Android: Install on device** or click the phone button in the editor toolbar. Gradle can target every connected device. Disconnect any device you want to leave untouched.

<img src="docs/screenshots/install-on-device.jpg" width="120" alt="Install on device button in the editor toolbar">

## Java and Kotlin features

Press <kbd>F12</kbd> on a symbol to jump to its definition.

| Feature | Preview |
| --- | --- |
| **Create an Activity or Service**<br>Right-click a package folder in `src/main/java` or `src/main/kotlin`.<br>Choose **New Activity** or **New Service**.<br>Enter a `.java` or `.kt` filename.<br>Register the component in the manifest as needed. | <img src="docs/screenshots/new-component.jpg" width="318" alt="New Activity and New Service in the Explorer menu"> |
| **Syntax highlighting**<br>Follow the imports, types and method calls in a Kotlin Activity. | <img src="docs/screenshots/kotlin.png" width="352" alt="OrbitActivity displays a TextView in onCreate"> |
| **Code completion**<br>Type `this.on` and press `Ctrl+Space` to see matching methods. | <img src="docs/screenshots/completion.jpg" width="352" alt="Kotlin completions for onCreate, onStartCommand and onBind"> |
| **Diagnostics**<br>Open **Problems** to inspect errors marked in the editor. | <img src="docs/screenshots/diagnostics.jpg" width="352" alt="Red underline beneath an unknown method in onCreate"> |
| **Signature help**<br>Type `(` after a method name to check its parameters. | <img src="docs/screenshots/signature-help.jpg" width="352" alt="The onBind hint shows an Intent parameter and an IBinder return type"> |
| **Type information**<br>Hover over a method or constant to see its type. | <img src="docs/screenshots/hover.jpg" width="352" alt="Kotlin hover details for onBind and START_STICKY_COMPATIBILITY"> |
| **Workspace symbols**<br>Open **Quick Open** and type `#` followed by a symbol name. | <img src="docs/screenshots/workspace-symbols.jpg" width="352" alt="Symbol search results in Quick Open"> |
| **Find references**<br>Right-click a symbol and choose **Find All References** to see where it’s used. | <img src="docs/screenshots/references.jpg" width="352" alt="Find All References in the editor menu"> |

## Manage SDK packages

Run **Android: Manage SDK**, then select **Open SDK Manager**. Browse packages by category or search by name or package ID. System images are grouped by API level.

Installed packages are checked. Check a package to install it or uncheck one to remove it. Select **OK** to review all changes and the SDK folder. Cancel to leave the SDK unchanged.

<img src="docs/screenshots/sdk-manager.png" width="500" alt="SDK Manager filtered to Android SDK platforms">

## Release and cleanup

| Goal | In VS Code |
| --- | --- |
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

The [E2E workflow](.github/workflows/project-e2e.yml) builds the Java and Kotlin servers, packages the VSIX, and exercises the wizard, Android builds and editor features on Linux, Windows and macOS. Device checks use disposable Linux-hosted Android emulators. Never point the suite at a personal device. A regular push to `master` that increases the version in `package.json` automatically publishes the tested VSIX after the release checks pass. See the [release guide](RELEASE.md) before bumping the version.
