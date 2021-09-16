const gulp = require('gulp');
const webpack = require('webpack-stream');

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

exports.bundleJs = bundleJs;

