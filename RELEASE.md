# Release Android Full Support

## Test without publishing

Use Node.js 24. For a future version, run `npm version minor --no-git-tag-version` (or use `patch`), review and commit both package files, then push to `master`. Run **Android project E2E** on `master` to repeat the checks. Download the `extension-vsix` artifact and extract `android-support.vsix` for local testing. This workflow does not publish.

## Before the first public release

- Review the third-party notices and distribution rights for the packaged version.
- Make the README images accessible to anonymous users. For a private source repository, set the Actions repository variable `MARKETPLACE_IMAGES_URL` to a public HTTPS base URL hosting the same `docs/screenshots/` directory. Do not put credentials in the URL. Without this variable, the package uses GitHub's raw URLs on `master`. The publishing workflow compares the public images with the checked-out files.
- Under the [Marketplace publisher](https://marketplace.visualstudio.com/manage) `AntonyDalmiere`, add a Trusted Publishing policy for owner `AntonyDalmiere`, repository `android-support-vscode`, workflow `github-actions-deploy-vscodemarketplace.yml` and environment `marketplace`. For private repositories, arrange the first exchange within 48 hours of creating the policy. Only the publish job requests an OIDC token. No personal access token is required.

## Publish when approved

Open **Actions → Publish reviewed VSIX → Run workflow** on `master`. Enter the exact version in package.json without a leading `v`. This is a live release. The workflow rechecks the version, tests the extension, checks image availability and publishes the tested VSIX. Check the [Marketplace listing](https://marketplace.visualstudio.com/items?itemName=AntonyDalmiere.android-support) after validation.
