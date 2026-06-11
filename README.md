# Flowing Soon — Labyrinth 3D Coming Soon Page

An immersive, luxurious 3D "Coming Soon" landing page featuring interactive elements, mouse/touch parallax, custom displacement shaders, and ambient soundscapes.

## Features

- **3D Mouse & Touch Parallax**: Utilizes Three.js and custom GLSL vertex/fragment shaders to perform mountain parallax displacements based on cursor coordinates.
- **Living River Effect**: A dynamic, organic river flow animation restricted to the river coordinates, alongside full-screen water refraction ripples.
- **Unified PointerEvents Scratch-Off**:
  - **Desktop (Mouse)**: Scratch-to-reveal text on cursor hover (no click required).
  - **Mobile/Tablet (Touch)**: Tap-and-drag scratch-to-reveal text, built with `setPointerCapture` to track fingers moving beyond the text bounding box.
  - **Scroll Isolation**: Utilizes `touch-action: none` to isolate touch gestures, preventing browser scroll-bouncing when scratching.
- **Symmetrical Preloader SVG**: A high-end white-reflective concentric logo animation behaving like liquid light, with SPECULAR lighting bloom and automatic transition sequences.
- **Autoplay Audio Matrix**: Falls back to muted background audio if the browser blocks unmuted autoplay, and fades in on the first user click/keypress/touch.
- **Dynamic Text Scaling**: Responsive WebGL text scaling adjusting dynamically to `80%` viewport width on mobile, `60%` on tablets, and `45%` on desktops.

## File Structure

```
coming-soon-3d/
├── assets/
│   ├── landscape.jpg                   # Mountain texture map
│   ├── depth.png                       # Parallax depth coordinate map
│   ├── logo.png                        # Main footer logo
│   └── tunetank-meditation-music.mp3   # Ambient soundtrack
├── index.html                          # Layout structure & SVG preloader
├── style.css                           # Glassmorphic styling & responsive layouts
├── main.js                             # Three.js application logic & event listeners
├── index_offline.html                  # Inlined single-file package for offline usage
└── README.md                           # Documentation
```

## Getting Started

### 1. Local Development Server
To run the project locally, serve the directory using any static web server. 

Using Node.js's `http-server` (recommended with caching disabled to prevent caching old JS/CSS files):
```bash
npx http-server . -p 8080 -c-1
```
Open [http://localhost:8080](http://localhost:8080) in your browser.

### 2. Offline Mode (No Server Needed)
To test or use the website without setting up a local server:
1. Double-click `index_offline.html` to open it directly in Chrome, Safari, or Firefox (via the `file://` protocol).
2. It inlines the CSS, JS, landscape, and depth maps as base64 strings to completely bypass browser local CORS restrictions.
*Note: Make sure the `assets/` folder remains relative if you wish to hear the background music in offline mode.*

## Deployment

To deploy this project as a live website:
1. Upload the files (`index.html`, `style.css`, `main.js`, and the `assets/` directory) to any static web hosting provider (e.g., **Netlify**, **Vercel**, **GitHub Pages**, or your own server via **FTP**).
2. Ensure browser caching is configured appropriately for static assets.
