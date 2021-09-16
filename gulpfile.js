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
            })
            .pipe(gulp.dest('dist/'));
    }
    catch (e) {
        console.log(e);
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
    gradleProcess.stdout.on("data", b => console.log(b.toString()));
    gradleProcess.stderr.on("data", b => console.error(b.toString()));

    return gradleProcess;
}

function copyKotlinLanguageServer() {
    return gulp.src('kotlin-language-server/server/build/**', {
        base: './',
    })
        .pipe(gulp.dest('dist/kotlin-language-server'))
}

function cleanKotlinLanguageServer() {
    return del(["kotlin-language-server/server/build/**"])
}

let kotlinLanguageServer = gulp.series(buildKotlinLanguageServer, copyKotlinLanguageServer, cleanKotlinLanguageServer);

exports.bundleJs = bundleJs;
exports.copyKotlinLanguageServer = copyKotlinLanguageServer;
exports.cleanKotlinLanguageServer = cleanKotlinLanguageServer;
exports.buildKotlinLanguageServer = buildKotlinLanguageServer;
exports.kotlinLanguageServer = kotlinLanguageServer;