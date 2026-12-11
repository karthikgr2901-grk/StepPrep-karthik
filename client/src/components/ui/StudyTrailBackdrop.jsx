export function StudyTrailBackdrop() {
  return (
    <>
      {/* Hidden SVG filter for Chromium signature refraction (used on up to 3 surfaces) */}
      <svg
        width="0"
        height="0"
        style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden' }}
        aria-hidden="true"
      >
        <defs>
          <filter id="sp-liquid-refract" x="-10%" y="-10%" width="120%" height="120%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.012 0.014"
              numOctaves="2"
              seed="7"
              result="noise"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="noise"
              scale="6"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
          <filter id="sp-paper-grain" x="0" y="0" width="100%" height="100%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.75"
              numOctaves="2"
              stitchTiles="stitch"
            />
          </filter>
        </defs>
      </svg>

      {/* Fixed full-viewport study trail backdrop */}
      <div className="sp-trail-backdrop" aria-hidden="true">
        <div className="sp-trail-mass sp-trail-mass--teal" />
        <div className="sp-trail-mass sp-trail-mass--blue" />
        <div className="sp-trail-mass sp-trail-mass--amber" />

        <svg
          className="sp-trail-contours"
          viewBox="0 0 1440 900"
          preserveAspectRatio="xMidYMid slice"
          fill="none"
        >
          <path
            d="M-60 640 C 180 540, 360 720, 620 580 C 860 450, 1040 520, 1500 320"
            stroke="currentColor"
            strokeWidth="1.2"
          />
          <path
            d="M-40 560 C 210 470, 410 620, 670 480 C 900 350, 1110 430, 1500 220"
            stroke="currentColor"
            strokeWidth="1.1"
          />
          <path
            d="M-20 470 C 250 380, 460 510, 720 380 C 950 260, 1180 340, 1500 130"
            stroke="currentColor"
            strokeWidth="1"
          />
          <path
            d="M120 880 C 340 740, 560 800, 820 660 C 1060 530, 1260 590, 1500 460"
            stroke="currentColor"
            strokeWidth="1"
          />
          <path
            d="M280 920 C 480 800, 700 840, 960 710 C 1180 600, 1340 640, 1500 560"
            stroke="currentColor"
            strokeWidth="0.9"
          />
          <path
            d="M-80 260 C 160 190, 380 290, 610 170 C 830 60, 1080 140, 1360 -20"
            stroke="currentColor"
            strokeWidth="0.9"
          />
          {/* Subtle trail ascent dashed route */}
          <path
            d="M110 790 C 320 690, 520 540, 790 420 C 1020 320, 1210 210, 1360 110"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeDasharray="6 8"
            opacity="0.55"
          />
        </svg>

        <svg className="sp-trail-grain" width="100%" height="100%">
          <rect width="100%" height="100%" filter="url(#sp-paper-grain)" />
        </svg>
      </div>
    </>
  );
}
