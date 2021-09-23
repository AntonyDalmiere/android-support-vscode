package org.javacs.kt

import com.google.gson.Gson
import com.google.gson.reflect.TypeToken
import java.nio.file.Paths
import java.time.Instant
import java.util.concurrent.CompletableFuture
import org.eclipse.lsp4j.*
import org.javacs.kt.util.AsyncExecutor
import org.javacs.kt.util.parseURI

class KotlinProtocolExtensionService(
                private val uriContentProvider: URIContentProvider,
                private val compilerClassPath: CompilerClassPath,
                private val sourcePath: SourcePath
) : KotlinProtocolExtensions {

        private val gson: Gson = Gson()

        private val async = AsyncExecutor()

        override fun jarClassContents(
                        textDocument: TextDocumentIdentifier
        ): CompletableFuture<String?> =
                        async.compute { uriContentProvider.contentOf(parseURI(textDocument.uri)) }

        override fun getNewClasspath(rawClasspath: Any): CompletableFuture<String?> {
                return async.compute {
                        val itemType = object : TypeToken<List<String>>() {}.type
                        val classpath: List<String> =
                                        gson.fromJson<List<String>>(
                                                        rawClasspath as String,
                                                        itemType
                                        )
                        LOG.info("Received " + classpath.size + "classpath to set")
                        compilerClassPath
                                        .changeClasspath(
                                                        classpath.map({ p -> Paths.get(p) })
                                                                        .toTypedArray()
                                        )
                                        .toString()
                        sourcePath.refresh()
                        sourcePath.timestampLastClasspathUpdate = Instant.now()
                        "ok"
                }
        }
}
