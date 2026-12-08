#!/bin/sh
# Runs the Foundation-only prayer window rules in a booted iOS Simulator.
# Boot one first: xcrun simctl boot "iPhone 15 Plus"
set -e
cd "$(dirname "$0")/.."
out=$(mktemp -d)
xcrun --sdk iphonesimulator swiftc -target "$(uname -m)-apple-ios16.0-simulator" \
  -parse-as-library ios-native/shared/PrayerWindows.swift \
  ios-native/tests/PrayerWindowsTests.swift -o "$out/tests"
xcrun simctl spawn booted "$out/tests"
