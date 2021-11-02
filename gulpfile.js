const gulp = require('gulp');
const webpack = require('webpack-stream');
const del = require('del');
const { spawn } = require('child_process');
const path = require('path');
const process = require('process');

function bundleJs() {
    try {
        return gulp.src('lib/extension.ts')
            .pipe(webpack({
                target: 'node',
                module: {
                    rules: [
                        {
                            test: /\.tsx?$/,
                            use: 'ts-loader',
                            exclude: /node_modules/
                        }
                    ]
                },
                resolve: {
                    extensions: ['.tsx', '.ts', '.js'],
                },
                output: {
                    libraryTarget: 'commonjs2'
                },
                externals: {
                    vscode: 'commonjs vscode'
                },
                mode: "production"
            })).on("error", function (err) {
                console.error(err);
                this.emit('end');
                process.exit(-1);
            })
            .pipe(gulp.dest('dist/'));
    }
    catch (e) {
        console.error(e);
    }
}

function buildKotlinLanguageServer() {
    let processName;
    if (process.platform == "win32") {
        processName = "gradlew.bat";
    }
    else {
        processName = "gradlew";
    }
    let gradleProcess = spawn(
        path.resolve('kotlin-language-server', processName),
        [":server:installDist"],
        {
            cwd: 'kotlin-language-server'
        }
    );
    gradleProcess.stdout.on("data", b => console.log(b.toString() + "\n"));
    gradleProcess.stderr.on("data", b => console.error(b.toString() + "\n"));

    return gradleProcess;
}

function copyKotlinLanguageServer() {
    return gulp.src('kotlin-language-server/server/build/install/server/**', {
        base: './',
    })
        .pipe(gulp.dest('dist/kotlin-language-server'))
}

function cleanKotlinLanguageServer() {
    return del(["kotlin-language-server/server/build/**"])
}

function buildJavaLanguageServer() {
    let buildProcess = spawn(
        path.resolve("java-language-server", "scripts", "build.sh"),
        {
            cwd: "java-language-server"
        }
    );
    buildProcess.stdout.on("data", b => console.log(b.toString() + "\n"));
    buildProcess.stderr.on("data", b => console.error(b.toString() + "\n"));
    return buildProcess;
}

function copyJavaLanguageServer() {
    return gulp.src('java-language-server/dist/**', {
        base: './',
    })
        .pipe(gulp.dest('dist/java-language-server'))
}

function cleanJavaLanguageServer() {
    return del(["java-language-server/dist/classpath/**", "java-language-server/dist/linux/**", "java-language-server/dist/mac/**", "java-language-server/dist/windows/**"])
}

function clean() {
    return del(["dist/**", "build.vsix"])
}

function package() {
    let buildProcess = spawn(
        "vsce",
        ["package", "-o", "build.vsix"]
    );
    buildProcess.stdout.on("data", b => console.log(b.toString() + "\n"));
    buildProcess.stderr.on("data", b => console.error(b.toString() + "\n"));
    return buildProcess;
}

function publishStep() {
    let vsceProcess = spawn(
        "npx",
        ["vsce", "publish", "minor"]
    );
    vsceProcess.stdout.on("data", b => console.log(b.toString() + "\n"));
    vsceProcess.stderr.on("data", b => console.error(b.toString() + "\n"));
    return vsceProcess;
}

function restorePackageLockJSON() {
    let gitProcess = spawn(
        "git",
        ["checkout", "--", "package-lock.json"]
    );
    gitProcess.stdout.on("data", b => console.log(b.toString() + "\n"));
    gitProcess.stderr.on("data", b => console.error(b.toString() + "\n"));
    return gitProcess;
}

let kotlinLanguageServer = gulp.series(buildKotlinLanguageServer, copyKotlinLanguageServer, cleanKotlinLanguageServer);
let javaLanguageServer = gulp.series(buildJavaLanguageServer, copyJavaLanguageServer, cleanJavaLanguageServer);
let buildAssets = gulp.parallel(kotlinLanguageServer, javaLanguageServer, bundleJs);
let build = gulp.series(buildAssets, package);
let publish = gulp.series(buildAssets, restorePackageLockJSON, publishStep);
exports.bundleJs = bundleJs;


exports.kotlinLanguageServer = kotlinLanguageServer;

exports.javaLanguageServer = javaLanguageServer;

exports.buildAssets = buildAssets;
exports.package = build;
exports.publish = publish;
exports.clean = clean;