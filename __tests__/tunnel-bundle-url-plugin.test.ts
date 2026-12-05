/**
 * Tests for the HTTPS tunnel bundle URL config plugin.
 *
 * This fix used to live as a hand-edit to ios/Sacred/AppDelegate.mm. Because
 * `expo prebuild --clean` regenerates ios/ from scratch, every prebuild
 * silently reverted it: no error, no failed build, just a dev client that
 * would no longer connect over an ngrok tunnel. Moving it into a plugin is
 * what makes it survive, and these tests pin the transform the plugin applies.
 */

const { patchBundleURL } = require('@/plugins/withTunnelBundleURL.js');

// The bundleURL method exactly as `expo prebuild` emits it for Expo 52.
const GENERATED = `- (NSURL *)bundleURL
{
#if DEBUG
  return [[RCTBundleURLProvider sharedSettings] jsBundleURLForBundleRoot:@".expo/.virtual-metro-entry"];
#else
  return [[NSBundle mainBundle] URLForResource:@"main" withExtension:@"jsbundle"];
#endif
}
`;

describe('patchBundleURL', () => {
  it('strips the port for https and leaves other schemes alone', () => {
    const patched = patchBundleURL(GENERATED);

    // The https guard is what makes this safe: a plain http LAN connection on
    // :8081 must keep its port or the dev client cannot reach Metro at all.
    expect(patched).toContain('[bundleURL.scheme isEqualToString:@"https"]');
    expect(patched).toContain('components.port = nil');
    expect(patched).toContain('return components.URL;');

    // Non-https falls through to the unmodified URL.
    expect(patched).toContain('return bundleURL;');
  });

  it('leaves the release branch untouched', () => {
    const patched = patchBundleURL(GENERATED);

    expect(patched).toContain(
      'return [[NSBundle mainBundle] URLForResource:@"main" withExtension:@"jsbundle"];'
    );
  });

  it('is idempotent, so a prebuild without --clean does not nest the patch', () => {
    const once = patchBundleURL(GENERATED);
    const twice = patchBundleURL(once);

    expect(twice).toBe(once);
    expect(twice.match(/components\.port = nil/g)).toHaveLength(1);
  });

  it('keeps whatever bundle root Expo generates', () => {
    // Pinning the bundle root would mean an Expo upgrade silently stops
    // matching, which is the exact failure mode this plugin replaced.
    const renamed = GENERATED.replace(
      '.expo/.virtual-metro-entry',
      '.expo/.some-future-entry'
    );

    const patched = patchBundleURL(renamed);

    expect(patched).toContain('jsBundleURLForBundleRoot:@".expo/.some-future-entry"');
    expect(patched).toContain('components.port = nil');
  });

  it('throws loudly when the template no longer matches', () => {
    // Returning the input unchanged here would drop the fix without a trace -
    // precisely the silent regression this plugin exists to stop.
    expect(() => patchBundleURL('- (NSURL *)bundleURL\n{\n  return nil;\n}\n')).toThrow(
      /could not find the generated jsBundleURLForBundleRoot/
    );
  });

  it('produces the AppDelegate that is committed today', () => {
    const fs = require('fs');
    const path = require('path');
    const committed = fs.readFileSync(
      path.join(__dirname, '..', 'ios', 'Sacred', 'AppDelegate.mm'),
      'utf8'
    );

    // The plugin must reproduce the working hand-edit byte for byte, so
    // adopting it changes no behaviour on a machine that already builds.
    const patchedBody = patchBundleURL(GENERATED);
    const debugBranch = patchedBody
      .split('#if DEBUG')[1]
      .split('#else')[0];

    expect(committed).toContain(debugBranch.trimEnd());
  });
});
