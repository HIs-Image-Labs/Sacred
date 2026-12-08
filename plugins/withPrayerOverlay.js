const {
  withXcodeProject,
  withEntitlementsPlist,
  withInfoPlist,
  withAndroidManifest,
} = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

const APP_GROUP = 'group.com.sacred.app';

const EXTENSIONS = [
  {
    name: 'DeviceActivityMonitorExtension',
    extensionPointId: 'com.apple.deviceactivity.monitor-extension',
    principalClass: 'DeviceActivityMonitorExtension',
    frameworks: ['DeviceActivity', 'ManagedSettings', 'FamilyControls'],
    shared: ['PrayerWindows.swift', 'PrayerShield.swift'],
  },
  {
    name: 'ShieldConfigurationExtension',
    extensionPointId: 'com.apple.ManagedSettingsUI.shield-configuration-service',
    principalClass: 'ShieldConfigurationExtension',
    frameworks: ['ManagedSettings', 'ManagedSettingsUI', 'FamilyControls'],
    shared: ['PrayerWindows.swift', 'PrayerShield.swift'],
  },
  {
    name: 'ShieldActionExtension',
    extensionPointId: 'com.apple.ManagedSettings.shield-action-service',
    principalClass: 'ShieldActionExtension',
    frameworks: ['ManagedSettings', 'ManagedSettingsUI', 'UserNotifications'],
    shared: [],
  },
];

module.exports = function withPrayerOverlay(config) {
  const bundleId = config.ios?.bundleIdentifier || 'com.eidos.sacred-mobile-app';

  // iOS: Main app entitlements
  config = withEntitlementsPlist(config, (config) => {
    config.modResults['com.apple.developer.family-controls'] = true;
    config.modResults['com.apple.security.application-groups'] = [APP_GROUP];
    return config;
  });

  // iOS: Info.plist
  config = withInfoPlist(config, (config) => {
    config.modResults.NSFamilyControlsUsageDescription =
      'Sacred uses Screen Time features to help you stay focused during prayer times by blocking distracting apps.';
    return config;
  });

  // iOS: Xcode project — copy files + add extension targets
  config = withXcodeProject(config, (config) => {
    const project = config.modResults;
    const projectRoot = config.modRequest.projectRoot;
    const projectName = config.modRequest.projectName || 'Sacred';
    const iosDir = path.join(projectRoot, 'ios');
    const appDir = path.join(iosDir, projectName);

    console.log('🙏 Setting up Prayer Screen Time extensions...');

    // Step 1: Write native module files to main app directory
    writeNativeModuleFiles(appDir, projectRoot);

    // Step 2: Add native module files to main Xcode target
    addNativeModuleToMainTarget(project, projectName);

    // Step 3: Write extension files to disk and add targets
    for (const ext of EXTENSIONS) {
      const extBundleId = `${bundleId}.${ext.name}`;
      writeExtensionFiles(iosDir, ext, projectRoot);
      addExtensionTarget(project, ext, extBundleId);
    }

    console.log('✅ Prayer Screen Time extensions configured');
    return config;
  });

  // Android: Manifest modifications
  config = withAndroidManifest(config, async (config) => {
    const androidManifest = config.modResults;
    const application = androidManifest.manifest.application[0];

    if (!application.service) application.service = [];
    if (!application.service.some((s) => s.$['android:name'] === '.prayer.PrayerOverlayService')) {
      application.service.push({
        $: {
          'android:name': '.prayer.PrayerOverlayService',
          'android:enabled': 'true',
          'android:exported': 'false',
          'android:foregroundServiceType': 'specialUse',
        },
      });
    }

    if (!application.activity) application.activity = [];
    if (!application.activity.some((a) => a.$['android:name'] === '.prayer.PrayerOverlayActivity')) {
      application.activity.push({
        $: {
          'android:name': '.prayer.PrayerOverlayActivity',
          'android:launchMode': 'singleTop',
          'android:excludeFromRecents': 'true',
          'android:exported': 'true',
        },
      });
    }

    return config;
  });

  // Android: Copy native files
  config = withCopyAndroidNativeFiles(config);

  return config;
};

// =============================================================================
// FILE GENERATION
// =============================================================================

// ios-native/ is the single source of truth for all Swift. Fail loudly rather
// than shipping an Xcode project with stale or missing sources.
function copyNativeSource(projectRoot, relativePath, destDir) {
  const srcPath = path.join(projectRoot, 'ios-native', relativePath);
  if (!fs.existsSync(srcPath)) {
    throw new Error(`withPrayerOverlay: required native source missing: ${srcPath}`);
  }
  fs.copyFileSync(srcPath, path.join(destDir, path.basename(relativePath)));
}

const MAIN_TARGET_SOURCES = [
  'prayer/PrayerScreenTimeManager.swift',
  'prayer/PrayerScreenTimeManager.m',
  'prayer/PrayerAppSelection.swift',
  'shared/PrayerWindows.swift',
  'shared/PrayerShield.swift',
];

function writeNativeModuleFiles(appDir, projectRoot) {
  for (const source of MAIN_TARGET_SOURCES) {
    copyNativeSource(projectRoot, source, appDir);
  }
}

function writeExtensionFiles(iosDir, ext, projectRoot) {
  const extDir = path.join(iosDir, ext.name);
  if (!fs.existsSync(extDir)) {
    fs.mkdirSync(extDir, { recursive: true });
  }

  // Info.plist
  fs.writeFileSync(
    path.join(extDir, 'Info.plist'),
    getExtensionInfoPlist(ext)
  );

  // Entitlements
  fs.writeFileSync(
    path.join(extDir, `${ext.name}.entitlements`),
    getExtensionEntitlements()
  );

  // Swift sources
  copyNativeSource(projectRoot, `extensions/${ext.name}.swift`, extDir);
  for (const shared of ext.shared) {
    copyNativeSource(projectRoot, `shared/${shared}`, extDir);
  }

  console.log(`  ✅ Created ${ext.name}/ with source, Info.plist, and entitlements`);
}

// =============================================================================
// XCODE PROJECT MODIFICATIONS
// =============================================================================

function addNativeModuleToMainTarget(project, projectName) {
  const files = [
    { name: 'PrayerScreenTimeManager.swift', type: 'sourcecode.swift' },
    { name: 'PrayerScreenTimeManager.m', type: 'sourcecode.c.objc' },
    { name: 'PrayerAppSelection.swift', type: 'sourcecode.swift' },
    { name: 'PrayerWindows.swift', type: 'sourcecode.swift' },
    { name: 'PrayerShield.swift', type: 'sourcecode.swift' },
  ];

  const objects = project.hash.project.objects;
  const mainTargetUuid = project.getFirstTarget().uuid;

  // Find the Sacred group
  const sacredGroupKey = findGroupKey(objects, projectName);

  // Find the main target's Sources build phase
  const sourcesPhaseKey = findSourcesBuildPhase(objects, mainTargetUuid);

  for (const file of files) {
    // A PBXFileReference on its own is NOT enough. A project can carry a
    // reference with no matching PBXBuildFile, in which case the source shows
    // up in the Xcode group but is never compiled. That is exactly how
    // PrayerAppSelection.swift came to be absent from the binary while
    // sitting on disk, which made selectAppsToBlock() fail to compile. Key
    // the check on Sources-phase membership instead, and repair a dangling
    // reference rather than skipping it forever.
    if (sourcesPhaseKey && sourceFileIsCompiled(objects, sourcesPhaseKey, file.name)) {
      console.log(`  ℹ️  ${file.name} already compiled into the main target`);
      continue;
    }

    // Reuse an existing reference so repairing a dangling one cannot leave a
    // duplicate entry in the group.
    let fileRefUuid = findFileReferenceUuid(objects, file.name);
    const hadFileRef = !!fileRefUuid;
    if (!fileRefUuid) {
      fileRefUuid = project.generateUuid();
      objects['PBXFileReference'][fileRefUuid] = {
        isa: 'PBXFileReference',
        fileEncoding: 4,
        lastKnownFileType: file.type,
        name: file.name,
        path: `${projectName}/${file.name}`,
        sourceTree: '"<group>"',
      };
      objects['PBXFileReference'][fileRefUuid + '_comment'] = file.name;
    }

    // Create PBXBuildFile
    const buildFileUuid = project.generateUuid();
    objects['PBXBuildFile'][buildFileUuid] = {
      isa: 'PBXBuildFile',
      fileRef: fileRefUuid,
      fileRef_comment: file.name,
    };
    objects['PBXBuildFile'][buildFileUuid + '_comment'] = `${file.name} in Sources`;

    // Add to Sacred group
    if (sacredGroupKey && !hadFileRef) {
      objects['PBXGroup'][sacredGroupKey].children.push({
        value: fileRefUuid,
        comment: file.name,
      });
    }

    // Add to Sources build phase
    if (sourcesPhaseKey) {
      objects['PBXSourcesBuildPhase'][sourcesPhaseKey].files.push({
        value: buildFileUuid,
        comment: `${file.name} in Sources`,
      });
    }

    console.log(`  ✅ Added ${file.name} to main target`);
  }
}

function addExtensionTarget(project, ext, bundleId) {
  const objects = project.hash.project.objects;

  // Use the built-in addTarget to create the basic structure
  const target = project.addTarget(ext.name, 'app_extension', ext.name, bundleId);

  // Fix up build settings for each configuration
  const nativeTarget = objects['PBXNativeTarget'][target.uuid];
  const configListUuid = nativeTarget.buildConfigurationList;
  const configList = objects['XCConfigurationList'][configListUuid];

  if (configList && configList.buildConfigurations) {
    for (const configRef of configList.buildConfigurations) {
      const configUuid = configRef.value;
      const config = objects['XCBuildConfiguration'][configUuid];
      if (!config || !config.buildSettings) continue;

      Object.assign(config.buildSettings, {
        INFOPLIST_FILE: `"${ext.name}/Info.plist"`,
        CODE_SIGN_ENTITLEMENTS: `"${ext.name}/${ext.name}.entitlements"`,
        SWIFT_VERSION: '5.0',
        IPHONEOS_DEPLOYMENT_TARGET: '16.0',
        TARGETED_DEVICE_FAMILY: '"1,2"',
        CURRENT_PROJECT_VERSION: '1',
        MARKETING_VERSION: '1.0.0',
        GENERATE_INFOPLIST_FILE: 'NO',
        SWIFT_EMIT_LOC_STRINGS: 'YES',
        SWIFT_OPTIMIZATION_LEVEL: '"-Onone"',
      });
    }
  }

  // Create file references for extension files
  const swiftFileRefUuid = project.generateUuid();
  objects['PBXFileReference'][swiftFileRefUuid] = {
    isa: 'PBXFileReference',
    lastKnownFileType: 'sourcecode.swift',
    path: `"${ext.name}.swift"`,
    sourceTree: '"<group>"',
  };
  objects['PBXFileReference'][swiftFileRefUuid + '_comment'] = `${ext.name}.swift`;

  const plistFileRefUuid = project.generateUuid();
  objects['PBXFileReference'][plistFileRefUuid] = {
    isa: 'PBXFileReference',
    lastKnownFileType: 'text.plist.xml',
    path: '"Info.plist"',
    sourceTree: '"<group>"',
  };
  objects['PBXFileReference'][plistFileRefUuid + '_comment'] = 'Info.plist';

  const entFileRefUuid = project.generateUuid();
  objects['PBXFileReference'][entFileRefUuid] = {
    isa: 'PBXFileReference',
    lastKnownFileType: 'text.plist.entitlements',
    path: `"${ext.name}.entitlements"`,
    sourceTree: '"<group>"',
  };
  objects['PBXFileReference'][entFileRefUuid + '_comment'] = `${ext.name}.entitlements`;

  // Create PBXGroup for this extension
  const groupUuid = project.generateUuid();
  objects['PBXGroup'][groupUuid] = {
    isa: 'PBXGroup',
    children: [
      { value: swiftFileRefUuid, comment: `${ext.name}.swift` },
      { value: plistFileRefUuid, comment: 'Info.plist' },
      { value: entFileRefUuid, comment: `${ext.name}.entitlements` },
    ],
    path: `"${ext.name}"`,
    sourceTree: '"<group>"',
  };
  objects['PBXGroup'][groupUuid + '_comment'] = ext.name;

  // Add group to main project group
  const projectSection = objects['PBXProject'];
  for (const projKey in projectSection) {
    if (typeof projectSection[projKey] === 'string') continue;
    const proj = projectSection[projKey];
    if (proj.mainGroup) {
      const mainGroup = objects['PBXGroup'][proj.mainGroup];
      if (mainGroup) {
        mainGroup.children.push({
          value: groupUuid,
          comment: ext.name,
        });
      }
      break;
    }
  }

  // Shared sources compiled into this extension
  const sourceRefs = [{ uuid: swiftFileRefUuid, name: `${ext.name}.swift` }];
  for (const shared of ext.shared) {
    const uuid = project.generateUuid();
    objects['PBXFileReference'][uuid] = {
      isa: 'PBXFileReference',
      lastKnownFileType: 'sourcecode.swift',
      path: `"${shared}"`,
      sourceTree: '"<group>"',
    };
    objects['PBXFileReference'][uuid + '_comment'] = shared;
    objects['PBXGroup'][groupUuid].children.push({ value: uuid, comment: shared });
    sourceRefs.push({ uuid, name: shared });
  }

  const sourceBuildFiles = sourceRefs.map(({ uuid, name }) => {
    const buildFileUuid = project.generateUuid();
    objects['PBXBuildFile'][buildFileUuid] = {
      isa: 'PBXBuildFile',
      fileRef: uuid,
      fileRef_comment: name,
    };
    objects['PBXBuildFile'][buildFileUuid + '_comment'] = `${name} in Sources`;
    return { value: buildFileUuid, comment: `${name} in Sources` };
  });

  // Create Sources build phase for the extension target
  const sourcesBPUuid = project.generateUuid();
  objects['PBXSourcesBuildPhase'] = objects['PBXSourcesBuildPhase'] || {};
  objects['PBXSourcesBuildPhase'][sourcesBPUuid] = {
    isa: 'PBXSourcesBuildPhase',
    buildActionMask: 2147483647,
    files: sourceBuildFiles,
    runOnlyForDeploymentPostprocessing: 0,
  };
  objects['PBXSourcesBuildPhase'][sourcesBPUuid + '_comment'] = 'Sources';

  // Create Frameworks build phase
  const fwBPUuid = project.generateUuid();
  const fwBuildFiles = [];
  for (const fwName of ext.frameworks) {
    const fwFileRefUuid = project.generateUuid();
    objects['PBXFileReference'][fwFileRefUuid] = {
      isa: 'PBXFileReference',
      lastKnownFileType: 'wrapper.framework',
      name: `"${fwName}.framework"`,
      path: `"System/Library/Frameworks/${fwName}.framework"`,
      sourceTree: 'SDKROOT',
    };
    objects['PBXFileReference'][fwFileRefUuid + '_comment'] = `${fwName}.framework`;

    const fwBuildFileUuid = project.generateUuid();
    objects['PBXBuildFile'][fwBuildFileUuid] = {
      isa: 'PBXBuildFile',
      fileRef: fwFileRefUuid,
      fileRef_comment: `${fwName}.framework`,
    };
    objects['PBXBuildFile'][fwBuildFileUuid + '_comment'] = `${fwName}.framework in Frameworks`;

    fwBuildFiles.push({
      value: fwBuildFileUuid,
      comment: `${fwName}.framework in Frameworks`,
    });
  }

  objects['PBXFrameworksBuildPhase'] = objects['PBXFrameworksBuildPhase'] || {};
  objects['PBXFrameworksBuildPhase'][fwBPUuid] = {
    isa: 'PBXFrameworksBuildPhase',
    buildActionMask: 2147483647,
    files: fwBuildFiles,
    runOnlyForDeploymentPostprocessing: 0,
  };
  objects['PBXFrameworksBuildPhase'][fwBPUuid + '_comment'] = 'Frameworks';

  // Add build phases to the target
  nativeTarget.buildPhases = [
    { value: sourcesBPUuid, comment: 'Sources' },
    { value: fwBPUuid, comment: 'Frameworks' },
  ];

  console.log(`  ✅ Added extension target: ${ext.name}`);
}

// =============================================================================
// HELPER FUNCTIONS
// =============================================================================

function findGroupKey(objects, name) {
  const groups = objects['PBXGroup'];
  for (const key in groups) {
    if (typeof groups[key] === 'string') continue;
    if (groups[key].name === name || groups[key].name === `"${name}"`) {
      if (groups[key].children && groups[key].children.length > 2) {
        return key;
      }
    }
  }
  return null;
}

function findSourcesBuildPhase(objects, targetUuid) {
  const target = objects['PBXNativeTarget'][targetUuid];
  if (!target || !target.buildPhases) return null;

  for (const phase of target.buildPhases) {
    const phaseUuid = phase.value || phase;
    if (objects['PBXSourcesBuildPhase'] && objects['PBXSourcesBuildPhase'][phaseUuid]) {
      return phaseUuid;
    }
  }
  return null;
}

function findFileReferenceUuid(objects, fileName) {
  const refs = objects['PBXFileReference'];
  for (const key in refs) {
    if (typeof refs[key] === 'string') continue;
    if (refs[key].name === fileName || refs[key].name === `"${fileName}"`) {
      return key;
    }
  }
  return null;
}

function sourceFileIsCompiled(objects, sourcesPhaseKey, fileName) {
  const phase = objects['PBXSourcesBuildPhase'][sourcesPhaseKey];
  if (!phase || !phase.files) return false;
  return phase.files.some((f) => (f.comment || '').includes(fileName));
}

function fileReferenceExists(objects, fileName) {
  const refs = objects['PBXFileReference'];
  for (const key in refs) {
    if (typeof refs[key] === 'string') continue;
    if (refs[key].name === fileName || refs[key].name === `"${fileName}"`) {
      return true;
    }
  }
  return false;
}

// =============================================================================
// EXTENSION FILE CONTENT GENERATORS
// =============================================================================

function getExtensionInfoPlist(ext) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>CFBundleDisplayName</key>
    <string>${ext.name}</string>
    <key>CFBundleName</key>
    <string>$(PRODUCT_NAME)</string>
    <key>CFBundleExecutable</key>
    <string>$(EXECUTABLE_NAME)</string>
    <key>CFBundleIdentifier</key>
    <string>$(PRODUCT_BUNDLE_IDENTIFIER)</string>
    <key>CFBundleVersion</key>
    <string>$(CURRENT_PROJECT_VERSION)</string>
    <key>CFBundleShortVersionString</key>
    <string>1.0.0</string>
    <key>CFBundlePackageType</key>
    <string>$(PRODUCT_BUNDLE_PACKAGE_TYPE)</string>
    <key>CFBundleInfoDictionaryVersion</key>
    <string>6.0</string>
    <key>MinimumOSVersion</key>
    <string>16.0</string>
    <key>NSExtension</key>
    <dict>
        <key>NSExtensionPointIdentifier</key>
        <string>${ext.extensionPointId}</string>
        <key>NSExtensionPrincipalClass</key>
        <string>$(PRODUCT_MODULE_NAME).${ext.principalClass}</string>
    </dict>
</dict>
</plist>`;
}

function getExtensionEntitlements() {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
  <dict>
    <key>com.apple.developer.family-controls</key>
    <true/>
    <key>com.apple.security.application-groups</key>
    <array>
      <string>${APP_GROUP}</string>
    </array>
  </dict>
</plist>`;
}

// =============================================================================
// ANDROID NATIVE FILE COPYING
// =============================================================================

function withCopyAndroidNativeFiles(config) {
  const { withDangerousMod } = require('@expo/config-plugins');

  config = withDangerousMod(config, [
    'android',
    async (config) => {
      const projectRoot = config.modRequest.projectRoot;
      const sourceDir = path.join(projectRoot, 'android-native/prayer');
      const targetDir = path.join(
        projectRoot,
        'android/app/src/main/java/com/sacred/app/prayer'
      );

      if (fs.existsSync(sourceDir)) {
        console.log('📦 Copying native Android prayer overlay files...');
        if (!fs.existsSync(targetDir)) {
          fs.mkdirSync(targetDir, { recursive: true });
        }

        const files = fs.readdirSync(sourceDir);
        files.forEach((file) => {
          if (file.endsWith('.java')) {
            fs.copyFileSync(path.join(sourceDir, file), path.join(targetDir, file));
            console.log(`  ✅ Copied ${file}`);
          }
        });

        const mainAppPath = path.join(
          projectRoot,
          'android/app/src/main/java/com/sacred/app/MainApplication.kt'
        );
        if (fs.existsSync(mainAppPath)) {
          let content = fs.readFileSync(mainAppPath, 'utf8');
          if (!content.includes('import com.sacred.app.prayer.PrayerOverlayPackage')) {
            content = content.replace(
              /(package com\.sacred\.app)/,
              '$1\n\nimport com.sacred.app.prayer.PrayerOverlayPackage'
            );
          }
          if (!content.includes('PrayerOverlayPackage()')) {
            content = content.replace(
              /(packages\.add\(.*?\))/s,
              '$1\n        packages.add(PrayerOverlayPackage())'
            );
          }
          fs.writeFileSync(mainAppPath, content);
          console.log('  ✅ Updated MainApplication.kt');
        }
      }

      return config;
    },
  ]);

  return config;
}
