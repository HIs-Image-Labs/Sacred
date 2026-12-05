const { withAppDelegate } = require('@expo/config-plugins');

/**
 * Strip the port from the dev-client bundle URL when Metro is served over an
 * HTTPS tunnel.
 *
 * RCTBundleURLProvider always appends :8081, but an HTTPS tunnel (ngrok and
 * friends) serves on 443. The generated AppDelegate therefore asks for
 * https://<host>:8081/... which the tunnel does not answer, and the dev client
 * fails to load any JS.
 *
 * This must live in a config plugin rather than in ios/Sacred/AppDelegate.mm
 * directly. `expo prebuild --clean` regenerates ios/ from scratch (both EAS
 * build profiles run it as their prebuildCommand), so the hand-edit that used
 * to carry this fix was silently reverted every time anyone prebuilt — the fix
 * disappeared from the working tree with no error and no diff anyone looked
 * at, and only resurfaced as a dev client that would not connect.
 *
 * @see plugins/withModularHeaders.js, which exists for the same reason.
 */

// Present only once the patch has been applied. Used to make the transform
// idempotent: `expo prebuild` without --clean re-runs mods over the existing
// AppDelegate, and patching an already-patched file would nest the block.
const PATCH_MARKER = 'components.port = nil';

// The single-line return that Expo generates inside the #if DEBUG branch. The
// bundle root is captured rather than hardcoded so an Expo upgrade that
// changes it (".expo/.virtual-metro-entry" today) does not silently stop
// matching.
const GENERATED_RETURN =
  /return \[\[RCTBundleURLProvider sharedSettings\] jsBundleURLForBundleRoot:@"([^"]*)"\];/;

/**
 * Rewrite the generated AppDelegate's DEBUG bundle URL to drop the port on
 * HTTPS. Pure string transform, exported for testing.
 *
 * Throws rather than returning the input unchanged when the expected code is
 * missing: silently doing nothing is exactly the failure this plugin exists to
 * prevent, and a loud prebuild failure is far cheaper to diagnose than a dev
 * client that will not connect.
 */
function patchBundleURL(contents) {
  if (contents.includes(PATCH_MARKER)) {
    return contents;
  }

  const match = contents.match(GENERATED_RETURN);
  if (!match) {
    throw new Error(
      'withTunnelBundleURL: could not find the generated jsBundleURLForBundleRoot ' +
        'return in AppDelegate. Expo likely changed the template - update ' +
        'GENERATED_RETURN in plugins/withTunnelBundleURL.js to match, or the ' +
        'HTTPS tunnel fix will be silently dropped.'
    );
  }

  const bundleRoot = match[1];

  return contents.replace(
    GENERATED_RETURN,
    () =>
      `NSURL *bundleURL = [[RCTBundleURLProvider sharedSettings] jsBundleURLForBundleRoot:@"${bundleRoot}"];\n` +
      '  // RCTBundleURLProvider always appends :8081, but HTTPS tunnels (ngrok) serve on 443 — strip the port\n' +
      '  if ([bundleURL.scheme isEqualToString:@"https"] && bundleURL.port != nil) {\n' +
      '    NSURLComponents *components = [NSURLComponents componentsWithURL:bundleURL resolvingAgainstBaseURL:NO];\n' +
      '    components.port = nil;\n' +
      '    return components.URL;\n' +
      '  }\n' +
      '  return bundleURL;'
  );
}

const withTunnelBundleURL = (config) => {
  return withAppDelegate(config, (config) => {
    const { language } = config.modResults;

    // The patch is Objective-C. Expo 52 generates AppDelegate.mm; a later
    // upgrade that switches the template to Swift would need this rewritten
    // rather than skipped, so fail instead of quietly doing nothing.
    if (language !== 'objc' && language !== 'objcpp') {
      throw new Error(
        `withTunnelBundleURL: expected an Objective-C AppDelegate, got "${language}". ` +
          'Rewrite the patch for the new template - skipping it would drop the ' +
          'HTTPS tunnel fix without warning.'
      );
    }

    config.modResults.contents = patchBundleURL(config.modResults.contents);

    return config;
  });
};

module.exports = withTunnelBundleURL;
module.exports.patchBundleURL = patchBundleURL;
