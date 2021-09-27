package org.javacs.kt

import com.google.gson.Gson
import java.nio.file.Paths
import java.time.Instant
import java.util.ArrayList
import java.util.concurrent.CompletableFuture
import org.eclipse.lsp4j.*
import org.eclipse.lsp4j.jsonrpc.RemoteEndpoint
import org.javacs.kt.util.AsyncExecutor
import org.javacs.kt.util.parseURI

class KotlinProtocolExtensionService(private val kotlinLanguageServer: KotlinLanguageServer) :
                KotlinProtocolExtensions {
        private val uriContentProvider: URIContentProvider
                get() = this.kotlinLanguageServer.uriContentProvider
        private val compilerClassPath: CompilerClassPath
                get() = this.kotlinLanguageServer.classPath
        private val sourcePath: SourcePath
                get() = this.kotlinLanguageServer.sourcePath
        private val remoteEndpoint: RemoteEndpoint?
                get() = this.kotlinLanguageServer.remoteEndpoint

        private val gson: Gson = Gson()

        private val async = AsyncExecutor()

        override fun jarClassContents(
                        textDocument: TextDocumentIdentifier
        ): CompletableFuture<String?> =
                        async.compute { uriContentProvider.contentOf(parseURI(textDocument.uri)) }

        override fun classpathUpdate(rawClasspath: Any): CompletableFuture<Void> {
                return async.compute {
                        val classpath = rawClasspath as ArrayList<String>
                        LOG.info("Received " + classpath.size + "classpath to set")
                        compilerClassPath
                                        .changeClasspath(
                                                        classpath.map({ p -> Paths.get(p) })
                                                                        .toTypedArray()
                                        )
                                        .toString()
                        sourcePath.refresh()
                        sourcePath.timestampLastClasspathUpdate = Instant.now()
                        if (this.remoteEndpoint != null) {
                                this.remoteEndpoint?.notify("custom/reportProgress", "{}")
                        } else {

                                LOG.error("Remote endpoint is null ! ")
                        }
                        null
                }
        }
}
