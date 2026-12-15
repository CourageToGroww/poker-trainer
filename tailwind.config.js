/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Manrope Variable"', 'Manrope', 'system-ui', 'sans-serif'],
      },
      colors: {
        room: { DEFAULT: '#0D1311', 2: '#131B18', 3: '#1A2420', 4: '#233029' },
        felt: { DEFAULT: '#1C4434', deep: '#12301F', light: '#2A5C47' },
        rail: { DEFAULT: '#17110D', edge: '#3A2C22' },
        ivory: { DEFAULT: '#ECE7DC', dim: '#C9C3B6' },
        mute: '#A3ADA7',
        faint: '#6F7A74',
        sage: { DEFAULT: '#9BCDB4', deep: '#2C4A3D' },
        clay: '#E39B7B',
        suit: { hearts: '#C8352B', diamonds: '#2F63C6', clubs: '#23824A', spades: '#16191A' },
      },
      boxShadow: {
        card: '0 1px 0 rgba(0,0,0,0.25), 0 6px 14px -6px rgba(0,0,0,0.55)',
        lift: '0 18px 40px -18px rgba(0,0,0,0.7)',
      },
      keyframes: {
        // A card travels from the dealer button (--dx/--dy, in % of the table), lands, then flips face up.
        deal: {
          '0%': { opacity: '0', transform: 'translate(calc(var(--dx, 0) * 1cqw), calc(var(--dy, -4) * 1cqh)) scale(0.55)' },
          '55%': { opacity: '1', transform: 'translate(0, 0) scale(1)' },
          '72%': { transform: 'scaleX(0.04)' },
          '100%': { transform: 'none' },
        },
        // Face-down cards travel the same path but stay face down.
        slide: {
          '0%': { opacity: '0', transform: 'translate(calc(var(--dx, 0) * 1cqw), calc(var(--dy, -4) * 1cqh)) scale(0.55)' },
          '70%': { opacity: '1' },
          '100%': { opacity: '1', transform: 'none' },
        },
        // The back cover on a face-up card, shown until the flip reaches its edge-on midpoint.
        cover: {
          '0%, 71%': { opacity: '1' },
          '72%, 100%': { opacity: '0' },
        },
        rise: {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'none' },
        },
        // Chips slide from in front of a seat into the pot (--gx/--gy, in % of the table).
        glide: {
          '0%': { opacity: '1', transform: 'translate(-50%, -50%)' },
          '80%': { opacity: '1' },
          '100%': { opacity: '0', transform: 'translate(calc(-50% + var(--gx) * 1cqw), calc(-50% + var(--gy) * 1cqh)) scale(0.8)' },
        },
        clock: {
          '0%': { strokeDashoffset: '0' },
          '100%': { strokeDashoffset: '100' },
        },
      },
      animation: {
        deal: 'deal 520ms cubic-bezier(0.16, 1, 0.3, 1) both',
        slide: 'slide 520ms cubic-bezier(0.16, 1, 0.3, 1) both',
        cover: 'cover 520ms linear both',
        rise: 'rise 360ms cubic-bezier(0.16, 1, 0.3, 1) both',
        glide: 'glide 480ms cubic-bezier(0.65, 0, 0.35, 1) forwards',
        clock: 'clock var(--clock, 1.1s) linear forwards',
      },
    },
  },
  plugins: [],
};
