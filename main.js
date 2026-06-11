// 3D Mouse Parallax & Living River Effect using Three.js & Depth Map Shaders

// ==========================================================================
// Generative Ambient Synth (Warm Drone + Consonant Harp/Music-Box Plucks)
// ==========================================================================
class AmbientSynth {
    constructor() {
        // Capture the native audio element from index.html for native browser autoplay support
        this.audio = document.getElementById('bg-music');
        if (!this.audio) {
            this.audio = new Audio('assets/tunetank-meditation-music-347818.mp3');
            this.audio.preload = 'auto';
            this.audio.loop = true;
        }
        
        // Start volume low for the preloader fade-in sequence
        this.audio.volume = 0.05;
        this.isPlaying = false;
        this.fadeInterval = null;
    }

    fadeIn(durationMs) {
        if (this.fadeInterval) clearInterval(this.fadeInterval);
        const startVolume = this.audio.volume || 0.01;
        const targetVolume = 0.45; // Cozy ambient volume
        const stepTime = 50; // Update every 50ms
        const steps = durationMs / stepTime;
        const volumeStep = (targetVolume - startVolume) / steps;
        
        let currentStep = 0;
        this.fadeInterval = setInterval(() => {
            currentStep++;
            this.audio.volume = Math.min(targetVolume, startVolume + currentStep * volumeStep);
            if (currentStep >= steps) {
                clearInterval(this.fadeInterval);
                this.fadeInterval = null;
            }
        }, stepTime);
    }

    start() {
        this.isPlaying = true;
        this.audio.muted = false;
        this.audio.volume = 0.45;
        const soundToggle = document.getElementById('sound-toggle');
        if (soundToggle) soundToggle.classList.add('playing');

        this.audio.play().catch(err => {
            console.warn("Audio playback failed on user trigger:", err);
            this.isPlaying = false;
            if (soundToggle) soundToggle.classList.remove('playing');
        });
    }

    stop() {
        this.isPlaying = false;
        const soundToggle = document.getElementById('sound-toggle');
        if (soundToggle) soundToggle.classList.remove('playing');

        if (this.fadeInterval) {
            clearInterval(this.fadeInterval);
            this.fadeInterval = null;
        }
        this.audio.pause();
    }
}

// ==========================================================================
// Main Parallax & Living River WebGL Logic
// ==========================================================================
document.addEventListener('DOMContentLoaded', () => {
    // DOM Elements
    const container = document.getElementById('hero');
    const canvas = document.getElementById('parallax-canvas');
    const loader = document.getElementById('loader');
    const titleText = document.getElementById('title-text');
    const soundToggle = document.getElementById('sound-toggle');
    
    let cleanupAudioListeners = null;

    // Ambient Music Synth Controller
    const synth = new AmbientSynth();

    // Loader State Variables (Declared before calling triggerAnimationStart)
    let assetsLoaded = false;
    let animationTriggered = false;
    let animationStarted = false;
    
    // Start loader drawing animation and music playback attempt immediately on page load!
    triggerAnimationStart();
    
    // Check if WebGL is supported
    if (!isWebGLSupported()) {
        activateFallback();
        return;
    }

    // Config & Parameters
    const config = {
        image: 'assets/landscape.jpg',
        depthMap: 'assets/depth.png',
        thresholdX: 0.035,  // Horizontal displacement strength (subtle & premium)
        thresholdY: 0.03,   // Vertical displacement strength
        focus: 0.52,        // Depth focal plane (0 = background, 0.5 = midground, 1 = foreground)
        zoom: 0.94,         // Slight scale-up (zoom in) to prevent edge tearing during movement
        easing: 0.07        // Easing coefficient for smooth lerp (lower = smoother)
    };

    // Three.js State
    let scene, camera, renderer, material, mesh, clock;
    let texturesLoaded = 0;
    const totalTextures = 2;
    
    // Mouse Interaction State
    const mouse = new THREE.Vector2(0, 0);       // Interpolated cursor coordinates for parallax
    const targetMouse = new THREE.Vector2(0, 0); 
    
    const mouseUv = new THREE.Vector2(0.5, 0.5); // Interpolated spotlight coordinates (screen space)
    const targetMouseUv = new THREE.Vector2(0.5, 0.5);
    
    let currentRevealRadius = 0.0;
    let targetRevealRadius = 0.0;
    
    let currentRevealOpacity = 0.0;
    let targetRevealOpacity = 0.0;
    let lastInteractionTime = -999.0; // Initialize negative to prevent text from showing on page load
    let isHovered = false;
    let isMainPageLoaded = false; // Block reveal interactions before loader fully fades out
    
    // Reveal Painting State Machine
    const STATE_HIDDEN = 0;
    const STATE_PAINTING = 1;
    const STATE_FADING_INACTIVE = 2;
    const STATE_FADING_REVEALED = 3;
    const STATE_LOCKOUT = 4;
    
    let currentState = STATE_HIDDEN;
    let fadeStartTime = 0.0;
    let lockoutStartTime = 0.0;
    let textPixels = []; // Coordinates of text pixels
    
    // Gyroscope State for Mobile
    let hasGyroscope = false;
    let initialOrientation = null;

    // Load textures
    const textureLoader = new THREE.TextureLoader();
    let originalTexture, depthTexture;

    // 1. Text Canvas texture creation (Sized to ~45% of total screen)
    const textCanvas = document.createElement('canvas');
    textCanvas.width = 1024;
    textCanvas.height = 576;
    const textCtx = textCanvas.getContext('2d');
    
    // Draw initial text (black bg, white text for WebGL mask)
    drawTextCanvas();
    const textTexture = new THREE.CanvasTexture(textCanvas);

    // 2. Reveal Canvas texture creation for scratch-off painting
    const revealCanvas = document.createElement('canvas');
    revealCanvas.width = 1024;
    revealCanvas.height = 576;
    const revealCtx = revealCanvas.getContext('2d');
    
    // Initialize reveal canvas to black (hidden)
    revealCtx.fillStyle = '#000000';
    revealCtx.fillRect(0, 0, 1024, 576);
    const revealTexture = new THREE.CanvasTexture(revealCanvas);
    revealTexture.minFilter = THREE.LinearFilter;
    revealTexture.generateMipmaps = false;

    // Redraw text once Google Web Fonts are fully loaded to update family face
    document.fonts.ready.then(() => {
        drawTextCanvas();
        textTexture.needsUpdate = true;
    });

    function drawTextCanvas() {
        textCtx.fillStyle = '#000000';
        textCtx.fillRect(0, 0, 1024, 576);
        textCtx.fillStyle = '#ffffff';
        textCtx.textAlign = 'center';
        textCtx.textBaseline = 'middle';
        
        // Scale font size and letter spacing dynamically to occupy exactly 960px width of the 1024px canvas
        let fontSize = 48;
        textCtx.font = `200 ${fontSize}px Overpass, Interstate, sans-serif`;
        textCtx.letterSpacing = '14px';
        
        const currentWidth = textCtx.measureText('Flowing Soon').width;
        if (currentWidth > 0) {
            fontSize = Math.floor(fontSize * (960 / currentWidth));
        }
        
        const letterSpacingVal = Math.floor(14 * (fontSize / 48));
        textCtx.font = `200 ${fontSize}px Overpass, Interstate, sans-serif`;
        textCtx.letterSpacing = `${letterSpacingVal}px`;
        textCtx.fillText('Flowing Soon', 512, 288);
        
        // Scan text canvas to find pixel coordinates for painting check
        setTimeout(() => {
            const imgData = textCtx.getImageData(0, 0, 1024, 576);
            const data = imgData.data;
            textPixels = [];
            // Subsample to optimize performance (every 4th pixel)
            for (let y = 0; y < 576; y += 4) {
                for (let x = 0; x < 1024; x += 4) {
                    const idx = (y * 1024 + x) * 4;
                    if (data[idx] > 128) {
                        textPixels.push({ x, y });
                    }
                }
            }
        }, 100);
    }

    function getPercentRevealed() {
        if (textPixels.length === 0) return 0.0;
        const revealData = revealCtx.getImageData(0, 0, 1024, 576).data;
        let revealedCount = 0;
        for (let i = 0; i < textPixels.length; i++) {
            const p = textPixels[i];
            const idx = (p.y * 1024 + p.x) * 4;
            if (revealData[idx] > 128) {
                revealedCount++;
            }
        }
        return revealedCount / textPixels.length;
    }

    function paintAt(clientX, clientY) {
        if (!isMainPageLoaded) return; // Block paint reveal interaction before the main page is fully loaded!
        
        // Allow painting in all states to interrupt fade-out and make the text visible again
        if (currentState === STATE_LOCKOUT) return;
        
        // Transition to painting state
        if (currentState !== STATE_PAINTING) {
            currentState = STATE_PAINTING;
        }
        
        lastInteractionTime = clock.getElapsedTime();
        
        // Map page coordinates to 1024x576 canvas coordinates relative to the text overlay
        const rect = titleText.getBoundingClientRect();
        const canvasX = ((clientX - rect.left) / rect.width) * 1024;
        const canvasY = ((clientY - rect.top) / rect.height) * 576;
        
        // Paint a soft feathered circle on reveal canvas
        // 260px radius covers approximately 1.5 words of "Flowing Soon" on a 1024px canvas
        const brushRadius = 260;
        const grad = revealCtx.createRadialGradient(canvasX, canvasY, 0, canvasX, canvasY, brushRadius);
        grad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
        grad.addColorStop(0.35, 'rgba(255, 255, 255, 0.95)');
        grad.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
        
        revealCtx.fillStyle = grad;
        revealCtx.beginPath();
        revealCtx.arc(canvasX, canvasY, brushRadius, 0, Math.PI * 2);
        revealCtx.fill();
        
        revealTexture.needsUpdate = true;
        
        checkRevealPercentage();
    }
    
    let lastCheckTime = 0.0;
    function checkRevealPercentage() {
        const now = clock.getElapsedTime();
        if (now - lastCheckTime < 0.1) return; // Cap check frequency to 10Hz
        lastCheckTime = now;
        
        const percent = getPercentRevealed();
        if (percent > 0.80) { // 80% of the text has been revealed -> trigger transition to revealed fadeout
            currentState = STATE_FADING_REVEALED;
            fadeStartTime = now;
        }
    }

    // Custom Shader Code
    const vertexShader = `
        varying vec2 vUv;
        void main() {
            vUv = uv;
            gl_Position = vec4(position, 1.0);
        }
    `;

    const fragmentShader = `
        uniform sampler2D uTexture;
        uniform sampler2D uDepthMap;
        uniform sampler2D uTextTexture;
        uniform sampler2D uRevealTexture;
        uniform vec2 uMouse;
        uniform vec2 uMouseUv;
        uniform vec2 uThreshold;
        uniform float uFocus;
        uniform float uZoom;
        uniform float uTime;
        uniform float uRevealRadius;
        uniform float uRevealOpacity;
        uniform vec2 uResolution;
        uniform vec2 uTextureResolution;
        uniform float uTextWidthPercent;
        
        varying vec2 vUv;

        // Procedural Water Caustics Generator
        // Low opacity and extremely slow movement for realistic sunlight refraction
        vec3 getCaustics(vec2 uv, float time) {
            // Shift coordinates to generate beautiful non-zero caustics
            vec2 p = uv * 8.0 - 250.0; 
            float t = time * 0.15; // Slow, elegant movement
            
            vec2 i = p;
            float c = 1.0;
            float inten = 0.005;

            for (int n = 0; n < 4; n++) {
                float t_val = t * (1.0 - (3.2 / float(n+1)));
                i = p + vec2(cos(t_val - i.x) + sin(t_val + i.y), sin(t_val - i.y) + cos(t_val + i.x));
                c += 1.0 / length(vec2(p.x / (sin(i.x+t_val)/inten), p.y / (cos(i.y+t_val)/inten)));
            }
            
            c /= 4.0;
            c = 1.17 - pow(c, 1.4);
            float val = pow(max(0.0, c), 8.0); // Create sharp light rays
            
            // Golden Amber Caustics (Blade Runner 2049 style) with visible but elegant opacity
            return vec3(1.0, 0.74, 0.42) * val * 0.25; 
        }

        void main() {
            // "background-size: cover" mapping calculation in WebGL
            float screenAspect = uResolution.x / uResolution.y;
            float textureAspect = uTextureResolution.x / uTextureResolution.y;
            
            vec2 ratio = vec2(
                min(screenAspect / textureAspect, 1.0),
                min(textureAspect / screenAspect, 1.0)
            );
            
            // Center, zoom, and fit texture coordinates
            vec2 uv = (vUv - 0.5) * ratio * uZoom + 0.5;
            
            // Read base depth map to calculate parallax displacement
            float baseDepth = texture2D(uDepthMap, uv).r;
            
            // 1. Mouse Parallax displacement
            vec2 displacement = uMouse * (baseDepth - uFocus) * uThreshold;
            
            // 2. Whole Screen Subtle Water Ripples (Water ripples all around the screen)
            // Driven by combining two moving sine/cosine waves for organic water surface shimmer
            vec2 screenRippleUv = uv * 7.5;
            screenRippleUv.y -= uTime * 0.35;
            screenRippleUv.x += uTime * 0.15;
            float screenWave = sin(screenRippleUv.x + screenRippleUv.y) * 0.5 + cos(screenRippleUv.x - screenRippleUv.y) * 0.5;
            // Subtle 0.0012 max displacement over the whole screen
            vec2 wholeScreenRipple = vec2(screenWave * 0.0012, screenWave * 0.0008);
            
            // 3. Dynamic River Flow Ripple Animation (Restricted to river area)
            float waterMask = smoothstep(0.38, 0.48, baseDepth) * smoothstep(0.68, 0.58, baseDepth);
            vec2 rippleUv = uv;
            rippleUv.y -= uTime * 0.06; // Flow downwards
            float wave1 = sin(rippleUv.x * 45.0 + rippleUv.y * 30.0) * 0.5;
            float wave2 = cos(rippleUv.x * 25.0 - rippleUv.y * 45.0) * 0.5;
            float combinedWave = wave1 + wave2;
            vec2 waterRipple = vec2(combinedWave * 0.0025, combinedWave * 0.0012) * waterMask;
            
            // Combine UV offsets
            vec2 finalUv = uv + displacement + wholeScreenRipple + waterRipple;
            
            // Output final pixel color from original texture
            vec4 finalColor = texture2D(uTexture, finalUv);
            
            // Sample the depth map at the final displaced coordinates to get the correct mountain features
            float displacedDepth = texture2D(uDepthMap, finalUv).r;
            
            // 4. Project Amber Caustics over Mountains
            // We warp the projection coordinates using finalUv and displacedDepth to lock the caustics to the moving parallax features
            vec2 projectionUv = finalUv + vec2(displacedDepth * 0.08, displacedDepth * 0.04);
            vec3 caustics = getCaustics(projectionUv, uTime);
            
            // Mask out the sky using displaced depth (displacedDepth < 0.08 is sky)
            float mountainMask = smoothstep(0.06, 0.12, displacedDepth);
            finalColor.rgb += caustics * mountainMask;
            
            // Calculate textUv centered on screen, taking exactly uTextWidthPercent screen width
            float invWidth = 1.0 / uTextWidthPercent;
            float invHeight = invWidth * (1024.0 / 576.0) * (uResolution.y / uResolution.x);
            vec2 textUv = (vUv - 0.5) * vec2(invWidth, invHeight) + 0.5;
            
            // Check boundaries branchlessly (1.0 inside, 0.0 outside)
            float inBounds = step(0.0, textUv.x) * step(textUv.x, 1.0) * step(0.0, textUv.y) * step(textUv.y, 1.0);
            
            // Sample the text texture mask and reveal path mask using clamped coordinates
            vec2 clampedTextUv = clamp(textUv, 0.0, 1.0);
            float textAlpha = texture2D(uTextTexture, clampedTextUv).r * inBounds;
            float revealMask = texture2D(uRevealTexture, clampedTextUv).r;
            float reveal = textAlpha * revealMask * uRevealOpacity;
            
            // High-frequency "light-shattering" refraction inside the text letters
            // Simulates glass/liquid bending light dramatically as ripples pass through
            vec2 textRefractUv = textUv * 32.0;
            textRefractUv.y -= uTime * 1.6;
            float refractWave = sin(textRefractUv.x + textRefractUv.y) * 0.5 + cos(textRefractUv.x - textRefractUv.y) * 0.5;
            vec2 textRefraction = vec2(refractWave * 0.022, refractWave * 0.016) * reveal;
            
            // Sample refracted background color using clamped UV coords
            vec4 refractedColor = texture2D(uTexture, clamp(finalUv + textRefraction, 0.0, 1.0));
            
            // Add projected caustics to the refracted color, shifting with finalUv and displacedDepth
            vec3 refractedCaustics = getCaustics(finalUv + textRefraction + vec2(displacedDepth * 0.08, displacedDepth * 0.04), uTime);
            refractedColor.rgb += refractedCaustics * mountainMask;
            
            // Blend original landscape and refracted text
            finalColor = mix(finalColor, refractedColor, reveal);
            
            // Add specular highlight shimmer to text edges
            float highlightSwell = sin(textUv.x * 60.0 + textUv.y * 40.0 + uTime * 4.5) * 0.5 + 0.5;
            vec3 textHighlight = vec3(1.0) * reveal * (0.12 + highlightSwell * 0.22);
            finalColor.rgb += textHighlight;
            
            gl_FragColor = finalColor;
        }
    `;

    // Initialize the Three.js Application
    function init() {
        // 1. Create Scene & Clock
        scene = new THREE.Scene();
        clock = new THREE.Clock();

        // 2. Set up Orthographic Camera (keeps flat 2D plane rendering)
        camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

        // 3. Set up WebGL Renderer
        renderer = new THREE.WebGLRenderer({
            canvas: canvas,
            antialias: true,
            alpha: false,
            powerPreference: "high-performance"
        });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)); // Cap at 2 for performance
        renderer.setSize(window.innerWidth, window.innerHeight);

        // 4. Load Textures & Setup Shader Material
        originalTexture = textureLoader.load(config.image, onTextureLoad, undefined, onTextureError);
        depthTexture = textureLoader.load(config.depthMap, onTextureLoad, undefined, onTextureError);
        
        // Optimize texture filtering
        originalTexture.minFilter = THREE.LinearFilter;
        originalTexture.generateMipmaps = false;
        depthTexture.minFilter = THREE.LinearFilter;
        depthTexture.generateMipmaps = false;

        // Create the Material with Custom Shader & Uniforms
        material = new THREE.ShaderMaterial({
            vertexShader: vertexShader,
            fragmentShader: fragmentShader,
            uniforms: {
                uTexture: { value: originalTexture },
                uDepthMap: { value: depthTexture },
                uTextTexture: { value: textTexture },
                uRevealTexture: { value: revealTexture },
                uMouse: { value: mouse },
                uMouseUv: { value: mouseUv },
                uThreshold: { value: new THREE.Vector2(config.thresholdX, config.thresholdY) },
                uFocus: { value: config.focus },
                uZoom: { value: config.zoom },
                uTime: { value: 0.0 },
                uRevealRadius: { value: 0.0 },
                uRevealOpacity: { value: 0.0 },
                uResolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
                uTextureResolution: { value: new THREE.Vector2(1024, 576) }, // Fixed resolution of input image
                uTextWidthPercent: { value: getTextWidthPercent() }
            },
            depthTest: false,
            depthWrite: false
        });

        // 5. Create fullscreen mesh
        const geometry = new THREE.PlaneGeometry(2, 2);
        mesh = new THREE.Mesh(geometry, material);
        scene.add(mesh);

        // 6. Bind Event Listeners
        window.addEventListener('resize', onWindowResize);
        
        // Track mouse coords globally for parallax and spotlight
        window.addEventListener('mousemove', onMouseMove);
        
        // Mobile interactions and fallbacks
        setupMobileInteractions();
        
        // Start Render Loop
        animate();
    }



    // Handle Texture Loading and Update Loader UI
    function onTextureLoad() {
        texturesLoaded++;
        
        if (texturesLoaded === totalTextures) {
            assetsLoaded = true;
        }
    }



    // Starts audio playback attempts and initiates the page preloader timeout
    function triggerAnimationStart() {
        if (animationTriggered) return;
        animationTriggered = true;
        
        // Remove waiting class and add animating class immediately to start lines drawing on load
        if (loader) {
            loader.classList.remove('waiting');
            loader.classList.add('animating');
        }

        // Start animation timer in JS (starts drawing immediately on load)
        startLoaderAnimation();

        // Interaction handler to unlock unmuted audio
        const unlockAudio = () => {
            if (synth.audio.muted) {
                synth.audio.muted = false;
                synth.audio.volume = 0.05;
                synth.audio.play().then(() => {
                    synth.isPlaying = true;
                    const soundToggle = document.getElementById('sound-toggle');
                    if (soundToggle) soundToggle.classList.add('playing');
                    synth.fadeIn(3000);
                }).catch(err => {
                    console.error("Failed to play unmuted audio on interaction:", err);
                });
            } else if (synth.audio.paused) {
                synth.audio.volume = 0.05;
                synth.audio.play().then(() => {
                    synth.isPlaying = true;
                    const soundToggle = document.getElementById('sound-toggle');
                    if (soundToggle) soundToggle.classList.add('playing');
                    synth.fadeIn(3000);
                }).catch(err => {
                    console.error("Failed to play audio on interaction:", err);
                });
            }

            if (cleanupAudioListeners) cleanupAudioListeners();
        };

        cleanupAudioListeners = () => {
            window.removeEventListener('click', unlockAudio);
            window.removeEventListener('touchstart', unlockAudio);
            window.removeEventListener('pointerdown', unlockAudio);
            window.removeEventListener('keydown', unlockAudio);
        };

        // Try playing unmuted first
        synth.audio.muted = false;
        synth.audio.volume = 0.05;
        synth.audio.play()
            .then(() => {
                // Autoplay unmuted succeeded! (PC with MEI or settings)
                synth.isPlaying = true;
                const soundToggle = document.getElementById('sound-toggle');
                if (soundToggle) soundToggle.classList.add('playing');
                synth.fadeIn(5000);
            })
            .catch(() => {
                console.warn("Unmuted autoplay blocked. Attempting muted autoplay fallback...");
                
                // Muted autoplay fallback (allowed on PC and mobile without user gesture)
                synth.audio.muted = true;
                synth.audio.volume = 0.05;
                synth.audio.play()
                    .then(() => {
                        // Muted autoplay succeeded! Muted state plays in background.
                        // Register interaction handlers to unmute on first gesture.
                        window.addEventListener('click', unlockAudio);
                        window.addEventListener('touchstart', unlockAudio);
                        window.addEventListener('pointerdown', unlockAudio);
                        window.addEventListener('keydown', unlockAudio);
                    })
                    .catch((err) => {
                        console.error("Muted autoplay also blocked:", err);
                        
                        // Both blocked. Register interaction handlers to start unmuted playback on first gesture.
                        window.addEventListener('click', unlockAudio);
                        window.addEventListener('touchstart', unlockAudio);
                        window.addEventListener('pointerdown', unlockAudio);
                        window.addEventListener('keydown', unlockAudio);
                    });
            });
    }

    // Triggers the main drawing and backlight animations exactly once,
    // holds for 1 second, and then transitions to the main page.
    function startLoaderAnimation() {
        if (animationStarted) return;
        animationStarted = true;

        // 1. Run animation once (5.0s) + hold on screen (1.0s) = 6.0s (6000ms)
        setTimeout(() => {
            // Ensure WebGL textures are loaded before transitioning the screen.
            const transitionScreen = () => {
                if (assetsLoaded) {
                    // Fade out loader container, fade in WebGL canvas background simultaneously (3.0s transition in CSS)
                    if (loader) loader.classList.add('fade-out');
                    if (canvas) canvas.classList.add('visible');
                    
                    // 2. 1.5s after the transition starts (total 7.5s / 7500ms), start fading in the footer logo
                    setTimeout(() => {
                        isMainPageLoaded = true; // Mark main page as loaded and enable reveal interactions!
                        const heroFooter = document.querySelector('.hero-footer');
                        if (heroFooter) {
                            heroFooter.classList.add('visible');
                        }
                        
                        // 3. 1.5s after that (total 9.0s / 9000ms, when preloader is fully gone), fade in header elements
                        setTimeout(() => {
                            const heroHeader = document.querySelector('.hero-header');
                            if (heroHeader) {
                                heroHeader.classList.add('visible');
                            }
                        }, 1500); // 1.5s after footer logo starts fading in
                        
                    }, 1500); // 1.5s after background starts fading in
                } else {
                    console.log("Waiting for WebGL textures to finish loading before screen transition...");
                    setTimeout(transitionScreen, 100);
                }
            };

            transitionScreen();
            
        }, 6000);
    }

    function onTextureError(err) {
        console.error("Failed to load texture:", err);
        activateFallback();
    }

    // Mouse Move Event Listener (Global)
    function onMouseMove(event) {
        // Map mouse position to range [-1, 1] for parallax
        targetMouse.x = (event.clientX / window.innerWidth) * 2 - 1;
        targetMouse.y = -(event.clientY / window.innerHeight) * 2 + 1; // Invert Y for WebGL
        
        // Map mouse position to range [0, 1] in screen UV space for spotlight (only when hovered)
        if (isHovered) {
            targetMouseUv.set(event.clientX / window.innerWidth, 1.0 - (event.clientY / window.innerHeight));
        }
    }

    // Helper to get text scale percentage dynamically from DOM layout width
    function getTextWidthPercent() {
        if (!titleText) return 0.45;
        const rect = titleText.getBoundingClientRect();
        return rect.width / window.innerWidth;
    }

    // Window Resize Event Listener
    function onWindowResize() {
        const width = window.innerWidth;
        const height = window.innerHeight;
        
        renderer.setSize(width, height);
        material.uniforms.uResolution.value.set(width, height);
        material.uniforms.uTextWidthPercent.value = getTextWidthPercent();
    }

    // Mobile interactions: Gyroscope support
    function setupMobileInteractions() {
        // Check for device orientation capability
        if (window.DeviceOrientationEvent) {
            // Request permission for iOS 13+ devices
            if (typeof DeviceOrientationEvent.requestPermission === 'function') {
                container.addEventListener('click', function requestPermissionOnce() {
                    DeviceOrientationEvent.requestPermission()
                        .then(permissionState => {
                            if (permissionState === 'granted') {
                                window.addEventListener('deviceorientation', handleOrientation);
                                hasGyroscope = true;
                            } else {
                                activateFallbackModeOnly();
                            }
                        })
                        .catch(err => {
                            console.warn("DeviceOrientation permission error:", err);
                            activateFallbackModeOnly();
                        });
                    // Remove click listener after first attempt
                    container.removeEventListener('click', requestPermissionOnce);
                }, { once: true });
            } else {
                // Non-iOS devices (Android)
                window.addEventListener('deviceorientation', handleOrientation);
                hasGyroscope = true;
            }
        } else {
            activateFallbackModeOnly();
        }
        
        // Touch movement tracks spotlight position on mobile
        window.addEventListener('touchmove', (e) => {
            if (e.touches.length > 0) {
                const touch = e.touches[0];
                targetMouse.x = (touch.clientX / window.innerWidth) * 2 - 1;
                targetMouse.y = -(touch.clientY / window.innerHeight) * 2 + 1;
                
                targetMouseUv.set(touch.clientX / window.innerWidth, 1.0 - (touch.clientY / window.innerHeight));
            }
        }, { passive: true });
    }

    // Process Gyroscope data
    function handleOrientation(event) {
        if (!event.alpha || !event.beta || !event.gamma) return;
        
        // Set initial orientation calibration
        if (!initialOrientation) {
            initialOrientation = {
                beta: event.beta,
                gamma: event.gamma
            };
            return;
        }

        // Calculate offset from initial position
        const deltaBeta = event.beta - initialOrientation.beta;   // Pitch (X rotation)
        const deltaGamma = event.gamma - initialOrientation.gamma; // Roll (Y rotation)

        // Clamp offsets to sensible angles (e.g. ±15 degrees)
        const maxTilt = 15.0;
        
        // Translate device angles to target mouse variables
        targetMouse.x = THREE.MathUtils.clamp(deltaGamma / maxTilt, -1.0, 1.0);
        targetMouse.y = THREE.MathUtils.clamp(deltaBeta / maxTilt, -1.0, 1.0);
    }

    // Hover Reveal handlers bound to the transparent HTML overlay box
    function endPainting() {
        if (currentState === STATE_PAINTING) {
            const percent = getPercentRevealed();
            if (percent > 0.80) {
                currentState = STATE_FADING_REVEALED;
                fadeStartTime = clock.getElapsedTime();
            } else {
                currentState = STATE_FADING_INACTIVE;
                lastInteractionTime = clock.getElapsedTime();
            }
        }
    }

    if (titleText) {
        if (window.PointerEvent) {
            // Unified Pointer Events for modern devices (mouse, touch, pen)
            titleText.addEventListener('pointerdown', (e) => {
                try {
                    titleText.setPointerCapture(e.pointerId);
                } catch (err) {}
                paintAt(e.clientX, e.clientY);
            });

            titleText.addEventListener('pointermove', (e) => {
                // Mouse reveals on hover; Touch/Pen reveal only when active (pressed)
                if (e.pointerType === 'mouse' || e.buttons > 0) {
                    paintAt(e.clientX, e.clientY);
                }
            });

            titleText.addEventListener('pointerup', (e) => {
                try {
                    titleText.releasePointerCapture(e.pointerId);
                } catch (err) {}
                endPainting();
            });

            titleText.addEventListener('pointercancel', (e) => {
                try {
                    titleText.releasePointerCapture(e.pointerId);
                } catch (err) {}
                endPainting();
            });

            titleText.addEventListener('pointerleave', (e) => {
                // Mouse leaving bounds stops painting; Touch behaves via capture
                if (e.pointerType === 'mouse') {
                    endPainting();
                }
            });
        } else {
            // Fallback for older browsers
            titleText.addEventListener('mouseenter', (e) => {
                paintAt(e.clientX, e.clientY);
            });

            titleText.addEventListener('mousemove', (e) => {
                paintAt(e.clientX, e.clientY);
            });

            titleText.addEventListener('mouseleave', () => {
                endPainting();
            });

            titleText.addEventListener('touchstart', (e) => {
                if (e.touches.length > 0) {
                    const touch = e.touches[0];
                    paintAt(touch.clientX, touch.clientY);
                }
            }, { passive: true });

            titleText.addEventListener('touchmove', (e) => {
                if (e.touches.length > 0) {
                    const touch = e.touches[0];
                    paintAt(touch.clientX, touch.clientY);
                }
            }, { passive: true });

            titleText.addEventListener('touchend', () => {
                endPainting();
            }, { passive: true });

            titleText.addEventListener('touchcancel', () => {
                endPainting();
            }, { passive: true });
        }
    }

    // Render loop with LERP interpolation for smooth easing
    function animate() {
        requestAnimationFrame(animate);
        
        const elapsedTime = clock.getElapsedTime();
        
        // Handle reveal state machine
        if (currentState === STATE_PAINTING) {
            targetRevealOpacity = 1.0;
        } else if (currentState === STATE_FADING_INACTIVE) {
            const timeSinceInteraction = elapsedTime - lastInteractionTime;
            // Immediate fade out taking 2 seconds
            targetRevealOpacity = Math.max(0.0, 1.0 - timeSinceInteraction / 2.0);
            if (targetRevealOpacity <= 0.0) {
                currentState = STATE_HIDDEN;
                // Clear reveal canvas
                revealCtx.fillStyle = '#000000';
                revealCtx.fillRect(0, 0, 1024, 576);
                revealTexture.needsUpdate = true;
            }
        } else if (currentState === STATE_FADING_REVEALED) {
            const timeSinceFadeStart = elapsedTime - fadeStartTime;
            if (timeSinceFadeStart > 3.0) {
                // After 3 seconds fade out, transition directly to hidden state (ready to paint again immediately)
                currentState = STATE_HIDDEN;
                targetRevealOpacity = 0.0;
                // Clear reveal canvas
                revealCtx.fillStyle = '#000000';
                revealCtx.fillRect(0, 0, 1024, 576);
                revealTexture.needsUpdate = true;
            } else {
                // Fade out smoothly over 3 seconds
                targetRevealOpacity = 1.0 - (timeSinceFadeStart / 3.0);
            }
        } else {
            // STATE_HIDDEN or STATE_LOCKOUT (unused)
            targetRevealOpacity = 0.0;
        }
        
        // Set opacity uniform directly to remove delay on hover and fade-in
        currentRevealOpacity = targetRevealOpacity;
        
        // Interpolate mouse coordinates (easing)
        mouse.x += (targetMouse.x - mouse.x) * config.easing;
        mouse.y += (targetMouse.y - mouse.y) * config.easing;
        
        // Pass values to uniforms
        material.uniforms.uMouse.value.copy(mouse);
        material.uniforms.uRevealOpacity.value = currentRevealOpacity;
        material.uniforms.uTime.value = elapsedTime;
        
        // Render scene
        renderer.render(scene, camera);
    }

    // Fallbacks
    function activateFallback() {
        console.warn("Activating CSS fallback mode...");
        container.classList.add('fallback-active');
        if (loader) {
            loader.classList.add('fade-out');
        }
    }

    // WebGL Capability Check helper
    function isWebGLSupported() {
        try {
            const canvas = document.createElement('canvas');
            return !!(window.WebGLRenderingContext && (canvas.getContext('webgl') || canvas.getContext('experimental-webgl')));
        } catch (e) {
            return false;
        }
    }

    // ==========================================================================
    // Audio Toggle Handler
    // ==========================================================================
    if (soundToggle) {
        soundToggle.addEventListener('click', (e) => {
            e.stopPropagation(); // Avoid triggering parent container click
            if (cleanupAudioListeners) cleanupAudioListeners();
            
            if (synth.isPlaying) {
                synth.stop();
                soundToggle.classList.remove('playing');
            } else {
                synth.start();
                soundToggle.classList.add('playing');
            }
        });
    }



    // Kickoff the WebGL application
    init();
});
