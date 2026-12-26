export interface SdkPackage {
    id: string;
    name: string;
    version: string;
    installed: boolean;
}

export function parseSdkPackages(stdout: string): SdkPackage[] {
    const [local, available] = stdout.split('Available Packages:');
    if (!available) throw new Error('Could not read the available Android SDK packages.');

    // A package can appear in both sections. Keep its installed revision.
    const packages = new Map<string, SdkPackage>();
    function addPackages(section: string, installed: boolean) {
        for (const line of section.split(/\r?\n/)) {
            const [id, version, name] = line.split('|').map((value) => value.trim());
            if (!name || !/^[a-z][\w.;+-]*$/.test(id) || packages.has(id)) continue;
            packages.set(id, { id, version, name, installed });
        }
    }
    addPackages(local.split(/Installed packages:/i)[1] || '', true);
    addPackages(available.split('Available Updates:')[0], false);
    return [...packages.values()];
}

const sections = [
    { heading: 'SDK Tools', families: ['platform-tools', 'emulator', 'cmdline-tools', 'tools'] },
    { heading: 'Android Platforms', families: ['platforms'] },
    { heading: 'Build Tools', families: ['build-tools'] },
    { heading: 'Native Development', families: ['ndk', 'ndk-bundle', 'cmake'] },
    { heading: 'System Images', families: ['system-images'] },
    { heading: 'Sources', families: ['sources'] },
    { heading: 'Extras', families: [] },
];
const natural = new Intl.Collator('en', { numeric: true });

export function groupSdkPackages(packages: SdkPackage[]) {
    const groups = new Map<string, { heading: string; order: number; items: SdkPackage[] }>();
    for (const pkg of packages) {
        const [family, platform] = pkg.id.split(';');
        // The last section catches vendor packages and future SDK package types.
        const order = sections.findIndex(({ families }) => !families.length || families.includes(family));
        let heading = sections[order].heading;
        if (family === 'system-images' && platform) {
            heading += ' — API ' + platform.replace(/^android-/, '');
        }
        let group = groups.get(heading);
        if (!group) {
            group = { heading, order, items: [] };
            groups.set(heading, group);
        }
        group.items.push(pkg);
    }

    // Only image groups share a rank. Show the newest API first.
    const sorted = [...groups.values()].sort(
        (a, b) => a.order - b.order || natural.compare(b.heading, a.heading)
    );
    for (const group of sorted) {
        const { families } = sections[group.order];
        group.items.sort((a, b) => {
            const [family, revision] = a.id.split(';');
            const [other, otherRevision] = b.id.split(';');
            if (family === 'system-images' || !families.length) {
                return natural.compare(a.name, b.name) || natural.compare(a.id, b.id);
            }
            return (
                families.indexOf(family) - families.indexOf(other) ||
                natural.compare(otherRevision || b.version, revision || a.version)
            );
        });
    }
    return sorted;
}
