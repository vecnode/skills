export const CODEX_PLUGIN_SCHEMA = 'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json';

export function snapshotVersion(plugin, commit) {
  return `${plugin.versionBase}-${commit.slice(0, 12)}`;
}

export function agentPluginManifest(target, version) {
  const plugin = target.plugin;
  return {
    $schema: CODEX_PLUGIN_SCHEMA,
    name: plugin.name,
    version,
    description: plugin.description,
    author: plugin.author,
    homepage: plugin.homepage,
    repository: plugin.repository,
    license: plugin.license,
    keywords: plugin.keywords,
  };
}

export function codexManifest(target, version) {
  return agentPluginManifest(target, version);
}

export function codexMarketplace(target) {
  const plugin = target.plugin;
  return {
    name: target.marketplace.name,
    interface: {
      displayName: target.marketplace.displayName,
    },
    plugins: [
      {
        name: plugin.name,
        source: {
          source: 'local',
          path: `./${plugin.path}`,
        },
        policy: {
          installation: 'AVAILABLE',
          authentication: 'ON_INSTALL',
        },
        category: plugin.category,
      },
    ],
  };
}

export function claudeManifest(target, version) {
  const plugin = target.plugin;
  return {
    name: plugin.name,
    displayName: plugin.displayName,
    version,
    description: plugin.description,
    author: plugin.author,
    homepage: plugin.homepage,
    repository: plugin.repository,
    license: plugin.license,
    keywords: plugin.keywords,
  };
}

export function claudeMarketplace(target) {
  const plugin = target.plugin;
  return {
    name: target.marketplace.name,
    description: target.marketplace.description,
    owner: plugin.author,
    plugins: [
      {
        name: plugin.name,
        source: `./${plugin.path}`,
        description: plugin.description,
        category: plugin.category,
      },
    ],
  };
}

export function cursorManifest(target, version) {
  const plugin = target.plugin;
  return {
    name: plugin.name,
    displayName: plugin.displayName,
    version,
    description: plugin.description,
    author: {
      name: plugin.author.name,
    },
    homepage: plugin.homepage,
    repository: plugin.repository,
    license: plugin.license,
    keywords: plugin.keywords,
    category: plugin.category,
  };
}

export function cursorMarketplace(target) {
  const plugin = target.plugin;
  return {
    name: target.marketplace.name,
    owner: {
      name: plugin.author.name,
    },
    metadata: {
      description: target.marketplace.description,
    },
    plugins: [
      {
        name: plugin.name,
        source: `./${plugin.path}`,
        description: plugin.description,
      },
    ],
  };
}

export function copilotManifest(target, version) {
  return agentPluginManifest(target, version);
}

export function copilotMarketplace(target, version) {
  const plugin = target.plugin;
  return {
    name: target.marketplace.name,
    owner: {
      name: plugin.author.name,
    },
    metadata: {
      description: target.marketplace.description,
    },
    plugins: [
      {
        name: plugin.name,
        source: `./${plugin.path}`,
        description: plugin.description,
        version,
        author: plugin.author,
        homepage: plugin.homepage,
        repository: plugin.repository,
        license: plugin.license,
        keywords: plugin.keywords,
        category: plugin.category,
      },
    ],
  };
}
