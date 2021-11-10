# Android Full Support
**Provide building, linting, syntax highlighting,run,autocomplete,symbol hover,go to implementation and more for Android native development.**

## Getting Started
![](https://i.ibb.co/dJnJ3wy/Animation.gif)

 1. <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>P</kbd> 
 2. Android : New Project
 3. Choose app name.
 4. Choose package name.
 5. Done ! ✅
## Installation (VS Code)

 1. Download and install the [JDK](https://www.oracle.com/java/technologies/downloads/). 
 2. Download [Android SDK Tools](https://developer.android.com/studio#command-tools) and install *platform-tools*,  *build tools* and at least one version of *android api*.
 3. Download and install this extension.
 4. Ready to go.

## Features
**Run app**

(You must be already connected with adb to a device. Launching emulator coming soon)

![](https://i.ibb.co/X7fMFWc/image.png)

 1. <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>P</kbd> 
 2. Android : Install on device.

**Manage Android SDK**

![](https://i.ibb.co/KG4hcvg/image.png)
 1. <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>P</kbd> 
 2. Android : Manage SDK.

**Syntax coloration**

![](https://i.ibb.co/gDyMWhp/image.png)

**Syntax and symbol error (Java & Kotlin) / Lint / Type checking**

![](https://i.ibb.co/j5x7xjD/Capture-d-cran-2021-10-15-224058.png)

**Signature help**

![](https://i.ibb.co/W2HPHY5/image.png)

**Snippet**

![](https://i.ibb.co/60QBX4y/image.png)

Right click on folder.

**Autocomplete / Intellisense**

![](https://i.ibb.co/YdtvWP2/image.png)

<kbd>Ctrl</kbd> + <kbd> Space</kbd> to force trigger.

**Symbol goto**

Explore all functions and var of your app from a single place.
![](https://i.ibb.co/GQZsyfC/image.png)

 1. <kbd>Ctrl</kbd> + <kbd>P</kbd> 
 2. <kbd> # </kbd> + symbol name
 
**Information on function/variable**

![](https://i.ibb.co/VvKF7LH/image.png)

Hover symbol.

**Find functions references**

![](https://i.ibb.co/FBh5y6Y/image.png)

 1. Right click on function
 2. Find All References
 3. Left pane
## Usefull settings
| Name | Content | Variables |
|--|--|--|
| Gradle Home | Absolute path to gradle user folder. | ${HOMEDIR} : home directory of the user.
| Sdk Location | Absolute path to the directory where android.jar is located. This setting traverse directory recursively. | ${ANDROID_SDK_ROOT} : environment variable ANDROID_SDK_ROOT

## Usefull commands

<kbd>Ctrl</kbd> + <kbd>Space</kbd> + <kbd>P</kbd> then ⬇️
- Android: Build debug apk ➡️ Build a debug APK.
- Android: Build release apk ➡️ Build a release APK.
- Android: Clean project ➡️ Clean project.
- Android: Install on device ➡️ Install app on device(via adb) or on a running emulator.
- Android: Manage SDK ➡️ Open SDk Manager GUI.

## F.A.Q

**Why there is an error message during intialisation ?**

One of component of android sdk may be missing.

**Which minimum android tools is required ?**

Old version are suported too. The only requirements is to have *adb*,*zipalign*,*android.jar*,*apksigner* in ANDROID_SDK_ROOT.

**Where are the logs**

In *Android* output.


## Issues and request
You can report issues here : [https://gitreports.com/issue/AntonyDalmiere/android-support-vscode](https://gitreports.com/issue/AntonyDalmiere/android-support-vscode).

## TODO

- Fix bug in kotlin language server.
- Make starter project avaible for Kotlin.
- Choose target API when creating a new project.
- Launch emulator when executing *running on device* command.
- Modify manifest when editing application component.
- UI editor.
- Logcat