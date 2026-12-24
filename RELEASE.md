# Release Android Full Support

Every regular push to `master` runs the test suite. A stable version increase also triggers Marketplace publication after all checks pass. The workflow compares the package versions before and after the entire push, including merges. Unchanged versions, downgrades, force pushes and branch creation do not publish. No tag or manual release action is required.

## Test without publishing

Open a pull request or run **Android project E2E** manually. Download the `extension-vsix` artifact and extract `android-support.vsix` for local testing. Keep the current version on `master` until the next release is ready.

## Before the first public release

- Review the third-party notices and distribution rights for the packaged version.
- Make the README images accessible to anonymous users. For a private source repository, set the Actions repository variable `MARKETPLACE_IMAGES_URL` to a public HTTPS base URL hosting the same `docs/screenshots/` directory. Do not put credentials in the URL. Without this variable, the package uses GitHub's raw URLs on `master`. The publishing workflow compares the public images with the checked-out files.

## Marketplace authentication

The [Android Full Support releases policy](https://marketplace.visualstudio.com/manage/publishers/antonydalmiere/trustedpublishing) trusts the `github-actions-deploy-vscodemarketplace.yml` workflow in `AntonyDalmiere/android-support-vscode` with the `marketplace` environment. GitHub restricts this environment to the `master` branch. The release job checks that the VSIX contains `AntonyDalmiere.android-support` at the expected version. No personal access token is required.

To check access, open [Test master and publish version bumps](https://github.com/AntonyDalmiere/android-support-vscode/actions/workflows/github-actions-deploy-vscodemarketplace.yml) and select **Run workflow** on `master`. A manual run only verifies the OIDC exchange and discards the session. It cannot publish. If you recreate the policy while the repository is private, run this check within 48 hours to activate it.

## Publish a new version

With Node.js 24 and a clean working tree, use `patch` for a bug fix, `minor` for a feature or `major` for a major release. For example, after the release changes have landed on `master`, run the following to publish a patch.

~~~sh
git switch master
git pull --ff-only
npm version patch --no-git-tag-version
git add package.json package-lock.json
git commit -m "Release patch version"
git push origin master
~~~

The push is the release trigger. If you use a pull request, merging the version bump into `master` triggers the same workflow. Use a stable `major.minor.patch` version matching both entries in the lockfile. Avoid CI skip directives on release commits.

Follow [Test master and publish version bumps](https://github.com/AntonyDalmiere/android-support-vscode/actions/workflows/github-actions-deploy-vscodemarketplace.yml). It checks the public images, runs the same tests once, then publishes the tested VSIX via OIDC if the version is still current. Verify the [Marketplace listing](https://marketplace.visualstudio.com/items?itemName=AntonyDalmiere.android-support).

If an external service or a missing credential blocks publication, fix the problem and rerun the original release workflow after confirming the version is still unpublished. A push that leaves the version unchanged only runs tests.
