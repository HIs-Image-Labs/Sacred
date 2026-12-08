const { withPodfile } = require('@expo/config-plugins');

/**
 * Configure the Podfile for React Native Firebase compatibility and to work
 * around an fmtlib/Xcode incompatibility.
 *
 * Everything here must live in this plugin rather than in ios/Podfile directly:
 * `expo prebuild --clean` regenerates ios/ from scratch (both EAS build
 * profiles run it as their prebuildCommand), so a hand-edit to ios/Podfile is
 * silently discarded and the build breaks again with the same fmt consteval
 * error it was added to fix.
 */

// Added to the generated Podfile's post_install hook.
//
//  - Firebase/FBSDK need the C++ standard pinned to c++17.
//  - fmt is deliberately excluded from that pin: Xcode 26's Clang cannot
//    compile fmt's consteval-based format-string checks, so fmt instead gets
//    FMT_USE_CONSTEVAL=0 and a source patch (see below).
const POST_INSTALL_BLOCK = `    # Xcode 27 refuses to build a target whose IPHONEOS_DEPLOYMENT_TARGET is
    # below 15.0, and several transitive pods (GoogleSignIn, AppAuth,
    # PromisesObjC, GTMSessionFetcher, GoogleUtilities, GTMAppAuth and the
    # RNCAsyncStorage resource bundle) still declare 9.0-12.0. Clamp every pod
    # target, and the generated Pods project itself, to the app's own minimum.
    min_ios = '16.0'
    installer.pods_project.build_configurations.each do |config|
      current = config.build_settings['IPHONEOS_DEPLOYMENT_TARGET']
      if current.nil? || current.to_f < min_ios.to_f
        config.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = min_ios
      end
    end
    installer.pods_project.targets.each do |target|
      target.build_configurations.each do |config|
        current = config.build_settings['IPHONEOS_DEPLOYMENT_TARGET']
        if current.nil? || current.to_f < min_ios.to_f
          config.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = min_ios
        end
      end
    end

    # Fix for Firebase + FBSDK compatibility
    # fmt is excluded: Xcode 26's Clang fails to compile fmt's consteval-based
    # format-string checks (fmtlib upstream issue), so fmt gets its own
    # FMT_USE_CONSTEVAL=0 override below instead of the c++17 downgrade.
    installer.pods_project.targets.each do |target|
      next if target.name == 'fmt'
      target.build_configurations.each do |config|
        config.build_settings['CLANG_CXX_LANGUAGE_STANDARD'] = 'c++17'
      end
    end
    installer.pods_project.targets.each do |target|
      next unless target.name == 'fmt'
      target.build_configurations.each do |config|
        config.build_settings['GCC_PREPROCESSOR_DEFINITIONS'] ||= ['$(inherited)']
        config.build_settings['GCC_PREPROCESSOR_DEFINITIONS'] << 'FMT_USE_CONSTEVAL=0'
      end
    end

    # fmt's own autodetection unconditionally #defines FMT_USE_CONSTEVAL with
    # no #ifndef guard, so the -D above gets clobbered by fmt's own #define.
    # Patch in a guard so newer Xcode/Clang (which trips a real fmtlib
    # consteval compile bug) can be forced to skip the consteval codepath.
    # Re-applied on every \`pod install\` since Pods/ is regenerated each time.
    fmt_header = File.join(installer.sandbox.pod_dir('fmt').to_s, 'include/fmt/base.h')
    if File.exist?(fmt_header)
      contents = File.read(fmt_header)
      unguarded = <<~UNGUARDED
        // Detect consteval, C++20 constexpr extensions and std::is_constant_evaluated.
        #if !defined(__cpp_lib_is_constant_evaluated)
        #  define FMT_USE_CONSTEVAL 0
        #elif FMT_CPLUSPLUS < 201709L
        #  define FMT_USE_CONSTEVAL 0
        #elif FMT_GLIBCXX_RELEASE && FMT_GLIBCXX_RELEASE < 10
        #  define FMT_USE_CONSTEVAL 0
        #elif FMT_LIBCPP_VERSION && FMT_LIBCPP_VERSION < 10000
        #  define FMT_USE_CONSTEVAL 0
        #elif defined(__apple_build_version__) && __apple_build_version__ < 14000029L
        #  define FMT_USE_CONSTEVAL 0  // consteval is broken in Apple clang < 14.
        #elif FMT_MSC_VERSION && FMT_MSC_VERSION < 1929
        #  define FMT_USE_CONSTEVAL 0  // consteval is broken in MSVC VS2019 < 16.10.
        #elif defined(__cpp_consteval)
        #  define FMT_USE_CONSTEVAL 1
        #elif FMT_GCC_VERSION >= 1002 || FMT_CLANG_VERSION >= 1101
        #  define FMT_USE_CONSTEVAL 1
        #else
        #  define FMT_USE_CONSTEVAL 0
        #endif
        #if FMT_USE_CONSTEVAL
      UNGUARDED
      if contents.include?(unguarded)
        guarded = unguarded.sub(
          "// Detect consteval, C++20 constexpr extensions and std::is_constant_evaluated.\\n",
          "// Detect consteval, C++20 constexpr extensions and std::is_constant_evaluated.\\n#ifndef FMT_USE_CONSTEVAL\\n"
        ).sub("#endif\\n#if FMT_USE_CONSTEVAL\\n", "#endif\\n#endif\\n#if FMT_USE_CONSTEVAL\\n")
        # fmt's headers arrive mode 444 from the CocoaPods cache, so the
        # write below fails with EACCES on a clean install. Make it writable
        # first; Pods/ is regenerated anyway.
        File.chmod(0644, fmt_header)
        File.write(fmt_header, contents.sub(unguarded, guarded))
      end
    end`;

// The block written by earlier versions of this plugin, removed on sight so it
// cannot re-apply the c++17 pin to fmt after the exclusion above.
const LEGACY_POST_INSTALL_BLOCK = `    # Fix for Firebase + FBSDK compatibility
    installer.pods_project.targets.each do |target|
      target.build_configurations.each do |config|
        config.build_settings['CLANG_CXX_LANGUAGE_STANDARD'] = 'c++17'
      end
    end
`;

const withModularHeaders = (config) => {
  return withPodfile(config, (config) => {
    const podfile = config.modResults;

    // Add Firebase static framework variable before platform declaration
    if (!podfile.contents.includes('$RNFirebaseAsStaticFramework')) {
      podfile.contents = podfile.contents.replace(
        /platform :ios/,
        '$RNFirebaseAsStaticFramework = true\n\nplatform :ios'
      );
    }

    // Insert the post_install additions. Keyed on the fmt marker rather than
    // on CLANG_CXX_LANGUAGE_STANDARD: the old version of this plugin wrote
    // only the c++17 pin, so a Podfile carrying just that still needs the fmt
    // workaround added.
    if (!podfile.contents.includes('FMT_USE_CONSTEVAL')) {
      if (!podfile.contents.includes('post_install do |installer|')) {
        throw new Error(
          'withModularHeaders: no post_install hook found in the generated Podfile'
        );
      }

      // Drop the block written by the previous version of this plugin. A
      // prebuild without --clean re-runs mods over the existing Podfile, and
      // leaving the old block in place would re-apply c++17 to every target
      // including fmt, defeating the exclusion added below.
      podfile.contents = podfile.contents.replace(LEGACY_POST_INSTALL_BLOCK, '');

      podfile.contents = podfile.contents.replace(
        /post_install do \|installer\|/,
        'post_install do |installer|\n' + POST_INSTALL_BLOCK
      );
    }

    return config;
  });
};

module.exports = withModularHeaders;
