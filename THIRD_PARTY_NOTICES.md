# Third-party notices

The extension's own license applies to its original code. Third-party components retain their respective licenses. The distribution includes the following notices under `dist/notices`.

| Component | Origin | Notice |
| --- | --- | --- |
| Java language server, adapted for this extension | [George Fraser](https://github.com/georgewfraser/java-language-server) | java-language-server.txt |
| Kotlin language server, adapted for this extension | [fwcd](https://github.com/fwcd/kotlin-language-server) | kotlin-language-server.txt and kotlin-dependencies.html |
| Fernflower | [JetBrains](https://github.com/JetBrains/intellij-community/tree/master/plugins/java-decompiler) | fernflower.txt and Apache-2.0.txt |
| Gradle wrapper and Guava-derived Java code | [Gradle](https://github.com/gradle/gradle) and [Guava](https://github.com/google/guava) | Apache-2.0.txt and upstream notices |
| Runtime JavaScript packages | npm dependencies recorded in package-lock.json | npm.txt |
| JVM dependencies | Archives shipped with the language servers and project template | jars.txt and notices within each archive |

The packaging step collects available license files from installed production dependencies and from the bundled Java archives. The upstream Kotlin license report is supplementary and can describe a different dependency set.

The Android SDK and JDK are separate downloads. The extension prompts for review of [Google's Android SDK terms](https://developer.android.com/studio/terms) before downloading SDK packages. Downloaded tools retain their own licenses.
