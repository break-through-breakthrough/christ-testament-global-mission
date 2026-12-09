const fs = require('fs');
const path = require('path');
const pngToIco = require('png-to-ico');

async function run() {
  const srcPng = path.resolve(__dirname, '..', 'public', 'icon-512.png');
  const buildDir = path.resolve(__dirname, 'build');
  const outIco = path.join(buildDir, 'icon.ico');
  const outPng = path.join(buildDir, 'icon.png');

  fs.mkdirSync(buildDir, { recursive: true });
  fs.copyFileSync(srcPng, outPng);

  const icoBuffer = await pngToIco(srcPng);
  fs.writeFileSync(outIco, icoBuffer);
  console.log(`Generated Windows icon at ${outIco} (${icoBuffer.length} bytes)`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
