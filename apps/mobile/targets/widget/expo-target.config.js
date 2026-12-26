/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
module.exports = (config) => ({
  type: 'widget',
  name: 'CranWidget',
  displayName: 'Cran',
  bundleIdentifier: '.widget',
  deploymentTarget: '17.0',
  frameworks: ['SwiftUI', 'WidgetKit'],
  // Same values as src/theme/tokens.ts.
  colors: {
    $accent: '#3554F5',
    $widgetBackground: '#FFFFFF',
    ink: '#14161F',
    muted: '#5E6475',
    track: '#E9EBF1',
    protein: '#E8701A',
  },
  entitlements: {
    'com.apple.security.application-groups':
      config.ios.entitlements['com.apple.security.application-groups'],
  },
});
