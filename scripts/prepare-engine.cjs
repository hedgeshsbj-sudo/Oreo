const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const bin = path.join(root, 'node_modules', 'stockfish', 'bin');
const out = path.join(root, 'public', 'engine');
const licenses = path.join(root, 'public', 'licenses');

const engineJs = 'stockfish-19-lite-single.js';
const engineWasm = 'stockfish-19-lite-single.wasm';

fs.mkdirSync(out, { recursive: true });
fs.mkdirSync(licenses, { recursive: true });

for (const name of [engineJs, engineWasm]) {
  const source = path.join(bin, name);
  if (!fs.existsSync(source)) {
    throw new Error('Stockfish asset is missing: ' + source);
  }
  fs.copyFileSync(source, path.join(out, name === engineJs ? 'stockfish.js' : 'stockfish.wasm'));
}

const stockfishLicense = path.join(root, 'node_modules', 'stockfish', 'Copying.txt');
if (fs.existsSync(stockfishLicense)) {
  fs.copyFileSync(stockfishLicense, path.join(licenses, 'stockfish-GPL-3.0.txt'));
}

console.log('Bundled Stockfish 19 lite single-threaded engine.');
