/* Tailwind build config — used only to regenerate css/tailwind.css (npm run build:css) */
const custom = {
  theme: {
    extend: {
      fontFamily: {
        display: ['Bebas Neue', 'cursive'],
        body: ['DM Sans', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
      colors: {
        bajaj: {
          blue: '#0FA4AF',
          blueDark: '#024950',
          blueLight: '#EFF8F9',
          amber: '#964734',
          amberDark: '#723627',
        },
        blue: {
          50:  '#EFF8F9',
          100: '#DFF3F4',
          200: '#C7E9EC',
          300: '#8ED4DA',
          400: '#4FB8C1',
          500: '#0FA4AF',
          600: '#0C8790',
          700: '#024950',
          800: '#01363B',
          900: '#003135',
        },
        /* NOTE: a `brand` and `gold` palette used to be defined here,
           duplicating `blue`/`bajaj` and `amber` respectively with zero
           actual class usage in this file — removed to cut config bloat.
           `blue.*` is kept (still used for nav/active-state classes) and
           intentionally shares its 500 value with `bajaj.blue`; treat
           `bajaj.*` as the canonical brand token going forward and avoid
           introducing further one-off palettes. */
        danger: '#C0392B',
        success: '#298F60',
        /* Chai accent — overrides Tailwind's default amber so every
           amber-* utility across the app shifts to the warm accent. */
        amber: {
          50:  '#FBEEE9',
          100: '#F3E3DE',
          200: '#E5C3B7',
          300: '#D19E8C',
          400: '#B57058',
          500: '#964734',
          600: '#7E3B2B',
          700: '#723627',
          800: '#5A2B1F',
          900: '#3D1D15',
        },
      },
      boxShadow: {
        card: '0 2px 12px rgba(0,49,53,0.07)',
        'card-hover': '0 20px 48px rgba(0,49,53,0.14)',
        btn: '0 4px 18px rgba(0,49,53,0.28)',
      },
      animation: {
        fadeUp: 'fadeUp 0.3s ease both',
        slideIn: 'slideIn 0.3s ease both',
        spin: 'spin 0.6s linear infinite',
      },
      keyframes: {
        fadeUp: { from: { opacity:'0', transform:'translateY(10px)' }, to: { opacity:'1', transform:'translateY(0)' } },
        slideIn: { from: { opacity:'0', transform:'translateY(20px)' }, to: { opacity:'1', transform:'translateY(0)' } },
      },
    }
  }
};

module.exports = {
  content: ['./index.html', './js/**/*.js'],
  ...custom,
};
