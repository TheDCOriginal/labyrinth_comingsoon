const fs = require('fs');
const path = require('path');

const projectDir = __dirname;

try {
    console.log("Starting build for offline index_offline.html...");

    // 1. Read files
    let html = fs.readFileSync(path.join(projectDir, 'index.html'), 'utf8');
    let css = fs.readFileSync(path.join(projectDir, 'style.css'), 'utf8');
    let js = fs.readFileSync(path.join(projectDir, 'main.js'), 'utf8');

    // 2. Convert images to Base64 Data URIs
    console.log("Converting assets to base64...");
    const landscapeBase64 = fs.readFileSync(path.join(projectDir, 'assets', 'landscape.jpg')).toString('base64');
    const depthBase64 = fs.readFileSync(path.join(projectDir, 'assets', 'depth.png')).toString('base64');
    const logoBase64 = fs.readFileSync(path.join(projectDir, 'assets', 'logo.png')).toString('base64');

    const landscapeDataUri = `data:image/jpeg;base64,${landscapeBase64}`;
    const depthDataUri = `data:image/png;base64,${depthBase64}`;
    const logoDataUri = `data:image/png;base64,${logoBase64}`;

    // 3. Inject base64 images into JS configuration
    console.log("Injecting base64 textures into JS...");
    js = js.replace(/'assets\/landscape\.jpg'/g, `"${landscapeDataUri}"`);
    js = js.replace(/'assets\/depth\.png'/g, `"${depthDataUri}"`);

    // 4. Inject base64 logo into HTML
    console.log("Injecting base64 logo into HTML...");
    html = html.replace(/src="assets\/logo\.png"/g, `src="${logoDataUri}"`);

    // 5. Inline CSS
    console.log("Inlining CSS...");
    const cssLinkRegex = /<link rel="stylesheet" href="style\.css">/i;
    html = html.replace(cssLinkRegex, `<style>${css}</style>`);

    // 6. Inline JS (and remove defer/async attributes since it's inline)
    console.log("Inlining JS...");
    const jsScriptRegex = /<script src="main\.js" defer><\/script>/i;
    html = html.replace(jsScriptRegex, `<script>${js}</script>`);

    // 7. Write index_offline.html
    const outputPath = path.join(projectDir, 'index_offline.html');
    fs.writeFileSync(outputPath, html, 'utf8');

    console.log(`Successfully compiled offline build at: ${outputPath}`);
} catch (error) {
    console.error("Failed to build standalone offline package:", error);
    process.exit(1);
}
