// Gives the app an "ad-hoc" signature. Apple Silicon Macs refuse to open an app with no signature at all;
// with this one, macOS shows its usual "unidentified developer" prompt the first time instead.
const { execFileSync } = require('child_process');
const path = require('path');

exports.default = async function (context) {
  if (context.electronPlatformName !== 'darwin') return;
  const app = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`);
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', app], { stdio: 'inherit' });
};
