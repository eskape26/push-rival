import '@fontsource/barlow-condensed/700.css'
import '@fontsource/barlow-condensed/900-italic.css'
import '@fontsource/barlow/500.css'
import '@fontsource/barlow/600.css'
import './style.css'
import { MotionConfig } from 'framer-motion'
import { createRoot } from 'react-dom/client'
import { App } from './ui/App.tsx'

createRoot(document.getElementById('root')!).render(<MotionConfig reducedMotion="user"><App /></MotionConfig>)
