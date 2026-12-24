"""Package Android Full Support, preserving notices and checking screenshot URLs."""
import json
import os
import re
import shutil
import subprocess
from pathlib import Path
from urllib.parse import urlsplit
from zipfile import ZipFile

notices = Path("dist/notices")
notices.mkdir(parents=True, exist_ok=True)
for path, name in [
    ("THIRD_PARTY_NOTICES.md", "README.md"),
    ("java-language-server/LICENSE.md", "java-language-server.txt"),
    ("kotlin-language-server/LICENSE.txt", "kotlin-language-server.txt"),
    ("kotlin-language-server/server/lib/fernflower-license.txt", "fernflower.txt"),
    ("kotlin-language-server/server/src/main/dist/licenseReport.html", "kotlin-dependencies.html"),
    ("licenses/Apache-2.0.txt", "Apache-2.0.txt"),
]:
    shutil.copyfile(path, notices / name)

# Webpack bundles JS dependencies without their adjacent license files.
lock = json.loads(Path("package-lock.json").read_text())
with (notices / "npm.txt").open("w", encoding="utf-8") as out:
    for folder, info in sorted(lock["packages"].items()):
        if not folder or info.get("dev") or not Path(folder).is_dir():
            continue
        root = Path(folder)
        package = json.loads((root / "package.json").read_text())
        print("\n==", package["name"], package["version"], package.get("license", ""), "==", file=out)
        for file in sorted(root.iterdir()):
            if file.is_file() and re.match(r"^(licen[cs]e|notice|copying)([.-]|$)", file.name, re.I):
                print(file.read_text(errors="replace"), file=out)

# Preserve notices embedded by upstream projects in the actual runtime archives.
with (notices / "jars.txt").open("w", encoding="utf-8") as out:
    jars = list(Path("dist").rglob("*.jar")) + list(Path("template").rglob("*.jar"))
    for jar in sorted(jars):
        print("\n==", jar, "==", file=out)
        with ZipFile(jar) as archive:
            for name in sorted(archive.namelist()):
                if re.fullmatch(r"(META-INF/)?(license|notice|copying)([.-][^/]*)?", name, re.I):
                    print(archive.read(name).decode(errors="replace"), file=out)

vsix = Path(os.environ["RUNNER_TEMP"]) / "android-support.vsix"
base = os.environ.get("IMAGE_BASE", "").rstrip("/")
args = ["./node_modules/.bin/vsce", "package", "--no-dependencies", "--githubBranch", "master"]
if base:
    url = urlsplit(base)
    if url.scheme != "https" or not url.hostname or url.username or url.password or url.query or url.fragment:
        raise ValueError("MARKETPLACE_IMAGES_URL must be a public HTTPS base URL")
else:
    base = "https://raw.githubusercontent.com/AntonyDalmiere/android-support-vscode/master"
args.extend(["--baseImagesUrl", base + "/"])
subprocess.run(args + ["-o", str(vsix)], check=True)

with ZipFile(vsix) as archive:
    manifest = json.loads(archive.read("extension/package.json"))
    if (manifest["publisher"], manifest["name"], manifest["version"]) != (
        "AntonyDalmiere", "android-support", lock["version"]
    ):
        raise ValueError("Unexpected VSIX identity or version")
    for notice in notices.iterdir():
        if not archive.getinfo("extension/" + notice.as_posix()).file_size:
            raise ValueError(f"Empty notice: {notice}")
    readme = archive.read("extension/readme.md").decode()
    files = re.findall(r'<img\b[^>]*?src="(docs/screenshots/[^"]+)"', Path("README.md").read_text())
    if not files:
        raise ValueError("No README screenshots found")
    for file in files:
        url = f"{base}/{file}"
        if not Path(file).is_file() or url not in readme:
            raise ValueError(f"Missing or incorrectly packaged screenshot: {file}")
        if os.environ.get("CHECK_PUBLIC_IMAGES") == "true":
            image = subprocess.check_output([
                "curl", "--fail", "--silent", "--show-error", "--location", "--proto", "=https",
                "--max-time", "25", "--max-filesize", "5000000", url,
            ])
            if image != Path(file).read_bytes():
                raise ValueError(f"Public image differs from the tested version: {file}")
    print(f"Checked {len(files)} README images and {len(jars)} Java archives for {manifest['version']}")
