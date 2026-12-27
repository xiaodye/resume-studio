import { heroui } from '@heroui/react'

export default heroui({
  defaultTheme: 'light',
  layout: {
    borderWidth: {
      small: '1px',
      medium: '1px',
      large: '2px',
    },
    radius: {
      small: '6px',
      medium: '8px',
      large: '12px',
    },
    disabledOpacity: '0.45',
  },
  themes: {
    light: {
      colors: {
        background: '#f2f3f5',
        foreground: '#171c22',
        focus: '#183e59',
        primary: {
          DEFAULT: '#183e59',
          foreground: '#ffffff',
        },
        danger: {
          DEFAULT: '#b9382c',
          foreground: '#ffffff',
        },
        success: {
          DEFAULT: '#1e7a4c',
          foreground: '#ffffff',
        },
        warning: {
          DEFAULT: '#a65d24',
          foreground: '#ffffff',
        },
      },
    },
  },
})
