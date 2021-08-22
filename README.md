# Android Language Support for vscode

An extension which provide full language support for Android.


## Installation (VS Code)

[Install from the VS Code marketplace](https://marketplace.visualstudio.com/items?itemName=georgewfraser.vscode-javac)

### Requirements
You need to have `android.jar` present in the folder designated by the `ANDROID_SDK_ROOT` environment variable.
This can be done with the [sdkmanager](https://developer.android.com/studio/command-line/sdkmanager).

You also need to have the JDK installed.
## Features

### Javadoc

![Javadoc](images/Javadoc.png)
Provides API guide.

### Signature help

![Signature help](images/SignatureHelp.png)
Provides API reference.


### Autocomplete symbols (with auto-import)

![Auto import 1](images/AutoImport1.png)

![Auto import 2](images/AutoImport2.png)
Suggestion of android and custom class.

### Autocomplete members

![Autocomplete members](images/AutocompleteMembers.png)
Intellisense.

### Go-to-definition

![Goto 1](images/Goto1.png)

![Goto 2](images/Goto2.png)
Ctrl-Click to jump to the definition/declaration of a symbol.

### Find symbols

![Find workspace symbols](images/FindWorkspaceSymbols.png)

![Find document symbols](images/FindDocumentSymbols.png)

Ctrl-T to jump to a symbol.
### Lint

![Error highlight](images/ErrorHighlight.png)

Correct java and android  error.
### Type information on hover

![Type hover](images/TypeHover.png)

Move the mouse over a variable to see its type.
### Find references

![Find references 1](images/FindReferences1.png)

![Find references 2](images/FindReferences2.png)

Track usage of your functions.

## Usage

The language server will provide autocomplete and other features using:
* .java files anywhere in your workspace
* Android SDK based on `ANDROID_SDK_ROOT` environment variable.
* External dependencies specified using the `build.gradle` of your app.

## Settings


## Logs

The java service process will output a log file to stderr, which is visible in VSCode using View / Output, under "Java".
