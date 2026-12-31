import '@fontsource/anton/latin-400.css'
import '@fontsource/barlow/latin-400.css'
import '@fontsource/barlow/latin-600.css'
import '@fontsource/barlow-condensed/latin-500.css'
import '@fontsource/barlow-condensed/latin-700.css'
import '@fontsource-variable/saira/standard.css'
import './style.css'
import { Game } from './ui/game.ts'

const game = new Game(document.getElementById('app')!)
game.title()
if (import.meta.env.DEV) Object.assign(window, { game })
